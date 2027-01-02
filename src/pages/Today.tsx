import { type ReactNode, type RefObject, useMemo, useState } from 'react';
import type {
  AnnouncementRow,
  Announcements as Saved,
} from '../core/announcements';
import { onToday } from '../core/boxes';
import type { Command } from '../core/commands';
import type { DeadlineLists } from '../core/deadlines';
import { type Graded, newGrades } from '../core/grades';
import {
  itemPath,
  materialToDo,
  mayMark,
  mayMarkLesson,
  type ToDo,
  whatIsSaid,
} from '../core/material';
import type { PointInTime } from '../core/time';
import type { Stocks } from '../store/material';
import { MOODLE_ORIGIN } from '../university/monash';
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
import { MarkOf } from './Grades';
import { Ink } from './ink';
import { useLook } from './look';
import {
  closeCard,
  lessonAddress,
  type Markable,
  MarkButton,
  MoodleLink,
  Panel,
  Short,
  type Start,
  unitAddress,
  useMarks,
  WithCard,
} from './parts';
import { UnitCode } from './playing';
import { fill } from './texts';
import { addressOf, kindOf, titleOf } from './Unit';
import { isHere } from './Viewer';

/** So many unread announcements stand there before "Show more". */
const SHOWN = 9;
/** And so many pieces of material (P-30). */
const TO_DO = 4;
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
  /** The material of this semester, once Moodle was read. */
  stocks: Stocks | undefined;
  /** Takes what was pressed along to the page of its unit. */
  start: RefObject<Start | undefined>;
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
 * Today (S-03), the first page.
 */
