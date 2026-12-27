import type { Overview } from '../store/moodle';
import { MOODLE_START } from '../university/monash';
import { Ink } from './ink';
import { useLook } from './look';
import { closeCard, Glass, MoodleLink, WithCard } from './parts';
import { fill } from './texts';

/** The pages in the menu, by the end of their address: `app.html#units`. */
export const PAGES = ['deadlines', 'units'] as const;
export type PageName = (typeof PAGES)[number];

type Props = {
  page: PageName;
  overview: Overview | undefined;
  updating: boolean;
  syncNow: () => void;
};

/** The sources with their state, and the menu. Only what works is in it. */
export function SidePanel({ page, overview, updating, syncNow }: Props) {
  const { t, write, online } = useLook();
  const here = (name: PageName) => (name === page ? 'page' : undefined);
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
          <Moodle overview={overview} />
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
        <h2>{t.allUnits}</h2>
        <a href="#deadlines" aria-current={here('deadlines')}>
          {t.deadlines}
        </a>
        <a href="#units" aria-current={here('units')}>
          {t.manageUnits}
        </a>
      </nav>
    </aside>
  );
}

function Moodle({ overview }: { overview: Overview | undefined }) {
  const { t, write } = useLook();
  const outcome = overview?.lastTry?.outcome;
  const signedOut = outcome === 'signedOut';
  const state = !outcome
    ? t.notReadYet
    : signedOut
      ? t.signedOutState
      : outcome === 'otherAccount'
        ? t.otherAccountState
        : outcome === 'done' || outcome === 'offline'
          ? t.signedIn
          : t.cannotRead;
  const good = state === t.signedIn;
  const read = overview?.hidden ? undefined : overview?.lastRead;
  return (
    <WithCard
      label="Moodle"
      className="source"
      button={
        <>
          <i
            className={good ? 'good' : outcome ? 'bad' : ''}
            aria-hidden="true"
          >
            M
          </i>
          Moodle
          {signedOut && <b>{t.signIn}</b>}
        </>
      }
      buttonProps={{ title: `Moodle: ${state}` }}
    >
      <h3>Moodle</h3>
      <p className="when">
        {state}
        {read && (
          <>
            <br />
            {fill(t.updated, { time: write.since(read.at) })}
          </>
        )}
      </p>
      {read && (
        <p>
          {fill(t.calendarRead, {
            from: write.month(read.from),
            until: write.month(read.until),
          })}
        </p>
      )}
      <div className="actions">
        <MoodleLink path={MOODLE_START} className="button">
          {signedOut ? t.openSignIn : t.openMoodle}
        </MoodleLink>
        <button type="button" className="button" onClick={closeCard}>
          {t.close}
        </button>
      </div>
    </WithCard>
  );
}
