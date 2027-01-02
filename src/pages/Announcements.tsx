import { type RefObject, useEffect, useId, useRef, useState } from 'react';
import {
  type AnnouncementRow,
  type Days,
  filtered,
  inDays,
  type NewsFilter,
  type Announcements as Saved,
  unitsOf,
} from '../core/announcements';
import type { PointInTime } from '../core/time';
import type { Site } from '../core/units';
import { Cleaned } from './Cleaned';
import { Ink } from './ink';
import { useLook } from './look';
import { closeCard, MoodleLink, Panel, type Start, WithCard } from './parts';
import { UnitCode } from './playing';
import { fill } from './texts';

export const NAMES: Record<Site, string> = { moodle: 'Moodle', ed: 'Ed' };
/** So many stand there before "Show more", and so many more with each press. */
const SHOWN = 25;

type Props = {
  saved: Saved | undefined;
  /** From when the saved ones are, of the units that could not be read. */
  failedSince: PointInTime | undefined;
  filter: NewsFilter;
  /** The zone that says which day it is. */
  timeZone: string;
  updating: boolean;
  /** The first read of Ed is under way. */
  edLoading: boolean;
  syncNow: () => void;
  /** The one that was pressed in the search, until it is shown here. */
  start?: RefObject<Start | undefined>;
};

/**
 * The staff announcements (S-05): the list on the left, the opened one on the
 * right. Opening one never marks it read (P-06).
 */
export function Announcements({
  saved,
  failedSince,
  filter,
  timeZone,
  updating,
  edLoading,
  syncNow,
  start,
}: Props) {
  const { t, now } = useLook();
  const [openId, setOpenId] = useState(() => {
    const from = start?.current;
    return from && 'news' in from ? (from.news as string) : undefined;
  });
  const [most, setMost] = useState(() => {
    const at = saved?.rows.findIndex(({ id }) => id === openId) ?? 0;
    return Math.max(SHOWN, at + 1);
  });
  useEffect(() => {
    if (start?.current && 'news' in start.current) start.current = undefined;
  }, [start]);
  const title = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLDivElement>(null);
  /** Where the focus goes after the next change: the text, or a line. */
  const goTo = useRef<'title' | number>(undefined);
  useEffect(() => {
    const to = goTo.current;
    goTo.current = undefined;
    if (to === 'title') title.current?.focus();
    else if (to !== undefined)
      list.current?.querySelectorAll<HTMLElement>('.notice')[to]?.focus();
  });

  if (!saved)
    return (
      <Panel className="notices empty">
        <p>{t.notReadYet}</p>
      </Panel>
    );
  const rows = filtered(saved.rows, filter, openId);
  const open = rows.find((row) => row.id === openId) ?? rows[0];
  const unread = rows.filter((row) => !row.read).length;
  const loading = loadingSite(saved, updating, edLoading);
  const missing = (
    <Missing
      saved={saved}
      failedSince={failedSince}
      loading={loading}
      updating={updating}
      syncNow={syncNow}
    />
  );
  if (!open) {
    const { rows: all, notRead, failed, elsewhere } = saved;
    // What was not read is never shown as nothing there.
    const isKnown =
      notRead.length + failed.length + elsewhere.length === 0 && !loading;
    return (
      <>
        {missing}
        {(all.length > 0 || isKnown) && (
          <Panel className="notices empty">
            <div className="heading">
              <h2>{t.announcements}</h2>
            </div>
            <p>
              {all.length === 0
                ? t.noAnnouncements
                : filter.unreadOnly
                  ? t.nothingUnread
                  : t.noAnnouncementsHere}
            </p>
          </Panel>
        )}
      </>
    );
  }

  const show = (row: AnnouncementRow) => {
    // In one column the text stands above the list, out of sight.
    if (matchMedia('(width < 1000px)').matches) {
      if (row === open) title.current?.focus();
      else goTo.current = 'title';
    }
    setOpenId(row.id);
  };
  const showMore = () => {
    // The button may be gone: go on with the first new line.
    goTo.current = most;
    setMost(most + SHOWN);
  };
  const left = rows.length - most;
  return (
    <>
      {missing}
      <div className="feed">
        <Panel className="notices">
          <div className="heading">
            <h2>
              {unread > 0 ? fill(t.unreadCount, { n: unread }) : t.allRead}
            </h2>
          </div>
          <div ref={list}>
            {inDays(rows.slice(0, most), now, timeZone).map((days) => (
              <Day key={days.rows[0]?.id} days={days} open={open} show={show} />
            ))}
          </div>
          {left > 0 && (
            <button type="button" className="button more" onClick={showMore}>
              {fill(t.showMore, { n: Math.min(left, SHOWN) })}
            </button>
          )}
        </Panel>
        <Reader key={open.id} row={open} title={title} />
      </div>
    </>
  );
}

