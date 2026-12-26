import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, expect, test } from 'vitest';
import type { Answer } from '../connectors/gate';
import { createMoodle } from '../connectors/moodle';
import {
  COURSES,
  callFailure,
  essay,
  type MadeUpMoodle,
  madeUpGate,
  outage,
  quiz,
} from '../connectors/moodle.fixture';
import { type Database, openDatabase } from '../store/database';
import { readOverview } from '../store/moodle';
import { syncOnce } from './run';

let database: Database;
beforeEach(async () => {
  await Dexie.delete('unidock');
  database = await openDatabase();
});
afterEach(() => database.close());

const signedIn: MadeUpMoodle = {
  userId: 7,
  courses: Object.values(COURSES),
  events: [essay, quiz, outage],
};

let clock = Date.UTC(2026, 10, 15);
async function sync(moodle: MadeUpMoodle) {
  clock += 60_000;
  const { gate, requests } = madeUpGate(moodle);
  let calls = 0;
  const outcome = await syncOnce({
    moodle: createMoodle(gate),
    database,
    now: () => new Date(clock),
    stillHere: () => {
      calls += 1;
    },
  });
  return { outcome, requests, calls };
}
const names = async () =>
  (await readOverview(database)).rows.map(
    (row) => `${row.unit} ${row.name}${row.gone ? ' (gone)' : ''}`,
  );

const BOTH = ['ABC1234 Essay', 'XYZ2001/XYZ5001 Quiz 1'];

test('a sync reads account, units and twelve months, and shows the deadlines', async () => {
  const { outcome, requests, calls } = await sync(signedIn);
  expect(outcome).toBe('done');
  expect(await names()).toEqual(BOTH);
  expect(requests.map((r) => ('page' in r ? r.page : r.call))).toEqual([
    'dashboard',
    'core_course_get_enrolled_courses_by_timeline_classification',
    ...Array(12).fill('core_calendar_get_calendar_monthly_view'),
  ]);
  const months = requests.flatMap((r) =>
    'call' in r && r.args.year ? [`${r.args.year}-${r.args.month}`] : [],
  );
  expect([months[0], months.at(-1)]).toEqual(['2026-6', '2027-5']);
  // Enough small calls to keep the background program alive (D-08).
  expect(calls).toBe(8);
});

test.each<[string, Partial<MadeUpMoodle>, string]>([
  ['signed out', { userId: 0 }, 'signedOut'],
  ['offline', { instead: () => ({ kind: 'none' }) }, 'unreachable'],
  [
    'signed out half way',
    {
      instead: (r) =>
        'call' in r && r.args.month === 11
          ? callFailure('servicerequireslogin')
          : undefined,
    },
    'signedOut',
  ],
  [
    'one month of the calendar altered',
    {
      instead: (r): Answer | undefined =>
        'call' in r && r.args.month === 2
          ? { kind: 'text', status: 200, text: '[{}]' }
          : undefined,
    },
    'changed',
  ],
  ['a calendar that is suddenly empty', { events: [] }, 'changed'],
  [
    'a unit list that is suddenly empty',
    { courses: [], events: [] },
    'changed',
  ],
])(
  '%s: the list stays as it was and the reason is kept',
  async (_, change, reason) => {
    await sync(signedIn);
    const before = await readOverview(database);
    const { outcome } = await sync({ ...signedIn, ...change });
    expect(outcome).toBe(reason);
    expect(await readOverview(database)).toEqual({
      ...before,
      lastTry: reason,
    });
  },
);

test('a new student with an empty calendar gets an empty list, not a failure', async () => {
  const { outcome } = await sync({ ...signedIn, courses: [], events: [] });
  expect(outcome).toBe('done');
  expect(await readOverview(database)).toMatchObject({
    rows: [],
    hidden: false,
  });
});

test('another account: nothing more is asked, nothing is saved, what is saved is hidden', async () => {
  await sync(signedIn);
  const { outcome, requests } = await sync({
    userId: 8,
    courses: [{ id: 500, fullname: 'Other', shortname: 'QQQ1111' }],
    events: [{ ...essay, id: 90, activityname: 'Not yours' }],
  });
  expect(outcome).toBe('otherAccount');
  expect(requests).toHaveLength(1);
  expect(await readOverview(database)).toEqual({
    rows: [],
    hidden: true,
    lastTry: 'otherAccount',
  });

  // Signing out does not bring it back; the first account does (P-17).
  await sync({ ...signedIn, userId: 0 });
  expect(await readOverview(database)).toMatchObject({
    rows: [],
    hidden: true,
  });
  await sync(signedIn);
  expect(await names()).toEqual(BOTH);
});

test('a deadline that leaves the calendar stays and says so; a moved one moves', async () => {
  await sync(signedIn);
  await sync({ ...signedIn, events: [quiz] });
  expect(await names()).toEqual([
    'ABC1234 Essay (gone)',
    'XYZ2001/XYZ5001 Quiz 1',
  ]);

  const moved = { ...essay, id: 77, timestart: Number(quiz.timestart) + 60 };
  await sync({ ...signedIn, events: [quiz, moved] });
  expect(await names()).toEqual(['XYZ2001/XYZ5001 Quiz 1', 'ABC1234 Essay']);
});
