import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { NewsFilter, Announcements as Saved } from '../core/announcements';
import type { Command } from '../core/commands';
import { isRunning } from '../core/schedule';
import type { Language } from '../core/settings';
import { watchAnnouncements } from '../store/announcements';
import type { Overview } from '../store/moodle';
import { MOODLE_START } from '../university/monash';
import { Announcements, NewsFilters, NewsLoading } from './Announcements';
import { Banners } from './Banners';
import { Below, Deadlines, Loading, UnitFilter } from './Deadlines';
import { dateWriter, zoneShown } from './dates';
import { type Look, LookProvider, useNow, useOnline } from './look';
import { MoodleLink, Panel } from './parts';
import { feelPresses } from './press';
import { Settings } from './Settings';
import { isEdLoading, PAGES, type PageName, SidePanel } from './SidePanel';
import { fill, type Texts, texts } from './texts';
import { isNight, turnTo } from './theme';
import { Units } from './Units';

type Props = {
  language: Language;
  /** The computer's. */
  timeZone: string;
  /** Calls back with the saved data, now and after every change. */
  watch: (show: (overview: Overview) => void, fail: () => void) => () => void;
  /** Asks the background program; fails when it stopped before the end. */
  send: (command: Command) => Promise<void>;
  /** The same as `watch`, for the announcements. */
  watchNews?: (
    show: (saved: Saved | undefined) => void,
    fail: () => void,
  ) => () => void;
};

/** The page the address names; the first one when it names none. */
const usePage = (): PageName =>
  useSyncExternalStore(
    (changed) => {
      window.addEventListener('hashchange', changed);
      return () => window.removeEventListener('hashchange', changed);
    },
    () => PAGES.find((name) => location.hash === `#${name}`) ?? PAGES[0],
  );

