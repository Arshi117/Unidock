import type { Piece } from '../core/material';
import type { SyncOutcome } from '../core/reading';
import type { PointInTime } from '../core/time';
import { moodleUnit } from '../core/units';
import {
  type LecturesFound,
  lecturesToKeep,
  type SavedTool,
} from '../core/videos';
import type { Database } from './database';

export const findTool = (
  database: Database,
  id: Piece['id'],
): Promise<SavedTool | undefined> => database.tools.get(id);

/** Keeps where a tool leads. What was saved of its lectures stays. */
export function saveTool(
  database: Database,
  unitId: number,
  id: Piece['id'],
  isEcho: boolean,
): Promise<SavedTool> {
  const { tools } = database;
  return database.transaction('rw', tools, async () => {
    const before = isEcho ? await tools.get(id) : undefined;
    const tool = { ...before, id, unit: moodleUnit(unitId), isEcho };
    await tools.put(tool);
    return tool;
  });
}

/** Saves a list of lectures. False when it is suddenly empty: not believed. */
export function saveLectures(
  database: Database,
  saved: SavedTool,
  section: string,
  found: LecturesFound,
  at: PointInTime,
): Promise<boolean> {
  return database.transaction('rw', database.tools, async () => {
    const before = (await database.tools.get(saved.id)) ?? saved;
    const kept = lecturesToKeep(before, section, found, at);
    await database.tools.put(kept.tool);
    return kept.isBelieved;
  });
}

/** Notes how a visit to Echo360 went, for the side panel and the page. */
export async function noteTry(
  database: Database,
  id: Piece['id'],
  outcome: SyncOutcome,
  at: PointInTime,
): Promise<void> {
  await database.tools.update(id, { lastTry: { at, outcome } });
}
