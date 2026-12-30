import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createEd } from '../connectors/ed';
import {
  ED_COURSES,
  type MadeUpEd,
  madeUpEdGate,
  SIGNED_OUT,
  TOKEN,
  TOO_MANY,
} from '../connectors/ed.fixture';
import { createMoodle } from '../connectors/moodle';
import {
  COURSES,
  essay,
  type MadeUpMoodle,
  madeUpGate,
  quiz,
} from '../connectors/moodle.fixture';
import { isDue } from '../core/schedule';
import { pointInTime } from '../core/time';
import { type Database, openDatabase } from '../store/database';
import { moveAnyUnit, readEdSyncState } from '../store/ed';
import { readOverview } from '../store/moodle';
import { sync, syncEd } from './run';

const moodleOf = (userId: number): MadeUpMoodle => ({
  userId,
  courses: Object.values(COURSES),
  events: [essay, quiz],
});

let database: Database;
let clock: number;
/** The sign-in as the background program keeps it. */
let token: string | undefined;
beforeEach(async () => {
  await Dexie.delete('unidock');
  database = await openDatabase();
  clock = Date.UTC(2026, 10, 15);
  token = TOKEN;
});
afterEach(() => database.close());

const parts = (moodle: MadeUpMoodle, online = true) => {
  const { gate, requests } = madeUpGate(moodle);
  return {
    requests,
    parts: {
      moodle: createMoodle(gate),
      database,
      now: () => new Date(clock),
      online: () => online,
      // No window is open. The tab behind has tests of its own.
      openBehind: async () => undefined,
      pause: async () => {},
    },
  };
};
async function readMoodle(userId = 7) {
  clock += 60_000;
  return sync(parts(moodleOf(userId)).parts);
}
async function readEd(
  made: MadeUpEd = {},
  { moodleUser = 7, online = true } = {},
) {
  clock += 60_000;
  const { gate, requests } = madeUpEdGate(made);
  const moodle = parts(moodleOf(moodleUser), online);
  const outcome = await syncEd({
    ...moodle.parts,
    ed: createEd(gate),
    signIn: {
      read: async () => token,
      forget: async (refused) => {
        if (token === refused) token = undefined;
      },
    },
  });
  return { outcome, requests, toMoodle: moodle.requests };
}
const units = async () => {
  const { units } = await readOverview(database);
  return Object.fromEntries(
    Object.entries(units ?? {}).map(([group, list]) => [
      group,
      list.map((unit) => `${unit.code} ${unit.on.join('+')}`),
    ]),
  );
};
const everything = async () => {
  let all = '';
  for (const table of database.tables)
    all += JSON.stringify(await table.toArray());
  return all;
};

test('Ed is read with one request and two for each course, and each unit stands there once with where it is', async () => {
  await readMoodle();
  const { outcome, requests } = await readEd();
  expect(outcome).toBe('done');
  expect(requests.map(({ ed }) => ed)).toEqual([
    'account',
    'staffThreads',
    'staffThreads',
    'lessons',
    'lessons',
  ]);
  expect(await units()).toEqual({
    semester: [
      'ABC1234 moodle+ed',
      'ABC77** S2 2026 ed',
      'XYZ2001/XYZ5001 moodle',
    ],
    completed: [],
  });
  expect((await readOverview(database)).ed).toEqual({
    lastTry: { at: clock, outcome: 'done' },
    lastRead: clock,
  });
});

test('without a sign-in nothing is asked, also of Moodle', async () => {
  await readMoodle();
  token = undefined;
  const { outcome, requests, toMoodle } = await readEd();
  expect(outcome).toBe('signedOut');
  expect([requests, toMoodle]).toEqual([[], []]);
});

