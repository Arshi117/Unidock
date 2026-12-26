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
  instance: 11,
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
  instance: 21,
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

const text = (value: unknown): Answer => ({
  kind: 'text',
  status: 200,
  text: typeof value === 'string' ? value : JSON.stringify(value),
});

export const callAnswer = (data: unknown) => text([{ error: false, data }]);
export const callFailure = (errorcode: string) =>
  text([{ error: true, exception: { message: 'Made up', errorcode } }]);

export const startPage = (userId: number, sesskey = 'madeUpKey1') =>
  text(
    `<html><head><script>
//<![CDATA[
var M = {}; M.yui = {};
M.cfg = {"wwwroot":"https:\\/\\/moodle.example","sesskey":"${sesskey}","usertimezone":"Australia\\/Melbourne","userId":${userId}};var yui1ConfigFn = function(me) {};
//]]>
</script></head><body></body></html>`,
  );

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
  /** An answer to give instead, for the requests it picks. */
  instead?: (request: MoodleRequest) => Answer | undefined;
};

/** A gate to the made-up Moodle that writes down every request. */
export function madeUpGate(moodle: MadeUpMoodle) {
  const requests: MoodleRequest[] = [];
  const answer = (request: MoodleRequest): Answer => {
    const instead = moodle.instead?.(request);
    if (instead) return instead;
    if ('page' in request)
      return moodle.userId ? startPage(moodle.userId) : { kind: 'redirect' };
    if (!moodle.userId) return callFailure('servicerequireslogin');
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
