import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useState,
} from 'react';
import { inBoxes, isHandedIn, unitChoices } from '../core/boxes';
import type { Command } from '../core/commands';
import {
  type DeadlineLists,
  itemOf,
  mayTick,
  type Row,
} from '../core/deadlines';
import { mayReadLesson } from '../core/material';
import type { PointInTime } from '../core/time';
import type { UnitKey } from '../core/units';
import { Ink, KindIcon, kindName } from './ink';
import { useLook } from './look';
import {
  closeCard,
  lessonAddress,
  MoodleLink,
  Panel,
  Short,
  WithCard,
} from './parts';
import { fill, type Texts } from './texts';
import { closedWords, lessonPath } from './Viewer';

/** A box shows this many before "Show more". */
const SHORT = 7;
/** Overdue and doubtful ones stand in two columns. Today shows as many. */
export const WIDE = 4;

type Props = {
  lists: DeadlineLists;
  /** The zone that says what "this week" is. */
  timeZone: string;
  /** Only this one's. */
  unit: UnitKey | undefined;
  send: (command: Command) => Promise<void>;
  /** Takes the focus when what was pressed is gone, and its row not in sight. */
  title: RefObject<HTMLElement | null>;
};

/** Marks the item of a row done, or takes that back. */
export const Marking = createContext<(row: Row, done: boolean) => void>(
  () => {},
);
const undoId = (row: Row) => `undo-${itemOf(row)}`;

/** The Deadlines page (S-04): boxes, with this week as a timeline. */
export function Deadlines({ lists, timeZone, unit, send, title }: Props) {
  const { t, now, write } = useLook();
  const { mark, news } = useMarking(lists, send, title);
  const boxes = inBoxes(lists, now, timeZone, unit);
  const { next, overdue, check, thisWeek } = boxes;
  const alone = next !== undefined && thisWeek.length === 0;
  const trouble = overdue.length + check.length > 0;
  const toCheck = fill(t.check, {
    site: check.every(({ lesson }) => lesson)
      ? 'Ed'
      : check.some(({ lesson }) => lesson)
        ? t.bothSites
        : 'Moodle',
  });
  const week = (
    <Panel className="week">
      <Heading n={thisWeek.length}>{t.thisWeek}</Heading>
      <Timeline rows={thisWeek} />
    </Panel>
  );
  return (
    <Marking value={mark}>
      <div role="status">{news}</div>
      <div
        className={[
          'boxes',
          next ? '' : 'no-next',
          alone ? 'alone' : '',
          trouble ? '' : 'no-trouble',
        ].join(' ')}
      >
        {next ? <Next row={next} /> : week}
        {trouble && (
          <Panel className="trouble">
            {overdue.length > 0 && (
              <>
                <Heading n={overdue.length} late>
                  {t.overdue}
                </Heading>
                <Rows rows={overdue} cap={WIDE} late />
              </>
            )}
            {check.length > 0 && (
              <>
                {overdue.length > 0 ? (
                  <h3>{toCheck}</h3>
                ) : (
                  <Heading n={check.length}>{toCheck}</Heading>
                )}
                <Rows rows={check} cap={WIDE} />
              </>
            )}
          </Panel>
        )}
        {next && !alone && week}
        <Panel>
          <Heading n={boxes.nextWeek.length}>{t.nextWeek}</Heading>
          <Rows rows={boxes.nextWeek} cap={SHORT} />
        </Panel>
        <Panel>
          <Heading n={boxes.later.length}>{t.later}</Heading>
          <Rows rows={boxes.later} cap={SHORT} />
        </Panel>
      </div>
      <Fold rows={boxes.noDate} title={t.noDateCount}>
        {(row) => (
          <Line row={row} note={closedNote(row, t)}>
            {mayTick(row, now) && (
              <small className="ticked">
                <button
                  type="button"
                  id={itemOf(row)}
                  className="button"
                  onClick={() => mark(row, true)}
                >
                  {t.markDone}
                  <span className="unseen"> {nameOf(row, t)}</span>
                </button>
              </small>
            )}
          </Line>
        )}
      </Fold>
      <Fold
        rows={boxes.suggested}
        title={t.suggestedCount}
        intro={t.suggestedWhy}
      >
        {(row) => (
          <Line row={row} date={row.suggested && write.day(row.suggested)} />
        )}
      </Fold>
      <Fold rows={boxes.done} title={t.doneCount}>
        {(row) => (
          <Line
            row={row}
            date={row.dates[0] && write.day(row.dates[0])}
            note={
              row.progress === 'completeUnsubmitted' ||
              row.progress === 'marked'
                ? t[row.progress]
                : undefined
            }
          >
            {row.progress === 'ticked' && <Undo row={row} />}
          </Line>
        )}
      </Fold>
    </Marking>
  );
}

