import {
  Fragment,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { inBoxes } from '../core/boxes';
import type { Command } from '../core/commands';
import type { DeadlineLists } from '../core/deadlines';
import {
  type EdShelf,
  type FolderFile,
  hasAnything,
  isBetween,
  isText,
  itemPath,
  lessonsNotRead,
  type NotRead as Missing,
  mayMark,
  mayMarkLesson,
  mayReadLesson,
  notRead,
  type Piece,
  type Place,
  piecesOf,
  placesOf,
  placeToOpen,
  type Said,
  type SavedLesson,
  type SavedPiece,
  type SavedSection,
  type Shelf,
  saidOf,
  shareOf,
  slideProgress,
  type Week,
  weekPath,
  whatIsSaid,
} from '../core/material';
import type { PointInTime } from '../core/time';
import type { Group, SortedUnit, UnitKey } from '../core/units';
import { textNames } from '../core/videos';
import type { UnitPage, watchUnit } from '../store/material';
import { ED_START, MOODLE_ORIGIN } from '../university/monash';
import { Announcements, NAMES } from './Announcements';
import { Cleaned } from './Cleaned';
import { Deadlines, Heading, ListRow, Marking, useMarking } from './Deadlines';
import type { DrawingName } from './drawings';
import { Grades } from './Grades';
import { Ink } from './ink';
import { useLook } from './look';
import {
  lessonAddress,
  type Markable,
  MarkButton,
  MoodleLink,
  type OpenLesson,
  Panel,
  type Start,
  unitAddress,
  useMarks,
} from './parts';
import { type Playing, PlayingContext, UnitCode } from './playing';
import { fill, type Texts } from './texts';
import { Videos } from './Videos';
import {
  type Content,
  closedWords,
  Files,
  FileViewer,
  fetchFile,
  isHere,
  isWaiting,
  LessonViewer,
  lessonPath,
  type ShownFile,
  Viewer,
} from './Viewer';

/** The parts of a unit, by the end of their address (S-06). */
const PARTS = [
  'materials',
  'announcements',
  'deadlines',
  'grades',
  'videos',
] as const;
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
  /** The lesson of Ed whose address is open. */
  lesson: OpenLesson | undefined;
  /** The lecture whose recording is open. */
  lecture: string | undefined;
  /** What the student pressed on Today, until this page has gone on with it. */
  start: RefObject<Start | undefined>;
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
  part: asked,
  item,
  lesson,
  lecture,
  start,
  watch,
  fail,
  timeZone,
  failedSince,
  updating,
  syncAll,
  send,
  title,
}: Props) {
  const { t, now, online } = useLook();
  const [page, setPage] = useState<UnitPage>();
  const [pressed, setPressed] = useState(false);
  const [trouble, setTrouble] = useState<Trouble>();
  const [news, setNews] = useState<string>();
  /** What the student has pressed on, and how that went. */
  const [reads, setReads] = useState<
    ReadonlyMap<string, 'reading' | 'failed' | undefined>
  >(new Map());
  const [chosen, setChosen] = useState<string>();
  const [wanted, setWanted] = useState<string>();
  const [playing, setPlaying] = useState<string>();
  /** The last one pressed in "Videos", to which the way back leads. */
  const lastVideo = useRef<string>(undefined);
  const videos = useMemo<Playing>(
    () => ({
      asked: wanted,
      playing,
      ask: setWanted,
      took: () => setWanted(undefined),
      begins: setPlaying,
      ends: (video) => setPlaying((now) => (now === video ? undefined : now)),
    }),
    [wanted, playing],
  );
  // A press holds for the page it leads to, not for a later visit.
  useEffect(() => {
    if (!wanted) return;
    const late = setTimeout(() => setWanted(undefined), 1000);
    return () => clearTimeout(late);
  }, [wanted]);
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
    if (asked === 'videos') await readRecordings(false);
    setPressed(false);
  };

  /** The student's own press on what is kept under this name in the page. */
  const readNow = async (id: RowKey | 'recordings', command: Command) => {
    if (!online || reads.get(id) === 'reading') return;
    const note = (state: 'reading' | 'failed' | undefined) =>
      setReads((before) => new Map(before).set(id, state));
    note('reading');
    try {
      await send(command);
      note(undefined);
    } catch {
      note('failed');
    }
  };
  /** The lectures of the unit. */
  const readRecordings = (again: boolean) =>
    readNow('recordings', {
      type: 'readRecordings',
      unit: unit.id,
      ...(again && { again }),
    });
  /** On a text page or a folder. */
  const read = ({ id }: SavedPiece) =>
    readNow(id, { type: 'readItem', unit: unit.id, item: id });
  /** On a lesson of Ed. A timed one is never read. */
  const readLesson = (lesson: SavedLesson) => {
    if (mayReadLesson(lesson))
      void readNow(lessonKey(lesson), {
        type: 'readLesson',
        unit: unit.id,
        lesson: lesson.id,
      });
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
      type: 'openFile',
      unit: unit.id,
      item,
      ...(inFolder && { link: inFolder.link }),
    });
    if (lastFile.current === asked) setFile({ ...asked, state });
  };
  /** Which one was open last: the way back leads to its row. */
  const seen = useRef<RowKey | undefined>(undefined);
  const opened = item ?? (lesson && lessonKey(lesson));
  useEffect(() => {
    if (opened) {
      seen.current = opened;
      return;
    }
    // A file is not kept, not even while the page stays open.
    lastFile.current = undefined;
    setFile(undefined);
    if (seen.current) document.getElementById(rowId(seen.current))?.focus();
  }, [opened]);
  // It waits for the page: whether a folder lies open in its week stands there.
  useEffect(() => {
    const from = start.current;
    if (!from || 'news' in from) return;
    if ('week' in from) {
      if (!page) return;
      if (chosen !== from.week) return setChosen(from.week);
      start.current = undefined;
      const text = document.getElementById(textId(from.text ?? ''));
      text?.scrollIntoView({ block: 'center' });
      return text?.focus({ preventScroll: true });
    }
    seen.current = from.id;
    if (!page) return;
    start.current = undefined;
    if ('lesson' in from) readLesson(from.lesson);
    else if (from.file || from.piece.module === 'resource')
      void openFile(from.piece.id, from.file);
    else {
      // A folder has no page of its own. It lies open in its week.
      document.getElementById(rowId(from.id))?.focus();
      if (!isInWeek(from.piece, page.shelf)) void read(from.piece);
    }
  });

  const said = useMemo(
    () =>
      whatIsSaid(
        page?.ticks ?? [],
        page?.deadlines,
        now,
        page?.ed?.list.lessons,
      ),
    [page, now],
  );
  const onMoodle = unit.on.includes('moodle');
  // Ed has no grade page.
  const parts = PARTS.filter((one) => one !== 'grades' || onMoodle);
  const part = parts.includes(asked) ? asked : PARTS[0];
  const { done, all } = shareOf(
    piecesOf(page?.material?.sections ?? []),
    page?.ed?.list.lessons ?? [],
    page?.ed?.slides,
    said,
  );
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
        {parts.map((one) => (
          <a
            key={one}
            href={unitAddress(unit.id, one)}
            aria-current={one === part ? 'page' : undefined}
          >
            {t[one]}
          </a>
        ))}
      </nav>
      <PlayingContext value={videos}>
        <UnitCode value={unit.code}>
          {page &&
            (part === 'materials' ? (
              <Materials
                unit={unit}
                page={page}
                said={said}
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
                lesson={lesson}
                readLesson={readLesson}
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
                start={start}
              />
            ) : part === 'grades' ? (
              <Grades
                grades={page.grades}
                worth={page.worth}
                save={(parts) =>
                  send({ type: 'saveWorth', unit: unit.id, parts })
                }
                path={gradesPath(unit)}
                updating={isOver ? pressed : updating}
              />
            ) : part === 'videos' ? (
              <Videos
                page={page}
                isOnMoodle={onMoodle}
                isOnEd={unit.onEd !== undefined}
                last={lastVideo}
                addressIn={({ on }) => {
                  if ('lesson' in on)
                    return lessonAddress(unit.id, {
                      id: on.lesson.id,
                      slide: on.slide.id,
                    });
                  return 'piece' in on
                    ? addressOf(unit.id, on.piece)
                    : unitAddress(unit.id, 'materials');
                }}
                openIn={({ on }) => 'place' in on && setChosen(on.place.id)}
                open={lecture}
                addressOf={(id) => unitAddress(unit.id, `video/${id}`)}
                back={unitAddress(unit.id, 'videos')}
                isOver={isOver}
                state={reads.get('recordings')}
                read={readRecordings}
              />
            ) : page.deadlines ? (
              <>
                {onMoodle && unit.updated === undefined && (
                  <p className="banner quiet">{t.onlyFromEd}</p>
                )}
                <Deadlines
                  lists={page.deadlines}
                  timeZone={timeZone}
                  unit={undefined}
                  send={send}
                  title={title}
                />
              </>
            ) : (
              <Panel className="notices empty">
                <p>{t.notReadYet}</p>
              </Panel>
            ))}
        </UnitCode>
      </PlayingContext>
    </>
  );
}

