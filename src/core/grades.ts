import { BELIEVE_EMPTY } from './jobs';
import type { PointInTime } from './time';
import type { UnitKey } from './units';

/**
 * The marks of a unit (P-23). What always holds:
 * - A grade page that was not read changes nothing that is saved, and is never
 *   the same as "no grades" (P-21).
 * - A mark that is not in points is shown as Moodle writes it and is part of no
 *   sum.
 * - Every item belongs to exactly one part, and a part has one percentage
 *   (P-34).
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

/** The parts of a unit, each where its first item stands on Moodle's page. */
export function partsOf(items: readonly GradeItem[]): GradePart[] {
  const parts = new Map<string, GradePart>();
  for (const item of items) {
    const { id, name } = placeOf(item);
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
