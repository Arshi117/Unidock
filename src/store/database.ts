import { Dexie } from 'dexie';

/**
 * Opens Unidock's database on this computer and creates it when it is missing.
 *
 * It has no tables yet: each one comes with the task that first fills it. A
 * change to the tables is a new version here, with a step that brings older
 * data along (D-05).
 */
export async function openDatabase(): Promise<Dexie> {
  const database = new Dexie('unidock');
  database.version(1).stores({});
  await database.open();
  return database;
}
