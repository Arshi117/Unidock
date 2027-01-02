import {
  asOf,
  type DeadlineLists,
  isListed,
  itemOf,
  NEWS,
  type Row,
  type Tick,
  type UnreadUnit,
} from './deadlines';
import type { PointInTime } from './time';
import type { SortedUnit, UnitKey } from './units';

/**
 * The material of a unit, section by section. What always holds:
 * - A list that could not be read, or is suddenly empty, changes nothing that
 *   is saved (P-21).
 * - Nothing leaves by itself: what a site no longer lists stays where it was,
 *   marked as gone.
 * - Done is what the site says. Progress counts only what the site keeps track
 *   of, and Unidock marks nothing done by itself (P-15).
 * - The student's own press counts only where Moodle keeps no track, and on a
 *   lesson of Ed without a date. It stays on this computer. Nothing that is
 *   read takes it back, but a date on the lesson opens that again (P-30, P-32).
 * - The background reads a text only when the page of its week, read in the
 *   same sync, says that viewing does not tick it (P-15 rule 4). Whatever is
 *   not known for sure waits for the student. The same holds for the page of an
 *   assignment, which is opened only for the time of its mark (D-12).
 */
export type Piece = Readonly<{
  id: `moodle:${number}`;
  name: string;
  /** Moodle's name of the kind: page, resource, folder… */
  module: string;
  /** False for one that is named, but not open to the student yet. */
  open: boolean;
  /** Whether Moodle keeps a completion for it. */
  tracked: boolean;
  done: boolean;
}>;

/** One section as the site has it, with its items in the site's order. */
export type Section = Readonly<{
  id: number;
  /** Its place in the unit. 0 is Moodle's opening section. */
  number: number;
  title: string;
  /** Moodle marks it as the one of this week. */
  current?: true;
  /** It has a text of its own. */
  hasText?: true;
  /** The number of the section on whose page it stands, if not its own. */
  page?: number;
  pieces: readonly Piece[];
}>;

export type SavedPiece = Piece &
  Readonly<{
    /** The last list that is believed no longer had it. */
    gone?: true;
  }>;
export type SavedSection = Omit<Section, 'pieces'> &
  Readonly<{ pieces: readonly SavedPiece[] }>;

/** What is saved of the material of one unit. */
export type Material = Readonly<{
  id: UnitKey;
  sections: readonly SavedSection[];
  /** When it was last read. */
  readAt: PointInTime;
  /** Since when a list that had items comes back empty (P-21). */
  emptySince?: PointInTime;
}>;

/** A list that stays empty for this long is believed, as in jobs.ts. */
const BELIEVE_EMPTY = 24 * 60 * 60 * 1000;

export const piecesOf = (sections: readonly SavedSection[]) =>
  sections.flatMap(({ pieces }) => pieces);

/** Puts what is gone behind the item it stood behind before. */
function withGone(
  found: readonly Piece[],
  before: readonly SavedPiece[],
  isListed: (piece: Piece) => boolean,
): SavedPiece[] {
  const pieces: SavedPiece[] = [...found];
  let place = 0;
  for (const piece of before) {
    const now = pieces.findIndex(({ id }) => id === piece.id);
    if (now >= 0) place = now + 1;
    else if (!isListed(piece)) {
      pieces.splice(place, 0, { ...piece, gone: true });
      place += 1;
    }
  }
  return pieces;
}

/** What to save of a unit whose sections were read at `at`. */
export function toKeep(
  id: UnitKey,
  found: readonly Section[],
  saved: Material | undefined,
  at: PointInTime,
): Material {
  const listed = new Set(piecesOf(found).map((piece) => piece.id));
  const before = saved?.sections ?? [];
  if (
    saved &&
    listed.size === 0 &&
    piecesOf(before).some((piece) => !piece.gone)
  ) {
    const emptySince = saved.emptySince ?? at;
    if (at - emptySince < BELIEVE_EMPTY) return { ...saved, emptySince };
  }
  const isListed = (piece: Piece) => listed.has(piece.id);
  const old = new Map(before.map((section) => [section.id, section]));
  const sections: SavedSection[] = found.map((section) => ({
    ...section,
    pieces: withGone(
      section.pieces,
      old.get(section.id)?.pieces ?? [],
      isListed,
    ),
  }));
  const here = new Set(found.map((section) => section.id));
  for (const { current: _, hasText: __, ...section } of before) {
    if (here.has(section.id)) continue;
    const pieces = withGone([], section.pieces, isListed);
    if (pieces.length > 0) sections.push({ ...section, pieces });
  }
  return { id, readAt: at, sections };
}

/** What stands on one page of the unit: a section with those inside it. */
export type Week = Readonly<{
  /** The ID and the number of the section that gives the page its name. */
  id: number;
  number: number;
  title: string;
  current: boolean;
  sections: readonly SavedSection[];
}>;

const pageOf = ({ page, number }: SavedSection) => page ?? number;

/** The pages of a unit, in the site's order. */
export function weeksOf(sections: readonly SavedSection[]): Week[] {
  const pages = Map.groupBy(sections, pageOf);
  return [...pages].flatMap(([number, inside]) => {
    const head = inside.find((one) => one.number === number) ?? inside[0];
    if (!head) return [];
    return {
      id: head.id,
      number,
      title: head.title,
      current: inside.some(({ current }) => current),
      sections: inside,
    };
  });
}

