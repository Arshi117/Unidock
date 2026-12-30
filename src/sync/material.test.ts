import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createEd } from '../connectors/ed';
import { type MadeUpEd, madeUpEdGate, TOKEN } from '../connectors/ed.fixture';
import { createMoodle } from '../connectors/moodle';
import {
  COURSES,
  callAnswer,
  callFailure,
  contents,
  essay,
  essayWork,
  type MadeUpActivity,
  type MadeUpMoodle,
  madeUpGate,
  quiz,
  quizWork,
} from '../connectors/moodle.fixture';
import { pointInTime } from '../core/time';
import type { Group, UnitKey } from '../core/units';
import { type Database, openDatabase } from '../store/database';
import { moveAnyUnit } from '../store/ed';
import { findSites, readUnit } from '../store/material';
import { beginOrGoOn, readOverview, saveJobs, saveRead } from '../store/moodle';
import {
  type SyncParts,
  syncEd,
  syncEdUnit,
  sync as syncMoodle,
  syncUnit,
} from './run';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

let database: Database;
let clock: number;
beforeEach(async () => {
  await Dexie.delete('unidock');
  database = await openDatabase();
  clock = Date.UTC(2026, 10, 15);
});
afterEach(() => database.close());

const item = (
  cmid: number,
  more: Partial<MadeUpActivity> = {},
): MadeUpActivity => ({
  unitId: 101,
  cmid,
  module: 'page',
  name: `Item ${cmid}`,
  completion: 0,
  ...more,
});
/** A calendar-only item too, whose date no list of the unit names. */
const USUAL = [essayWork, quizWork, item(11), item(12)];

async function run(
  read: (parts: SyncParts) => Promise<unknown>,
  activities: MadeUpActivity[] = USUAL,
  more: Partial<MadeUpMoodle> = {},
  online = true,
) {
  clock += MINUTE;
  const { gate, requests } = madeUpGate({
    userId: 7,
    courses: Object.values(COURSES),
    events: [essay, quiz],
    activities,
    ...more,
  });
  const outcome = await read({
    moodle: createMoodle(gate),
    database,
    now: () => new Date(clock),
    online: () => online,
  });
  return { outcome, requests };
}
const sync = (
  ...given: Parameters<typeof run> extends [unknown, ...infer R] ? R : never
) => run(syncMoodle, ...given);
const alone = (
  ...given: Parameters<typeof run> extends [unknown, ...infer R] ? R : never
) => run((parts) => syncUnit(parts, 101), ...given);
const move = (to: Group, unit: UnitKey = 'moodle:101') => {
  clock += MINUTE;
  return moveAnyUnit(database, unit, to, pointInTime(clock));
};

/** "11 done, 12 gone" of each section. */
async function material(key: UnitKey = 'moodle:101') {
  const page = await readUnit(database, key);
  return page?.material?.sections.map(({ pieces }) =>
    pieces
      .map(({ id, done, gone }) =>
        [id.slice(7), done && 'done', gone && 'gone'].filter(Boolean).join(' '),
      )
      .join(', '),
  );
}
const deadlines = async (key: UnitKey = 'moodle:101') => {
  const lists = (await readUnit(database, key))?.deadlines;
  return Object.entries(lists ?? {}).flatMap(([list, rows]) =>
    rows.map((row) => `${list} ${row.name}${row.gone ? ' gone' : ''}`),
  );
};
const everything = async (but: string[] = []) => {
  const all: Record<string, unknown> = {};
  for (const table of database.tables)
    if (!but.includes(table.name)) all[table.name] = await table.toArray();
  return JSON.stringify(all);
};

