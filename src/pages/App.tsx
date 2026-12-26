import { Fragment, useEffect, useState } from 'react';
import type { Command } from '../core/commands';
import type { DeadlineLists, Row } from '../core/deadlines';
import type { SyncOutcome } from '../core/reading';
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
import { type Language, type Texts, texts } from './texts';

type Props = {
  language: Language;
  /** The computer's. */
  timeZone: string;
  /** Calls back with the saved data, now and after every change. */
  watch: (show: (overview: Overview) => void, fail: () => void) => () => void;
  /** Asks the background program; fails when it stopped before the end. */
  send: (command: Command) => Promise<void>;
};

const message = (outcome: SyncOutcome | undefined, t: Texts) =>
  outcome === undefined || outcome === 'done' ? undefined : t[outcome];

/** The first time, and whenever Moodle asks for a sign-in. */
const needsSignIn = ({ hidden, lastTry, lastRead }: Overview) =>
  lastTry === 'signedOut' || (!hidden && !lastRead);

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
  const [updating, setUpdating] = useState(false);
  const [interrupted, setInterrupted] = useState(false);
  const t = texts[language];

  useEffect(() => watch(setOverview, () => setOverview('failed')), [watch]);

  const syncNow = async () => {
    if (updating) return;
    setUpdating(true);
    setInterrupted(false);
    try {
      await send({ type: 'syncNow' });
    } catch {
      setInterrupted(true);
    }
    setUpdating(false);
  };

  const saved = overview === 'failed' ? undefined : overview;
  const now = pointInTime(Date.now());
  const write = dateWriter(language, zoneShown(saved?.timeZone, timeZone, now));
  const problem =
    overview === 'failed'
      ? t.storeFailed
      : interrupted
        ? t.interrupted
        : saved?.hidden
          ? t.otherAccount
          : message(saved?.lastTry, t);

  return (
    <main>
      <h1>{t.deadlines}</h1>
      <button type="button" onClick={syncNow} aria-disabled={updating}>
        {t.syncNow}
      </button>
      <div role="status">
        {updating ? <p>{t.updating}</p> : problem && <p>{problem}</p>}
      </div>
      {saved && needsSignIn(saved) && <SignIn t={t} />}
      {saved && !saved.hidden && (
        <>
          {saved.partly.length > 0 && (
            <p>
              {t.partly}: {saved.partly.join(', ')}
            </p>
          )}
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

function Name({ row }: { row: Row }) {
  return (
    <>
      <strong>{row.unit}</strong>{' '}
      {row.path ? (
        <a href={MOODLE_ORIGIN + row.path} target="_blank" rel="noreferrer">
          {row.name}
        </a>
      ) : (
        row.name
      )}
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
