import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { createEcho360 } from '../connectors/echo360';
import { createEd } from '../connectors/ed';
import { createFileGate, createGate } from '../connectors/gate';
import { createMoodle } from '../connectors/moodle';
import {
  type Command,
  type EdSignIn,
  fileAsked,
  type OpenedFile,
  readCommand,
  readEdSignIn,
  slideAsked,
} from '../core/commands';
import type { SyncOutcome } from '../core/reading';
import {
  isDue,
  isRunning,
  MINUTES_BETWEEN_SYNCS,
  onIcon,
} from '../core/schedule';
import { pointInTime } from '../core/time';
import type { UnitKey } from '../core/units';
import { badgeTitle, texts } from '../pages/texts';
import { readAnnouncements } from '../store/announcements';
import { openDatabase } from '../store/database';
import { moveAnyUnit, readEdState, readEdSyncState } from '../store/ed';
import { saveWorth } from '../store/grades';
import { findSites, readEdShelf, readShelf } from '../store/material';
import {
  checkAccount,
  dropRun,
  readOverview,
  readSyncState,
} from '../store/moodle';
import { changeSetting, readSavedSettings } from '../store/settings';
import { markDone } from '../store/ticks';
import { type RecordingParts, readRecordings } from '../sync/recordings';
import type { OpenBehind } from '../sync/renew';
import {
  type EdSignInKeeper,
  readItem,
  readLesson,
  sync,
  syncEd,
  syncEdUnit,
  syncUnit,
} from '../sync/run';
import { ECHO_ORIGIN, ED_ORIGIN, MOODLE_ORIGIN } from '../university/monash';

/** Every half hour (P-04). */
const REGULAR = 'sync';
/** Goes on with a sync when the browser stopped this program in the middle. */
const GO_ON = 'go on';

/** The name of the sign-in to Ed in the extension's own storage. */
const ED_TOKEN = 'edToken';

/** Under this name the open tabs behind are noted until the browser ends. */
const BEHIND = 'tabsBehind';
/** The sites on which such a tab may stand when it is closed again. */
const LEFT_BEHIND = [ED_ORIGIN, ECHO_ORIGIN, MOODLE_ORIGIN];

/** The links to recordings that could not sign in, until the browser ends. */
const NO_SIGN_IN = 'echoFailed';

const now = () => pointInTime(Date.now());
const pause = (milliseconds: number) =>
  new Promise<void>((over) => setTimeout(over, milliseconds));

/**
 * Whether the content policy kept back the request for this address, which a
 * site may have sent on. The browser says so in an event of its own, around
 * the time at which the request fails.
 */
const keptBack = new Set<string>();
const wasRefused = async (address: string) => {
  for (let tries = 0; tries < 10; tries += 1) {
    if (keptBack.delete(address)) return true;
    await new Promise((over) => setTimeout(over, 50));
  }
  return false;
};

/** Waits for all, also when one fails, and then fails as well. */
async function all(...tasks: Promise<unknown>[]) {
  for (const ended of await Promise.allSettled(tasks))
    if (ended.status === 'rejected') throw ended.reason;
}

