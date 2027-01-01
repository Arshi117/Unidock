import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { createEcho360 } from '../connectors/echo360';
import {
  ECHO_HOME,
  lectureEntry,
  listOf,
  madeUpEcho,
  OTHER_SECTION,
  SECTION,
} from '../connectors/echo360.fixture';
import type { Answer } from '../connectors/gate';
import { createMoodle } from '../connectors/moodle';
import {
  COURSES,
  type MadeUpActivity,
  type MadeUpMoodle,
  madeUpGate,
} from '../connectors/moodle.fixture';
import { recordingsOf } from '../core/videos';
import { type Database, openDatabase } from '../store/database';
import { readUnit } from '../store/material';
import { readOverview } from '../store/moodle';
import { readRecordings } from './recordings';
import { sync } from './run';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const ECHO = 'https://echo360.net.au/lti/5';

let database: Database;
let clock: number;
/** The student is signed in to Echo360 in this browser. */
let signedIn: boolean;
/** Where the tab stands after this long; it signs in when it gets there. */
let way: { after: number; address: string | undefined }[];
/** What was done to the browser, in order. */
let done: string[];
let hasWindow: boolean;
/** Kept until the browser is closed. */
let failed: Set<string>;
beforeEach(async () => {
  await Dexie.delete('unidock');
  database = await openDatabase();
  clock = Date.UTC(2026, 9, 14);
  signedIn = false;
  way = [{ after: 7500, address: ECHO_HOME }];
  done = [];
  hasWindow = true;
  failed = new Set();
});
afterEach(() => database.close());

const tool = (cmid: number, more: Partial<MadeUpActivity> = {}) => ({
  unitId: 101,
  cmid,
  module: 'lti',
  name: `Tool ${cmid}`,
  completion: 0 as const,
  leadsTo: ECHO,
  ...more,
});
const moodleWith = (
  activities: MadeUpActivity[],
  more: Partial<MadeUpMoodle> = {},
) =>
  madeUpGate({
    userId: 7,
    courses: Object.values(COURSES),
    events: [],
    activities,
    ...more,
  });

async function syncMoodle(activities: MadeUpActivity[]) {
  clock += MINUTE;
  const { gate } = moodleWith(activities);
  const outcome = await sync({
    moodle: createMoodle(gate),
    database,
    now: () => new Date(clock),
    online: () => true,
  });
  expect(outcome).toBe('done');
}

/** The student opens the videos of unit 101. */
async function open(
  activities: MadeUpActivity[],
  {
    again = false,
    online = true,
    answer,
    ...moodle
  }: Partial<MadeUpMoodle> & {
    again?: boolean;
    online?: boolean;
    answer?: (section: string) => Answer;
  } = {},
) {
  clock += MINUTE;
  const site = moodleWith(activities, moodle);
  const echo = madeUpEcho(() => signedIn, answer);
  let openedAt = 0;
  let address: string | undefined;
  const outcome = await readRecordings(
    {
      moodle: createMoodle(site.gate),
      echo: createEcho360(echo.gate),
      database,
      now: () => new Date(clock),
      online: () => online,
      openBehind: async (to) => {
        if (!hasWindow) return undefined;
        done.push(`open ${to}`);
        openedAt = clock;
        address = to;
        return {
          address: async () => address,
          close: async () => {
            done.push(`close after ${(clock - openedAt) / 1000} s`);
          },
        };
      },
      pause: async (milliseconds) => {
        clock += milliseconds;
        for (const step of way)
          if (clock - openedAt >= step.after) {
            address = step.address;
            if (address === ECHO_HOME) signedIn = true;
          }
      },
      failed: {
        has: async (link) => failed.has(link),
        add: async (link) => void failed.add(link),
        remove: async (link) => void failed.delete(link),
      },
    },
    101,
    again,
  );
  return {
    outcome,
    asked: site.requests,
    lists: echo.requests.map(({ section }) => section),
  };
}
const shown = async () => {
  const page = await readUnit(database, 'moodle:101');
  return recordingsOf(page?.material?.sections, page?.tools ?? []);
};
const names = async () => (await shown())?.lectures.map(({ name }) => name);
const OPEN = (cmid: number) =>
  `open https://learning.monash.edu/mod/lti/launch.php?id=${cmid}&triggerview=0`;