test('a refused sign-in is deleted; Moodle goes on, and what was read stays', async () => {
  await readMoodle();
  await readEd();
  const before = await units();
  const { outcome } = await readEd({ instead: [SIGNED_OUT] });
  expect(outcome).toBe('signedOut');
  expect(token).toBeUndefined();
  expect(await readMoodle()).toBe('done');
  const now = await readOverview(database);
  expect(now.lastTry?.outcome).toBe('done');
  expect(now.lists?.dated).toHaveLength(2);
  expect(now.ed.lastTry?.outcome).toBe('signedOut');
  expect(await units()).toEqual(before);
});

test('a newer sign-in that came during the refusal is kept and used, and no tab opens', async () => {
  const { gate } = madeUpEdGate({ takes: (one) => one !== TOKEN });
  const outcome = await syncEd({
    ...parts(moodleOf(7)).parts,
    openBehind: () => expect.unreachable(),
    ed: createEd(async (request) => {
      token = 'newer.made-up.one';
      return gate(request);
    }),
    signIn: {
      read: async () => token,
      forget: async (refused) => {
        if (token === refused) token = undefined;
      },
    },
  });
  expect(outcome).toBe('done');
  expect(token).toBe('newer.made-up.one');
});

test.each([
  ['too many requests', { instead: [TOO_MANY] }, true, 'tooMany'],
  ['no answer', { instead: [{ kind: 'none' }] }, true, 'unreachable'],
  ['no network', {}, false, 'offline'],
] as const)(
  '%s: asked at most once, and the sign-in and the courses stay',
  async (_, made, online, reason) => {
    await readMoodle();
    await readEd();
    const before = await units();
    const { outcome, requests } = await readEd(made, { online });
    expect(outcome).toBe(reason);
    expect(requests.length).toBe(online ? 1 : 0);
    expect(token).toBe(TOKEN);
    expect(await units()).toEqual(before);
    expect((await readOverview(database)).lastTry?.outcome).toBe('done');
  },
);

test('a list that is suddenly empty is doubted for a day', async () => {
  await readMoodle();
  await readEd();
  const before = await units();
  expect((await readEd({ courses: [] })).outcome).toBe('changed');
  expect(await units()).toEqual(before);
  clock += 25 * 60 * 60_000;
  expect((await readEd({ courses: [] })).outcome).toBe('done');
});

test('it is due like Moodle: when not read well, or five minutes ago', async () => {
  const due = async (minutes = 0) =>
    isDue(
      await readEdSyncState(database),
      pointInTime(clock + minutes * 60_000),
    );
  expect(await due()).toBe(true);
  await readEd();
  expect([await due(1), await due(6)]).toEqual([false, true]);
  await readEd({ instead: [SIGNED_OUT] });
  expect(await due(1)).toBe(true);
});

test('the sign-in is in nothing that is saved or shown, whatever Ed answers', async () => {
  await readMoodle();
  for (const instead of [[], [TOO_MANY], [{ kind: 'none' }], [SIGNED_OUT]]) {
    token = TOKEN;
    await readEd({ instead } as MadeUpEd);
    expect(await everything()).toContain('"site":"ed"');
    expect(await everything()).not.toContain(TOKEN);
    expect(await everything()).not.toContain('nobody@example.com');
    expect(JSON.stringify(await readOverview(database))).not.toContain(TOKEN);
  }
});

