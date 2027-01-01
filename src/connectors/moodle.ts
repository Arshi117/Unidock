import * as v from 'valibot';
import type { Forum, Found, NewsLine } from '../core/announcements';
import type { FoundDate, Item, Progress, Unit } from '../core/deadlines';
import type { MonthFound, UnitWork } from '../core/jobs';
import type { Piece, Section, TextFound, WeekFound } from '../core/material';
import { type Read, type Reason, read, unread } from '../core/reading';
import {
  fromUnixSeconds,
  isZone,
  type Month,
  type PointInTime,
} from '../core/time';
import { MOODLE_ORIGIN, unitCode } from '../university/monash';
import { leadsToEcho } from './echo360';
import type { Answer, Gate, MoodleCall, MoodleRequest } from './gate';
import {
  type ForumPage,
  findForum,
  readForumPage,
  readPost,
} from './moodle-announcements';
import { readGradedAt } from './moodle-assignment';
import { type GradePage, readGrades } from './moodle-grades';
import { type Line, type ListKind, pageNumber, readList } from './moodle-lists';
import { readFolderPage, readTextPage, readWeek } from './moodle-material';

/**
 * Who is signed in. The key belongs to one signed-in session: when somebody
 * else signs in during a sync, Moodle refuses it, so answers of two accounts
 * cannot mix.
 */
export type Session = Readonly<{
  accountId: number;
  sesskey: string;
  /**
   * The zone set in the account, in which Moodle writes dates on its pages.
   * Missing when the browser does not know it.
   */
  timeZone?: string;
}>;

export interface Moodle {
  whoIsSignedIn(): Promise<Read<Session>>;
  units(session: Session): Promise<Read<Unit[]>>;
  calendarMonth(session: Session, month: Month): Promise<Read<MonthFound>>;
  unitWork(session: Session, unitId: number): Promise<Read<UnitWork>>;
  /** Where the announcements of a unit stand. Opens no forum. */
  announcementForum(session: Session, unitId: number): Promise<Read<Forum>>;
  /** One page of their list. Marks nothing read. */
  announcementList(
    session: Session,
    unitId: number,
    forum: Extract<Forum, { at: 'forum' }>,
    pageNumber: number,
  ): Promise<Read<ForumPage | 'otherKind'>>;
  /** The text of one. Marks nothing read. */
  announcement(
    session: Session,
    unitId: number,
    line: NewsLine,
    tracked: boolean,
  ): Promise<Read<Found>>;
  /** What stands on the page of one week. Opens none of its items. */
  week(
    session: Session,
    unitId: number,
    week: number,
  ): Promise<Read<WeekFound>>;
  /** Opens a text page or a folder, which may tick it as viewed. */
  text(
    session: Session,
    unitId: number,
    item: Pick<Piece, 'id' | 'module'>,
  ): Promise<Read<TextFound>>;
  /** Opens the page of an assignment, which may tick it as viewed. */
  gradedAt(
    session: Session,
    unitId: number,
    id: Piece['id'],
  ): Promise<Read<{ at?: PointInTime }>>;
  /** Whether a tool leads to Echo360. Opens nothing but Moodle's own page. */
  isEcho(
    session: Session,
    unitId: number,
    id: Piece['id'],
  ): Promise<Read<boolean>>;
}

