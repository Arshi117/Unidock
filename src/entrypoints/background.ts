import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { openDatabase } from '../store/database';

// The browser starts this program for an event and stops it when idle (D-08),
// so listeners are set at once, before anything that waits.
export default defineBackground(() => {
  browser.action.onClicked.addListener(async () => {
    await browser.tabs.create({ url: browser.runtime.getURL('/app.html') });
  });

  // A failure lands in the browser's error list for Unidock; the page tells
  // the student.
  void openDatabase();
});
