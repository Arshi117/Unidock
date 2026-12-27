import type { PointInTime } from '../core/time';
import type { Group, UnitKey } from '../core/units';
import { moodleUnit } from '../core/units';
import type { Database } from './database';

/**
 * Moves a unit, because the student pressed the button (A-15). The only place
 * that writes a move, so no sync can sort a unit by itself (P-18).
 */
export function moveUnit(
  database: Database,
  id: UnitKey,
  to: Group,
  at: PointInTime,
): Promise<void> {
  const { units, moves } = database;
  return database.transaction('rw', [units, moves], async () => {
    const unit = await units.filter((one) => moodleUnit(one.id) === id).first();
    // Pages without a unit code are no units (P-03).
    if (!unit?.code) throw new Error('This is no unit that can be moved');
    const now = (await moves.get(id))?.to ?? 'semester';
    if (now !== to) await moves.put({ id, to, at });
  });
}
