import { createRoot } from 'react-dom/client';
import type { Announcements } from '../../src/core/announcements';
import type { Tick } from '../../src/core/deadlines';
import { type SavedWorth, worthToSave } from '../../src/core/grades';
import { entriesOf } from '../../src/core/search';
import { readSettings } from '../../src/core/settings';
import { pointInTime } from '../../src/core/time';
import type { Move, UnitKey } from '../../src/core/units';
import { App } from '../../src/pages/App';
import type { Stocks, UnitPage } from '../../src/store/material';
import type { Overview } from '../../src/store/moodle';
import { makeIndex } from '../../src/store/search';
import '../../src/pages/app.css';
import { isNight, setNight } from '../../src/pages/theme';
import {
  afterReading,
  ED_SCREENS,
  FILES,
  findableOf,
  NEWS_SCREENS,
  NOW,
  ONE_SCREENS,
  SCREENS,
  type ScreenName,
  SEARCH_SCREENS,
  SETTINGS_SCREENS,
  SUPPORT_SCREENS,
  TODAY_SCREENS,
  UNIT_SCREENS,
  VIDEO_SCREENS,
} from './made-up';

/*
 * Shows the real page with made-up data: ?screen=usual&language=en&zone=…&chosen=…
 * `zone` is the computer's, `chosen` the one set in Settings.
 * It is no part of the extension.
 */
const asked = new URLSearchParams(location.search);
const screen = (asked.get('screen') ?? 'usual') as ScreenName;

const sent: string[] = [];
Object.assign(window, { sent });

const moves: Move[] = [];
let ticks: Tick[] = [];
const overview = () =>
  ({
    ...SCREENS,
    ...UNIT_SCREENS,
    ...NEWS_SCREENS,
    ...TODAY_SCREENS,
    ...SETTINGS_SCREENS,
    ...ONE_SCREENS,
    ...ED_SCREENS,
    ...VIDEO_SCREENS,
    ...SEARCH_SCREENS,
    ...SUPPORT_SCREENS,
  })[screen](moves, ticks);
let showAgain = (_: Overview) => {};
let showStocks = () => {};
/** The texts the student has opened, and how the page learns of it. */
const opened = new Set<string>();
let showOne = () => {};
/** As if the list of lectures had just been read again. */
let readAgain = false;
Object.assign(window, {
  readAgain: () => {
    readAgain = true;
    showOne();
  },
});
/** What the student saved of the unit's parts. */
let worth: SavedWorth | undefined;

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root');
setNight(isNight(pointInTime(Date.now())));
const page = createRoot(root);
let settings = readSettings([
  { id: 'language', value: asked.get('language') },
  { id: 'zone', value: asked.get('chosen') },
]);
let computer = asked.get('zone') ?? 'Australia/Melbourne';
/** As if the computer had travelled while the page was open. */
Object.assign(window, {
  travel: (zone: string) => {
    computer = zone;
    show();
  },
});
const show = () =>
  page.render(
    <App
      settings={settings}
      computerZone={() => computer}
      watch={(show, fail) => {
        showAgain = show;
        const saved = overview();
        if (saved) show(saved);
        else fail();
        return () => {};
      }}
      watchNews={(show) => {
        const saved = overview();
        show(
          saved && 'news' in saved ? (saved.news as Announcements) : undefined,
        );
        return () => {};
      }}
      watchMaterial={(show) => {
        showStocks = () => {
          const saved = overview();
          show(
            saved && 'stocks' in saved ? (saved.stocks as Stocks) : undefined,
          );
        };
        showStocks();
        return () => {};
      }}
      watchAll={(show) => {
        const saved = overview();
        const found = saved && findableOf(saved);
        const index = makeIndex();
        if (found) index.take(entriesOf(found));
        const rest = screen === 'searchIndexing' ? 12 : 0;
        while (index.left() > rest) index.step(0);
        const { find } = index;
        show({ isRead: found !== undefined, left: index.left(), find });
        return () => {};
      }}
      watchOne={(key, show) => {
        showOne = () => {
          const saved = overview();
          const one: Partial<Record<UnitKey, UnitPage>> =
            saved && 'one' in saved ? (saved.one as object) : {};
          const page = one[key];
          show(
            page && {
              ...afterReading(page, opened),
              ...(worth ? { worth } : {}),
              ...(readAgain &&
                page.tools && {
                  tools: page.tools.map((tool) => ({ ...tool, readAt: NOW })),
                }),
            },
          );
        };
        showOne();
        return () => {};
      }}
      send={async (command) => {
        sent.push(command.type);
        if (/fault/i.test(screen) && command.type !== 'opened')
          throw new Error('made up');
        if (command.type === 'saveWorth') {
          const { unit, parts } = command;
          const saved = overview();
          const { [unit]: page } = (
            saved && 'one' in saved ? saved.one : {}
          ) as Partial<Record<UnitKey, UnitPage>>;
          worth = worthToSave(unit, page?.grades?.items ?? [], parts);
          return showOne();
        }
        if (command.type === 'readRecordings')
          return /reading/i.test(screen) ? new Promise(() => {}) : undefined;
        if (command.type === 'readItem') {
          if (screen === 'unitReading') return new Promise(() => {});
          opened.add(command.item);
          return showOne();
        }
        if (command.type === 'readLesson') {
          if (/^unit(Lessons|Quiz|Task)Reading$/.test(screen))
            return new Promise(() => {});
          opened.add(`ed:${command.lesson}`);
          return showOne();
        }
        if (command.type === 'openFile' || command.type === 'openSlide') {
          if (/reading/i.test(screen)) return new Promise(() => {});
          const { becomes = 'pdf' } = window as {
            becomes?: keyof typeof FILES;
          };
          // As the background program does it.
          const channel = new BroadcastChannel(command.to);
          channel.postMessage(FILES[becomes]);
          return channel.close();
        }
        if (command.type === 'moveUnit')
          moves.push({ id: command.unit, to: command.to, at: NOW });
        else if (command.type === 'markDone')
          ticks = command.done
            ? [...ticks, { id: command.item, at: NOW }]
            : ticks.filter(({ id }) => id !== command.item);
        else if (command.type === 'changeSetting') {
          settings = { ...settings, [command.name]: command.value };
          return show();
        } else return;
        const saved = overview();
        if (saved) showAgain(saved);
        showStocks();
        showOne();
      }}
    />,
  );
show();
