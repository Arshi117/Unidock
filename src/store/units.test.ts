import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { pointInTime } from '../core/time';
import { type Database, openDatabase } from './database';
import { moveUnit } from './units';

let database: Database;
beforeEach(async () => {
  await Dexie.delete('unidock');
  database = await openDatabase();
  await database.units.bulkPut([
    { id: 101, name: 'Boats', code: 'ABC1234' },
    { id: 103, name: 'Lounge' },
  ]);
});
afterEach(() => database.close());

const at = (n: number) => pointInTime(n);
const moves = () => database.moves.toArray();

test('a move is still there after the browser was closed', async () => {
  await moveUnit(database, 'moodle:101', 'completed', at(1));
  database.close();
  database = await openDatabase();
  expect(await moves()).toEqual([{ id: 'moodle:101', to: 'completed', at: 1 }]);
});

test('a second press changes nothing, also not the time', async () => {
  await moveUnit(database, 'moodle:101', 'semester', at(1));
  expect(await moves()).toEqual([]);
  await moveUnit(database, 'moodle:101', 'completed', at(2));
  await moveUnit(database, 'moodle:101', 'completed', at(3));
  expect(await moves()).toMatchObject([{ at: 2 }]);
  await moveUnit(database, 'moodle:101', 'semester', at(4));
  expect(await moves()).toEqual([{ id: 'moodle:101', to: 'semester', at: 4 }]);
});

test('a page that is no unit, or an unknown one, is not moved', async () => {
  for (const id of ['moodle:103', 'moodle:999'] as const)
    await expect(moveUnit(database, id, 'completed', at(1))).rejects.toThrow();
  expect(await moves()).toEqual([]);
});
