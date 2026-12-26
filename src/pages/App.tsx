import {
  Fragment,
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import type { Command } from '../core/commands';
import type { DeadlineLists, Row, UnreadUnit } from '../core/deadlines';
import { isRunning } from '../core/schedule';
import { type PointInTime, pointInTime } from '../core/time';
import type { Overview } from '../store/moodle';
import { MOODLE_ORIGIN, MOODLE_START } from '../university/monash';
import {
  aroundNow,
  byMonth,
  type DateWriter,
  dateWriter,
  zoneShown,
} from './dates';
import { fill, type Language, type Texts, texts } from './texts';

type Props = {
  language: Language;
  /** The computer's. */
  timeZone: string;
  /** Calls back with the saved data, now and after every change. */
  watch: (show: (overview: Overview) => void, fail: () => void) => () => void;
  /** Asks the background program; fails when it stopped before the end. */
  send: (command: Command) => Promise<void>;
};

/** Whether the computer has a network, as far as the browser knows. */
function useOnline(): boolean {
  return useSyncExternalStore(
    (changed) => {
      window.addEventListener('online', changed);
      window.addEventListener('offline', changed);
      return () => {
        window.removeEventListener('online', changed);
        window.removeEventListener('offline', changed);
      };
    },
    () => navigator.onLine,
  );
}

/** The first time, and whenever Moodle asks for a sign-in. */
const needsSignIn = ({ hidden, lastTry, lastRead }: Overview) =>
  lastTry?.outcome === 'signedOut' || (!hidden && !lastRead);

function SignIn({ t }: { t: Texts }) {
  return (
    <p>
      <a href={MOODLE_START} target="_blank" rel="noreferrer">
        {t.openMoodle} ({new URL(MOODLE_START).host})
      </a>
      <br />
      {t.otherMoodle}
    </p>
  );
}

/** Deadlines as a plain list. The page as designed is task .5 of plan 1. */
export function App({ language, timeZone, watch, send }: Props) {
  const [overview, setOverview] = useState<Overview | 'failed'>();
  const [pressed, setPressed] = useState(false);
  /** Which was the last try when a press failed. A later one makes it old. */
  const [faultAfter, setFaultAfter] = useState<number>();
  const online = useOnline();
  const t = texts[language];

  useEffect(() => watch(setOverview, () => setOverview('failed')), [watch]);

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
  const now = pointInTime(Date.now());
  const write = dateWriter(language, zoneShown(saved?.timeZone, timeZone, now));
  const updating = pressed || (saved !== undefined && isRunning(saved, now));
  const lastTry = saved?.lastTry;

  const syncNow = async () => {
    if (updating || !online) return;
    setPressed(true);
    setFaultAfter(undefined);
    try {
      await send({ type: 'syncNow' });
    } catch {
      setFaultAfter(lastTry?.at ?? 0);
    }
    setPressed(false);
  };

  const problem = () => {
    if (overview === 'failed') return t.storeFailed;
    if (!saved) return undefined;
    const from = saved.lastRead
      ? ` ${fill(t.showingFrom, { time: write.full(saved.lastRead.at) })}`
      : '';
    if (!online) return `${t.offline}.${from}`;
    if (saved.hidden) return t.otherAccount;
    if (faultAfter === (lastTry?.at ?? 0)) return t.interrupted + from;
    if (!lastTry || lastTry.outcome === 'done') return undefined;
    // The network is back, and the next try is under way.
    const reason =
      lastTry.outcome === 'offline' ? 'unreachable' : lastTry.outcome;
    return t[reason] + from;
  };
  const trouble = problem();

  return (
    <main>
      <h1>{t.deadlines}</h1>
      <button
        type="button"
        onClick={syncNow}
        aria-disabled={updating || !online}
      >
        {t.syncNow}
      </button>
      <div role="status">
        {trouble && <p>{trouble}</p>}
        {updating && <p>{t.updating}</p>}
      </div>
      {saved && needsSignIn(saved) && <SignIn t={t} />}
      {saved && !saved.hidden && (
        <>
          <Unread units={saved.unread} t={t} />
          {saved.lists && (
            <Lists lists={saved.lists} now={now} t={t} write={write} />
          )}
          <Footer lastRead={saved.lastRead} t={t} write={write} />
        </>
      )}
    </main>
  );
}

type ListsProps = {
  lists: DeadlineLists;
  now: PointInTime;
  t: Texts;
  write: DateWriter;
};

/** Doubtful dates first, handed-in work last (P-20). */
function Lists({ lists, now, t, write }: ListsProps) {
  const { coming, past } = aroundNow(lists.dated, now);
  const list = (rows: readonly Row[]) => (
    <List rows={rows} t={t} write={write} />
  );
  const months = (rows: readonly Row[]) =>
    byMonth(rows, write).map((month) => (
      <section key={month.name}>
        <h3>
          {month.name} ({month.rows.length})
        </h3>
        {list(month.rows)}
      </section>
    ));
  return (
    <>
      {lists.check.length > 0 && (
        <section>
          <h2>
            {t.check} ({lists.check.length})
          </h2>
          <p>{t.checkWhy}</p>
          {list(lists.check)}
        </section>
      )}
      {coming.length > 0 && (
        <section>
          <h2>
            {t.coming} ({coming.length})
          </h2>
          {months(coming)}
        </section>
      )}
      {lists.suggested.length > 0 && (
        <section>
          <h2>
            {t.suggested} ({lists.suggested.length})
          </h2>
          <p>{t.suggestedWhy}</p>
          <ul>
            {lists.suggested.map((row) => (
              <li key={row.id}>
                <Name row={row} />
                <br />
                {row.suggested && <Time at={row.suggested} write={write} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      {past.length > 0 && (
        <section>
          <h2>
            {t.past} ({past.length})
          </h2>
          {months(past)}
        </section>
      )}
      {lists.noDate.length > 0 && (
        <section>
          <h2>
            {t.noDate} ({lists.noDate.length})
          </h2>
          {list(lists.noDate)}
        </section>
      )}
      {lists.done.length > 0 && (
        <details>
          <summary>
            {t.done} ({lists.done.length})
          </summary>
          {list(lists.done)}
        </details>
      )}
    </>
  );
}

/** What could not be read, by name, with the way to the original (G-09). */
function Unread({ units, t }: { units: readonly UnreadUnit[]; t: Texts }) {
  if (units.length === 0) return null;
  const n = units.reduce((sum, unit) => sum + unit.items.length, 0);
  return (
    <section>
      <p>
        {n === 0
          ? t.unreadUnits
          : n === 1
            ? t.unreadOne
            : fill(t.unreadItems, { n })}
      </p>
      <ul>
        {units.map((unit) => (
          <li key={unit.path}>
            <Original path={unit.path}>{unit.unit}</Original>
            {unit.items.map((item) => (
              <Fragment key={item.id}>
                {' · '}
                <Original path={item.path}>{item.name}</Original>
              </Fragment>
            ))}
            {!unit.complete && ` · ${t.mayBeMore}`}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A link to Moodle, or only its words while there is no network (G-04). */
function Original({
  path,
  children,
}: {
  path: string | undefined;
  children: ReactNode;
}) {
  const online = useOnline();
  if (!path || !online) return children;
  return (
    <a href={MOODLE_ORIGIN + path} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

function Name({ row }: { row: Row }) {
  return (
    <>
      <strong>{row.unit}</strong>{' '}
      <Original path={row.path}>{row.name}</Original>
    </>
  );
}

function Time({ at, write }: { at: PointInTime; write: DateWriter }) {
  return <time dateTime={new Date(at).toISOString()}>{write.full(at)}</time>;
}

type ListProps = { rows: readonly Row[]; t: Texts; write: DateWriter };

function List({ rows, t, write }: ListProps) {
  return (
    <ul>
      {rows.map((row) => (
        <li key={row.id}>
          <Name row={row} />
          <br />
          {row.dates.map((at, i) => (
            <Fragment key={at}>
              {i > 0 && ` ${t.or} `}
              <Time at={at} write={write} />
            </Fragment>
          ))}
          {row.dates.length === 0 &&
            (row.doubtful ? t.dateUnread : row.closed ? t.closed : t.noDate)}
          {row.gone && <> · {t.noLongerListed}</>}
          {row.progress && <> · {t[row.progress]}</>}
          {row.progress && row.progress !== 'draft' && row.suggested && (
            <>
              <br />
              {t.suggestedDate}: <Time at={row.suggested} write={write} />
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

type FooterProps = {
  lastRead: Overview['lastRead'];
  t: Texts;
  write: DateWriter;
};

function Footer({ lastRead, t, write }: FooterProps) {
  if (!lastRead) return <p>{t.neverUpdated}</p>;
  return (
    <footer>
      <p>
        {t.lastUpdated}: {write.full(lastRead.at)}
      </p>
      <p>
        {t.monthsRead}: {write.month(lastRead.from)} –{' '}
        {write.month(lastRead.until)}
      </p>
    </footer>
  );
}
