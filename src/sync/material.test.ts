import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createEd } from '../connectors/ed';
import { type MadeUpEd, madeUpEdGate, TOKEN } from '../connectors/ed.fixture';
import type { MoodleRequest } from '../connectors/gate';
import { createMoodle } from '../connectors/moodle';
import {
  COURSES,
  callAnswer,
  callFailure,
  contents,
  essay,
  essayWork,
  itemPage,
  type MadeUpActivity,
  type MadeUpMoodle,
  madeUpGate,
  noGradePage,
  quiz,
  quizWork,
} from '../connectors/moodle.fixture';
import { materialToDo, notRead, whatIsSaid } from '../core/material';
import { pointInTime } from '../core/time';
import type { Group, UnitKey } from '../core/units';
import { type Database, openDatabase } from '../store/database';
import { moveAnyUnit } from '../store/ed';
import { findSites, readShelf, readStocks, readUnit } from '../store/material';
import { beginOrGoOn, readOverview, saveJobs, saveRead } from '../store/moodle';
import { markDone } from '../store/ticks';
import {
  readItem,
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
    const graded = await database.grades.get('moodle:101');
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
      grades: [101, 102].map((unitId) => ({
        unitId,
        found: [{ id: 1, name: 'New' }],
      })),
      read: { at, from: at, until: at },
    });
    expect(outcome).toBe('done');
    expect(await material()).toEqual(before);
    expect((await database.material.get('moodle:102'))?.readAt).toBe(at);
    expect(await database.grades.get('moodle:101')).toEqual(graded);
    expect((await database.grades.get('moodle:102'))?.readAt).toBe(at);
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
        await database.grades.get('moodle:102'),
      ]);
    };
    const before = await others();
    const { outcome, requests } = await alone([
      { ...essayWork, state: 'Submitted for grading', mark: '7.00' },
      item(11, { completion: 1 }),
      item(13),
    ]);
    expect(outcome).toBe('done');
    expect(await material()).toEqual(['1011, 11 done, 12 gone, 13']);
    expect((await readUnit(database, 'moodle:101'))?.grades).toMatchObject({
      readAt: clock,
      items: [{ name: 'Essay', mark: '7.00' }, {}, {}],
    });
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
      one.ed === 'staffThreads' ? one.courseId : [],
    );
    return [outcome, courses];
  };
  const news = async (key: UnitKey) =>
    (await readUnit(database, key))?.news.rows.map(({ id }) => id);

  test('only: its page has its announcements, and claims no material', async () => {
    await sync();
    await ed('all', { threads: { 9002: [thread(5)] } });
    expect(await findSites(database, 'ed:9002')).toEqual({ courseId: 9002 });
    const page = await readUnit(database, 'ed:9002');
    expect(page).not.toHaveProperty('material');
    // Its lessons were read, and none has a date.
    expect(page?.deadlines?.dated).toEqual([]);
    expect(await news('ed:9002')).toEqual(['ed:5']);
  });

  test('completed, is read alone there too', async () => {
    await sync();
    await ed('all', { threads: { 9002: [thread(5)] } });
    await move('completed', 'ed:9002');
    const before = await everything(['announcements', 'feeds', 'lessons']);
    const more = {
      threads: { 9001: [thread(8)], 9002: [thread(6), thread(5)] },
    };
    expect(await ed(9002, more)).toEqual(['done', [9002]]);
    expect((await news('ed:9002'))?.sort()).toEqual(['ed:5', 'ed:6']);
    expect(await everything(['announcements', 'feeds', 'lessons'])).toBe(
      before,
    );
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

describe('the texts of a unit', () => {
  /** Moodle keeps no track of it, unless `more` says so. */
  const page = (
    cmid: number,
    more: Partial<MadeUpActivity> = {},
  ): MadeUpActivity => ({
    unitId: 101,
    cmid,
    module: 'page',
    name: `Item ${cmid}`,
    text: `<p>Text ${cmid}</p>`,
    ...more,
  });
  /** One of each way of completion, a folder and a text between them. */
  const SHELF: MadeUpActivity[] = [
    page(11),
    page(12, { completion: 0, way: 'manual' }),
    page(13, { completion: 0, way: 'viewing' }),
    page(14, { completion: 0, way: 'strange' }),
    // The two places say different things.
    page(15, { completion: 0 }),
    page(16, { way: 'manual' }),
    page(17, { completion: 1, way: 'viewing' }),
    page(18, { module: 'folder', files: ['a.pdf'] }),
    page(19, { module: 'label', inWeek: '<p>Between</p>' }),
    page(22, { module: 'cms', isBlank: true }),
    item(20, { module: 'quiz' }),
  ];
  const opened = (requests: MoodleRequest[]) =>
    requests.flatMap((one) => ('text' in one ? [one.cmid] : [])).sort();
  const weeks = (requests: MoodleRequest[]) =>
    requests.flatMap((one) => ('weekOf' in one ? [one.week] : []));
  const texts = async () =>
    Object.fromEntries(
      (await database.texts.toArray()).map(({ id, html, files }) => [
        id.slice(7),
        html?.replace(/<[^>]+>/g, '') ?? files?.map(({ name }) => name).join(),
      ]),
    );

  test('a whole sync opens no item that viewing ticks, or may tick', async () => {
    const { outcome, requests } = await sync(SHELF);
    expect(outcome).toBe('done');
    expect(opened(requests)).toEqual([11, 12, 18]);
    expect(await texts()).toEqual({
      11: 'Text 11',
      12: 'Text 12',
      18: 'a.pdf',
    });
    expect((await readOverview(database)).running).toBeUndefined();
    expect(await database.materialJobs.count()).toBe(0);
  });

  test('a second sync reads none again, until one is new or a week has passed', async () => {
    await sync(SHELF);
    const again = await sync(SHELF);
    expect([weeks(again.requests), opened(again.requests)]).toEqual([[], []]);
    const more = await sync([...SHELF, page(21)]);
    expect([weeks(more.requests), opened(more.requests)]).toEqual([[1], [21]]);
    clock += 7 * DAY;
    const later = await sync([...SHELF, page(21)]);
    expect(opened(later.requests)).toEqual([11, 12, 18, 21]);
  });

  test('one that viewing ticks from now on is not opened a second time', async () => {
    await sync(SHELF);
    clock += 7 * DAY;
    const { requests } = await sync([
      page(11, { way: 'viewing', completion: 0 }),
      page(12, { completion: 0, way: 'viewing' }),
    ]);
    expect(opened(requests)).toEqual([]);
    expect(await texts()).toMatchObject({ 11: 'Text 11', 12: 'Text 12' });
  });

  test('the student’s press opens it, and nothing else', async () => {
    await sync(SHELF);
    const { outcome, requests } = await run(
      (parts) => readItem(parts, 101, 'moodle:13'),
      SHELF,
    );
    expect(outcome).toBe('done');
    expect(requests).toEqual([
      { page: 'dashboard' },
      { text: 'page', cmid: 13 },
    ]);
    expect(await texts()).toMatchObject({ 13: 'Text 13' });
    // Not even a press opens what is no text, not there, closed or gone.
    await sync([page(22, { closed: true }), ...SHELF.slice(1)]);
    const open = async (id: string) => {
      const before: MoodleRequest[] = [];
      const pressed = run((parts) => readItem(parts, 101, id), SHELF, {
        instead: (request) => {
          before.push(request);
          return undefined;
        },
      });
      await expect(pressed).rejects.toThrow('can be opened');
      expect(before).toEqual([]);
    };
    for (const id of ['20', '99', '22', '11']) await open(`moodle:${id}`);
  });

  test('a press that fails, or under another account, changes nothing', async () => {
    await sync(SHELF);
    const press = async (more: Partial<MadeUpMoodle>, online = true) => {
      const { outcome } = await run(
        (parts) => readItem(parts, 101, 'moodle:11'),
        [page(11, { text: 'Other' })],
        more,
        online,
      );
      return outcome;
    };
    expect(await press({}, false)).toBe('offline');
    expect(await press({ userId: 0 })).toBe('signedOut');
    expect(await press({ userId: 8 })).toBe('otherAccount');
    expect(await texts()).toMatchObject({ 11: 'Text 11' });
  });

  test('stopped by the browser, it goes on with what is left', async () => {
    let first = true;
    const slow: Partial<MadeUpMoodle> = {
      instead: (request) => {
        // The run is over after four minutes.
        if ('text' in request && first) clock += 5 * MINUTE;
        if ('text' in request) first = false;
        return undefined;
      },
    };
    const one = await sync(SHELF, slow);
    expect(one.outcome).toBe('paused');
    expect((await readOverview(database)).running).toBeDefined();
    const two = await sync(SHELF);
    expect(two.outcome).toBe('done');
    // Neither the deadlines nor the weeks are read again.
    expect(two.requests.some((r) => 'list' in r || 'weekOf' in r)).toBe(false);
    expect([...opened(one.requests), ...opened(two.requests)].sort()).toEqual([
      11, 12, 18,
    ]);
    expect(Object.keys(await texts())).toEqual(['11', '12', '18']);
  });

  test('signed out in the middle: it is said, and the next sync goes on', async () => {
    // Moodle sends every page to its sign-in, also the one that says who it is.
    let isOut = false;
    const out = await sync(SHELF, {
      instead: (request) => {
        if ('text' in request) isOut = true;
        if (!isOut) return undefined;
        return 'call' in request
          ? callFailure('servicerequireslogin')
          : { kind: 'redirect' };
      },
    });
    expect(out.outcome).toBe('signedOut');
    expect((await readOverview(database)).lastTry?.outcome).toBe('signedOut');
    expect(await texts()).toEqual({});
    expect(opened((await sync(SHELF)).requests)).toEqual([11, 12, 18]);
  });

  test('another account in the middle saves nothing of theirs', async () => {
    await sync(SHELF, {
      instead: (request) =>
        'text' in request
          ? {
              kind: 'text',
              status: 200,
              text: itemPage({ ...page(request.cmid), text: 'Theirs' }, 8),
            }
          : undefined,
    });
    expect(await texts()).toEqual({});
  });

  test('a changed page is tried twice, leaves the old text, and is named after three syncs', async () => {
    await sync(SHELF);
    const broken: Partial<MadeUpMoodle> = {
      instead: (request) =>
        'text' in request && request.cmid === 11
          ? {
              kind: 'text',
              status: 200,
              text: itemPage(page(11)).replace('generalbox', 'newbox'),
            }
          : undefined,
    };
    clock += 7 * DAY;
    const names = async () => {
      const shelf = await readShelf(database, 101);
      return shelf && notRead(shelf).map(({ name }) => name);
    };
    const first = await sync(SHELF, broken);
    expect(first.outcome).toBe('done');
    expect(opened(first.requests)).toEqual([11, 11, 12, 18]);
    await sync(SHELF, broken);
    expect(await names()).toEqual([]);
    await sync(SHELF, broken);
    expect(await names()).toEqual(['Item 11']);
    expect(await texts()).toMatchObject({ 11: 'Text 11' });
    await sync(SHELF);
    expect(await names()).toEqual([]);
  });

  test('one that never answers is named too, and the others are read', async () => {
    const silent: Partial<MadeUpMoodle> = {
      instead: (request) =>
        'text' in request && request.cmid === 11 ? { kind: 'none' } : undefined,
    };
    for (const _ of [1, 2, 3])
      expect((await sync(SHELF, silent)).outcome).toBe('done');
    const shelf = await readShelf(database, 101);
    expect(shelf && notRead(shelf)).toMatchObject([{ name: 'Item 11' }]);
    expect(await texts()).toMatchObject({ 12: 'Text 12', 18: 'a.pdf' });
    // Alone, it does not stop the others either.
    await move('completed');
    clock += 8 * DAY;
    const { outcome, requests } = await alone(SHELF, silent);
    expect(outcome).toBe('done');
    expect(opened(requests)).toEqual([11, 11, 12, 18]);
  });

  test('an item missing on the page of its week is not read, and is named later', async () => {
    const shy = [page(11, { notInWeek: true }), item(20, { module: 'quiz' })];
    for (const _ of [1, 2, 3])
      expect(opened((await sync(shy)).requests)).toEqual([]);
    const shelf = await readShelf(database, 101);
    expect(shelf && notRead(shelf)).toMatchObject([{ name: 'Item 11' }]);
  });

  test('a completed unit is left out, and read whole on its own press', async () => {
    await sync(SHELF);
    await move('completed');
    clock += 8 * DAY;
    expect(weeks((await sync(SHELF)).requests)).toEqual([]);
    const { outcome, requests } = await alone(SHELF);
    expect(outcome).toBe('done');
    expect(weeks(requests)).toEqual([1]);
    expect(opened(requests)).toEqual([11, 12, 18]);
  });

  test('left for half an hour, it starts over, and what was left does not hide the deadlines', async () => {
    /** The time is up at the first request of this kind. */
    const upAt = (kind: 'text' | 'list'): Partial<MadeUpMoodle> => {
      let first = true;
      return {
        instead: (request) => {
          if (kind in request && first) {
            first = false;
            clock += 5 * MINUTE;
          }
          return undefined;
        },
      };
    };
    const all = [essayWork, ...SHELF];
    expect((await sync(all, upAt('text'))).outcome).toBe('paused');
    clock += 31 * MINUTE;
    const again = await sync(all, upAt('list'));
    expect(again.outcome).toBe('paused');
    expect(opened(again.requests)).toEqual([]);
    expect((await sync(all)).outcome).toBe('done');
    expect(await deadlines()).not.toEqual([]);
    expect(Object.keys(await texts())).toEqual(['11', '12', '18']);
  });

  test('moved to Completed while its texts are read, it is not asked for any more', async () => {
    let moved: Promise<unknown> | undefined;
    const { outcome, requests } = await run(
      (parts) =>
        syncMoodle({
          ...parts,
          moodle: {
            ...parts.moodle,
            week: async (...asked) => {
              moved ??= moveAnyUnit(
                database,
                'moodle:101',
                'completed',
                pointInTime(clock),
              );
              await moved;
              return parts.moodle.week(...asked);
            },
          },
        }),
      // Three weeks: two are asked for at once, the third is left.
      [...SHELF, page(31, { section: 2 }), page(32, { section: 3 })],
    );
    expect(outcome).toBe('done');
    expect(weeks(requests).length).toBeLessThan(3);
    expect(opened(requests)).toEqual([]);
  });
});

describe('what Today lists of the material (P-30)', () => {
  /** Moodle keeps no track of these. */
  const free = (cmid: number): MadeUpActivity => {
    const { completion: _, ...others } = item(cmid);
    return others;
  };
  const FREE = [essayWork, quizWork, free(11), free(12)];
  const press = (id: string, done = true) => {
    clock += MINUTE;
    return markDone(database, id, done, pointInTime(clock));
  };
  const rows = async () => {
    const found = await readStocks(database);
    const { lists } = await readOverview(database);
    const said = whatIsSaid(found?.ticks ?? [], lists, pointInTime(clock));
    return found && materialToDo(found.units, said).map(({ id }) => id);
  };
  const gaps = async () => {
    const { notRead, old, isAll } = (await readStocks(database)) ?? {};
    return { notRead, old, isAll };
  };
  const edWasRead = () =>
    database.sites.put({
      site: 'ed',
      otherAccount: false,
      lastRead: pointInTime(clock),
    });

  test('a mark is sent nowhere, and outlasts the next sync and a restart', async () => {
    await sync(FREE);
    const { requests: usual } = await sync(FREE);
    expect(await rows()).toEqual(['moodle:11', 'moodle:12']);
    await press('moodle:11');
    const { requests } = await sync(FREE);
    expect(requests).toEqual(usual);
    expect(await rows()).toEqual(['moodle:12']);
    database.close();
    database = await openDatabase();
    expect(await rows()).toEqual(['moodle:12']);
    await press('moodle:11', false);
    expect(await rows()).toEqual(['moodle:11', 'moodle:12']);
  });

  test('opening a text does not mark it done', async () => {
    await sync(FREE);
    const { outcome } = await run(
      (parts) => readItem(parts, 101, 'moodle:11'),
      FREE,
    );
    expect(outcome).toBe('done');
    expect(await rows()).toEqual(['moodle:11', 'moodle:12']);
  });

  test('once Moodle keeps track of a marked item, its word counts', async () => {
    await sync(FREE);
    await press('moodle:11');
    const others = [essayWork, quizWork, free(12)];
    await sync([...others, item(11)]);
    expect(await rows()).toEqual(['moodle:12', 'moodle:11']);
    await sync([...others, item(11, { completion: 1 })]);
    expect(await rows()).toEqual(['moodle:12']);
  });

  test('a unit moved to "Completed" leaves, and is not up to date when it comes back', async () => {
    expect(await readStocks(database)).toBeUndefined();
    await sync(FREE);
    await edWasRead();
    expect(await gaps()).toEqual({ notRead: [], old: [], isAll: true });
    await press('moodle:11');
    await move('completed');
    expect(await rows()).toEqual([]);
    await sync(FREE);
    await move('semester');
    expect(await rows()).toEqual(['moodle:12']);
    expect(await gaps()).toEqual({
      notRead: [],
      old: ['ABC1234'],
      isAll: false,
    });
    await sync(FREE);
    expect((await gaps()).isAll).toBe(true);
  });

  test('what was not read is named, and then an empty list claims nothing (H-03)', async () => {
    await sync(FREE);
    // Nobody knows yet what is on Ed.
    expect(await gaps()).toEqual({ notRead: ['Ed'], old: [], isAll: false });
    await edWasRead();
    await database.material.delete('moodle:102');
    expect(await gaps()).toMatchObject({ notRead: ['XYZ2001/XYZ5001'] });
    await database.courses.put({
      id: 9,
      written: 'ABC9999',
      name: 'Tutors',
      session: 'Semester 2',
      year: '2026',
    });
    expect((await gaps()).notRead).toEqual(['ABC9999', 'XYZ2001/XYZ5001']);
    await database.lessons.put({
      id: 'ed:9',
      modules: [],
      lessons: [],
      readAt: pointInTime(clock),
    });
    await sync(FREE);
    expect(await gaps()).toEqual({ notRead: [], old: [], isAll: true });
    // The last try to read the lessons failed.
    await database.lessons.update('ed:9', { missed: { times: 1 } });
    expect(await gaps()).toEqual({
      notRead: [],
      old: ['ABC9999'],
      isAll: false,
    });
  });

  test('without any unit an empty list claims nothing', async () => {
    await sync([], { courses: [], events: [] });
    await edWasRead();
    expect((await gaps()).isAll).not.toBe(true);
  });
});

describe('when an assignment was graded (P-13, D-12)', () => {
  const ON = 'Sunday, 15 November 2026, 9:00 AM';
  const graded = (more: Partial<MadeUpActivity> = {}): MadeUpActivity => ({
    ...essayWork,
    completion: 0,
    way: 'manual',
    mark: '7.00',
    gradedOn: ON,
    ...more,
  });
  const opened = (requests: readonly MoodleRequest[]) =>
    requests.flatMap((one) => ('assignment' in one ? one.assignment : []));
  const now = async () => {
    const { graded = [], gradesUnread } = (await readStocks(database)) ?? {};
    return {
      new: graded.map(({ unit, item, at }) => [unit.code, item.mark, at]),
      unread: gradesUnread,
    };
  };
  const AT = Date.parse('2026-11-14T22:00:00Z');
  const instead =
    (answer: ReturnType<typeof callAnswer>) => (request: MoodleRequest) =>
      'assignment' in request ? answer : undefined;

  test('its page is opened once, and only the time is kept', async () => {
    const { requests } = await sync([graded()]);
    expect(opened(requests)).toEqual([1011]);
    expect(await now()).toEqual({
      new: [['ABC1234', '7.00', AT]],
      unread: [],
    });
    expect(await database.graded.toArray()).toEqual([
      { id: 'moodle:1011', mark: '7.00', at: AT },
    ]);
    expect(await everything()).not.toContain('Nobody');
    expect(opened((await sync([graded()])).requests)).toEqual([]);
  });

  test('such pages come after everything that is read', async () => {
    const text = item(11, { way: 'manual', text: '<p>Words</p>' });
    const { requests } = await sync([graded(), text]);
    expect(requests.at(-1)).toEqual({ assignment: 1011 });
    expect(requests).toContainEqual({ text: 'page', cmid: 11 });
  });

  test('another mark is asked for again, and has the time of its own', async () => {
    await sync([graded()]);
    const again = graded({
      mark: '9.00',
      gradedOn: 'Sunday, 15 November 2026, 10:00 AM',
    });
    expect(opened((await sync([again])).requests)).toEqual([1011]);
    expect((await now()).new).toEqual([['ABC1234', '9.00', AT + 60 * MINUTE]]);
  });

  test('without a time it is in its unit only, and not asked for again', async () => {
    for (const mark of ['7.00', '8.00']) {
      const one = graded({
        mark,
        gradedOn: mark === '7.00' ? 'some day' : undefined,
      } as Partial<MadeUpActivity>);
      expect(opened((await sync([one])).requests)).toEqual([1011]);
      expect((await now()).new).toEqual([]);
      expect(opened((await sync([one])).requests)).toEqual([]);
    }
    const page = await readUnit(database, 'moodle:101');
    expect(page?.grades?.items).toMatchObject([{ mark: '8.00' }]);
  });

  test('a page that viewing ticks, or may tick, is never opened', async () => {
    for (const way of ['viewing', 'strange', undefined] as const) {
      const { way: _, ...rest } = graded();
      const { requests } = await sync([way ? { ...rest, way } : rest]);
      expect(opened(requests)).toEqual([]);
      clock += 8 * DAY;
    }
  });

  test('a quiz and an assignment without a mark are not opened', async () => {
    const { mark: _, ...open } = graded();
    const marked = { ...quizWork, mark: '5.00', way: 'manual' as const };
    expect(opened((await sync([open, marked])).requests)).toEqual([]);
  });

  test('a page that is refused is tried twice in a sync, and in later ones for a day', async () => {
    const refused = { instead: instead(callFailure('nopermissions')) };
    expect(opened((await sync([graded()], refused)).requests)).toEqual([
      1011, 1011,
    ]);
    expect((await now()).new).toEqual([]);
    clock += 12 * 60 * MINUTE;
    expect(opened((await sync([graded()])).requests)).toEqual([1011]);
    expect((await now()).new).toHaveLength(1);

    const other = graded({ mark: '8.00' });
    await sync([other], refused);
    clock += DAY;
    expect(opened((await sync([other], refused)).requests)).toEqual([]);
  });

  test('signed out or too many requests: nothing is noted, and the next sync asks', async () => {
    for (const answer of [
      { kind: 'text', status: 429, text: '' } as const,
      // The data call then says that nobody is signed in.
      { kind: 'redirect' } as const,
    ]) {
      const { graded: table } = database;
      await table.clear();
      let isOut = false;
      const { requests } = await sync([graded()], {
        instead: (request) => {
          if ('assignment' in request) {
            isOut = answer.kind === 'redirect';
            return answer;
          }
          return isOut && 'call' in request
            ? callFailure('servicerequireslogin')
            : undefined;
        },
      });
      expect(opened(requests)).toEqual([1011]);
      expect(await table.count()).toBe(0);
      expect(opened((await sync([graded()])).requests)).toEqual([1011]);
      expect((await now()).new).toHaveLength(1);
    }
  });

  test('of a completed unit nothing is opened or new', async () => {
    await sync([graded()]);
    await move('completed');
    expect((await now()).new).toEqual([]);
    const other = [graded({ mark: '8.00' })];
    expect(opened((await sync(other)).requests)).toEqual([]);
    expect(opened((await alone(other)).requests)).toEqual([]);
  });

  test('a unit whose grades were not read is named, and one without a grade page is not', async () => {
    const answer = (status: number) => ({
      instead: (request: MoodleRequest) =>
        'list' in request && request.list === 'grades' && request.unitId === 101
          ? status === 404
            ? noGradePage()
            : ({ kind: 'text', status, text: '' } as const)
          : undefined,
    });
    await sync([graded(), quizWork], answer(404));
    expect((await now()).unread).toEqual([]);
    await sync([graded(), quizWork], answer(403));
    expect((await now()).unread).toEqual(['ABC1234']);
  });
});
