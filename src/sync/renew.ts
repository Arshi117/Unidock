import { signInEnds } from '../connectors/ed';
import { isRunningOut, mayRenew } from '../core/schedule';
import { pointInTime } from '../core/time';
import type { Database } from '../store/database';
import { noteRenewal, readEdState } from '../store/ed';
import { ED_START } from '../university/monash';

/**
 * Opens an address in a tab behind the one the student looks at, never in
 * front. Undefined when there is no window it could stand in. The only way to
 * a tab in a sync; tests give it a pretend one.
 */
export type OpenBehind = (address: string) => Promise<TabBehind | undefined>;
export type TabBehind = Readonly<{
  /**
   * Where it is now. Undefined once it is closed, and on a site that Unidock
   * may not read, such as Monash's sign-in page.
   */
  address: () => Promise<string | undefined>;
  /** Closes it, unless the student has looked at it: then it is theirs. */
  close: () => Promise<void>;
}>;

export type RenewParts = Readonly<{
  database: Database;
  signIn: Readonly<{ read: () => Promise<string | undefined> }>;
  openBehind: OpenBehind;
  /** Lets this much time pass. */
  pause: (milliseconds: number) => Promise<void>;
  now: () => Date;
  online: () => boolean;
}>;

/** The tab stays no longer than this (D-09). */
export const TAB_LASTS = 20_000;
export const LOOK_EVERY = 500;

/**
 * Opens Ed once behind, when the limits allow it. Ed's own page then renews the
 * sign-in it keeps, or connects Ed for the first time; the script there hands
 * it over (D-06). Whether it came is read from the sign-in alone.
 *
 * The try is saved as failed before the tab opens, and stands so until Ed has
 * been read with a lasting sign-in. So if the browser stops this program in
 * between, no second tab comes by itself.
 */
export async function renewEd(
  { database, signIn, openBehind, pause, now, online }: RenewParts,
  { opened, refused }: Readonly<{ opened: boolean; refused?: string }>,
): Promise<void> {
  const clock = () => pointInTime(now().getTime());
  const at = clock();
  const { renewal: before } = await readEdState(database);
  if (!online() || !mayRenew(before, at, opened)) return;
  await noteRenewal(database, { at, failed: true });
  const tab = await openBehind(ED_START);
  // No window: that was no try.
  if (!tab) return noteRenewal(database, before);
  try {
    for (let waited = 0; waited < TAB_LASTS; waited += LOOK_EVERY) {
      await pause(LOOK_EVERY);
      const token = await signIn.read();
      if (!token || token === refused) continue;
      // Ed's page may first show the old one, and renew it a moment later.
      if (!isRunningOut(signInEnds(token), clock())) return;
    }
  } finally {
    await tab.close();
  }
}