/** One day, or a longer time further back, with what was posted then. */
function Day({
  days: { kind, at, rows },
  open,
  show,
}: {
  days: Days;
  open: AnnouncementRow;
  show: (row: AnnouncementRow) => void;
}) {
  const { t, write } = useLook();
  const id = useId();
  const near = write.near(at);
  const heading =
    kind === 'lastWeek'
      ? t.lastWeek
      : kind === 'month'
        ? write.month(at)
        : [t.today, t.yesterday].includes(near)
          ? near
          : write.title(at);
  const zone = write.named ? fill(t.inZone, { zone: write.zone }) : '';
  return (
    <>
      <h3 id={id}>{heading}</h3>
      <ul aria-labelledby={id}>
        {rows.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className={row.read ? 'notice' : 'notice unread'}
              aria-current={row === open}
              onClick={() => show(row)}
            >
              <span className="icon" aria-hidden="true">
                <Ink name={row.read ? 'openLetter' : 'letter'} />
              </span>
              <span>
                <b>{row.title || t.noTitle}</b>
                <small>
                  {!row.read && (
                    <>
                      <em>{t.unread}</em>
                      {t.comma}
                    </>
                  )}
                  {NAMES[row.site]}
                  {t.comma}
                  {kind === 'day'
                    ? write.clock(row.postedAt) + zone
                    : write.since(row.postedAt)}
                </small>
              </span>
              <span className="unit">{row.unit}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** What is not in the list, and why, with the way to it. */
export function Missing({
  saved: { notRead, failed, elsewhere },
  failedSince,
  loading,
  updating,
  syncNow,
}: {
  saved: Saved;
  failedSince: PointInTime | undefined;
  loading: Site | undefined;
  updating: boolean;
  syncNow: () => void;
}) {
  const { t, write, online } = useLook();
  return (
    <div role="status">
      {loading && (
        <div className="banner quiet">
          <span>{fill(t.stillLoading, { site: NAMES[loading] })}</span>
        </div>
      )}
      {failed.length > 0 && !updating && (
        <div className="banner">
          <span>
            {failed.length === 1
              ? t.newsUnreadOne
              : fill(t.newsUnreadMany, { n: failed.length })}{' '}
            {failed.map(({ unit, path }, n) => (
              <span key={path}>
                {n > 0 && t.comma}
                <MoodleLink path={path}>{unit}</MoodleLink>
              </span>
            ))}
            {failedSince !== undefined && (
              <>
                <br />
                {fill(t.showingFrom, { time: write.since(failedSince) })}
              </>
            )}
          </span>
          <button
            type="button"
            className="button"
            disabled={!online}
            onClick={syncNow}
          >
            {t.syncNow}
          </button>
        </div>
      )}
      {notRead.length > 0 && !loading && (
        <div className="banner quiet">
          <span>{fill(t.unitsNotRead, { units: notRead.join(t.comma) })}</span>
        </div>
      )}
      {/* Unidock does not open these, so that it changes nothing there. */}
      {elsewhere.length > 0 && (
        <div className="banner quiet">
          <Elsewhere forums={elsewhere} />
        </div>
      )}
    </div>
  );
}

/** The forums that only Moodle shows, each a link. */
export function Elsewhere({ forums }: { forums: Saved['elsewhere'] }) {
  const { t } = useLook();
  return (
    <span>
      {t.onlyOnMoodle}{' '}
      {forums.map(({ unit, name, path }, n) => (
        <span key={path}>
          {n > 0 && t.comma}
          <MoodleLink path={path}>
            {unit} {name ?? t.forums}
          </MoodleLink>
        </span>
      ))}
    </span>
  );
}

/** Whose announcements are on their way for the first time. */
export const loadingSite = (
  saved: Saved,
  updating: boolean,
  edLoading: boolean,
): Site | undefined =>
  edLoading ? 'ed' : updating && saved.noneOnMoodle ? 'moodle' : undefined;

const SITES = [undefined, 'moodle', 'ed'] as const;

/** By source, by unit, and only the unread ones. */
export function NewsFilters({
  rows,
  filter,
  choose,
}: {
  rows: readonly AnnouncementRow[];
  filter: NewsFilter;
  choose: (filter: NewsFilter) => void;
}) {
  const { t } = useLook();
  const { unit: chosen, site: from, unreadOnly = false } = filter;
  const all = { unit: undefined, name: t.everyUnit, n: rows.length };
  return (
    <div className="filters">
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms */}
      <div role="group" className="choice" aria-label={t.source}>
        {SITES.map((site) => (
          <button
            key={site ?? 'both'}
            type="button"
            aria-pressed={site === from}
            onClick={() => choose({ ...filter, site })}
          >
            {site ? NAMES[site] : t.bothSites}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="button"
        aria-pressed={unreadOnly}
        onClick={() => choose({ ...filter, unreadOnly: !unreadOnly })}
      >
        {unreadOnly && <span aria-hidden="true">✓ </span>}
        {t.unreadOnly}
      </button>
      <WithCard
        label={t.allUnits}
        className="filter"
        cardClass="card menu"
        button={
          <>
            {chosen ?? t.allUnits} <Ink name="down" className="sign" />
          </>
        }
        buttonProps={{ className: 'button' }}
      >
        {[all, ...unitsOf(rows)].map(({ unit, name, n }) => (
          <button
            key={unit ?? 'all'}
            type="button"
            aria-pressed={unit === chosen}
            onClick={(event) => {
              choose({ ...filter, unit });
              closeCard(event);
            }}
          >
            <b>{unit ?? t.all}</b>
            <span>{name}</span>
            {n}
          </button>
        ))}
      </WithCard>
    </div>
  );
}

/** Before the first read: it never looks like nothing was announced. */
export function NewsLoading() {
  const { t } = useLook();
  return (
    <div className="feed" aria-busy="true">
      {[9, 4].map((bars, n) => (
        <Panel key={bars} className="notices">
          <div className="heading">{n === 0 && <h2>{t.announcements}</h2>}</div>
          <div className="bars">
            {Array.from({ length: bars }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: they are all alike
              <i key={i} />
            ))}
          </div>
        </Panel>
      ))}
    </div>
  );
}

function Reader({
  row,
  title,
}: {
  row: AnnouncementRow;
  title: RefObject<HTMLHeadingElement | null>;
}) {
  const { t, write } = useLook();
  const id = useId();
  const site = NAMES[row.site];
  return (
    <Panel className="reader">
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a long text is scrolled by keyboard */}
      <section className="scroll" aria-labelledby={id} tabIndex={0}>
        <p className="from">
          {site}
          {t.comma}
          {row.unit} {row.unitName}
        </p>
        <h2 id={id} ref={title} tabIndex={-1}>
          {row.title || t.noTitle}
        </h2>
        <p className="posted">
          {fill(t.posted, {
            time: write.full(row.postedAt),
            state: row.read ? t.read : t.unread,
          })}
          {row.gone && (
            <>
              <br />
              {fill(t.noLongerOn, { site })}
            </>
          )}
        </p>
        <UnitCode value={row.unit}>
          <Cleaned html={row.html} link={row.link} site={site} />
        </UnitCode>
        <div className="actions">
          <MoodleLink path={row.link} className="button">
            {fill(t.openOn, { site })}
          </MoodleLink>
        </div>
      </section>
    </Panel>
  );
}
