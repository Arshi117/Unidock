import { describe, expect, test } from 'vitest';
import {
  latestFirst,
  type Material,
  materialToRead,
  mayRead,
  missOnce,
  notRead,
  opensOn,
  type Piece,
  piecesOf,
  progressOf,
  type SavedSection,
  type SavedText,
  type SavedWeek,
  type Section,
  type Shelf,
  signOf,
  textToKeep,
  toKeep,
  unitProgress,
  type Way,
  weeksOf,
  weekToKeep,
} from './material';
import { pointInTime } from './time';

const HOUR = 60 * 60 * 1000;
const at = (hours: number) => pointInTime(hours * HOUR);

const piece = (n: number, more: Partial<Piece> = {}): Piece => ({
  id: `moodle:${n}`,
  name: `Item ${n}`,
  module: 'page',
  open: true,
  tracked: false,
  done: false,
  ...more,
});
const week = (
  number: number,
  pieces: Piece[],
  more: Partial<Section> = {},
): Section => ({
  id: 900 + number,
  number,
  title: `Week ${number}`,
  pieces,
  ...more,
});
/** Reads one list after another, an hour apart unless said otherwise. */
const readings = (...lists: (Section[] | [number, Section[]])[]) =>
  lists.reduce<Material | undefined>((saved, list, n) => {
    const [hour, found] =
      typeof list[0] === 'number'
        ? (list as [number, Section[]])
        : [n, list as Section[]];
    return toKeep('moodle:101', found, saved, at(hour));
  }, undefined) as Material;
/** "Week 1: 11, 12 gone" */
const shown = ({ sections }: { sections: readonly SavedSection[] }) =>
  sections.map(
    ({ title, pieces }) =>
      `${title}: ${pieces.map(({ id, gone }) => `${id.slice(7)}${gone ? ' gone' : ''}`).join(', ')}`,
  );

describe('what is kept of a unit’s material', () => {
  test('the first read is taken as it is, also with no sections at all', () => {
    expect(shown(readings([week(1, [piece(11), piece(12)])]))).toEqual([
      'Week 1: 11, 12',
    ]);
    expect(readings([])).toEqual({
      id: 'moodle:101',
      sections: [],
      readAt: at(0),
    });
  });

  test('an item that is gone stays in its place, and says so', () => {
    const full = [week(1, [piece(11), piece(12), piece(13)])];
    const less = [week(1, [piece(11), piece(13), piece(14)])];
    expect(shown(readings(full, less))).toEqual([
      'Week 1: 11, 12 gone, 13, 14',
    ]);
    // Also after more reads, and it is itself again when it is back.
    expect(shown(readings(full, less, less))).toEqual([
      'Week 1: 11, 12 gone, 13, 14',
    ]);
    expect(readings(full, less, full).sections[0]?.pieces[1]).toEqual(
      piece(12),
    );
  });

  test('the first one, and several in a row, keep their order when gone', () => {
    const full = [week(1, [piece(1), piece(2), piece(3), piece(4)])];
    expect(shown(readings(full, [week(1, [piece(4)])]))).toEqual([
      'Week 1: 1 gone, 2 gone, 3 gone, 4',
    ]);
  });

  test('an item that moved to another section is there once', () => {
    expect(
      shown(
        readings(
          [week(1, [piece(11), piece(12)]), week(2, [])],
          [week(1, [piece(11)]), week(2, [piece(12)])],
        ),
      ),
    ).toEqual(['Week 1: 11', 'Week 2: 12']);
  });

  test('a section that is gone stays while something in it is gone', () => {
    const both = [
      week(1, [piece(11)]),
      week(2, [piece(21)], { current: true, hasText: true }),
    ];
    const one = readings(both, [week(1, [piece(11)])]);
    expect(shown(one)).toEqual(['Week 1: 11', 'Week 2: 21 gone']);
    expect(one.sections[1]).not.toHaveProperty('current');
    expect(one.sections[1]).not.toHaveProperty('hasText');
    const moved = [week(1, [piece(11), piece(21)])];
    expect(shown(readings(both, moved))).toEqual(['Week 1: 11, 21']);
  });

  test('an empty answer after a full one changes nothing, until it lasts a day', () => {
    const full = [week(1, [piece(11)])];
    const empty = [week(1, [])];
    const doubted = readings(full, [1, empty], [24, empty]);
    expect(shown(doubted)).toEqual(['Week 1: 11']);
    expect([doubted.readAt, doubted.emptySince]).toEqual([at(0), at(1)]);
    const believed = readings(full, [1, empty], [25, empty]);
    expect(shown(believed)).toEqual(['Week 1: 11 gone']);
    expect(believed.readAt).toBe(at(25));
    // One full answer in between, and the day starts again.
    const again = readings(full, [1, empty], [2, full], [26, empty]);
    expect(shown(again)).toEqual(['Week 1: 11']);
    expect(again.emptySince).toBe(at(26));
  });

  test('what is saved is not changed by reading', () => {
    const saved = readings([week(1, [piece(11), piece(12)])]);
    const copy = structuredClone(saved);
    toKeep('moodle:101', [week(1, [piece(12)])], saved, at(9));
    expect(saved).toEqual(copy);
  });
});

