import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { beforeEach, expect, test } from 'vitest';
import { DEFAULTS } from '../core/settings';
import { pointInTime } from '../core/time';
import { openDatabase } from './database';
import { readUnit } from './material';
import { readOverview } from './moodle';
import { readSavedSettings } from './settings';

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
    'announcements',
    'courses',
    'dates',
    'feeds',
    'graded',
    'grades',
    'items',
    'jobs',
    'lessons',
    'material',
    'materialJobs',
    'moves',
    'quizzes',
    'search',
    'settings',
    'sites',
    'slides',
    'tasks',
    'texts',
    'ticks',
    'tools',
    'units',
    'weeks',
    'worths',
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

test('data of version 0.5.0 is kept whole, and every unit is in this semester', async () => {
  const old = new Dexie('unidock');
  old.version(1).stores({});
  old
    .version(2)
    .stores({ units: 'id', items: 'id', dates: 'id', sites: 'site' });
  old.version(3);
  old.version(4).stores({ jobs: 'id' });
  await old.open();
  const at = pointInTime(9);
  const records = {
    units: {
      id: 1,
      name: 'Boats',
      code: 'ABC1234',
      lists: { at, complete: true },
    },
    items: {
      id: 'moodle:11',
      unitId: 1,
      name: 'Essay',
      module: 'assign',
      list: 'dated',
      seenAt: at,
    },
    dates: {
      id: 'list:11',
      itemId: 'moodle:11',
      source: 'list',
      kind: 'due',
      at: 5,
      seenAt: at,
    },
    sites: {
      site: 'moodle',
      accountId: 7,
      otherAccount: false,
      lastRead: { at, from: 0, until: 99 },
      lastTry: { at, outcome: 'done' },
    },
    jobs: { id: 'unit:1', tries: 0, unit: { id: 1, name: 'Boats' } },
  };
  for (const [table, record] of Object.entries(records))
    await old.table(table).put(record);
  old.close();

  const now = await openDatabase();
  for (const [table, record] of Object.entries(records))
    expect(await now.table(table).toArray()).toEqual([record]);
  const { lists, units } = await readOverview(now);
  expect(lists?.dated.map((row) => row.name)).toEqual(['Essay']);
  expect(units?.semester.map((unit) => unit.code)).toEqual(['ABC1234']);
  expect(units?.completed).toEqual([]);
  expect(await now.courses.count()).toBe(0);
  expect(await now.announcements.count()).toBe(0);
  now.close();
});

test('data from before Settings is kept whole, and starts in English', async () => {
  const old = new Dexie('unidock');
  old.version(8).stores({
    units: 'id',
    items: 'id',
    dates: 'id',
    sites: 'site',
    jobs: 'id',
    moves: 'id',
    courses: 'id',
    announcements: 'id, unit',
    feeds: 'id',
    ticks: 'id',
  });
  await old.open();
  const at = pointInTime(9);
  const records = {
    units: { id: 1, name: 'Boats', code: 'ABC1234' },
    moves: { id: 'moodle:1', to: 'completed', at },
    announcements: { id: 'ed:5', unit: 'ed:1', title: 'Tides' },
    ticks: { id: 'moodle:11', at },
  };
  for (const [table, record] of Object.entries(records))
    await old.table(table).put(record);
  old.close();

  const now = await openDatabase();
  for (const [table, record] of Object.entries(records))
    expect(await now.table(table).toArray()).toEqual([record]);
  expect(await readSavedSettings(now)).toEqual(DEFAULTS);
  now.close();
});

test('data from before the pages of the units is kept whole, and no material is claimed', async () => {
  const old = new Dexie('unidock');
  old.version(9).stores({
    units: 'id',
    items: 'id',
    dates: 'id',
    sites: 'site',
    jobs: 'id',
    moves: 'id',
    courses: 'id',
    announcements: 'id, unit',
    feeds: 'id',
    ticks: 'id',
    settings: 'id',
  });
  await old.open();
  const at = pointInTime(9);
  const records = {
    units: {
      id: 1,
      name: 'Boats',
      code: 'ABC1234',
      lists: { at, complete: true },
    },
    items: {
      id: 'moodle:11',
      unitId: 1,
      name: 'Essay',
      module: 'assign',
      list: 'noDate',
      seenAt: at,
    },
    sites: {
      site: 'moodle',
      accountId: 7,
      otherAccount: false,
      lastRead: { at, from: 0, until: 99 },
    },
    settings: { id: 'language', value: 'zh-CN' },
  };
  for (const [table, record] of Object.entries(records))
    await old.table(table).put(record);
  old.close();

  const now = await openDatabase();
  for (const [table, record] of Object.entries(records))
    expect(await now.table(table).toArray()).toEqual([record]);
  const page = await readUnit(now, 'moodle:1');
  expect(page?.deadlines?.noDate.map((row) => row.name)).toEqual(['Essay']);
  expect(page).not.toHaveProperty('material');
  now.close();
});

