import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { createGate } from '../connectors/gate';
import { createMoodle } from '../connectors/moodle';
import { readCommand } from '../core/commands';
import type { SyncOutcome } from '../core/reading';
import { openDatabase } from '../store/database';
import { syncOnce } from '../sync/run';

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

  const sync = async () =>
    syncOnce({
      moodle,
      database: await database,
      now: () => new Date(),
    });

  // Only one sync at a time: a second press waits for the one that runs.
  let running: Promise<SyncOutcome> | undefined;

  browser.action.onClicked.addListener(async () => {
    await browser.tabs.create({ url: browser.runtime.getURL('/app.html') });
  });

  browser.runtime.onMessage.addListener((message, _sender, answer) => {
    if (!readCommand(message)) return;
    running ??= sync().finally(() => {
      running = undefined;
    });
    running.then(
      (outcome) => answer({ outcome }),
      () => answer({ outcome: 'failed' }),
    );
    // Keeps the way back to the page open until the sync has ended.
    return true;
  });
});