describe('a sync keeps what stands in each unit', () => {
  test('of units without a word from the student, each for itself', async () => {
    expect((await sync()).outcome).toBe('done');
    expect(await material()).toEqual(['1011, 11, 12']);
    expect(await material('moodle:102')).toEqual(['1021']);
    expect(await deadlines()).toEqual(['dated Essay']);
  });

  test('and an item that is gone stays, marked', async () => {
    await sync();
    await sync([essayWork, quizWork, item(11, { completion: 1 })]);
    expect(await material()).toEqual(['1011, 11 done, 12 gone']);
  });

  test('an unreadable answer and an empty one change nothing saved', async () => {
    await sync();
    const before = (await readUnit(database, 'moodle:101'))?.material;
    const failing = (answer: ReturnType<typeof callAnswer>) => ({
      instead: (
        request: Parameters<NonNullable<MadeUpMoodle['instead']>>[0],
      ) =>
        'call' in request && request.call === 'core_courseformat_get_state'
          ? answer
          : undefined,
    });
    for (const answer of [
      callFailure('nopermissions'),
      callAnswer('{"cm": "?"}'),
      callAnswer(contents([])),
    ]) {
      await sync(USUAL, failing(answer));
      const now = (await readUnit(database, 'moodle:101'))?.material;
      expect(now?.sections).toEqual(before?.sections);
      // So the page can say from when it is.
      expect(now?.readAt).toBe(before?.readAt);
    }
  });

  test('but not of a completed unit', async () => {
    await sync();
    await move('completed');
    const { requests } = await sync([essayWork, quizWork]);
    expect(
      requests.filter((one) => 'call' in one && one.args.courseid === 101),
    ).toEqual([]);
    expect(await material()).toEqual(['1011, 11, 12']);
  });

  test('nothing is shown to another account', async () => {
    await sync();
    await sync(USUAL, { userId: 8 });
    expect(await readUnit(database, 'moodle:101')).toBeUndefined();
  });
});

describe('a completed unit', () => {
  beforeEach(async () => {
    await sync();
    await move('completed');
  });

  test('keeps its material when it was moved just before the end of a sync', async () => {
    const before = await material();
    const at = pointInTime(clock + MINUTE);
    const NEW = {
      id: 'moodle:99',
      name: 'New',
      module: 'page',
      open: true,
      tracked: false,
      done: false,
    } as const;
    const outcome = await saveRead(database, {
      accountId: 7,
      units: await database.units.toArray(),
      items: await database.items.toArray(),
      dates: await database.dates.toArray(),
      material: [101, 102].map((unitId) => ({
        unitId,
        sections: [{ id: unitId, number: 1, title: 'New', pieces: [NEW] }],
      })),
      read: { at, from: at, until: at },
    });
    expect(outcome).toBe('done');
    expect(await material()).toEqual(before);
    expect((await database.material.get('moodle:102'))?.readAt).toBe(at);
  });

  test('is shown as it was, whatever was read of others since', async () => {
    await sync();
    clock += 9 * DAY;
    await sync();
    expect(await deadlines()).toEqual(['dated Essay']);
    expect((await readOverview(database)).lists?.dated).toHaveLength(1);
  });

  test('is read alone on a press, and nothing else is asked or changed', async () => {
    const others = async () => {
      const { units, items } = database;
      return JSON.stringify([
        await units.filter(({ id }) => id !== 101).toArray(),
        await items.filter(({ unitId }) => unitId !== 101).toArray(),
        await database.sites.toArray(),
        await database.moves.toArray(),
        await database.material.get('moodle:102'),
      ]);
    };
    const before = await others();
    const { outcome, requests } = await alone([
      { ...essayWork, state: 'Submitted for grading' },
      item(11, { completion: 1 }),
      item(13),
    ]);
    expect(outcome).toBe('done');
    expect(await material()).toEqual(['1011, 11 done, 12 gone, 13']);
    expect(await deadlines()).toEqual(['done Essay']);
    expect(await others()).toBe(before);
    const of = requests.map((one) =>
      'unitId' in one ? one.unitId : 'call' in one ? one.args.courseid : 'who',
    );
    expect(new Set(of)).toEqual(new Set(['who', 101]));
    // It stays out of all lists, and says when it was read.
    const { lists, units } = await readOverview(database);
    expect(lists?.done).toEqual([]);
    expect(units?.completed).toMatchObject([{ updated: clock }]);
  });

  test('keeps a date that only the calendar knows, which was not asked', async () => {
    await move('semester');
    const pack = {
      ...essay,
      id: 77,
      name: 'Tides is due',
      activityname: 'Tides',
      modulename: 'scorm',
      instance: 99,
      url: 'https://learning.monash.edu/mod/scorm/view.php?id=1099',
    };
    await sync(USUAL, { events: [essay, quiz, pack] });
    const before = await deadlines();
    expect(before.filter((one) => one.startsWith('dated'))).toHaveLength(2);
    await move('completed');
    await alone();
    expect(await deadlines()).toEqual(before);
    // Moved back, the calendar is asked again, and the date is gone there.
    await move('semester');
    await sync();
    expect(
      (await deadlines()).filter((one) => one.endsWith('gone')),
    ).toHaveLength(1);
  });

  test('a list that is suddenly empty is doubted, and the press has failed', async () => {
    const { outcome } = await alone([item(11)]);
    expect(outcome).toBe('changed');
    expect(await material()).toEqual(['1011 gone, 11, 12 gone']);
    expect(await deadlines()).toEqual(['check Essay']);
  });

  test.each([
    ['nopermissions', 'notAllowed'],
    ['servicerequireslogin', 'signedOut'],
  ])('an answer %s takes nothing away', async (code, expected) => {
    const before = [await material(), await deadlines()];
    const { outcome } = await alone(USUAL, {
      instead: (request) =>
        'call' in request && request.call === 'core_courseformat_get_state'
          ? callFailure(code)
          : undefined,
    });
    expect(outcome).toBe(expected);
    expect([await material(), await deadlines()]).toEqual(before);
    const { lastTry } = await readOverview(database);
    expect(lastTry?.outcome).toBe(expected === 'signedOut' ? expected : 'done');
  });

  test('without a network nothing is asked', async () => {
    const before = await everything();
    const { outcome, requests } = await alone(USUAL, {}, false);
    expect([outcome, requests]).toEqual(['offline', []]);
    expect(await everything()).toBe(before);
  });

  test('of another account nothing is saved, and all is hidden', async () => {
    const before = await everything(['sites']);
    const { outcome } = await alone([], { userId: 8 });
    expect(outcome).toBe('otherAccount');
    expect(await everything(['sites'])).toBe(before);
    expect((await readOverview(database)).hidden).toBe(true);
  });

  test('a sync that was interrupted can still go on after it', async () => {
    clock += MINUTE;
    const begun = await beginOrGoOn(database, pointInTime(clock));
    const job = { id: 'unit:102', tries: 0, unit: { id: 102, name: 'Knots' } };
    await saveJobs(database, [job]);
    await alone();
    expect(await database.jobs.toArray()).toEqual([job]);
    expect(await beginOrGoOn(database, pointInTime(clock))).toBe(begun);
  });
});