/** Whether there is anything in it to show. */
export const hasAnything = ({ pieces, hasText }: SavedSection) =>
  hasText === true || pieces.length > 0;

/** How much is done of what the site keeps track of. */
export function progressOf(pieces: readonly SavedPiece[]): {
  done: number;
  all: number;
} {
  const tracked = pieces.filter((piece) => piece.tracked && !piece.gone);
  return {
    done: tracked.filter((piece) => piece.done).length,
    all: tracked.length,
  };
}

export const unitProgress = (sections: readonly SavedSection[]) =>
  progressOf(piecesOf(sections));

/**
 * How Moodle completes an item, as the page of its week says: not at all, by
 * the student's own tick, or by viewing it. Any other way is not known.
 */
export type Way = 'none' | 'manual' | 'viewing' | 'unknown';

/** A file in a folder. `link` is its address on Moodle. */
export type FolderFile = Readonly<{ name: string; link: string }>;

/** What the page of a week says of one item. */
export type Part = Readonly<{
  way: Way;
  /** The text that stands there, not cleaned yet. Empty: Moodle shows none. */
  html?: string;
  /** Since when a text that had words comes back empty (P-21). */
  emptySince?: PointInTime;
  /** Of a folder that lies open on that page. */
  files?: readonly FolderFile[];
}>;

/** What was found on the page of one week. */
export type WeekFound = Readonly<{
  parts: Readonly<Record<Piece['id'], Part>>;
  /** The texts of the sections themselves, by their number. */
  texts: Readonly<Record<number, string>>;
}>;
/** The content of a text page or a folder. */
export type TextFound =
  Readonly<{ html: string }> | Readonly<{ files: readonly FolderFile[] }>;

/** In how many syncs in a row something could not be read (P-21). */
export type Missed = Readonly<{
  times: number;
  /** Which items were missing on the page. None: all of it. */
  ids?: readonly Piece['id'][];
}>;
/** So many are not worth a word: it may be a hiccup of the site. */
const QUIET = 2;

export type SavedWeek = WeekFound &
  Readonly<{
    id: `${number}/${number}`;
    unit: UnitKey;
    number: number;
    /** What stood in it when it was read, to notice a change. */
    sign?: string;
    readAt?: PointInTime;
    missed?: Missed;
  }>;
export type SavedText = Readonly<{
  id: Piece['id'];
  unit: UnitKey;
  /** Its name when it was read, to notice a change. */
  name?: string;
  readAt?: PointInTime;
  html?: string;
  files?: readonly FolderFile[];
  /** Since when a text that had words comes back empty (P-21). */
  emptySince?: PointInTime;
  missed?: Missed;
}>;

/** All that is saved of the material of one unit on Moodle. */
export type Shelf = Readonly<{
  unitId: number;
  sections: readonly SavedSection[];
  weeks: ReadonlyMap<number, SavedWeek>;
  texts: ReadonlyMap<string, SavedText>;
}>;

/** What has a content of its own that Unidock shows. */
export const isText = ({ module }: Pick<Piece, 'module'>) =>
  module === 'page' || module === 'folder';
/** Text between the items. `cms` is Monash's own kind of it. */
export const isBetween = ({ module }: Pick<Piece, 'module'>) =>
  module === 'label' || module === 'cms';

/**
 * Whether the background may read it. What the two places say of it has to
 * agree; where they do not, viewing may tick it.
 */
const isUntouched = (piece: Piece, part: Part | undefined): boolean =>
  piece.open && (piece.tracked ? part?.way === 'manual' : part?.way === 'none');
export const mayRead = (piece: Piece, part: Part | undefined): boolean =>
  isText(piece) && isUntouched(piece, part);

const here = (week: Week) =>
  piecesOf(week.sections).filter((piece) => !piece.gone);

export const signOf = (week: Week) =>
  JSON.stringify([
    here(week).map(({ id, name, module, open, tracked }) => [
      id,
      name,
      module,
      open,
      tracked,
    ]),
    week.sections.filter(({ hasText }) => hasText).map(({ id }) => id),
  ]);

/** Texts are read again after this time, when nothing else asks for it. */
const REREAD = 7 * 24 * 60 * 60 * 1000;
const isOld = (
  saved: Readonly<{ readAt?: PointInTime; missed?: Missed }> | undefined,
  at: PointInTime,
) =>
  saved?.readAt === undefined ||
  saved.missed !== undefined ||
  at - saved.readAt >= REREAD ||
  at < saved.readAt;

/** One page to ask for: that of a week, or of an item in it. */
export type Ask = Readonly<{
  unitId: number;
  week: number;
  item?: Pick<Piece, 'id' | 'module' | 'name'>;
}>;

/**
 * What a sync that began at `at` still has to read of a unit: what is new,
 * changed, was missed, or is a week old (D-08). Computed anew after every step
 * from what is saved, so an interrupted sync goes on where it was.
 */