export function App({
  language,
  timeZone,
  watch,
  send,
  watchNews = watchAnnouncements,
}: Props) {
  const [overview, setOverview] = useState<Overview | 'failed'>();
  /** Undefined until the store has answered. */
  const [news, setNews] = useState<{ saved: Saved | undefined }>();
  const [filter, setFilter] = useState<NewsFilter>({});
  const [pressed, setPressed] = useState(false);
  /** Which was the last try when a press failed. A later one makes it old. */
  const [faultAfter, setFaultAfter] = useState<number>();
  const [unitId, setUnitId] = useState<number>();
  const page = usePage();
  const main = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const shownPage = useRef(page);
  const online = useOnline();
  const now = useNow();
  const night = isNight(now);
  const t = texts[language];

  useEffect(() => watch(setOverview, () => setOverview('failed')), [watch]);
  useEffect(
    () =>
      watchNews(
        (saved) => setNews({ saved }),
        () => setOverview('failed'),
      ),
    [watchNews],
  );
  useEffect(() => turnTo(night), [night]);
  useEffect(feelPresses, []);
  const name = {
    deadlines: t.deadlines,
    announcements: t.announcements,
    units: t.manageUnits,
    settings: t.settings,
  }[page];
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = `${name} · Unidock`;
  }, [language, name]);
  // On another page the keyboard starts at its title.
  useEffect(() => {
    if (shownPage.current === page) return;
    shownPage.current = page;
    main.current?.scrollTo({ top: 0 });
    title.current?.focus();
  }, [page]);

  // Back from signing in, back online, or just opened: read, if it is time.
  useEffect(() => {
    const look = () => {
      if (!document.hidden && online) send({ type: 'opened' }).catch(() => {});
    };
    look();
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [send, online]);

  const saved = overview === 'failed' ? undefined : overview;
  const updating = pressed || (saved !== undefined && isRunning(saved, now));
  const lastTry = saved?.lastTry?.at ?? 0;

  const syncNow = async () => {
    if (updating || !online) return;
    setPressed(true);
    setFaultAfter(undefined);
    try {
      await send({ type: 'syncNow' });
    } catch {
      setFaultAfter(lastTry);
    }
    setPressed(false);
  };

  const moodleZone = saved?.timeZone;
  const look = useMemo((): Look => {
    const shown = zoneShown(moodleZone, timeZone, now);
    const computer = { timeZone, named: false };
    return {
      t,
      now,
      write: dateWriter(language, shown, now),
      ...(moodleZone && shown.named
        ? { computer: dateWriter(language, computer, now) }
        : {}),
      online,
      night,
    };
  }, [t, language, moodleZone, timeZone, now, online, night]);

  const { lists, units } = saved ?? {};
  // A unit that has left the lists does not stay chosen.
  const chosen =
    lists &&
    Object.values(lists).some((rows) =>
      rows.some((row) => row.unitId === unitId),
    )
      ? unitId
      : undefined;
  const rows = saved?.hidden ? [] : (news?.saved?.rows ?? []);
  const newsFilter = rows.some((row) => row.unit === filter.unit)
    ? filter
    : { ...filter, unit: undefined };
  const signInFirst = !lists && saved?.lastTry?.outcome === 'signedOut';
  const edLoading = isEdLoading(saved, online);

  return (
    <LookProvider value={look}>
      <div className="ground" aria-hidden="true" />
      <SidePanel
        page={page}
        overview={saved}
        updating={updating}
        syncNow={syncNow}
      />
      <main ref={main}>
        <div className="top">
          <h1
            ref={title}
            className={page === 'deadlines' ? 'date' : ''}
            tabIndex={-1}
          >
            {page === 'deadlines' ? look.write.title(now) : name}
          </h1>
          {page === 'deadlines' && lists && (
            <UnitFilter lists={lists} unitId={chosen} choose={setUnitId} />
          )}
          {page === 'announcements' && rows.length > 0 && (
            <NewsFilters rows={rows} filter={newsFilter} choose={setFilter} />
          )}
        </div>
        <Banners
          overview={overview}
          fault={faultAfter === lastTry}
          newsNamed={
            page === 'announcements' && (news?.saved?.failed.length ?? 0) > 0
          }
          syncNow={syncNow}
        />
        {page === 'settings' ? (
          // The student's own, whoever is signed in and whatever was read.
          <Settings language={language} send={send} />
        ) : saved?.hidden ? (
          <OtherAccount
            t={t}
            site={saved.hiddenBy === 'ed' ? 'Ed' : 'Moodle'}
          />
        ) : page === 'announcements' ? (
          saved &&
          news && (
            <>
              {signInFirst && <FirstSignIn t={t} syncNow={syncNow} />}
              {!news.saved &&
              !signInFirst &&
              online &&
              (updating || edLoading) ? (
                <NewsLoading />
              ) : (
                (news.saved || !signInFirst) && (
                  <Announcements
                    // Another choice starts at the top of its own list.
                    key={JSON.stringify(newsFilter)}
                    saved={news.saved}
                    failedSince={saved.newsFailed?.since}
                    filter={newsFilter}
                    timeZone={moodleZone ?? timeZone}
                    updating={updating && online}
                    edLoading={edLoading}
                    syncNow={syncNow}
                  />
                )
              )}
            </>
          )
        ) : page === 'units' && units ? (
          <Units units={units} send={send} title={title} />
        ) : lists ? (
          <Deadlines
            lists={lists}
            timeZone={moodleZone ?? timeZone}
            unitId={chosen}
            send={send}
            title={title}
          />
        ) : saved && (updating || !saved.lastTry) && online ? (
          <Loading page={page} />
        ) : (
          saved?.lastTry?.outcome === 'signedOut' && (
            <FirstSignIn t={t} syncNow={syncNow} />
          )
        )}
      </main>
      <Below page={main} />
    </LookProvider>
  );
}

function FirstSignIn({ t, syncNow }: { t: Texts; syncNow: () => void }) {
  return (
    <Panel className="message">
      <h2>{t.signInTitle}</h2>
      <p>{t.signInFirst}</p>
      <p>{fill(t.otherMoodle, { site: new URL(MOODLE_START).host })}</p>
      <div className="actions">
        <MoodleLink path={MOODLE_START} className="button">
          {fill(t.openSignIn, { site: 'Moodle' })}
        </MoodleLink>
        <button type="button" className="button" onClick={syncNow}>
          {t.tryAgain}
        </button>
      </div>
    </Panel>
  );
}

function OtherAccount({ t, site }: { t: Texts; site: string }) {
  return (
    <Panel className="message">
      <h2>{fill(t.otherAccountTitle, { site })}</h2>
      <p>{t.otherAccount}</p>
    </Panel>
  );
}
