import { describe, expect, test } from 'vitest';
import {
  type DeadlineLists,
  mayTick,
  type Row,
  withLessons,
} from './deadlines';
import {
  datedLessons,
  type EdShelf,
  type Lesson,
  type LessonList,
  lessonRows,
  lessonsNotRead,
  lessonsToKeep,
  lessonsToRead,
  type Material,
  materialToDo,
  materialToRead,
  mayMark,
  mayMarkLesson,
  mayRead,
  missOnce,
  notRead,
  type Piece,
  piecesOf,
  placesOf,
  placeToOpen,
  progressOf,
  type Question,
  quizToKeep,
  type Said,
  type SavedLesson,
  type SavedPiece,
  type SavedQuiz,
  type SavedSection,
  type SavedSlides,
  type SavedTask,
  type SavedText,
  type SavedWeek,
  type Section,
  type Shelf,
  type Slide,
  type Stock,
  type Submission,
  saidOf,
  shareOf,
  signOf,
  slideProgress,
  slidesToKeep,
  taskToKeep,
  textToKeep,
  toKeep,
  unitProgress,
  unreadLists,
  type Way,
  weekIn,
  weeksOf,
  weekToKeep,
  whatIsSaid,
  workToRead,
} from './material';
import { pointInTime } from './time';
import type { SortedUnit } from './units';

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

/** The weeks alone, as the page lists them, and the one it opens on. */
const listed = (sections: readonly SavedSection[]) =>
  placesOf(sections, undefined).flatMap(({ week }) => week ?? []);
const opensOn = (sections: readonly SavedSection[]) =>
  placeToOpen(placesOf(sections, undefined))?.week;

