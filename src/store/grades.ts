import { gradesToKeep } from '../core/grades';
import type { UnitGrades } from '../core/jobs';
import type { PointInTime } from '../core/time';
import { moodleUnit } from '../core/units';
import type { Database } from './database';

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
