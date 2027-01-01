import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { pointInTime } from '../core/time';
import { type Database, openDatabase } from './database';
import { saveGrades, saveWorth } from './grades';
import { readUnit, type UnitPage, watchUnit } from './material';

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

describe('what the parts are worth (A-20)', () => {
  const worth = async () => (await readUnit(database, 'moodle:1'))?.worth;
  const give = (percent: number, part = 'other') =>
    saveWorth(database, 'moodle:1', [{ part, percent }]);

  test('is on the page of the unit, and no sync changes it', async () => {
    await save('7.00', 1);
    expect(await worth()).toBeUndefined();
    await give(20);
    const saved = {
      id: 'moodle:1',
      parts: [
        { id: 'other', name: { kind: 'other' }, items: [5], percent: 20 },
      ],
    };
    expect(await worth()).toEqual(saved);
    await save('9.00', 2);
    await saveGrades(database, [{ unitId: 1 }], pointInTime(3));
    await saveGrades(
      database,
      [{ unitId: 1, found: 'noPage' }],
      pointInTime(4),
    );
    expect(await worth()).toEqual(saved);
    await give(30);
    expect((await worth())?.parts).toMatchObject([{ percent: 30 }]);
  });

  test('a part that is not there is not kept, and a unit without grades has none', async () => {
    await expect(give(20)).rejects.toThrow('no grades');
    await save('7.00', 1);
    await give(20, 'quizzes');
    expect((await worth())?.parts).toEqual([]);
    await expect(give(120)).rejects.toThrow('cannot stand together');
  });

  test('another account on Ed changes nothing either', async () => {
    await save('7.00', 1);
    await database.sites.put({ site: 'ed', accountId: 8, otherAccount: true });
    await expect(give(50)).rejects.toThrow('Nothing is shown');
    expect(await database.worths.count()).toBe(0);
  });

  test('another account neither sees nor changes it', async () => {
    await save('7.00', 1);
    await give(20);
    const before = await database.worths.toArray();
    await database.sites.put({
      site: 'moodle',
      accountId: 7,
      otherAccount: true,
    });
    expect(await worth()).toBeUndefined();
    await expect(give(50)).rejects.toThrow('Nothing is shown');
    expect(await database.worths.toArray()).toEqual(before);
  });
});
