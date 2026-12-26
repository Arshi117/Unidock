import type { Month } from '../core/time';
import type { Answer, MoodleRequest } from './gate';

/**
 * A made-up Moodle for tests: invented units, names and numbers, in the shape
 * of Moodle's public source (branch MOODLE_405_STABLE). No real answer was
 * copied.
 */

export const seconds = (iso: string) => Date.parse(iso) / 1000;

export const COURSES = {
  boats: {
    id: 101,
    fullname: 'ABC1234 Boats &amp; Tides - S2 2026',
    shortname: 'ABC1234_S2_2026',
  },
  knots: { id: 102, fullname: 'Knots', shortname: 'XYZ2001-XYZ5001_S2_2026' },
  lounge: { id: 103, fullname: 'Sailors’ lounge', shortname: 'lounge' },
};

export type MadeUpEvent = Record<string, unknown>;

export const essay: MadeUpEvent = {
  id: 1,
  name: 'Essay is due',
  activityname: 'Essay',
  modulename: 'assign',
  // Set by a teacher.
  userid: 900,
  url: 'https://learning.monash.edu/mod/assign/view.php?id=1011',
  eventtype: 'due',
  timestart: seconds('2026-11-06T12:55:00Z'),
  timeduration: 0,
  course: COURSES.boats,
};

export const quiz: MadeUpEvent = {
  ...essay,
  id: 2,
  name: 'Quiz 1 closes',
  activityname: 'Quiz 1',
  modulename: 'quiz',
  url: 'https://learning.monash.edu/mod/quiz/view.php?id=1021',
  eventtype: 'close',
  timestart: seconds('2026-11-20T01:00:00Z'),
  course: COURSES.knots,
};

export const outage: MadeUpEvent = {
  id: 3,
  name: 'Moodle is down for repairs',
  eventtype: 'site',
  timestart: seconds('2026-11-10T00:00:00Z'),
  timeduration: 3600,
};

/** An activity as it stands in the contents of a unit and in its list. */
export type MadeUpActivity = {
  unitId: number;
  cmid: number;
  module: string;
  name: string;
  /** What the list writes under "Due date" or "Quiz closes". */
  written?: string;
  /** What the list writes under "Submission" or "Grade". */
  state?: string;
  /** Moodle's completion state; missing when Moodle keeps no track. */
  completion?: 0 | 1 | 2 | 3;
  /** Named to the student, but not open yet: in no list. */
  closed?: boolean;
  /** Hidden from the student on Moodle too. */
  hidden?: boolean;
};

/** The same two, with the dates as Moodle writes them in Melbourne's time. */
export const essayWork: MadeUpActivity = {
  unitId: 101,
  cmid: 1011,
  module: 'assign',
  name: 'Essay',
  written: 'Friday, 6 November 2026, 11:55 PM',
  state: 'No submission',
  completion: 0,
};
export const quizWork: MadeUpActivity = {
  unitId: 102,
  cmid: 1021,
  module: 'quiz',
  name: 'Quiz 1',
  written: 'Friday, 20 November 2026, 12:00 PM',
  state: '',
};

/** The answer is JSON inside JSON, as Moodle sends it. */
export const contents = (activities: MadeUpActivity[]) =>
  JSON.stringify({
    course: { id: 1 },
    section: [],
    cm: activities.map(({ cmid, name, module, completion, ...rest }) => ({
      id: String(cmid),
      name,
      module,
      uservisible: !rest.closed && !rest.hidden,
      hascmrestrictions: rest.closed ?? false,
      istrackeduser: true,
      ...(completion === undefined
        ? {}
        : { completionstate: completion, isoverallcomplete: completion > 0 }),
    })),
  });

const TITLES = {
  assign: ['Section', 'Assignments', 'Due date', 'Submission', 'Grade'],
  quiz: ['Section', 'Name', 'Quiz closes', 'Grade'],
};