/**
 * What the student marks: sends it, then leads the keyboard on, because the
 * button that was pressed is gone. "Mark done" leads to its "Undo", and that
 * one back to the deadline.
 */
export function useMarking(
  lists: DeadlineLists,
  send: Props['send'],
  title: Props['title'],
) {
  const { t } = useLook();
  const [marked, setMarked] = useState<{ row: Row; done: boolean }>();
  const [failed, setFailed] = useState<Row>();
  const arrived =
    marked &&
    marked.done ===
      lists.done.some((row) => itemOf(row) === itemOf(marked.row));

  useEffect(() => {
    if (!marked || !arrived) return;
    const { row, done } = marked;
    const next = document.getElementById(done ? undoId(row) : itemOf(row));
    const fold = next?.closest('details');
    if (fold) fold.open = true;
    if (document.activeElement === document.body)
      (next ?? title.current)?.focus();
  }, [marked, arrived, title]);

  const mark = async (row: Row, done: boolean) => {
    setFailed(undefined);
    setMarked({ row, done });
    try {
      await send({ type: 'markDone', item: itemOf(row), done });
    } catch {
      setMarked(undefined);
      setFailed(row);
    }
  };
  const news = failed ? (
    <p className="banner">{fill(t.markFailed, { name: nameOf(failed, t) })}</p>
  ) : (
    marked &&
    arrived && (
      <span className="unseen">
        {fill(marked.done ? t.isNowDone : t.isNotDone, {
          name: nameOf(marked.row, t),
        })}
      </span>
    )
  );
  return { mark, news };
}

function Undo({ row }: { row: Row }) {
  const { t } = useLook();
  const mark = useContext(Marking);
  return (
    <small className="ticked">
      {t.ticked}
      <button
        type="button"
        id={undoId(row)}
        className="button"
        onClick={() => mark(row, false)}
      >
        {t.undo}
        <span className="unseen"> {nameOf(row, t)}</span>
      </button>
    </small>
  );
}

export function Heading({
  n,
  late = false,
  children,
}: {
  n: number;
  late?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="heading">
      <h2 className={late ? 'late' : ''}>{children}</h2>
      {n > 0 && <span>{n}</span>}
    </div>
  );
}

/** The state of a row, where it is not the usual one. */
export function useWord() {
  const { t, now, write } = useLook();
  return (row: Row): string => {
    if (isHandedIn(row)) return t.submitted;
    if (row.gone) return goneWords(row, t);
    const [at = now] = row.dates;
    return [
      row.lesson?.saved.due?.closes && (at < now ? t.isClosed : t.closes),
      row.changedFrom
        ? fill(t.changedFrom, { date: write.date(row.changedFrom) })
        : row.progress === 'draft' && t.draft,
    ]
      .filter(Boolean)
      .join(t.comma);
  };
}

/** Whether it is a lesson that can be read inside Unidock. */
const opensHere = ({ lesson }: Row) =>
  lesson !== undefined && !lesson.onlyOnEd && mayReadLesson(lesson.saved);
const siteOf = ({ lesson }: Row) => (lesson ? 'Ed' : 'Moodle');
export const nameOf = (row: Row, t: Texts) =>
  row.name || (row.lesson ? t.noTitle : t.noName);
const goneWords = (row: Row, t: Texts) =>
  row.lesson ? closedWords(row.lesson.saved, t) : t.noLongerListed;
/** Why it has no date, or cannot be opened yet. */
const closedNote = ({ closed, lesson }: Row, t: Texts) =>
  closed ? (lesson ? closedWords(lesson.saved, t) : t.closed) : undefined;

/** What to look up on its site: both dates, or the one that is missing. */
const doubtOf = (row: Row, t: Texts, written: (at: PointInTime) => string) =>
  row.dates.length > 0
    ? fill(t.checkThese, {
        site: siteOf(row),
        dates: row.dates.map(written).join(` ${t.or} `),
      })
    : `${fill(t.check, { site: siteOf(row) })}. ${t.dateUnread}.`;

