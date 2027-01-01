import { type Ed, signInEnds } from '../connectors/ed';
import type { Moodle, Session } from '../connectors/moodle';
import {
  type Forum,
  type Found,
  type NewsLine,
  type SavedCourse,
  toRead,
} from '../core/announcements';
import {
  coursesToRead,
  covered,
  type DeadlineJob,
  gather,
  type Job,
  type MaterialJob,
  type NewsJob,
  openJobs,
  openNews,
  planJobs,
  planMaterial,
  planNews,
  together,
  unitOfJob,
} from '../core/jobs';
import {
  type Ask,
  type EdShelf,
  isText,
  lessonsToRead,
  materialToRead,
  mayReadLesson,
  piecesOf,
  type ReadableLesson,
  type WorkAsk,
  workIn,
  workToRead,
} from '../core/material';
import type { Read, Reason, SyncOutcome } from '../core/reading';
import { isRunningOut } from '../core/schedule';
import { monthsAround, type PointInTime, pointInTime } from '../core/time';
import { type EdCourse, edUnit, isCompleted, moodleUnit } from '../core/units';
import {
  readFeed,
  saveAnnouncements,
  saveElsewhere,
} from '../store/announcements';
import type { Database } from '../store/database';
import {
  endEdRead,
  noteEdFailure,
  readEdState,
  saveCourses,
} from '../store/ed';
import { saveGraded } from '../store/grades';
import {
  beginMaterial,
  endMaterial,
  materialUnderWay,
  noteMissed,
  noteMissedOnEd,
  readAsks,
  readEdShelf,
  readMaterialJobs,
  readShelf,
  saveLessons,
  saveQuiz,
  saveSlides,
  saveTask,
  saveText,
  saveWeek,
} from '../store/material';
import {
  beginNews,
  beginOrGoOn,
  checkAccount,
  endNews,
  isUnitWaiting,
  newsUnderWay,
  noteFailure,
  noteSignedOut,
  readAlone,
  readBefore,
  readJobs,
  readMoves,
  readNewsJobs,
  saveAlone,
  saveJobs,
  saveRead,
} from '../store/moodle';
import { type RenewParts, renewEd } from './renew';

/** A semester back, for what is overdue, and half a year ahead. */
const MONTHS_BACK = 5;
const MONTHS_AHEAD = 6;
/** At most this many requests at a time to Moodle (D-08). */
const AT_A_TIME = 2;
/** The browser ends any task after 5 minutes, so a run ends itself before. */
const RUN_ENDS_AFTER = 4 * 60 * 1000;
/** So many jobs without an answer, one after another: Moodle is away. */
const SILENT_IN_A_ROW = 3;
/** No list of announcements on Moodle is followed further than this. */
const MOST_PAGES = 20;
/** So many texts are read before they are saved. */
const TEXTS_AT_ONCE = 10;

export type SyncParts = Readonly<{
  moodle: Moodle;
  database: Database;
  now: () => Date;
  /** False when the computer surely has no network. */
  online: () => boolean;
}>;

/**
 * One sync: the deadlines, then the announcements, then the material, so that
 * trouble with one leaves those before it alone (S-05, D-08). When a unit was
 * moved back too late to be in it, a second one follows, so that the unit is
 * read at once (P-18).
 */
export async function sync(parts: SyncParts): Promise<SyncOutcome | 'paused'> {
  const { database, now, online } = parts;
  const started = now().getTime();
  if (await materialUnderWay(database, pointInTime(started)))
    return readMaterial(parts, started);
  if (!(await newsUnderWay(database, pointInTime(started)))) {
    let outcome = await syncOnce(parts, started);
    if (outcome === 'done' && (await isUnitWaiting(database)))
      outcome = await syncOnce(parts, started);
    if (outcome !== 'done') return outcome;
    await beginNews(database, pointInTime(now().getTime()));
  }
  const outcome = await readNews(parts, started);
  if (outcome !== 'done' || !online()) return outcome;
  if (!(await beginMaterial(database, pointInTime(now().getTime()))))
    return outcome;
  return readMaterial(parts, started);
}

