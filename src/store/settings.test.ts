import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { DEFAULTS, type Settings } from '../core/settings';
import { pointInTime } from '../core/time';
import { type Database, openDatabase } from './database';
import { checkAccount } from './moodle';
import { changeSetting, readSavedSettings, watchSettings } from './settings';

let database: Database;
beforeEach(async () => {
  await Dexie.delete('unidock');
  database = await openDatabase();
});
afterEach(() => database.close());

test('a choice is still there after the browser was closed', async () => {
  expect(await readSavedSettings(database)).toEqual(DEFAULTS);
  await changeSetting(database, { name: 'language', value: 'zh-CN' });
  database.close();
  database = await openDatabase();
  expect(await readSavedSettings(database)).toEqual({
    ...DEFAULTS,
    language: 'zh-CN',
  });
  await changeSetting(database, { name: 'language', value: 'en' });
  expect(await readSavedSettings(database)).toEqual(DEFAULTS);
});

test('a page is told at once, and after every change', async () => {
  const shown: Settings[] = [];
  const stop = watchSettings(
    database,
    (settings) => shown.push(settings),
    (error) => {
      throw error;
    },
  );
  await expect.poll(() => shown).toEqual([DEFAULTS]);
  await changeSetting(database, { name: 'language', value: 'zh-CN' });
  await expect
    .poll(() => shown.at(-1))
    .toEqual({
      ...DEFAULTS,
      language: 'zh-CN',
    });
  stop();
});

test('another account hides what is saved, but not the student’s language', async () => {
  await changeSetting(database, { name: 'language', value: 'zh-CN' });
  await database.sites.put({
    site: 'moodle',
    accountId: 7,
    otherAccount: false,
    lastTry: { at: pointInTime(1), outcome: 'done' },
  });
  expect(await checkAccount(database, 8)).toBe(false);
  expect(await readSavedSettings(database)).toEqual({
    ...DEFAULTS,
    language: 'zh-CN',
  });
});
