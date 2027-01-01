import { BELIEVE_EMPTY } from './jobs';
import type { PointInTime } from './time';
import type { SortedUnit, UnitKey } from './units';

/**
 * The marks of a unit (P-23). What always holds:
 * - A grade page that was not read changes nothing that is saved, and is never
 *   the same as "no grades" (P-21).
 * - A mark that is not in points is shown as Moodle writes it and is part of no
 *   sum.
 * - Every item belongs to exactly one part, and a part has one percentage
 *   (P-34).
 * - Only percentages that the student saved count, and only when every part has
 *   one. What a name says is at most filled in (P-35).
 * - A mark that is in no sum never makes the others count more.
 * - Only Moodle's own "Graded on" makes a mark new, and no time is made up for
 *   one without it. That time belongs to one mark: another mark needs its own
 *   (P-13, D-12).
 * - Moodle's own totals, a rank, an average and whoever graded are not kept.
 */

/** One line of Moodle's grade page. */
export type GradeItem = Readonly<{
  /** Moodle's number of the line, the same in every sync. */
  id: number;
  name: string;
  /** Moodle's name of the kind: assign, quiz, scorm… Missing: no activity. */
  module?: string;
  /** The number of its page on Moodle. */
  cmid?: number;
  /** The teacher's group that it stands in directly. */
  group?: Readonly<{ id: number; name: string }>;
  /** As Moodle writes it. Missing: not marked. */
  mark?: string;
  /** The same in points. Missing for a word, such as "Satisfactory". */
  points?: number;
  /** The highest mark. */
  max?: number;
  /** What the teacher wrote, cleaned only where it is shown. */
  feedback?: string;
}>;

/** All lines, or that Moodle has no grade page for the student in this unit. */
export type GradesFound = readonly GradeItem[] | 'noPage';

/** What is known of the grades of one unit. */
export type SavedGrades = Readonly<{
  id: UnitKey;
  /** When `items` was read. Missing before the first time. */
  readAt?: PointInTime;
  items: readonly GradeItem[];
  noPage?: true;
  /** The last sync could not read the page, so `items` is from before. */
  unread?: true;
  /** Since when the page lists nothing, although it had items. */
  emptySince?: PointInTime;
}>;

/** What to save after a sync. Without `found` the page was not read. */
export function gradesToKeep(
  id: UnitKey,
  found: GradesFound | undefined,
  saved: SavedGrades | undefined,
  at: PointInTime,
): SavedGrades {
  const before: SavedGrades = { id, items: [], ...saved, unread: true };
  if (!found) return before;
  const items = found === 'noPage' ? [] : found;
  if (items.length === 0 && before.items.length > 0) {
    // Marks are not taken away in silence: a page that is gone stays unread.
    if (found === 'noPage') return before;
    const emptySince = before.emptySince ?? at;
    if (at - emptySince < BELIEVE_EMPTY) return { ...before, emptySince };
  }
  return { id, readAt: at, items, ...(found === 'noPage' && { noPage: true }) };
}

/** The percentages in a name, such as 20 in "Essay (20%)" (P-34). */
const percentagesIn = (name: string) =>
  [...name.matchAll(/(?<![\d.,])(\d+(?:\.\d+)?) ?%/g)].map(([, n]) =>
    Number(n),
  );

/** What has one percentage in the unit: one item, or several together. */
export type GradePart = Readonly<{
  /** The same in every sync, also when its first item is joined by others. */
  id: string;
  /** The teacher's group, or what the items are. */
  name:
    | Readonly<{ group: string }>
    | Readonly<{ kind: 'quizzes' | 'attendance' | 'other' }>
    | undefined;
  items: readonly [GradeItem, ...GradeItem[]];
}>;

/** The first line that fits counts (P-34). */
function placeOf(item: GradeItem): Pick<GradePart, 'id' | 'name'> {
  const alone = { id: `item:${item.id}`, name: undefined };
  if (percentagesIn(item.name).length === 1) return alone;
  if (item.group)
    return { id: `group:${item.group.id}`, name: { group: item.group.name } };
  if (item.module === 'assign') return alone;
  const kind =
    item.module === 'quiz'
      ? 'quizzes'
      : item.module === 'attendance'
        ? 'attendance'
        : 'other';
  return { id: kind, name: { kind } };
}

