import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { NewsFilter, Announcements as Saved } from '../core/announcements';
import type { Command } from '../core/commands';
import type { Piece } from '../core/material';
import { isRunning } from '../core/schedule';
import { type Settings as Chosen, isLapsed, zonesOf } from '../core/settings';
import { edUnit, type SortedUnit, type UnitKey } from '../core/units';
import { watchAnnouncements } from '../store/announcements';
import { type Stocks, watchStocks, watchUnit } from '../store/material';
import type { Overview } from '../store/moodle';
import { watchSearch } from '../store/search';
import { MOODLE_START } from '../university/monash';
import { Announcements, NewsFilters, NewsLoading } from './Announcements';
import { Banners } from './Banners';
import { Below, Deadlines, Loading, UnitFilter } from './Deadlines';
import { dateWriter, zoneName } from './dates';
import { type Look, LookProvider, useNow, useOnline } from './look';
import { MoodleLink, type OpenLesson, Panel, type Start } from './parts';
import { feelPresses } from './press';
import { ResultFilter, Search, useSearch } from './Search';
import { Settings } from './Settings';
import { isEdLoading, PAGES, type PageName, SidePanel } from './SidePanel';
import { Support } from './Support';
import { Today } from './Today';
import { fill, type Texts, texts } from './texts';
import { isNight, turnTo } from './theme';
import { isPart, type Part, Unit } from './Unit';
import { Units } from './Units';

type Props = {
  settings: Chosen;
  /** The computer's, asked again and again: it can travel (P-16). */
  computerZone: () => string;
  /** Calls back with the saved data, now and after every change. */
  watch: (show: (overview: Overview) => void, fail: () => void) => () => void;
  /** Asks the background program; fails when it stopped before the end. */
  send: (command: Command) => Promise<void>;
  /** The same as `watch`, for the announcements. */
  watchNews?: (
    show: (saved: Saved | undefined) => void,
    fail: () => void,
  ) => () => void;
  /** The same for all of one unit. */
  watchOne?: typeof watchUnit;
  /** The same for the material of all units of this semester. */
  watchMaterial?: typeof watchStocks;
  /** The same for what the search looks in. */
  watchAll?: typeof watchSearch;
};

type Place = Readonly<{
  page: PageName;
  unit?: UnitKey;
  part?: Part;
  /** The text page that is open in the materials. */
  item?: Piece['id'];
  /** The lesson of Ed that is open in them. */
  lesson?: OpenLesson;
  /** The lecture that is open in the videos. */
  lecture?: string;
}>;

/** The page the address names; the first one when it names none. */
function usePlace(): Place {
  const hash = useSyncExternalStore(
    (changed) => {
      window.addEventListener('hashchange', changed);
      return () => window.removeEventListener('hashchange', changed);
    },
    () => location.hash,
  );
  const [, unit, part, cmid, lesson, slide, lecture] =
    /^#unit\/((?:moodle|ed):[1-9]\d*)(?:\/(\w+)|\/text\/([1-9]\d*)|\/lesson\/([1-9]\d*)(?:\/([1-9]\d*))?|\/video\/([\w.:-]+))?$/.exec(
      hash,
    ) ?? [];
  // One that is not there leads to all that are.
  if (unit)
    return {
      page: 'units',
      unit: unit as UnitKey,
      part: lecture ? 'videos' : isPart(part) ? part : 'materials',
      ...(lecture ? { lecture } : {}),
      ...(cmid ? { item: `moodle:${Number(cmid)}` } : {}),
      ...(lesson && {
        lesson: { id: Number(lesson), ...(slide && { slide: Number(slide) }) },
      }),
    };
  return { page: PAGES.find((name) => hash === `#${name}`) ?? PAGES[0] };
}

const shownResult = (main: HTMLElement | null) =>
  main?.querySelector<HTMLElement>('.results [aria-current=true]');

