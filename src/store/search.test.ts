import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  type SavedLesson,
  type SavedPiece,
  type SavedSection,
  type Slide,
  weeksOf,
} from '../core/material';
import { entriesOf, groupOf } from '../core/search';
import { pointInTime } from '../core/time';
import { type Database, openDatabase, type SiteState } from './database';
import {
  makeIndex,
  readFindable,
  type SearchState,
  watchSearch,
} from './search';

const at = pointInTime;
const NOW = at(1_000_000);

const piece = (
  id: number,
  name: string,
  module: string,
  more: Partial<SavedPiece> = {},
): SavedPiece => ({
  id: `moodle:${id}`,
  name,
  module,
  open: true,
  tracked: false,
  done: false,
  ...more,
});
const lesson = (
  id: number,
  name: string,
  more: Partial<SavedLesson> = {},
): SavedLesson => ({
  id,
  name,
  open: true,
  timed: false,
  status: 'new',
  slides: 1,
  sign: 'a',
  ...more,
});
const slide = (id: number, name: string, html: string): Slide => ({
  id,
  name,
  kind: 'text',
  done: false,
  html,
});
const COAST: SavedSection[] = [
  {
    id: 1,
    number: 1,
    title: 'Week 1: Estuaries',
    hasText: true,
    pieces: [
      piece(11, 'Field report', 'assign'),
      piece(12, 'Reading the chart', 'page'),
      piece(13, 'Salt is what you taste…', 'label'),
      piece(14, 'Maps of the bay', 'folder'),
      piece(15, 'Lecture links', 'lti'),
    ],
  },
];

let database: Database;
let stop = () => {};
/** What the page was told last. */
let last: SearchState | undefined;
const ready = () =>
  vi.waitFor(
    () => {
      if (!last || last.left > 0) throw new Error('not ready');
      return last;
    },
    { timeout: 3000, interval: 5 },
  );
const start = () => {
  last = undefined;
  stop = watchSearch(
    (state) => {
      last = state;
    },
    (error) => {
      throw error;
    },
  );
  return ready();
};
const found = (typed: string) =>
  last?.find(typed).hits.map(({ entry }) => [groupOf(entry), entry.title]);
/** Until the index has followed a change. */
const later = (typed: string, titles: readonly string[]) =>
  vi.waitFor(
    () => expect(found(typed)?.map(([, title]) => title)).toEqual(titles),
    { timeout: 3000, interval: 10 },
  );

