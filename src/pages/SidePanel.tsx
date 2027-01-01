import type { ReactNode } from 'react';
import { itemPath } from '../core/material';
import type { SyncOutcome } from '../core/reading';
import type { PointInTime } from '../core/time';
import type { UnitKey } from '../core/units';
import type { Overview } from '../store/moodle';
import { ED_START, MOODLE_START } from '../university/monash';
import { Ink } from './ink';
import { useLook } from './look';
import { closeCard, Glass, MoodleLink, unitAddress, WithCard } from './parts';
import { fill } from './texts';

/** The pages in the menu, by the end of their address: `app.html#units`. */
export const PAGES = [
  'today',
  'deadlines',
  'announcements',
  'units',
  'support',
  'settings',
  'search',
] as const;
export type PageName = (typeof PAGES)[number];

type Props = {
  /** The one that is shown: a page, or that of a unit. */
  page: PageName | UnitKey;
  overview: Overview | undefined;
  updating: boolean;
  syncNow: () => void;
  box: Box;
  /** Enter: on to the results. */
  toResults: () => void;
};

type Box = Readonly<{
  value: string;
  /** It may be needed soon. */
  want: () => void;
  type: (words: string, isComposing: boolean) => void;
}>;

/** The sources with their state, and the menu. Only what works is in it. */
export function SidePanel({
  page,
  overview,
  updating,
  syncNow,
  box,
  toResults,
}: Props) {
  const { t, write, online } = useLook();
  const here = (name: PageName | UnitKey) =>
    name === page ? 'page' : undefined;
  const units = overview?.units?.semester ?? [];
  const updated = overview?.lastRead;
  const state = updating
    ? t.updating
    : !online
      ? t.offline
      : updated && !overview.hidden
        ? fill(t.updated, {
            time: write.named ? write.ago(updated.at) : write.since(updated.at),
          })
        : '';
  return (
    <aside className="side glass">
      <Glass />
      <div className="rail">
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms */}
        <div role="group" aria-label={t.sources}>
          <Moodle overview={overview} updating={updating} />
          <Ed overview={overview} />
          <Echo360 overview={overview} />
        </div>
        <div className="sync">
          <button
            type="button"
            onClick={syncNow}
            aria-disabled={updating || !online}
          >
            <i className={updating ? 'spin' : ''} aria-hidden="true">
              <Ink name="sync" />
            </i>
            {t.syncNow}
          </button>
          <span role="status">{state}</span>
        </div>
      </div>
      <nav aria-label={t.mainMenu}>
        <search className="find">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              toResults();
            }}
          >
            <Ink name="search" />
            <input
              type="search"
              aria-label={t.search}
              value={box.value}
              autoComplete="off"
              spellCheck={false}
              maxLength={200}
              onFocus={box.want}
              onChange={({ target, nativeEvent }) =>
                box.type(
                  target.value,
                  'isComposing' in nativeEvent &&
                    nativeEvent.isComposing === true,
                )
              }
              onCompositionEnd={({ currentTarget }) =>
                box.type(currentTarget.value, false)
              }
            />
          </form>
        </search>
        <h2>{t.allUnits}</h2>
        <a href="#today" aria-current={here('today')}>
          {t.today}
        </a>
        <a href="#deadlines" aria-current={here('deadlines')}>
          {t.deadlines}
        </a>
        <a href="#announcements" aria-current={here('announcements')}>
          {t.announcements}
        </a>
        {units.length > 0 && <h2>{t.semester}</h2>}
        {units.length > 0 && (
          <ul>
            {units.map(({ id, code, name }) => (
              <li key={id}>
                <a href={unitAddress(id)} aria-current={here(id)}>
                  <b>{code}</b>
                  <span>{name}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
        <a href="#units" aria-current={here('units')}>
          {t.manageUnits}
        </a>
        <a href="#support" aria-current={here('support')}>
          {t.support}
        </a>
        <a href="#settings" className="apart" aria-current={here('settings')}>
          {t.settings}
        </a>
      </nav>
    </aside>
  );
}

type SourceProps = {
  name: 'Moodle' | 'Ed' | 'Echo360';
  start: string;
  outcome: SyncOutcome | undefined;
  readAt: PointInTime | undefined;
  /** Nothing was ever read, because the student has not opened it yet. */
  unconnected?: boolean;
  /** Its first read is under way. */
  loading?: boolean;
  /** What else there is to know about the last read. */
  children?: ReactNode;
};

function Source({
  name,
  start,
  outcome,
  readAt,
  unconnected = false,
  loading = false,
  children,
}: SourceProps) {
  const { t, write } = useLook();
  const signedOut = outcome === 'signedOut';
  const state = !outcome
    ? loading
      ? t.loadingShort
      : t.notReadYet
    : unconnected
      ? t.notConnected
      : signedOut
        ? t.signedOutState
        : outcome === 'otherAccount'
          ? t.otherAccountState
          : outcome === 'done' || outcome === 'offline'
            ? t.signedIn
            : t.cannotRead;
  const good = state === t.signedIn;
  const short = state === t.cannotRead ? t.cannotReadShort : undefined;
  return (
    <WithCard
      label={name}
      className={`source ${name.toLowerCase()}`}
      button={
        <>
          <i
            className={good ? 'good' : outcome ? 'bad' : ''}
            aria-hidden="true"
          >
            {name[0]}
          </i>
          {name}
          {signedOut && <b>{unconnected ? t.connect : t.signIn}</b>}
          {(short ?? (loading && state)) && <small>{short ?? state}</small>}
        </>
      }
      buttonProps={{ title: `${name}: ${state}` }}
    >
      <h3>{name}</h3>
      <p className="when">
        {state}
        {readAt !== undefined && (
          <>
            <br />
            {fill(t.updated, { time: write.since(readAt) })}
          </>
        )}
      </p>
      {children}
      <div className="actions">
        <MoodleLink path={start} className="button">
          {fill(signedOut && !unconnected ? t.openSignIn : t.openSite, {
            site: name,
          })}
        </MoodleLink>
        <button type="button" className="button" onClick={closeCard}>
          {t.close}
        </button>
      </div>
    </WithCard>
  );
}

function Moodle({
  overview,
  updating,
}: {
  overview: Overview | undefined;
  updating: boolean;
}) {
  const { t, write, online } = useLook();
  const read = overview?.hidden ? undefined : overview?.lastRead;
  return (
    <Source
      name="Moodle"
      start={MOODLE_START}
      outcome={overview?.lastTry?.outcome}
      loading={updating && online && !overview?.lastTry}
      readAt={read?.at}
    >
      {read && (
        <p>
          {fill(t.calendarRead, {
            from: write.month(read.from),
            until: write.month(read.until),
          })}
        </p>
      )}
    </Source>
  );
}

/** Ed is asked as soon as the page opens, so no try yet means the first one. */
export const isEdLoading = (overview: Overview | undefined, online: boolean) =>
  online && overview !== undefined && !overview.hidden && !overview.ed.lastTry;

function Ed({ overview }: { overview: Overview | undefined }) {
  const { t, online } = useLook();
  const { lastTry, lastRead } = overview?.ed ?? {};
  const unconnected =
    lastTry?.outcome === 'signedOut' &&
    lastRead === undefined &&
    !overview?.hidden;
  return (
    <Source
      name="Ed"
      start={ED_START}
      outcome={lastTry?.outcome}
      readAt={lastRead}
      unconnected={unconnected}
      loading={isEdLoading(overview, online)}
    >
      {unconnected && <p>{t.connectEd}</p>}
    </Source>
  );
}

/** It joins once a unit was asked for its lecture recordings. */
function Echo360({ overview }: { overview: Overview | undefined }) {
  const echo = overview?.hidden ? undefined : overview?.echo;
  return (
    echo && (
      <Source
        name="Echo360"
        // Only the link on Moodle signs in there.
        start={itemPath({ id: echo.link, module: 'lti' })}
        outcome={echo.lastTry.outcome}
        readAt={echo.lastRead}
      />
    )
  );
}