export function createMoodle(gate: Gate): Moodle {
  const call = async (
    name: MoodleCall,
    sesskey: string,
    args: Record<string, string | number | boolean>,
  ) => readCall(await gate({ call: name, args, sesskey }));

  const unitList = (sesskey: string) =>
    call(
      'core_course_get_enrolled_courses_by_timeline_classification',
      sesskey,
      // Units the student hid on Moodle's own overview have deadlines too.
      { classification: 'allincludinghidden', limit: 0, offset: 0 },
    );

  const contents = async ({ sesskey }: Session, unitId: number) =>
    readContents(
      await call('core_courseformat_get_state', sesskey, { courseid: unitId }),
    );

  /** What a page about one unit says, for the account the sync is for. */
  const textOf = async (
    answer: Answer,
    session: Session,
    unitId: number,
  ): Promise<Read<string>> => {
    if (answer.kind === 'redirect') {
      // Signed out meanwhile, or this list is closed to the student. The data
      // call tells the two apart (D-09).
      const other = await contents(session, unitId);
      return unread(other.ok ? 'notAllowed' : other.reason);
    }
    const owner = readSession(answer);
    if (!owner.ok) return owner;
    // A page comes for whoever is signed in now. It carries no key of ours, so
    // another account could answer; its pages must not be mixed in (P-17).
    if (
      owner.value.accountId !== session.accountId ||
      owner.value.sesskey !== session.sesskey
    )
      return unread('unreachable');
    return read(answer.kind === 'text' ? answer.text : '');
  };
  const pageText = async (
    session: Session,
    unitId: number,
    request: MoodleRequest,
  ) => textOf(await gate(request), session, unitId);

  const grades = async (
    session: Session,
    unitId: number,
  ): Promise<Read<GradePage | 'noPage'>> => {
    const answer = await gate({ list: 'grades', unitId });
    // In words of its own, on a page for this account, Moodle says that there
    // is no such page. Any other 404 says nothing.
    const isMissing = answer.kind === 'text' && answer.status === 404;
    const text = await textOf(
      isMissing ? { ...answer, status: 200 } : answer,
      session,
      unitId,
    );
    if (!text.ok) return text;
    return isMissing ? read('noPage') : readGrades(text.value);
  };

  const list = async (
    session: Session,
    kind: ListKind,
    unitId: number,
  ): Promise<Read<Line[]>> => {
    const text = await pageText(session, unitId, { list: kind, unitId });
    return text.ok ? readList(text.value, kind, session.timeZone) : text;
  };

  return {
    async whoIsSignedIn() {
      for (const page of ['dashboard', 'myCourses'] as const) {
        const answer = await gate({ page });
        if (answer.kind !== 'redirect') return readSession(answer);
      }
      // Both pages send us elsewhere. That alone does not prove a sign-out;
      // the data call says it in words (D-09). It needs no valid key for that.
      const answer = await unitList('none');
      return unread(answer.ok ? 'changed' : answer.reason);
    },
    async units({ sesskey }) {
      return readUnits(await unitList(sesskey));
    },
    async calendarMonth({ sesskey, accountId }, { year, month }) {
      const answer = await call(
        'core_calendar_get_calendar_monthly_view',
        sesskey,
        { year, month, includenavigation: false, mini: false },
      );
      return readMonth(answer, { year, month }, accountId);
    },
    async unitWork(session, unitId) {
      const inUnit = await contents(session, unitId);
      if (!inUnit.ok && stopsAll(inUnit.reason)) return inUnit;
      const lists: Partial<Record<ListKind, Line[]>> = {};
      let complete = inUnit.ok;
      for (const kind of ['assign', 'quiz'] as const) {
        // The unit's contents say what must be in a list, so an empty or cut
        // off one is noticed, and a list of nothing is not asked for.
        if (
          inUnit.ok &&
          !inUnit.value.entries.some(
            (entry) => entry.module === kind && entry.open,
          )
        )
          continue;
        const lines = await list(session, kind, unitId);
        if (lines.ok) lists[kind] = lines.value;
        else if (stopsAll(lines.reason)) return lines;
        else complete = false;
      }
      // Some units have no grade page. Without it the unit is read all the
      // same, and what was known of its marks stays (P-26, D-20).
      const page = await grades(session, unitId);
      if (
        !page.ok &&
        (page.reason === 'signedOut' || page.reason === 'tooMany')
      )
        return page;
      const found = page.ok ? page.value : undefined;
      const { marked, items } = found === 'noPage' ? {} : { ...found };
      return read({
        ...joinWork(
          unitId,
          inUnit.ok ? inUnit.value.entries : undefined,
          lists,
          complete,
        ),
        ...(inUnit.ok && inUnit.value.sections
          ? { material: inUnit.value.sections }
          : {}),
        ...(marked ? { marked: new Set([...marked].map(itemId)) } : {}),
        ...(items ? { grades: items } : {}),
        ...(found === 'noPage' ? { grades: found } : {}),
      });
    },
    async announcementForum(session, unitId) {
      const inUnit = await contents(session, unitId);
      if (!inUnit.ok) return inUnit;
      const forums = inUnit.value.entries.filter(
        (entry) => entry.module === 'forum' && entry.open,
      );
      if (forums.length === 0) return read({ at: 'nowhere' });
      const text = await pageText(session, unitId, { list: 'forum', unitId });
      return text.ok ? findForum(text.value, unitId, forums) : text;
    },
    async announcementList(session, unitId, forum, pageNumber) {
      const text = await pageText(session, unitId, {
        forumId: forum.id,
        pageNumber,
      });
      return text.ok ? readForumPage(text.value, forum, pageNumber) : text;
    },
    async announcement({ sesskey }, unitId, line, tracked) {
      const answer = await call('mod_forum_get_discussion_posts', sesskey, {
        discussionid: line.id,
        sortby: 'created',
        sortdirection: 'ASC',
      });
      return readPost(answer, unitId, line, tracked);
    },
    async week(session, unitId, week) {
      const text = await pageText(session, unitId, { weekOf: unitId, week });
      return text.ok ? readWeek(text.value, week) : text;
    },
    async text(session, unitId, { id, module }) {
      const cmid = Number(id.slice('moodle:'.length));
      if (module !== 'page' && module !== 'folder')
        throw new Error('This is no text that can be read');
      const text = await pageText(session, unitId, { text: module, cmid });
      if (!text.ok) return text;
      return module === 'page'
        ? readTextPage(text.value, cmid)
        : readFolderPage(text.value, cmid);
    },
    async gradedAt(session, unitId, id) {
      const assignment = Number(id.slice('moodle:'.length));
      const text = await pageText(session, unitId, { assignment });
      return text.ok
        ? readGradedAt(text.value, assignment, session.timeZone)
        : text;
    },
    async isEcho(session, unitId, id) {
      const answer = await gate({ tool: Number(id.slice('moodle:'.length)) });
      if (answer.kind === 'redirect') {
        const other = await contents(session, unitId);
        return unread(other.ok ? 'notAllowed' : other.reason);
      }
      // This page names no account. Nothing on it is given back that could
      // belong to another one.
      const reason = refusal(answer);
      if (reason) return unread(reason);
      return leadsToEcho(answer.kind === 'text' ? answer.text : '');
    },
  };
}