describe('the weeks on the page', () => {
  const order = (...sections: Section[]) =>
    latestFirst(sections).map(({ title }) => title);

  test('the latest first, the opening section last, empty ones left out', () => {
    expect(
      order(
        week(0, [piece(1)], { title: 'Start here' }),
        week(1, [piece(11)]),
        week(2, []),
        week(3, [], { hasText: true }),
        week(10, [piece(101)]),
      ),
    ).toEqual(['Week 10', 'Week 3', 'Week 1', 'Start here']);
  });

  test('it opens on the current one, otherwise on the latest that is open', () => {
    const closed = week(3, [piece(31, { open: false })]);
    const weeks = [week(1, [piece(11)]), week(2, [piece(21)]), closed];
    expect(opensOn(latestFirst(weeks))?.number).toBe(2);
    const marked = week(1, [piece(11)], { current: true });
    expect(opensOn(latestFirst([marked, ...weeks.slice(1)]))?.number).toBe(1);
    // Marked, but with nothing in it.
    const empty = week(4, [], { current: true });
    expect(opensOn(latestFirst([...weeks, empty]))?.number).toBe(2);
    expect(opensOn(latestFirst([closed]))?.number).toBe(3);
    expect(opensOn([])).toBeUndefined();
  });

  test('something that is gone does not open a week', () => {
    const saved = readings(
      [week(1, [piece(11)]), week(2, [piece(21)])],
      [week(1, [piece(11)]), week(2, [])],
    );
    expect(opensOn(latestFirst(saved.sections))?.number).toBe(1);
  });
});

test('progress counts only what Moodle tracks and still has', () => {
  const pieces = [
    piece(1, { tracked: true, done: true }),
    piece(2, { tracked: true }),
    piece(3),
    piece(4, { tracked: true, open: false }),
    { ...piece(5, { tracked: true, done: true }), gone: true as const },
  ];
  expect(progressOf(pieces)).toEqual({ done: 1, all: 3 });
  expect(unitProgress([week(1, pieces), week(2, pieces)])).toEqual({
    done: 2,
    all: 6,
  });
  expect(unitProgress([])).toEqual({ done: 0, all: 0 });
});

describe('the weeks of a unit whose sections lie in one another', () => {
  const sections: SavedSection[] = [
    week(0, [piece(1)]),
    week(5, []),
    week(6, [piece(2)], { page: 5, current: true }),
    week(7, [piece(3)], { page: 5 }),
    week(8, [piece(4)]),
  ];

  test('what stands on one page is one week, under the name of its section', () => {
    expect(
      latestFirst(sections).map((one) => [
        one.title,
        one.sections.map(({ number }) => number),
      ]),
    ).toEqual([
      [week(8, []).title, [8]],
      [week(5, []).title, [5, 6, 7]],
      [week(0, []).title, [0]],
    ]);
    expect(opensOn(latestFirst(sections))?.number).toBe(5);
  });

  test('one whose own section is gone keeps the name of the first inside', () => {
    expect(weeksOf([week(6, [piece(2)], { page: 5 })])).toMatchObject([
      { number: 5, title: week(6, []).title },
    ]);
  });
});