test('the first time the link is opened once behind, and the lectures are there', async () => {
  const unit = [tool(11)];
  await syncMoodle(unit);
  const { outcome, asked, lists } = await open(unit);
  expect(outcome).toBe('done');
  expect(asked).toEqual([{ page: 'dashboard' }, { tool: 11 }]);
  expect(done).toEqual([OPEN(11), 'close after 7.5 s']);
  expect(lists).toEqual([SECTION]);
  expect(await names()).toEqual(['Tides', 'Boats']);
  expect((await readOverview(database)).echo).toMatchObject({
    lastTry: { outcome: 'done' },
    lastRead: clock,
    link: 'moodle:11',
  });
});

test('the second time no tab opens, and Moodle is not asked about the tool', async () => {
  const unit = [tool(11)];
  await syncMoodle(unit);
  await open(unit);
  done = [];
  const { asked, lists } = await open(unit);
  expect(asked).toEqual([{ page: 'dashboard' }]);
  expect(lists).toEqual([SECTION]);
  expect(done).toEqual([]);
});

test('in a new session the link signs in again', async () => {
  const unit = [tool(11)];
  await syncMoodle(unit);
  await open(unit);
  signedIn = false;
  done = [];
  const { outcome, lists } = await open(unit);
  expect(outcome).toBe('done');
  expect(done).toHaveLength(2);
  expect(lists).toEqual([SECTION, SECTION]);
});

test('a tool that is not Echo360 is never opened, and only that is kept', async () => {
  const unit = [tool(12, { leadsTo: 'https://tutors.example.com/connect' })];
  await syncMoodle(unit);
  const { outcome, lists } = await open(unit);
  expect(outcome).toBe('done');
  expect(done).toEqual([]);
  expect(lists).toEqual([]);
  expect(await database.tools.toArray()).toEqual([
    { id: 'moodle:12', unit: 'moodle:101', isEcho: false },
  ]);
  expect(await shown()).toMatchObject({ lectures: [], links: [], notRead: [] });
  expect((await readOverview(database)).echo).toBeUndefined();
});

test('a unit without a tool needs no request at all', async () => {
  await syncMoodle([tool(13, { closed: true })]);
  const { outcome, asked } = await open([]);
  expect(outcome).toBe('done');
  expect(asked).toEqual([]);
});

test('two recording links are both read', async () => {
  const unit = [tool(11), tool(14)];
  await syncMoodle(unit);
  await open(unit);
  await database.tools.update('moodle:14', { section: OTHER_SECTION });
  const { outcome } = await open(unit, {
    answer: (section) =>
      listOf(
        section === SECTION
          ? lectureEntry('2026-10-12', 'Tides')
          : lectureEntry('2026-10-13', 'Knots'),
      ),
  });
  expect(outcome).toBe('done');
  expect(await names()).toEqual(['Knots', 'Tides']);
});

test.each([
  ['never leaves Moodle', []],
  ['stops at a sign-in page', [{ after: 1000, address: undefined }]],
])(
  'a tab that %s is closed after 20 seconds, and none comes by itself again',
  async (_, steps) => {
    const unit = [tool(11)];
    await syncMoodle(unit);
    way = steps;
    expect(await open(unit)).toMatchObject({ outcome: 'signedOut', lists: [] });
    expect(done).toEqual([OPEN(11), 'close after 20 s']);
    expect((await readOverview(database)).echo?.lastTry.outcome).toBe(
      'signedOut',
    );
    expect(await shown()).toMatchObject({ notRead: [{ id: 'moodle:11' }] });

    done = [];
    expect((await open(unit)).outcome).toBe('signedOut');
    expect(done).toEqual([]);
    // The student's press tries it once more.
    way = [{ after: 500, address: ECHO_HOME }];
    expect((await open(unit, { again: true })).outcome).toBe('done');
    expect(done).toEqual([OPEN(11), 'close after 0.5 s']);
    expect(failed.size).toBe(0);
  },
);

