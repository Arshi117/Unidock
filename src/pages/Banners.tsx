import { type ReactNode, type RefObject, useState } from 'react';
import type { Command } from '../core/commands';
import type { UnreadUnit } from '../core/deadlines';
import type { SyncOutcome } from '../core/reading';
import type { SettingChange, Zones } from '../core/settings';
import type { PointInTime } from '../core/time';
import type { Overview } from '../store/moodle';
import { ED_START, MOODLE_START } from '../university/monash';
import { useLook } from './look';
import { MoodleLink } from './parts';
import { fill } from './texts';

type Props = {
  overview: Overview | 'failed' | undefined;
  /** The last press ended because of a fault in Unidock. */
  fault: boolean;
  /** The page names the units whose announcements could not be read. */
  newsNamed: boolean;
  syncNow: () => void;
  /** Whether to tell here that the computer is in another zone (P-16). */
  zoneNotice: boolean;
  send: (command: Command) => Promise<void>;
  /** Takes the focus when the button that was pressed is gone. */
  title: RefObject<HTMLElement | null>;
};

/** One line for each thing the student should know, above what is saved. */
export function Banners({
  overview,
  fault,
  newsNamed,
  syncNow,
  zoneNotice,
  send,
  title,
}: Props) {
  const { t, write, online } = useLook();
  if (overview === 'failed')
    return (
      <div role="status">
        <Banner>{t.storeFailed}</Banner>
      </div>
    );

  const { lastRead, lastTry, hidden, ed, unread = [] } = overview ?? {};
  const since = (at: PointInTime | undefined) =>
    at === undefined
      ? ''
      : ` ${fill(t.showingFrom, { time: write.since(at) })}`;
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
    if (fault)
      return (
        <Banner actions={again}>{t.interrupted + since(lastRead?.at)}</Banner>
      );
    return (
      <>
        {/* Before the first read the page itself asks for Moodle's sign-in. */}
        {(lastRead || lastTry?.outcome !== 'signedOut') &&
          siteTrouble('Moodle', MOODLE_START, lastTry?.outcome, lastRead?.at)}
        {ed?.lastTry?.outcome === 'signedOut' && ed.lastRead === undefined ? (
          <Banner
            actions={
              <MoodleLink path={ED_START} className="button">
                {fill(t.openSite, { site: 'Ed' })}
              </MoodleLink>
            }
          >
            {t.connectEd}
          </Banner>
        ) : (
          siteTrouble('Ed', ED_START, ed?.lastTry?.outcome, ed?.lastRead)
        )}
        {/* Trouble with all of Moodle has its own line already. */}
        {overview?.newsFailed && !newsNamed && lastTry?.outcome === 'done' && (
          <Banner actions={again}>
            {t.newsFailed + since(overview.newsFailed.since)}
          </Banner>
        )}
      </>
    );
  };

  /** Each site has its own line, and the other one goes on (G-02, G-03). */
  const siteTrouble = (
    site: string,
    start: string,
    outcome: SyncOutcome | undefined,
    readAt: PointInTime | undefined,
  ) => {
    const from = since(readAt);
    switch (outcome) {
      case undefined:
      case 'done':
        return null;
      case 'signedOut':
        return (
          <Banner
            actions={
              <>
                <MoodleLink path={start} className="button">
                  {fill(t.openSignIn, { site })}
                </MoodleLink>
                {again}
              </>
            }
          >
            {fill(t.signedOut, { site }) + from}
          </Banner>
        );
      case 'tooMany':
        return <Banner>{fill(t.tooMany, { site }) + from}</Banner>;
      default:
        return (
          <Banner actions={again}>
            {fill(t.cannotReadNow, { site }) + from}
          </Banner>
        );
    }
  };

  return (
    <div role="status">
      {trouble()}
      {!hidden && lastRead && zoneNotice && (
        <ZoneNotice send={send} title={title} />
      )}
      {!hidden && overview?.lists && !lastRead && (
        <Banner quiet>{t.onlyFromEd}</Banner>
      )}
      {unread.length > 0 && <Unread units={unread} syncNow={syncNow} />}
    </div>
  );
}

const NOTICE = {
  asMoodle: 'zoneAsMoodle',
  still: 'zoneStill',
  three: 'zoneThree',
  unknown: 'zoneUnknown',
} as const satisfies Record<NonNullable<Zones['notice']>, string>;

/** The computer shows another time: one press follows it, or keeps this one. */
function ZoneNotice({ send, title }: Pick<Props, 'send' | 'title'>) {
  const { t, write, zones, nameZone } = useLook();
  const [used, setUsed] = useState(false);
  const [failed, setFailed] = useState(false);
  const { shown, moodle, computer, notice, use, keep } = zones;

  const press = async (change: SettingChange) => {
    setFailed(false);
    setUsed(change.name === 'zone');
    try {
      await send({ type: 'changeSetting', ...change });
      title.current?.focus();
    } catch {
      setFailed(true);
    }
  };

  if (!notice)
    return (
      used && (
        <span className="unseen">
          {fill(t.timesNowIn, { zone: write.zone })}
        </span>
      )
    );
  const names = {
    shown: nameZone(shown),
    computer: nameZone(computer),
    ...(moodle ? { moodle: nameZone(moodle) } : {}),
  };
  return (
    <>
      {failed && <Banner>{t.settingFailed}</Banner>}
      <Banner
        quiet
        actions={
          <>
            <button
              type="button"
              className="button"
              onClick={() => press({ name: 'zone', value: use })}
            >
              {fill(t.useZone, { zone: names.computer })}
            </button>
            <button
              type="button"
              className="button"
              onClick={() => press({ name: 'kept', value: keep })}
            >
              {fill(t.keepZone, { zone: names.shown })}
            </button>
          </>
        }
      >
        {fill(t[NOTICE[notice]], names)}
      </Banner>
    </>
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
      .map(({ unit, path, onEd }) => ({
        key: `${path ?? onEd}`,
        name: fill(t.mayBeMore, { unit }),
        path: path ?? `${ED_START}courses/${onEd}/lessons`,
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
