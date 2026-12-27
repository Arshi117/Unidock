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
/** "Due soon", as on Today: the next seven days (S-03). */
const SOON = 7 * 24 * 60 * MINUTE;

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

/**
 * The number on Unidock's icon: what is open and due in the next seven days.
 * Undefined, shown as "?", when that is not known, so that an old or partial
 * number never says "nothing due" (H-03).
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
  if (!lists || !lastRead || lastTry?.outcome !== 'done') return undefined;
  if (now - lastRead.at > STALE || now < lastRead.at) return undefined;
  if (unread.some((unit) => !unit.complete)) return undefined;
  if (lists.check.some((row) => row.dates.length === 0)) return undefined;
  return [...lists.check, ...lists.dated].filter(({ dates: [first] }) => {
    return first !== undefined && first >= now && first - now <= SOON;
  }).length;
}
