import { liveQuery } from 'dexie';
import { type Announcements, listAnnouncements } from '../core/announcements';
import {
  type DeadlineLists,
  deadlineLists,
  type Tick,
  withLessons,
} from '../core/deadlines';
import {
  type Graded,
  gradedOf,
  type SavedGrades,
  type SavedWorth,
} from '../core/grades';
import { planMaterial } from '../core/jobs';
import {
  type Ask,
  type EdShelf,
  type Lesson,
  type LessonList,
  type LessonsFound,
  lessonRows,
  lessonsToKeep,
  type Material,
  materialToRead,
  missOnce,
  type Question,
  quizToKeep,
  type SavedQuiz,
  type SavedSlides,
  type SavedTask,
  type SavedText,
  type SavedWeek,
  type Shelf,
  type Slide,
  type Stock,
  type Submission,
  slidesToKeep,
  type TextFound,
  taskToKeep,
  textToKeep,
  type WeekFound,
  type WorkAsk,
  weeksOf,
  weekToKeep,
} from '../core/material';
import { isRunning } from '../core/schedule';
import type { PointInTime } from '../core/time';
import {
  edUnit,
  findUnit,
  moodleUnit,
  sortedUnits,
  thisSemester,
  type UnitKey,
} from '../core/units';
import type { SavedTool } from '../core/videos';
import {
  type Database,
  defined,
  edState,
  openDatabase,
  type SiteState,
  siteState,
} from './database';
import { readGraded, readTimesAsked, saveGraded } from './grades';
import { readMoves, readOverview } from './moodle';

/** What the page of one unit shows beside its name (S-06). */
export type UnitPage = Readonly<{
  /** Missing until it was read once; always for a unit that is only on Ed. */
  material?: Material;
  /** Its number on Moodle, which the ways there need. */
  shelf?: Shelf;
  /** Its lessons on Ed, once their list was asked for. */
  ed?: EdShelf;
  /** Its marks, once its grade page was asked for. */
  grades?: SavedGrades;
  /** What its parts are worth, once the student saved that. */
  worth?: SavedWorth;
  /** All that the student marked done, of whatever unit. */
  ticks: readonly Tick[];
  /** Its deadlines on both sites, once one of them was read. */
  deadlines?: DeadlineLists;
  news: Announcements;
  /** The tools of the unit, of which some lead to lecture recordings. */
  tools?: readonly SavedTool[];
}>;

/** The numbers of a unit on the sites that it is on. */
export async function findSites(
  database: Database,
  key: UnitKey,
): Promise<Readonly<{ unitId?: number; courseId?: number }>> {
  const [units, courses] = await Promise.all([
    database.units.toArray(),
    database.courses.toArray(),
  ]);
  const { unit, course } = findUnit(key, units, courses) ?? {};
  return defined({ unitId: unit?.id, courseId: course?.id });
}

/**
 * All of one unit, also of a completed one: that is shown as it was when it was
 * last read, whatever was read of other units since. Undefined when there is no
 * such unit, and while another account is signed in (P-17).
 */