export function materialToRead(
  { unitId, sections, weeks, texts }: Shelf,
  at: PointInTime,
  /** Assignments whose page says when they were graded (see grades.ts). */
  graded: readonly string[] = [],
): Ask[] {
  return weeksOf(sections).flatMap((week): Ask[] => {
    const pieces = here(week).filter(({ open }) => open);
    const hasText = week.sections.some((one) => one.hasText);
    if (pieces.length === 0 && !hasText) return [];
    const saved = weeks.get(week.number);
    const items = pieces
      .filter((piece) => {
        const part = saved?.parts[piece.id];
        if (piece.module === 'assign')
          return graded.includes(piece.id) && isUntouched(piece, part);
        if (!mayRead(piece, part) || part?.files) return false;
        const text = texts.get(piece.id);
        return isOld(text, at) || text?.name !== piece.name;
      })
      .map(({ id, module, name }) => ({ id, module, name }));
    const ask = { unitId, week: week.number };
    if (saved?.readAt === at) return items.map((item) => ({ ...ask, item }));
    return isOld(saved, at) || saved?.sign !== signOf(week) || items.length > 0
      ? [ask]
      : [];
  });
}

const missedAgain = (before: Missed | undefined, ids?: Piece['id'][]) => ({
  times: (before?.times ?? 0) + 1,
  ...(ids ? { ids } : {}),
});

/**
 * The items whose content must stand on the page of the week, and does not. One
 * that stands there with nothing in it was read.
 */
export const missingOn = (week: Week, { parts }: WeekFound): Piece['id'][] =>
  here(week)
    .filter((piece) => {
      if (!piece.open) return false;
      const part = parts[piece.id];
      return isBetween(piece)
        ? part?.html === undefined
        : isText(piece) && !part;
    })
    .map(({ id }) => id);

/** A text that is suddenly empty stays for a day, and its way is the new one. */
function partToKeep(
  found: Part,
  saved: Part | undefined,
  at: PointInTime,
): Part {
  if (found.html !== '' || !saved?.html) return found;
  const { html, emptySince = at } = saved;
  return at - emptySince < BELIEVE_EMPTY
    ? { ...found, html, emptySince }
    : found;
}

/** What to save of the page of a week. What is missing on it stays as it was. */
export function weekToKeep(
  unitId: number,
  week: Week,
  found: WeekFound,
  saved: SavedWeek | undefined,
  at: PointInTime,
): SavedWeek {
  const ids = missingOn(week, found);
  const known = new Set<string>(ids);
  // Of what Moodle no longer lists, the text stays with it.
  for (const piece of piecesOf(week.sections))
    if (piece.gone) known.add(piece.id);
  const kept = Object.entries(saved?.parts ?? {}).flatMap(([id, part]) =>
    known.has(id)
      ? // How it is completed may have changed since, so that is forgotten.
        [[id, { ...part, way: 'unknown' as const }] as const]
      : [],
  );
  return {
    id: `${unitId}/${week.number}`,
    unit: `moodle:${unitId}`,
    number: week.number,
    sign: signOf(week),
    readAt: at,
    parts: {
      ...Object.fromEntries(kept),
      ...Object.fromEntries(
        Object.entries(found.parts).map(([id, part]) => [
          id,
          partToKeep(part, saved?.parts[id as Piece['id']], at),
        ]),
      ),
    },
    texts: found.texts,
    ...(ids.length > 0 ? { missed: missedAgain(saved?.missed, ids) } : {}),
  };
}

/** What to save of a text. Undefined when it is suddenly empty: doubted. */
export function textToKeep(
  unit: UnitKey,
  { id, name }: Pick<Piece, 'id' | 'name'>,
  found: TextFound,
  saved: SavedText | undefined,
  at: PointInTime,
): { text: SavedText; isBelieved: boolean } {
  const isEmpty = 'html' in found ? found.html === '' : !found.files.length;
  const hadAny = !!saved?.html || !!saved?.files?.length;
  if (saved && isEmpty && hadAny) {
    const emptySince = saved.emptySince ?? at;
    if (at - emptySince < BELIEVE_EMPTY)
      return { text: { ...saved, emptySince }, isBelieved: false };
  }
  return { text: { id, unit, name, readAt: at, ...found }, isBelieved: true };
}

/** Notes that it could not be read in this sync either. The rest stays. */
export const missOnce = <
  T extends
    | SavedWeek
    | SavedText
    | LessonList
    | SavedSlides
    | SavedQuiz
    | SavedTask,
>(
  saved: T,
): T => ({
  ...saved,
  missed: missedAgain(saved.missed),
});

/** One line for each thing that Unidock could not read for a while (G-09). */
export type NotRead = Readonly<{ id: string; name: string; path: string }>;

export const weekPath = (unitId: number, number: number) =>
  `/course/view.php?id=${unitId}${number > 0 ? `&section=${number}` : ''}`;
export const itemPath = ({ id, module }: Pick<Piece, 'id' | 'module'>) =>
  `/mod/${module}/view.php?id=${id.slice('moodle:'.length)}`;

/** What was not read in three syncs in a row, by name (P-21). */
export function notRead({ unitId, sections, weeks, texts }: Shelf): NotRead[] {
  const isLate = (saved: { missed?: Missed } | undefined) =>
    (saved?.missed?.times ?? 0) > QUIET;
  return weeksOf(sections).flatMap((week) => {
    const path = weekPath(unitId, week.number);
    const saved = weeks.get(week.number);
    const ids = isLate(saved) ? saved?.missed?.ids : [];
    if (!ids) return { id: `week ${week.number}`, name: week.title, path };
    return here(week).flatMap((piece) =>
      ids.includes(piece.id)
        ? { id: piece.id, name: piece.name, path }
        : piece.open && isText(piece) && isLate(texts.get(piece.id))
          ? { id: piece.id, name: piece.name, path: itemPath(piece) }
          : [],
    );
  });
}

