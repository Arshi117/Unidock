import type { Ed } from '../connectors/ed';
import type { Moodle, Session } from '../connectors/moodle';
import {
  coursesToRead,
  covered,
  gather,
  type Job,
  openJobs,
  planJobs,
} from '../core/jobs';
import type { Read, Reason, SyncOutcome } from '../core/reading';
import { monthsAround, type PointInTime, pointInTime } from '../core/time';
import { type EdCourse, edUnit, isCompleted } from '../core/units';
import { saveAnnouncements } from '../store/announcements';
import type { Database } from '../store/database';
import {
  endEdRead,
  noteEdFailure,
  readEdState,
  saveCourses,
} from '../store/ed';
import {
  beginOrGoOn,
  checkAccount,
  noteFailure,
  readBefore,
  readJobs,
  readMoves,
  readSyncState,
  saveJobs,
  saveRead,
} from '../store/moodle';

/** A semester back, for what is overdue, and half a year ahead. */
const MONTHS_BACK = 5;
const MONTHS_AHEAD = 6;
/** At most this many requests at a time to Moodle (D-08). */
const AT_A_TIME = 2;
/** The browser ends any task after 5 minutes, so a run ends itself before. */
const RUN_ENDS_AFTER = 4 * 60 * 1000;
/** So many jobs without an answer, one after another: Moodle is away. */
const SILENT_IN_A_ROW = 3;

export type SyncParts = Readonly<{
  moodle: Moodle;
  database: Database;
  now: () => Date;
  /** False when the computer surely has no network. */
  online: () => boolean;
}>;

/**
 * One sync. When a unit was moved back too late to be in it, a second one
 * follows, so that the unit is read at once (P-18).
 */
export async function sync(parts: SyncParts): Promise<SyncOutcome | 'paused'> {
  const started = parts.now().getTime();
  const outcome = await syncOnce(parts, started);
  return outcome === 'done' && (await readSyncState(parts.database)).waiting
    ? syncOnce(parts, started)
    : outcome;
}

/**
 * Begins a sync, or goes on with the one that was interrupted: who is signed
 * in, the units, then one saved job for each month of the calendar and for each
 * unit. `paused` means that jobs are left for the next run.
 *
 * What the jobs find becomes visible only when all is there, in one step. The
 * account is compared at the start of each run and again in that step, so
 * nothing of two accounts is ever mixed (P-17).
 */
async function syncOnce(
  parts: SyncParts,
  started: number,
): Promise<SyncOutcome | 'paused'> {
  const { moodle, database, now, online } = parts;
  const at = await beginOrGoOn(database, pointInTime(now().getTime()));
  const fail = async (outcome: Exclude<SyncOutcome, 'done'>) => {
    await noteFailure(database, outcome, pointInTime(now().getTime()));
    return outcome;
  };

  if (!online()) return fail('offline');
  // The key of the session is never saved, so each run asks for it again.
  const session = await moodle.whoIsSignedIn();
  if (!session.ok) return fail(session.reason);
  const { accountId, timeZone } = session.value;
  if (!(await checkAccount(database, accountId))) return fail('otherAccount');

  if ((await readJobs(database)).length === 0) {
    const units = await moodle.units(session.value);
    if (!units.ok) return fail(units.reason);
    const today = new Date(at);
    const moves = await readMoves(database);
    const asked = units.value.filter((unit) => !isCompleted(moves, unit.id));
    await saveJobs(database, planJobs(monthsToRead(today), asked));
  }

  const before = await readBefore(
    database,
    covered(monthsToRead(new Date(at))),
  );
  for (;;) {
    const open = openJobs(await jobsOfThisSemester(database), before);
    if (open.length === 0) break;
    const stopped = await work(open, session.value, parts, started);
    if (stopped === 'paused') return stopped;
    if (stopped) return fail(stopped);
  }

  const found = gather(await jobsOfThisSemester(database), at);
  if (typeof found === 'string') return fail(found);
  return saveRead(database, {
    accountId,
    ...(timeZone ? { timeZone } : {}),
    ...found,
  });
}

/** A unit that is completed during a sync is not asked for from then on. */
const isOver = async (job: Job, database: Database) =>
  'unit' in job && isCompleted(await readMoves(database), job.unit.id);

async function jobsOfThisSemester(database: Database): Promise<Job[]> {
  const moves = await readMoves(database);
  return (await readJobs(database)).filter(
    (job) => !('unit' in job && isCompleted(moves, job.unit.id)),
  );
}

const monthsToRead = (today: Date) =>
  monthsAround(
    { year: today.getFullYear(), month: today.getMonth() + 1 },
    MONTHS_BACK,
    MONTHS_AHEAD,
  );

/**
 * Does the jobs in order, two at a time, and saves each result at once. Gives
 * back why it stopped early: the time is up, or going on makes no sense.
 */
