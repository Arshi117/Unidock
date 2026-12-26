import type { CalendarMonth, Moodle, UnitWork } from '../connectors/moodle';
import type { FoundDate, Item, SavedUnit, Unit } from '../core/deadlines';
import {
  type Read,
  type Reason,
  read,
  type SyncOutcome,
} from '../core/reading';
import {
  type Month,
  monthsAround,
  type PointInTime,
  pointInTime,
} from '../core/time';
import type { Database } from '../store/database';
import { checkAccount, noteFailure, saveRead } from '../store/moodle';

/** A semester back, for what is overdue, and half a year ahead. */
const MONTHS_BACK = 5;
const MONTHS_AHEAD = 6;
/** At most this many requests at a time to Moodle (D-08). */
const AT_A_TIME = 2;
const DAY = 24 * 60 * 60 * 1000;

export type SyncParts = Readonly<{
  moodle: Moodle;
  database: Database;
  now: () => Date;
}>;

/**
 * One sync: who is signed in, the units, the calendar month by month, then the
 * assignments and quizzes of each unit. Saved only when Moodle answered to the
 * end; a single unit that cannot be read is marked and holds nothing up. The
 * account is compared before anything else is asked, and again in the same step
 * that saves.
 */
export async function syncOnce(parts: SyncParts): Promise<SyncOutcome> {
  const { moodle, database, now } = parts;
  const at = pointInTime(now().getTime());
  const fail = async (outcome: Exclude<SyncOutcome, 'done'>) => {
    await noteFailure(database, outcome, at);
    return outcome;
  };

  const session = await moodle.whoIsSignedIn();
  if (!session.ok) return fail(session.reason);
  const { accountId, timeZone } = session.value;
  if (!(await checkAccount(database, accountId))) return fail('otherAccount');

  const units = await moodle.units(session.value);
  if (!units.ok) return fail(units.reason);

  const today = now();
  const months = monthsAround(
    { year: today.getFullYear(), month: today.getMonth() + 1 },
    MONTHS_BACK,
    MONTHS_AHEAD,
  );
  const calendar = await askAll(months, (month) =>
    moodle.calendarMonth(session.value, month),
  );
  if (!calendar.ok) return fail(calendar.reason);

  const work = await askAll(
    units.value,
    allowOneSilent((unit) => moodle.unitWork(session.value, unit.id)),
  );
  if (!work.ok) return fail(work.reason);

  return saveRead(database, {
    accountId,
    ...(timeZone ? { timeZone } : {}),
    ...joined(units.value, calendar.value, work.value, at),
    read: { at, ...covered(months) },
  });
}

/** Asks for all, two at a time and in order. The first failure ends it. */
async function askAll<Asked, Found>(
  asked: readonly Asked[],
  ask: (one: Asked) => Promise<Read<Found>>,
): Promise<Read<Found[]>> {
  const found: Found[] = [];
  let failure: { ok: false; reason: Reason } | undefined;
  const waiting = asked.entries();
  const work = async () => {
    for (const [i, one] of waiting) {
      const answer = await ask(one);
      if (answer.ok) found[i] = answer.value;
      else failure ??= answer;
      if (failure) return;
    }
  };
  await Promise.all(Array.from({ length: AT_A_TIME }, work));
  return failure ?? read(found);
}

/**
 * One unit without an answer may be a fault of that unit's page, and is marked
 * as not read. A second one means that Moodle itself does not answer.
 */
function allowOneSilent(
  ask: (unit: Unit) => Promise<Read<UnitWork>>,
): (unit: Unit) => Promise<Read<UnitWork>> {
  let silent = 0;
  return async (unit) => {
    const answer = await ask(unit);
    if (answer.ok || answer.reason !== 'unreachable') return answer;
    silent += 1;
    return silent > 1 ? answer : read(NOTHING_READ);
  };
}
const NOTHING_READ: UnitWork = {
  complete: false,
  items: [],
  dates: [],
  done: new Set(),
};

/**
 * One record for each unit, item and date. The unit list wins over what the
 * calendar says about a course, and a unit's lists over what it says about an
 * item. The dates of both stay, because comparing them is the point (D-11).
 */
function joined(
  units: readonly Unit[],
  months: readonly CalendarMonth[],
  work: readonly UnitWork[],
  at: PointInTime,
) {
  const unitById = new Map<number, SavedUnit>();
  const itemById = new Map<string, Item>();
  const dateById = new Map<string, FoundDate>();
  const done = new Set(work.flatMap((unit) => [...unit.done]));
  for (const month of months) {
    for (const unit of month.units) unitById.set(unit.id, unit);
    for (const item of month.items)
      itemById.set(
        item.id,
        done.has(item.id) ? { ...item, progress: 'complete' } : item,
      );
    for (const date of month.dates) dateById.set(date.id, date);
  }
  units.forEach((unit, i) => {
    const complete = work[i]?.complete ?? false;
    unitById.set(unit.id, { ...unit, lists: { at, complete } });
  });
  for (const unit of work) {
    for (const item of unit.items) itemById.set(item.id, item);
    for (const date of unit.dates) dateById.set(date.id, date);
  }
  return {
    units: [...unitById.values()],
    items: [...itemById.values()],
    dates: [...dateById.values()],
  };
}

/**
 * The time span these months surely cover. Moodle cuts months in the zone of
 * the account, so a day at each end is left out.
 */
function covered(months: readonly Month[]) {
  const first = months[0];
  const last = months[months.length - 1];
  if (!first || !last) throw new Error('no months to read');
  return {
    from: pointInTime(Date.UTC(first.year, first.month - 1) + DAY),
    until: pointInTime(Date.UTC(last.year, last.month) - DAY),
  };
}