beforeEach(async () => {
  await Dexie.delete('unidock');
  database = await openDatabase();
  const moodle: SiteState = {
    site: 'moodle',
    accountId: 7,
    otherAccount: false,
    timeZone: 'Australia/Melbourne',
    lastRead: { at: NOW, from: at(0), until: at(9_000_000) },
    lastTry: { at: NOW, outcome: 'done' },
  };
  await database.sites.put(moodle);
  await database.sites.put({
    site: 'ed',
    accountId: 8,
    otherAccount: false,
    lastRead: NOW,
  });
  const lists = { at: NOW, complete: true };
  await database.units.bulkPut([
    {
      id: 101,
      name: 'ABC1001 Coastal Biology - S2 2026',
      code: 'ABC1001',
      lists,
    },
    { id: 102, name: 'ABC2002 Old Maps - S1 2026', code: 'ABC2002', lists },
  ]);
  await database.moves.put({ id: 'moodle:102', to: 'completed', at: at(5) });
  await database.courses.put({
    id: 901,
    code: 'ABC1001',
    written: 'ABC1001',
    name: 'Coastal Biology',
    session: 'Semester 2',
    year: '2026',
    seenAt: NOW,
  } as never);
  await database.items.put({
    id: 'moodle:11',
    unitId: 101,
    name: 'Field report',
    module: 'assign',
    list: 'dated',
    seenAt: NOW,
  });
  await database.dates.put({
    id: 'list:11',
    itemId: 'moodle:11',
    source: 'list',
    kind: 'due',
    at: at(2_000_000),
    seenAt: NOW,
  });
  await database.material.bulkPut([
    { id: 'moodle:101', readAt: NOW, sections: COAST },
    {
      id: 'moodle:102',
      readAt: NOW,
      sections: [
        {
          id: 2,
          number: 1,
          title: 'Week 1',
          pieces: [piece(21, 'Chart of 1788', 'resource')],
        },
      ],
    },
  ]);
  await database.weeks.put({
    id: '101/1',
    unit: 'moodle:101',
    number: weeksOf(COAST)[0]?.number ?? 0,
    readAt: NOW,
    texts: { 1: '<p>Bring boots and a hat.</p>' },
    parts: {
      'moodle:13': {
        way: 'none',
        html: '<p>Salt is what you taste first.</p>',
      },
      'moodle:14': {
        way: 'none',
        files: [{ name: 'harbour.pdf', link: '/f/1' }],
      },
    },
  });
  await database.texts.put({
    id: 'moodle:12',
    unit: 'moodle:101',
    name: 'Reading the chart',
    readAt: NOW,
    html: '<p>Depth is written in metres.</p>',
  });
  await database.lessons.put({
    id: 'ed:901',
    modules: [{ id: 5, name: 'Extra tasks' }],
    lessons: [lesson(51, 'How an estuary fills', { module: 5 })],
    readAt: NOW,
  });
  await database.slides.put({
    id: 51,
    unit: 'ed:901',
    sign: 'a',
    readAt: NOW,
    slides: [
      slide(
        511,
        'The salt wedge',
        '<p>A wedge of sea water. 河口的盐度会变化。</p>',
      ),
    ],
  });
  await database.tools.put({
    id: 'moodle:15',
    unit: 'moodle:101',
    isEcho: true,
    readAt: NOW,
    lectures: [{ id: 'lec-1', name: 'Mudflats, part 1' }],
  });
  await database.announcements.bulkPut([
    {
      id: 'ed:71',
      unit: 'ed:901',
      title: 'Room change',
      html: '<p>We meet at the jetty.</p>',
      postedAt: at(4),
      link: 'https://edstem.org/1',
      read: false,
      seenAt: NOW,
    },
    {
      id: 'moodle:72',
      unit: 'moodle:102',
      title: 'Marks are out',
      html: '<p>See the atlas.</p>',
      postedAt: at(3),
      link: 'https://learning.monash.edu/1',
      read: true,
      seenAt: NOW,
    },
  ]);
});
afterEach(() => {
  stop();
  database.close();
});

test('each kind of thing is found in its group', async () => {
  await start();
  expect(found('abc1001')).toEqual([
    ['units', 'ABC1001 Coastal Biology - S2 2026'],
  ]);
  expect(found('mudflats')).toEqual([['materials', 'Mudflats, part 1']]);
  expect(found('harbour')).toEqual([['materials', 'harbour.pdf']]);
  expect(found('extra')).toEqual([['materials', 'Extra tasks']]);
  expect(found('fills')).toEqual([['materials', 'How an estuary fills']]);
  expect(found('boots')).toEqual([['texts', 'Week 1: Estuaries']]);
  expect(found('metres')).toEqual([['texts', 'Reading the chart']]);
  expect(found('wedge')).toEqual([['texts', 'The salt wedge']]);
  expect(found('jetty')).toEqual([['announcements', 'Room change']]);
});

test('an assignment under deadlines is not listed twice, and a page not by its title alone', async () => {
  await start();
  expect(found('field report')).toEqual([['deadlines', 'Field report']]);
  expect(found('reading')).toEqual([['materials', 'Reading the chart']]);
  // The label has no name of its own, only its words.
  expect(found('taste')).toEqual([['texts', 'Week 1: Estuaries']]);
});

test('what is in a completed unit is found, and marked as such', async () => {
  await start();
  expect(found('chart')).toEqual(
    expect.arrayContaining([
      ['materials', 'Reading the chart'],
      ['completed', 'Chart of 1788'],
    ]),
  );
  expect(found('atlas')).toEqual([['completed', 'Marks are out']]);
  expect(found('maps')).toEqual(
    expect.arrayContaining([
      ['units', 'ABC2002 Old Maps - S1 2026'],
      ['materials', 'Maps of the bay'],
    ]),
  );
});