/**
 * Reads the pages of the weeks, then the texts that viewing does not tick. Each
 * is saved as it arrives. What is left is computed from what is saved, so this
 * goes on wherever it was stopped.
 */
async function readMaterial(
  parts: SyncParts,
  started: number,
): Promise<'done' | 'signedOut' | 'otherAccount' | 'paused'> {
  const { moodle, database, now, online } = parts;
  const at = await materialUnderWay(database, pointInTime(now().getTime()));
  if (at === undefined) return 'done';
  const end = async (outcome: 'done' | 'signedOut' | 'otherAccount') => {
    await endMaterial(database, at, outcome);
    return outcome;
  };
  if (!online()) return end('done');
  const session = await moodle.whoIsSignedIn();
  if (!session.ok)
    return end(session.reason === 'signedOut' ? 'signedOut' : 'done');
  if (!(await checkAccount(database, session.value.accountId)))
    return end('otherAccount');
  for (;;) {
    const open = stillAsked(
      await readAsks(database, at),
      await readMaterialJobs(database, at),
      at,
    );
    if (open.length === 0) return end('done');
    const stopped = await work(
      open,
      parts,
      started,
      (job) => readPiece(job, session.value, parts),
      (job) => database.materialJobs.put(job),
    );
    if (stopped === 'paused') return stopped;
    if (stopped) return end(stopped === 'signedOut' ? stopped : 'done');
  }
}

/**
 * What to try next: only what is asked for right now. A page that was read, or
 * whose unit was completed meanwhile, is not, whatever its job says.
 */
function stillAsked(
  asks: readonly Ask[],
  tried: readonly MaterialJob[],
  at: PointInTime,
): MaterialJob[] {
  const known = new Map(tried.map((job) => [job.id, job]));
  return openNews(
    planMaterial(asks, at).map((job) => known.get(job.id) ?? job),
  );
}

/** Going on makes no sense, and no page is to blame. */
const isOfSite = (reason: Reason) =>
  reason === 'signedOut' || reason === 'tooMany';

/** One try at one page. What fails twice is noted (P-21). */
async function readPiece(
  { reason: _, ...job }: MaterialJob,
  session: Session,
  { moodle, database, online }: SyncParts,
): Promise<MaterialJob> {
  const { at, ask } = job;
  const { unitId, week, item } = ask;
  const tries = job.tries + 1;
  let reason: Reason | undefined;
  if (item?.module === 'assign') {
    const graded = await moodle.gradedAt(session, unitId, item.id);
    if (!graded.ok) reason = graded.reason;
    else await saveGraded(database, unitId, item.id, graded.value, at);
  } else if (item) {
    const text = await moodle.text(session, unitId, item);
    if (!text.ok) reason = text.reason;
    else if (!(await saveText(database, unitId, item, text.value, at)))
      reason = 'changed';
  } else {
    const found = await moodle.week(session, unitId, week);
    if (!found.ok) reason = found.reason;
    // What is missing on it is noted with it.
    else await saveWeek(database, ask, found.value, at);
  }
  if (!reason) return { ...job, tries, found: true };
  // Trouble of the whole site says nothing about this page.
  const isOwn = !isOfSite(reason) && online();
  if (isOwn && tries > 1) await noteMissed(database, ask, at);
  return { ...job, tries, reason };
}

/**
 * Reads one text page or folder now, because the student opened it. This is
 * the only way to one that Moodle ticks when it is viewed (P-15 rule 4).
 */
export async function readItem(
  { moodle, database, now, online }: SyncParts,
  unitId: number,
  id: string,
): Promise<SyncOutcome> {
  const shelf = await readShelf(database, unitId);
  const piece = piecesOf(shelf?.sections ?? []).find((one) => one.id === id);
  if (!piece?.open || piece.gone || !isText(piece))
    throw new Error('This is no text that can be opened');
  if (!online()) return 'offline';
  const session = await moodle.whoIsSignedIn();
  if (!session.ok) return session.reason;
  if (!(await checkAccount(database, session.value.accountId)))
    return 'otherAccount';
  const text = await moodle.text(session.value, unitId, piece);
  if (!text.ok) return text.reason;
  const at = pointInTime(now().getTime());
  return (await saveText(database, unitId, piece, text.value, at))
    ? 'done'
    : 'changed';
}