/** A deadline that opens its card beside it. */
function Deadline({
  row,
  className,
  children,
}: {
  row: Row;
  className: string;
  children: ReactNode;
}) {
  const { t } = useLook();
  return (
    <WithCard
      label={nameOf(row, t)}
      className={className === 'hero' ? 'next glass' : ''}
      button={children}
      buttonProps={{ id: row.id, className, 'data-due': true }}
    >
      <Card row={row} />
    </WithCard>
  );
}

/** All that Unidock knows about one deadline. */
function Card({ row }: { row: Row }) {
  const { t, now, write, others, online } = useLook();
  const mark = useContext(Marking);
  const { dates, doubtful, changedFrom, gone, progress, suggested } = row;
  const { saved, share, courseId = 0 } = row.lesson ?? {};
  const closes = saved?.due?.closes;
  const [first] = dates;
  const done = progress !== undefined && progress !== 'draft';
  const both = (written: (at: PointInTime) => string) =>
    dates.map(written).join(` ${t.or} `);
  const when = doubtful
    ? doubtOf(row, t, write.full)
    : first === undefined
      ? (closedNote(row, t) ?? t.noDate)
      : first < now && !done
        ? fill(closes ? t.hasClosed : t.wasDue, { time: write.full(first) })
        : closes
          ? fill(t.closesAt, { time: write.full(first) })
          : write.full(first);
  const lines = [
    when,
    ...others.map(
      ({ zone, plain }) =>
        dates.length > 0 && fill(t.otherClock, { zone, time: both(plain) }),
    ),
    changedFrom && fill(t.changedFrom, { date: write.full(changedFrom) }),
    gone && goneWords(row, t),
    saved && first !== undefined && closedNote(row, t),
    saved?.timed &&
      saved.open &&
      !gone &&
      (saved.minutes ? fill(t.minutes, { n: saved.minutes }) : t.timed),
    share &&
      share.all > 0 &&
      fill(t.slidesDone, { done: share.done, n: share.all }),
    fill(progress ? t[progress] : t.notDone, { site: siteOf(row) }),
    suggested && fill(t.suggestedDate, { date: write.full(suggested) }),
  ].filter((line) => typeof line === 'string');
  return (
    <>
      <p className="kind">
        {[kindName(row.module, t), `${row.unit} ${row.unitName ?? ''}`.trim()]
          .filter(Boolean)
          .join(t.comma)}
      </p>
      <h3>{nameOf(row, t)}</h3>
      <ul className="when">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div className="actions">
        {saved ? (
          <>
            {opensHere(row) && (
              <a
                className="button"
                href={lessonAddress(row.unitKey, { id: saved.id })}
              >
                {t.openLesson}
              </a>
            )}
            <MoodleLink
              path={lessonPath(courseId, saved.id)}
              className="button"
            >
              {saved.timed && saved.open && !gone
                ? t.startOnEd
                : fill(t.openOn, { site: 'Ed' })}
            </MoodleLink>
          </>
        ) : (
          <MoodleLink path={row.path} className="button">
            {t.openOnMoodle}
          </MoodleLink>
        )}
        {mayTick(row, now) && (
          <button
            type="button"
            className="button"
            onClick={(event) => {
              closeCard(event);
              mark(row, true);
            }}
          >
            {t.markDone}
          </button>
        )}
        <button type="button" className="button" onClick={closeCard}>
          {t.close}
        </button>
        {!online && <span className="need">{t.needsConnection}</span>}
      </div>
    </>
  );
}

/** The soonest one to hand in, with the time that is left. */
function Next({ row }: { row: Row }) {
  const { t, write } = useLook();
  const word = useWord()(row);
  const [at] = row.dates;
  if (at === undefined) return null;
  const name = kindName(row.module, t);
  // The name of a site keeps its capital.
  const kind = row.lesson ? name : name.toLowerCase();
  return (
    <Deadline row={row} className="hero">
      <span className="fx" aria-hidden="true" />
      <span className="kind">
        <b>{t.next}</b>
        {fill(t.nextOf, { kind, unit: row.unit })}
      </span>
      <span className="name">{nameOf(row, t)}</span>
      <KindIcon module={row.module} big />
      <span className="left">
        <b>{write.left(at)}</b>
        <span>{[write.full(at), word].filter(Boolean).join(t.comma)}</span>
      </span>
    </Deadline>
  );
}