/** Reasons that hold for the whole of Moodle, not for one page of it. */
const stopsAll = (reason: Reason) =>
  reason === 'signedOut' || reason === 'unreachable' || reason === 'tooMany';

function refusal(answer: Answer): Reason | undefined {
  if (answer.kind === 'none') return 'unreachable';
  // A data call never sends us elsewhere, so this is not what we know.
  if (answer.kind === 'redirect') return 'changed';
  if (answer.status === 200) return undefined;
  if (answer.status === 401 || answer.status === 403) return 'notAllowed';
  if (answer.status === 429) return 'tooMany';
  if (answer.status >= 500) return 'unreachable';
  return 'changed';
}

const GUEST_ID = 1;
const Config = v.object({
  sesskey: v.pipe(v.string(), v.minLength(1)),
  userId: v.pipe(v.number(), v.integer()),
  usertimezone: v.optional(v.string()),
});

/** Every Moodle page carries its settings, `M.cfg = {…};`, in its head. */
export function readSession(answer: Answer): Read<Session> {
  const reason = refusal(answer);
  if (reason) return unread(reason);
  const text = answer.kind === 'text' ? answer.text : '';
  const config = v.safeParse(
    Config,
    parseJson(/M\.cfg\s*=\s*(\{.*?\})\s*;/s.exec(text)?.[1]),
  );
  if (!config.success) return unread('changed');
  const { userId, sesskey, usertimezone } = config.output;
  if (userId <= GUEST_ID) return unread('signedOut');
  const timeZone =
    usertimezone && isZone(usertimezone) ? { timeZone: usertimezone } : {};
  return read({ accountId: userId, sesskey, ...timeZone });
}

const Failure = v.object({
  error: v.literal(true),
  exception: v.object({ errorcode: v.string() }),
});
const CallAnswer = v.pipe(
  v.array(
    v.union([
      Failure,
      v.object({ error: v.literal(false), data: v.unknown() }),
    ]),
  ),
  v.length(1),
);
const WholeFailure = v.object({ errorcode: v.string() });