/** The deadline of a lesson: its due date, or else its closing date (P-32). */
export type LessonDue = Readonly<{
  /** Missing when it cannot be read and never could. */
  at?: PointInTime;
  /** It is a closing date. */
  closes?: true;
  /** What Ed says now cannot be read, so `at` is from before. */
  unread?: true;
}>;

/**
 * One lesson on Ed as its list has it. Whether reading a timed one starts its
 * clock is unknown, so `mayReadLesson` keeps Unidock from asking for it.
 */
export type Lesson = Readonly<{
  id: number;
  name: string;
  /** The module it stands in, if any. */
  module?: number;
  /** False for one that is named, but that the student cannot open. */
  open: boolean;
  /** It is not released yet. */
  later?: true;
  /** Anything but a clear "no" counts as timed. */
  timed: boolean;
  /** How long a timed one takes. */
  minutes?: number;
  /** 'begun' is also what is not known to be one of the others. */
  status: 'new' | 'begun' | 'done';
  /** How many slides it has. */
  slides: number;
  /** Ed clearly sets no limit to the attempts. */
  free?: true;
  /** Missing when Ed has set no date. */
  due?: LessonDue;
  /** Differs when something in it may have changed since. */
  sign: string;
}>;
export type EdModule = Readonly<{ id: number; name: string }>;
export type LessonsFound = Readonly<{
  modules: readonly EdModule[];
  /** In Ed's order. */
  lessons: readonly Lesson[];
}>;

export type SavedLesson = Lesson &
  Readonly<{
    gone?: true;
    /** The last read in which it had a date. */
    datedAt?: PointInTime;
    /** The deadline it had before, and when Unidock saw the new one. */
    changed?: Readonly<{ from: PointInTime; at: PointInTime }>;
  }>;
/** What is saved of the list of one course. */
export type LessonList = Readonly<{
  id: UnitKey;
  modules: readonly EdModule[];
  lessons: readonly SavedLesson[];
  /** Missing until it was read once. */
  readAt?: PointInTime;
  emptySince?: PointInTime;
  missed?: Missed;
}>;

/** What stands on a slide. Text, PDF and quiz are shown inside Unidock. */
export type SlideKind =
  'text' | 'pdf' | 'video' | 'web' | 'code' | 'quiz' | 'other';
export type Slide = Readonly<{
  id: number;
  name: string;
  kind: SlideKind;
  done: boolean;
  /** Its text, not cleaned yet. */
  html?: string;
  /** Where the PDF lies. */
  file?: string;
  /** Where the video is, as staff gave it. */
  video?: string;
  /** The number of the code task. */
  task?: number;
}>;
export type SavedSlides = Readonly<{
  /** The number of the lesson. */
  id: number;
  unit: UnitKey;
  /** The sign of the lesson when it was read. */
  sign?: string;
  readAt?: PointInTime;
  slides: readonly Slide[];
  emptySince?: PointInTime;
  missed?: Missed;
}>;

/**
 * One question of a quiz with the student's own answer. Ed can send the right
 * answer and an explanation too. They have no place here, on purpose.
 */
export type Question = Readonly<{
  id: number;
  /** 'other' is what Unidock cannot show. */
  kind: 'choice' | 'trueFalse' | 'other';
  /** What is asked, not cleaned yet. Empty for 'other'. */
  html: string;
  /** What can be chosen, not cleaned yet. */
  choices?: readonly string[];
  /** Whether Ed has an answer of the student, also when it is not shown. */
  answered: boolean;
  /** The places of the chosen ones, from 0, or what was said to be so. */
  answer?: readonly number[] | boolean;
  /** Missing when Ed does not tell the student. */
  right?: boolean;
}>;
export type SavedQuiz = Readonly<{
  /** The number of its slide. */
  id: number;
  unit: UnitKey;
  /** How the quiz stood on Ed when it was read. */
  sign?: string;
  readAt?: PointInTime;
  questions: readonly Question[];
  emptySince?: PointInTime;
  missed?: Missed;
}>;

/** What the student handed in last for a code task, and what came of it. */
export type Submission = Readonly<{
  at: PointInTime;
  /** 'waiting' is still being tested. 'other' is what Ed does not explain. */
  state:
    | 'passed'
    | 'failed'
    | 'error'
    | 'submitted'
    | 'waiting'
    | 'unmarked'
    | 'other';
  /** How many tests passed of how many. Missing when Ed does not say. */
  tests?: Readonly<{ passed: number; all: number }>;
  /** What staff wrote, not cleaned yet. Only what Ed shows the student. */
  feedback?: string;
  mark?: string;
  /** There is feedback that only Ed can show. */
  more?: true;
}>;
export type SavedTask = Readonly<{
  /** The number of its slide. */
  id: number;
  unit: UnitKey;
  /** How the task stood on Ed when it was read. */
  sign?: string;
  readAt?: PointInTime;
  /** Missing when nothing was handed in. */
  last?: Submission;
  emptySince?: PointInTime;
  missed?: Missed;
}>;

