import { expect, test } from 'vitest';
import {
  type EdShelf,
  placesOf,
  type SavedLesson,
  type SavedPiece,
  type SavedSection,
  type Shelf,
  type Slide,
} from './material';
import { pointInTime } from './time';
import {
  type Lecture,
  lecturesToKeep,
  recordingsOf,
  type SavedTool,
  sourcesOf,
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

const lesson = (id: number, more: Partial<SavedLesson> = {}): SavedLesson => ({
  id,
  name: `Lesson ${id}`,
  open: true,
  timed: false,
  status: 'new',
  slides: 1,
  sign: 'a',
  ...more,
});
const text = (id: number, html?: string): Slide => ({
  id,
  name: '',
  kind: 'text',
  done: false,
  ...(html ? { html } : {}),
});
/** A lesson with its slides, or one that was never read. */
const onEd = (
  ...lessons: (readonly [SavedLesson, slides?: Slide[], more?: object])[]
): EdShelf => ({
  courseId: 9,
  list: {
    id: 'ed:9',
    readAt: at(1),
    modules: [],
    lessons: lessons.map(([one]) => one),
  },
  slides: new Map(
    lessons.flatMap(([{ id }, slides, more]) =>
      slides
        ? [
            [
              id,
              { id, unit: 'ed:9', sign: 'a', readAt: at(1), slides, ...more },
            ] as const,
          ]
        : [],
    ),
  ),
  quizzes: new Map(),
  tasks: new Map(),
});
const look = (sections: SavedSection[], shelf?: Shelf, ed?: EdShelf) => {
  const { sources, notRead } = sourcesOf(
    placesOf(sections, ed?.list),
    shelf,
    ed,
  );
  return { ids: sources.map(({ id }) => id), notRead };
};

test('texts stand in the order of the materials, each under its own name', () => {
  const page = (cmid: number, more = {}) =>
    tool(cmid, { module: 'page', ...more });
  const sections: SavedSection[] = [
    {
      id: 1,
      number: 1,
      title: 'Week 1',
      hasText: true,
      pieces: [
        tool(11, { module: 'label' }),
        page(12),
        // Moodle ticks it by viewing, so it waits for the student's press.
        page(13),
        page(14, { open: false }),
        page(15, { gone: true }),
      ],
    },
    { id: 2, number: 2, title: 'Week 2', hasText: true, pieces: [] },
  ];
  const shelf: Shelf = {
    unitId: 101,
    sections,
    weeks: new Map([
      [
        1,
        {
          id: '101/1',
          unit: 'moodle:101',
          number: 1,
          readAt: at(1),
          texts: { 1: 'section' },
          parts: {
            'moodle:11': { way: 'none', html: 'label' },
            'moodle:12': { way: 'manual', html: 'below' },
          },
        },
      ],
    ]),
    texts: new Map(
      [12, 15].map((cmid) => [
        `moodle:${cmid}`,
        { id: `moodle:${cmid}`, unit: 'moodle:101', html: 'page' } as const,
      ]),
    ),
  };
  expect(look(sections, shelf)).toEqual({
    ids: [
      'week-1-1',
      'part-moodle:11',
      'part-moodle:12',
      'page-moodle:12',
      'page-moodle:15',
    ],
    // The page that waits, and the second week.
    notRead: 2,
  });
});

test('what is missing of the lessons is counted, and a timed one is not looked into', () => {
  const ed = onEd(
    [lesson(1), [text(1, 'a'), text(2), text(3, 'b')]],
    [lesson(2, { timed: true }), [text(4, 'never shown')]],
    [lesson(3, { open: false })],
    [lesson(4, { gone: true }), [text(5, 'kept')]],
    [lesson(5)],
    // Saved by a version that did not keep where its videos are.
    [lesson(6), [text(6, 'c')], { sign: undefined }],
  );
  expect(look([], undefined, ed)).toEqual({
    ids: ['slide-1', 'slide-3', 'slide-5', 'slide-6'],
    notRead: 3,
  });
});

test('a slide that is a video is one of them, with its name and its place', () => {
  const video: Slide = {
    ...text(1),
    kind: 'video',
    name: 'Tide',
    video: 'https://youtu.be/x',
  };
  const ed = onEd([lesson(1), [text(2), video]]);
  expect(sourcesOf(placesOf([], ed.list), undefined, ed).sources).toEqual([
    {
      id: 'slide-1',
      html: undefined,
      address: 'https://youtu.be/x',
      name: 'Tide',
      title: 'Tide',
      on: { lesson: lesson(1), slide: video, n: 2, all: 2 },
    },
  ]);
});