describe('another account', () => {
  test('on Ed hides everything, and nothing of it is saved', async () => {
    await readMoodle();
    await readEd();
    const before = await readOverview(database);
    const theirs = { id: 5, code: 'QQQ1111', name: 'Theirs' };
    const { outcome } = await readEd({ userId: 71, courses: [theirs] });
    expect(outcome).toBe('otherAccount');
    const hidden = await readOverview(database);
    expect(hidden).toMatchObject({ hidden: true, hiddenBy: 'ed' });
    expect(hidden.lists).toBeUndefined();
    expect(hidden.units).toBeUndefined();
    expect(await everything()).not.toContain('QQQ1111');

    // Neither a sync of Moodle nor signing out of Ed brings it back.
    await readMoodle();
    token = undefined;
    await readEd();
    expect((await readOverview(database)).hidden).toBe(true);
    token = TOKEN;
    await readEd();
    const back = await readOverview(database);
    expect(back.hidden).toBe(false);
    expect(back.units).toEqual({
      ...before.units,
      semester: before.units?.semester.map((unit) =>
        unit.updated ? { ...unit, updated: back.lastRead?.at } : unit,
      ),
    });
  });

  test('on Moodle: an Ed account that is not known yet is not taken for the first student’s', async () => {
    await readMoodle(7);
    // Moodle has not been read since the other one signed in.
    const { outcome } = await readEd({ userId: 71 }, { moodleUser: 8 });
    expect(outcome).toBe('otherAccount');
    expect(await readOverview(database)).toMatchObject({
      hidden: true,
      hiddenBy: 'moodle',
    });
    expect(await database.courses.count()).toBe(0);

    await readMoodle(7);
    expect((await readEd({ userId: 70 })).outcome).toBe('done');
    expect((await readOverview(database)).hidden).toBe(false);
  });

  test('on Ed: a Moodle account that is not known yet is not taken either', async () => {
    await readEd({ userId: 70 });
    await readEd({ userId: 71 });
    expect(await readMoodle(8)).toBe('otherAccount');
    expect(await database.units.count()).toBe(0);
  });

  test('is not meant when Moodle is signed out: Ed is connected all the same', async () => {
    await readMoodle(7);
    expect((await readEd({}, { moodleUser: 0 })).outcome).toBe('done');
    expect((await readOverview(database)).hidden).toBe(false);
  });
});

describe('a unit on both sites', () => {
  const move = (id: 'moodle:101' | 'ed:9001' | 'ed:9002', to: 'completed') =>
    moveAnyUnit(database, id, to, pointInTime(clock));

  test('keeps its group when Ed is connected later', async () => {
    await readMoodle();
    await move('moodle:101', 'completed');
    await readEd();
    expect((await units()).completed).toEqual(['ABC1234 moodle+ed']);
  });

  test('keeps the group its Ed course had alone, and Moodle is not asked for it', async () => {
    await readEd();
    await move('ed:9001', 'completed');
    await readMoodle();
    expect((await units()).completed).toEqual(['ABC1234 moodle+ed']);
    const { lists } = await readOverview(database);
    expect(lists?.dated.map(({ unit }) => unit)).toEqual(['XYZ2001/XYZ5001']);
    clock += 60_000;
    const again = parts(moodleOf(7));
    await sync(again.parts);
    const asked = JSON.stringify(again.requests);
    expect(asked).toContain('102');
    expect(asked).not.toContain('101');
  });

  test('keeps its group when the two are told apart again', async () => {
    await readMoodle();
    await readEd();
    await move('moodle:101', 'completed');
    const later = { ...ED_COURSES.boats, session: 'Semester 1' };
    await readEd({ courses: [later, ED_COURSES.sails] });
    expect((await units()).completed).toEqual(['ABC1234 moodle', 'ABC1234 ed']);
  });

  test('is moved back by one press, and read again', async () => {
    await readMoodle();
    await readEd();
    await move('moodle:101', 'completed');
    clock += 60_000;
    await readMoodle();
    clock += 1;
    await moveAnyUnit(database, 'moodle:101', 'semester', pointInTime(clock));
    expect((await units()).completed).toEqual([]);
    expect((await readOverview(database)).unread).toHaveLength(1);
    await readMoodle();
    expect((await readOverview(database)).lists?.dated).toHaveLength(2);
  });

  test('a unit that is only on Ed moves too; an unknown one does not', async () => {
    await readMoodle();
    await readEd();
    await move('ed:9002', 'completed');
    expect((await units()).completed).toEqual(['ABC77** S2 2026 ed']);
    await expect(
      moveAnyUnit(database, 'ed:1', 'completed', pointInTime(clock)),
    ).rejects.toThrow();
  });
});