export function App({
  settings,
  computerZone,
  watch,
  send,
  watchNews = watchAnnouncements,
  watchOne = watchUnit,
  watchMaterial = watchStocks,
  watchAll = watchSearch,
}: Props) {
  const [overview, setOverview] = useState<Overview | 'failed'>();
  /** Undefined until the store has answered. */
  const [news, setNews] = useState<{ saved: Saved | undefined }>();
  const [stocks, setStocks] = useState<{ found: Stocks | undefined }>();
  /** What was pressed on Today or in the search: its page goes on with it. */
  const start = useRef<Start>(undefined);
  const [filter, setFilter] = useState<NewsFilter>({});
  const [pressed, setPressed] = useState(false);
  /** Which was the last try when a press failed. A later one makes it old. */
  const [faultAfter, setFaultAfter] = useState<number>();
  const [unitKey, setUnitKey] = useState<UnitKey>();
  const {
    page,
    unit: asked,
    part = 'materials',
    item,
    lesson,
    lecture,
  } = usePlace();
  const main = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const online = useOnline();
  const now = useNow();
  const night = isNight(now);
  const { language } = settings;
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
  useEffect(
    () =>
      watchMaterial(
        (found) => setStocks({ found }),
        () => setOverview('failed'),
      ),
    [watchMaterial],
  );
  useEffect(() => turnTo(night), [night]);
  useEffect(feelPresses, []);
  const saved = overview === 'failed' ? undefined : overview;
  const { lists, units } = saved ?? {};
  const isAsked = ({ id, onEd }: SortedUnit) =>
    id === asked || (onEd !== undefined && edUnit(onEd) === asked);
  const isOver = units?.completed.some(isAsked) ?? false;
  const unit =
    units && asked && [...units.semester, ...units.completed].find(isAsked);
  const here = unit?.id ?? page;
  /** What was asked for: a unit is found only once the units are read. */
  const place = asked ?? page;
  const shownPlace = useRef(place);
  const search = useSearch(place, watchAll, () => setOverview('failed'));
  const pageName = {
    today: t.today,
    deadlines: t.deadlines,
    announcements: t.announcements,
    units: t.manageUnits,
    settings: t.settings,
    support: t.support,
    search: t.searchResults,
  }[page];
  const name = unit ? unit.code : pageName;
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = `${name} · Unidock`;
  }, [language, name]);
  // On another page the keyboard starts at its title.
  useEffect(() => {
    if (shownPlace.current === place) return;
    shownPlace.current = place;
    main.current?.scrollTo({ top: 0 });
    if (place !== 'search') return title.current?.focus();
    // Opened by typing: on in the box. Back from a result: on at its line.
    if (document.activeElement?.matches('input')) return;
    (shownResult(main.current) ?? title.current)?.focus();
  }, [place]);

  const opened = useRef(false);
  // Back from signing in, back online, or just opened: read, if it is time.
  useEffect(() => {
    const look = () => {
      if (document.hidden || !online) return;
      send({ type: opened.current ? 'lookedAt' : 'opened' }).catch(() => {});
      opened.current = true;
    };
    look();
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [send, online]);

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
  const computer = computerZone();
  const zones = useMemo(
    () => zonesOf(settings, moodleZone, computer, now),
    [settings, moodleZone, computer, now],
  );
  const look = useMemo((): Look => {
    const { shown: timeZone, named } = zones;
    return {
      t,
      now,
      write: dateWriter(language, { timeZone, named }, now),
      zones,
      others: zones.others.map((other) =>
        dateWriter(language, { timeZone: other, named: false }, now),
      ),
      nameZone: (zone) => zoneName(language, zone, now),
      online,
      night,
    };
  }, [t, language, zones, now, online, night]);
  const lapsed = isLapsed(settings, zones);
  useEffect(() => {
    if (lapsed)
      send({ type: 'changeSetting', name: 'kept', value: '' }).catch(() => {});
  }, [lapsed, send]);

  // A unit that has left the lists does not stay chosen.
  const chosen =
    lists &&
    Object.values(lists).some((rows) =>
      rows.some((row) => row.unitKey === unitKey),
    )
      ? unitKey
      : undefined;
  const rows = saved?.hidden ? [] : (news?.saved?.rows ?? []);
  const newsFilter = rows.some((row) => row.unit === filter.unit)
    ? filter
    : { ...filter, unit: undefined };
  /** Ed's dates may be there already (P-32). */
  const signInFirst =
    !saved?.lastRead && saved?.lastTry?.outcome === 'signedOut';
  const edLoading = isEdLoading(saved, online);
  const hiddenOn = saved?.hiddenBy === 'ed' ? 'Ed' : 'Moodle';
  const hasDate = page === 'today' || page === 'deadlines';

  return (
    <LookProvider value={look}>
      <div className="ground" aria-hidden="true" />
      <SidePanel
        page={here}
        overview={saved}
        updating={updating}
        syncNow={syncNow}
        box={search.box}
        toResults={() => {
          if (!search.box.value.trim()) return;
          if (page !== 'search') location.hash = 'search';
          else shownResult(main.current)?.focus();
        }}
      />
      <main ref={main}>
        {search.isLed && (
          <a className="button back" href="#search">
            {fill(t.backTo, { week: t.searchResults })}
          </a>
        )}
        <div className="top">
          <h1 ref={title} className={hasDate ? 'date' : ''} tabIndex={-1}>
            {hasDate ? look.write.title(now) : name}
            {unit && <span> {unit.name}</span>}
          </h1>
          {page === 'deadlines' && lists && (
            <UnitFilter lists={lists} unit={chosen} choose={setUnitKey} />
          )}
          {page === 'search' && search.results.hits.length > 0 && (
            <ResultFilter {...search.results} />
          )}
          {page === 'announcements' && rows.length > 0 && (
            <NewsFilters rows={rows} filter={newsFilter} choose={setFilter} />
          )}
        </div>
        <Banners
          overview={overview}
          fault={faultAfter === lastTry}
          newsNamed={
            (page === 'announcements' || page === 'today') &&
            (news?.saved?.failed.length ?? 0) > 0
          }
          syncNow={syncNow}
          // Settings itself says which zone is shown.
          zoneNotice={page !== 'settings'}
          send={send}
          title={title}
        />
        {page === 'settings' ? (
          // The student's own, whoever is signed in and whatever was read.
          <Settings settings={settings} send={send} />
        ) : page === 'support' ? (
          <>
            {saved?.hidden && <OtherAccount t={t} site={hiddenOn} />}
            <Support
              own={saved?.hidden ? [] : saved?.otherPages}
              isLoading={
                overview === undefined ||
                (online && (updating || !saved?.lastTry))
              }
              language={language}
            />
          </>
        ) : saved?.hidden ? (
          <OtherAccount t={t} site={hiddenOn} />
        ) : page === 'search' ? (
          saved && (
            <Search
              {...search.results}
              start={start}
              // What was chosen there earlier must not hide the one found.
              showAllNews={() => setFilter({})}
            />
          )
        ) : page === 'today' ? (
          saved &&
          news &&
          stocks && (
            <>
              {signInFirst && <FirstSignIn t={t} syncNow={syncNow} />}
              <Today
                lists={lists}
                saved={news.saved}
                stocks={stocks.found}
                start={start}
                failedSince={saved.newsFailed?.since}
                updating={(updating || !saved.lastTry) && online}
                edLoading={edLoading}
                syncNow={syncNow}
                send={send}
                title={title}
              />
            </>
          )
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
                    timeZone={zones.shown}
                    updating={updating && online}
                    edLoading={edLoading}
                    syncNow={syncNow}
                    start={start}
                  />
                )
              )}
            </>
          )
        ) : unit ? (
          <Unit
            key={unit.id}
            unit={unit}
            isOver={isOver}
            part={part}
            item={item}
            lesson={lesson}
            lecture={lecture}
            start={start}
            watch={watchOne}
            fail={() => setOverview('failed')}
            timeZone={zones.shown}
            failedSince={saved?.newsFailed?.since}
            updating={updating && online}
            syncAll={syncNow}
            send={send}
            title={title}
          />
        ) : page === 'units' && units ? (
          <Units units={units} send={send} title={title} />
        ) : page === 'deadlines' && lists ? (
          <>
            {signInFirst && <FirstSignIn t={t} syncNow={syncNow} />}
            <Deadlines
              lists={lists}
              timeZone={zones.shown}
              unit={chosen}
              send={send}
              title={title}
            />
          </>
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