export async function readUnit(
  database: Database,
  key: UnitKey,
): Promise<UnitPage | undefined> {
  const [moodle, ed, units, courses, moves] = await Promise.all([
    siteState(database),
    edState(database),
    database.units.toArray(),
    database.courses.toArray(),
    readMoves(database),
  ]);
  if (moodle.otherAccount || ed.otherAccount) return undefined;
  const { unit, course } = findUnit(key, units, courses) ?? {};
  if (!unit && !course) return undefined;
  const keys = [
    ...(unit ? [moodleUnit(unit.id)] : []),
    ...(course ? [edUnit(course.id)] : []),
  ];
  const isOver = keys.some((one) => moves.get(one)?.to === 'completed');
  const here = isOver
    ? new Map([...moves].filter(([id]) => !keys.includes(id)))
    : moves;
  const last = moodle.lastRead && {
    ...moodle.lastRead,
    ...(isOver && unit?.lists ? { at: unit.lists.at } : {}),
  };

  const own = {
    units: unit ? [unit] : [],
    items: await database.items
      .filter((item) => item.unitId === unit?.id)
      .toArray(),
  };
  const ids = own.items.map(({ id }) => id);
  const [
    dates,
    ticks,
    material,
    announcements,
    feeds,
    shelf,
    lessons,
    grades,
    worth,
    tools,
  ] = await Promise.all([
    database.dates.filter(({ itemId }) => ids.includes(itemId)).toArray(),
    database.ticks.toArray(),
    unit && database.material.get(moodleUnit(unit.id)),
    database.announcements.where('unit').anyOf(keys).toArray(),
    database.feeds.bulkGet(keys),
    unit && readShelf(database, unit.id),
    course && readEdShelf(database, course.id),
    unit && database.grades.get(moodleUnit(unit.id)),
    unit && database.worths.get(moodleUnit(unit.id)),
    database.tools.where('unit').anyOf(keys).toArray(),
  ]);
  const onMoodle =
    last && unit?.lists
      ? deadlineLists(
          thisSemester(
            { ...own, dates, ticks, last, timeZone: moodle.timeZone ?? 'UTC' },
            here,
          ),
        )
      : undefined;
  const self = Object.values(
    sortedUnits(own.units, here, course ? [course] : []),
  ).flat();
  const rows = lessons
    ? self.flatMap((unit) => lessonRows(unit, lessons, ticks))
    : [];
  // A unit that is only on Ed has all its deadlines there.
  const isEdRead = !unit && lessons?.list.readAt !== undefined;
  const deadlines =
    onMoodle || isEdRead || rows.length > 0
      ? withLessons(onMoodle, rows)
      : undefined;
  return {
    ...(material ? { material } : {}),
    ...(shelf ? { shelf } : {}),
    ...(lessons ? { ed: lessons } : {}),
    ...(grades ? { grades } : {}),
    ...(worth ? { worth } : {}),
    tools,
    ticks,
    ...(deadlines ? { deadlines } : {}),
    news: listAnnouncements({
      announcements,
      feeds: feeds.filter((feed) => feed !== undefined),
      units: own.units,
      courses: course ? [course] : [],
      moves: here,
      last,
    }),
  };
}

/** Everything a page of material is made from. */
const tablesOf = (database: Database) => [
  database.units,
  database.items,
  database.dates,
  database.sites,
  database.moves,
  database.ticks,
  database.courses,
  database.announcements,
  database.feeds,
  database.material,
  database.weeks,
  database.texts,
  database.lessons,
  database.slides,
  database.quizzes,
  database.tasks,
  database.grades,
  database.worths,
  database.graded,
  database.tools,
];

/** Calls `show` now and after every change. Gives back how to stop. */
function watch<T>(
  read: (database: Database) => Promise<T>,
  show: (found: T) => void,
  fail: (error: unknown) => void,
): () => void {
  const opening = openDatabase();
  let stop = () => {};
  let left = false;
  opening.then((database) => {
    if (left) return;
    const watching = liveQuery(() =>
      database.transaction('r', tablesOf(database), () => read(database)),
    ).subscribe(show, fail);
    stop = () => watching.unsubscribe();
  }, fail);
  return () => {
    left = true;
    stop();
    opening.then(
      (database) => database.close(),
      () => {},
    );
  };
}

export const watchUnit = (
  key: UnitKey,
  show: (page: UnitPage | undefined) => void,
  fail: (error: unknown) => void,
) => watch((database) => readUnit(database, key), show, fail);

/** What Today's list of material is made from (P-30). */
export type Stocks = Readonly<{
  /** One for each unit of this semester. */
  units: readonly Stock[];
  ticks: readonly Tick[];
  /** Codes of units, or a site, of which nothing was read yet. */
  notRead: readonly string[];
  /** Codes of units whose material is from before the last sync. */
  old: readonly string[];
  /** All of it was read, so that an empty list means nothing is left (H-03). */
  isAll: boolean;
  /** The marks with a time, and units whose grades could not be read (P-13). */
  graded: readonly Graded[];
  gradesUnread: readonly string[];
}>;

