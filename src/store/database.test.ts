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
    'jobs',
    'sites',
    'units',
  ]);
  now.close();
});

test('data of version 0.2 is brought along, and nothing is lost', async () => {
  const old = new Dexie('unidock');
  old.version(1).stores({});
  old
    .version(2)
    .stores({ units: 'id', items: 'id', dates: 'id', sites: 'site' });
  await old.open();
  const item = { id: 'moodle:assign:11', unitId: 1, name: 'Essay' };
  const date = {
    id: 'calendar:1',
    itemId: item.id,
    source: 'calendar',
    at: 5,
    seenAt: 9,
  };
  await old.table('items').put(item);
  await old.table('dates').put(date);
  old.close();

  const now = await openDatabase();
  expect(await now.items.toArray()).toEqual([{ ...item, seenAt: 0 }]);
  expect(await now.dates.toArray()).toEqual([{ ...date, kind: 'due' }]);
  now.close();
});
