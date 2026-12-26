import * as v from 'valibot';
import type { FoundDate, Item, Unit } from '../core/deadlines';
import { type Read, type Reason, read, unread } from '../core/reading';
import { fromUnixSeconds, type Month } from '../core/time';
import { unitCode } from '../university/monash';
import type { Answer, Gate, MoodleCall } from './gate';

/**
 * Who is signed in. The key belongs to one signed-in session: when somebody
 * else signs in during a sync, Moodle refuses it, so answers of two accounts
 * cannot mix.
 */
export type Session = Readonly<{ accountId: number; sesskey: string }>;

export type CalendarMonth = Readonly<{
  units: Unit[];
  items: Item[];
  dates: FoundDate[];
}>;

export interface Moodle {
  whoIsSignedIn(): Promise<Read<Session>>;
  units(session: Session): Promise<Read<Unit[]>>;
  calendarMonth(session: Session, month: Month): Promise<Read<CalendarMonth>>;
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
    async calendarMonth({ sesskey }, { year, month }) {
      const answer = await call(
        'core_calendar_get_calendar_monthly_view',
        sesskey,
        { year, month, includenavigation: false, mini: false },
      );
      return readMonth(answer, { year, month });
    },
  };
}

function refusal(answer: Answer): Reason | undefined {
  if (answer.kind === 'none') return 'unreachable';
  // A data call never sends us elsewhere, so this is not what we know.
  if (answer.kind === 'redirect') return 'changed';
  if (answer.status === 200) return undefined;
  if (answer.status === 401 || answer.status === 403) return 'notAllowed';
  if (answer.status === 429 || answer.status >= 500) return 'unreachable';
  return 'changed';
}

const GUEST_ID = 1;
const Config = v.object({
  sesskey: v.pipe(v.string(), v.minLength(1)),
  userId: v.pipe(v.number(), v.integer()),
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
  const { userId, sesskey } = config.output;
  if (userId <= GUEST_ID) return unread('signedOut');
  return read({ accountId: userId, sesskey });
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

const CalendarEvent = v.object({
  id: Id,
  name: v.string(),
  eventtype: v.string(),
  timestart: v.number(),
  timeduration: v.number(),
  modulename: v.nullish(v.string()),
  instance: v.nullish(Id),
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
  // Moodle's reminder to tick something off.
  'expectcompletionon',
]);

function isDeadline(event: v.InferOutput<typeof CalendarEvent>): boolean {
  // Without an activity: outage notices, class events, own notes.
  if (!event.modulename) return false;
  // One event from opening to closing: its end is the deadline.
  if (event.eventtype === 'open') return event.timeduration > 0;
  return !NO_DEADLINE.has(event.eventtype);
}

export function readMonth(
  answer: Read<unknown>,
  asked: Month,
): Read<CalendarMonth> {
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
    if (!at || !event.instance || !event.course) return unread('changed');
    const itemId = `moodle:${event.modulename}:${event.instance}`;
    units.set(event.course.id, toUnit(event.course));
    items.set(itemId, {
      id: itemId,
      unitId: event.course.id,
      name: plain(event.activityname || event.name),
    });
    // An event that lasts several days stands in each of them.
    const id = `calendar:${event.id}`;
    dates.set(id, { id, itemId, source: 'calendar', at });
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
