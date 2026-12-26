import { describe, expect, test } from 'vitest';
import { read, unread } from '../core/reading';
import type { Answer } from './gate';
import {
  createMoodle,
  readCall,
  readMonth,
  readSession,
  readUnits,
} from './moodle';
import {
  COURSES,
  callAnswer,
  callFailure,
  essay,
  madeUpGate,
  monthView,
  outage,
  quiz,
  seconds,
  startPage,
} from './moodle.fixture';

const NOVEMBER = { year: 2026, month: 11 };
const status = (code: number): Answer => ({
  kind: 'text',
  status: code,
  text: '',
});

describe('who is signed in', () => {
  test('the account and the key are read from Moodle’s start page', () => {
    expect(readSession(startPage(7, 'abc'))).toEqual(
      read({ accountId: 7, sesskey: 'abc' }),
    );
  });

  test('a visitor or guest is nobody', () => {
    expect(readSession(startPage(0))).toEqual(unread('signedOut'));
    expect(readSession(startPage(1))).toEqual(unread('signedOut'));
  });

  test('a page without the known settings is “changed”, never “nobody”', () => {
    const page = (text: string): Answer => ({
      kind: 'text',
      status: 200,
      text,
    });
    expect(readSession(page('<html></html>'))).toEqual(unread('changed'));
    expect(readSession(page('M.cfg = {"sesskey":"a"};'))).toEqual(
      unread('changed'),
    );
    expect(readSession(page('M.cfg = {broken};'))).toEqual(unread('changed'));
  });

  test('signed out is believed only when the data call says it', async () => {
    const { gate, requests } = madeUpGate({ courses: [], events: [] });
    expect(await createMoodle(gate).whoIsSignedIn()).toEqual(
      unread('signedOut'),
    );
    expect(requests).toHaveLength(3);
  });

  test('sent elsewhere while signed in is not taken for signed out', async () => {
    const { gate } = madeUpGate({
      courses: [],
      events: [],
      instead: (request) =>
        'page' in request
          ? { kind: 'redirect' }
          : callFailure('invalidsesskey'),
    });
    expect((await createMoodle(gate).whoIsSignedIn()).ok).toBe(false);
    expect(await createMoodle(gate).whoIsSignedIn()).not.toEqual(
      unread('signedOut'),
    );
  });

  test('the second start page is used when the first sends us elsewhere', async () => {
    const { gate } = madeUpGate({
      userId: 7,
      courses: [],
      events: [],
      instead: (request) =>
        'page' in request && request.page === 'dashboard'
          ? { kind: 'redirect' }
          : undefined,
    });
    expect(await createMoodle(gate).whoIsSignedIn()).toMatchObject({
      ok: true,
      value: { accountId: 7 },
    });
  });
});

describe('a data call', () => {
  test.each([
    [callFailure('servicerequireslogin'), 'signedOut'],
    [callFailure('nopermissions'), 'notAllowed'],
    [callFailure('somethingnew'), 'changed'],
    [{ kind: 'none' } as Answer, 'unreachable'],
    [{ kind: 'redirect' } as Answer, 'changed'],
    [status(403), 'notAllowed'],
    [status(404), 'changed'],
    [status(429), 'unreachable'],
    [status(503), 'unreachable'],
    [{ kind: 'text', status: 200, text: '<html>' } as Answer, 'changed'],
    [{ kind: 'text', status: 200, text: '[]' } as Answer, 'changed'],
    [
      {
        kind: 'text',
        status: 200,
        text: '{"error":"x","errorcode":"servicerequireslogin"}',
      } as Answer,
      'signedOut',
    ],
  ] as const)('%o gives the reason %s', (answer, reason) => {
    expect(readCall(answer)).toEqual(unread(reason));
  });

  test('its data is passed on', () => {
    expect(readCall(callAnswer({ a: 1 }))).toEqual(read({ a: 1 }));
  });
});

