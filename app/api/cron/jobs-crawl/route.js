import { connectDB } from "@/utils/connect";
import { isCronRequest } from "@/lib/sign";
import Application from "@/models/Application";
import Board from "@/models/Board";
import Job from "@/models/Job";
import {
  FEED_SOURCES,
  FeedBusyError,
  backfillStoredLogos,
  boardKey,
  boardsFromUrls,
  crawlJobs,
  knownBoards,
} from "@/lib/job-crawler";
import { crawlTregJobs } from "@/lib/treg-pool";

// ponytail: one visit per board and run. 100 boards every two hours gets round
// about 1,000 of them daily.
const BOARDS_PER_RUN = 100;
const HOUR = 3600e3;
const VISIT_EVERY = 20 * HOUR;
const BUSY_RETRY = 6 * HOUR;
const MAX_BACKOFF_DAYS = 14;
const DISCOVERY_DAYS = 30;

// Adds boards we have not seen: the content lists, employers already in the
// pool, and the hiring pages behind jobs users and treg brought in.
async function registerBoards() {
  const since = new Date(Date.now() - DISCOVERY_DAYS * 24 * HOUR);
  const [stored, tregUrls, userUrls] = await Promise.all([
    Job.aggregate([
      { $match: { source: { $in: FEED_SOURCES } } },
      { $group: { _id: { source: "$source", companySlug: "$companySlug" } } },
    ]),
    Job.distinct("url", { source: "treg" }),
    Application.distinct("jobUrl", { createdAt: { $gte: since } }),
  ]);
  const boards = knownBoards([
    ...stored.map(({ _id }) => _id),
    ...boardsFromUrls([...tregUrls, ...userUrls]),
  ]);
  const result = await Board.bulkWrite(
    boards.map((board) => ({
      updateOne: {
        filter: { _id: boardKey(board) },
        update: {
          $setOnInsert: {
            source: board.source,
            companySlug: board.companySlug,
            ...(board.host ? { host: board.host, site: board.site } : {}),
            ...(board.company ? { company: board.company } : {}),
            // Curated boards go first, the rest queue up behind them.
            nextDueAt: board.listed ? new Date(0) : new Date(),
            failures: 0,
          },
        },
        upsert: true,
      },
    })),
    { ordered: false }
  );
  return { known: boards.length, added: result.upsertedCount ?? 0 };
}

const boardFilter = ({ source, companySlug, host, site }) => ({
  source,
  companySlug,
  // An employer can run several Workday sites, and each one lists only its own.
  ...(source === "workday" ? { url: { $gte: `https://${host}/${site}/`, $lt: `https://${host}/${site}0` } } : {}),
});

async function saveBoard(board, { rows, closed, listed }) {
  if (rows.length) {
    // Upsert on url: a posting we've already got keeps its original crawledAt
    // (so the TTL still measures from first sighting) but refreshes its title.
    await Job.bulkWrite(
      rows.map((job) => {
        const set = {
          title: job.title,
          company: job.company,
          companySlug: job.companySlug,
          source: job.source,
          category: job.category,
        };
        // Rows without text come from a feed's short listing. What it says
        // about the job is vaguer than what the full posting said earlier.
        if (job.description) {
          set.description = job.description;
          set.snippet = job.snippet;
          set.remote = job.remote;
          // Only written when we actually got a value. Writing null would
          // erase stored values whenever Groq is down or rate limited.
          for (const field of ["logo", "location", "country", "salary", "employmentType", "postedAt"]) {
            if (job[field]) set[field] = job[field];
          }
        }
        return {
          updateOne: {
            filter: { url: job.url },
            update: { $set: set, $setOnInsert: { url: job.url, crawledAt: new Date() } },
            upsert: true,
          },
        };
      }),
      { ordered: false }
    );
  }
  if (closed.length) await Job.deleteMany({ url: { $in: closed } });
  await Board.updateOne(
    { _id: boardKey(board) },
    { $set: { lastCheckedAt: new Date(), lastCount: listed, failures: 0 }, $unset: { lastError: 1 } }
  );
}

// A failed visit never touches stored jobs. The board just waits longer.
async function failBoard(board, error) {
  const busy = error instanceof FeedBusyError;
  const failures = (board.failures ?? 0) + (busy ? 0 : 1);
  const wait = busy ? BUSY_RETRY : Math.min(2 ** failures, MAX_BACKOFF_DAYS) * 24 * HOUR;
  await Board.updateOne(
    { _id: boardKey(board) },
    {
      $set: {
        failures,
        nextDueAt: new Date(Date.now() + wait),
        lastError: String(error?.message ?? error).slice(0, 200),
      },
    }
  );
}

export async function GET(request) {
  if (!isCronRequest(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  // The frequent run reads boards only. The paid treg search and the logo
  // backfill stay on the twice-daily run.
  const feedsOnly = new URL(request.url).searchParams.get("feedsOnly") === "1";

  try {
    await connectDB();
    // Workers never build indexes, so the crawl makes sure of the two it
    // needs. Both calls do nothing once the index is there.
    await Promise.all([
      Job.collection.createIndex({ source: 1, companySlug: 1 }),
      Board.collection.createIndex({ nextDueAt: 1 }),
    ]);

    // Same pool, second source. A treg failure is reported, never fatal.
    const treg = feedsOnly
      ? undefined
      : await crawlTregJobs().catch((error) => ({ error: error?.message ?? String(error) }));

    const registered =
      feedsOnly && (await Board.exists({})) ? undefined : await registerBoards();

    let claimed = 0;
    const crawl = await crawlJobs({
      // Stamped as it is taken, so two runs never read the same board and a
      // board that kills the Worker goes to the back of the queue.
      claim: async () => {
        if (claimed >= BOARDS_PER_RUN) return null;
        claimed++;
        const now = new Date();
        return Board.findOneAndUpdate(
          { nextDueAt: { $lte: now } },
          { $set: { nextDueAt: new Date(now.getTime() + VISIT_EVERY) } },
          { sort: { nextDueAt: 1 } }
        ).lean();
      },
      findKnown: (urls) => Job.distinct("url", { url: { $in: urls } }),
      storedUrls: (board) => Job.distinct("url", boardFilter(board)),
      save: saveBoard,
      fail: failBoard,
    });

    const backfill = feedsOnly ? undefined : await backfillStoredLogos(Job);
    return Response.json({ treg, registered, ...crawl, backfill });
  } catch (error) {
    console.error("Jobs crawl cron error:", error);
    return Response.json({ error: "Crawl failed" }, { status: 500 });
  }
}
