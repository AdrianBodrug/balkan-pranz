/**
 * Choices made while offline are kept in this browser (localStorage) and sent as soon as the
 * connection is back. One entry per user and week. Client-only.
 */
import type { Choice } from "@/lib/db/schema";

export type Pending = {
  /** date → choice (null = cleared) */
  choices: Record<string, Choice | null>;
  /** "date|optionKey" → false (unticked), true (ticked) or the chosen type key (ticked, e.g. bread "white") */
  extras: Record<string, boolean | string>;
};

const key = (userId: number, week: string) => `pranz-pending:${userId}:${week}`;
const empty = (): Pending => ({ choices: {}, extras: {} });

export function loadPending(userId: number, week: string): Pending {
  try {
    const raw = localStorage.getItem(key(userId, week));
    if (!raw) return empty();
    const p = JSON.parse(raw) as Pending;
    return { choices: p.choices ?? {}, extras: p.extras ?? {} };
  } catch {
    return empty();
  }
}

export function hasPending(p: Pending) {
  return Object.keys(p.choices).length > 0 || Object.keys(p.extras).length > 0;
}

export function storePending(userId: number, week: string, p: Pending) {
  try {
    if (hasPending(p)) localStorage.setItem(key(userId, week), JSON.stringify(p));
    else localStorage.removeItem(key(userId, week));
  } catch {
    /* storage unavailable (private mode) — nothing to keep */
  }
}

export function queueChoices(userId: number, week: string, entries: { date: string; choice: Choice | null }[]) {
  const p = loadPending(userId, week);
  for (const e of entries) {
    p.choices[e.date] = e.choice;
    // No lunch that day → no extras either (the server does the same).
    if (e.choice === null || e.choice === "absent") for (const k of Object.keys(p.extras)) if (k.startsWith(`${e.date}|`)) delete p.extras[k];
  }
  storePending(userId, week, p);
}

export function queueExtra(userId: number, week: string, date: string, optionKey: string, on: boolean, variant?: string | null) {
  const p = loadPending(userId, week);
  p.extras[`${date}|${optionKey}`] = on ? (variant ?? true) : false;
  storePending(userId, week, p);
}

export const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;