/**
 * Reads one completed unit alone, because the student pressed "Sync now" in it
 * (P-18): what stands in it, its deadlines and its announcements. Nothing is
 * asked about another unit, and a sync that is under way is left as it is.
 */
export async function syncUnit(
  parts: SyncParts,
  unitId: number,
): Promise<SyncOutcome> {
  const { moodle, database, now, online } = parts;
  const started = now().getTime();
  const at = pointInTime(started);
  const fail = async (reason: Reason) => {
    if (reason === 'signedOut') await noteSignedOut(database, at);
    return reason;
  };
  if (!online()) return 'offline';
  const { unit, before } = await readAlone(database, unitId);
  if (!unit) throw new Error('This is no unit that can be read');
  const session = await moodle.whoIsSignedIn();
  if (!session.ok) return fail(session.reason);
  const { accountId } = session.value;
  if (!(await checkAccount(database, accountId))) return 'otherAccount';

  const { lists: _, ...asked } = unit;
  let jobs = planJobs([], [asked]);
  for (;;) {
    const [open] = openJobs(jobs, before);
    if (!open) break;
    jobs = [await doJob(open, moodle, session.value)];
    const [{ reason } = {}] = jobs;
    if (reason === 'signedOut' || reason === 'tooMany') return fail(reason);
  }
  const [job] = jobs;
  if (!job?.found) return job?.reason ?? 'unreachable';
  const saved = await saveAlone(database, {
    accountId,
    unitId,
    at,
    ...together(jobs, at),
  });
  if (saved === 'otherAccount') return saved;

  let news = planNews([unitId]);
  for (;;) {
    const [open] = openNews(news);
    if (!open) break;
    const read = await readUnitNews(open, session.value, parts, at, started);
    news = [read];
    if (read.reason === 'signedOut' || read.reason === 'tooMany')
      return fail(read.reason);
    // Out of time. What was read is saved, and the next press goes on.
    if (read.tries === open.tries) return 'unreachable';
  }
  const reason = news[0]?.found ? undefined : news[0]?.reason;
  const stopped = await readMaterialAlone(parts, session.value, unitId, at);
  if (stopped === 'signedOut' || stopped === 'tooMany') return fail(stopped);
  return reason ?? stopped ?? saved;
}

/**
 * The material of this one unit. Its jobs are not saved: when it is stopped,
 * the next press reads only what is left.
 */
async function readMaterialAlone(
  parts: SyncParts,
  session: Session,
  unitId: number,
  at: PointInTime,
): Promise<Reason | undefined> {
  const { database, now, online } = parts;
  const jobs = new Map<string, MaterialJob>();
  let silent = 0;
  for (;;) {
    const shelf = await readShelf(database, unitId);
    const asks: Ask[] = shelf ? materialToRead(shelf, at) : [];
    const [open] = stillAsked(asks, [...jobs.values()], at);
    if (!open) return undefined;
    if (now().getTime() - at >= RUN_ENDS_AFTER) return 'unreachable';
    const done = await readPiece(open, session, parts);
    jobs.set(done.id, done);
    silent = done.reason === 'unreachable' ? silent + 1 : 0;
    if (done.reason && isOfSite(done.reason)) return done.reason;
    if (silent >= SILENT_IN_A_ROW || (silent > 0 && !online()))
      return 'unreachable';
  }
}

/**
 * Reads the announcements of one unit after another. Each is saved as it
 * arrives, and one that fails is noted without a word about the deadlines.
 */