const REASON_OF_CODE: Record<string, Reason> = {
  servicerequireslogin: 'signedOut',
  requireloginerror: 'signedOut',
  // The session changed while we were reading: the next sync starts afresh.
  invalidsesskey: 'unreachable',
  accessexception: 'notAllowed',
  nopermissions: 'notAllowed',
  servicenotavailable: 'notAllowed',
};
const reasonOf = (code: string): Reason => REASON_OF_CODE[code] ?? 'changed';

/** What a data call says, still without a known shape. */
export function readCall(answer: Answer): Read<unknown> {
  const reason = refusal(answer);
  if (reason) return unread(reason);
  const json = parseJson(answer.kind === 'text' ? answer.text : undefined);
  const whole = v.safeParse(WholeFailure, json);
  if (whole.success) return unread(reasonOf(whole.output.errorcode));
  const parsed = v.safeParse(CallAnswer, json);
  const only = parsed.success ? parsed.output[0] : undefined;
  if (!only) return unread('changed');
  return only.error
    ? unread(reasonOf(only.exception.errorcode))
    : read(only.data);
}

const Id = v.pipe(v.number(), v.integer(), v.minValue(1));
const Course = v.object({
  id: Id,
  fullname: v.string(),
  shortname: v.string(),
});

function toUnit(course: v.InferOutput<typeof Course>): Unit {
  const name = plain(course.fullname);
  const code = unitCode(plain(course.shortname), name);
  return code ? { id: course.id, name, code } : { id: course.id, name };
}

export function readUnits(answer: Read<unknown>): Read<Unit[]> {
  if (!answer.ok) return answer;
  const parsed = v.safeParse(
    v.object({ courses: v.array(Course) }),
    answer.value,
  );
  return parsed.success
    ? read(parsed.output.courses.map(toUnit))
    : unread('changed');
}

/** Moodle writes the same number now as a number and now as a text. */
const AnyId = v.pipe(
  v.union([v.number(), v.string()]),
  v.transform(Number),
  Id,
);
const Contents = v.object({
  cm: v.array(
    v.object({
      id: AnyId,
      name: v.string(),
      module: v.string(),
      uservisible: v.boolean(),
      hascmrestrictions: v.boolean(),
      sectionnumber: v.optional(v.number()),
      // Both are missing where Moodle does not keep track.
      isoverallcomplete: v.optional(v.boolean()),
      completionstate: v.optional(v.number()),
    }),
  ),
});

type Entry = Readonly<{
  cmid: number;
  name: string;
  module: string;
  /** False for one that is named, but not open to the student yet. */
  open: boolean;
  done: boolean;
  /** Done because of a mark, not only ticked. */
  passed: boolean;
  /** Moodle keeps its completion. */
  isTracked: boolean;
  section?: number;
}>;

const Sections = v.object({
  section: v.array(
    v.object({
      id: AnyId,
      section: v.pipe(v.number(), v.integer(), v.minValue(0)),
      title: v.string(),
      cmlist: v.array(AnyId),
      current: v.optional(v.boolean()),
      hassummary: v.optional(v.boolean()),
      sectionurl: v.nullish(v.string()),
    }),
  ),
});

type Contained = Readonly<{
  entries: Entry[];
  /** Missing when the items were understood, but not where each one stands. */
  sections?: Section[];
}>;

/** Everything that stands on the page of a unit. */
export function readContents(answer: Read<unknown>): Read<Contained> {
  if (!answer.ok) return answer;
  const json =
    typeof answer.value === 'string' ? parseJson(answer.value) : undefined;
  const entries = readEntries(json);
  if (!entries) return unread('changed');
  const sections = readSections(json, entries);
  return read({ entries, ...(sections ? { sections } : {}) });
}

function readEntries(json: unknown): Entry[] | undefined {
  const parsed = v.safeParse(Contents, json);
  if (!parsed.success) return undefined;
  return (
    parsed.output.cm
      // The rest is hidden from the student on Moodle too.
      .filter((entry) => entry.uservisible || entry.hascmrestrictions)
      .map((entry) => ({
        cmid: entry.id,
        name: plain(entry.name),
        module: entry.module,
        open: entry.uservisible,
        done: entry.isoverallcomplete ?? false,
        passed: (entry.completionstate ?? 0) > 1,
        isTracked:
          entry.completionstate !== undefined ||
          entry.isoverallcomplete !== undefined,
        ...(entry.sectionnumber === undefined
          ? {}
          : { section: entry.sectionnumber }),
      }))
  );
}

