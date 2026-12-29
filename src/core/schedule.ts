import type { Announcements } from './announcements';
import type { DeadlineLists, LastRead, UnreadUnit } from './deadlines';
import type { SyncOutcome } from './reading';
import type { PointInTime } from './time';

const MINUTE = 60 * 1000;

/** How often Unidock syncs by itself while the browser is open (P-04). */
export const MINUTES_BETWEEN_SYNCS = 30;

/** A sync interrupted longer ago starts afresh: what it found is too old. */
const RUN_LASTS = 30 * MINUTE;
/** What was read this recently is not read again without a press. */
const FRESH = 5 * MINUTE;
/** After this time without a complete sync the badge knows nothing (D-08). */
const STALE = 2 * 60 * MINUTE;
/** "Due soon", on the icon and on Today: the next seven days (S-03). */
const SOON = 7 * 24 * 60 * MINUTE;
export const isSoon = (at: PointInTime, now: PointInTime) =>
  at >= now && at - now <= SOON;

export type SyncState = Readonly<{
  /** When the sync that is under way began. */
  running?: PointInTime;
  lastTry?: Readonly<{ at: PointInTime; outcome: SyncOutcome }>;
  lastRead?: LastRead;
  /** A unit was moved back, and no sync has read it since (P-18). */
  waiting?: boolean;
}>;

export const isRunning = ({ running }: SyncState, now: PointInTime) =>
  running !== undefined && now >= running && now - running < RUN_LASTS;

/** Whether to sync without a press: on opening, by the alarm, at the start. */
export function isDue(state: SyncState, now: PointInTime): boolean {
  const { lastTry, lastRead, waiting } = state;
  if (waiting || isRunning(state, now)) return true;
  if (!lastRead || lastTry?.outcome !== 'done') return true;
  // A clock that was set back must not stop Unidock from reading.
  return now - lastRead.at >= FRESH || now < lastRead.at;
}

/** The last try was good, and not too long ago. */
const isFresh = (
  outcome: SyncOutcome | undefined,
  readAt: PointInTime | undefined,
  now: PointInTime,
) =>
  outcome === 'done' &&
  readAt !== undefined &&
  now - readAt <= STALE &&
  now >= readAt;

export type OnIcon = Readonly<{ due: number; unread: number }>;

/**
 * What the number on Unidock's icon adds up: unread announcements and what is
 * due soon. Undefined, shown as "?", when one of them is not known, on either
 * site (D-08).
 */
export function onIcon(
  deadlines: Parameters<typeof dueSoon>[0] &
    Readonly<{
      ed: Readonly<{
        lastTry?: Readonly<{ outcome: SyncOutcome }> | undefined;
        lastRead?: PointInTime | undefined;
      }>;
    }>,
  news: Pick<Announcements, 'rows' | 'notRead' | 'failed'> | undefined,
  now: PointInTime,
): OnIcon | undefined {
  const due = dueSoon(deadlines, now);
  const { lastTry, lastRead } = deadlines.ed;
  if (due === undefined || !news) return undefined;
  if (!isFresh(lastTry?.outcome, lastRead, now)) return undefined;
  if (news.notRead.length + news.failed.length > 0) return undefined;
  return { due, unread: news.rows.filter((row) => !row.read).length };
}

/**
 * What is open and due in the next seven days. Undefined when that is not
 * known, so that an old or partial number never says "nothing due" (H-03).
 */
export function dueSoon(
  {
    lists,
    lastTry,
    lastRead,
    unread,
  }: SyncState &
    Readonly<{ lists?: DeadlineLists; unread: readonly UnreadUnit[] }>,
  now: PointInTime,
): number | undefined {
  if (!lists || !isFresh(lastTry?.outcome, lastRead?.at, now)) return undefined;
  if (unread.some((unit) => !unit.complete)) return undefined;
  if (lists.check.some((row) => row.dates.length === 0)) return undefined;
  return [...lists.check, ...lists.dated].filter(({ dates: [first] }) => {
    return first !== undefined && isSoon(first, now);
  }).length;
}
