import type { CalendarMonth, Moodle, Session } from '../connectors/moodle';
import type { FoundDate, Item, Unit } from '../core/deadlines';
import { type Read, read, type SyncOutcome } from '../core/reading';
import { type Month, monthsAround, pointInTime } from '../core/time';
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
  /**
   * One small call to the browser with each request. Without it the browser
   * stops the background program after 30 seconds (D-08).
   */
  stillHere: () => void;
}>;

/**
 * One sync: who is signed in, the units, then the calendar month by month.
 * Saved only when all of it was read. The account is compared before anything
 * else is asked, and again in the same step that saves.
 */
export async function syncOnce(parts: SyncParts): Promise<SyncOutcome> {
  const { moodle, database, now, stillHere } = parts;
  const at = pointInTime(now().getTime());
  const fail = async (outcome: Exclude<SyncOutcome, 'done'>) => {
    await noteFailure(database, outcome, at);
    return outcome;
  };

  stillHere();
  const session = await moodle.whoIsSignedIn();
  if (!session.ok) return fail(session.reason);
  const { accountId } = session.value;
  if (!(await checkAccount(database, accountId))) return fail('otherAccount');

  stillHere();
  const units = await moodle.units(session.value);
  if (!units.ok) return fail(units.reason);

  const today = now();
  const months = monthsAround(
    { year: today.getFullYear(), month: today.getMonth() + 1 },
    MONTHS_BACK,
    MONTHS_AHEAD,
  );
  const calendar = await readMonths(moodle, session.value, months, stillHere);
  if (!calendar.ok) return fail(calendar.reason);

  return saveRead(database, {
    accountId,
    ...joined(units.value, calendar.value),
    read: { at, ...covered(months) },
  });
}

async function readMonths(
  moodle: Moodle,
  session: Session,
  months: readonly Month[],
  stillHere: () => void,
): Promise<Read<CalendarMonth[]>> {
  const found: CalendarMonth[] = [];
  for (let i = 0; i < months.length; i += AT_A_TIME) {
    stillHere();
    const answers = await Promise.all(
      months
        .slice(i, i + AT_A_TIME)
        .map((month) => moodle.calendarMonth(session, month)),
    );
    for (const answer of answers) {
      if (!answer.ok) return answer;
      found.push(answer.value);
    }
  }
  return read(found);
}

/** The unit list wins over what the calendar says about the same course. */
function joined(units: readonly Unit[], months: readonly CalendarMonth[]) {
  const unitById = new Map<number, Unit>();
  const itemById = new Map<string, Item>();
  const dateById = new Map<string, FoundDate>();
  for (const month of months) {
    for (const unit of month.units) unitById.set(unit.id, unit);
    for (const item of month.items) itemById.set(item.id, item);
    for (const date of month.dates) dateById.set(date.id, date);
  }
  for (const unit of units) unitById.set(unit.id, unit);
  return {
    units: [...unitById.values()],
    items: [...itemById.values()],
    dates: [...dateById.values()],
  };
}

/**
 * The time span these months surely cover. Moodle cuts months in the zone of
 * the account, which is not known yet, so a day at each end is left out.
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