/**
 * The sections with their items, in Moodle's order. An item that stands in none
 * of them would vanish in silence, so then nothing is given back (H-03).
 */
function readSections(
  json: unknown,
  entries: readonly Entry[],
): Section[] | undefined {
  const parsed = v.safeParse(Sections, json);
  if (!parsed.success) return undefined;
  const left = new Map(entries.map((entry) => [entry.cmid, entry]));
  const sections = parsed.output.section
    .toSorted((a, b) => a.section - b.section)
    .map((one): Section => {
      const { id, section, title, cmlist, current, hassummary } = one;
      const page = weekIn(one.sectionurl);
      const pieces: Piece[] = [];
      for (const cmid of cmlist) {
        const entry = left.get(cmid);
        // Hidden from the student, so it is not among the entries.
        if (!entry) continue;
        left.delete(cmid);
        const { name, module, open, isTracked, done } = entry;
        pieces.push({
          id: itemId(cmid),
          name,
          module,
          open,
          tracked: isTracked,
          done,
        });
      }
      return {
        id,
        number: section,
        title: plain(title),
        ...(current ? { current } : {}),
        ...(hassummary ? { hasText: true } : {}),
        ...(page === undefined || page === section ? {} : { page }),
        pieces,
      };
    });
  return left.size === 0 ? sections : undefined;
}

/** The number in "/course/view.php?id=1&section=5", the way to a week. */
function weekIn(link: string | null | undefined): number | undefined {
  if (!link || !URL.canParse(link, MOODLE_ORIGIN)) return undefined;
  const { origin, pathname, searchParams } = new URL(link, MOODLE_ORIGIN);
  const week = searchParams.get('section') ?? '';
  return origin === MOODLE_ORIGIN &&
    pathname === '/course/view.php' &&
    /^[1-9]\d{0,8}$/.test(week)
    ? Number(week)
    : undefined;
}

const itemId = (cmid: number) => `moodle:${cmid}` as const;
const itemPath = (module: string, cmid: number) =>
  `/mod/${module}/view.php?id=${cmid}`;

/** The list's own words come first, then Moodle's tick (P-15). */
function progressOf(
  entry: Entry | undefined,
  line: Line | undefined,
): Progress | undefined {
  if (line?.progress === 'submitted') return 'submitted';
  if (!entry?.done) return line?.progress;
  return line?.nothingSubmitted && !entry.passed
    ? 'completeUnsubmitted'
    : 'complete';
}

/**
 * Puts the unit's contents and its two lists together, so that each assignment
 * and quiz ends as dated, without a date, unreadable or closed (P-20).
 */
function joinWork(
  unitId: number,
  contents: readonly Entry[] | undefined,
  lists: Partial<Record<ListKind, Line[]>>,
  complete: boolean,
): UnitWork {
  const items: Item[] = [];
  const dates: FoundDate[] = [];
  let missing = false;
  for (const kind of ['assign', 'quiz'] as const) {
    const lines = new Map(lists[kind]?.map((line) => [line.cmid, line]));
    const entries = new Map(
      contents
        ?.filter((entry) => entry.module === kind)
        .map((entry) => [entry.cmid, entry]),
    );
    for (const cmid of new Set([...entries.keys(), ...lines.keys()])) {
      const entry = entries.get(cmid);
      const line = lines.get(cmid);
      const id = itemId(cmid);
      const closed = !line && entry && !entry.open;
      if (!line && !closed) missing = true;
      const progress = progressOf(entry, line);
      items.push({
        id,
        unitId,
        name: line?.name || entry?.name || '',
        module: kind,
        path: itemPath(kind, cmid),
        list: closed
          ? 'closed'
          : !line || line.date === 'unreadable'
            ? 'unreadable'
            : line.date === 'none'
              ? 'noDate'
              : 'dated',
        ...(progress ? { progress } : {}),
      });
      if (typeof line?.date === 'number')
        dates.push({
          id: `list:${cmid}`,
          itemId: id,
          source: 'list',
          kind: 'due',
          at: line.date,
        });
    }
  }
  return {
    complete: complete && !missing,
    items,
    dates,
    done: new Set(
      contents?.filter((entry) => entry.done).map(({ cmid }) => itemId(cmid)),
    ),
    ...(contents
      ? {
          tracked: new Map(
            contents.map(({ cmid, isTracked }) => [itemId(cmid), isTracked]),
          ),
        }
      : {}),
  };
}