test('beginnings of words and small mistakes are enough, in both languages', async () => {
  await start();
  expect(found('mud')).toEqual([['materials', 'Mudflats, part 1']]);
  expect(found('mudflast')).toEqual([['materials', 'Mudflats, part 1']]);
  expect(found('jety')).toEqual([['announcements', 'Room change']]);
  for (const typed of ['盐', '盐度', '河口的盐度', '口的', '河口的演度'])
    expect(found(typed), typed).toEqual([['texts', 'The salt wedge']]);
  // All of it has to be there.
  expect(found('wedge boots')).toEqual([]);
  expect(found('wedge 盐度 sea')).toHaveLength(1);
});

test('signs, nothing and nonsense find nothing and break nothing', async () => {
  await start();
  for (const typed of [
    '',
    ' ',
    '<',
    '(',
    '<script>(',
    '\\',
    '*',
    'qqqqqq',
    '😀',
  ])
    expect(found(typed), typed).toEqual([]);
});

test('quiz questions, answers, marks and feedback are never found', async () => {
  const secret = 'zanzibar';
  await database.quizzes.put({
    id: 511,
    unit: 'ed:901',
    readAt: NOW,
    questions: [
      {
        id: 1,
        kind: 'choice',
        html: secret,
        choices: [secret],
        answered: true,
      },
    ],
  });
  await database.tasks.put({
    id: 511,
    unit: 'ed:901',
    readAt: NOW,
    last: { at: NOW, state: 'passed', feedback: secret, mark: secret },
  });
  await database.grades.put({
    id: 'moodle:101',
    readAt: NOW,
    items: [{ id: 'moodle:11', name: secret, feedback: secret }],
  } as never);
  await start();
  expect(found(secret)).toEqual([]);
  // Nothing of them is even handed on.
  const findable = await readFindable(database);
  if (!findable) throw new Error('nothing to find');
  const all = [...entriesOf(findable).values()];
  expect(all.length).toBeGreaterThan(10);
  expect(JSON.stringify(all)).not.toContain(secret);
});

test('the index follows what a sync changes, adds and takes away', async () => {
  await start();
  await database.texts.update('moodle:12', { html: '<p>Now in fathoms.</p>' });
  await later('fathoms', ['Reading the chart']);
  expect(found('metres')).toEqual([]);

  await database.announcements.put({
    id: 'ed:73',
    unit: 'ed:901',
    title: 'Boat is full',
    html: '',
    postedAt: at(9),
    link: 'https://edstem.org/2',
    read: false,
    seenAt: NOW,
  });
  await later('boat', ['Boat is full']);
  await database.announcements.delete('ed:71');
  await later('jetty', []);
});

test('moving a unit changes its group without reading it again', async () => {
  await start();
  await database.moves.put({ id: 'moodle:101', to: 'completed', at: at(6) });
  await vi.waitFor(
    () => expect(found('wedge')).toEqual([['completed', 'The salt wedge']]),
    { timeout: 3000 },
  );
});

test('before the first read, and for another account, nothing is there', async () => {
  await start();
  await vi.waitFor(async () =>
    expect(await database.search.get('index')).toBeDefined(),
  );
  await database.sites.update('ed', { otherAccount: true });
  await vi.waitFor(() => expect(last?.isRead).toBe(false), { timeout: 3000 });
  expect(found('wedge')).toEqual([]);
  // It stays for the one it belongs to.
  expect((await database.search.get('index'))?.signs.length).toBeGreaterThan(5);
  await database.sites.update('ed', { otherAccount: false });
  await later('wedge', ['The salt wedge']);

  stop();
  await database.sites.put({ site: 'moodle', otherAccount: false });
  expect((await start()).isRead).toBe(false);
});

const entries = async () => {
  const findable = await readFindable(database);
  if (!findable) throw new Error('nothing to find');
  return entriesOf(findable);
};
/** An index that has gone through so many entries. */
const madeOf = async (most = Number.POSITIVE_INFINITY) => {
  const index = makeIndex();
  const all = await entries();
  index.take(all);
  while (index.left() > 0 && all.size - index.left() < most) index.step(0);
  return index;
};

