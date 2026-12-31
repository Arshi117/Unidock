import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Item } from '../core/deadlines';
import { materialToDo, type SavedPiece, whatIsSaid } from '../core/material';
import { pointInTime } from '../core/time';
import { type Database, openDatabase } from './database';
import { readStocks, readUnit } from './material';
import { type Overview, readOverview, watchOverview } from './moodle';
import { markDone } from './ticks';

const READ = pointInTime(1000);
const at = (n: number) => pointInTime(READ + n);
const group = { id: 'moodle:1', module: 'choicegroup', tracked: false };

let database: Database;
beforeEach(async () => {
  await Dexie.delete('unidock');
  database = await openDatabase();
  await database.units.put({
    id: 101,
    name: 'Boats',
    code: 'ABC1234',
    lists: { at: READ, complete: true },
  });
  await database.sites.put({
    site: 'moodle',
    accountId: 7,
    otherAccount: false,
    lastRead: { at: READ, from: pointInTime(0), until: pointInTime(9999) },
  });
});
afterEach(() => database.close());

/** Saves an item with one deadline, last seen by the last sync or before it. */
async function save(item: Partial<Item> & { id: string }, seenAt = READ) {
  await database.items.put({ unitId: 101, name: 'Group', ...item, seenAt });
  await database.dates.put({
    id: `date of ${item.id}`,
    itemId: item.id,
    source: item.list ? 'list' : 'calendar',
    kind: 'due',
    at: pointInTime(500),
    seenAt,
  });
}
const done = async () =>
  (await readOverview(database)).lists?.done.map((row) => row.progress);

test('a press is still there after the browser was closed, and can be undone', async () => {
  await save(group);
  expect(await done()).toEqual([]);
  await markDone(database, group.id, true, at(1));
  database.close();
  database = await openDatabase();
  expect(await done()).toEqual(['ticked']);
  await markDone(database, group.id, false, at(2));
  expect(await done()).toEqual([]);
  expect(await database.ticks.count()).toBe(0);
});

test('a second press changes nothing, also not the time', async () => {
  await save(group);
  await markDone(database, group.id, true, at(1));
  await markDone(database, group.id, true, at(2));
  expect(await database.ticks.toArray()).toEqual([{ id: group.id, at: at(1) }]);
});

test.each<[string, Partial<Item>]>([
  [
    'an assignment that Moodle tracks',
    { module: 'assign', list: 'dated', tracked: true },
  ],
  [
    'a quiz that Moodle tracks',
    { module: 'quiz', list: 'dated', tracked: true },
  ],
  ['what Moodle tracks', { tracked: true }],
  ['what Moodle may track', {}],
])('%s cannot be marked done here', async (_, change) => {
  const { tracked: _known, ...unknown } = group;
  await save({ ...unknown, ...change });
  await expect(markDone(database, group.id, true, at(1))).rejects.toThrow();
  expect(await database.ticks.count()).toBe(0);
});

test('an assignment that Moodle no longer lists can', async () => {
  await save({ id: group.id, module: 'assign', list: 'dated' }, at(-100));
  await markDone(database, group.id, true, at(1));
  expect(await done()).toEqual(['ticked']);
});

test('a quiz that Moodle does not track can, once its deadline has passed', async () => {
  await save({ ...group, module: 'quiz', list: 'dated' });
  const early = pointInTime(499);
  await expect(markDone(database, group.id, true, early)).rejects.toThrow();
  await markDone(database, group.id, true, at(1));
  expect(await done()).toEqual(['ticked']);
  await markDone(database, group.id, false, at(2));
  expect(await done()).toEqual([]);
});

test('an open page sees the press at once', async () => {
  await save(group);
  const seen: (string | undefined)[] = [];
  let news = Promise.withResolvers<void>();
  const stop = watchOverview(
    database,
    ({ lists }: Overview) => {
      seen.push(lists?.done[0]?.progress ?? 'open');
      news.resolve();
    },
    (error) => news.reject(error),
  );
  await news.promise;
  news = Promise.withResolvers();
  await markDone(database, group.id, true, at(1));
  await news.promise;
  stop();
  expect(seen).toEqual(['open', 'ticked']);
});

