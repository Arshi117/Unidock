import { describe, expect, test } from 'vitest';
import {
  latestFirst,
  type Material,
  opensOn,
  type Piece,
  progressOf,
  type SavedSection,
  type Section,
  toKeep,
  unitProgress,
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