test('what is ready can be found while the rest still waits', async () => {
  const index = await madeOf(3);
  expect(index.left()).toBeGreaterThan(5);
  expect(index.find('abc1001').hits).toHaveLength(1);
  expect(index.find('jetty').hits).toEqual([]);
});

test('a saved index goes on where it was', async () => {
  const half = await madeOf(4);
  const again = makeIndex(half.toSave());
  again.take(await entries());
  expect(again.left()).toBe(half.left());
  const whole = makeIndex((await madeOf()).toSave());
  expect(whole.take(await entries())).toBe(false);
  expect(whole.find('wedge').hits).toHaveLength(1);
});

test('one that is damaged, cut short or from another version is made again', async () => {
  const saved = (await madeOf()).toSave();
  const all = await entries();
  for (const wrong of [
    { ...saved, index: saved.index.slice(0, -20) },
    { ...saved, index: saved.index.replace('wedge', 'hedge') },
    { ...saved, signs: saved.signs.slice(1) },
    { ...saved, signs: [['nowhere', 'x'] as const, ...saved.signs.slice(1)] },
    { ...saved, version: saved.version + 1 },
    { ...saved, index: '{}', sum: '2.x' },
  ]) {
    const index = makeIndex(wrong);
    index.take(all);
    expect(index.left()).toBe(all.size);
  }
});

test('the index in the store is replaced when it is damaged, and holds nothing typed', async () => {
  await database.search.put({
    id: 'index',
    version: 1,
    index: '{"broken',
    signs: [],
    sum: '',
  });
  await start();
  found('wedge');
  found('zanzibar');
  await vi.waitFor(async () => {
    const saved = await database.search.get('index');
    expect(saved?.signs.length).toBeGreaterThan(5);
    expect(saved?.index).not.toContain('zanzibar');
  });
  expect(await database.search.count()).toBe(1);
});

// The limits of D-14, with half of the 3,000 as long texts.
test('3,000 entries are searched in under 100 ms and take under 100 MB', () => {
  const syllables = ['ta', 'ri', 'mo', 'ne', 'sal', 'qui', 'ver', 'dan', 'lo'];
  let seed = 7;
  const next = (most: number) => {
    seed = (seed * 1_103_515_245 + 12_345) & 0x7fffffff;
    return seed % most;
  };
  const word = () =>
    Array.from({ length: 2 + next(4) }, () => syllables[next(9)]).join('');
  const words = (n: number) => Array.from({ length: n }, word).join(' ');
  const text = (n: number) =>
    n % 20 === 0 ? '海岸生物学潮汐河口盐度样本'.repeat(80) : words(400);
  const all = new Map(
    Array.from({ length: 3000 }, (_, n) => [
      `${n}`,
      {
        id: `${n}`,
        unit: 'moodle:101' as const,
        code: 'ABC1001',
        isOver: false,
        title: words(5),
        ...(n % 2 ? {} : { text: text(n) }),
        of: {
          kind: 'lecture' as const,
          lecture: { id: `${n}`, name: '' },
          tool: 'moodle:1' as const,
        },
      },
    ]),
  );
  const { process } = globalThis as unknown as {
    process: { memoryUsage: () => { heapUsed: number } };
  };
  const before = process.memoryUsage().heapUsed;
  const index = makeIndex();
  index.take(all);
  let longest = 0;
  while (index.left() > 0) {
    const start = performance.now();
    index.step();
    longest = Math.max(longest, performance.now() - start);
  }
  // Without clearing up first, so this is more than it really takes.
  expect((process.memoryUsage().heapUsed - before) / 1e6).toBeLessThan(100);
  expect(longest).toBeLessThan(100);
  for (const typed of ['t', 'ta', 'tari mo', 'qqqqqqqq', '海', '河口的演度']) {
    const start = performance.now();
    index.find(typed);
    expect(performance.now() - start, typed).toBeLessThan(100);
  }
});