test('an unknown item cannot be marked', async () => {
  await expect(markDone(database, 'moodle:9', true, at(1))).rejects.toThrow();
});

test('it goes out of sight with the data when another account is there', async () => {
  await save(group);
  await markDone(database, group.id, true, at(1));
  await database.sites.update('moodle', { otherAccount: true });
  expect((await readOverview(database)).lists).toBeUndefined();
  for (const press of [true, false])
    await expect(markDone(database, group.id, press, at(2))).rejects.toThrow();
  await database.sites.update('moodle', { otherAccount: false });
  expect(await done()).toEqual(['ticked']);
});

describe('material (P-30)', () => {
  const piece = (more: Partial<SavedPiece> = {}): SavedPiece => ({
    id: 'moodle:11',
    name: 'Tides',
    module: 'page',
    open: true,
    tracked: false,
    done: false,
    ...more,
  });
  const keep = (...pieces: SavedPiece[]) =>
    database.material.put({
      id: 'moodle:101',
      readAt: READ,
      sections: [{ id: 1, number: 1, title: 'Week 1', pieces }],
    });
  const toDo = async (now = at(1)) => {
    const { units = [], ticks = [] } = (await readStocks(database)) ?? {};
    const { lists } = await readOverview(database);
    return materialToDo(units, whatIsSaid(ticks, lists, now)).map(
      ({ id }) => id,
    );
  };

  test('a press takes it off Today, writes only that, and "Undo" brings it back', async () => {
    await keep(piece());
    const all = async () => {
      const kept: Record<string, unknown> = {};
      for (const table of database.tables)
        if (table.name !== 'ticks') kept[table.name] = await table.toArray();
      return kept;
    };
    const before = await all();
    expect(await toDo()).toEqual(['moodle:11']);
    await markDone(database, 'moodle:11', true, at(1));
    // A second press does not change the time.
    await markDone(database, 'moodle:11', true, at(2));
    expect(await toDo()).toEqual([]);
    expect(await database.ticks.toArray()).toEqual([
      { id: 'moodle:11', at: at(1) },
    ]);
    const page = await readUnit(database, 'moodle:101');
    expect(page?.ticks).toEqual([{ id: 'moodle:11', at: at(1) }]);
    expect(await all()).toEqual(before);
    await markDone(database, 'moodle:11', false, at(3));
    expect(await toDo()).toEqual(['moodle:11']);
    expect(await database.ticks.count()).toBe(0);
  });

  test.each<[string, Partial<SavedPiece>]>([
    ['what Moodle tracks', { tracked: true }],
    ['what is not open', { open: false }],
    ['what is gone', { gone: true }],
    ['an assignment', { module: 'assign' }],
    ['a quiz', { module: 'quiz' }],
    ['a text between the items', { module: 'label' }],
  ])('%s cannot be marked', async (_, more) => {
    await keep(piece(more));
    await expect(
      markDone(database, 'moodle:11', true, at(1)),
    ).rejects.toThrow();
    expect(await database.ticks.count()).toBe(0);
  });

  test('an item with a deadline has one mark for both (P-15)', async () => {
    await save(group);
    await keep(piece({ id: 'moodle:1', module: 'choicegroup' }));
    await markDone(database, 'moodle:1', true, at(1));
    expect(await done()).toEqual(['ticked']);
    expect(await toDo()).toEqual([]);
  });

  test('a package with a mark whose deadline is over is not to do (P-26)', async () => {
    await save({ ...group, module: 'scorm', marked: true });
    await keep(piece({ id: 'moodle:1', module: 'scorm' }));
    expect(await toDo()).toEqual([]);
    expect(await toDo(pointInTime(499))).toEqual(['moodle:1']);
  });

  test('nothing is listed or marked for another account', async () => {
    await keep(piece());
    await database.sites.update('moodle', { otherAccount: true });
    expect(await readStocks(database)).toBeUndefined();
    await expect(
      markDone(database, 'moodle:11', true, at(1)),
    ).rejects.toThrow();
  });
});
