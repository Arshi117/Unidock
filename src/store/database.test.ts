import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { beforeEach, expect, test } from 'vitest';
import { openDatabase } from './database';

beforeEach(() => Dexie.delete('unidock'));

test('the database is created and opens again after it was closed', async () => {
  const first = await openDatabase();
  await first.units.put({ id: 1, name: 'Boats' });
  first.close();

  const again = await openDatabase();
  expect(await again.units.toArray()).toEqual([{ id: 1, name: 'Boats' }]);
  again.close();
});

test('the background program and a page can open it at the same moment', async () => {
  const both = await Promise.all([openDatabase(), openDatabase()]);
  expect(both.map((database) => database.isOpen())).toEqual([true, true]);
  for (const database of both) database.close();
});

test('the empty database of version 0.1.0 gets its tables', async () => {
  const old = new Dexie('unidock');
  old.version(1).stores({});
  await old.open();
  old.close();

  const now = await openDatabase();
  expect(now.tables.map((table) => table.name).sort()).toEqual([
    'dates',
    'items',
    'sites',
    'units',
  ]);
  now.close();
});