/**
 * The material of this semester's units. Undefined before the first read of
 * Moodle, and while another account is signed in (P-17).
 */
export async function readStocks(
  database: Database,
): Promise<Stocks | undefined> {
  // These come first: the overview is a long read, and Dexie can lose the
  // transaction of the page after one.
  const [ticks, materials, courses, pages, times] = await Promise.all([
    database.ticks.toArray(),
    database.material.toArray(),
    database.lessons.toArray(),
    database.grades.toArray(),
    readGraded(database),
  ]);
  const { units, lastRead, ed } = await readOverview(database);
  if (!units || !lastRead) return undefined;
  const materialOf = new Map(materials.map((one) => [one.id, one]));
  const lessonsOf = new Map(courses.map((one) => [one.id, one]));
  const notRead: string[] = [];
  const old: string[] = [];
  const stocks = units.semester.map((unit): Stock => {
    const material = materialOf.get(unit.id);
    const list =
      unit.onEd === undefined ? undefined : lessonsOf.get(edUnit(unit.onEd));
    const isMissing =
      (unit.on.includes('moodle') && !material) ||
      (unit.onEd !== undefined && list?.readAt === undefined);
    if (isMissing) notRead.push(unit.code);
    else if (
      (material && material.readAt < lastRead.at) ||
      list?.emptySince !== undefined ||
      list?.missed
    )
      old.push(unit.code);
    return {
      unit,
      sections: material?.sections ?? [],
      ...(list ? { list } : {}),
    };
  });
  const gradesOf = new Map(pages.map((one) => [one.id, one]));
  const onMoodle = units.semester.filter(({ on }) => on.includes('moodle'));
  // Without its list of courses nobody knows which units have lessons there.
  if (ed.lastRead === undefined) notRead.push('Ed');
  return {
    units: stocks,
    ticks,
    notRead,
    old,
    isAll:
      units.semester.length > 0 && notRead.length === 0 && old.length === 0,
    graded: onMoodle.flatMap((unit) =>
      gradedOf(unit, gradesOf.get(unit.id)?.items ?? [], times),
    ),
    gradesUnread: onMoodle.flatMap(({ id, code }) => {
      const page = gradesOf.get(id);
      return !page || page.unread ? code : [];
    }),
  };
}

export const watchStocks = (
  show: (found: Stocks | undefined) => void,
  fail: (error: unknown) => void,
) => watch(readStocks, show, fail);

/** All that is saved of the material of one unit, once it was read. */
export async function readShelf(
  database: Database,
  unitId: number,
): Promise<Shelf | undefined> {
  const unit = moodleUnit(unitId);
  const [material, weeks, texts] = await Promise.all([
    database.material.get(unit),
    database.weeks.where('unit').equals(unit).toArray(),
    database.texts.where('unit').equals(unit).toArray(),
  ]);
  return (
    material && {
      unitId,
      sections: material.sections,
      weeks: new Map(weeks.map((week) => [week.number, week])),
      texts: new Map(texts.map((text) => [text.id, text])),
    }
  );
}

/** What a sync that began at `at` still has to read, of units it may read. */
export async function readAsks(
  database: Database,
  at: PointInTime,
): Promise<Ask[]> {
  const moves = await readMoves(database);
  const asks: Ask[] = [];
  for (const { id } of await database.units.orderBy('id').toArray()) {
    if (moves.get(moodleUnit(id))?.to === 'completed') continue;
    const shelf = await readShelf(database, id);
    if (!shelf) continue;
    const graded = await readTimesAsked(database, id, at);
    asks.push(...materialToRead(shelf, at, graded));
  }
  // The first sync opens the page of every assignment with a mark, so these
  // wait until all that is to be read has come (D-08).
  const isLast = ({ item }: Ask) => Number(item?.module === 'assign');
  return asks.toSorted((a, b) => isLast(a) - isLast(b));
}