describe('the weeks on the page', () => {
  const order = (...sections: Section[]) =>
    listed(sections).map(({ title }) => title);

  test('without a current week in the order of Moodle, empty ones left out', () => {
    expect(
      order(
        week(0, [piece(1)], { title: 'Start here' }),
        week(1, [piece(11)]),
        week(2, []),
        week(3, [], { hasText: true }),
        week(10, [piece(101)]),
      ),
    ).toEqual(['Start here', 'Week 1', 'Week 3', 'Week 10']);
  });

  test('the current week first, the others around it in the order of Moodle', () => {
    const weeks = (now: number) =>
      [10, 0, 8, 9, 1].map((number) =>
        week(
          number,
          [piece(number + 1)],
          number === now ? { current: true } : {},
        ),
      );
    expect(order(...weeks(8))).toEqual([
      'Week 8',
      'Week 0',
      'Week 1',
      'Week 9',
      'Week 10',
    ]);
    expect(order(...weeks(0))[0]).toBe('Week 0');
    // Marked, but with nothing in it to show: nothing is put first.
    expect(
      order(
        week(1, [piece(11)]),
        week(2, [piece(21)]),
        week(3, [], { current: true }),
      ),
    ).toEqual(['Week 1', 'Week 2']);
  });

  test('it opens on the current one, otherwise on the latest that is open', () => {
    const closed = week(3, [piece(31, { open: false })]);
    const weeks = [week(1, [piece(11)]), week(2, [piece(21)]), closed];
    expect(opensOn(weeks)?.number).toBe(2);
    const marked = week(1, [piece(11)], { current: true });
    expect(opensOn([marked, ...weeks.slice(1)])?.number).toBe(1);
    // Marked, but with nothing in it.
    const empty = week(4, [], { current: true });
    expect(opensOn([...weeks, empty])?.number).toBe(2);
    expect(opensOn([closed])?.number).toBe(3);
    expect(opensOn([])).toBeUndefined();
  });

  test('something that is gone does not open a week', () => {
    const saved = readings(
      [week(1, [piece(11)]), week(2, [piece(21)])],
      [week(1, [piece(11)]), week(2, [])],
    );
    expect(opensOn(saved.sections)?.number).toBe(1);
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
      listed(sections).map((one) => [
        one.title,
        one.sections.map(({ number }) => number),
      ]),
    ).toEqual([
      [week(5, []).title, [5, 6, 7]],
      [week(0, []).title, [0]],
      [week(8, []).title, [8]],
    ]);
    expect(opensOn(sections)?.number).toBe(5);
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

  test('a text between the items that is empty on Moodle too is not missing', () => {
    const [full] = weeksOf([week(1, [piece(3, { module: 'cms' })])]);
    if (!full) throw new Error('no week');
    const read = (html: string, saved: SavedWeek | undefined, hours: number) =>
      weekToKeep(
        101,
        full,
        { parts: { 'moodle:3': { way: 'none', html } }, texts: {} },
        saved,
        at(hours),
      );
    const late = missOnce(missOnce(missOnce(read('', undefined, 0))));
    const empty = read('', late, 1);
    expect(empty.missed).toBeUndefined();
    expect(empty.parts['moodle:3']).toEqual({ way: 'none', html: '' });
    // One that had words keeps them for a day.
    const words = read('Words', undefined, 0);
    const doubted = read('', words, 1);
    expect(doubted.missed).toBeUndefined();
    expect(doubted.parts['moodle:3']).toMatchObject({ html: 'Words' });
    expect(read('', doubted, 24).parts['moodle:3']?.html).toBe('Words');
    expect(read('', doubted, 25).parts['moodle:3']?.html).toBe('');
    expect(read('New', doubted, 2).parts['moodle:3']).toEqual({
      way: 'none',
      html: 'New',
    });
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

const lesson = (id: number, more: Partial<SavedLesson> = {}): SavedLesson => ({
  id,
  name: `Lesson ${id}`,
  open: true,
  timed: false,
  status: 'new',
  slides: 4,
  sign: 'a',
  ...more,
});
const list = (
  lessons: readonly SavedLesson[],
  more: Partial<LessonList> = {},
): LessonList => ({
  id: 'ed:9',
  modules: [],
  readAt: at(0),
  lessons,
  ...more,
});
const slide = (id: number, more: Partial<Slide> = {}): Slide => ({
  id,
  name: `Slide ${id}`,
  kind: 'text',
  done: false,
  ...more,
});
const read = (id: number, more: Partial<SavedSlides> = {}): SavedSlides => ({
  id,
  unit: 'ed:9',
  sign: 'a',
  readAt: at(0),
  slides: [slide(1), slide(2, { done: true })],
  ...more,
});
const edShelf = (
  lessons: readonly SavedLesson[],
  slides: readonly SavedSlides[] = [],
  quizzes: readonly SavedQuiz[] = [],
  tasks: readonly SavedTask[] = [],
): EdShelf => ({
  courseId: 9,
  list: list(lessons),
  slides: new Map(slides.map((one) => [one.id, one])),
  quizzes: new Map(quizzes.map((one) => [one.id, one])),
  tasks: new Map(tasks.map((one) => [one.id, one])),
});

describe('the quizzes of Ed', () => {
  const asked = (id: number, more: Partial<Question> = {}): Question => ({
    id,
    kind: 'trueFalse',
    html: '<p>Is it?</p>',
    answered: false,
    ...more,
  });
  const quiz = (id: number, more: Partial<SavedQuiz> = {}): SavedQuiz => ({
    id,
    unit: 'ed:9',
    sign: 'new false',
    readAt: at(0),
    questions: [asked(1)],
    ...more,
  });
  const quizzes = [slide(1), slide(2, { kind: 'quiz' })];
  const free = (id: number, more: Partial<SavedLesson> = {}) =>
    lesson(id, { free: true, ...more });
  const asks = (...of: Parameters<typeof edShelf>) =>
    workToRead(edShelf(...of), at(1)).map(({ slide }) => slide);

  test('only those are asked for that are in a lesson without a timer or a limit to the attempts', () => {
    const slides = [read(1, { slides: quizzes })];
    expect(asks([free(1)], slides)).toEqual([2]);
    for (const closed of [
      lesson(1),
      free(1, { timed: true }),
      free(1, { open: false }),
      free(1, { gone: true }),
    ])
      expect(asks([closed], slides)).toEqual([]);
    // Nobody knows its slides yet.
    expect(asks([free(1)])).toEqual([]);
  });

  test('a new or changed one comes first, then what was missed or is a week old', () => {
    const lessons = [1, 2, 3, 4, 5].map((id) =>
      free(id, id === 4 ? { status: 'done' } : {}),
    );
    const slides = lessons.map(({ id }) =>
      read(id, { slides: [slide(id * 10, { kind: 'quiz' })] }),
    );
    const saved = [
      quiz(10),
      quiz(20, { missed: { times: 1 } }),
      quiz(30, { readAt: at(-7 * 24) }),
      quiz(40),
    ];
    expect(asks(lessons, slides, saved)).toEqual([40, 50, 20, 30]);
  });

  test('one that loses its questions or all answers at once is doubted for a while', () => {
    const ask = { slide: 2, sign: 'done true' };
    const before = quiz(2, { questions: [asked(1, { answered: true })] });
    for (const now of [[], [asked(1)]]) {
      const doubted = quizToKeep('ed:9', ask, now, before, at(1));
      expect(doubted).toEqual({
        quiz: { ...before, emptySince: at(1) },
        isBelieved: false,
      });
      expect(
        quizToKeep('ed:9', ask, now, doubted.quiz, at(24 * 60)),
      ).toMatchObject({ quiz: { questions: now }, isBelieved: true });
    }
    expect(quizToKeep('ed:9', ask, [asked(1)], quiz(2), at(1))).toEqual({
      quiz: quiz(2, { sign: 'done true', readAt: at(1) }),
      isBelieved: true,
    });
  });
});

describe('the code tasks of Ed', () => {
  const last: Submission = { at: at(-1), state: 'passed' };
  const task = (more: Partial<SavedTask> = {}): SavedTask => ({
    id: 2,
    unit: 'ed:9',
    sign: 'new false',
    readAt: at(0),
    ...more,
  });
  const slides = [
    read(1, { slides: [slide(1), slide(2, { kind: 'code', task: 7 })] }),
  ];
  const free = (more: Partial<SavedLesson> = {}) =>
    lesson(1, { free: true, ...more });
  const asks = (one: SavedLesson, ...tasks: SavedTask[]) =>
    workToRead(edShelf([one], slides, [], tasks), at(1)).map(
      ({ slide, task }) => [slide, task],
    );

  test('follow the same rule as quizzes, and one still being tested is asked for each time', () => {
    expect(asks(free())).toEqual([[2, 7]]);
    for (const closed of [
      lesson(1),
      free({ timed: true }),
      free({ gone: true }),
    ])
      expect(asks(closed)).toEqual([]);
    expect(asks(free(), task({ last }))).toEqual([]);
    expect(asks(free(), task({ sign: 'new true' }))).toEqual([[2, 7]]);
    expect(asks(free(), task({ readAt: at(-7 * 24) }))).toEqual([[2, 7]]);
    const waiting = task({ last: { ...last, state: 'waiting' } });
    expect(asks(free(), waiting)).toEqual([[2, 7]]);
    // Without its number nothing can be asked.
    const unnumbered = [read(1, { slides: [slide(2, { kind: 'code' })] })];
    expect(workToRead(edShelf([free()], unnumbered), at(1))).toEqual([]);
  });

  test('a submission that is suddenly gone is doubted for a while', () => {
    const ask = { slide: 2, sign: 'done true' };
    const before = task({ last });
    const doubted = taskToKeep('ed:9', ask, undefined, before, at(1));
    expect(doubted).toEqual({
      task: { ...before, emptySince: at(1) },
      isBelieved: false,
    });
    const gone = { sign: 'done true', readAt: at(24 * 60) };
    expect(
      taskToKeep('ed:9', ask, undefined, doubted.task, at(24 * 60)),
    ).toEqual({ task: task(gone), isBelieved: true });
    expect(taskToKeep('ed:9', ask, last, undefined, at(1))).toEqual({
      task: task({ sign: 'done true', readAt: at(1), last }),
      isBelieved: true,
    });
  });
});

describe('the lessons of Ed', () => {
  test('a lesson that is gone from the list stays where it was, and so does its module', () => {
    const modules = [{ id: 1, name: 'Tides' }];
    const { list: now } = lessonsToKeep(
      'ed:9',
      { modules: [], lessons: [lesson(1), lesson(3)] },
      list([lesson(1), lesson(2, { module: 1 }), lesson(3)], { modules }),
      at(1),
    );
    expect(now.lessons.map(({ id, gone }) => [id, gone])).toEqual([
      [1, undefined],
      [2, true],
      [3, undefined],
    ]);
    expect(now.modules).toEqual(modules);
  });

  test('a list that is suddenly empty is believed only after a day', () => {
    const none = { modules: [], lessons: [] };
    const first = lessonsToKeep('ed:9', none, list([lesson(1)]), at(1));
    expect(first.isBelieved).toBe(false);
    expect(first.list.lessons).toEqual([lesson(1)]);
    const later = lessonsToKeep('ed:9', none, first.list, at(25));
    expect(later.isBelieved).toBe(true);
    expect(later.list.lessons).toEqual([lesson(1, { gone: true })]);
    // One that never had any may be empty at once: lessons are switched off.
    expect(lessonsToKeep('ed:9', none, undefined, at(1)).isBelieved).toBe(true);
  });

  test('slides that are suddenly gone are believed only after a day', () => {
    const first = slidesToKeep('ed:9', lesson(1), [], read(1), at(1));
    expect(first.isBelieved).toBe(false);
    expect(first.slides.slides).toHaveLength(2);
    const later = slidesToKeep('ed:9', lesson(1), [], first.slides, at(25));
    expect(later.isBelieved).toBe(true);
    expect(later.slides.slides).toEqual([]);
  });

  test('nothing is read of a lesson that is timed, not released or gone', () => {
    const shelf = edShelf([
      lesson(1, { timed: true }),
      lesson(2, { open: false }),
      lesson(3, { gone: true }),
      lesson(4),
    ]);
    expect(lessonsToRead(shelf, at(1)).map(({ id }) => id)).toEqual([4]);
  });

  test('the new and the changed ones are read first, then the missed and the old; the rest is not', () => {
    const shelf = edShelf(
      [lesson(1), lesson(2), lesson(3), lesson(4, { sign: 'b' }), lesson(5)],
      [
        read(1, { readAt: at(7 * 24) }),
        read(2),
        read(3, { readAt: at(7 * 24), missed: { times: 1 } }),
        read(4, { readAt: at(7 * 24) }),
      ],
    );
    expect(lessonsToRead(shelf, at(7 * 24 + 1)).map(({ id }) => id)).toEqual([
      4, 5, 2, 3,
    ]);
  });

  test('a lesson is named once it was missed three times in a row', () => {
    const missed = (times: number) =>
      lessonsNotRead(edShelf([lesson(1)], [read(1, { missed: { times } })]))
        .length;
    expect([2, 3].map(missed)).toEqual([0, 1]);
  });

  test('the slides that are done count, and nothing is claimed of what is not known', () => {
    expect(slideProgress(lesson(1), read(1))).toEqual({ done: 1, all: 2 });
    expect(slideProgress(lesson(1, { status: 'done' }), undefined)).toEqual({
      done: 4,
      all: 4,
    });
    expect(slideProgress(lesson(1), undefined)).toEqual({ done: 0, all: 4 });
    const begun = lesson(1, { status: 'begun' });
    expect(slideProgress(begun, undefined)).toBeUndefined();
    expect(slideProgress(lesson(1, { gone: true }), read(1))).toBeUndefined();
  });

  test('items and slides count together', () => {
    const pieces = [
      piece(1, { tracked: true, done: true }),
      piece(2, { tracked: true }),
      piece(3),
    ];
    expect(shareOf(pieces, [lesson(1)], new Map([[1, read(1)]]))).toEqual({
      done: 2,
      all: 4,
    });
  });
});

describe('where a lesson stands (P-31)', () => {
  const moodleWeek = (number: number, title: string, more = {}) => ({
    ...week(number, [piece(number * 10)]),
    title,
    ...more,
  });
  const WEEKS = [
    moodleWeek(1, 'Week 1: Boats'),
    moodleWeek(2, 'Week 2: Tides'),
    moodleWeek(3, 'Extra'),
  ];
  const placed = (
    lessons: readonly SavedLesson[],
    modules: readonly { id: number; name: string }[] = [],
    weeks = WEEKS,
  ) =>
    placesOf(weeks, list(lessons, { modules })).flatMap(({ title, lessons }) =>
      lessons.map(({ id }) => [id, title]),
    );

  test.each([
    ['Week 10: Estuaries', 10],
    ['WEEK 3', 3],
    ['Wk 04 lab', 4],
    ['W5 - Quiz', 5],
    ['Module 2, week 7', 7],
    ['Week 3 and week 3 again', 3],
    ['Weeks 3-4', 'several'],
    ['Week 3 & 4', 'several'],
    ['Week 3 / Week 5', 'several'],
    ['Lesson 10', undefined],
    ['Week 2026', undefined],
    ['Weekend 3', undefined],
    ['', undefined],
  ])('the week in "%s" is %s', (name, number) => {
    expect(weekIn(name)).toBe(number);
  });

  test('with the same week number in its own name or in that of its module', () => {
    expect(
      placed(
        [
          lesson(1, { name: 'Week 2 questions' }),
          lesson(2, { name: 'Reading', module: 5 }),
        ],
        [{ id: 5, name: 'Week 1' }],
      ),
    ).toEqual([
      [2, 'Week 1: Boats'],
      [1, 'Week 2: Tides'],
    ]);
  });

  test('without a clear match under its module, never in a guessed week', () => {
    const modules = [
      { id: 5, name: 'Week 1' },
      { id: 6, name: 'Extras' },
      { id: 7, name: 'Weeks 1-2' },
      { id: 8, name: 'Week 9' },
    ];
    expect(
      placed(
        [
          lesson(1, { name: 'No number', module: 6 }),
          lesson(2, { name: 'Two numbers', module: 7 }),
          lesson(3, { name: 'Another number', module: 8 }),
          lesson(4, { name: 'Week 2, but in week 1', module: 5 }),
          lesson(5, { name: 'No module' }),
        ],
        modules,
      ),
    ).toEqual([
      [4, 'Week 1'],
      [1, 'Extras'],
      [2, 'Weeks 1-2'],
      [3, 'Week 9'],
      [5, ''],
    ]);
  });

  test('a lesson that names another week than its module stands in neither', () => {
    const modules = [{ id: 5, name: 'Week 2' }];
    expect(
      placed([lesson(1, { name: 'Week 1 again', module: 5 })], modules),
    ).toEqual([[1, 'Week 2']]);
    const [first] = placesOf(
      WEEKS,
      list([lesson(1, { name: 'Week 1 again', module: 5 })], { modules }),
    ).filter(({ lessons }) => lessons.length > 0);
    expect(first?.week).toBeUndefined();
  });

  test('two weeks of Moodle with the same number are no clear match', () => {
    const twice = [...WEEKS, moodleWeek(4, 'Week 2, second campus')];
    expect(placed([lesson(1, { name: 'Week 2' })], [], twice)).toEqual([
      [1, ''],
    ]);
  });

  test('the modules come after the weeks; a week with a lesson only is shown', () => {
    const weeks = [WEEKS[0], { ...moodleWeek(2, 'Week 2'), pieces: [] }].filter(
      (one) => one !== undefined,
    );
    const titles = (lessons: readonly SavedLesson[]) =>
      placesOf(
        weeks,
        list(lessons, { modules: [{ id: 6, name: 'Extras' }] }),
      ).map(({ title }) => title);
    expect(titles([lesson(1, { module: 6 })])).toEqual([
      'Week 1: Boats',
      'Extras',
    ]);
    expect(titles([lesson(1, { name: 'Week 2' })])).toEqual([
      'Week 1: Boats',
      'Week 2',
    ]);
    expect(placesOf([], undefined)).toEqual([]);
  });

  test('the page opens on the current week, then on the latest with something open, then on a module', () => {
    const open = (weeks: SavedSection[], lessons: SavedLesson[] = []) =>
      placeToOpen(placesOf(weeks, list(lessons)))?.title;
    expect(open([{ ...moodleWeek(1, 'One'), current: true }, ...WEEKS])).toBe(
      'One',
    );
    const closed = {
      ...moodleWeek(4, 'Week 4'),
      pieces: [piece(40, { open: false })],
    };
    expect(open([...WEEKS, closed])).toBe('Extra');
    // A lesson that is open counts as well.
    expect(open([...WEEKS, closed], [lesson(1, { name: 'Week 4' })])).toBe(
      'Week 4',
    );
    const modules = [
      { id: 5, name: 'Finished' },
      { id: 6, name: 'To do' },
    ];
    const places = placesOf(
      [],
      list(
        [lesson(1, { module: 5, status: 'done' }), lesson(2, { module: 6 })],
        { modules },
      ),
    );
    expect(placeToOpen(places)?.title).toBe('To do');
  });
});

const ROW: Row = {
  id: 'moodle:1',
  unitKey: 'moodle:101',
  unit: 'ABC1234',
  name: 'Package',
  dates: [],
  doubtful: false,
  gone: false,
  closed: false,
};
const NO_LISTS: DeadlineLists = {
  check: [],
  dated: [],
  noDate: [],
  done: [],
  suggested: [],
};
const NOTHING_SAID: Said = new Map();

describe('what is said of an item beside its completion (P-26, P-30)', () => {
  const over = { ...ROW, marked: true as const, dates: [at(5)] };

  test('the press of the student, and a mark once the deadline is over', () => {
    const lists = {
      ...NO_LISTS,
      dated: [over],
      done: [{ ...ROW, id: 'moodle:3', progress: 'complete' as const }],
    };
    const said = whatIsSaid([{ id: 'moodle:2', at: at(1) }], lists, at(6));
    expect([...said]).toEqual([
      ['moodle:2', 'ticked'],
      ['moodle:1', 'marked'],
    ]);
    expect(whatIsSaid([], lists, at(4)).size).toBe(0);
    expect(whatIsSaid([], undefined, at(6)).size).toBe(0);
  });

  test('a mark does not count while another deadline of the item is open', () => {
    const later = { ...over, id: 'moodle:1#1', dates: [at(9)] };
    const lists = { ...NO_LISTS, dated: [over, later] };
    expect(whatIsSaid([], lists, at(6)).size).toBe(0);
    expect(whatIsSaid([], lists, at(10)).get('moodle:1')).toBe('marked');
  });

  test('the student marks only what Moodle does not track, and what can be opened', () => {
    expect(mayMark(piece(1))).toBe(true);
    for (const more of [
      { tracked: true },
      { open: false },
      { gone: true },
      { module: 'assign' },
      { module: 'quiz' },
      { module: 'label' },
      { module: 'cms' },
    ])
      expect(mayMark(piece(1, more)), JSON.stringify(more)).toBe(false);
  });

  test('once Moodle keeps track of it, only its word counts', () => {
    const said: Said = new Map([
      ['moodle:1', 'ticked'],
      ['moodle:2', 'marked'],
    ]);
    expect(saidOf(piece(1), said)).toBe('ticked');
    expect(saidOf(piece(1, { tracked: true }), said)).toBeUndefined();
    expect(saidOf(piece(2, { tracked: true }), said)).toBe('marked');
    expect(saidOf(piece(3), said)).toBeUndefined();
  });
});

describe('the material that Today lists (P-30)', () => {
  const unit = (n: number): SortedUnit => ({
    id: `moodle:${n}`,
    code: `ABC${n}`,
    name: `Unit ${n}`,
    on: ['moodle'],
  });
  const stock = (
    n: number,
    sections: SavedSection[],
    lessons?: LessonList,
  ): Stock => ({
    unit: unit(n),
    sections,
    ...(lessons ? { list: lessons } : {}),
  });
  const toDo = (stocks: Stock[], said = NOTHING_SAID) =>
    materialToDo(stocks, said).map(({ id }) => id.replace('moodle:', ''));

  test('the current week, then back in time, then the later ones, each as on Moodle', () => {
    const sections = [
      week(0, [piece(1)]),
      week(1, [piece(11)]),
      week(2, [piece(21)]),
      week(3, [piece(32), piece(31)], { current: true }),
      week(4, [piece(41)]),
      week(5, [piece(51)]),
    ];
    expect(toDo([stock(1, sections)])).toEqual([
      '32',
      '31',
      '21',
      '11',
      '1',
      '41',
      '51',
    ]);
  });

  test('without a current week it begins with the latest that has something open', () => {
    const closed = week(4, [piece(41, { open: false })]);
    const sections = [week(1, [piece(11)]), week(3, [piece(31)]), closed];
    expect(toDo([stock(1, sections)])).toEqual(['31', '11']);
    // Moodle's word counts, also when nothing stands in that week.
    const empty = week(2, [], { current: true });
    expect(toDo([stock(1, [...sections, empty])])).toEqual(['11', '31']);
  });

  test('weeks as far from now stand together, the units in their order', () => {
    const one = [week(1, [piece(11)]), week(2, [piece(12)], { current: true })];
    const two = [
      week(5, [piece(25)]),
      week(6, [piece(26)]),
      week(7, [piece(27)], { current: true }),
      week(8, [piece(28)]),
    ];
    expect(toDo([stock(1, one), stock(2, two)])).toEqual([
      '12',
      '27',
      '11',
      '26',
      '25',
      '28',
    ]);
  });

  test('what is inside a week stands with it', () => {
    const sections = [
      week(1, [piece(11)], { current: true }),
      week(2, [piece(21)]),
      week(9, [piece(91)], { page: 1 }),
    ];
    expect(toDo([stock(1, sections)])).toEqual(['11', '91', '21']);
  });

  test.each<[string, Partial<SavedPiece>]>([
    ['an assignment', { module: 'assign' }],
    ['a quiz', { module: 'quiz' }],
    ['what is not open yet', { open: false }],
    ['what is no longer on the site', { gone: true }],
    ['a text between the items', { module: 'label' }],
    ['Monash’s own kind of text', { module: 'cms' }],
    ['what Moodle says is done', { tracked: true, done: true }],
  ])('%s is left out', (_, more) => {
    expect(toDo([stock(1, [week(1, [piece(1, more), piece(2)])])])).toEqual([
      '2',
    ]);
  });

  test('what is not done stays, tracked or not, whatever its kind', () => {
    const pieces = [
      'page',
      'resource',
      'folder',
      'url',
      'lti',
      'forum',
      'scorm',
    ].flatMap((module, n) => [
      piece(n * 2, { module }),
      piece(n * 2 + 1, { module, tracked: true }),
    ]);
    expect(toDo([stock(1, [week(1, pieces)])])).toHaveLength(14);
  });

  test('a press takes it out, but not once Moodle keeps track of it', () => {
    const said: Said = new Map([['moodle:1', 'ticked']]);
    const list = (more: Partial<Piece>) =>
      toDo([stock(1, [week(1, [piece(1, more)])])], said);
    expect(list({})).toEqual([]);
    expect(list({ tracked: true })).toEqual(['1']);
    expect(list({ tracked: true, done: true })).toEqual([]);
  });

  test('what has its mark and is over is not to do', () => {
    const said: Said = new Map([['moodle:1', 'marked']]);
    const pieces = [piece(1, { module: 'scorm' }), piece(2)];
    expect(toDo([stock(1, [week(1, pieces)])], said)).toEqual(['2']);
  });

  test('a lesson is one item in its week, and one without a week comes last', () => {
    const lessons = list(
      [
        lesson(1, { module: 7 }),
        lesson(2, { name: 'Week 1: Tides', status: 'begun' }),
        lesson(3, { name: 'Week 1 quiz', timed: true }),
        lesson(4, { name: 'Week 1', status: 'done' }),
        lesson(5, { name: 'Week 1', open: false, later: true }),
        lesson(6, { name: 'Week 1', gone: true }),
      ],
      { modules: [{ id: 7, name: 'Extras' }] },
    );
    const sections = [
      week(1, [piece(11)], { current: true }),
      week(2, [piece(21)]),
    ];
    const rows = materialToDo([stock(1, sections, lessons)], NOTHING_SAID);
    expect(rows.map(({ id }) => id)).toEqual([
      'moodle:11',
      'ed:2',
      'ed:3',
      'moodle:21',
      'ed:1',
    ]);
    expect(rows.map(({ place }) => place)).toEqual([
      { title: 'Week 1', isWeek: true },
      { title: 'Week 1', isWeek: true },
      { title: 'Week 1', isWeek: true },
      { title: 'Week 2', isWeek: true },
      { title: 'Extras', isWeek: false },
    ]);
  });
});

describe('the date of a lesson (P-32)', () => {
  const DAY = 24;
  const due = { at: at(100) };
  /** Reads one lesson again and again, an hour apart unless said otherwise. */
  const reads = (...given: (Partial<Lesson> | 'gone' | number)[]) => {
    let saved: LessonList | undefined;
    let hour = 0;
    for (const read of given) {
      if (typeof read === 'number') {
        hour = read;
        continue;
      }
      const { gone: _, ...one } = lesson(1, read === 'gone' ? {} : read);
      saved = lessonsToKeep(
        'ed:9',
        {
          modules: [],
          lessons: [lesson(2), ...(read === 'gone' ? [] : [one])],
        },
        saved,
        at(hour),
      ).list;
      hour += 1;
    }
    if (!saved) throw new Error('Nothing was read');
    return saved;
  };
  const UNIT = { id: 'moodle:1', code: 'ABC1234', name: 'Boats' } as const;
  const rows = (saved: LessonList, ticks: { hour: number }[] = []) =>
    lessonRows(
      UNIT,
      { courseId: 9, list: saved, slides: new Map() },
      ticks.map(({ hour }) => ({ id: 'ed:1', at: at(hour) })),
    );
  const row = (...of: Parameters<typeof rows>) => rows(...of)[0];

  test('it stands where the deadlines of Moodle stand, and one without a date does not', () => {
    expect(rows(reads({}))).toEqual([]);
    expect(row(reads({ due }))).toMatchObject({
      id: 'ed:1',
      unitKey: 'moodle:1',
      unit: 'ABC1234',
      name: 'Lesson 1',
      dates: [at(100)],
      doubtful: false,
      gone: false,
      closed: false,
      lesson: { courseId: 9, share: { done: 0, all: 4 } },
    });
    const moodle = { ...NO_LISTS, dated: [{ ...ROW, dates: [at(99)] }] };
    const ids = (lists: DeadlineLists) => lists.dated.map(({ id }) => id);
    const found = rows(reads({ due }));
    expect(ids(withLessons(moodle, found))).toEqual(['moodle:1', 'ed:1']);
    const later = { ...NO_LISTS, dated: [{ ...ROW, dates: [at(101)] }] };
    expect(ids(withLessons(later, found))).toEqual(['ed:1', 'moodle:1']);
    // What was given stays as it was.
    expect(ids(later)).toEqual(['moodle:1']);
    expect(ids(withLessons(undefined, found))).toEqual(['ed:1']);
  });

  test('it is done when Ed says so, and only then', () => {
    const done = reads({ due, status: 'done' });
    expect(row(done)).toMatchObject({ progress: 'complete' });
    const lists = withLessons(undefined, rows(done));
    expect([lists.done.length, lists.dated.length]).toEqual([1, 0]);
    const begun = row(reads({ due, status: 'begun' }), [{ hour: 5 }]);
    expect(begun).not.toHaveProperty('progress');
    expect(begun && mayTick(begun, at(200))).toBe(false);
  });

  test('a moved date says for a week what it was, seconds aside', () => {
    const moved = reads({ due }, { due: { at: at(200) } });
    expect(row(moved)).toMatchObject({
      dates: [at(200)],
      changedFrom: at(100),
    });
    const again = [{ due }, { due: { at: at(200) } }] as const;
    const late = reads(...again, 7 * DAY + 1, { due: { at: at(200) } });
    expect(row(late)).not.toHaveProperty('changedFrom');
    const second = { at: pointInTime(at(100) + 59_999) };
    expect(row(reads({ due }, { due: second }))).not.toHaveProperty(
      'changedFrom',
    );
  });

  test('one that cannot be read is to check, with the last date that was known', () => {
    const unread = { unread: true } as const;
    expect(row(reads({ due: unread }))).toMatchObject({
      dates: [],
      doubtful: true,
    });
    const known = reads({ due }, { due: unread });
    expect(row(known)).toMatchObject({ dates: [at(100)], doubtful: true });
    expect(withLessons(undefined, rows(known)).check).toHaveLength(1);
    expect(row(reads({ due }, { due: unread }, { due }))).toMatchObject({
      dates: [at(100)],
      doubtful: false,
    });
    // The student cannot say that it is done: Ed can.
    const [one] = rows(known);
    expect(one && mayTick(one, at(500))).toBe(false);
  });

  test('without its date it stays, under those without one, until it is done', () => {
    const lost = reads({ due }, {});
    const [one] = rows(lost);
    expect(one).toMatchObject({ dates: [], canTick: 'always' });
    expect(withLessons(undefined, rows(lost)).noDate).toHaveLength(1);
    expect(one && mayTick(one, at(2))).toBe(true);
    expect(row(lost, [{ hour: 2 }])).toMatchObject({ progress: 'ticked' });
    expect(row(reads({ due }, { status: 'done' }))).toMatchObject({
      progress: 'complete',
    });
    expect(rows(reads({ due }, {}, 'gone'))).toEqual([]);
  });

  test('taken away by Ed it stays with its date, says so, and can be marked', () => {
    const gone = reads({ due }, 'gone');
    expect(row(gone)).toMatchObject({
      dates: [at(100)],
      gone: true,
      canTick: 'always',
    });
    expect(row(gone, [{ hour: 2 }])).toMatchObject({ progress: 'ticked' });
    const back = reads({ due }, 'gone', 3, { due });
    expect(row(back, [{ hour: 2 }])).toMatchObject({ gone: false });
    expect(row(back, [{ hour: 2 }])).not.toHaveProperty('progress');
  });

  test('one marked by hand is open again once it has a date, and the mark does not come back', () => {
    const marked = [{ hour: 1 }];
    const dated = reads({}, 2, { due });
    expect(row(dated, marked)).not.toHaveProperty('progress');
    // Neither when the date goes, nor when the lesson does.
    const lost = reads({}, 2, { due }, {});
    expect(row(lost, marked)).not.toHaveProperty('progress');
    expect(row(lost, [{ hour: 3 }])).toMatchObject({ progress: 'ticked' });
    const gone = reads({}, 2, { due }, 'gone');
    expect(row(gone, marked)).not.toHaveProperty('progress');
  });

  test('one that is not released says that it is closed', () => {
    const closed = reads({ due, open: false, later: true });
    expect(row(closed)).toMatchObject({ closed: true, dates: [at(100)] });
  });

  test('the student marks only a lesson without a date that is open and not complete', () => {
    expect(mayMarkLesson(lesson(1))).toBe(true);
    expect(mayMarkLesson(lesson(1, { status: 'begun' }))).toBe(true);
    expect(mayMarkLesson(lesson(1, { timed: true }))).toBe(true);
    for (const more of [
      { due },
      { due: { unread: true } },
      { status: 'done' },
      { open: false },
      { gone: true },
    ] as const)
      expect(mayMarkLesson(lesson(1, more)), JSON.stringify(more)).toBe(false);
  });

  test('a mark takes it out of the material to do, and counts it as done', () => {
    const lessons = [lesson(1), lesson(2, { due }), lesson(3)];
    const ticks = [1, 2].map((id) => ({ id: `ed:${id}`, at: at(1) }));
    const said = whatIsSaid(ticks, undefined, at(2), lessons);
    expect([...said.keys()]).toEqual(['ed:1']);
    const stock = {
      unit: { ...UNIT, on: ['moodle' as const] },
      sections: [],
      list: list(lessons),
    };
    expect(materialToDo([stock], said).map(({ id }) => id)).toEqual([
      'ed:2',
      'ed:3',
    ]);
    expect(shareOf([], lessons, undefined, said)).toEqual({ done: 4, all: 12 });
  });

  test('a list that the last read of Ed did not get is named (H-03)', () => {
    const units = [
      { code: 'A' },
      { code: 'B', onEd: 1 },
      { code: 'C', onEd: 2 },
      { code: 'D', onEd: 3 },
      { code: 'E', onEd: 4 },
      { code: 'F', onEd: 5 },
    ];
    const lists = new Map(
      [
        list([], { id: 'ed:1', readAt: at(5) }),
        list([], { id: 'ed:2', readAt: at(4) }),
        list([], { id: 'ed:3', readAt: at(5), missed: { times: 1 } }),
        { id: 'ed:4' as const, modules: [], lessons: [] },
      ].map((one) => [one.id, one]),
    );
    expect(unreadLists(units, lists, at(5)).map(({ unit }) => unit)).toEqual([
      'C',
      'D',
      'E',
      'F',
    ]);
    expect(datedLessons(list([lesson(1)]))).toEqual([]);
  });
});
