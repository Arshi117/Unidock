import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { createEd } from '../connectors/ed';
import { createGate } from '../connectors/gate';
import { createMoodle } from '../connectors/moodle';
import {
  type Command,
  type EdSignIn,
  readCommand,
  readEdSignIn,
} from '../core/commands';
import type { SyncOutcome } from '../core/reading';
import {
  isDue,
  isRunning,
  MINUTES_BETWEEN_SYNCS,
  onIcon,
} from '../core/schedule';
import { pointInTime } from '../core/time';
import { badgeTitle, texts } from '../pages/texts';
import { readAnnouncements } from '../store/announcements';
import { openDatabase } from '../store/database';
import { moveAnyUnit, readEdSyncState } from '../store/ed';
import { dropRun, readOverview, readSyncState } from '../store/moodle';
import { changeSetting, readSavedSettings } from '../store/settings';
import { markDone } from '../store/ticks';
import { type EdSignInKeeper, sync, syncEd } from '../sync/run';
import { ED_ORIGIN } from '../university/monash';

/** Every half hour (P-04). */
const REGULAR = 'sync';
/** Goes on with a sync when the browser stopped this program in the middle. */
const GO_ON = 'go on';

/** The name of the sign-in to Ed in the extension's own storage. */
const ED_TOKEN = 'edToken';

const now = () => pointInTime(Date.now());

/** Waits for all, also when one fails, and then fails as well. */
async function all(...tasks: Promise<unknown>[]) {
  for (const ended of await Promise.allSettled(tasks))
    if (ended.status === 'rejected') throw ended.reason;
}

// The browser starts this program for an event and stops it when idle (D-08),
// so listeners are set at once, before anything that waits.
export default defineBackground(() => {
  const gate = createGate(
    (...request) => fetch(...request),
    () => void browser.runtime.getPlatformInfo(),
  );
  const moodle = createMoodle(gate);
  const ed = createEd(gate);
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
  const readEd = async () => {
    const outcome = await syncEd({
      ed,
      signIn,
      moodle,
      database: await database,
      now: () => new Date(),
      online: () => navigator.onLine,
    });
    // Another account hides the deadlines too.
    await showBadge();
    return outcome;
  };
  const syncEdNow = () => {
    readingEd ??= navigator.locks.request('sync ed', readEd).finally(() => {
      readingEd = undefined;
    });
    return readingEd;
  };
  const syncEdIfDue = async () => {
    if (readingEd || isDue(await readEdSyncState(await database), now()))
      await syncEdNow();
  };
  const syncBothIfDue = () => all(syncIfDue(), syncEdIfDue());

  /** Ed has a new sign-in, or none any more: look at once who that is. */
  const takeEdSignIn = async ({ token }: EdSignIn) => {
    await closed;
    if (token === ((await signIn.read()) ?? null)) return;
    if (token) await storage.set({ [ED_TOKEN]: token });
    else await storage.remove(ED_TOKEN);
    // One that is under way began with the old one.
    await readingEd?.catch(() => {});
    await syncEdNow();
  };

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
  browser.runtime.onStartup.addListener(syncBothIfDue);

  browser.action.onClicked.addListener(async () => {
    await browser.tabs.create({ url: browser.runtime.getURL('/app.html') });
  });

  const obey = async (command: Command) => {
    if (command.type === 'syncNow') await all(syncNow(), syncEdNow());
    else if (command.type === 'opened') await syncBothIfDue();
    else if (command.type === 'markDone') {
      await markDone(await database, command.item, command.done, now());
      await showBadge();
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
      // One that is only on Ed has nothing to read for its deadlines.
      if (to === 'semester' && !unit.startsWith('ed:'))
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