async function work(
  jobs: readonly Job[],
  session: Session,
  { moodle, database, now, online }: SyncParts,
  started: number,
): Promise<Reason | 'offline' | 'paused' | undefined> {
  let stopped: Reason | 'offline' | 'paused' | undefined;
  let silent = 0;
  const waiting = jobs.values();
  const oneAfterAnother = async () => {
    for (const job of waiting) {
      if (stopped) return;
      if (now().getTime() - started >= RUN_ENDS_AFTER) {
        stopped = 'paused';
        return;
      }
      if (await isOver(job, database)) continue;
      const done = await doJob(job, moodle, session);
      await saveJobs(database, [done]);
      const { reason } = done;
      silent = reason === 'unreachable' ? silent + 1 : 0;
      if (reason === 'signedOut' || reason === 'tooMany') stopped ??= reason;
      else if (reason === 'unreachable' && !online()) stopped ??= 'offline';
      else if (silent >= SILENT_IN_A_ROW) stopped ??= 'unreachable';
    }
  };
  await Promise.all(Array.from({ length: AT_A_TIME }, oneAfterAnother));
  return stopped;
}

/** One try. What an earlier try found stays when this one finds nothing. */
async function doJob(
  { reason: _, ...job }: Job,
  moodle: Moodle,
  session: Session,
): Promise<Job> {
  const tries = job.tries + 1;
  if ('month' in job) {
    const found = await moodle.calendarMonth(session, job.month);
    return { ...job, tries, ...result(found) };
  }
  const found = await moodle.unitWork(session, job.unit.id);
  return { ...job, tries, ...result(found) };
}

/** The student's sign-in to Ed, kept where only the background program reads. */
export type EdSignInKeeper = Readonly<{
  read: () => Promise<string | undefined>;
  /** Deletes this one. A newer one that has come since stays. */
  forget: (token: string) => Promise<void>;
}>;

type EdParts = SyncParts & Readonly<{ ed: Ed; signIn: EdSignInKeeper }>;

/**
 * Reads the account and the courses on Ed, then the announcements of each. It
 * shares nothing with the sync of Moodle, so either site can fail alone (G-03).
 */
export async function syncEd(parts: EdParts): Promise<SyncOutcome> {
  const { ed, signIn, moodle, database, now, online } = parts;
  const at = pointInTime(now().getTime());
  const fail = async (outcome: Exclude<SyncOutcome, 'done'>) => {
    await noteEdFailure(database, outcome, at);
    return outcome;
  };
  const token = await signIn.read();
  if (!token) return fail('signedOut');
  if (!online()) return fail('offline');
  const account = await ed.account(token);
  if (!account.ok) {
    // Refused, so it is of no more use (D-06). Any other failure keeps it.
    if (account.reason === 'signedOut') await signIn.forget(token);
    return fail(account.reason);
  }
  // Before an Ed account is taken as the owner of the data, look whether
  // Moodle shows the same person as before (P-17).
  if ((await readEdState(database)).accountId === undefined) {
    const session = await moodle.whoIsSignedIn();
    if (session.ok) await checkAccount(database, session.value.accountId);
  }
  const saved = await saveCourses(database, { ...account.value, at });
  if (saved !== 'done') return saved;
  const failure = await readAnnouncements(token, parts, at);
  if (failure === 'signedOut') await signIn.forget(token);
  if (failure) return fail(failure);
  await endEdRead(database, at);
  return 'done';
}

/**
 * Reads the announcements of one course after another and saves each at once.
 * What failed gets a second try at the end (P-21). Gives back why not all were
 * read. One is enough: its silence would look like "no announcements".
 */
async function readAnnouncements(
  token: string,
  { ed, database, now, online }: EdParts,
  at: PointInTime,
): Promise<Exclude<SyncOutcome, 'done'> | undefined> {
  const chosen = async () =>
    coursesToRead(
      await database.courses.toArray(),
      await database.feeds.toArray(),
      await readMoves(database),
    );
  /** One that is completed during the sync is not asked for from then on. */
  const isOver = async ({ id }: EdCourse) =>
    (await readMoves(database)).get(edUnit(id))?.to === 'completed';
  let open = await chosen();
  let reason: Reason | undefined;
  let silent = 0;
  for (const _ of ['first try', 'second try']) {
    const failed: EdCourse[] = [];
    for (const course of open) {
      if (now().getTime() - at >= RUN_ENDS_AFTER) return 'unreachable';
      if (await isOver(course)) continue;
      const found = await ed.announcements(token, course.id);
      const isSaved =
        found.ok &&
        (await saveAnnouncements(database, {
          unit: edUnit(course.id),
          ...found.value,
          at,
        }));
      if (isSaved) {
        silent = 0;
        continue;
      }
      failed.push(course);
      reason = found.ok ? 'changed' : found.reason;
      if (reason === 'signedOut' || reason === 'tooMany') return reason;
      if (reason !== 'unreachable') continue;
      if (!online()) return 'offline';
      silent += 1;
      if (silent >= SILENT_IN_A_ROW) return reason;
    }
    open = failed;
  }
  return open.length > 0 ? reason : undefined;
}

const result = <T>(answer: Read<T>) =>
  answer.ok ? { found: answer.value } : { reason: answer.reason };