/** All that is saved of the lessons of one course. */
export type EdShelf = Readonly<{
  courseId: number;
  list: LessonList;
  slides: ReadonlyMap<number, SavedSlides>;
  /** By the number of the slide. */
  quizzes: ReadonlyMap<number, SavedQuiz>;
  tasks: ReadonlyMap<number, SavedTask>;
}>;

/**
 * A lesson whose content may be asked for. Only `mayReadLesson` says so, and
 * the reader of Ed takes no other, so a timed one cannot reach it.
 */
export type ReadableLesson = SavedLesson &
  Readonly<{ open: true; timed: false; gone?: never }>;
export const mayReadLesson = (lesson: SavedLesson): lesson is ReadableLesson =>
  lesson.open && !lesson.timed && !lesson.gone;

/**
 * A lesson whose quizzes and code tasks may be asked for. With a limit to the
 * attempts it is unknown whether asking uses one up, so Unidock leaves those
 * alone.
 */
export type WorkLesson = ReadableLesson & Readonly<{ free: true }>;
export const mayReadWork = (lesson: SavedLesson): lesson is WorkLesson =>
  mayReadLesson(lesson) && lesson.free === true;

const MINUTE = 60 * 1000;

/** The lesson as it is now, with what is still to be said of its last date. */
function withDates(
  lesson: Lesson,
  before: SavedLesson | undefined,
  at: PointInTime,
): SavedLesson {
  const { due } = lesson;
  const { due: old, datedAt, changed } = before ?? {};
  if (!due) return { ...lesson, ...(datedAt === undefined ? {} : { datedAt }) };
  const isMoved =
    due.at !== undefined &&
    old?.at !== undefined &&
    // As on Moodle, seconds are no other date.
    Math.floor(due.at / MINUTE) !== Math.floor(old.at / MINUTE);
  const news = isMoved && old?.at ? { from: old.at, at } : changed;
  return {
    ...lesson,
    due: due.unread ? { ...old, ...due } : due,
    datedAt: at,
    ...(news ? { changed: news } : {}),
  };
}

/** What to save of a list. Not believed when it is suddenly empty (P-21). */
export function lessonsToKeep(
  id: UnitKey,
  found: LessonsFound,
  saved: LessonList | undefined,
  at: PointInTime,
): { list: LessonList; isBelieved: boolean } {
  const before = saved?.lessons ?? [];
  if (
    saved &&
    found.lessons.length === 0 &&
    before.some((lesson) => !lesson.gone)
  ) {
    const emptySince = saved.emptySince ?? at;
    if (at - emptySince < BELIEVE_EMPTY)
      return { list: { ...saved, emptySince }, isBelieved: false };
  }
  const known = new Map(before.map((lesson) => [lesson.id, lesson]));
  const lessons = found.lessons.map((lesson) =>
    withDates(lesson, known.get(lesson.id), at),
  );
  let place = 0;
  for (const lesson of before) {
    const now = lessons.findIndex((one) => one.id === lesson.id);
    if (now >= 0) place = now + 1;
    else {
      lessons.splice(place, 0, { ...lesson, gone: true });
      place += 1;
    }
  }
  const listed = new Set(found.modules.map((module) => module.id));
  const old = (saved?.modules ?? []).filter(
    (module) =>
      !listed.has(module.id) &&
      lessons.some((lesson) => lesson.module === module.id),
  );
  return {
    list: { id, readAt: at, modules: [...found.modules, ...old], lessons },
    isBelieved: true,
  };
}

/** What to save of a lesson. Not believed when it is suddenly empty (P-21). */
export function slidesToKeep(
  unit: UnitKey,
  { id, sign }: Pick<Lesson, 'id' | 'sign'>,
  slides: readonly Slide[],
  saved: SavedSlides | undefined,
  at: PointInTime,
): { slides: SavedSlides; isBelieved: boolean } {
  if (saved && slides.length === 0 && saved.slides.length > 0) {
    const emptySince = saved.emptySince ?? at;
    if (at - emptySince < BELIEVE_EMPTY)
      return { slides: { ...saved, emptySince }, isBelieved: false };
  }
  return { slides: { id, unit, sign, readAt: at, slides }, isBelieved: true };
}

/**
 * The lessons whose content a sync that began at `at` has to read: what is new
 * or changed first, then what was missed or is a week old (D-08). Computed from
 * what is saved, so the next sync goes on where this one stopped.
 */
export function lessonsToRead(
  { list, slides }: EdShelf,
  at: PointInTime,
): ReadableLesson[] {
  const isNew = ({ id, sign }: SavedLesson) => slides.get(id)?.sign !== sign;
  const all = list.lessons.filter(mayReadLesson);
  return [
    ...all.filter(isNew),
    ...all.filter((one) => !isNew(one) && isOld(slides.get(one.id), at)),
  ];
}

/** One quiz to ask for, or what was handed in for one code task. */
export type WorkAsk = Readonly<{
  lesson: WorkLesson;
  slide: number;
  sign: string;
  /** The number of the code task. Missing for a quiz. */
  task?: number;
}>;

/** The quizzes and code tasks in a lesson, as far as its slides were read. */
export const workIn = (
  lesson: SavedLesson,
  saved: SavedSlides | undefined,
): WorkAsk[] =>
  mayReadWork(lesson)
    ? (saved?.slides ?? [])
        .filter(({ kind, task }) => kind === 'quiz' || task !== undefined)
        .map(({ id, done, task }) => ({
          lesson,
          slide: id,
          // Another result mostly comes with one of these (D-08).
          sign: `${lesson.status} ${done}`,
          ...(task === undefined ? {} : { task }),
        }))
    : [];