// The browser starts this program for an event and stops it when idle (D-08),
// so listeners are set at once, before anything that waits.
export default defineBackground(() => {
  const send: typeof fetch = (...request) => fetch(...request);
  const stillHere = () => void browser.runtime.getPlatformInfo();
  const gate = createGate(send, stillHere);
  const fileGate = createFileGate(send, stillHere, wasRefused);
  const moodle = createMoodle(gate);
  const ed = createEd(gate);
  const echo = createEcho360(gate);
  // A failure lands in the browser's error list for Unidock; the page tells
  // the student.
  const database = openDatabase();

  // The script on Ed's site must not read this storage, so nothing is put into
  // it before it is closed to such scripts (D-06).
  const storage = browser.storage.local;
  const closed = storage.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  const signIn: EdSignInKeeper = {
    read: async () => {
      const { [ED_TOKEN]: token } = await storage.get(ED_TOKEN);
      return typeof token === 'string' ? token : undefined;
    },
    forget: async (token) => {
      if ((await signIn.read()) === token) await storage.remove(ED_TOKEN);
    },
  };
  closed.catch(() => {});

  const session = browser.storage.session;
  /** The tabs that Unidock opened behind, while they are open. */
  const behind = new Set<number>();
  const noteBehind = () => session.set({ [BEHIND]: [...behind] });
  const closeBehind = async (id: number) => {
    const tab = await browser.tabs.get(id).catch(() => undefined);
    // Its number may be that of another tab by now. The browser shows the
    // address only of sites that Unidock may read.
    const { active, url } = tab ?? {};
    if (active || !url || !LEFT_BEHIND.includes(new URL(url).origin)) return;
    await browser.tabs.remove(id).catch(() => {});
  };
  // The browser stopped this program while some were open.
  const tidied = session.get(BEHIND).then(async ({ [BEHIND]: left }) => {
    if (!Array.isArray(left)) return;
    for (const id of left) if (typeof id === 'number') await closeBehind(id);
    await session.remove(BEHIND);
  });
  tidied.catch(() => {});

  const openBehind: OpenBehind = async (url) => {
    await tidied.catch(() => {});
    const windows = await browser.windows.getAll({ windowTypes: ['normal'] });
    const open = windows.filter(({ incognito }) => !incognito);
    const windowId = (open.find(({ focused }) => focused) ?? open[0])?.id;
    if (windowId === undefined) return undefined;
    const tab = await browser.tabs
      .create({ url, windowId, active: false })
      .catch(() => undefined);
    const id = tab?.id;
    if (id === undefined) return undefined;
    behind.add(id);
    // Once the student has looked at it, it is theirs.
    const look = ({ tabId }: { tabId: number }) => {
      if (tabId === id) behind.delete(id);
    };
    browser.tabs.onActivated.addListener(look);
    await noteBehind();
    return {
      address: async () =>
        (await browser.tabs.get(id).catch(() => undefined))?.url,
      close: async () => {
        browser.tabs.onActivated.removeListener(look);
        if (behind.delete(id)) await closeBehind(id);
        await noteBehind();
      },
    };
  };

  const showBadge = async () => {
    const saved = await database;
    const known = onIcon(
      await readOverview(saved),
      await readAnnouncements(saved),
      now(),
    );
    const count = known && known.due + known.unread;
    const text =
      count === undefined
        ? '?'
        : count === 0
          ? ''
          : count > 99
            ? '99+'
            : String(count);
    const { language } = await readSavedSettings(saved);
    await browser.action.setBadgeText({ text });
    await browser.action.setTitle({
      title: badgeTitle(texts[language], known),
    });
  };

  const run = async (): Promise<SyncOutcome | 'paused'> => {
    // Set before the first job and removed after the last, so that a sync goes
    // on however early the browser stops this program.
    await browser.alarms.create(GO_ON, { periodInMinutes: 1 });
    let outcome: SyncOutcome | 'paused' | undefined;
    try {
      outcome = await sync({
        moodle,
        database: await database,
        now: () => new Date(),
        online: () => navigator.onLine,
      });
      return outcome;
    } catch (fault) {
      // Not tried again every minute; the next regular sync starts afresh.
      await dropRun(await database).catch(() => {});
      throw fault;
    } finally {
      if (outcome !== 'paused') await browser.alarms.clear(GO_ON);
      await showBadge();
    }
  };

  // Only one sync at a time: whoever asks meanwhile waits for the one that
  // runs. The lock holds for the whole browser, this variable only for us.
  let running: Promise<SyncOutcome | 'paused'> | undefined;
  const syncNow = () => {
    running ??= navigator.locks.request('sync', run).finally(() => {
      running = undefined;
    });
    return running;
  };
  const syncIfDue = async () => {
    if (running || isDue(await readSyncState(await database), now()))
      await syncNow();
  };

  // Ed has its own, so that neither site waits for the other (G-03).
  let readingEd: Promise<SyncOutcome> | undefined;
  /** It waits for a sign-in, and reads whichever is there then. */
  let renewing = false;
  const readEd = async (opened: boolean) => {
    const outcome = await syncEd({
      ed,
      signIn,
      opened,
      openBehind: async (address) => {
        // Before the script in the tab can say anything.
        renewing = true;
        const tab = await openBehind(address);
        if (!tab) {
          renewing = false;
          return undefined;
        }
        return {
          ...tab,
          close: async () => {
            renewing = false;
            await tab.close();
          },
        };
      },
      pause,
      moodle,
      database: await database,
      now: () => new Date(),
      online: () => navigator.onLine,
    });
    // Another account hides the deadlines too.
    await showBadge();
    return outcome;
  };
  const syncEdNow = (opened = false) => {
    readingEd ??= navigator.locks
      .request('sync ed', () => readEd(opened))
      .finally(() => {
        readingEd = undefined;
      });
    return readingEd;
  };
  const syncEdIfDue = async (opened: boolean) => {
    if (readingEd || isDue(await readEdSyncState(await database), now()))
      await syncEdNow(opened);
  };
  const syncBothIfDue = (opened = false) =>
    all(syncIfDue(), syncEdIfDue(opened));

  /** One completed unit alone. It waits for a sync that is under way. */
  const syncUnitNow = async (unit: UnitKey) => {
    const parts = {
      moodle,
      database: await database,
      now: () => new Date(),
      online: () => navigator.onLine,
    };
    const { unitId, courseId } = await findSites(parts.database, unit);
    const outcomes = await Promise.all([
      unitId === undefined
        ? 'done'
        : navigator.locks.request('sync', () => syncUnit(parts, unitId)),
      courseId === undefined
        ? 'done'
        : navigator.locks.request('sync ed', () =>
            syncEdUnit({ ...parts, ed, signIn }, courseId),
          ),
    ]);
    // Another account hides the deadlines too.
    await showBadge();
    if (outcomes.some((outcome) => outcome !== 'done'))
      throw new Error(`The unit was not read: ${outcomes.join(', ')}`);
  };

  /**
   * One text that the student opened. It does not wait for a sync that is under
   * way, which may take minutes: it saves one record in one step.
   */
  const readItemNow = async (unit: UnitKey, item: string) => {
    const saved = await database;
    const { unitId } = await findSites(saved, unit);
    if (unitId === undefined) throw new Error('This unit is not on Moodle');
    const outcome = await readItem(
      {
        moodle,
        database: saved,
        now: () => new Date(),
        online: () => navigator.onLine,
      },
      unitId,
      item,
    );
    if (outcome !== 'done') throw new Error(`Not read: ${outcome}`);
  };

  /** One file that the student opened. Nothing of it is saved (D-22). */
  const openFile = async ({
    unit,
    item,
    link,
  }: Extract<Command, { type: 'openFile' }>): Promise<OpenedFile> => {
    const saved = await database;
    const { unitId } = await findSites(saved, unit);
    const shelf =
      unitId === undefined ? undefined : await readShelf(saved, unitId);
    const asked = shelf && fileAsked(shelf, item, link);
    if (!asked) throw new Error('This is no file that can be opened');
    if (!navigator.onLine) return { kind: 'unreachable' };
    const session = await moodle.whoIsSignedIn();
    if (!session.ok)
      return {
        kind: session.reason === 'signedOut' ? 'signedOut' : 'unreachable',
      };
    if (!(await checkAccount(saved, session.value.accountId))) {
      // Its page hides all that is saved.
      await showBadge();
      return { kind: 'refused' };
    }
    return fileGate(asked);
  };

  const failedSignIns = async () => {
    const { [NO_SIGN_IN]: links } = await session.get(NO_SIGN_IN);
    return new Set<unknown>(Array.isArray(links) ? links : []);
  };
  const failed: RecordingParts['failed'] = {
    has: async (link) => (await failedSignIns()).has(link),
    add: async (link) =>
      session.set({ [NO_SIGN_IN]: [...(await failedSignIns()).add(link)] }),
    remove: async (link) => {
      const links = await failedSignIns();
      if (links.delete(link)) await session.set({ [NO_SIGN_IN]: [...links] });
    },
  };
  /** The lectures of a unit whose videos the student opened (P-09). */
  const readRecordingsNow = async (unit: UnitKey, again: boolean) => {
    const saved = await database;
    const { unitId } = await findSites(saved, unit);
    // Only Moodle leads to recordings.
    if (unitId === undefined) return;
    // One after another, so that two pages do not open two tabs.
    const outcome = await navigator.locks.request('recordings', () =>
      readRecordings(
        {
          moodle,
          echo,
          database: saved,
          openBehind,
          pause,
          failed,
          now: () => new Date(),
          online: () => navigator.onLine,
        },
        unitId,
        again,
      ),
    );
    // Another account hides the deadlines too.
    await showBadge();
    if (outcome !== 'done') throw new Error(`Not read: ${outcome}`);
  };

  /** The same as `readItemNow` for a lesson on Ed. */
  const readLessonNow = async (unit: UnitKey, lesson: number) => {
    const saved = await database;
    const { courseId } = await findSites(saved, unit);
    if (courseId === undefined) throw new Error('This unit is not on Ed');
    const outcome = await readLesson(
      {
        ed,
        signIn,
        moodle,
        database: saved,
        now: () => new Date(),
        online: () => navigator.onLine,
      },
      courseId,
      lesson,
    );
    if (outcome !== 'done') throw new Error(`Not read: ${outcome}`);
  };

  /** The same as `openFile` for the PDF of a slide. */
  const openSlide = async ({
    unit,
    lesson,
    slide,
  }: Extract<Command, { type: 'openSlide' }>): Promise<OpenedFile> => {
    const saved = await database;
    const { courseId } = await findSites(saved, unit);
    const shelf =
      courseId === undefined ? undefined : await readEdShelf(saved, courseId);
    const asked = shelf && slideAsked(shelf, lesson, slide);
    if (!asked) throw new Error('This is no file that can be opened');
    if (!navigator.onLine) return { kind: 'unreachable' };
    // Its page hides all that is saved (P-17).
    if ((await readEdState(saved)).otherAccount) return { kind: 'refused' };
    return fileGate(asked);
  };
  /** Gives the page what became of a file. */
  const handOver = (to: string, opened: OpenedFile) => {
    const channel = new BroadcastChannel(to);
    channel.postMessage(opened);
    channel.close();
  };

  /** Ed has a new sign-in, or none any more: look at once who that is. */
  const takeEdSignIn = async ({ token }: EdSignIn) => {
    await closed;
    if (token === ((await signIn.read()) ?? null)) return;
    if (token) await storage.set({ [ED_TOKEN]: token });
    else await storage.remove(ED_TOKEN);
    if (renewing) return;
    // One that is under way began with the old one.
    await readingEd?.catch(() => {});
    await syncEdNow();
  };

  self.addEventListener('securitypolicyviolation', ({ blockedURI }) => {
    keptBack.add(blockedURI);
  });
  browser.alarms.onAlarm.addListener(async ({ name }) => {
    if (name === GO_ON) {
      const state = await readSyncState(await database);
      if (running) return;
      if (isRunning(state, now())) await syncNow();
      else await browser.alarms.clear(GO_ON);
    } else {
      // The number ages even when nothing new can be read.
      await showBadge();
      await syncBothIfDue();
    }
  });
  browser.runtime.onStartup.addListener(() => syncBothIfDue());

  browser.action.onClicked.addListener(async () => {
    await browser.tabs.create({ url: browser.runtime.getURL('/app.html') });
  });

  const obey = async (command: Command) => {
    if (command.type === 'syncNow') await all(syncNow(), syncEdNow());
    else if (command.type === 'syncUnit') await syncUnitNow(command.unit);
    else if (command.type === 'readItem')
      await readItemNow(command.unit, command.item);
    else if (command.type === 'openFile')
      handOver(command.to, await openFile(command));
    else if (command.type === 'readLesson')
      await readLessonNow(command.unit, command.lesson);
    else if (command.type === 'readRecordings')
      await readRecordingsNow(command.unit, command.again ?? false);
    else if (command.type === 'openSlide')
      handOver(command.to, await openSlide(command));
    else if (command.type === 'opened') await syncBothIfDue(true);
    else if (command.type === 'lookedAt') await syncBothIfDue();
    else if (command.type === 'markDone') {
      await markDone(await database, command.item, command.done, now());
      await showBadge();
    } else if (command.type === 'saveWorth') {
      await saveWorth(await database, command.unit, command.parts);
    } else if (command.type === 'changeSetting') {
      await changeSetting(await database, command);
      // Its words follow the language.
      await showBadge();
    } else {
      const { unit, to } = command;
      await moveAnyUnit(await database, unit, to, now());
      await showBadge();
      // The page does not wait for this. A sync that was just ending may have
      // missed the move; then the unit is still due.
      if (to !== 'semester') return;
      // Its lessons have deadlines too (P-32).
      void syncEdIfDue(false);
      if (!unit.startsWith('ed:'))
        void syncNow().then((outcome) => {
          if (outcome === 'done') return syncIfDue();
        });
    }
  };

  browser.runtime.onMessage.addListener((message, sender, answer) => {
    // From a web page only the script on Ed's site is heard, and only with
    // this one message. It gets no answer.
    if (sender.origin === ED_ORIGIN) {
      const found = readEdSignIn(message);
      if (found) void takeEdSignIn(found);
      return;
    }
    if (sender.origin !== location.origin) return;
    const command = readCommand(message);
    if (!command) return;
    obey(command).then(
      () => answer({ ok: true }),
      () => answer({ ok: false }),
    );
    // Keeps the way back to the page open until it is done.
    return true;
  });

  // An update of Unidock or a restart of the browser can remove the alarm.
  const keepAlarm = async () => {
    if (!(await browser.alarms.get(REGULAR)))
      await browser.alarms.create(REGULAR, {
        periodInMinutes: MINUTES_BETWEEN_SYNCS,
      });
  };
  void keepAlarm();
  void browser.action.setBadgeBackgroundColor({ color: '#1d1f24' });
  void browser.action.setBadgeTextColor({ color: '#ffffff' });
  void showBadge();
});
