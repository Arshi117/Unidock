import { describe, expect, test } from 'vitest';
import { fileAsked, readCommand, readEdSignIn, slideAsked } from './commands';
import type { EdShelf, SavedPiece, Shelf } from './material';

test('only the listed commands are understood', () => {
  expect(readCommand({ type: 'syncNow', more: 1 })).toEqual({
    type: 'syncNow',
  });
  expect(readCommand({ type: 'opened' })).toEqual({ type: 'opened' });
  expect(readCommand({ type: 'lookedAt' })).toEqual({ type: 'lookedAt' });
  for (const other of [undefined, null, 'syncNow', {}, { type: 'deleteAll' }])
    expect(readCommand(other)).toBeUndefined();
});

test('Ed’s script can say one thing: the sign-in, or that there is none', () => {
  const token = 'made-up.sign-in.nobody';
  const message = { type: 'edSignIn', token };
  expect(readEdSignIn({ ...message, more: 1 })).toEqual(message);
  expect(readEdSignIn({ type: 'edSignIn', token: null })).toEqual({
    type: 'edSignIn',
    token: null,
  });
  for (const wrong of [
    undefined,
    token,
    { type: 'edSignIn' },
    { type: 'syncNow', token },
    ...['', 'one', 'a.b', 'a.b.c\r\nX: y', `a.b.${'c'.repeat(5000)}`, 5].map(
      (other) => ({ type: 'edSignIn', token: other }),
    ),
  ])
    expect(readEdSignIn(wrong)).toBeUndefined();
  // And no page can say it.
  expect(readCommand(message)).toBeUndefined();
});

test('a unit is moved only by its key and to one of the two groups', () => {
  const move = { type: 'moveUnit', unit: 'moodle:101', to: 'completed' };
  expect(readCommand({ ...move, more: 1 })).toEqual(move);
  expect(readCommand({ ...move, to: 'semester' })).toBeDefined();
  expect(readCommand({ ...move, unit: 'ed:9001' })).toBeDefined();
  for (const wrong of [
    { to: 'hidden' },
    { to: undefined },
    { unit: 101 },
    { unit: '101' },
    { unit: 'moodle:' },
    { unit: 'moodle:0' },
    { unit: 'other:101' },
  ])
    expect(readCommand({ ...move, ...wrong })).toBeUndefined();
});

test('the recordings of a unit are read by its key alone', () => {
  const read = { type: 'readRecordings', unit: 'moodle:101' };
  expect(readCommand({ ...read, more: 1, again: 'yes' })).toEqual(read);
  expect(readCommand({ ...read, again: true })).toEqual({
    ...read,
    again: true,
  });
  for (const unit of [undefined, 101, 'moodle:0', 'https://echo360.net.au/'])
    expect(readCommand({ ...read, unit })).toBeUndefined();
});

test('only an item of Moodle or a lesson of Ed is marked done, or not done', () => {
  const mark = { type: 'markDone', item: 'moodle:1031', done: true };
  expect(readCommand({ ...mark, more: 1 })).toEqual(mark);
  expect(readCommand({ ...mark, done: false })).toBeDefined();
  expect(readCommand({ ...mark, item: 'ed:1031' })).toBeDefined();
  for (const wrong of [
    { done: undefined },
    { done: 'yes' },
    { item: 1031 },
    { item: 'moodle:0' },
    { item: 'moodle:1031#1' },
    { item: 'ed:0' },
    { item: 'ed:' },
    { item: 'other:1031' },
  ])
    expect(readCommand({ ...mark, ...wrong })).toBeUndefined();
});

test('a setting is changed only by its name and to a value it can have', () => {
  const change = { type: 'changeSetting', name: 'language', value: 'zh-CN' };
  expect(readCommand({ ...change, more: 1 })).toEqual(change);
  expect(readCommand({ ...change, value: 'en' })).toBeDefined();
  for (const value of ['moodle', 'Europe/London'])
    expect(readCommand({ ...change, name: 'zone', value })).toBeDefined();
  expect(readCommand({ ...change, name: 'kept', value: '' })).toBeDefined();
  for (const wrong of [
    { name: 'colour' },
    { name: 'toString' },
    { name: undefined },
    { value: 'ms' },
    { value: 'toString' },
    { value: undefined },
    { value: ['en'] },
    { name: 'zone', value: 'Asia/Nowhere' },
    { name: 'zone', value: 'en' },
    { name: 'kept', value: 'Asia/Tokyo' },
  ])
    expect(readCommand({ ...change, ...wrong })).toBeUndefined();
});

