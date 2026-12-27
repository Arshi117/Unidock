import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { createGate } from '../connectors/gate';
import { createMoodle } from '../connectors/moodle';
import { type Command, readCommand } from '../core/commands';
import type { SyncOutcome } from '../core/reading';
import {
  dueSoon,
  isDue,
  isRunning,
  MINUTES_BETWEEN_SYNCS,
} from '../core/schedule';
import { pointInTime } from '../core/time';
import { badgeTitle, texts } from '../pages/texts';
import { openDatabase } from '../store/database';
import { dropRun, readOverview, readSyncState } from '../store/moodle';
import { moveUnit } from '../store/units';
import { sync } from '../sync/run';

/** Every half hour (P-04). */
const REGULAR = 'sync';
/** Goes on with a sync when the browser stopped this program in the middle. */
const GO_ON = 'go on';

const now = () => pointInTime(Date.now());

// The browser starts this program for an event and stops it when idle (D-08),
// so listeners are set at once, before anything that waits.
export default defineBackground(() => {
  const moodle = createMoodle(
    createGate(
      (...request) => fetch(...request),
      () => void browser.runtime.getPlatformInfo(),
    ),
  );
  // A failure lands in the browser's error list for Unidock; the page tells
  // the student.
  const database = openDatabase();

  const showBadge = async () => {
    const count = dueSoon(await readOverview(await database), now());
    const text =
      count === undefined
        ? '?'
        : count === 0
          ? ''
          : count > 99
            ? '99+'
            : String(count);
    await browser.action.setBadgeText({ text });
    await browser.action.setTitle({ title: badgeTitle(texts.en, count) });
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

  browser.alarms.onAlarm.addListener(async ({ name }) => {
    if (name === GO_ON) {
      const state = await readSyncState(await database);
      if (running) return;
      if (isRunning(state, now())) await syncNow();
      else await browser.alarms.clear(GO_ON);
    } else {
      // The number ages even when nothing new can be read.
      await showBadge();
      await syncIfDue();
    }
  });
  browser.runtime.onStartup.addListener(syncIfDue);

  browser.action.onClicked.addListener(async () => {
    await browser.tabs.create({ url: browser.runtime.getURL('/app.html') });
  });

  const obey = async (command: Command) => {
    if (command.type === 'syncNow') await syncNow();
    else if (command.type === 'opened') await syncIfDue();
    else {
      const { unit, to } = command;
      await moveUnit(await database, unit, to, now());
      await showBadge();
      // The page does not wait for this. A sync that was just ending may have
      // missed the move; then the unit is still due.
      if (to === 'semester')
        void syncNow().then((outcome) => {
          if (outcome === 'done') return syncIfDue();
        });
    }
  };

  browser.runtime.onMessage.addListener((message, _sender, answer) => {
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
