import { itemOf, mayTick } from '../core/deadlines';
import type { PointInTime } from '../core/time';
import type { Database } from './database';
import { readOverview } from './moodle';

/**
 * Marks an item done or takes that back, because the student pressed the button
 * (P-26, P-27). The only place that writes a tick, so no sync can mark anything done
 * by itself, and nothing of it is sent anywhere.
 */
export function markDone(
  database: Database,
  id: string,
  done: boolean,
  at: PointInTime,
): Promise<void> {
  return database.transaction('rw', database.tables, async () => {
    const { lists } = await readOverview(database);
    if (!lists) throw new Error('Nothing is shown that could be marked');
    if (!done) return database.ticks.delete(id);
    const rows = Object.values(lists)
      .flat()
      .filter((row) => itemOf(row) === id);
    if (rows.some((row) => row.progress === 'ticked')) return;
    // Of all else Moodle says itself whether it is done (P-15).
    if (!rows.some((row) => mayTick(row, at)))
      throw new Error('Only Moodle can say that this is done');
    await database.ticks.put({ id, at });
  });
}