/** What the student saved of one part, and which items stood in it then. */
export type SavedPart = Readonly<{
  id: string;
  name?: GradePart['name'];
  items: readonly number[];
  percent: number;
}>;
/** The percentages that the student saved for one unit. No sync writes them. */
export type SavedWorth = Readonly<{ id: UnitKey; parts: readonly SavedPart[] }>;

/**
 * The parts of a unit, each where its first item stands on Moodle's page. Once
 * percentages are saved, an item stays in its part whatever its name becomes,
 * and only a new one is sorted (P-34).
 */
export function partsOf(
  items: readonly GradeItem[],
  worth?: SavedWorth,
): GradePart[] {
  const stays = new Map(
    (worth?.parts ?? []).flatMap((part) =>
      part.items.map((item) => [item, part] as const),
    ),
  );
  const parts = new Map<string, GradePart>();
  for (const item of items) {
    const { id, name } = stays.get(item.id) ?? placeOf(item);
    const part = parts.get(id);
    parts.set(id, { id, name, items: part ? [...part.items, item] : [item] });
  }
  return [...parts.values()];
}

/** What can be summed up: a mark in points, out of a highest mark above 0. */
const isInPoints = (
  item: GradeItem,
): item is GradeItem & Readonly<{ points: number; max: number }> =>
  item.points !== undefined && item.max !== undefined && item.max > 0;

/** "62 / 80": what the marked items have together, and could have (P-23). */
export function sumOf(
  items: readonly GradeItem[],
): Readonly<{ marked: number; points?: number; max?: number }> {
  const marked = items.filter(({ mark }) => mark !== undefined).length;
  const counted = items.filter(isInPoints);
  if (marked === 0 || counted.length === 0) return { marked };
  const add = (key: 'points' | 'max') =>
    counted.reduce((sum, item) => sum + item[key], 0);
  return { marked, points: add('points'), max: add('max') };
}

/** What the name of a part says it is worth, for the student to check (P-35). */
export function percentInName({ items }: GradePart): number | undefined {
  const [found, ...more] = percentagesIn(items[0].name);
  return found !== undefined && more.length === 0 && found > 0 && found <= 100
    ? found
    : undefined;
}

/** What the student typed for one part. */
export type PartWorth = Readonly<{ part: string; percent: number }>;
/** Without the small errors that come from adding numbers like 33.3. */
export const sumOfPercents = (percents: readonly number[]) =>
  Math.round(percents.reduce((sum, one) => sum + one, 0) * 1e6) / 1e6;
const isPercent = (value: number) => value >= 0 && value <= 100;
/** Each is from 0 to 100, and together they are no more than 100. */
export const mayBeSaved = (percents: readonly number[]) =>
  percents.every(isPercent) && isPercent(sumOfPercents(percents));

/** A percentage as the student typed it. Empty is 0, and else no guess. */
export function readPercent(typed: string): number | undefined {
  const text = typed.trim().replace(/ ?%$/, '').replace(',', '.');
  if (text === '') return 0;
  const value = /^\d{1,3}(\.\d{1,4})?$/.test(text) ? Number(text) : Number.NaN;
  return isPercent(value) ? value : undefined;
}

/**
 * What to save when the student pressed "Save". The parts are made anew from
 * the names as they are now. One that the student did not see has no
 * percentage, so that the total waits for it.
 */
export function worthToSave(
  id: UnitKey,
  items: readonly GradeItem[],
  given: readonly PartWorth[],
): SavedWorth {
  const percents = new Map(given.map(({ part, percent }) => [part, percent]));
  return {
    id,
    parts: partsOf(items).flatMap((part) => {
      const percent = percents.get(part.id);
      return percent === undefined
        ? []
        : {
            id: part.id,
            ...(part.name ? { name: part.name } : {}),
            items: part.items.map((item) => item.id),
            percent,
          };
    }),
  };
}

/** What an item or a part is worth in the unit, and the points it brings. */
export type Worth = Readonly<{ worth?: number; brings?: number }>;
export type Total = Readonly<{
  /** By the part; missing where the student gave no percentage. */
  parts: ReadonlyMap<string, Worth>;
  /** By the item. Inside a part each counts by its highest mark. */
  items: ReadonlyMap<number, Worth>;
  /** What all percentages add up to. */
  sum: number;
  /** Some part has no percentage, so there is no total yet. */
  isPartly: boolean;
  /** The total so far, and how much of the unit is marked. */
  points: number;
  marked: number;
  /** How many marks are in no sum, though their part is worth something. */
  leftOut: number;
}>;

