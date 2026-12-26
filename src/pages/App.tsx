import { useEffect, useState } from 'react';
import type { Command } from '../core/commands';
import type { Row } from '../core/deadlines';
import type { SyncOutcome } from '../core/reading';
import type { Overview } from '../store/moodle';
import { MOODLE_START } from '../university/monash';
import { byMonth, type DateWriter, dateWriter } from './dates';
import { type Language, type Texts, texts } from './texts';

type Props = {
  language: Language;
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
  const write = dateWriter(language, timeZone);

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
          <List rows={saved.rows} t={t} write={write} />
          <Footer lastRead={saved.lastRead} t={t} write={write} />
        </>
      )}
    </main>
  );
}

type ListProps = { rows: readonly Row[]; t: Texts; write: DateWriter };

function List({ rows, t, write }: ListProps) {
  return byMonth(rows, write).map((month) => (
    <section key={month.name}>
      <h2>
        {month.name} ({month.rows.filter((row) => !row.gone).length})
      </h2>
      <ul>
        {month.rows.map((row) => (
          <li key={row.id}>
            <strong>{row.unit}</strong> {row.name}
            <br />
            <time dateTime={new Date(row.at).toISOString()}>
              {write.full(row.at)}
            </time>
            {row.gone && <> · {t.noLongerListed}</>}
          </li>
        ))}
      </ul>
    </section>
  ));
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
      <p>{t.noSubmitted}</p>
    </footer>
  );
}
