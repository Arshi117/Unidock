import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { pointInTime } from '../core/time';
import { type Database, openDatabase } from './database';
import { saveGrades } from './grades';
import { type UnitPage, watchUnit } from './material';

let database: Database;
beforeEach(async () => {
  await Dexie.delete('unidock');
  database = await openDatabase();
  await database.units.put({ id: 1, name: 'Boats', code: 'ABC1234' });
});
afterEach(() => database.close());

const save = (mark: string, at: number) =>
  saveGrades(
    database,
    [{ unitId: 1, found: [{ id: 5, name: 'Essay', mark }] }],
    pointInTime(at),
  );

test('an open page of the unit shows a new mark by itself', async () => {
  let page: UnitPage | undefined;
  const fail = vi.fn();
  const stop = watchUnit(
    'moodle:1',
    (now) => {
      page = now;
    },
    fail,
  );
  await vi.waitFor(() => expect(page).toBeDefined());
  expect(page).not.toHaveProperty('grades');
  await save('7.00', 1);
  await vi.waitFor(() =>
    expect(page?.grades?.items).toMatchObject([{ mark: '7.00' }]),
  );
  await save('8.00', 2);
  await vi.waitFor(() =>
    expect(page?.grades?.items).toMatchObject([{ mark: '8.00' }]),
  );
  expect(fail).not.toHaveBeenCalled();
  stop();
});
