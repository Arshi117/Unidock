import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { openDatabase } from './database';

test('the database is created empty and opens again after it was closed', async () => {
  const first = await openDatabase();
  expect(first.tables).toEqual([]);
  expect(first.verno).toBe(1);
  first.close();

  const again = await openDatabase();
  expect(again.isOpen()).toBe(true);
  expect((await indexedDB.databases()).map(({ name }) => name)).toEqual([
    'unidock',
  ]);
  again.close();
});

test('the background program and a page can open it at the same moment', async () => {
  const both = await Promise.all([openDatabase(), openDatabase()]);
  expect(both.map((database) => database.isOpen())).toEqual([true, true]);
  for (const database of both) database.close();
});