export function Today({
  lists,
  saved,
  stocks,
  start,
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
        <div className="dues">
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
          {stocks ? (
            <Grades stocks={stocks} />
          ) : updating ? (
            <Bars title={t.newGrades} n={1} />
          ) : (
            lists && (
              <Panel>
                <Title>{t.newGrades}</Title>
                <p className="note">{t.notReadYet}</p>
              </Panel>
            )
          )}
          {stocks ? (
            <Materials
              stocks={stocks}
              lists={lists}
              send={send}
              start={start}
            />
          ) : updating ? (
            <Bars title={t.materialsToDo} n={4} />
          ) : (
            lists && (
              <Panel>
                <Title>{t.materialsToDo}</Title>
                <p className="note">{t.notReadYet}</p>
              </Panel>
            )
          )}
        </div>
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
        <UnitCode value={row.unit}>
          <Cleaned html={row.html} link={row.link} site={site} />
        </UnitCode>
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

/** What Moodle says was graded in the last 24 hours (P-13). */
function Grades({ stocks: { graded, gradesUnread } }: { stocks: Stocks }) {
  const { t, now } = useLook();
  const rows = newGrades(graded, now).map((one) => ({
    ...one,
    id: `${one.unit.id}/${one.item.id}`,
  }));
  return (
    <Panel>
      <Title count={rows.length || undefined}>{t.newGrades}</Title>
      <Short rows={rows} cap={SHOWN}>
        {(row) => <NewGrade row={row} />}
      </Short>
      {gradesUnread.length > 0 && (
        <p className="note">
          {fill(t.gradesNotRead, { units: gradesUnread.join(t.comma) })}
        </p>
      )}
    </Panel>
  );
}

function NewGrade({ row: { unit, item, at } }: { row: Graded }) {
  const { t, write, online } = useLook();
  const path = `/mod/assign/view.php?id=${item.cmid}`;
  return (
    <WithCard
      label={item.name}
      cardClass="card letter"
      lazy
      button={
        <>
          <span className="icon" aria-hidden="true">
            <Ink name="assignment" />
          </span>
          <span>
            <b>{item.name}</b>
            <small>{unit.code}</small>
          </span>
          <span className="score">
            <MarkOf item={item} />
          </span>
        </>
      }
      buttonProps={{ className: 'notice graded' }}
    >
      <p className="kind">
        {[t.grade, `${unit.code} ${unit.name}`].join(t.comma)}
      </p>
      <h3>{item.name}</h3>
      <p className="when">
        <b>
          <MarkOf item={item} />
        </b>
        <br />
        {fill(t.gradedAt, { time: write.full(at) })}
      </p>
      {item.feedback && (
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a long text is scrolled by keyboard
        <section className="words" aria-label={item.name} tabIndex={0}>
          <Cleaned
            html={item.feedback}
            link={new URL(path, MOODLE_ORIGIN).href}
            site="Moodle"
          />
        </section>
      )}
      <div className="actions">
        <a className="button" href={unitAddress(unit.id, 'grades')}>
          {t.allGrades}
        </a>
        <MoodleLink path={path} className="button">
          {t.openOnMoodle}
        </MoodleLink>
        <button type="button" className="button" onClick={closeCard}>
          {t.close}
        </button>
        {!online && <span className="need">{t.needsConnection}</span>}
      </div>
    </WithCard>
  );
}

/** All material that is not done, the current week first (P-30). */
function Materials({
  stocks: { units, ticks, notRead, old, isAll },
  lists,
  send,
  start,
}: Pick<Props, 'lists' | 'send' | 'start'> & { stocks: Stocks }) {
  const { t, now } = useLook();
  const rows = useMemo(
    () =>
      materialToDo(
        units,
        whatIsSaid(
          ticks,
          lists,
          now,
          units.flatMap(({ list }) => list?.lessons ?? []),
        ),
      ),
    [units, ticks, lists, now],
  );
  /**
   * The one that was marked last stays in its place, so that a wrong press can
   * be taken back there.
   */
  const [kept, setKept] = useState<{ row: ToDo; at: number }>();
  const isIn = (id: string) => rows.some((row) => row.id === id);
  const { mark, said } = useMarks(send, ({ id }) => !isIn(id));
  const shown =
    kept && !isIn(kept.row.id) ? rows.toSpliced(kept.at, 0, kept.row) : rows;
  const press = (row: ToDo) => (piece: Markable, done: boolean) => {
    if (done) setKept({ row, at: rows.indexOf(row) });
    void mark(piece, done);
  };
  return (
    <Panel>
      <Title count={rows.length || undefined}>{t.materialsToDo}</Title>
      <div role="status">{said}</div>
      <Short rows={shown} cap={TO_DO}>
        {(row) => (
          <Material
            row={row}
            isMarked={!isIn(row.id)}
            mark={press(row)}
            open={() => {
              start.current = row;
            }}
          />
        )}
      </Short>
      {shown.length === 0 && isAll && <p className="note">{t.nothingLeft}</p>}
      {notRead.length > 0 && (
        <p className="note">
          {fill(t.unitsNotRead, { units: notRead.join(t.comma) })}
        </p>
      )}
      {old.length > 0 && (
        <p className="note">{fill(t.unitsOld, { units: old.join(t.comma) })}</p>
      )}
    </Panel>
  );
}

/** One piece of material. It opens as in the page of its unit. */
function Material({
  row,
  isMarked,
  mark,
  open,
}: {
  row: ToDo;
  isMarked: boolean;
  mark: (piece: Markable, done: boolean) => void;
  /** Before the page of its unit opens. */
  open: () => void;
}) {
  const { t } = useLook();
  const { unit, place } = row;
  const piece = 'piece' in row ? row.piece : undefined;
  const [drawing, kind] = piece
    ? kindOf(piece)
    : (['lesson', 'edLesson'] as const);
  const name =
    'lesson' in row ? row.lesson.name || t.noTitle : row.piece.name || t.noName;
  const where = titleOf({ title: place.title, week: place.isWeek }, t);
  const words = (
    <>
      <span className={`icon ${isMarked ? 'handedIn' : ''}`} aria-hidden="true">
        <Ink name={isMarked ? 'tick' : drawing} />
      </span>
      <span>
        <b>{name}</b>
        <span className="unseen"> {t[kind]} </span>
        <small>
          {[unit.code, where, isMarked && t.ticked]
            .filter(Boolean)
            .join(t.comma)}
        </small>
      </span>
    </>
  );
  const className = `notice alone ${isMarked ? 'off' : ''}`;
  const isRead = piece?.module === 'page' || piece?.module === 'resource';
  const line =
    !piece || isRead || piece.module === 'folder' ? (
      <a
        className={className}
        href={
          'lesson' in row
            ? lessonAddress(unit.id, { id: row.lesson.id })
            : isRead
              ? addressOf(unit.id, row.piece)
              : unitAddress(unit.id, 'materials')
        }
        onClick={(event) => isHere(event) && open()}
      >
        {words}
      </a>
    ) : (
      <MoodleLink path={itemPath(piece)} className={className}>
        {words}
      </MoodleLink>
    );
  const markable =
    'lesson' in row ? mayMarkLesson(row.lesson) : mayMark(row.piece);
  if (!markable) return line;
  return (
    <div className="markable">
      {line}
      <MarkButton
        piece={'lesson' in row ? { ...row.lesson, id: row.id } : row.piece}
        isMarked={isMarked}
        mark={mark}
      />
    </div>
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