test('an item is opened only by its number on Moodle, in a unit', () => {
  const open = { type: 'readItem', unit: 'moodle:101', item: 'moodle:11' };
  expect(readCommand({ ...open, more: 1 })).toEqual(open);
  for (const item of [undefined, 11, 'moodle:0', 'ed:11', 'moodle:11&x=1'])
    expect(readCommand({ ...open, item })).toBeUndefined();
  expect(readCommand({ ...open, unit: 'boats' })).toBeUndefined();
});

test('a file is opened by its item, or by its address in a folder, and answered to one place', () => {
  const to = '0b7a4c1e-6d55-4d0a-9f00-3f6f3b0c2a11';
  const open = {
    type: 'openFile',
    unit: 'moodle:101',
    item: 'moodle:12',
    to,
  };
  expect(readCommand({ ...open, more: 1 })).toEqual(open);
  const inFolder = { ...open, link: 'https://learning.monash.edu/a.pdf' };
  expect(readCommand(inFolder)).toEqual(inFolder);
  for (const wrong of [
    { unit: 'boats' },
    { item: 'moodle:0' },
    { link: 5 },
    { to: undefined },
    { to: 'sync' },
  ])
    expect(readCommand({ ...open, ...wrong })).toBeUndefined();
});

test('a lesson and the PDF of a slide are opened by their numbers', () => {
  const lesson = { type: 'readLesson', unit: 'ed:9001', lesson: 5 };
  expect(readCommand({ ...lesson, more: 1 })).toEqual(lesson);
  const slide = {
    type: 'openSlide',
    unit: 'moodle:101',
    lesson: 5,
    slide: 7,
    to: '0b7a4c1e-6d55-4d0a-9f00-3f6f3b0c2a11',
  };
  expect(readCommand({ ...slide, more: 1 })).toEqual(slide);
  for (const wrong of [
    { unit: 'boats' },
    { lesson: 0 },
    { lesson: '5' },
    { lesson: undefined },
  ]) {
    expect(readCommand({ ...lesson, ...wrong })).toBeUndefined();
    expect(readCommand({ ...slide, ...wrong })).toBeUndefined();
  }
  expect(readCommand({ ...slide, slide: 1.5 })).toBeUndefined();
  expect(readCommand({ ...slide, to: 'sync' })).toBeUndefined();
});

test('of a lesson only the PDF of a slide that is saved and open is fetched', () => {
  const link = 'https://static.au.edusercontent.com/files/a';
  const lesson = {
    id: 5,
    name: 'Made up',
    open: true,
    timed: false,
    status: 'new',
    slides: 2,
    sign: '',
  } as const;
  const shelf = (more = {}): EdShelf => ({
    courseId: 9001,
    list: { id: 'ed:9001', modules: [], lessons: [{ ...lesson, ...more }] },
    quizzes: new Map(),
    tasks: new Map(),
    slides: new Map([
      [
        5,
        {
          id: 5,
          unit: 'ed:9001',
          slides: [
            { id: 7, name: '', kind: 'pdf', done: false, file: link },
            { id: 8, name: '', kind: 'video', done: false, file: link },
            { id: 9, name: '', kind: 'pdf', done: false },
          ],
        },
      ],
    ]),
  });
  expect(slideAsked(shelf(), 5, 7)).toEqual({ file: 'slide', link });
  for (const [one, slide] of [
    [5, 8],
    [5, 9],
    [5, 10],
    [6, 7],
  ] as const)
    expect(slideAsked(shelf(), one, slide)).toBeUndefined();
  for (const more of [{ timed: true }, { open: false }, { gone: true }])
    expect(slideAsked(shelf(more), 5, 7)).toBeUndefined();
});