test('data from before the lessons is kept whole, and no lesson is claimed', async () => {
  const old = new Dexie('unidock');
  old.version(11).stores({
    units: 'id',
    items: 'id',
    dates: 'id',
    sites: 'site',
    jobs: 'id',
    moves: 'id',
    courses: 'id',
    announcements: 'id, unit',
    feeds: 'id',
    ticks: 'id',
    settings: 'id',
    material: 'id',
    weeks: 'id, unit',
    texts: 'id, unit',
    materialJobs: 'id',
  });
  await old.open();
  const records = {
    courses: {
      id: 9,
      written: 'ABC1234',
      code: 'ABC1234',
      name: 'Boats',
      session: 'Semester 2',
      year: '2026',
    },
    texts: { id: 'moodle:11', unit: 'moodle:1', html: '<p>Tides</p>' },
  };
  for (const [table, record] of Object.entries(records))
    await old.table(table).put(record);
  old.close();

  const now = await openDatabase();
  for (const [table, record] of Object.entries(records))
    expect(await now.table(table).toArray()).toEqual([record]);
  const page = await readUnit(now, 'ed:9');
  expect(page).toBeDefined();
  expect(page).not.toHaveProperty('ed');
  now.close();
});

test('a lesson with a code task is read again for its number, and no other', async () => {
  const old = new Dexie('unidock');
  old.version(14).stores({ slides: 'id, unit' });
  await old.open();
  const slides = ['code', 'text'].map((kind, n) => ({
    id: n + 1,
    unit: 'ed:9',
    sign: 'a',
    readAt: 5,
    slides: [{ id: n + 7, kind, name: '', done: true, html: '<p>Hi</p>' }],
  }));
  await old.table('slides').bulkPut(slides);
  old.close();

  const now = await openDatabase();
  const [code, text] = await now.slides.toArray();
  expect(code).not.toHaveProperty('sign');
  expect({ ...code, sign: 'a' }).toEqual(slides[0]);
  expect(text).toEqual(slides[1]);
  now.close();
});

test('a lesson with a video is read again for its address, and no other', async () => {
  const old = new Dexie('unidock');
  old.version(18).stores({ slides: 'id, unit' });
  await old.open();
  const slides = [
    { kind: 'video' },
    { kind: 'text', html: '<p>A</p><object type="video" title=""></object>' },
    { kind: 'text', html: '<p>A video</p>' },
    { kind: 'pdf' },
  ].map((slide, n) => ({
    id: n + 1,
    unit: 'ed:9',
    sign: 'a',
    readAt: 5,
    slides: [{ id: n + 7, name: '', done: true, ...slide }],
  }));
  await old.table('slides').bulkPut(slides);
  old.close();

  const now = await openDatabase();
  const kept = await now.slides.toArray();
  expect(kept.map(({ sign }) => sign)).toEqual([
    undefined,
    undefined,
    'a',
    'a',
  ]);
  // Nothing but the sign is gone, so they can be read until then.
  expect(kept.map((one) => ({ ...one, sign: 'a' }))).toEqual(slides);
  now.close();
});

test('lessons that were read before their dates stay, and count as not read until the next sync', async () => {
  const old = new Dexie('unidock');
  old.version(12).stores({
    units: 'id',
    items: 'id',
    dates: 'id',
    sites: 'site',
    jobs: 'id',
    moves: 'id',
    courses: 'id',
    announcements: 'id, unit',
    feeds: 'id',
    ticks: 'id',
    settings: 'id',
    material: 'id',
    weeks: 'id, unit',
    texts: 'id, unit',
    materialJobs: 'id',
    lessons: 'id',
    slides: 'id, unit',
  });
  await old.open();
  const list = {
    id: 'ed:9',
    modules: [],
    readAt: 5,
    lessons: [{ id: 1, name: 'Tides', open: true, status: 'new' }],
  };
  const records = {
    courses: {
      id: 9,
      written: 'ABC1234',
      code: 'ABC1234',
      name: 'Boats',
      session: 'Semester 2',
      year: '2026',
    },
    slides: { id: 1, unit: 'ed:9', slides: [] },
    ticks: { id: 'moodle:11', at: 3 },
    sites: { site: 'ed', accountId: 70, otherAccount: false, lastRead: 5 },
  };
  await old.table('lessons').put(list);
  for (const [table, record] of Object.entries(records))
    await old.table(table).put(record);
  old.close();

  const now = await openDatabase();
  for (const [table, record] of Object.entries(records))
    expect(await now.table(table).toArray()).toEqual([record]);
  expect(await now.lessons.toArray()).toEqual([
    { ...list, missed: { times: 1 } },
  ]);
  expect((await readOverview(now)).unread).toMatchObject([{ onEd: 9 }]);
  now.close();
});

test('a store from before the grades keeps all it has, and has none yet', async () => {
  const old = new Dexie('unidock');
  old.version(15).stores({ units: 'id', items: 'id', ticks: 'id' });
  await old.open();
  const records = {
    units: { id: 1, name: 'Boats', code: 'ABC1234' },
    items: { id: 'moodle:11', unitId: 1, name: 'Essay', marked: true },
    ticks: { id: 'moodle:11', at: 3 },
  };
  for (const [table, record] of Object.entries(records))
    await old.table(table).put(record);
  old.close();

  const now = await openDatabase();
  for (const [table, record] of Object.entries(records))
    expect(await now.table(table).toArray()).toEqual([record]);
  expect(await now.grades.toArray()).toEqual([]);
  now.close();
});