describe('what the background may read', () => {
  const ways: (Way | undefined)[] = [
    'none',
    'manual',
    'viewing',
    'unknown',
    undefined,
  ];
  const allowed = (more: Partial<Piece>) =>
    ways.filter((way) => mayRead(piece(1, more), way && { way }));

  test('only what viewing surely does not tick, where both places agree', () => {
    expect(allowed({})).toEqual(['none']);
    expect(allowed({ tracked: true })).toEqual(['manual']);
    // Done already: the rule is the same.
    expect(allowed({ tracked: true, done: true })).toEqual(['manual']);
    expect(allowed({ module: 'folder' })).toEqual(['none']);
  });

  test('nothing that is closed, and no other kind of item', () => {
    expect(allowed({ open: false })).toEqual([]);
    for (const module of ['quiz', 'assign', 'resource', 'url', 'forum', 'lti'])
      expect(allowed({ module })).toEqual([]);
  });
});

describe('what a sync still has to read', () => {
  const DAYS = 24;
  const sections = [week(1, [piece(1), piece(2, { module: 'quiz' })])];
  const [one] = weeksOf(sections);
  if (!one) throw new Error('no week');
  const savedWeek = (hours: number, way: Way = 'none'): SavedWeek =>
    weekToKeep(
      101,
      one,
      {
        parts: { 'moodle:1': { way }, 'moodle:2': { way: 'none' } },
        texts: {},
      },
      undefined,
      at(hours),
    );
  const savedText = (hours: number, more: Partial<SavedText> = {}) => ({
    ...textToKeep(
      'moodle:101',
      piece(1),
      { html: '<p>Words</p>' },
      undefined,
      at(hours),
    ).text,
    ...more,
  });
  const shelf = (
    saved?: SavedWeek,
    text?: SavedText,
    inside: SavedSection[] = sections,
  ): Shelf => ({
    unitId: 101,
    sections: inside,
    weeks: new Map(saved ? [[1, saved]] : []),
    texts: new Map(text ? [[text.id, text]] : []),
  });
  const asks = (given: Shelf, hours: number) =>
    materialToRead(given, at(hours)).map(({ week, item }) =>
      item ? `text ${item.id}` : `week ${week}`,
    );

  test('first the week, and its text only once that was read in this sync', () => {
    expect(asks(shelf(), 5)).toEqual(['week 1']);
    // Read before, but who knows what it says now.
    expect(asks(shelf(savedWeek(4)), 5)).toEqual(['week 1']);
    expect(asks(shelf(savedWeek(5)), 5)).toEqual(['text moodle:1']);
    expect(asks(shelf(savedWeek(5), savedText(5)), 5)).toEqual([]);
  });

  test('nothing for a week when nothing changed, then all of it again', () => {
    const read = shelf(savedWeek(0), savedText(0));
    expect(asks(read, 1)).toEqual([]);
    expect(asks(read, 7 * DAYS - 1)).toEqual([]);
    expect(asks(read, 7 * DAYS)).toEqual(['week 1']);
    expect(asks(shelf(savedWeek(7 * DAYS), savedText(0)), 7 * DAYS)).toEqual([
      'text moodle:1',
    ]);
  });

  test('one that viewing ticks is never asked for, however old', () => {
    for (const way of ['viewing', 'unknown'] as const) {
      expect(asks(shelf(savedWeek(5, way)), 5)).toEqual([]);
      expect(asks(shelf(savedWeek(5, way), savedText(0)), 5)).toEqual([]);
      expect(asks(shelf(savedWeek(0, way)), 1)).toEqual([]);
    }
  });

  test('a new name, a new item or a new completion asks again', () => {
    const read = [savedWeek(0), savedText(0)] as const;
    const with1 = (more: Partial<Piece>) =>
      asks(shelf(...read, [week(1, [piece(1, more), piece(2)])]), 1);
    expect(with1({ name: 'New' })).toEqual(['week 1']);
    expect(with1({ tracked: true })).toEqual(['week 1']);
    expect(
      asks(shelf(...read, [week(1, [...piecesOf(one.sections), piece(3)])]), 1),
    ).toEqual(['week 1']);
    const renamed = shelf(savedWeek(1), savedText(0, { name: 'Old' }));
    expect(asks(renamed, 1)).toEqual(['text moodle:1']);
  });

  test('what was missed is asked for in every sync', () => {
    expect(asks(shelf(missOnce(savedWeek(0)), savedText(0)), 1)).toEqual([
      'week 1',
    ]);
    expect(asks(shelf(savedWeek(0), missOnce(savedText(0))), 1)).toEqual([
      'week 1',
    ]);
  });

  test('nothing of what is gone, closed or empty', () => {
    const none = (...pieces: SavedSection['pieces'][number][]) =>
      asks(shelf(undefined, undefined, [{ ...week(1, []), pieces }]), 1);
    expect(none({ ...piece(1), gone: true })).toEqual([]);
    expect(none(piece(1, { open: false }))).toEqual([]);
    expect(none()).toEqual([]);
  });

  test('a text or an item missing on the page is noted, and what was known stays', () => {
    const [full] = weeksOf([
      week(1, [
        piece(1),
        piece(3, { module: 'label' }),
        piece(2, { module: 'quiz' }),
      ]),
    ]);
    if (!full) throw new Error('no week');
    const good = {
      'moodle:1': { way: 'none' as const },
      'moodle:3': { way: 'none' as const, html: 'Words' },
    };
    const first = weekToKeep(
      101,
      full,
      { parts: good, texts: {} },
      undefined,
      at(1),
    );
    expect(first.missed).toBeUndefined();
    const next = weekToKeep(
      101,
      full,
      { parts: { 'moodle:3': { way: 'none' } }, texts: {} },
      first,
      at(2),
    );
    expect(next.missed).toEqual({ times: 1, ids: ['moodle:1', 'moodle:3'] });
    // How it is completed is not known any more.
    expect(next.parts['moodle:1']).toEqual({ way: 'unknown' });
  });

  test('a text that is suddenly empty is believed only after a day', () => {
    const empty = { html: '' };
    const before = savedText(0);
    const doubted = textToKeep('moodle:101', piece(1), empty, before, at(1));
    expect(doubted.isBelieved).toBe(false);
    expect(doubted.text.html).toBe('<p>Words</p>');
    const later = (hours: number) =>
      textToKeep('moodle:101', piece(1), empty, doubted.text, at(hours));
    expect(later(24).isBelieved).toBe(false);
    expect(later(25)).toMatchObject({ isBelieved: true, text: { html: '' } });
  });

  test('what was missed three times is named, not sooner', () => {
    const missed = (times: number, saved: SavedWeek | SavedText) =>
      Array.from({ length: times }).reduce<typeof saved>(
        (now) => missOnce(now),
        saved,
      );
    const names = (given: Shelf) => notRead(given).map(({ name }) => name);
    const wk = (times: number) => missed(times, savedWeek(0)) as SavedWeek;
    const tx = (times: number) => missed(times, savedText(0)) as SavedText;
    expect(names(shelf(wk(2), tx(2)))).toEqual([]);
    expect(names(shelf(wk(3)))).toEqual([week(1, []).title]);
    expect(names(shelf(savedWeek(0), tx(3)))).toEqual(['Item 1']);
  });

  test('the sign of a week does not follow what is done', () => {
    const [done] = weeksOf([
      week(1, [piece(1, { done: true }), piece(2, { module: 'quiz' })]),
    ]);
    expect(done && signOf(done)).toBe(signOf(one));
  });
});
