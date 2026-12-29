import type { ReactNode, RefObject } from 'react';
import type {
  AnnouncementRow,
  Announcements as Saved,
} from '../core/announcements';
import { onToday } from '../core/boxes';
import type { Command } from '../core/commands';
import type { DeadlineLists } from '../core/deadlines';
import type { PointInTime } from '../core/time';
import { Elsewhere, loadingSite, Missing, NAMES } from './Announcements';
import { Cleaned } from './Cleaned';
import {
  Heading,
  Marking,
  Moment,
  Timeline,
  useMarking,
  WIDE,
} from './Deadlines';
import { Ink } from './ink';
import { useLook } from './look';
import { closeCard, MoodleLink, Panel, Short, WithCard } from './parts';
import { fill } from './texts';

/** So many unread announcements stand there before "Show more". */
const SHOWN = 9;
const NOTHING: DeadlineLists = {
  check: [],
  dated: [],
  noDate: [],
  done: [],
  suggested: [],
};

type Props = {
  /** Undefined before the first read of Moodle, as `saved` before any. */
  lists: DeadlineLists | undefined;
  saved: Saved | undefined;
  /** From when the saved ones are, of the units that could not be read. */
  failedSince: PointInTime | undefined;
  updating: boolean;
  /** The first read of Ed is under way. */
  edLoading: boolean;
  syncNow: () => void;
  send: (command: Command) => Promise<void>;
  /** Takes the focus when the row that was marked is gone. */
  title: RefObject<HTMLElement | null>;
};

/**
 * Today (S-03), the first page. New grades and new materials have no panel
 * until Unidock reads them: an empty one would say that there are none (H-03).
 */
export function Today({
  lists,
  saved,
  failedSince,
  updating,
  edLoading,
  syncNow,
  send,
  title,
}: Props) {
  const { t } = useLook();
  const { mark, news } = useMarking(lists ?? NOTHING, send, title);
  const newsLoading = !saved && (updating || edLoading);
  return (
    <Marking value={mark}>
      <div role="status">{news}</div>
      {saved && (
        // What concerns only some units stands below the list itself.
        <Missing
          saved={{ ...saved, notRead: [], elsewhere: [] }}
          failedSince={failedSince}
          loading={loadingSite(saved, updating, edLoading)}
          updating={updating}
          syncNow={syncNow}
        />
      )}
      <div className="today">
        {lists ? (
          <Due lists={lists} />
        ) : (
          updating && <Bars title={t.dueSoon} n={9} className="due" />
        )}
        {saved ? (
          <Unread saved={saved} />
        ) : newsLoading ? (
          <Bars title={t.unreadNews} n={4} />
        ) : (
          lists && (
            <Panel>
              <Title>{t.unreadNews}</Title>
              <p className="note">{t.notReadYet}</p>
            </Panel>
          )
        )}
      </div>
    </Marking>
  );
}

const Title = ({
  children,
  count,
}: {
  children: string;
  count?: ReactNode;
}) => (
  <div className="heading">
    <h2>{children}</h2>
    {count && <span>{count}</span>}
  </div>
);

/** What is past has a box of its own, above what is still to come (P-29). */
function Due({ lists }: { lists: DeadlineLists }) {
  const { t, now, write } = useLook();
  const { check, overdue, coming } = onToday(lists, now);
  const count = [
    coming.length > 0 && fill(t.comingCount, { n: coming.length }),
    check.length > 0 && fill(t.checkCount, { n: check.length }),
  ].filter(Boolean);
  return (
    <div className="dues">
      {overdue.length > 0 && (
        <Panel className="overdue">
          <Heading n={overdue.length} late>
            {t.overdue}
          </Heading>
          <Timeline rows={[]}>
            <Short rows={overdue} cap={WIDE} due latest>
              {(row) => (
                <Moment
                  row={row}
                  day={write.shortDay(row.dates[0] ?? now)}
                  first
                  state="late"
                />
              )}
            </Short>
          </Timeline>
        </Panel>
      )}
      <Panel className="due">
        <Title count={count.join(t.comma)}>{t.dueSoon}</Title>
        <Timeline rows={coming}>
          {check.length > 0 && (
            <Short rows={check} cap={WIDE} due>
              {(row, n) => (
                <Moment
                  row={row}
                  day={t.withoutDate}
                  first={n === 0}
                  state="check"
                />
              )}
            </Short>
          )}
        </Timeline>
      </Panel>
    </div>
  );
}

/** Opening one marks nothing read, here or on its site (P-06). */
function Unread({ saved: { rows, notRead, elsewhere } }: { saved: Saved }) {
  const { t } = useLook();
  const unread = rows.filter((row) => !row.read);
  return (
    <Panel>
      <Title count={unread.length || undefined}>{t.unreadNews}</Title>
      <Short rows={unread} cap={SHOWN}>
        {(row) => <Letter row={row} />}
      </Short>
      {notRead.length > 0 && (
        <p className="note">
          {fill(t.unitsNotRead, { units: notRead.join(t.comma) })}
        </p>
      )}
      {elsewhere.length > 0 && (
        <p className="note">
          <Elsewhere forums={elsewhere} />
        </p>
      )}
    </Panel>
  );
}

function Letter({ row }: { row: AnnouncementRow }) {
  const { t, write, online } = useLook();
  const site = NAMES[row.site];
  const name = row.title || t.noTitle;
  return (
    <WithCard
      label={name}
      cardClass="card letter"
      lazy
      button={
        <>
          <span className="icon" aria-hidden="true">
            <Ink name="letter" />
          </span>
          <b>{name}</b>
          <span className="unit">{row.unit}</span>
        </>
      }
      buttonProps={{ className: 'notice' }}
    >
      <p className="kind">
        {[t.announcement, `${row.unit} ${row.unitName}`].join(t.comma)}
      </p>
      <h3>{name}</h3>
      <p className="when">
        {fill(t.posted, { time: write.full(row.postedAt), state: t.unread })}
        {row.gone && (
          <>
            <br />
            {fill(t.noLongerOn, { site })}
          </>
        )}
      </p>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a long text is scrolled by keyboard */}
      <section className="words" aria-label={name} tabIndex={0}>
        <Cleaned html={row.html} link={row.link} site={site} />
      </section>
      <div className="actions">
        <MoodleLink path={row.link} className="button">
          {fill(t.openOn, { site })}
        </MoodleLink>
        <button type="button" className="button" onClick={closeCard}>
          {t.close}
        </button>
        {!online && <span className="need">{t.needsConnection}</span>}
      </div>
    </WithCard>
  );
}

/** Before the first read: it never looks as if nothing is there. */
function Bars({
  title,
  n,
  className = '',
}: {
  title: string;
  n: number;
  className?: string;
}) {
  return (
    <Panel className={className} busy>
      <Title>{title}</Title>
      <div className="bars">
        {Array.from({ length: n }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: they are all alike
          <i key={i} />
        ))}
      </div>
    </Panel>
  );
}
