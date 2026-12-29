import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createEd } from '../connectors/ed';
import {
  ED_COURSES,
  type MadeUpEd,
  type MadeUpThread,
  madeUpEdGate,
  SIGNED_OUT,
  TOKEN,
  TOO_MANY,
  threadsAnswer,
} from '../connectors/ed.fixture';
import type { Answer } from '../connectors/gate';
import { createMoodle } from '../connectors/moodle';
import { COURSES, madeUpGate } from '../connectors/moodle.fixture';
import { isDue } from '../core/schedule';
import { pointInTime } from '../core/time';
import { readAnnouncements, watchAnnouncements } from '../store/announcements';
import { type Database, openDatabase } from '../store/database';
import { moveAnyUnit, readEdSyncState } from '../store/ed';
import { readOverview } from '../store/moodle';
import { sync, syncEd } from './run';

const DAY = 24 * 60 * 60_000;
const NONE: Answer = { kind: 'none' };

let database: Database;
const START = Date.UTC(2026, 10, 15);
let clock = START;
let token: string | undefined;
let online: boolean;
beforeEach(async () => {
  await Dexie.delete('unidock');
  database = await openDatabase();
  clock = START;
  token = TOKEN;
  online = true;
});
afterEach(() => database.close());

const thread = (id: number, days: number, is_seen = false): MadeUpThread => ({
  id,
  is_seen,
  created_at: new Date(clock - days * DAY).toISOString(),
});
const parts = () => ({
  moodle: createMoodle(
    madeUpGate({ userId: 7, courses: Object.values(COURSES), events: [] }).gate,
  ),
  database,
  now: () => new Date(clock),
  online: () => online,
  // No window is open. The tab behind has tests of its own.
  openBehind: async () => undefined,
  pause: async () => {},
});
async function readEd(made: MadeUpEd = {}, during?: () => unknown) {
  clock += 60_000;
  const { gate, requests } = madeUpEdGate(made);
  const outcome = await syncEd({
    ...parts(),
    ed: createEd(async (request) => {
      const answer = await gate(request);
      if (request.ed === 'staffThreads') await during?.();
      return answer;
    }),
    signIn: {
      read: async () => token,
      forget: async () => {
        token = undefined;
      },
    },
  });
  const asked = requests.flatMap((one) =>
    one.ed === 'staffThreads' ? [one.courseId] : [],
  );
  return { outcome, asked };
}
const shown = async () => {
  const { rows } = (await readAnnouncements(database)) ?? { rows: [] };
  return rows.map(({ id, read }) => `${id} ${read ? 'read' : 'unread'}`);
};
const everything = async () => {
  let all = '';
  for (const table of database.tables)
    all += JSON.stringify(await table.toArray());
  return all;
};

test('the first sync: recent ones as on Ed, older ones as read, and it stays so', async () => {
  expect(await readAnnouncements(database)).toBeUndefined();
  const threads = {
    9001: [thread(1, 3, true), thread(2, 3), thread(3, 8)],
  };
  expect((await readEd({ threads })).outcome).toBe('done');
  const first = ['ed:1 read', 'ed:2 unread', 'ed:3 read'];
  expect(await shown()).toEqual(first);
  await readEd({ threads });
  expect(await shown()).toEqual(first);
  // Ed's own state goes on: read there, and marked unread there.
  const now = { 9001: [thread(1, 3), thread(2, 3, true), thread(3, 8)] };
  await readEd({ threads: now });
  expect(await shown()).toEqual(['ed:1 unread', 'ed:2 read', 'ed:3 read']);
});

test('a question or a post by staff is never saved, nor who wrote anything', async () => {
  await readEd({
    threads: {
      9001: [
        thread(1, 1),
        { ...thread(2, 1), type: 'question', title: 'Private words' },
        { ...thread(3, 1), type: 'post', content: 'Private words' },
      ],
    },
  });
  expect(await shown()).toEqual(['ed:1 unread']);
  expect(await everything()).not.toMatch(/Private words|Teacher|example\.com/);
});

