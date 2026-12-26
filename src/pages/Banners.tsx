import { type ReactNode, useState } from 'react';
import type { UnreadUnit } from '../core/deadlines';
import type { Overview } from '../store/moodle';
import { MOODLE_START } from '../university/monash';
import { useLook } from './look';
import { MoodleLink } from './parts';
import { fill } from './texts';

type Props = {
  overview: Overview | 'failed' | undefined;
  /** The last press ended because of a fault in Unidock. */
  fault: boolean;
  syncNow: () => void;
};

/** One line for each thing the student should know, above what is saved. */
export function Banners({ overview, fault, syncNow }: Props) {
  const { t, write, computer, online } = useLook();
  const [knowsZone, setKnowsZone] = useState(false);
  if (overview === 'failed')
    return (
      <div role="status">
        <Banner>{t.storeFailed}</Banner>
      </div>
    );

  const { lastRead, lastTry, hidden, unread = [] } = overview ?? {};
  const from = lastRead
    ? ` ${fill(t.showingFrom, { time: write.since(lastRead.at) })}`
    : '';
  const again = (
    <button type="button" className="button" onClick={syncNow}>
      {t.tryAgain}
    </button>
  );

  const trouble = () => {
    if (!online)
      return (
        <Banner quiet>
          {lastRead && !hidden
            ? fill(t.offlineSince, {
                time: write.named
                  ? write.ago(lastRead.at)
                  : write.since(lastRead.at),
              })
            : t.offline}
        </Banner>
      );
    if (hidden) return null;
    if (fault) return <Banner actions={again}>{t.interrupted + from}</Banner>;
    switch (lastTry?.outcome) {
      case undefined:
      case 'done':
        return null;
      case 'signedOut':
        // Before the first read the page itself asks for it.
        return lastRead ? (
          <Banner
            actions={
              <>
                <MoodleLink path={MOODLE_START} className="button">
                  {t.openSignIn}
                </MoodleLink>
                {again}
              </>
            }
          >
            {t.signedOut + from}
          </Banner>
        ) : null;
      case 'tooMany':
        return <Banner>{t.tooMany + from}</Banner>;
      default:
        return <Banner actions={again}>{t.cannotReadNow + from}</Banner>;
    }
  };

  return (
    <div role="status">
      {trouble()}
      {!hidden && lastRead && computer && !knowsZone && (
        <Banner
          quiet
          actions={
            <button
              type="button"
              className="button"
              onClick={() => setKnowsZone(true)}
            >
              {t.gotIt}
            </button>
          }
        >
          {fill(t.otherZone, { shown: write.zone, computer: computer.zone })}
        </Banner>
      )}
      {unread.length > 0 && <Unread units={unread} syncNow={syncNow} />}
    </div>
  );
}

function Banner({
  quiet = false,
  actions,
  children,
}: {
  quiet?: boolean;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={quiet ? 'banner quiet' : 'banner'}>
      <span>{children}</span>
      {actions}
    </div>
  );
}

const SHOWN = 3;

/** What could not be read, by name, with the way to the original (G-09). */
function Unread({
  units,
  syncNow,
}: {
  units: readonly UnreadUnit[];
  syncNow: () => void;
}) {
  const { t } = useLook();
  const [all, setAll] = useState(false);
  const items = units.flatMap((unit) => unit.items);
  // A unit is named itself where something unknown may be missing.
  const links = [
    ...items.map(({ id, name, path }) => ({ key: id, name, path })),
    ...units
      .filter((unit) => !unit.complete)
      .map(({ unit, path }) => ({
        key: path,
        name: fill(t.mayBeMore, { unit }),
        path,
      })),
  ];
  const shown = all ? links : links.slice(0, SHOWN);
  const heading =
    items.length === 0
      ? t.unreadUnits
      : items.length === 1
        ? t.unreadOne
        : fill(t.unreadItems, { n: items.length });
  return (
    <Banner
      actions={
        <>
          {links.length > shown.length && (
            <button
              type="button"
              className="button"
              onClick={() => setAll(true)}
            >
              {fill(t.showMore, { n: links.length - shown.length })}
            </button>
          )}
          <button type="button" className="button" onClick={syncNow}>
            {t.syncNow}
          </button>
        </>
      }
    >
      {heading}{' '}
      {shown.map(({ key, name, path }, i) => (
        <span key={key}>
          {i > 0 && t.comma}
          <MoodleLink path={path}>{name}</MoodleLink>
        </span>
      ))}
    </Banner>
  );
}