describe('units', () => {
  test('names are plain text, and a page without a unit code has none', () => {
    expect(readUnits(read({ courses: Object.values(COURSES) }))).toEqual(
      read([
        { id: 101, name: 'ABC1234 Boats & Tides - S2 2026', code: 'ABC1234' },
        { id: 102, name: 'Knots', code: 'XYZ2001/XYZ5001' },
        { id: 103, name: 'Sailors’ lounge' },
      ]),
    );
  });

  test('no units is a list; an altered answer is a reason', () => {
    expect(readUnits(read({ courses: [] }))).toEqual(read([]));
    expect(readUnits(read({}))).toEqual(unread('changed'));
    expect(readUnits(read({ courses: [{ id: 1 }] }))).toEqual(
      unread('changed'),
    );
    expect(readUnits(unread('signedOut'))).toEqual(unread('signedOut'));
  });
});

describe('a month of the calendar', () => {
  const month = (events: Record<string, unknown>[]) =>
    readMonth(read(monthView(NOVEMBER, events)), NOVEMBER);

  test('assignments and quizzes are found with their unit and date', () => {
    expect(month([essay, quiz])).toEqual(
      read({
        units: [
          { id: 101, name: 'ABC1234 Boats & Tides - S2 2026', code: 'ABC1234' },
          { id: 102, name: 'Knots', code: 'XYZ2001/XYZ5001' },
        ],
        items: [
          { id: 'moodle:assign:11', unitId: 101, name: 'Essay' },
          { id: 'moodle:quiz:21', unitId: 102, name: 'Quiz 1' },
        ],
        dates: [
          {
            id: 'calendar:1',
            itemId: 'moodle:assign:11',
            source: 'calendar',
            at: Date.parse('2026-11-06T12:55:00Z'),
          },
          {
            id: 'calendar:2',
            itemId: 'moodle:quiz:21',
            source: 'calendar',
            at: Date.parse('2026-11-20T01:00:00Z'),
          },
        ],
      }),
    );
  });

  const found = (events: Record<string, unknown>[]) => {
    const result = month(events);
    return result.ok
      ? result.value.dates.map((date) => date.id)
      : result.reason;
  };

  test('a month without events is empty, not a failure', () => {
    expect(found([])).toEqual([]);
  });

  test('opening times, reminders and notices are no deadlines', () => {
    expect(
      found([
        outage,
        { ...quiz, eventtype: 'open' },
        { ...essay, eventtype: 'gradingdue' },
        { ...essay, eventtype: 'expectcompletionon' },
        {
          ...outage,
          modulename: null,
          instance: null,
          course: COURSES.boats,
          eventtype: 'course',
        },
      ]),
    ).toEqual([]);
  });

  test('an unknown kind of activity date is shown rather than dropped', () => {
    expect(
      found([{ ...essay, modulename: 'newthing', eventtype: 'finish' }]),
    ).toEqual(['calendar:1']);
  });

  test('one event from opening to closing is due at its end', () => {
    const result = month([{ ...quiz, eventtype: 'open', timeduration: 7200 }]);
    expect(result.ok && result.value.dates[0]?.at).toBe(
      (seconds('2026-11-20T01:00:00Z') + 7200) * 1000,
    );
  });

  test('two dates for one assignment are both kept', () => {
    const own = { ...essay, id: 9, timestart: seconds('2026-11-03T12:55:00Z') };
    const result = month([essay, own]);
    expect(result.ok && result.value.items).toHaveLength(1);
    expect(result.ok && result.value.dates).toHaveLength(2);
  });

  test('an event that stands in several days counts once', () => {
    const days = readMonth(
      read(monthView(NOVEMBER, [], [[essay], [essay]])),
      NOVEMBER,
    );
    expect(days.ok && days.value.dates).toHaveLength(1);
  });

  test.each([
    ['another month than asked', monthView({ year: 2026, month: 10 }, [essay])],
    [
      'a month whose events are not loaded',
      { ...monthView(NOVEMBER, []), initialeventsloaded: false },
    ],
    ['no weeks', { ...monthView(NOVEMBER, []), weeks: [] }],
    [
      'a deadline without a date',
      monthView(NOVEMBER, [{ ...essay, timestart: 0 }]),
    ],
    [
      'a deadline without a course',
      monthView(NOVEMBER, [{ ...essay, course: undefined }]),
    ],
    [
      'an event of another shape',
      monthView(NOVEMBER, [{ ...essay, timestart: 'soon' }]),
    ],
    ['something else', 'maintenance'],
  ])('%s is “changed”, never empty', (_, data) => {
    expect(readMonth(read(data), NOVEMBER)).toEqual(unread('changed'));
  });
});