describe('a unit on Ed', () => {
  const signIn = { read: async () => TOKEN, forget: async () => {} };
  const thread = (id: number) => ({ id });
  const ed = async (
    read: 'all' | number,
    made: MadeUpEd,
  ): Promise<[unknown, number[]]> => {
    const { gate, requests } = madeUpEdGate(made);
    const { outcome } = await run((parts) => {
      const all = { ...parts, ed: createEd(gate), signIn };
      return read === 'all'
        ? syncEd({
            ...all,
            openBehind: async () => undefined,
            pause: async () => {},
          })
        : syncEdUnit(all, read);
    });
    const courses = requests.flatMap((one) =>
      'courseId' in one ? one.courseId : [],
    );
    return [outcome, courses];
  };
  const news = async (key: UnitKey) =>
    (await readUnit(database, key))?.news.rows.map(({ id }) => id);

  test('only: its page has its announcements, and claims no material or deadlines', async () => {
    await sync();
    await ed('all', { threads: { 9002: [thread(5)] } });
    expect(await findSites(database, 'ed:9002')).toEqual({ courseId: 9002 });
    const page = await readUnit(database, 'ed:9002');
    expect(page).not.toHaveProperty('material');
    expect(page).not.toHaveProperty('deadlines');
    expect(await news('ed:9002')).toEqual(['ed:5']);
  });

  test('completed, is read alone there too', async () => {
    await sync();
    await ed('all', { threads: { 9002: [thread(5)] } });
    await move('completed', 'ed:9002');
    const before = await everything(['announcements', 'feeds']);
    const more = {
      threads: { 9001: [thread(8)], 9002: [thread(6), thread(5)] },
    };
    expect(await ed(9002, more)).toEqual(['done', [9002]]);
    expect((await news('ed:9002'))?.sort()).toEqual(['ed:5', 'ed:6']);
    expect(await everything(['announcements', 'feeds'])).toBe(before);
    // Another person’s sign-in reads nothing.
    expect(await ed(9002, { ...more, userId: 71 })).toEqual([
      'otherAccount',
      [],
    ]);
  });

  test('and on Moodle has one page under either key', async () => {
    await sync();
    await ed('all', { threads: { 9001: [thread(5)] } });
    expect(await findSites(database, 'ed:9001')).toEqual({
      unitId: 101,
      courseId: 9001,
    });
    expect(await news('moodle:101')).toEqual(['ed:5']);
    expect(await material('ed:9001')).toEqual(await material());
  });
});
