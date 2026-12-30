import {
  Fragment,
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
  type FolderFile,
  hasAnything,
  isBetween,
  isText,
  itemPath,
  latestFirst,
  type Material,
  notRead,
  opensOn,
  type Piece,
  piecesOf,
  progressOf,
  type SavedPiece,
  type SavedSection,
  type Shelf,
  unitProgress,
  type Week,
  weekPath,
} from '../core/material';
import type { PointInTime } from '../core/time';
import type { Group, SortedUnit } from '../core/units';
import type { UnitPage, watchUnit } from '../store/material';
import { ED_START, MOODLE_ORIGIN } from '../university/monash';
import { Announcements, NAMES } from './Announcements';
import { Cleaned } from './Cleaned';
import { Deadlines, Heading, ListRow, Marking, useMarking } from './Deadlines';
import type { DrawingName } from './drawings';
import { Ink } from './ink';
import { useLook } from './look';
import { MoodleLink, Panel, unitAddress } from './parts';
import { fill, type Texts } from './texts';
import {
  type Content,
  Files,
  FileViewer,
  fetchFile,
  isHere,
  isWaiting,
  type ShownFile,
  Viewer,
} from './Viewer';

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
  /** The text page or the file that is open in the materials. */
  item: Piece['id'] | undefined;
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
  item,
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
  /** What the student has pressed on, and how that went. */
  const [reads, setReads] = useState<
    ReadonlyMap<string, 'reading' | 'failed' | undefined>
  >(new Map());
  const [chosen, setChosen] = useState<number>();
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

  /** The student's own press on a text page or a folder. */
  const read = async ({ id }: SavedPiece) => {
    if (!online || reads.get(id) === 'reading') return;
    const note = (state: 'reading' | 'failed' | undefined) =>
      setReads((before) => new Map(before).set(id, state));
    note('reading');
    try {
      await send({ type: 'readItem', unit: unit.id, item: id });
      note(undefined);
    } catch {
      note('failed');
    }
  };
  const [file, setFile] = useState<ShownFile>();
  /** The last one asked for: an older one that comes later is not shown. */
  const lastFile = useRef<ShownFile>(undefined);
  /** The student's own press on a file (P-05). */
  const openFile: Reading['openFile'] = async (item, inFolder) => {
    const asked: ShownFile = {
      item,
      state: 'reading',
      ...(inFolder && { inFolder }),
    };
    lastFile.current = asked;
    if (!online)
      return setFile(inFolder && { ...asked, state: { kind: 'unreachable' } });
    setFile(asked);
    const state = await fetchFile(send, {
      unit: unit.id,
      item,
      ...(inFolder && { link: inFolder.link }),
    });
    if (lastFile.current === asked) setFile({ ...asked, state });
  };
  /** Which one was open last: the way back leads to its row. */
  const seen = useRef<Piece['id'] | undefined>(undefined);
  useEffect(() => {
    if (item) {
      seen.current = item;
      return;
    }
    // A file is not kept, not even while the page stays open.
    lastFile.current = undefined;
    setFile(undefined);
    if (seen.current) document.getElementById(rowId(seen.current))?.focus();
  }, [item]);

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
            item={item}
            seen={seen.current}
            reads={reads}
            read={read}
            file={file}
            openFile={openFile}
            chosen={chosen}
            choose={setChosen}
            syncNow={isOver ? syncOne : syncAll}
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

const rowId = (item: Piece['id']) => `item-${item}`;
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

/** What the parts of the materials need of what the page knows. */
type Reading = Readonly<{
  reads: ReadonlyMap<string, 'reading' | 'failed' | undefined>;
  read: (piece: SavedPiece) => void;
  file: ShownFile | undefined;
  openFile: (item: Piece['id'], inFolder?: FolderFile) => void;
  /** The ID of the week that the student chose. */
  chosen: number | undefined;
  choose: (week: number) => void;
  seen: Piece['id'] | undefined;
}>;

