import {
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { inBoxes } from '../core/boxes';
import type { Command } from '../core/commands';
import type { DeadlineLists } from '../core/deadlines';
import {
  latestFirst,
  type Material,
  opensOn,
  progressOf,
  type SavedPiece,
  type SavedSection,
  unitProgress,
} from '../core/material';
import type { PointInTime } from '../core/time';
import type { Group, SortedUnit } from '../core/units';
import type { UnitPage, watchUnit } from '../store/material';
import { ED_START } from '../university/monash';
import { Announcements, NAMES } from './Announcements';
import { Deadlines, Heading, ListRow, Marking, useMarking } from './Deadlines';
import type { DrawingName } from './drawings';
import { Ink } from './ink';
import { useLook } from './look';
import { MoodleLink, Panel, unitAddress } from './parts';
import { fill, type Texts } from './texts';

/** The parts of a unit, by the end of their address (S-06). */
const PARTS = ['materials', 'announcements', 'deadlines'] as const;
export type Part = (typeof PARTS)[number];
export const isPart = (value: string | undefined): value is Part =>
  PARTS.some((part) => part === value);

type Props = {
  unit: SortedUnit;
  /** The student moved it to "Completed" (P-18). */
  isOver: boolean;
  part: Part;
  watch: typeof watchUnit;
  /** The store cannot be read. */
  fail: () => void;
  timeZone: string;
  /** From when the announcements are, where units could not be read. */
  failedSince: PointInTime | undefined;
  updating: boolean;
  /** Reads all units of this semester. */
  syncAll: () => void;
  send: (command: Command) => Promise<void>;
  /** Takes the focus when the button that was pressed is gone. */
  title: RefObject<HTMLElement | null>;
};

type Trouble = 'moveFailed' | 'unitFailed';

/** One unit: its material week by week, its announcements and deadlines. */
export function Unit({
  unit,
  isOver,
  part,
  watch,
  fail,
  timeZone,
  failedSince,
  updating,
  syncAll,
  send,
  title,
}: Props) {
  const { t, online } = useLook();
  const [page, setPage] = useState<UnitPage>();
  const [pressed, setPressed] = useState(false);
  const [trouble, setTrouble] = useState<Trouble>();
  const [news, setNews] = useState<string>();
  const failed = useRef(fail);
  failed.current = fail;
  useEffect(
    () => watch(unit.id, setPage, () => failed.current()),
    [watch, unit.id],
  );

  const ask = async (command: Command, ifNot: Trouble, done: string) => {
    setTrouble(undefined);
    setNews(undefined);
    try {
      await send(command);
      setNews(done);
    } catch {
      setTrouble(ifNot);
    }
  };
  // The button that was pressed is gone with the group the unit has left.
  const group = useRef(isOver);
  useEffect(() => {
    if (group.current === isOver) return;
    group.current = isOver;
    if (document.activeElement === document.body) title.current?.focus();
  }, [isOver, title]);
  const move = (to: Group) =>
    ask(
      { type: 'moveUnit', unit: unit.id, to },
      'moveFailed',
      fill(t.isNowIn, { unit: unit.code, group: t[to] }),
    );
  /** This one alone: no other sync reads a completed unit. */
  const syncOne = async () => {
    if (pressed || !online) return;
    setPressed(true);
    await ask(
      { type: 'syncUnit', unit: unit.id },
      'unitFailed',
      fill(t.unitRead, { unit: unit.code }),
    );
    setPressed(false);
  };

  const onMoodle = unit.on.includes('moodle');
  const { done, all } = unitProgress(page?.material?.sections ?? []);
  return (
    <>
      <div role="status">
        {trouble && (
          <p className="banner">{fill(t[trouble], { unit: unit.code })}</p>
        )}
        {news && <span className="unseen">{news}</span>}
      </div>
      {isOver && (
        <Over
          unit={unit}
          reading={pressed}
          syncNow={syncOne}
          moveBack={() => move('semester')}
        />
      )}
      <div className="about">
        {all > 0 && (
          <div className="progress">
            <progress value={done} max={all} aria-label={t.materials} />
            <small>{fill(t.doneOf, { done, n: all })}</small>
          </div>
        )}
        <div className="actions">
          {onMoodle && (
            <MoodleLink path={moodlePath(unit)} className="button">
              {t.openOnMoodle}
            </MoodleLink>
          )}
          {unit.onEd !== undefined && (
            <MoodleLink path={edPath(unit.onEd)} className="button">
              {fill(t.openOn, { site: NAMES.ed })}
            </MoodleLink>
          )}
          {!isOver && (
            <button
              type="button"
              className="button"
              onClick={() => move('completed')}
            >
              {t.moveToCompleted}
            </button>
          )}
        </div>
      </div>
      <nav className="parts" aria-label={t.partsOfUnit}>
        {PARTS.map((one) => (
          <a
            key={one}
            href={unitAddress(unit.id, one)}
            aria-current={one === part ? 'page' : undefined}
          >
            {t[one]}
          </a>
        ))}
      </nav>
      {page &&
        (part === 'materials' ? (
          <Materials
            unit={unit}
            page={page}
            isOver={isOver}
            updating={updating && !isOver}
            timeZone={timeZone}
            send={send}
            title={title}
          />
        ) : part === 'announcements' ? (
          <Announcements
            saved={page.news}
            failedSince={failedSince}
            filter={{}}
            timeZone={timeZone}
            // Of a unit that is only on Ed, nothing comes from Moodle.
            updating={isOver ? pressed : updating && onMoodle}
            edLoading={false}
            syncNow={isOver ? syncOne : syncAll}
          />
        ) : page.deadlines ? (
          <Deadlines
            lists={page.deadlines}
            timeZone={timeZone}
            unitId={undefined}
            send={send}
            title={title}
          />
        ) : (
          <Panel className="notices empty">
            <p>{onMoodle ? t.notReadYet : t.noEdDates}</p>
          </Panel>
        ))}
    </>
  );
}

const moodlePath = ({ id }: SortedUnit) =>
  `/course/view.php?id=${id.slice('moodle:'.length)}`;
const edPath = (course: number) => `${ED_START}courses/${course}`;

/** What a completed unit is, and the two things to do about it. */
function Over({
  unit,
  reading,
  syncNow,
  moveBack,
}: {
  unit: SortedUnit;
  reading: boolean;
  syncNow: () => void;
  moveBack: () => void;
}) {
  const { t, write, online } = useLook();
  return (
    <div className="banner quiet">
      <span>
        {unit.updated === undefined
          ? t.completedOnly
          : fill(t.completedUpdated, { time: write.since(unit.updated) })}
      </span>
      <button
        type="button"
        className="button"
        disabled={!online}
        aria-disabled={reading}
        onClick={syncNow}
      >
        {reading ? t.updating : t.syncNow}
      </button>
      <button type="button" className="button" onClick={moveBack}>
        {t.moveBack}
      </button>
    </div>
  );
}

const NOTHING: DeadlineLists = {
  check: [],
  dated: [],
  noDate: [],
  done: [],
  suggested: [],
};

function Materials({
  unit,
  page: { material, deadlines, news },
  isOver,
  updating,
  timeZone,
  send,
  title,
}: Pick<
  Props,
  'unit' | 'isOver' | 'updating' | 'timeZone' | 'send' | 'title'
> & { page: UnitPage }) {
  const { t, now, write } = useLook();
  const { mark, news: said } = useMarking(deadlines ?? NOTHING, send, title);
  const next =
    deadlines && !isOver ? inBoxes(deadlines, now, timeZone).next : undefined;
  const newest = isOver ? undefined : news.rows[0];
  const onMoodle = unit.on.includes('moodle');
  const isOld =
    material !== undefined &&
    unit.updated !== undefined &&
    material.readAt < unit.updated;
  const nearest = (next || newest) && (
    <div className="nearest">
      {next && (
        <Panel>
          <Heading n={0}>{t.nextDeadline}</Heading>
          <ListRow row={next} />
        </Panel>
      )}
      {newest && (
        <Panel>
          <Heading n={0}>{t.newestNews}</Heading>
          <a className="row" href={unitAddress(unit.id, 'announcements')}>
            <span className="icon" aria-hidden="true">
              <Ink name={newest.read ? 'openLetter' : 'letter'} />
            </span>
            <b>{newest.title || t.noTitle}</b>
            <small>
              {[
                !newest.read && t.unread,
                NAMES[newest.site],
                write.since(newest.postedAt),
              ]
                .filter(Boolean)
                .join(t.comma)}
            </small>
          </a>
        </Panel>
      )}
    </div>
  );
  return (
    <Marking value={mark}>
      <div role="status">
        {said}
        {isOld && (
          <p className="banner">
            {fill(t.materialOld, { time: write.since(material.readAt) })}
          </p>
        )}
      </div>
      {unit.onEd !== undefined && (
        <div className="banner quiet">
          <span>
            {!onMoodle && `${t.onlyOnEd} `}
            {t.lessonsNotRead}
          </span>
          <MoodleLink path={`${edPath(unit.onEd)}/lessons`} className="button">
            {t.openLessons}
          </MoodleLink>
        </div>
      )}
      {material ? (
        <Weeks unit={unit} material={material}>
          {nearest}
        </Weeks>
      ) : onMoodle && updating ? (
        <Panel className="week-items" busy>
          <Heading n={0}>{t.materials}</Heading>
          <div className="bars">
            {Array.from({ length: 6 }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: they are all alike
              <i key={i} />
            ))}
          </div>
        </Panel>
      ) : (
        onMoodle && (
          <Panel className="notices empty">
            <p>{t.materialNotRead}</p>
          </Panel>
        )
      )}
      {!material && nearest}
    </Marking>
  );
}

