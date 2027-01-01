import { type Echo360, sectionIn } from '../connectors/echo360';
import { toolAddress } from '../connectors/gate';
import type { Session } from '../connectors/moodle';
import type { Piece } from '../core/material';
import type { Reason, SyncOutcome } from '../core/reading';
import { pointInTime } from '../core/time';
import { type SavedTool, toolsIn } from '../core/videos';
import { readShelf } from '../store/material';
import { checkAccount } from '../store/moodle';
import { findTool, noteTry, saveLectures, saveTool } from '../store/videos';
import { LOOK_EVERY, type RenewParts, TAB_LASTS } from './renew';
import type { SyncParts } from './run';

export type RecordingParts = SyncParts &
  Pick<RenewParts, 'openBehind' | 'pause'> &
  Readonly<{
    echo: Echo360;
    /** The links whose sign-in led nowhere, until the browser is closed. */
    failed: Readonly<{
      has: (link: Piece['id']) => Promise<boolean>;
      add: (link: Piece['id']) => Promise<void>;
      remove: (link: Piece['id']) => Promise<void>;
    }>;
  }>;

/**
 * Reads the lectures of one unit, because the student opened its videos. First
 * Moodle says which of the unit's tools is Echo360; no other is ever opened.
 * `again` is the student's press on "Try again": then nothing that was known or
 * has failed before keeps it from trying.
 *
 * Each step is saved by itself, so one that fails leaves those before it.
 */
export async function readRecordings(
  parts: RecordingParts,
  unitId: number,
  again = false,
): Promise<SyncOutcome> {
  const { moodle, database, online } = parts;
  const shelf = await readShelf(database, unitId);
  const links = toolsIn(shelf?.sections ?? []);
  if (links.length === 0) return 'done';
  if (!online()) return 'offline';
  const session = await moodle.whoIsSignedIn();
  if (!session.ok) return session.reason;
  if (!(await checkAccount(database, session.value.accountId)))
    return 'otherAccount';

  let outcome: SyncOutcome = 'done';
  const tools: SavedTool[] = [];
  for (const { id } of links) {
    const saved = again ? undefined : await findTool(database, id);
    const tool = saved ?? (await findOut(parts, session.value, unitId, id));
    if (typeof tool !== 'string') tools.push(tool);
    else if (stopsAll(tool)) return tool;
    else outcome = tool;
  }
  for (const tool of tools) {
    if (!tool.isEcho) continue;
    const ended = await readList(parts, tool, again);
    await noteTry(database, tool.id, ended, clock(parts));
    if (ended !== 'done') outcome = ended;
    if (ended === 'tooMany') break;
  }
  return outcome;
}

const clock = ({ now }: SyncParts) => pointInTime(now().getTime());

/** Reasons that hold for the whole of Moodle, not for one tool. */
const stopsAll = (reason: Reason) =>
  reason === 'signedOut' || reason === 'unreachable' || reason === 'tooMany';

async function findOut(
  { moodle, database }: RecordingParts,
  session: Session,
  unitId: number,
  id: Piece['id'],
): Promise<SavedTool | Reason> {
  const isEcho = await moodle.isEcho(session, unitId, id);
  return isEcho.ok
    ? saveTool(database, unitId, id, isEcho.value)
    : isEcho.reason;
}

/** A sign-in may help against these. Against others only the student's press. */
const needsSignIn = (reason: Reason) =>
  reason === 'signedOut' || reason === 'notAllowed';

/** Reads one list, after a sign-in through Moodle where that is needed. */
async function readList(
  parts: RecordingParts,
  tool: SavedTool,
  again: boolean,
): Promise<SyncOutcome> {
  const { echo, database, failed, online } = parts;
  let { section } = tool;
  let found = section ? await echo.lectures(section) : undefined;
  if (
    !found ||
    (!found.ok &&
      (needsSignIn(found.reason) || (again && found.reason !== 'tooMany')))
  ) {
    section = await signIn(parts, tool.id, again);
    if (section) found = await echo.lectures(section);
  }
  if (!found || !section) return online() ? 'signedOut' : 'offline';
  if (!found.ok) return found.reason;
  await failed.remove(tool.id);
  return (await saveLectures(
    database,
    tool,
    section,
    found.value,
    clock(parts),
  ))
    ? 'done'
    : 'changed';
}

/**
 * Opens the link behind, as the student's own press on Moodle does, and waits
 * until it has led to the list, whose number is then known. The try counts as
 * failed until that list was read, so if the browser stops this program in
 * between, no second tab comes by itself.
 */
async function signIn(
  { openBehind, pause, failed }: RecordingParts,
  link: Piece['id'],
  again: boolean,
): Promise<string | undefined> {
  if (!again && (await failed.has(link))) return undefined;
  const tab = await openBehind(
    toolAddress(Number(link.slice('moodle:'.length))),
  );
  // No window: that was no try.
  if (!tab) return undefined;
  await failed.add(link);
  try {
    for (let waited = 0; waited < TAB_LASTS; waited += LOOK_EVERY) {
      await pause(LOOK_EVERY);
      const section = sectionIn(await tab.address());
      if (section) return section;
    }
    return undefined;
  } finally {
    await tab.close();
  }
}
