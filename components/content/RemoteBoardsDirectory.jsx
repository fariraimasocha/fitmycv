"use client";

import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowUpRightIcon,
  MagnifyingGlassIcon,
} from "@phosphor-icons/react";

import { Input } from "@/components/ui/input";
import SiteLogo from "@/components/content/SiteLogo";
import { ENTER } from "@/lib/motion";
import {
  REMOTE_JOB_BOARDS,
  REMOTE_JOB_BOARD_CATEGORIES,
} from "@/content/remote-job-boards";

const ALL = "All boards";

const CARD =
  "landing-card landing-lift group relative flex h-full flex-col gap-4 rounded-2xl p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--landing-primary)]";

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

function BoardCard({ board, showCategory }) {
  return (
    <li>
      {/* The whole card is the link: the target is the same wherever you click. */}
      <a href={board.url} target="_blank" rel="noopener noreferrer" className={CARD}>
        <ArrowUpRightIcon
          size={16}
          aria-hidden="true"
          className="absolute end-5 top-5 text-[var(--landing-ink-faint)] transition-[color,transform] duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--landing-ink)]"
        />
        <span className="flex items-center gap-3 pe-6">
          <SiteLogo url={board.url} name={board.name} />
          <span className="min-w-0">
            <span className="block truncate font-outfit text-base font-extrabold leading-tight text-[var(--landing-ink)]">
              {board.name}
            </span>
            <span className="mt-0.5 block truncate text-xs text-[var(--landing-ink-faint)]">
              {hostOf(board.url)}
            </span>
          </span>
        </span>
        <span className="flex-1 text-sm leading-6 text-[var(--landing-ink-soft)]">{board.blurb}</span>
        {showCategory || board.paid ? (
          <span className="flex flex-wrap gap-1.5">
            {showCategory ? <span className={TAG}>{board.category}</span> : null}
            {board.paid ? <span className={TAG}>Membership</span> : null}
          </span>
        ) : null}
      </a>
    </li>
  );
}

const TAG =
  "rounded-full bg-[var(--landing-paper-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--landing-ink-soft)]";

function BoardGrid({ boards, showCategory = false }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {boards.map((board) => (
        <BoardCard key={board.slug} board={board} showCategory={showCategory} />
      ))}
    </ul>
  );
}

const FILTER =
  "flex shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-sm font-semibold transition-colors lg:w-full";

// The directory under /remote-job-boards. Filtering happens here so the page
// itself stays a server component and the full list is in the HTML for search.
export default function RemoteBoardsDirectory() {
  const [category, setCategory] = useState(ALL);
  const [query, setQuery] = useState("");
  const [freeOnly, setFreeOnly] = useState(false);
  const reduceMotion = useReducedMotion();

  const counts = useMemo(
    () =>
      Object.fromEntries(
        REMOTE_JOB_BOARD_CATEGORIES.map((name) => [
          name,
          REMOTE_JOB_BOARDS.filter((board) => board.category === name).length,
        ])
      ),
    []
  );

  const boards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return REMOTE_JOB_BOARDS.filter(
      (board) =>
        (category === ALL || board.category === category) &&
        (!freeOnly || !board.paid) &&
        (!q ||
          board.name.toLowerCase().includes(q) ||
          board.blurb.toLowerCase().includes(q))
    );
  }, [category, freeOnly, query]);

  // With no filter the list reads as its categories, not as one flat run of
  // cards. A filter or a search collapses it to the matching cards.
  const grouped = useMemo(() => {
    if (category !== ALL || query.trim()) return null;
    return REMOTE_JOB_BOARD_CATEGORIES.map((name) => ({
      name,
      boards: boards.filter((board) => board.category === name),
    })).filter((group) => group.boards.length);
  }, [boards, category, query]);

  return (
    <div className="landing-container grid gap-8 lg:grid-cols-[15rem_1fr] lg:gap-10">
      {/* Filters. A sticky sidebar on wide screens, a scrolling row on phones. */}
      <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
        <div className="relative">
          <MagnifyingGlassIcon
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search boards"
            aria-label="Search boards"
            className="h-control rounded-lg ps-9"
          />
        </div>

        <div
          role="group"
          aria-label="Filter by category"
          className="-mx-5 flex gap-1 overflow-x-auto px-5 pb-1 sm:-mx-10 sm:px-10 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0"
        >
          {[ALL, ...REMOTE_JOB_BOARD_CATEGORIES].map((name) => {
            const active = category === name;
            const count = name === ALL ? REMOTE_JOB_BOARDS.length : counts[name];
            return (
              <button
                key={name}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(name)}
                className={`${FILTER} ${
                  active
                    ? "bg-[var(--landing-primary)] text-[var(--landing-on-primary)]"
                    : "text-[var(--landing-ink-soft)] hover:bg-[var(--landing-paper-soft)] hover:text-[var(--landing-ink)]"
                }`}
              >
                {name}
                <span className={`text-xs tabular-nums ${active ? "opacity-70" : "text-[var(--landing-ink-faint)]"}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[var(--landing-line)] px-3 py-2.5 text-sm font-semibold text-[var(--landing-ink)]">
          Free boards only
          <input
            type="checkbox"
            checked={freeOnly}
            onChange={(event) => setFreeOnly(event.target.checked)}
            className="size-4 accent-[var(--landing-primary)]"
          />
        </label>
      </aside>

      <div className="min-w-0">
        <p aria-live="polite" className="mb-5 text-sm text-[var(--landing-ink-soft)]">
          Showing <span className="font-semibold text-[var(--landing-ink)]">{boards.length}</span>{" "}
          {boards.length === 1 ? "board" : "boards"}
          {category !== ALL ? ` in ${category}` : ""}
        </p>

        {/* One fade per category change. Typing is left instant: a fade that
            restarts on every keystroke reads as flicker, not feedback. */}
        <motion.div
          key={category}
          initial={reduceMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={ENTER}
        >
          {grouped ? (
            <div className="flex flex-col gap-12">
              {grouped.map((group) => (
                <section key={group.name}>
                  <div className="mb-4 flex items-center gap-3">
                    <h2 className="font-outfit text-xl font-extrabold text-[var(--landing-ink)]">
                      {group.name}
                    </h2>
                    <span className="h-px flex-1 bg-[var(--landing-line)]" aria-hidden="true" />
                    <span className="text-xs font-semibold tabular-nums text-[var(--landing-ink-faint)]">
                      {group.boards.length}
                    </span>
                  </div>
                  <BoardGrid boards={group.boards} />
                </section>
              ))}
            </div>
          ) : boards.length ? (
            <BoardGrid boards={boards} showCategory={category === ALL} />
          ) : (
            <div className="landing-card rounded-2xl px-6 py-14 text-center">
              <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-[var(--landing-primary-soft)] text-[var(--landing-ink)]">
                <MagnifyingGlassIcon size={22} aria-hidden="true" />
              </span>
              <p className="font-outfit text-base font-semibold text-[var(--landing-ink)]">No boards match that search</p>
              <p className="mt-2 text-sm text-[var(--landing-ink-soft)]">Try a different word or pick another category.</p>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