/** The same as `lessonsToRead` for the quizzes and code tasks in them. */
export function workToRead(
  { list, slides, quizzes, tasks }: EdShelf,
  at: PointInTime,
): WorkAsk[] {
  const savedOf = ({ slide, task }: WorkAsk) =>
    task === undefined ? quizzes.get(slide) : tasks.get(slide);
  const isNew = (ask: WorkAsk) =>
    savedOf(ask)?.sign !== ask.sign ||
    tasks.get(ask.slide)?.last?.state === 'waiting';
  const all = list.lessons.flatMap((lesson) =>
    workIn(lesson, slides.get(lesson.id)),
  );
  return [
    ...all.filter(isNew),
    ...all.filter((one) => !isNew(one) && isOld(savedOf(one), at)),
  ];
}

/**
 * What to save of a quiz. Not believed when its questions, or all answers, are
 * suddenly gone (P-21).
 */
export function quizToKeep(
  unit: UnitKey,
  { slide, sign }: Pick<WorkAsk, 'slide' | 'sign'>,
  questions: readonly Question[],
  saved: SavedQuiz | undefined,
  at: PointInTime,
): { quiz: SavedQuiz; isBelieved: boolean } {
  const hasAny = (all: readonly Question[]) => all.some((one) => one.answered);
  const isEmptied =
    saved !== undefined &&
    ((questions.length === 0 && saved.questions.length > 0) ||
      (hasAny(saved.questions) && !hasAny(questions)));
  if (isEmptied) {
    const emptySince = saved.emptySince ?? at;
    if (at - emptySince < BELIEVE_EMPTY)
      return { quiz: { ...saved, emptySince }, isBelieved: false };
  }
  return {
    quiz: { id: slide, unit, sign, readAt: at, questions },
    isBelieved: true,
  };
}

/** What to save of a code task. Not believed when it is suddenly empty. */
export function taskToKeep(
  unit: UnitKey,
  { slide, sign }: Pick<WorkAsk, 'slide' | 'sign'>,
  last: Submission | undefined,
  saved: SavedTask | undefined,
  at: PointInTime,
): { task: SavedTask; isBelieved: boolean } {
  if (saved?.last && !last) {
    const emptySince = saved.emptySince ?? at;
    if (at - emptySince < BELIEVE_EMPTY)
      return { task: { ...saved, emptySince }, isBelieved: false };
  }
  return {
    task: { id: slide, unit, sign, readAt: at, ...(last ? { last } : {}) },
    isBelieved: true,
  };
}

/**
 * How many slides of a lesson are done. Undefined when that is not known: a
 * lesson that was begun and not read since.
 */
export function slideProgress(
  lesson: SavedLesson,
  saved: SavedSlides | undefined,
): { done: number; all: number } | undefined {
  if (lesson.gone) return undefined;
  if (lesson.status === 'done')
    return { done: lesson.slides, all: lesson.slides };
  if (saved?.readAt !== undefined)
    return {
      done: saved.slides.filter((slide) => slide.done).length,
      all: saved.slides.length,
    };
  return lesson.status === 'new' ? { done: 0, all: lesson.slides } : undefined;
}

/**
 * Whether the student says that a lesson is done, because Ed does not: only
 * one without a date (P-32).
 */
export const mayMarkLesson = ({
  open,
  gone,
  due,
  status,
}: SavedLesson): boolean => open && !gone && !due && status !== 'done';

/**
 * Whether what the student said of it still holds. With a date only Ed's word
 * counts, so the lesson is open again, and a press from before that date does
 * not come back when the date or the lesson goes.
 */
export const isLessonTicked = (
  { status, gone, due, datedAt }: SavedLesson,
  tick: Pick<Tick, 'at'> | undefined,
): boolean =>
  tick !== undefined &&
  status !== 'done' &&
  (!due || gone === true) &&
  (datedAt === undefined || tick.at >= datedAt);

/** Whether it stands in Deadlines: it has a date, or had one (P-32). */
const isDated = ({ due, datedAt, gone }: SavedLesson) =>
  due !== undefined || (datedAt !== undefined && !gone);
export const datedLessons = ({ lessons }: LessonList) =>
  lessons.filter(isDated);

/** The lessons of one unit that stand in Deadlines, on Today and on the icon. */
export function lessonRows(
  { id, code, name }: Pick<SortedUnit, 'id' | 'code' | 'name'>,
  { courseId, list, slides }: Pick<EdShelf, 'courseId' | 'list' | 'slides'>,
  ticks: readonly Tick[],
): Row[] {
  const tickOf = new Map(ticks.map((tick) => [tick.id, tick]));
  return datedLessons(list).map((lesson): Row => {
    const { due, gone = false, changed, status } = lesson;
    const share = slideProgress(lesson, slides.get(lesson.id));
    const progress =
      status === 'done'
        ? 'complete'
        : isLessonTicked(lesson, tickOf.get(`ed:${lesson.id}`))
          ? 'ticked'
          : undefined;
    return {
      id: `ed:${lesson.id}`,
      unitKey: id,
      unit: code,
      unitName: name,
      name: lesson.name,
      module: ED_LESSON,
      dates: due?.at === undefined ? [] : [due.at],
      doubtful: due?.unread ?? false,
      gone,
      closed: !lesson.open && !gone,
      ...(progress ? { progress } : {}),
      ...(!progress && (gone || !due) ? { canTick: 'always' } : {}),
      ...(changed && (list.readAt ?? changed.at) - changed.at < NEWS
        ? { changedFrom: changed.from }
        : {}),
      lesson: { saved: lesson, courseId, ...(share ? { share } : {}) },
    };
  });
}
/** Stands where Moodle's items have the name of their kind. */
export const ED_LESSON = 'edLesson';

