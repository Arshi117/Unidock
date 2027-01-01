import {
  gradesToKeep,
  mayBeSaved,
  type PartWorth,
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