async function readNews(
  parts: SyncParts,
  started: number,
): Promise<'done' | 'signedOut' | 'otherAccount' | 'paused'> {
  const { moodle, database, now, online } = parts;
  const at =
    (await newsUnderWay(database, pointInTime(started))) ??
    pointInTime(now().getTime());
  const end = async (outcome: 'done' | 'signedOut' | 'otherAccount') => {
    await endNews(database, at, outcome);
    return outcome;
  };
  if ((await readNewsJobs(database)).length === 0 || !online())
    return end('done');
  const session = await moodle.whoIsSignedIn();
  if (!session.ok)
    return end(session.reason === 'signedOut' ? 'signedOut' : 'done');
  if (!(await checkAccount(database, session.value.accountId)))
    return end('otherAccount');
  for (;;) {
    const moves = await readMoves(database);
    const open = openNews(
      (await readNewsJobs(database)).filter(
        (job) => !isCompleted(moves, job.newsOf),
      ),
    );
    if (open.length === 0) return end('done');
    const stopped = await work(
      open,
      parts,
      started,
      (job) => readUnitNews(job, session.value, parts, at, started),
      (job) => saveJobs(database, [job]),
    );
    if (stopped === 'paused') return stopped;
    if (stopped) return end(stopped === 'signedOut' ? stopped : 'done');
  }
}

/** One try at the announcements of one unit. */
async function readUnitNews(
  { reason: _, ...job }: NewsJob,
  session: Session,
  { moodle, database, now }: SyncParts,
  at: PointInTime,
  started: number,
): Promise<NewsJob> {
  const unitId = job.newsOf;
  const unit = moodleUnit(unitId);
  const failed = (reason: Reason): NewsJob => ({
    ...job,
    tries: job.tries + 1,
    reason,
  });
  const done: NewsJob = { ...job, tries: job.tries + 1, found: true };
  const save = (announcements: readonly Found[], complete: boolean) =>
    saveAnnouncements(database, { unit, announcements, complete, at });

  const forum = await moodle.announcementForum(session, unitId);
  if (!forum.ok) return failed(forum.reason);
  if (forum.value.at === 'nowhere')
    return (await save([], true)) ? done : failed('changed');
  if (forum.value.at === 'elsewhere') {
    await saveElsewhere(database, unit, forum.value, at);
    return done;
  }
  const { saved, otherForums } = await readFeed(database, unit);
  const allForums = { path: `/mod/forum/index.php?id=${unitId}` };
  if (otherForums.includes(forum.value.id)) {
    await saveElsewhere(database, unit, allForums, at);
    return done;
  }
  const list = await readLines(moodle, session, unitId, forum.value);
  if (!list.ok) return failed(list.reason);
  if (list.value === 'otherKind') {
    await saveElsewhere(database, unit, allForums, at, forum.value.id);
    return done;
  }

  const { open, known } = toRead(list.value.lines, saved);
  const found: Found[] = [...known];
  let reason: Reason | undefined = list.value.complete ? undefined : 'changed';
  let unsaved: Found[] = [];
  for (const line of open) {
    // Saved so far, and not counted as a try: the next run goes on here.
    if (now().getTime() - started >= RUN_ENDS_AFTER) {
      if (unsaved.length > 0) await save(unsaved, false);
      return job;
    }
    const text = await moodle.announcement(
      session,
      unitId,
      line,
      forum.value.tracked,
    );
    if (!text.ok) {
      reason = text.reason;
      if (reason === 'changed' || reason === 'notAllowed') continue;
      break;
    }
    found.push(text.value);
    unsaved.push(text.value);
    if (unsaved.length < TEXTS_AT_ONCE) continue;
    await save(unsaved, false);
    unsaved = [];
  }
  const believed = await save(found, reason === undefined);
  return believed ? done : failed(reason ?? 'changed');
}