/**
 * The courses whose list of lessons is not from the last read of Ed, so that a
 * date in it may be missing (H-03).
 */
export const unreadLists = (
  units: readonly Pick<SortedUnit, 'code' | 'onEd'>[],
  lists: ReadonlyMap<UnitKey, LessonList>,
  lastRead: PointInTime,
): UnreadUnit[] =>
  units.flatMap(({ code, onEd }) => {
    if (onEd === undefined) return [];
    const { readAt, missed } = lists.get(`ed:${onEd}`) ?? {};
    return readAt !== undefined && readAt >= lastRead && !missed
      ? []
      : { unit: code, onEd, complete: false, items: [] };
  });

/** What the list on the left of a unit leads to. */
export type Place = Readonly<{
  id: string;
  title: string;
  /** Missing for a module of Ed that stands in no week of Moodle. */
  week?: Week;
  lessons: readonly SavedLesson[];
}>;

/**
 * The number of the week a name carries. 'several' when it names more than
 * one, so that nobody has to guess.
 */
export function weekIn(name: string): number | 'several' | undefined {
  const found = new Set<number>();
  const one =
    /\bw(?:(?:ee)?ks?)?[\s.#_-]*(\d{1,2})(?!\d)(?:\s*(?:-|–|—|to|and|&|\+|\/|,)\s*(?:w(?:(?:ee)?ks?)?[\s.#_-]*)?(\d{1,2})(?!\d))?/gi;
  for (const [, first, second] of name.matchAll(one)) {
    found.add(Number(first));
    if (second !== undefined) found.add(Number(second));
  }
  if (found.size > 1) return 'several';
  return [...found][0];
}

/** The week that a lesson clearly belongs to. */
function weekOfLesson(lesson: Lesson, module: EdModule | undefined) {
  const own = weekIn(lesson.name);
  const around = weekIn(module?.name ?? '');
  if (own === undefined) return around;
  return around === undefined || around === own ? own : 'several';
}

/**
 * The weeks of Moodle with the lessons of Ed that carry the same number, and
 * after them the modules of Ed without a clear match (P-31). The week that
 * Moodle marks as current stands first, all others in the order of the site.
 */
export function placesOf(
  sections: readonly SavedSection[],
  list: LessonList | undefined,
): Place[] {
  const weeks = weeksOf(sections);
  const numbers = weeks.map((week) => weekIn(week.title));
  const weekWith = (number: number | 'several' | undefined) => {
    if (typeof number !== 'number') return undefined;
    const at = numbers.indexOf(number);
    return at === numbers.lastIndexOf(number) ? weeks[at] : undefined;
  };
  const modules = new Map(list?.modules.map((one) => [one.id, one]));
  const placed = (list?.lessons ?? []).map((lesson) => {
    const module = modules.get(lesson.module ?? 0);
    return { lesson, module, week: weekWith(weekOfLesson(lesson, module)) };
  });
  const lessonsIn = (week: Week) =>
    placed.filter((one) => one.week === week).map(({ lesson }) => lesson);
  const alone = Map.groupBy(
    placed.filter(({ week }) => !week),
    ({ module }) => module,
  );
  return [
    ...weeks
      .map((week) => ({
        id: `week ${week.id}`,
        title: week.title,
        week,
        lessons: lessonsIn(week),
      }))
      .filter(
        ({ week, lessons }) =>
          lessons.length > 0 || week.sections.some(hasAnything),
      )
      .sort(
        (a, b) =>
          Number(b.week.current) - Number(a.week.current) ||
          a.week.number - b.week.number,
      ),
    // In the order of the modules on Ed, and what stands in none last.
    ...[...modules.values(), undefined].flatMap((module) => {
      const lessons = alone.get(module)?.map(({ lesson }) => lesson);
      if (!lessons) return [];
      return {
        id: `module ${module?.id ?? 0}`,
        title: module?.name ?? '',
        lessons,
      };
    }),
  ];
}

/**
 * The place the page opens on: the week that Moodle marks as current, otherwise
 * the latest one with something open to the student; without any such week the
 * first module with something left to do.
 */
export function placeToOpen(places: readonly Place[]): Place | undefined {
  const isOpen = (lesson: SavedLesson) => lesson.open && !lesson.gone;
  const hasOpen = ({ week, lessons }: Place) =>
    lessons.some(isOpen) ||
    piecesOf(week?.sections ?? []).some((piece) => piece.open && !piece.gone);
  return (
    places.find(({ week }) => week?.current) ??
    places.findLast((place) => place.week && hasOpen(place)) ??
    places.find(({ lessons }) =>
      lessons.some((one) => isOpen(one) && one.status !== 'done'),
    ) ??
    places[0]
  );
}

/** How much is done of all that the sites keep track of. */
export function shareOf(
  pieces: readonly SavedPiece[],
  lessons: readonly SavedLesson[],
  slides: ReadonlyMap<number, SavedSlides> | undefined,
  /** A lesson that the student marked done counts as done (P-32). */
  said: Said = new Map(),
): { done: number; all: number } {
  let { done, all } = progressOf(pieces);
  for (const lesson of lessons) {
    const share = slideProgress(lesson, slides?.get(lesson.id));
    const isTicked = share && said.has(`ed:${lesson.id}`);
    done += (isTicked ? share.all : share?.done) ?? 0;
    all += share?.all ?? 0;
  }
  return { done, all };
}

/** The lessons that were not read in three syncs in a row, by name (P-21). */
export const lessonsNotRead = ({ list, slides }: EdShelf): SavedLesson[] =>
  list.lessons.filter(
    (lesson) =>
      mayReadLesson(lesson) &&
      (slides.get(lesson.id)?.missed?.times ?? 0) > QUIET,
  );

/**
 * What is known of an item beside its completion on Moodle: the student marked
 * it done here (P-30), or it has a mark there and its deadline is over (P-26).
 */
export type Said = ReadonlyMap<string, 'ticked' | 'marked'>;

export function whatIsSaid(
  ticks: readonly Tick[],
  lists: DeadlineLists | undefined,
  now: PointInTime,
  /** All that are shown: a press on one may hold no more (P-32). */
  lessons: readonly SavedLesson[] = [],
): Said {
  const said = new Map<string, 'ticked' | 'marked'>(
    ticks.map(({ id }) => [id, 'ticked']),
  );
  const tickOf = new Map(ticks.map((tick) => [tick.id, tick]));
  for (const lesson of lessons) {
    const id = `ed:${lesson.id}`;
    if (!isLessonTicked(lesson, tickOf.get(id))) said.delete(id);
  }
  if (!lists) return said;
  const { check, dated, noDate, done } = asOf(lists, now);
  const open = new Set([...check, ...dated, ...noDate].map(itemOf));
  for (const row of done)
    if (row.progress === 'marked' && !open.has(itemOf(row)))
      said.set(itemOf(row), 'marked');
  return said;
}

/**
 * Whether the student says that it is done, because Moodle does not. A text
 * between the items has nothing to do, and an assignment or a quiz is marked
 * with its deadline (P-27).
 */
export const mayMark = (piece: SavedPiece): boolean =>
  piece.open &&
  !piece.gone &&
  !piece.tracked &&
  !isBetween(piece) &&
  !isListed(piece.module);

/** What is said of this item, where that counts. */
export function saidOf(
  piece: SavedPiece,
  said: Said,
): 'ticked' | 'marked' | undefined {
  const word = said.get(piece.id);
  return word === 'ticked' && !mayMark(piece) ? undefined : word;
}

/** All that is saved of one unit that Today's list needs. */
export type Stock = Readonly<{
  unit: SortedUnit;
  sections: readonly SavedSection[];
  /** Its lessons on Ed, once they were read. */
  list?: LessonList;
}>;

/** One line of "Materials to do" on Today (P-30). */
export type ToDo = Readonly<{
  id: Piece['id'] | `ed:${number}`;
  unit: SortedUnit;
  /** The week or the module it stands in. A title can be empty. */
  place: Readonly<{ title: string; isWeek: boolean }>;
}> &
  (Readonly<{ piece: SavedPiece }> | Readonly<{ lesson: SavedLesson }>);

/** The week of now: Moodle's, or else the latest with something open. */
const weekOfNow = (weeks: readonly Week[]) =>
  weeks.find(({ current }) => current) ??
  weeks
    .filter((week) => here(week).some(({ open }) => open))
    .reduce<Week | undefined>(
      (last, week) => (last && last.number > week.number ? last : week),
      undefined,
    );

/**
 * The material of these units that is not done, however old: the current week,
 * the earlier ones going back, the later ones, and last what stands in no week.
 * Within a week the units stand in the order given, each as on its site.
 */
export function materialToDo(stocks: readonly Stock[], said: Said): ToDo[] {
  const found = stocks.flatMap(({ unit, sections, list }) => {
    const now = weekOfNow(weeksOf(sections))?.number ?? 0;
    return placesOf(sections, list).flatMap(({ title, week, lessons }) => {
      const far = week ? week.number - now : 0;
      const rank = !week ? 3 : far === 0 ? 0 : far < 0 ? 1 : 2;
      const place = { title, isWeek: week !== undefined };
      const rows: ToDo[] = [
        ...(week ? here(week) : [])
          .filter(
            (piece) =>
              piece.open &&
              !piece.done &&
              !isBetween(piece) &&
              !isListed(piece.module) &&
              !saidOf(piece, said),
          )
          .map((piece) => ({ id: piece.id, unit, place, piece })),
        ...lessons
          .filter(
            ({ id, open, gone, status }) =>
              open && !gone && status !== 'done' && !said.has(`ed:${id}`),
          )
          .map((lesson) => ({
            id: `ed:${lesson.id}` as const,
            unit,
            place,
            lesson,
          })),
      ];
      return rows.map((row) => ({ row, rank, far: Math.abs(far) }));
    });
  });
  return found
    .sort((a, b) => a.rank - b.rank || a.far - b.far)
    .map(({ row }) => row);
}