function Materials({
  unit,
  page: { material, shelf, deadlines, news },
  isOver,
  updating,
  timeZone,
  send,
  title,
  item,
  syncNow,
  ...reading
}: Pick<
  Props,
  'unit' | 'isOver' | 'updating' | 'timeZone' | 'send' | 'title' | 'item'
> &
  Reading & { page: UnitPage; syncNow: () => void }) {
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
  const weeks = latestFirst(material?.sections ?? []);
  const isIn = (id: Piece['id'] | undefined) => (week: Week) =>
    piecesOf(week.sections).some((piece) => piece.id === id);
  const week = weeks.find(isIn(item));
  const piece = week && piecesOf(week.sections).find(({ id }) => id === item);
  const back = (
    <a className="button" href={unitAddress(unit.id, 'materials')}>
      {fill(t.backTo, { week: week?.title || t.materials })}
    </a>
  );
  if (week && piece?.module === 'page')
    return (
      <Viewer content={contentOf(piece, week, shelf, reading)} back={back} />
    );
  const file = reading.file?.item === item ? reading.file : undefined;
  if (piece?.module === 'resource' || (piece?.module === 'folder' && file))
    return (
      <FileViewer
        piece={piece}
        file={file}
        open={() => reading.openFile(piece.id, file?.inFolder)}
        back={back}
      />
    );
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
      {shelf && <NotRead shelf={shelf} updating={updating} syncNow={syncNow} />}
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
        <Weeks
          unit={unit}
          material={material}
          shelf={shelf}
          weeks={weeks}
          // Back from a text that the address had opened: its own week.
          first={weeks.find(isIn(reading.seen)) ?? opensOn(weeks)}
          reading={reading}
        >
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

/** What was not read in three syncs in a row, by name (G-09). */
function NotRead({
  shelf,
  updating,
  syncNow,
}: {
  shelf: Shelf;
  updating: boolean;
  syncNow: () => void;
}) {
  const { t, online } = useLook();
  const missed = notRead(shelf);
  if (missed.length === 0) return null;
  return (
    <div className="banner">
      <span>
        {missed.length === 1
          ? t.itemNotRead
          : fill(t.itemsNotRead, { n: missed.length })}{' '}
        {missed.map(({ id, name, path }, n) => (
          <span key={id}>
            {n > 0 && t.comma}
            <MoodleLink path={path}>{name || t.noName}</MoodleLink>
          </span>
        ))}
      </span>
      <button
        type="button"
        className="button"
        disabled={!online}
        aria-disabled={updating}
        onClick={syncNow}
      >
        {updating ? t.updating : t.syncNow}
      </button>
    </div>
  );
}

const contentOf = (
  piece: SavedPiece,
  week: Week,
  shelf: Shelf | undefined,
  { reads, read }: Pick<Reading, 'reads' | 'read'>,
): Content => ({
  piece,
  part: shelf?.weeks.get(week.number)?.parts[piece.id],
  saved: shelf?.texts.get(piece.id),
  state: reads.get(piece.id),
  read: () => read(piece),
});

/** The weeks on the left, and what stands in the chosen one on the right. */
function Weeks({
  unit,
  material,
  shelf,
  weeks,
  first,
  reading,
  children,
}: {
  unit: SortedUnit;
  material: Material;
  shelf: Shelf | undefined;
  weeks: readonly Week[];
  /** The one to show until the student chooses. */
  first: Week | undefined;
  reading: Reading;
  /** Stands below the chosen week. */
  children: ReactNode;
}) {
  const { t, online } = useLook();
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const open = weeks.find((week) => week.id === reading.chosen) ?? first;
  if (!open)
    return (
      <>
        <Panel className="notices empty">
          <p>{t.noMaterial}</p>
        </Panel>
        {children}
      </>
    );
  const choose = (week: Week) => {
    reading.choose(week.id);
    // In one column the week stands below the list, maybe out of sight.
    if (matchMedia('(width < 1000px)').matches) heading.current?.focus();
  };
  const path = weekPath(Number(material.id.split(':')[1]), open.number);
  const saved = shelf?.weeks.get(open.number);
  /** What a teacher wrote on the page of this week. */
  const written = (html: string) => (
    <Cleaned html={html} link={`${MOODLE_ORIGIN}${path}`} site="Moodle" />
  );
  const inside = (section: SavedSection) => {
    const text = saved?.texts[section.number];
    return (
      <>
        {text ? (
          <div className="between">{written(text)}</div>
        ) : (
          section.hasText && (
            <p className="note">
              {t.hasText}{' '}
              <MoodleLink path={`${path}#section-${section.number}`}>
                {t.openOnMoodle}
              </MoodleLink>
            </p>
          )
        )}
        <ul aria-labelledby={`${id}-${section.id}`}>
          {section.pieces.map((piece) => {
            const content = contentOf(piece, open, shelf, reading);
            const html = content.part?.html;
            if (html && isBetween(piece))
              return (
                <li key={piece.id} className="between">
                  {written(html)}
                </li>
              );
            return (
              <li key={piece.id}>
                <Item
                  unit={unit}
                  content={content}
                  weekLink={path}
                  // Back from a file in it, it lies open again.
                  wasOpen={piece.id === reading.seen}
                  openFile={reading.openFile}
                />
                {html && <div className="described">{written(html)}</div>}
              </li>
            );
          })}
        </ul>
      </>
    );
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
                <Share pieces={piecesOf(week.sections)} />
              </button>
            </li>
          ))}
        </ol>
      </Panel>
      <div>
        {' '}
        <Panel className="week-items">
          <div className="heading">
            <h2 ref={heading} id={`${id}-${open.id}`} tabIndex={-1}>
              {open.title || t.noTitle}
            </h2>
            {!online && <span>{t.needsConnection}</span>}
          </div>
          {open.sections.filter(hasAnything).map((section) => (
            <Fragment key={section.id}>
              {section.id !== open.id && (
                <h3 id={`${id}-${section.id}`}>{section.title || t.noTitle}</h3>
              )}
              {inside(section)}
            </Fragment>
          ))}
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
  // Monash's own kind of text between the items.
  cms: ['page', 'textPart'],
};