test('a sign-in that ends at a list which stays closed is not repeated', async () => {
  const unit = [tool(11)];
  await syncMoodle(unit);
  const answer = (): Answer => ({ kind: 'redirect' });
  expect((await open(unit, { answer })).outcome).toBe('signedOut');
  expect(done).toHaveLength(2);
  expect((await open(unit, { answer })).outcome).toBe('signedOut');
  expect(done).toHaveLength(2);
});

test('without a window nothing is opened, and that was no try', async () => {
  const unit = [tool(11)];
  await syncMoodle(unit);
  hasWindow = false;
  expect((await open(unit)).outcome).toBe('signedOut');
  hasWindow = true;
  expect((await open(unit)).outcome).toBe('done');
});

test('offline, signed out of Moodle or under another account nothing is opened', async () => {
  const unit = [tool(11)];
  await syncMoodle(unit);
  await open(unit);
  const before = await database.tools.toArray();
  signedIn = false;
  done = [];
  expect(await open(unit, { online: false })).toMatchObject({
    outcome: 'offline',
    asked: [],
  });
  expect((await open(unit, { userId: 0 })).outcome).toBe('signedOut');
  const other = await open(unit, { userId: 8 });
  expect(other).toMatchObject({ outcome: 'otherAccount', lists: [] });
  expect(done).toEqual([]);
  expect(await database.tools.toArray()).toEqual(before);
  // And what is saved is shown to nobody else (P-17).
  expect(await readUnit(database, 'moodle:101')).toBeUndefined();
  expect((await readOverview(database)).echo).toBeUndefined();
});

test.each([
  ['empty', listOf(), 'changed'],
  ['changed', { kind: 'text', status: 200, text: '{}' }, 'changed'],
  ['refused', { kind: 'text', status: 429, text: '' }, 'tooMany'],
  ['not there', { kind: 'none' }, 'unreachable'],
] as const)(
  'a list that is suddenly %s takes no lecture away',
  async (_, answer, reason) => {
    const unit = [tool(11)];
    await syncMoodle(unit);
    await open(unit);
    const before = clock;
    done = [];
    expect((await open(unit, { answer: () => answer })).outcome).toBe(reason);
    expect(done).toEqual([]);
    expect(await shown()).toMatchObject({ readAt: before });
    expect(await names()).toEqual(['Tides', 'Boats']);
  },
);

test('an empty list is believed at once when there was none, and later after a day', async () => {
  const unit = [tool(11)];
  await syncMoodle(unit);
  const answer = () => listOf();
  expect((await open(unit, { answer })).outcome).toBe('done');
  expect(await shown()).toMatchObject({ lectures: [], notRead: [] });
  await open(unit);
  expect((await open(unit, { answer })).outcome).toBe('changed');
  clock += DAY;
  expect((await open(unit, { answer })).outcome).toBe('done');
  expect(await names()).toEqual([]);
});

test('a tool that Moodle does not explain is said to be unread, and the others go on', async () => {
  const unit = [tool(10), tool(11)];
  await syncMoodle(unit);
  const { outcome } = await open(unit, {
    instead: (request) =>
      'tool' in request && request.tool === 10
        ? { kind: 'text', status: 200, text: '<p>Sorry</p>' }
        : undefined,
  });
  expect(outcome).toBe('changed');
  expect(await names()).toEqual(['Tides', 'Boats']);
  expect((await shown())?.notRead).toMatchObject([{ id: 'moodle:10' }]);
});

test('a press on "Try again" asks Moodle anew where a tool leads', async () => {
  await syncMoodle([tool(11)]);
  await open([tool(11, { leadsTo: 'https://tutors.example.com/' })]);
  expect((await shown())?.links).toEqual([]);
  await open([tool(11)], { again: true });
  expect(await names()).toEqual(['Tides', 'Boats']);
});