/** The weeks on the left, and what stands in the chosen one on the right. */
function Weeks({
  unit,
  material,
  children,
}: {
  unit: SortedUnit;
  material: Material;
  /** Stands below the chosen week. */
  children: ReactNode;
}) {
  const { t, online } = useLook();
  const [chosen, setChosen] = useState<number>();
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const weeks = latestFirst(material.sections);
  const open = weeks.find((week) => week.id === chosen) ?? opensOn(weeks);
  if (!open)
    return (
      <>
        <Panel className="notices empty">
          <p>{t.noMaterial}</p>
        </Panel>
        {children}
      </>
    );
  const choose = (week: SavedSection) => {
    setChosen(week.id);
    // In one column the week stands below the list, maybe out of sight.
    if (matchMedia('(width < 1000px)').matches) heading.current?.focus();
  };
  return (
    <div className="weeks">
      <Panel className="week-list">
        <ol aria-label={t.weeks}>
          {weeks.map((week) => (
            <li key={week.id}>
              <button
                type="button"
                aria-current={week === open}
                onClick={() => choose(week)}
              >
                <span>{week.title || t.noTitle}</span>
                <Share pieces={week.pieces} />
              </button>
            </li>
          ))}
        </ol>
      </Panel>
      <div>
        {' '}
        <Panel className="week-items">
          <div className="heading">
            <h2 ref={heading} id={id} tabIndex={-1}>
              {open.title || t.noTitle}
            </h2>
            {!online && <span>{t.needsConnection}</span>}
          </div>
          {open.hasText && (
            <p className="note">
              {t.hasText}{' '}
              <MoodleLink path={`${moodlePath(unit)}#section-${open.number}`}>
                {t.openOnMoodle}
              </MoodleLink>
            </p>
          )}
          <ul aria-labelledby={id}>
            {open.pieces.map((piece) => (
              <li key={piece.id}>
                <Item piece={piece} />
              </li>
            ))}
          </ul>
        </Panel>
        {children}
      </div>
    </div>
  );
}

