import { itemOf, mayTick } from '../core/deadlines';
import {
  isLessonTicked,
  mayMark,
  mayMarkLesson,
  piecesOf,
} from '../core/material';
import type { PointInTime } from '../core/time';
import type { Database } from './database';
import { readOverview } from './moodle';

/**
 * Marks an item done or takes that back, because the student pressed the button
 * (P-26, P-27, P-30, P-32). The only place that writes a tick, so no sync can mark
 * anything done by itself, and nothing of it is sent anywhere. A deadline and
 * the material of the same item have one tick (P-15).
 */
export function markDone(
  database: Database,
  id: string,
  done: boolean,
  at: PointInTime,
): Promise<void> {
  return database.transaction('rw', database.tables, async () => {
    const { lists, hidden } = await readOverview(database);
    if (hidden) throw new Error('Nothing is shown that could be marked');
    if (!done) return database.ticks.delete(id);
    const rows = Object.values(lists ?? {})
      .flat()
      .filter((row) => itemOf(row) === id);
    if (rows.some((row) => row.progress === 'ticked')) return;
    const lesson = (await database.lessons.toArray())
      .flatMap(({ lessons }) => lessons)
      .find((one) => `ed:${one.id}` === id);
    if (rows.some((row) => mayTick(row, at))) {
      // It stands in Deadlines, which has the button.
    } else if (lesson) {
      // With a date, Ed says itself whether it is done (P-32).
      if (!mayMarkLesson(lesson))
        throw new Error('Only Ed can say that this is done');
      if (isLessonTicked(lesson, await database.ticks.get(id))) return;
    } else {
      const sections = (await database.material.toArray()).flatMap(
        (material) => material.sections,
      );
      const pieces = piecesOf(sections).filter((piece) => piece.id === id);
      // Of all else Moodle says itself whether it is done (P-15).
      if (!pieces.some(mayMark))
        throw new Error('Only Moodle can say that this is done');
      if (await database.ticks.get(id)) return;
    }
    await database.ticks.put({ id, at });
  });
}