describe('nothing is removed', () => {
  const threads = { 9001: [thread(1, 1), thread(2, 2)] };
  const both = ['ed:1 unread', 'ed:2 unread'];
  beforeEach(() => readEd({ threads }));

  test('by a list that is suddenly empty, which is doubted for a day', async () => {
    expect((await readEd()).outcome).toBe('changed');
    expect(await shown()).toEqual(both);
    expect((await readAnnouncements(database))?.rows[0]?.gone).toBe(false);
    clock += 25 * 60 * 60_000;
    expect((await readEd()).outcome).toBe('done');
    expect(await shown()).toEqual(both);
    expect((await readAnnouncements(database))?.rows[0]?.gone).toBe(true);
  });

  test('by a list that is cut off', async () => {
    const full = Array.from({ length: 100 }, (_, n) => thread(n + 10, 1));
    const { outcome } = await readEd({
      threadsInstead: ({ courseId }) =>
        courseId === 9001 ? threadsAnswer(full) : undefined,
    });
    expect(outcome).toBe('changed');
    const rows = (await readAnnouncements(database))?.rows ?? [];
    expect(rows).toHaveLength(102);
    expect(rows.some(({ gone }) => gone)).toBe(false);
  });

  test('when Ed has one no longer: it is marked', async () => {
    await readEd({ threads: { 9001: [thread(2, 2)] } });
    const rows = (await readAnnouncements(database))?.rows ?? [];
    expect(rows.map(({ id, gone }) => [id, gone])).toEqual([
      ['ed:1', true],
      ['ed:2', false],
    ]);
  });
});

describe('what cannot be read', () => {
  test('gets one more try, and the others are read all the same', async () => {
    const threads = { 9001: [thread(1, 1)], 9002: [thread(2, 1)] };
    let n = 0;
    const once = await readEd({
      threads,
      threadsInstead: ({ courseId }) => {
        n += courseId === 9001 ? 1 : 0;
        return courseId === 9001 && n === 1 ? NONE : undefined;
      },
    });
    expect(once).toEqual({ outcome: 'done', asked: [9001, 9002, 9001] });

    const never = await readEd({
      threads: { ...threads, 9002: [thread(2, 1), thread(3, 1)] },
      threadsInstead: ({ courseId }) =>
        courseId === 9001 ? { kind: 'text', status: 200, text: '' } : undefined,
    });
    expect(never.outcome).toBe('changed');
    expect(await shown()).toHaveLength(3);
    const { ed } = await readOverview(database);
    expect(ed.lastRead).toBeLessThan(ed.lastTry?.at ?? 0);
  });

  test('a unit that was never read is named, not shown as empty', async () => {
    await readEd({
      threadsInstead: ({ courseId }) => (courseId === 9001 ? NONE : undefined),
    });
    expect(await readAnnouncements(database)).toEqual({
      rows: [],
      notRead: ['ABC1234'],
      elsewhere: [],
      failed: [],
      noneOnMoodle: true,
    });
  });

  test('too many requests end it at once, and the next sync goes on there', async () => {
    const { outcome, asked } = await readEd({
      threadsInstead: (_, n) => (n === 1 ? TOO_MANY : undefined),
    });
    expect([outcome, asked]).toEqual(['tooMany', [9001, 9002]]);
    expect(token).toBe(TOKEN);
    expect((await readEd()).asked).toEqual([9002, 9001]);
  });

  test('a refused sign-in is deleted', async () => {
    const { outcome, asked } = await readEd({
      threadsInstead: () => SIGNED_OUT,
    });
    expect([outcome, asked.length, token]).toEqual(['signedOut', 1, undefined]);
  });

  test('the network goes away in the middle: it is said, and no more is asked', async () => {
    const { outcome, asked } = await readEd(
      { threadsInstead: () => NONE },
      () => {
        online = false;
      },
    );
    expect([outcome, asked.length]).toEqual(['offline', 1]);
  });

  test('Moodle and its deadlines do not notice', async () => {
    await sync(parts());
    await readEd({ threadsInstead: () => NONE });
    const now = await readOverview(database);
    expect(now.lastTry?.outcome).toBe('done');
    expect(now.ed.lastTry?.outcome).toBe('unreachable');
  });
});

