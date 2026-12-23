import { connectDB } from "@/utils/connect";
import { isCronRequest } from "@/lib/sign";
import Job from "@/models/Job";
import { FEED_SOURCES, backfillStoredLogos, crawlJobs } from "@/lib/job-crawler";
import { crawlTregJobs } from "@/lib/treg-pool";

export async function GET(request) {
  if (!isCronRequest(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();

    // Same pool, second source. A treg failure is reported, never fatal.
    const treg = await crawlTregJobs().catch((error) => ({
      error: error?.message ?? String(error),
    }));

    // Employers an earlier crawl found, on top of the ones listed in content/.
    const boards = (
      await Promise.all(
        FEED_SOURCES.map(async (source) =>
          (await Job.distinct("companySlug", { source })).map((companySlug) => ({ source, companySlug }))
        )
      )
    ).flat();

    const { jobs, seen, known, skipped, crossSourceDupes, staleAfterEnrich, logos, errors } =
      await crawlJobs({
        boards,
        findKnown: (urls) => Job.distinct("url", { url: { $in: urls } }),
      });

    if (jobs.length === 0) {
      const backfill = await backfillStoredLogos(Job);
      return Response.json({
        treg,
        seen,
        upserted: 0,
        skipped,
        crossSourceDupes,
        staleAfterEnrich,
        logos,
        backfill,
        errors,
      });
    }

    // Upsert on url: a posting we've already got keeps its original crawledAt
    // (so the TTL still measures from first sighting) but refreshes its title.
    const result = await Job.bulkWrite(
      jobs.map((job) => {
        // Fields we derive ourselves are always safe to rewrite.
        const set = {
          title: job.title,
          company: job.company,
          companySlug: job.companySlug,
          source: job.source,
          remote: job.remote,
          snippet: job.snippet,
          category: job.category,
        };
        // Enrichment fields are only written when we actually got a value.
        // Writing null unconditionally would erase every location and salary in
        // the pool the first time Groq is down, rate limited, or out of
        // credit, and the next crawl is 12 hours away.
        if (job.logo) set.logo = job.logo;
        if (job.location) set.location = job.location;
        if (job.salary) set.salary = job.salary;
        if (job.employmentType) set.employmentType = job.employmentType;
        if (job.postedAt) set.postedAt = job.postedAt;

        return {
          updateOne: {
            filter: { url: job.url },
            update: {
              $set: set,
              $setOnInsert: {
                url: job.url,
                crawledAt: new Date(),
                ...(job.postedAt ? {} : { postedAt: null }),
              },
            },
            upsert: true,
          },
        };
      }),
      { ordered: false }
    );

    const backfill = await backfillStoredLogos(Job);

    return Response.json({
      treg,
      seen,
      known,
      parsed: jobs.length,
      upserted: result.upsertedCount ?? 0,
      matched: result.matchedCount ?? 0,
      skipped,
      crossSourceDupes,
      staleAfterEnrich,
      withLocation: jobs.filter((j) => j.location).length,
      withSalary: jobs.filter((j) => j.salary).length,
      withLogo: jobs.filter((j) => j.logo).length,
      logos,
      backfill,
      errors,
    });
  } catch (error) {
    console.error("Jobs crawl cron error:", error);
    return Response.json({ error: "Crawl failed" }, { status: 500 });
  }
}