function Item({
  unit,
  content,
  weekLink,
  wasOpen,
  openFile,
}: {
  unit: SortedUnit;
  content: Content;
  weekLink: string;
  wasOpen: boolean;
  openFile: Reading['openFile'];
}) {
  const { t } = useLook();
  const [isOpen, setIsOpen] = useState(wasOpen);
  const { piece, part, saved, read } = content;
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
  const waits = isText(piece) && isWaiting(content);
  const words = (
    <>
      <span className={`icon ${isDone ? 'handedIn' : ''}`} aria-hidden="true">
        <Ink name={isDone ? 'tick' : drawing} />
      </span>
      <b>{name || t.noName}</b>
      <small>
        {[t[kind], state, waits && t.viewingCounts]
          .filter(Boolean)
          .join(t.comma)}
      </small>
    </>
  );
  const className = isDone || gone || !open ? 'row off' : 'row';
  const canOpen = open && !gone;
  /** What was read of one that is gone or closed can still be opened. */
  const isKept = isText(piece) && saved?.readAt !== undefined;
  if (!canOpen && !isKept)
    return <div className={`${className} still`}>{words}</div>;
  const address = unitAddress(unit.id, `text/${id.slice('moodle:'.length)}`);
  if (module === 'page' || module === 'resource')
    return (
      <a
        id={rowId(id)}
        className={className}
        href={address}
        onClick={(event) => {
          if (module === 'page') canOpen && read();
          else if (isHere(event)) openFile(id);
        }}
      >
        {words}
      </a>
    );
  if (module === 'folder')
    return (
      <>
        <button
          id={rowId(id)}
          type="button"
          className={className}
          aria-expanded={isOpen}
          onClick={() => {
            // Its files may stand on the page of the week already.
            if (!isOpen && canOpen && !part?.files) read();
            setIsOpen(!isOpen);
          }}
        >
          {words}
        </button>
        {isOpen && (
          <Files
            content={content}
            address={address}
            openFile={(file) => openFile(id, file)}
          />
        )}
      </>
    );
  // A text between the items has no page of its own.
  const path = isBetween(piece)
    ? `${weekLink}#module-${id.slice('moodle:'.length)}`
    : itemPath(piece);
  return (
    <MoodleLink path={path} className={className}>
      {words}
    </MoodleLink>
  );
}