describe('completed units', () => {
  const threads = { 9001: [thread(1, 1)], 9002: [thread(2, 1)] };
  const move = (to: 'completed' | 'semester') =>
    moveAnyUnit(database, 'ed:9001', to, pointInTime(clock));

  test('are not asked for and not shown; moved back, they are due at once', async () => {
    await readEd({ threads });
    await move('completed');
    expect((await readEd({ threads })).asked).toEqual([9002]);
    expect(await shown()).toEqual(['ed:2 unread']);
    const due = async () =>
      isDue(await readEdSyncState(database), pointInTime(clock + 1000));
    expect(await due()).toBe(false);
    clock += 1000;
    await move('semester');
    expect(await due()).toBe(true);
    expect(await readAnnouncements(database)).toMatchObject({
      rows: [{ id: 'ed:1' }, { id: 'ed:2' }],
      notRead: ['ABC1234'],
    });
    expect((await readEd({ threads })).asked).toEqual([9001, 9002]);
    expect((await readAnnouncements(database))?.notRead).toEqual([]);
  });

  test('one completed during the sync is not asked for from then on', async () => {
    const { asked, outcome } = await readEd({ threads }, () =>
      moveAnyUnit(database, 'ed:9002', 'completed', pointInTime(clock)),
    );
    expect([asked, outcome]).toEqual([[9001], 'done']);
  });
});

test('a course that Ed no longer lists keeps its announcements and is not asked for', async () => {
  const threads = { 9001: [thread(1, 1)], 9002: [thread(2, 1)] };
  await readEd({ threads });
  const { sails } = ED_COURSES;
  const left = await readEd({ threads, courses: [sails] });
  expect(left).toEqual({ outcome: 'done', asked: [9002] });
  expect(await shown()).toEqual(['ed:1 unread', 'ed:2 unread']);
  expect((await readAnnouncements(database))?.notRead).toEqual([]);
  const state = await readEdSyncState(database);
  expect(isDue(state, pointInTime(clock + 1000))).toBe(false);
  // Listed again, for example after enrolling again.
  expect((await readEd({ threads })).asked).toEqual([9001, 9002]);
});

test('another account sees nothing of it, and adds nothing', async () => {
  await readEd({ threads: { 9001: [thread(1, 1)] } });
  const theirs = { 9001: [{ ...thread(5, 1), title: 'Theirs' }] };
  const { outcome, asked } = await readEd({ userId: 71, threads: theirs });
  expect([outcome, asked]).toEqual(['otherAccount', []]);
  expect(await readAnnouncements(database)).toBeUndefined();
  expect(await everything()).not.toContain('Theirs');
  await readEd({ threads: { 9001: [thread(1, 1)] } });
  expect(await shown()).toEqual(['ed:1 unread']);
});

test('a sync that the browser stopped is due again, and what was read is there', async () => {
  const stopped = readEd({ threads: { 9001: [thread(1, 1)] } }, async () => {
    if ((await database.feeds.count()) > 0) throw new Error('stopped');
  });
  await expect(stopped).rejects.toThrow('stopped');
  expect(await shown()).toEqual(['ed:1 unread']);
  const state = await readEdSyncState(database);
  expect(isDue(state, pointInTime(clock + 1000))).toBe(true);
  expect((await readEd()).asked[0]).toBe(9002);
});

test('an open page is told when announcements arrive', async () => {
  const seen: unknown[] = [];
  const stop = watchAnnouncements(
    (saved) => seen.push(saved?.rows.length),
    (error) => seen.push(error),
  );
  await vi.waitFor(() => expect(seen).toEqual([undefined]));
  await readEd({ threads: { 9001: [thread(1, 1)] } });
  await vi.waitFor(() => expect(seen.at(-1)).toBe(1));
  stop();
});