/** The course total so far (P-23 rule 2). */
export function totalOf(
  parts: readonly GradePart[],
  { parts: saved }: SavedWorth,
): Total {
  const percents = new Map(saved.map(({ id, percent }) => [id, percent]));
  const ofParts = new Map<string, Worth>();
  const ofItems = new Map<number, Worth>();
  let points = 0;
  let marked = 0;
  let leftOut = 0;
  for (const part of parts) {
    const percent = percents.get(part.id);
    if (percent === undefined) continue;
    const whole = part.items.reduce((sum, { max = 0 }) => sum + max, 0);
    let brings: number | undefined;
    for (const item of part.items) {
      const worth = whole > 0 ? (percent * (item.max ?? 0)) / whole : undefined;
      if (item.mark !== undefined && isInPoints(item) && worth !== undefined) {
        const own = (worth * item.points) / item.max;
        brings = (brings ?? 0) + own;
        marked += worth;
        ofItems.set(item.id, { worth, brings: own });
        continue;
      }
      if (item.mark !== undefined && percent > 0) leftOut += 1;
      if (worth !== undefined && item.max) ofItems.set(item.id, { worth });
    }
    points += brings ?? 0;
    ofParts.set(part.id, {
      worth: percent,
      ...(brings === undefined ? {} : { brings }),
    });
  }
  return {
    parts: ofParts,
    items: ofItems,
    sum: sumOfPercents([...ofParts.values()].map(({ worth = 0 }) => worth)),
    isPartly: ofParts.size < parts.length,
    points,
    marked,
    leftOut,
  };
}

/** When an assignment was graded, as its own page on Moodle says (D-12). */
export type SavedGraded = Readonly<{
  id: `moodle:${number}`;
  /** The mark that was there then. */
  mark: string;
  /** Missing when the page names no time, or none that can be read. */
  at?: PointInTime;
  /** Since when the page itself could not be read. */
  missedSince?: PointInTime;
}>;

const DAY = 24 * 60 * 60 * 1000;

/**
 * The assignments whose page has to be opened for the time: each mark once. A
 * page that could not be read is tried again for a day; after that its mark is
 * new no longer, whatever the page says.
 */
export const timesToRead = (
  items: readonly GradeItem[],
  graded: ReadonlyMap<string, SavedGraded>,
  at: PointInTime,
): SavedGraded['id'][] =>
  items.flatMap(({ module, cmid, mark }) => {
    if (module !== 'assign' || !cmid || mark === undefined) return [];
    const id = `moodle:${cmid}` as const;
    const saved = graded.get(id);
    const isKnown =
      saved?.mark === mark &&
      (saved.missedSince === undefined || at - saved.missedSince >= DAY);
    return isKnown ? [] : id;
  });

/** What to save when the page could not be read. */
export const gradedToMiss = (
  id: SavedGraded['id'],
  mark: string,
  saved: SavedGraded | undefined,
  at: PointInTime,
): SavedGraded => ({
  id,
  mark,
  missedSince: (saved?.mark === mark ? saved.missedSince : undefined) ?? at,
});

/** A mark with the time it was given. */
export type Graded = Readonly<{
  unit: SortedUnit;
  item: GradeItem;
  at: PointInTime;
}>;
/** The marks of a unit whose time is known. */
export const gradedOf = (
  unit: SortedUnit,
  items: readonly GradeItem[],
  graded: ReadonlyMap<string, SavedGraded>,
): Graded[] =>
  items.flatMap((item) => {
    const { at, mark } = graded.get(`moodle:${item.cmid}`) ?? {};
    return at !== undefined && mark === item.mark ? { unit, item, at } : [];
  });

/** Those of the last 24 hours, the newest first (P-13). */
export const newGrades = (graded: readonly Graded[], now: PointInTime) =>
  graded
    .filter(({ at }) => now - at < DAY)
    .toSorted((a, b) => b.at - a.at || a.item.id - b.item.id);
