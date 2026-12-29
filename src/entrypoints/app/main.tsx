import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { browser } from 'wxt/browser';
import type { Command } from '../../core/commands';
import { DEFAULTS } from '../../core/settings';
import { pointInTime } from '../../core/time';
import { App } from '../../pages/App';
import '../../pages/app.css';
import { isNight, setNight } from '../../pages/theme';
import { openDatabase } from '../../store/database';
import { type Overview, watchOverview } from '../../store/moodle';
import { watchSettings } from '../../store/settings';

const root = document.getElementById('root');
if (!root) throw new Error('app/index.html has no #root');

setNight(isNight(pointInTime(Date.now())));

const database = openDatabase();

function watch(show: (overview: Overview) => void, fail: () => void) {
  let stop = () => {};
  let left = false;
  database.then((open) => {
    if (!left) stop = watchOverview(open, show, fail);
  }, fail);
  return () => {
    left = true;
    stop();
  };
}

async function send(command: Command) {
  const answer = await browser.runtime.sendMessage(command);
  if (!answer?.ok) throw new Error('sync stopped');
}

// The page waits for the settings, which are on this computer, so that its
// first picture is in the right language already.
const page = createRoot(root);
let settings = DEFAULTS;
const show = () =>
  page.render(
    <StrictMode>
      <App
        settings={settings}
        computerZone={() => Intl.DateTimeFormat().resolvedOptions().timeZone}
        watch={watch}
        send={send}
      />
    </StrictMode>,
  );
database.then((open) => {
  watchSettings(
    open,
    (saved) => {
      settings = saved;
      show();
    },
    show,
  );
}, show);