/** All pages of the list. Not complete when they do not end. */
async function readLines(
  moodle: Moodle,
  session: Session,
  unitId: number,
  forum: Extract<Forum, { at: 'forum' }>,
): Promise<Read<'otherKind' | { lines: NewsLine[]; complete: boolean }>> {
  const lines = new Map<number, NewsLine>();
  for (let page = 0; page < MOST_PAGES; page += 1) {
    const found = await moodle.announcementList(session, unitId, forum, page);
    if (!found.ok) return found;
    if (found.value === 'otherKind') return { ok: true, value: 'otherKind' };
    const before = lines.size;
    for (const line of found.value.lines) lines.set(line.id, line);
    if (!found.value.more)
      return {
        ok: true,
        value: { lines: [...lines.values()], complete: true },
      };
    // The same page again: the way to the next one is not the one we know.
    if (lines.size === before) break;
  }
  return { ok: true, value: { lines: [...lines.values()], complete: false } };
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
    const stopped = await work(
      open,
      parts,
      started,
      (job) => doJob(job, moodle, session.value),
      (job) => saveJobs(database, [job]),
    );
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
const isOver = async (job: Job | MaterialJob, database: Database) => {
  const unitId = unitOfJob(job);
  return unitId !== undefined && isCompleted(await readMoves(database), unitId);
};

async function jobsOfThisSemester(database: Database): Promise<DeadlineJob[]> {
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
async function work<J extends Job | MaterialJob>(
  jobs: readonly J[],
  { database, now, online }: SyncParts,
  started: number,
  doOne: (job: J) => Promise<J>,
  save: (job: J) => Promise<unknown>,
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
      const done = await doOne(job);
      await save(done);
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
  { reason: _, ...job }: DeadlineJob,
  moodle: Moodle,
  session: Session,
): Promise<DeadlineJob> {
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

type EdParts = SyncParts &
  RenewParts &
  Readonly<{
    ed: Ed;
    signIn: EdSignInKeeper;
    /** The student has just opened Unidock. */
    opened?: boolean;
  }>;

/**
 * Reads the account and the courses on Ed, then the announcements of each, then
 * the lessons, so that trouble with these leaves the others alone. It shares
 * nothing with the sync of Moodle, so either site can fail alone (G-03).
 *
 * Without a good sign-in it first tries once to get one, and only then notes
 * that the student is signed out: the page asks after the try, not before it.
 */
export async function syncEd(parts: EdParts): Promise<SyncOutcome> {
  const { signIn, database, now, opened = false } = parts;
  const at = pointInTime(now().getTime());
  let token = await signIn.read();
  const poor = !token || isRunningOut(signInEnds(token), at);
  if (poor) {
    await renewEd(parts, { opened });
    token = await signIn.read();
  }
  let outcome = token ? await readEd(token, parts, at) : 'signedOut';
  if (outcome === 'signedOut' && token) {
    // Refused, so it is of no more use (D-06). Any other failure keeps it.
    const refused = token;
    await signIn.forget(refused);
    if (!poor) {
      token = await signIn.read();
      // Unless a newer one has come meanwhile.
      if (!token) await renewEd(parts, { opened, refused });
      token = await signIn.read();
      if (token && token !== refused) outcome = await readEd(token, parts, at);
      // Ed's page can hand over the refused one again.
      if (token && outcome === 'signedOut') await signIn.forget(token);
    }
  }
  if (outcome === 'done') {
    const lasting = !!token && !isRunningOut(signInEnds(token), at);
    await endEdRead(database, at, lasting);
  }
  // Another account is noted where it is seen.
  else if (outcome !== 'otherAccount')
    await noteEdFailure(database, outcome, at);
  return outcome;
}

async function readEd(
  token: string,
  parts: EdParts,
  at: PointInTime,
): Promise<SyncOutcome> {
  const { ed, moodle, database, online } = parts;
  if (!online()) return 'offline';
  const account = await ed.account(token);
  if (!account.ok) return account.reason;
  // Before an Ed account is taken as the owner of the data, look whether
  // Moodle shows the same person as before (P-17).
  if ((await readEdState(database)).accountId === undefined) {
    const session = await moodle.whoIsSignedIn();
    if (session.ok) await checkAccount(database, session.value.accountId);
  }
  const saved = await saveCourses(database, { ...account.value, at });
  if (saved !== 'done') return saved;
  const trouble = await readAnnouncements(token, parts, at);
  if (trouble && !isOfOne(trouble)) return trouble;
  // The page of each unit says what is missing of its lessons. When Ed has had
  // enough requests, the next sync goes on where this one stopped (D-08).
  const lessons = await readLessons(token, parts, at);
  return lessons === 'signedOut' ? lessons : (trouble ?? 'done');
}

/**
 * The same for the announcements and lessons of one completed unit on Ed. A sign-in that
 * has ended is not renewed for it: the next sync does that.
 */
export async function syncEdUnit(
  parts: Pick<EdParts, 'ed' | 'signIn' | keyof SyncParts>,
  courseId: number,
): Promise<SyncOutcome> {
  const { ed, signIn, database, now, online } = parts;
  if (!online()) return 'offline';
  const course = await database.courses.get(courseId);
  if (!course) throw new Error('This is no course that can be read');
  const token = await signIn.read();
  if (!token) return 'signedOut';
  const account = await ed.account(token);
  if (!account.ok) return account.reason;
  const { accountId } = await readEdState(database);
  if (account.value.accountId !== accountId) return 'otherAccount';
  const at = pointInTime(now().getTime());
  const trouble = await readAnnouncements(token, parts, at, course);
  if (trouble && !isOfOne(trouble)) return trouble;
  const lessons = await readLessons(token, parts, at, course);
  return trouble ?? lessons ?? 'done';
}

/**
 * Reads the announcements of one course after another and saves each at once.
 * What failed gets a second try at the end (P-21). Gives back why not all were
 * read. One is enough: its silence would look like "no announcements".
 */
async function readAnnouncements(
  token: string,
  { ed, database, now, online }: Pick<EdParts, 'ed' | keyof SyncParts>,
  at: PointInTime,
  /** Only this one, also when it is completed. */
  alone?: SavedCourse,
): Promise<Exclude<SyncOutcome, 'done'> | undefined> {
  const chosen = async () =>
    coursesToRead(
      await database.courses.toArray(),
      await database.feeds.toArray(),
      await readMoves(database),
    );
  /** One that is completed during the sync is not asked for from then on. */
  const isOver = async ({ id }: EdCourse) =>
    !alone && (await readMoves(database)).get(edUnit(id))?.to === 'completed';
  let open = alone ? [alone] : await chosen();
  let reason: Reason | undefined;
  let silent = 0;
  for (const _ of ['first try', 'second try']) {
    const failed: SavedCourse[] = [];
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

/** It says nothing about the next request to the same site. */
const isOfOne = (reason: SyncOutcome) =>
  reason === 'changed' || reason === 'notAllowed';

/**
 * The list of the lessons of a course, or the slides of one of them, or the
 * student's own work on one of these.
 */
type EdStep = Readonly<{
  course: Pick<EdCourse, 'id'>;
  lesson?: ReadableLesson;
  work?: WorkAsk;
}>;

/**
 * Reads the list of each course, then the lessons that are new, changed, missed
 * or a week old, and last the quizzes and code tasks in them. Gives back why
 * not all were read.
 */
async function readLessons(
  token: string,
  parts: Pick<EdParts, 'ed' | keyof SyncParts>,
  at: PointInTime,
  /** Only this one, also when it is completed. */
  alone?: SavedCourse,
): Promise<Exclude<SyncOutcome, 'done'> | undefined> {
  const { database } = parts;
  const courses = alone
    ? [alone]
    : coursesToRead(
        await database.courses.toArray(),
        await database.feeds.toArray(),
        await readMoves(database),
      );
  const read = (steps: EdStep[]) => takeSteps(steps, token, parts, at, !!alone);
  const lists = await read(courses.map((course) => ({ course })));
  if (lists.reason && lists.stopped) return lists.reason;
  const stepsIn = async (
    find: (shelf: EdShelf) => Omit<EdStep, 'course'>[],
  ) => {
    const steps: EdStep[] = [];
    for (const course of courses) {
      const shelf = await readEdShelf(database, course.id);
      for (const step of shelf ? find(shelf) : [])
        steps.push({ course, ...step });
    }
    return steps;
  };
  const lessons = await read(
    await stepsIn((shelf) =>
      lessonsToRead(shelf, at).map((lesson) => ({ lesson })),
    ),
  );
  if (lessons.stopped) return lists.reason ?? lessons.reason;
  const work = await read(
    await stepsIn((shelf) =>
      workToRead(shelf, at).map((one) => ({ work: one })),
    ),
  );
  return lists.reason ?? lessons.reason ?? work.reason;
}

/** One after another. What failed gets a second try at the end (P-21). */
async function takeSteps(
  steps: readonly EdStep[],
  token: string,
  { ed, database, now, online }: Pick<EdParts, 'ed' | keyof SyncParts>,
  at: PointInTime,
  /** Also of a completed unit. */
  always: boolean,
): Promise<{ reason?: Exclude<SyncOutcome, 'done'>; stopped?: true }> {
  let open = steps;
  let reason: Reason | undefined;
  let silent = 0;
  for (const isLast of [false, true]) {
    const failed: EdStep[] = [];
    for (const step of open) {
      const { course, lesson, work } = step;
      if (now().getTime() - at >= RUN_ENDS_AFTER)
        return { reason: 'unreachable', stopped: true };
      const to = (await readMoves(database)).get(edUnit(course.id))?.to;
      if (!always && to === 'completed') continue;
      const why = await takeStep(step, token, ed, database, at);
      if (!why) {
        silent = 0;
        continue;
      }
      if (isOfSite(why)) return { reason: why, stopped: true };
      if (!online()) return { reason: 'offline', stopped: true };
      silent = why === 'unreachable' ? silent + 1 : 0;
      if (silent >= SILENT_IN_A_ROW) return { reason: why, stopped: true };
      if (isLast) await noteMissedOnEd(database, course.id, lesson?.id, work);
      failed.push(step);
      reason = why;
    }
    open = failed;
  }
  return open.length > 0 && reason ? { reason } : {};
}

/** Reads and saves one of them. Gives back why that did not work. */
async function takeStep(
  { course, lesson, work }: EdStep,
  token: string,
  ed: Ed,
  database: Database,
  at: PointInTime,
): Promise<Reason | undefined> {
  if (work?.task !== undefined) {
    const found = await ed.submission(token, work.lesson, work.task);
    if (!found.ok) return found.reason;
    return (await saveTask(database, course.id, work, found.value.last, at))
      ? undefined
      : 'changed';
  }
  if (work) {
    const questions = await ed.quiz(token, work.lesson, work.slide);
    if (!questions.ok) return questions.reason;
    return (await saveQuiz(database, course.id, work, questions.value, at))
      ? undefined
      : 'changed';
  }
  if (lesson) {
    const slides = await ed.slides(token, lesson);
    if (!slides.ok) return slides.reason;
    return (await saveSlides(database, course.id, lesson, slides.value, at))
      ? undefined
      : 'changed';
  }
  const list = await ed.lessons(token, course.id);
  if (!list.ok) return list.reason;
  return (await saveLessons(database, course.id, list.value, at))
    ? undefined
    : 'changed';
}

/**
 * Reads one lesson now with the student's own work, who opened it. Like the sync it leaves
 * no trace on Ed, and never asks for a timed one.
 */
export async function readLesson(
  {
    ed,
    signIn,
    database,
    now,
    online,
  }: Pick<EdParts, 'ed' | 'signIn' | keyof SyncParts>,
  courseId: number,
  id: number,
): Promise<SyncOutcome> {
  const shelf = await readEdShelf(database, courseId);
  const lesson = shelf?.list.lessons.find((one) => one.id === id);
  if (!lesson || !mayReadLesson(lesson))
    throw new Error('This is no lesson that can be opened');
  if (!online()) return 'offline';
  const token = await signIn.read();
  if (!token) return 'signedOut';
  const account = await ed.account(token);
  if (!account.ok) return account.reason;
  const { accountId } = await readEdState(database);
  if (account.value.accountId !== accountId) return 'otherAccount';
  const at = pointInTime(now().getTime());
  const course = { id: courseId };
  const why = await takeStep({ course, lesson }, token, ed, database, at);
  if (why) return why;
  // The lesson is there. What is missing of the work is said on its own slide.
  for (const work of workIn(lesson, await database.slides.get(id))) {
    const reason = await takeStep({ course, work }, token, ed, database, at);
    if (reason) await noteMissedOnEd(database, courseId, id, work);
    if (reason && isOfSite(reason)) break;
  }
  return 'done';
}

const result = <T>(answer: Read<T>) =>
  answer.ok ? { found: answer.value } : { reason: answer.reason };