/** What a row in the weeks is known by: an item of Moodle or a lesson of Ed. */
type RowKey = Piece['id'] | `ed:${number}`;
const lessonKey = ({ id }: Pick<SavedLesson, 'id'>): RowKey => `ed:${id}`;
const rowId = (item: RowKey) => `item-${item}`;
/** Where a text of a week stands, to which a search result leads. */
const textId = (name: string) => `text-${name}`;
const moodlePath = ({ id }: SortedUnit) =>
  `/course/view.php?id=${id.slice('moodle:'.length)}`;
const gradesPath = ({ id }: SortedUnit) =>
  `/grade/report/user/index.php?id=${id.slice('moodle:'.length)}`;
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
  lesson: OpenLesson | undefined;
  readLesson: (lesson: SavedLesson) => void;
  /** The ID of the place on the left that the student chose. */
  chosen: string | undefined;
  choose: (place: string) => void;
  seen: RowKey | undefined;
}>;

function Materials({
  unit,
  page: { material, shelf, ed, deadlines, news },
  said,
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
  Reading & { page: UnitPage; said: Said; syncNow: () => void }) {
  const { t, now, write } = useLook();
  const { mark, news: ofDeadline } = useMarking(
    deadlines ?? NOTHING,
    send,
    title,
  );
  const ofPieces = useMarks(send, ({ id }) => said.get(id) === 'ticked');
  const next =
    deadlines && !isOver ? inBoxes(deadlines, now, timeZone).next : undefined;
  const newest = isOver ? undefined : news.rows[0];
  const onMoodle = unit.on.includes('moodle');
  const aboutEd = useAboutEd(unit, isOver, ed);
  const isOld =
    material !== undefined &&
    unit.updated !== undefined &&
    material.readAt < unit.updated;
  const places = placesOf(material?.sections ?? [], ed?.list);
  const isIn =
    (key: RowKey | undefined) =>
    ({ week, lessons }: Place) =>
      lessons.some((lesson) => lessonKey(lesson) === key) ||
      piecesOf(week?.sections ?? []).some((piece) => piece.id === key);
  const { lesson: opened, readLesson } = reading;
  const lesson = ed?.list.lessons.find(({ id }) => id === opened?.id);
  if (ed && lesson)
    return (
      <LessonViewer
        key={lesson.id}
        shelf={ed}
        lesson={lesson}
        chosen={opened?.slide}
        // Slides are no steps back: one leads out of the lesson.
        choose={(slide) =>
          location.replace(lessonAddress(unit.id, { id: lesson.id, slide }))
        }
        state={reading.reads.get(lessonKey(lesson))}
        read={() => readLesson(lesson)}
        fetchSlide={(slide) =>
          fetchFile(send, {
            type: 'openSlide',
            unit: unit.id,
            lesson: lesson.id,
            slide,
          })
        }
        back={
          <a className="button" href={unitAddress(unit.id, 'materials')}>
            {fill(t.backTo, {
              week:
                places.find(isIn(lessonKey(lesson)))?.title || t.lessonsOnEd,
            })}
          </a>
        }
      />
    );
  const week = places.find(isIn(item))?.week;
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
        {ofDeadline}
        {ofPieces.said}
        {isOld && (
          <p className="banner">
            {fill(t.materialOld, { time: write.since(material.readAt) })}
          </p>
        )}
      </div>
      <NotRead
        missed={[
          ...(shelf ? notRead(shelf) : []),
          ...(ed ? missingLessons(ed) : []),
        ]}
        updating={updating}
        syncNow={syncNow}
      />
      {unit.onEd !== undefined && aboutEd && (
        <div className="banner quiet">
          <span>{aboutEd}</span>
          <MoodleLink path={`${edPath(unit.onEd)}/lessons`} className="button">
            {t.openLessons}
          </MoodleLink>
        </div>
      )}
      {material ? null : onMoodle && updating ? (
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
      {material || places.length > 0 ? (
        <Weeks
          unit={unit}
          shelf={shelf}
          ed={ed}
          places={places}
          // Back from a text or a lesson: its own week.
          first={places.find(isIn(reading.seen)) ?? placeToOpen(places)}
          reading={reading}
          said={said}
          mark={ofPieces.mark}
        >
          {nearest}
        </Weeks>
      ) : (
        nearest
      )}
    </Marking>
  );
}

/** Older than this, a list that each sync reads was not read for a while. */
const FRESH = 24 * 60 * 60 * 1000;

/** What to say of the lessons as a whole: nothing while they are as on Ed. */
function useAboutEd(
  unit: SortedUnit,
  isOver: boolean,
  ed: EdShelf | undefined,
): string {
  const { t, now, write } = useLook();
  const { readAt, missed, lessons } = ed?.list ?? {};
  const words =
    readAt === undefined
      ? t.lessonsNotRead
      : missed || (!isOver && now - readAt > FRESH)
        ? fill(t.lessonsOld, { time: write.since(readAt) })
        : '';
  if (unit.on.includes('moodle')) return words;
  const only = words || (lessons?.length === 0 ? t.noLessons : '');
  return only && `${t.onlyOnEd} ${only}`;
}

const missingLessons = (ed: EdShelf): Missing[] =>
  lessonsNotRead(ed).map(({ id, name }) => ({
    id: `ed:${id}`,
    name,
    path: lessonPath(ed.courseId, id),
  }));

/** What was not read in three syncs in a row, by name (G-09). */
function NotRead({
  missed,
  updating,
  syncNow,
}: {
  missed: readonly Missing[];
  updating: boolean;
  syncNow: () => void;
}) {
  const { t, online } = useLook();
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
  shelf,
  ed,
  places,
  first,
  reading,
  said,
  mark,
  children,
}: {
  unit: SortedUnit;
  shelf: Shelf | undefined;
  ed: EdShelf | undefined;
  places: readonly Place[];
  /** The one to show until the student chooses. */
  first: Place | undefined;
  reading: Reading;
  said: Said;
  mark: (piece: Markable, done: boolean) => void;
  /** Stands below the chosen week. */
  children: ReactNode;
}) {
  const { t, online } = useLook();
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const open = places.find((place) => place.id === reading.chosen) ?? first;
  if (!open)
    return (
      <>
        <Panel className="notices empty">
          <p>{t.noMaterial}</p>
        </Panel>
        {children}
      </>
    );
  const choose = (place: Place) => {
    reading.choose(place.id);
    // In one column the week stands below the list, maybe out of sight.
    if (matchMedia('(width < 1000px)').matches) heading.current?.focus();
  };
  const { week } = open;
  const path = week && shelf ? weekPath(shelf.unitId, week.number) : '';
  const saved = week && shelf?.weeks.get(week.number);
  /** What a teacher wrote on the page of this week. */
  const written = (id: string, html: string) => (
    <Cleaned
      id={id}
      html={html}
      link={`${MOODLE_ORIGIN}${path}`}
      site="Moodle"
    />
  );
  const inside = (section: SavedSection, week: Week) => {
    const text = saved?.texts[section.number];
    return (
      <>
        {text ? (
          <div
            id={textId(textNames.section(week.number, section.number))}
            className="between"
            tabIndex={-1}
          >
            {written(textNames.section(week.number, section.number), text)}
          </div>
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
            const content = contentOf(piece, week, shelf, reading);
            const html = content.part?.html;
            // Moodle shows nothing of it either, so there is nothing to open.
            if (
              html === '' &&
              isBetween(piece) &&
              !piece.tracked &&
              !piece.gone
            )
              return null;
            if (html && isBetween(piece))
              return (
                <li
                  key={piece.id}
                  id={textId(textNames.part(piece.id))}
                  className="between"
                  tabIndex={-1}
                >
                  {written(textNames.part(piece.id), html)}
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
                  said={saidOf(piece, said)}
                  mark={mark}
                />
                {html && (
                  <div
                    id={textId(textNames.part(piece.id))}
                    className="described"
                    tabIndex={-1}
                  >
                    {written(textNames.part(piece.id), html)}
                  </div>
                )}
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
          {places.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                aria-current={place === open}
                onClick={() => choose(place)}
              >
                <span>{titleOf(place, t)}</span>
                <Share place={place} ed={ed} said={said} />
              </button>
            </li>
          ))}
        </ol>
      </Panel>
      <div>
        {' '}
        <Panel className="week-items">
          <div className="heading">
            <h2 ref={heading} id={`${id}-${week?.id ?? 'ed'}`} tabIndex={-1}>
              {titleOf(open, t)}
            </h2>
            {!online && <span>{t.needsConnection}</span>}
          </div>
          {week?.sections.filter(hasAnything).map((section) => (
            <Fragment key={section.id}>
              {section.id !== week.id && (
                <h3 id={`${id}-${section.id}`}>{section.title || t.noTitle}</h3>
              )}
              {inside(section, week)}
            </Fragment>
          ))}
          {ed && open.lessons.length > 0 && (
            <>
              {week && <h3 id={`${id}-ed`}>{t.lessonsOnEd}</h3>}
              <ul aria-labelledby={`${id}-ed`}>
                {open.lessons.map((lesson) => (
                  <li key={lesson.id}>
                    <LessonRow
                      lesson={lesson}
                      ed={ed}
                      address={lessonAddress(unit.id, { id: lesson.id })}
                      read={() => reading.readLesson(lesson)}
                      isMarked={said.has(lessonKey(lesson))}
                      mark={mark}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
        {children}
      </div>
    </div>
  );
}

/** Lessons that stand in no module have no name of their own on the left. */
export const titleOf = (
  { title, week }: Readonly<{ title: string; week?: unknown }>,
  t: Texts,
) => title || (week ? t.noTitle : t.lessonsOnEd);

/** A folder whose files stand on the page of its week has no other page. */
const isInWeek = ({ id }: SavedPiece, shelf: Shelf | undefined) =>
  [...(shelf?.weeks.values() ?? [])].some(({ parts }) => parts[id]?.files);

/** One lesson of Ed in its week (S-06). */
function LessonRow({
  lesson,
  ed,
  address,
  read,
  isMarked,
  mark,
}: {
  lesson: SavedLesson;
  ed: EdShelf;
  address: string;
  read: () => void;
  /** The student marked it done, and that holds (P-32). */
  isMarked: boolean;
  mark: (lesson: Markable, done: boolean) => void;
}) {
  const { t } = useLook();
  const share = slideProgress(lesson, ed.slides.get(lesson.id));
  const isClosed = !lesson.open || lesson.gone;
  const isDone = (lesson.status === 'done' || isMarked) && !lesson.gone;
  const state = isClosed
    ? closedWords(lesson, t)
    : isDone
      ? isMarked
        ? t.ticked
        : fill(t.complete, { site: 'Ed' })
      : lesson.timed
        ? lesson.minutes
          ? fill(t.minutes, { n: lesson.minutes })
          : t.timed
        : share && share.all > 0
          ? fill(t.slidesDone, { done: share.done, n: share.all })
          : '';
  const words = (
    <>
      <span className={`icon ${isDone ? 'handedIn' : ''}`} aria-hidden="true">
        <Ink name={isDone ? 'tick' : 'lesson'} />
      </span>
      <b>{lesson.name || t.noTitle}</b>
      <small>{[t.edLesson, state].filter(Boolean).join(t.comma)}</small>
    </>
  );
  const className = isDone || isClosed ? 'row off' : 'row';
  /** What was read of one that is closed by now can still be opened. */
  const isKept = ed.slides.get(lesson.id)?.readAt !== undefined;
  if (isClosed && !isKept)
    return <div className={`${className} still`}>{words}</div>;
  const row = (
    <a
      id={rowId(lessonKey(lesson))}
      className={className}
      href={address}
      onClick={(event) => isHere(event) && read()}
    >
      {words}
    </a>
  );
  if (!mayMarkLesson(lesson)) return row;
  return (
    <div className="markable">
      {row}
      <MarkButton
        piece={{ ...lesson, id: lessonKey(lesson) }}
        isMarked={isMarked}
        mark={mark}
      />
    </div>
  );
}

/** How much of a week is done, of what the sites keep track of. */
function Share({
  place,
  ed,
  said,
}: {
  place: Place;
  ed: EdShelf | undefined;
  said: Said;
}) {
  const { t } = useLook();
  const { done, all } = shareOf(
    piecesOf(place.week?.sections ?? []),
    place.lessons,
    ed?.slides,
    said,
  );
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

/** The drawing and the word for what an item is. */
export const kindOf = ({ module }: Pick<Piece, 'module'>) =>
  KINDS[module] ?? (['page', 'activity'] as const);
/** Where an item opens inside Unidock. */
export const addressOf = (unit: UnitKey, { id }: Pick<Piece, 'id'>) =>
  unitAddress(unit, `text/${id.slice('moodle:'.length)}`);

function Item({
  unit,
  content,
  weekLink,
  wasOpen,
  openFile,
  said,
  mark,
}: {
  unit: SortedUnit;
  content: Content;
  weekLink: string;
  wasOpen: boolean;
  openFile: Reading['openFile'];
  said: 'ticked' | 'marked' | undefined;
  mark: (piece: Markable, done: boolean) => void;
}) {
  const { t } = useLook();
  const [isOpen, setIsOpen] = useState(wasOpen);
  const { piece, part, saved, read } = content;
  const { id, name, module, open, tracked, done, gone } = piece;
  const [drawing, kind] = kindOf(piece);
  const isDone = (done || said !== undefined) && !gone;
  const state = gone
    ? fill(t.itemGone, { site: 'Moodle' })
    : !open
      ? fill(t.notOpen, { site: 'Moodle' })
      : done
        ? fill(t.complete, { site: 'Moodle' })
        : said
          ? t[said]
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
  const address = addressOf(unit.id, piece);
  /** With its button, where only the student can say that it is done. */
  const markable = (row: ReactNode) =>
    mayMark(piece) && said !== 'marked' ? (
      <div className="markable">
        {row}
        <MarkButton piece={piece} isMarked={said === 'ticked'} mark={mark} />
      </div>
    ) : (
      row
    );
  if (module === 'page' || module === 'resource')
    return markable(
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
      </a>,
    );
  if (module === 'folder')
    return (
      <>
        {markable(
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
          </button>,
        )}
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
  return markable(
    <MoodleLink path={path} className={className}>
      {words}
    </MoodleLink>,
  );
}
