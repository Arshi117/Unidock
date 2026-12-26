import { createRoot } from 'react-dom/client';
import { pointInTime } from '../../src/core/time';
import { App } from '../../src/pages/App';
import '../../src/pages/app.css';
import type { Language } from '../../src/pages/texts';
import { isNight, setNight } from '../../src/pages/theme';
import { SCREENS, type ScreenName } from './made-up';

/*
 * Shows the real page with made-up data: ?screen=usual&language=en&zone=…
 * It is no part of the extension.
 */
const asked = new URLSearchParams(location.search);
const screen = (asked.get('screen') ?? 'usual') as ScreenName;

const sent: string[] = [];
Object.assign(window, { sent });

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root');
setNight(isNight(pointInTime(Date.now())));
createRoot(root).render(
  <App
    language={(asked.get('language') ?? 'en') as Language}
    timeZone={asked.get('zone') ?? 'Australia/Melbourne'}
    watch={(show, fail) => {
      const overview = SCREENS[screen]();
      if (overview) show(overview);
      else fail();
      return () => {};
    }}
    send={async ({ type }) => {
      sent.push(type);
      if (screen === 'fault' && type === 'syncNow') throw new Error('made up');
    }}
  />,
);
