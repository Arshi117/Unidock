import { expect, test } from 'vitest';
import type { SavedPiece, SavedSection } from './material';
import { pointInTime } from './time';
import {
  isLectureId,
  type Lecture,
  lecturesToKeep,
  recordingsOf,
  type SavedTool,
} from './videos';

const DAY = 24 * 60 * 60_000;
const at = pointInTime;
const tool = (cmid: number, more: Partial<SavedPiece> = {}): SavedPiece => ({
  id: `moodle:${cmid}`,
  name: `Tool ${cmid}`,
  module: 'lti',
  open: true,
  tracked: false,
  done: false,
  ...more,
});
const unit = (...pieces: SavedPiece[]): SavedSection[] => [
  { id: 1, number: 0, title: 'Start', pieces },
];
const known = (cmid: number, more: Partial<SavedTool> = {}): SavedTool => ({
  id: `moodle:${cmid}`,
  unit: 'moodle:101',
  isEcho: true,
  ...more,
});
const lecture = (id: string, day?: number, more = {}): Lecture => ({
  id,
  name: `Lecture ${id}`,
  ...(day === undefined ? {} : { at: at(day * DAY) }),
  ...more,
});

test('lectures stand with the newest first, and those to come last', () => {
  const lectures = [
    lecture('a', 1),
    lecture('later', 9, { isWaiting: true }),
    lecture('undated'),
    lecture('b', 2),
  ];
  const found = recordingsOf(unit(tool(1)), [
    known(1, { lectures, readAt: at(DAY) }),
  ]);
  expect(found?.lectures.map(({ id }) => id)).toEqual([
    'b',
    'a',
    'undated',
    'later',
  ]);
  expect(found).toMatchObject({ notRead: [], isCut: false, readAt: DAY });
});

test('two links to the same list give each lecture once, as old as the older', () => {
  const found = recordingsOf(unit(tool(1), tool(2)), [
    known(1, { lectures: [lecture('a', 1)], readAt: at(5) }),
    known(2, {
      lectures: [lecture('a', 1), lecture('b', 2)],
      readAt: at(3),
      isCut: true,
    }),
  ]);
  expect(found?.lectures.map(({ id }) => id)).toEqual(['b', 'a']);
  expect(found).toMatchObject({ isCut: true, readAt: 3 });
  expect(found?.links).toHaveLength(2);
});

test('what was not read is named, so that it is never taken for nothing', () => {
  expect(recordingsOf(undefined, [])).toBeUndefined();
  const found = recordingsOf(unit(tool(1), tool(2), tool(3)), [
    known(1, { isEcho: false }),
    known(2),
  ]);
  expect(found?.notRead.map(({ id }) => id)).toEqual(['moodle:2', 'moodle:3']);
  expect(found?.links.map(({ id }) => id)).toEqual(['moodle:2']);
  const none = recordingsOf(unit(tool(1)), [known(1, { isEcho: false })]);
  expect(none).toMatchObject({ lectures: [], links: [], notRead: [] });
});

test('a tool that is closed, gone or no longer there has no part in it', () => {
  const read = { lectures: [lecture('a', 1)], readAt: at(1) };
  const found = recordingsOf(
    unit(
      tool(1, { open: false }),
      tool(2, { gone: true }),
      tool(4, { module: 'page' }),
    ),
    [known(1, read), known(2, read), known(3, read), known(4, read)],
  );
  expect(found).toMatchObject({ lectures: [], links: [], notRead: [] });
});

test('a list that is suddenly empty is believed only after a day', () => {
  const saved = known(1, {
    section: 'old',
    lectures: [lecture('a', 1)],
    readAt: at(0),
  });
  const empty = { lectures: [], isWhole: true };
  const first = lecturesToKeep(saved, 'new', empty, at(DAY));
  expect(first).toEqual({
    tool: { ...saved, section: 'new', emptySince: DAY },
    isBelieved: false,
  });
  const second = lecturesToKeep(first.tool, 'new', empty, at(2 * DAY));
  expect(second).toEqual({
    tool: known(1, { section: 'new', lectures: [], readAt: at(2 * DAY) }),
    isBelieved: true,
  });
  // And one that never had any is believed at once.
  expect(lecturesToKeep(known(1), 'new', empty, at(1)).isBelieved).toBe(true);
});

test('a full list takes the place of the old one', () => {
  const saved = known(1, {
    lectures: [lecture('a', 1)],
    emptySince: at(1),
    isCut: true,
  });
  const found = { lectures: [lecture('b', 2)], isWhole: false };
  expect(lecturesToKeep(saved, 's', found, at(3)).tool).toEqual(
    known(1, {
      section: 's',
      lectures: found.lectures,
      readAt: at(3),
      isCut: true,
    }),
  );
});

test.each([
  ['G_1f-2_2026-10-12T09:00:00.000_2026-10-12T10:00:00.000', true],
  ['', false],
  ['../login', false],
  ['a/b', false],
  ['a?b', false],
  ['a b', false],
  ['a%2Fb', false],
  ['a'.repeat(201), false],
  [5, false],
])('%s as the number of a lecture: %s', (id, isOne) => {
  expect(isLectureId(id)).toBe(isOne);
});