/** A unit's list page, with a rule between two sections as Moodle has it. */
export function listPage(
  kind: 'assign' | 'quiz',
  activities: MadeUpActivity[],
  { titles = TITLES[kind], userId = 7 } = {},
): string {
  const head = titles.map((title) => `<th scope="col">${title}</th>`).join('');
  const link = (one: MadeUpActivity) =>
    kind === 'assign'
      ? `<a href="https://learning.monash.edu/mod/assign/view.php?id=${one.cmid}">${one.name}</a>`
      : `<a href="view.php?id=${one.cmid}">${one.name}</a>`;
  const rows = activities.map((one) => {
    const cells = ['Week 1', link(one), one.written ?? '', one.state ?? ''];
    while (cells.length < titles.length) cells.push('');
    cells.length = titles.length;
    return `<tr>${cells.map((cell) => `<td class="cell">${cell}</td>`).join('')}</tr>`;
  });
  const rule = `<tr><td colspan="${titles.length}"><div class="tabledivider"></div></td></tr>`;
  const table =
    activities.length === 0
      ? '<div class="alert">There are none in this unit</div>'
      : `<table class="generaltable"><thead><tr>${head}</tr></thead><tbody>${rows.join(rule)}</tbody></table>`;
  return page(userId, `<div role="main">${table}</div>`);
}

const text = (value: unknown): Answer => ({
  kind: 'text',
  status: 200,
  text: typeof value === 'string' ? value : JSON.stringify(value),
});

export const callAnswer = (data: unknown) => text([{ error: false, data }]);
export const callFailure = (errorcode: string) =>
  text([{ error: true, exception: { message: 'Made up', errorcode } }]);

const page = (userId: number, body = '', sesskey = 'madeUpKey1') =>
  `<html><head><script>
//<![CDATA[
var M = {}; M.yui = {};
M.cfg = {"wwwroot":"https:\\/\\/moodle.example","sesskey":"${sesskey}","usertimezone":"Australia\\/Melbourne","userId":${userId}};var yui1ConfigFn = function(me) {};
//]]>
</script></head><body>${body}</body></html>`;

export const startPage = (userId: number, sesskey?: string) =>
  text(page(userId, '', sesskey));

/** A month with all its events on its first day, unless `days` says otherwise. */
export const monthView = (
  { year, month }: Month,
  events: MadeUpEvent[],
  days: MadeUpEvent[][] = [events],
) => ({
  date: { year, mon: month, mday: 1 },
  initialeventsloaded: true,
  weeks: [0, 1, 2, 3, 4].map((week) => ({
    days:
      week === 0 ? days.map((inDay) => ({ events: inDay })) : [{ events: [] }],
  })),
});

export type MadeUpMoodle = {
  /** Missing: signed out. */
  userId?: number;
  courses: unknown[];
  events: MadeUpEvent[];
  activities?: MadeUpActivity[];
  /** An answer to give instead, for the requests it picks. */
  instead?: (request: MoodleRequest) => Answer | undefined;
};

/** A gate to the made-up Moodle that writes down every request. */
export function madeUpGate(moodle: MadeUpMoodle) {
  const requests: MoodleRequest[] = [];
  const activities = moodle.activities ?? [essayWork, quizWork];
  const answer = (request: MoodleRequest): Answer => {
    const instead = moodle.instead?.(request);
    if (instead) return instead;
    if ('page' in request)
      return moodle.userId ? startPage(moodle.userId) : { kind: 'redirect' };
    if ('list' in request) {
      if (!moodle.userId) return { kind: 'redirect' };
      const inList = activities.filter(
        (one) =>
          one.unitId === request.unitId &&
          one.module === request.list &&
          !one.closed &&
          !one.hidden,
      );
      return text(listPage(request.list, inList, { userId: moodle.userId }));
    }
    if (!moodle.userId) return callFailure('servicerequireslogin');
    if (request.call === 'core_courseformat_get_state')
      return callAnswer(
        contents(
          activities.filter((one) => one.unitId === request.args.courseid),
        ),
      );
    if (request.call !== 'core_calendar_get_calendar_monthly_view')
      return callAnswer({ courses: moodle.courses, nextoffset: 0 });
    const asked = {
      year: Number(request.args.year),
      month: Number(request.args.month),
    };
    const inMonth = moodle.events.filter((event) => {
      const at = new Date(Number(event.timestart) * 1000);
      return (
        at.getUTCFullYear() === asked.year &&
        at.getUTCMonth() + 1 === asked.month
      );
    });
    return callAnswer(monthView(asked, inMonth));
  };
  const gate = async (request: MoodleRequest) => {
    requests.push(request);
    return answer(request);
  };
  return { gate, requests };
}
