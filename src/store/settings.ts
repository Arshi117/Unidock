import { liveQuery } from 'dexie';
import {
  readSettings,
  type SettingChange,
  type Settings,
} from '../core/settings';
import type { Database } from './database';

export const readSavedSettings = async (
  database: Database,
): Promise<Settings> => readSettings(await database.settings.toArray());

/**
 * Saves one setting, because the student pressed it (S-09). The only place that
 * writes a setting.
 */
export async function changeSetting(
  database: Database,
  { name, value }: SettingChange,
): Promise<void> {
  await database.settings.put({ id: name, value });
}

/** Calls `show` now and after every change. Gives back how to stop. */
export function watchSettings(
  database: Database,
  show: (settings: Settings) => void,
  fail: (error: unknown) => void,
): () => void {
  const watching = liveQuery(() => readSavedSettings(database)).subscribe(
    show,
    fail,
  );
  return () => watching.unsubscribe();
}
