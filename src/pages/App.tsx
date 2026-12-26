import { useEffect, useMemo, useRef, useState } from 'react';
import type { Command } from '../core/commands';
import { isRunning } from '../core/schedule';
import type { Overview } from '../store/moodle';
import { MOODLE_START } from '../university/monash';
import { Banners } from './Banners';
import { Below, Deadlines, Loading, UnitFilter } from './Deadlines';
import { dateWriter, zoneShown } from './dates';
import { type Look, LookProvider, useNow, useOnline } from './look';
import { MoodleLink, Panel } from './parts';
import { feelPresses } from './press';
import { SidePanel } from './SidePanel';
import { fill, type Language, type Texts, texts } from './texts';
import { isNight, turnTo } from './theme';

type Props = {
  language: Language;
  /** The computer's. */
  timeZone: string;
  /** Calls back with the saved data, now and after every change. */
  watch: (show: (overview: Overview) => void, fail: () => void) => () => void;
  /** Asks the background program; fails when it stopped before the end. */
  send: (command: Command) => Promise<void>;
};

export function App({ language, timeZone, watch, send }: Props) {
  const [overview, setOverview] = useState<Overview | 'failed'>();
  const [pressed, setPressed] = useState(false);
  /** Which was the last try when a press failed. A later one makes it old. */
  const [faultAfter, setFaultAfter] = useState<number>();
  const [unitId, setUnitId] = useState<number>();
  const page = useRef<HTMLElement>(null);
  const online = useOnline();
  const now = useNow();
  const night = isNight(now);
  const t = texts[language];

  useEffect(() => watch(setOverview, () => setOverview('failed')), [watch]);
  useEffect(() => turnTo(night), [night]);
  useEffect(feelPresses, []);
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = `${t.deadlines} · Unidock`;
  }, [language, t]);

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

  const { lists } = saved ?? {};
  // A unit that has left the lists does not stay chosen.
  const chosen =
    lists &&
    Object.values(lists).some((rows) =>
      rows.some((row) => row.unitId === unitId),
    )
      ? unitId
      : undefined;

  return (
    <LookProvider value={look}>
      <div className="ground" aria-hidden="true" />
      <SidePanel overview={saved} updating={updating} syncNow={syncNow} />
      <main ref={page}>
        <div className="top">
          <h1>{look.write.title(now)}</h1>
          {lists && (
            <UnitFilter lists={lists} unitId={chosen} choose={setUnitId} />
          )}
        </div>
        <Banners
          overview={overview}
          fault={faultAfter === lastTry}
          syncNow={syncNow}
        />
        {saved?.hidden ? (
          <OtherAccount t={t} />
        ) : lists ? (
          <Deadlines
            lists={lists}
            timeZone={moodleZone ?? timeZone}
            unitId={chosen}
          />
        ) : saved && (updating || !saved.lastTry) && online ? (
          <Loading />
        ) : (
          saved?.lastTry?.outcome === 'signedOut' && (
            <FirstSignIn t={t} syncNow={syncNow} />
          )
        )}
      </main>
      <Below page={page} />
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
          {t.openSignIn}
        </MoodleLink>
        <button type="button" className="button" onClick={syncNow}>
          {t.tryAgain}
        </button>
      </div>
    </Panel>
  );
}

function OtherAccount({ t }: { t: Texts }) {
  return (
    <Panel className="message">
      <h2>{t.otherAccountTitle}</h2>
      <p>{t.otherAccount}</p>
    </Panel>
  );
}