/** How much of a week is done, of what Moodle keeps track of. */
function Share({ pieces }: { pieces: readonly SavedPiece[] }) {
  const { t } = useLook();
  const { done, all } = progressOf(pieces);
  if (all === 0) return null;
  return (
    <small>
      <span aria-hidden="true">
        {done === all ? '✓' : fill(t.shareOf, { done, n: all })}
      </span>
      <span className="unseen">
        {done === all ? t.allDone : fill(t.doneOf, { done, n: all })}
      </span>
    </small>
  );
}

/** Moodle's name of a kind, with its drawing and its word. */
const KINDS: Record<string, readonly [DrawingName, keyof Texts]> = {
  assign: ['assignment', 'assignment'],
  quiz: ['quiz', 'quiz'],
  page: ['page', 'textPage'],
  resource: ['file', 'file'],
  folder: ['folder', 'folder'],
  url: ['link', 'link'],
  lti: ['tool', 'tool'],
  forum: ['letter', 'forum'],
  label: ['page', 'textPart'],
};

function Item({ piece }: { piece: SavedPiece }) {
  const { t } = useLook();
  const { id, name, module, open, tracked, done, gone } = piece;
  const [drawing, kind] = KINDS[module] ?? ['page', 'activity'];
  const isDone = done && !gone;
  const state = gone
    ? t.itemGone
    : !open
      ? t.notOpen
      : done
        ? t.complete
        : tracked
          ? t.notDoneYet
          : '';
  const words = (
    <>
      <span className={`icon ${isDone ? 'handedIn' : ''}`} aria-hidden="true">
        <Ink name={isDone ? 'tick' : drawing} />
      </span>
      <b>{name || t.noName}</b>
      <small>{[t[kind], state].filter(Boolean).join(t.comma)}</small>
    </>
  );
  const className = isDone || gone || !open ? 'row off' : 'row';
  // Moodle has no page for what is gone or not open yet.
  if (gone || !open) return <div className={`${className} still`}>{words}</div>;
  const path = `/mod/${module}/view.php?id=${id.slice('moodle:'.length)}`;
  return (
    <MoodleLink path={path} className={className}>
      {words}
    </MoodleLink>
  );
}