/** From now on, day by day. */
export function Timeline({
  rows,
  children,
}: {
  rows: readonly Row[];
  /** What stands above "Now", or all there is. */
  children?: ReactNode;
}) {
  const { t, now, write, night } = useLook();
  if (rows.length === 0 && !children) return null;
  const days = Map.groupBy(rows, (row) => write.near(row.dates[0] ?? now));
  return (
    <div className={write.named ? 'timeline zones' : 'timeline'}>
      {children}
      {rows.length > 0 && (
        <div className="now">
          <b>{t.now}</b>
          <Clock at={now} />
          <i>
            <Ink name={night ? 'star' : 'sun'} />
          </i>
          <u />
        </div>
      )}
      {[...days].map(([day, inDay]) => (
        <ul key={day}>
          {inDay.map((row, i) => (
            <li key={row.id}>
              <Moment row={row} day={day} first={i === 0} />
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

function Clock({ at }: { at: PointInTime }) {
  const { write } = useLook();
  return (
    <span className="clock">
      {write.clock(at)}
      {write.named && <small>{write.zone}</small>}
    </span>
  );
}

/** One deadline on the timeline. */
export function Moment({
  row,
  day,
  first,
  state,
}: {
  row: Row;
  /** What stands on the left, seen only on the first one of a kind. */
  day: string;
  first: boolean;
  /** Past, or with a date that Unidock is not sure of. */
  state?: 'late' | 'check';
}) {
  const { t, write } = useLook();
  const word = useWord()(row);
  const handedIn = isHandedIn(row);
  const [at] = row.dates;
  const late = state === 'late';
  const soon = (late || day === t.today) && !handedIn;
  return (
    <Deadline
      row={row}
      className={`row moment ${soon ? 'soon' : ''} ${handedIn ? 'off' : ''}`}
    >
      <span className={`day ${first ? '' : 'unseen'} ${late ? 'late' : ''}`}>
        {day}
      </span>
      {!first && <span />}
      {state === 'check' || at === undefined ? <span /> : <Clock at={at} />}
      <KindIcon
        module={row.module}
        state={handedIn ? 'handedIn' : late ? 'late' : undefined}
      />
      <span className="name">
        <b>{nameOf(row, t)}</b>
        <span className="unseen"> {kindName(row.module, t)} </span>
        {word && <span className="word">{word}</span>}
        {state === 'check' && (
          <span className="doubt">{doubtOf(row, t, write.dayAndTime)}</span>
        )}
      </span>
      <span className="unit">{row.unit}</span>
    </Deadline>
  );
}

/** A plain list that starts short. */
function Rows({
  rows,
  cap,
  late = false,
}: {
  rows: readonly Row[];
  cap: number;
  late?: boolean;
}) {
  return (
    <Short rows={rows} cap={cap} className="rows" due latest={late}>
      {(row) => <ListRow row={row} late={late} />}
    </Short>
  );
}

/** One deadline in a plain list. */
export function ListRow({ row, late = false }: { row: Row; late?: boolean }) {
  const { t, write } = useLook();
  const word = useWord()(row);
  const handedIn = isHandedIn(row);
  const [at] = row.dates;
  const date = row.doubtful
    ? row.dates.map(write.dayAndTime).join(` ${t.or} `) || t.dateUnread
    : at && (late ? write.dayAndTime(at) : write.day(at));
  return (
    <Deadline row={row} className={`row ${handedIn ? 'off' : ''}`}>
      <KindIcon
        module={row.module}
        state={handedIn ? 'handedIn' : late ? 'late' : undefined}
      />
      <b>{nameOf(row, t)}</b>
      <span className="unseen"> {kindName(row.module, t)} </span>
      <small>
        {[date, row.unit, handedIn ? word.toLowerCase() : word]
          .filter(Boolean)
          .join(t.comma)}
      </small>
    </Deadline>
  );
}

/** A list that is closed until it is asked for. */
function Fold({
  rows,
  title,
  intro,
  children,
}: {
  rows: readonly Row[];
  /** With a place for how many there are. */
  title: string;
  intro?: string;
  children: (row: Row) => ReactNode;
}) {
  if (rows.length === 0) return null;
  return (
    <Panel className="fold">
      <details>
        <summary>
          {fill(title, { n: rows.length })} <Ink name="down" className="sign" />
        </summary>
        {intro && <p>{intro}</p>}
        <ul>
          {rows.map((row) => (
            <li key={row.id}>{children(row)}</li>
          ))}
        </ul>
      </details>
    </Panel>
  );
}

function Line({
  row,
  date,
  note,
  children,
}: {
  row: Row;
  date?: string | 0 | undefined;
  note?: string | undefined;
  children?: ReactNode;
}) {
  const { t } = useLook();
  const { saved, courseId = 0 } = row.lesson ?? {};
  return (
    <>
      <span>{date}</span>
      <span>
        {saved && opensHere(row) ? (
          <a href={lessonAddress(row.unitKey, { id: saved.id })}>
            {nameOf(row, t)}
          </a>
        ) : (
          <MoodleLink path={saved ? lessonPath(courseId, saved.id) : row.path}>
            {nameOf(row, t)}
          </MoodleLink>
        )}
        {note && <small>{note}</small>}
        {children}
      </span>
      <span>{row.unit}</span>
    </>
  );
}

/** Chooses one unit, or all. */
export function UnitFilter({
  lists,
  unit: chosenKey,
  choose,
}: {
  lists: DeadlineLists;
  unit: UnitKey | undefined;
  choose: (unit: UnitKey | undefined) => void;
}) {
  const { t, now } = useLook();
  const units = unitChoices(lists, now);
  if (units.length === 0) return null;
  const chosen = units.find((unit) => unit.id === chosenKey);
  const all = {
    id: undefined,
    unit: t.all,
    name: t.everyUnit,
    open: units.reduce((sum, unit) => sum + unit.open, 0),
  };
  return (
    <WithCard
      label={t.allUnits}
      className="filter"
      cardClass="card menu"
      button={
        <>
          {chosen?.unit ?? t.allUnits} <Ink name="down" className="sign" />
        </>
      }
      buttonProps={{ className: 'button' }}
    >
      {[all, ...units].map(({ id, unit, name, open }) => (
        <button
          key={id ?? 'all'}
          type="button"
          aria-pressed={id === chosen?.id}
          onClick={(event) => {
            choose(id);
            closeCard(event);
          }}
        >
          <b>{unit}</b>
          <span>{name ?? t.notAUnit}</span>
          {open}
        </button>
      ))}
    </WithCard>
  );
}

/** The boxes before the first read: it never looks like nothing is due. */
export function Loading({ page }: { page: 'deadlines' | 'units' }) {
  const { t } = useLook();
  const boxes =
    page === 'units'
      ? ([
          [t.semester, 6, ''],
          [t.completed, 0, ''],
        ] as const)
      : ([
          [t.next, 3, 'hero-space'],
          [t.thisWeek, 6, 'week'],
          [t.nextWeek, 6, ''],
          [t.later, 6, ''],
        ] as const);
  return (
    <div
      className={page === 'units' ? 'units' : 'boxes no-trouble'}
      aria-busy="true"
    >
      {boxes.map(([title, bars, className]) => (
        <Panel key={title} className={className}>
          <Heading n={0}>{title}</Heading>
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

/** Says how many deadlines are out of sight at the lower edge. */
export function Below({ page }: { page: RefObject<HTMLElement | null> }) {
  const { t } = useLook();
  const [n, setN] = useState(0);
  useEffect(() => {
    const main = page.current;
    if (!main) return;
    const count = () => {
      const edge = main.getBoundingClientRect().bottom + 2;
      let below = 0;
      for (const row of main.querySelectorAll('[data-due]'))
        if (row.getBoundingClientRect().bottom > edge) below += 1;
      // Those behind "Show more" count too, once the end is not in sight.
      if (below > 0)
        for (const more of main.querySelectorAll('[data-more]'))
          below += Number(more.getAttribute('data-more'));
      setN(below);
    };
    count();
    const sizes = new ResizeObserver(count);
    sizes.observe(main);
    const changes = new MutationObserver(count);
    changes.observe(main, { childList: true, subtree: true });
    main.addEventListener('scroll', count, { passive: true });
    return () => {
      sizes.disconnect();
      changes.disconnect();
      main.removeEventListener('scroll', count);
    };
  }, [page]);
  if (n === 0) return null;
  const down = () => {
    const main = page.current;
    main?.scrollBy({ top: main.clientHeight * 0.8, behavior: 'smooth' });
  };
  return (
    <div className="below">
      <button type="button" className="button" onClick={down}>
        {fill(t.moreBelow, { n })} <Ink name="down" className="sign" />
      </button>
    </div>
  );
}