/** The jobs of the sync that began at `at`, and no others. */
export const readMaterialJobs = async (database: Database, at: PointInTime) =>
  (await database.materialJobs.toArray()).filter((job) => job.at === at);

/** When the material that is being read began, if a sync was there. */
export async function materialUnderWay(
  database: Database,
  now: PointInTime,
): Promise<PointInTime | undefined> {
  const state = await siteState(database);
  if (state.running === undefined || !isRunning(state, now)) return undefined;
  const jobs = await readMaterialJobs(database, state.running);
  return jobs.length > 0 ? state.running : undefined;
}

/**
 * Begins the last part of a sync, unless there is nothing to read. Until
 * `endMaterial` the sync counts as under way, so it goes on when the browser
 * stops it (D-08).
 */
export async function beginMaterial(
  database: Database,
  at: PointInTime,
): Promise<boolean> {
  const jobs = planMaterial(await readAsks(database, at), at);
  if (jobs.length === 0) return false;
  const { sites, materialJobs } = database;
  await database.transaction('rw', [sites, materialJobs], async () => {
    await materialJobs.clear();
    await materialJobs.bulkPut(jobs);
    const begun: SiteState = { ...(await siteState(database)), running: at };
    await sites.put(begun);
  });
  return true;
}

/** Ends the sync. A sign-out concerns all of Moodle. */
export function endMaterial(
  database: Database,
  at: PointInTime,
  outcome: 'done' | 'signedOut' | 'otherAccount',
): Promise<void> {
  const { sites, materialJobs } = database;
  return database.transaction('rw', [sites, materialJobs], async () => {
    await materialJobs.clear();
    await sites.put(
      defined({
        ...(await siteState(database)),
        running: undefined,
        ...(outcome === 'done' ? {} : { lastTry: { at, outcome } }),
      }),
    );
  });
}

const findWeek = (shelf: Shelf | undefined, number: number) =>
  shelf && weeksOf(shelf.sections).find((week) => week.number === number);

/** Saves the page of a week, and notes what is missing on it. */
export function saveWeek(
  database: Database,
  { unitId, week: number }: Ask,
  found: WeekFound,
  at: PointInTime,
): Promise<void> {
  const { material, weeks, texts } = database;
  return database.transaction('rw', [material, weeks, texts], async () => {
    const shelf = await readShelf(database, unitId);
    const week = findWeek(shelf, number);
    // The unit was read anew meanwhile, and no longer has this week.
    if (!week) return;
    await weeks.put(
      weekToKeep(unitId, week, found, shelf?.weeks.get(number), at),
    );
  });
}

/** Saves a text. False when it is suddenly empty, so that is not believed. */
export function saveText(
  database: Database,
  unitId: number,
  item: NonNullable<Ask['item']>,
  found: TextFound,
  at: PointInTime,
): Promise<boolean> {
  return database.transaction('rw', database.texts, async () => {
    const saved = await database.texts.get(item.id);
    const { text, isBelieved } = textToKeep(
      moodleUnit(unitId),
      item,
      found,
      saved,
      at,
    );
    await database.texts.put(text);
    return isBelieved;
  });
}

/** Notes what could not be read in this sync, after its second try (P-21). */
export async function noteMissed(
  database: Database,
  ask: Ask,
  at: PointInTime,
): Promise<void> {
  const { unitId, week, item } = ask;
  if (item?.module === 'assign')
    return saveGraded(database, unitId, item.id, undefined, at);
  const unit = moodleUnit(unitId);
  const { weeks, texts } = database;
  return database.transaction('rw', [weeks, texts], async () => {
    if (item) {
      const none: SavedText = { id: item.id, unit };
      await texts.put(missOnce((await texts.get(item.id)) ?? none));
      return;
    }
    const none: SavedWeek = {
      id: `${unitId}/${week}`,
      unit,
      number: week,
      parts: {},
      texts: {},
    };
    await weeks.put(missOnce((await weeks.get(none.id)) ?? none));
  });
}