const CalendarEvent = v.object({
  id: Id,
  name: v.string(),
  eventtype: v.string(),
  timestart: v.number(),
  timeduration: v.number(),
  userid: v.nullish(v.number()),
  modulename: v.nullish(v.string()),
  url: v.nullish(v.string()),
  activityname: v.nullish(v.string()),
  course: v.nullish(Course),
});
const MonthView = v.object({
  date: v.object({ year: v.number(), mon: v.number() }),
  // False when Moodle sends the empty frame of a month and its events later.
  initialeventsloaded: v.literal(true),
  weeks: v.pipe(
    v.array(
      v.object({
        days: v.array(v.object({ events: v.array(CalendarEvent) })),
      }),
    ),
    v.minLength(4),
  ),
});

/**
 * Events of an activity that are no deadline for the student. A kind that is
 * not listed here counts as a deadline, so an unknown one shows up instead of
 * vanishing (H-03).
 */
const NO_DEADLINE = new Set([
  'open',
  'opensubmission',
  'openassessment',
  // The teacher's date for marking.
  'gradingdue',
]);

/** Kinds of date that are more, or less, than a deadline for everybody. */
const KIND: Record<string, FoundDate['kind']> = {
  extension: 'extension',
  // Moodle's "should be completed", without a consequence.
  expectcompletionon: 'suggested',
};

function isDeadline(event: v.InferOutput<typeof CalendarEvent>): boolean {
  // Without an activity: outage notices, class events, own notes.
  if (!event.modulename) return false;
  // One event from opening to closing: its end is the deadline.
  if (event.eventtype === 'open') return event.timeduration > 0;
  return !NO_DEADLINE.has(event.eventtype);
}

/**
 * Whose date it is. Moodle keeps a date set for one student beside the general
 * one, as a second event that belongs to that student.
 */
const kindOf = (event: v.InferOutput<typeof CalendarEvent>, me: number) =>
  KIND[event.eventtype] ?? (event.userid === me ? 'own' : 'due');

export function readMonth(
  answer: Read<unknown>,
  asked: Month,
  accountId: number,
): Read<MonthFound> {
  if (!answer.ok) return answer;
  const parsed = v.safeParse(MonthView, answer.value);
  if (!parsed.success) return unread('changed');
  const { date, weeks } = parsed.output;
  if (date.year !== asked.year || date.mon !== asked.month)
    return unread('changed');

  const units = new Map<number, Unit>();
  const items = new Map<string, Item>();
  const dates = new Map<string, FoundDate>();
  for (const event of weeks.flatMap((w) => w.days.flatMap((d) => d.events))) {
    if (!isDeadline(event)) continue;
    const at = fromUnixSeconds(event.timestart + event.timeduration);
    // A deadline we cannot place must not be dropped in silence.
    const module = event.modulename ?? '';
    const cmid = pageNumber(event.url ?? undefined, module);
    if (!at || !cmid || !event.course) return unread('changed');
    units.set(event.course.id, toUnit(event.course));
    items.set(itemId(cmid), {
      id: itemId(cmid),
      unitId: event.course.id,
      name: plain(event.activityname || event.name),
      module,
      path: itemPath(module, cmid),
    });
    // An event that lasts several days stands in each of them.
    const id = `calendar:${event.id}`;
    dates.set(id, {
      id,
      itemId: itemId(cmid),
      source: 'calendar',
      kind: kindOf(event, accountId),
      at,
    });
  }
  return read({
    units: [...units.values()],
    items: [...items.values()],
    dates: [...dates.values()],
  });
}

function parseJson(text: string | undefined): unknown {
  try {
    return JSON.parse(text ?? '');
  } catch {
    return undefined;
  }
}

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#039;': "'",
  '&#39;': "'",
  '&nbsp;': ' ',
};

/** Moodle sends names ready for a web page; the screen wants the plain text. */
function plain(text: string): string {
  return text
    .replace(/&(?:amp|lt|gt|quot|nbsp|#0?39);/g, (all) => ENTITIES[all] ?? all)
    .trim();
}