describe('what the background may fetch for it', () => {
  const link = 'https://learning.monash.edu/pluginfile.php/7/a.pdf';
  const inWeek = 'https://learning.monash.edu/pluginfile.php/8/b.pdf';
  const piece = (id: number, module: string, more = {}): SavedPiece => ({
    id: `moodle:${id}`,
    name: 'Made up',
    module,
    open: true,
    tracked: false,
    done: false,
    ...more,
  });
  const shelf: Shelf = {
    unitId: 101,
    sections: [
      {
        id: 1,
        number: 1,
        title: 'Week 1',
        pieces: [
          piece(12, 'resource'),
          piece(13, 'folder'),
          piece(14, 'folder'),
          piece(15, 'resource', { open: false }),
          piece(16, 'resource', { gone: true }),
          piece(17, 'page'),
        ],
      },
    ],
    weeks: new Map([
      [
        1,
        {
          id: '101/1',
          unit: 'moodle:101',
          number: 1,
          texts: {},
          parts: {
            'moodle:14': { way: 'none', files: [{ name: 'b', link: inWeek }] },
          },
        },
      ],
    ]),
    texts: new Map([
      [
        'moodle:13',
        { id: 'moodle:13', unit: 'moodle:101', files: [{ name: 'a', link }] },
      ],
    ]),
  };
  test('is a file that stands in the unit and is open', () => {
    expect(fileAsked(shelf, 'moodle:12')).toEqual({
      file: 'resource',
      cmid: 12,
    });
    expect(fileAsked(shelf, 'moodle:13', link)).toEqual({
      file: 'folder',
      link,
    });
    expect(fileAsked(shelf, 'moodle:14', inWeek)).toEqual({
      file: 'folder',
      link: inWeek,
    });
  });
  test('is nothing else', () => {
    for (const [item, at] of [
      ['moodle:15'],
      ['moodle:16'],
      ['moodle:17'],
      ['moodle:99'],
      ['moodle:13'],
      ['moodle:13', inWeek],
      ['moodle:12', link],
    ] as const)
      expect(fileAsked(shelf, item, at)).toBeUndefined();
  });
});

test('one unit is read alone only by its key', () => {
  const alone = { type: 'syncUnit', unit: 'moodle:101' };
  expect(readCommand({ ...alone, more: 1 })).toEqual(alone);
  expect(readCommand({ ...alone, unit: 'ed:9001' })).toBeDefined();
  for (const unit of [undefined, 101, '101', 'moodle:0', 'moodle:1 or 2'])
    expect(readCommand({ ...alone, unit })).toBeUndefined();
});

test('percentages are saved only for parts of a unit, each once, 100 at most', () => {
  const save = {
    type: 'saveWorth',
    unit: 'moodle:101',
    parts: [
      { part: 'item:7', percent: 12.5 },
      { part: 'group:20', percent: 0 },
      { part: 'quizzes', percent: 87.5 },
    ],
  };
  expect(readCommand({ ...save, more: 1 })).toEqual(save);
  expect(
    readCommand({
      ...save,
      parts: [{ part: 'other', percent: 5, more: 1 }],
    }),
  ).toEqual({ ...save, parts: [{ part: 'other', percent: 5 }] });
  for (const wrong of [
    { unit: 101 },
    { parts: undefined },
    { parts: 'quizzes' },
    { parts: [null] },
    { parts: [{ part: 'quizzes' }] },
    { parts: [{ part: 'exams', percent: 5 }] },
    { parts: [{ part: 'quizzes', percent: '5' }] },
    { parts: [{ part: 'quizzes', percent: -5 }] },
    { parts: [{ part: 'quizzes', percent: Number.NaN }] },
    { parts: [{ part: 'quizzes', percent: 101 }] },
    { parts: [...save.parts, { part: 'other', percent: 1 }] },
    { parts: ['quizzes', 'quizzes'].map((part) => ({ part, percent: 5 })) },
  ])
    expect(readCommand({ ...save, ...wrong })).toBeUndefined();
});