/** All that is saved of the lessons of one course, once they were asked for. */
export async function readEdShelf(
  database: Database,
  courseId: number,
): Promise<EdShelf | undefined> {
  const unit = edUnit(courseId);
  const [list, slides, quizzes, tasks] = await Promise.all([
    database.lessons.get(unit),
    database.slides.where('unit').equals(unit).toArray(),
    database.quizzes.where('unit').equals(unit).toArray(),
    database.tasks.where('unit').equals(unit).toArray(),
  ]);
  return (
    list && {
      courseId,
      list,
      slides: new Map(slides.map((one) => [one.id, one])),
      quizzes: new Map(quizzes.map((one) => [one.id, one])),
      tasks: new Map(tasks.map((one) => [one.id, one])),
    }
  );
}

/** Saves a list of lessons. False when it is suddenly empty: not believed. */
export function saveLessons(
  database: Database,
  courseId: number,
  found: LessonsFound,
  at: PointInTime,
): Promise<boolean> {
  return database.transaction('rw', database.lessons, async () => {
    const unit = edUnit(courseId);
    const saved = await database.lessons.get(unit);
    const { list, isBelieved } = lessonsToKeep(unit, found, saved, at);
    await database.lessons.put(list);
    return isBelieved;
  });
}

/** The same for the slides of one lesson. */
export function saveSlides(
  database: Database,
  courseId: number,
  lesson: Lesson,
  found: readonly Slide[],
  at: PointInTime,
): Promise<boolean> {
  return database.transaction('rw', database.slides, async () => {
    const { slides, isBelieved } = slidesToKeep(
      edUnit(courseId),
      lesson,
      found,
      await database.slides.get(lesson.id),
      at,
    );
    await database.slides.put(slides);
    return isBelieved;
  });
}

/** The same for the questions of one quiz. */
export function saveQuiz(
  database: Database,
  courseId: number,
  ask: WorkAsk,
  found: readonly Question[],
  at: PointInTime,
): Promise<boolean> {
  return database.transaction('rw', database.quizzes, async () => {
    const saved = await database.quizzes.get(ask.slide);
    const unit = edUnit(courseId);
    const { quiz, isBelieved } = quizToKeep(unit, ask, found, saved, at);
    await database.quizzes.put(quiz);
    return isBelieved;
  });
}

/** The same for what was handed in for one code task. */
export function saveTask(
  database: Database,
  courseId: number,
  ask: WorkAsk,
  last: Submission | undefined,
  at: PointInTime,
): Promise<boolean> {
  return database.transaction('rw', database.tasks, async () => {
    const saved = await database.tasks.get(ask.slide);
    const unit = edUnit(courseId);
    const { task, isBelieved } = taskToKeep(unit, ask, last, saved, at);
    await database.tasks.put(task);
    return isBelieved;
  });
}

/**
 * The same as `noteMissed`, for the list of a course, one lesson in it, or one
 * quiz or code task in that.
 */
export function noteMissedOnEd(
  database: Database,
  courseId: number,
  lesson?: number,
  work?: Pick<WorkAsk, 'slide' | 'task'>,
): Promise<void> {
  const unit = edUnit(courseId);
  const { lessons, slides, quizzes, tasks } = database;
  const all = [lessons, slides, quizzes, tasks];
  return database.transaction('rw', all, async () => {
    if (work?.task !== undefined) {
      const none: SavedTask = { id: work.slide, unit };
      await tasks.put(missOnce((await tasks.get(work.slide)) ?? none));
      return;
    }
    if (work) {
      const none: SavedQuiz = { id: work.slide, unit, questions: [] };
      await quizzes.put(missOnce((await quizzes.get(work.slide)) ?? none));
      return;
    }
    if (lesson === undefined) {
      const none: LessonList = { id: unit, modules: [], lessons: [] };
      await lessons.put(missOnce((await lessons.get(unit)) ?? none));
      return;
    }
    const none: SavedSlides = { id: lesson, unit, slides: [] };
    await slides.put(missOnce((await slides.get(lesson)) ?? none));
  });
}
