import {
  gradedToMiss,
  gradesToKeep,
  mayBeSaved,
  type PartWorth,
  type SavedGraded,
  timesToRead,
  worthToSave,
} from '../core/grades';
import type { UnitGrades } from '../core/jobs';
import type { PointInTime } from '../core/time';
import { moodleUnit, type UnitKey } from '../core/units';
import { type Database, edState, siteState } from './database';

/** Part of the one step that ends a sync, for every unit it asked about. */
export async function saveGrades(
  { grades }: Database,
  found: readonly UnitGrades[],
  at: PointInTime,
): Promise<void> {
  for (const { unitId, found: now } of found) {
    const id = moodleUnit(unitId);
    await grades.put(gradesToKeep(id, now, await grades.get(id), at));
  }
}

/**
 * Keeps what the parts of a unit are worth, because the student pressed "Save"
 * (A-20). The only place that writes it, so no sync can change a percentage,
 * and nothing of it is sent anywhere.
 */
export function saveWorth(
  database: Database,
  unit: UnitKey,
  parts: readonly PartWorth[],
): Promise<void> {
  const { grades, worths, sites } = database;
  return database.transaction('rw', [grades, worths, sites], async () => {
    const [moodle, ed] = [await siteState(database), await edState(database)];
    if (moodle.otherAccount || ed.otherAccount)
      throw new Error('Nothing is shown that could be changed');
    if (!mayBeSaved(parts.map(({ percent }) => percent)))
      throw new Error('These percentages cannot stand together');
    const { items = [] } = (await grades.get(unit)) ?? {};
    if (items.length === 0) throw new Error('This unit has no grades');
    await worths.put(worthToSave(unit, items, parts));
  });
}

/** What is known of the times of marks, by the assignment. */
export const readGraded = async ({ graded }: Database) =>
  new Map((await graded.toArray()).map((one) => [one.id as string, one]));

/** The assignments of a unit whose page has to say when they were graded. */
export async function readTimesAsked(
  database: Database,
  unitId: number,
  at: PointInTime,
): Promise<SavedGraded['id'][]> {
  const { items = [] } = (await database.grades.get(moodleUnit(unitId))) ?? {};
  return timesToRead(items, await readGraded(database), at);
}

/**
 * Keeps the time for the mark that is there now, or that the page could not be
 * read (`found` is missing).
 */
export function saveGraded(
  database: Database,
  unitId: number,
  id: SavedGraded['id'],
  found: Readonly<{ at?: PointInTime }> | undefined,
  at: PointInTime,
): Promise<void> {
  const { grades, graded } = database;
  return database.transaction('rw', [grades, graded], async () => {
    const { items = [] } = (await grades.get(moodleUnit(unitId))) ?? {};
    const mark = items.find(({ cmid }) => `moodle:${cmid}` === id)?.mark;
    if (mark === undefined) return;
    await graded.put(
      found
        ? { id, mark, ...found }
        : gradedToMiss(id, mark, await graded.get(id), at),
    );
  });
}
