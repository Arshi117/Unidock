import {
  type MouseEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Command, OpenedFile } from '../core/commands';
import {
  type EdShelf,
  type FolderFile,
  itemPath,
  mayRead,
  mayReadLesson,
  mayReadWork,
  type Part,
  type Question,
  type SavedLesson,
  type SavedPiece,
  type SavedQuiz,
  type SavedSlides,
  type SavedTask,
  type SavedText,
  type Slide,
  type SlideKind,
  type Submission,
} from '../core/material';
import { slideSource, textNames } from '../core/videos';
import { ED_START, MOODLE_ORIGIN, MOODLE_START } from '../university/monash';
import { videoAt } from '../university/players';
import { Cleaned } from './Cleaned';
import { Ink } from './ink';
import { useListed } from './listed';
import { useLook } from './look';
import { Player } from './Player';
import { MoodleLink, Panel } from './parts';
import { usePlaying } from './playing';
import { fill, type Texts } from './texts';

/** What the page of a unit knows of one text page or folder. */
export type Content = Readonly<{
  piece: SavedPiece;
  /** What the page of its week says of it. */
  part: Part | undefined;
  saved: SavedText | undefined;
  /** The student's press is on its way, or it failed. */
  state: 'reading' | 'failed' | undefined;
  /** Reads it now. Only the student's own press may do that (P-15 rule 4). */
  read: () => void;
}>;

/** Whether it waits for the student, because viewing it may tick it. */
export const isWaiting = ({ piece, part, saved }: Omit<Content, 'read'>) =>
  piece.open &&
  !piece.gone &&
  part !== undefined &&
  !mayRead(piece, part) &&
  !part.files &&
  saved?.readAt === undefined;

/** Something is on its way. */
function Reading() {
  const { t } = useLook();
  return (
    <div className="bars" aria-busy="true">
      <span className="unseen">{t.updating}</span>
      {Array.from({ length: 3 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: they are all alike
        <i key={i} />
      ))}
    </div>
  );
}

/**
 * Why nothing can be shown, and what to do about it. The same words for a text
 * and a folder.
 */
function Instead({ content }: { content: Content }) {
  const { t, online } = useLook();
  const { piece, state, read } = content;
  if (state === 'reading') return <Reading />;
  const waits = isWaiting(content);
  const canRead = piece.open && !piece.gone;
  return (
    <div className="instead">
      <p>
        {!canRead
          ? fill(piece.gone ? t.itemGone : t.notOpen, { site: 'Moodle' })
          : state === 'failed'
            ? t.textFailed
            : waits
              ? t.viewingCounts
              : t.textNotRead}
        {canRead && !online && ` ${t.needsConnection}`}
      </p>
      {canRead && (
        <button
          type="button"
          className="button"
          disabled={!online}
          onClick={read}
        >
          {state === 'failed' ? t.tryAgain : waits ? t.viewIt : t.readIt}
        </button>
      )}
    </div>
  );
}

/** When what is shown was read, and whether a newer try failed. */
function Since({
  content: { saved, state },
}: {
  content: Readonly<{
    saved: Pick<SavedText, 'readAt'> | undefined;
    state: Content['state'];
  }>;
}) {
  const { t, write } = useLook();
  if (saved?.readAt === undefined) return null;
  const time = write.since(saved.readAt);
  return state === 'failed'
    ? fill(t.textFailedOld, { time })
    : `${fill(t.textRead, { time })}${state === 'reading' ? `${t.comma}${t.updating}` : ''}`;
}

/** One text page of Moodle, inside Unidock (S-07). */
export function Viewer({
  content,
  back,
}: {
  content: Content;
  /** The way back to its week. */
  back: ReactNode;
}) {
  const { t } = useLook();
  const { piece, saved } = content;
  const title = useRef<HTMLHeadingElement>(null);
  // Its row is gone, so the keyboard goes on here.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each item
  useEffect(() => {
    // Unless a player that was asked for in a list has it already.
    if (!document.activeElement?.closest('.video')) title.current?.focus();
  }, [piece.id]);
  const isOpen = piece.open && !piece.gone;
  return (
    <Panel className="viewer">
      <div className="actions">
        {back}
        {isOpen && (
          <MoodleLink path={itemPath(piece)} className="button">
            {t.openOnMoodle}
          </MoodleLink>
        )}
      </div>
      <h2 ref={title} tabIndex={-1}>
        {piece.name || t.noName}
      </h2>
      <p className="posted" role="status">
        <Since content={content} />
        {!isOpen && saved?.readAt !== undefined && (
          <>
            <br />
            {fill(piece.gone ? t.itemGone : t.notOpen, { site: 'Moodle' })}
          </>
        )}
      </p>
      {saved?.html === undefined ? (
        <Instead content={content} />
      ) : saved.html === '' ? (
        <p>{fill(t.textEmpty, { site: 'Moodle' })}</p>
      ) : (
        <Cleaned
          id={textNames.page(piece.id)}
          html={saved.html}
          link={`${MOODLE_ORIGIN}${itemPath(piece)}`}
          site="Moodle"
        />
      )}
    </Panel>
  );
}

type Unanswered<T> = T extends unknown ? Omit<T, 'to'> : never;
/** What asks for a file; `to` is added where it is sent. */
type FileCommand = Unanswered<
  Extract<Command, { type: 'openFile' | 'openSlide' }>
>;

/** How long an answer may take that was already sent. */
const ON_ITS_WAY = 5000;

/**
 * Has one file or slide fetched and waits for what became of it. It comes over a
 * channel of its own, because a message between the parts of an extension
 * cannot hold a file.
 */
export async function fetchFile(
  send: (command: Command) => Promise<void>,
  asked: FileCommand,
): Promise<OpenedFile> {
  const to = crypto.randomUUID();
  const channel = new BroadcastChannel(to);
  try {
    const came = new Promise<OpenedFile>((resolve) => {
      channel.onmessage = ({ data }) => resolve(data);
    });
    await send({ ...asked, to });
    return await Promise.race([
      came,
      new Promise<OpenedFile>((resolve) =>
        setTimeout(() => resolve({ kind: 'unreachable' }), ON_ITS_WAY),
      ),
    ]);
  } catch {
    return { kind: 'unreachable' };
  } finally {
    channel.close();
  }
}

/** A file that the student opened, while its page is open. */
export type ShownFile = Readonly<{
  item: SavedPiece['id'];
  /** Its address and name in the folder `item`. */
  inFolder?: FolderFile;
  state: 'reading' | OpenedFile;
}>;

const WHY = {
  other: 'fileOther',
  tooLarge: 'fileTooLarge',
  signedOut: 'fileSignedOut',
  refused: 'fileRefused',
  elsewhere: 'fileElsewhere',
  unreachable: 'fileFailed',
} as const satisfies Record<Exclude<OpenedFile['kind'], 'pdf'>, keyof Texts>;

/** One file of Moodle, inside Unidock when it is a PDF (S-07, D-22). */
export function FileViewer({
  piece,
  file,
  open,
  back,
}: {
  piece: SavedPiece;
  /** Undefined until the student opens it: an address alone fetches nothing. */
  file: ShownFile | undefined;
  open: () => void;
  back: ReactNode;
}) {
  const { t } = useLook();
  const title = useRef<HTMLHeadingElement>(null);
  // Its row is gone, so the keyboard goes on here.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each item
  useEffect(() => title.current?.focus(), [piece.id]);
  const { inFolder, state } = file ?? {};
  const canOpen = piece.open && !piece.gone;
  const name = inFolder?.name ?? (piece.name || t.noName);
  return (
    <Panel className="viewer">
      <div className="actions">
        {back}
        {canOpen && (
          <MoodleLink path={itemPath(piece)} className="button">
            {t.openOnMoodle}
          </MoodleLink>
        )}
      </div>
      <h2 ref={title} tabIndex={-1}>
        {name}
      </h2>
      <OneFile
        name={name}
        site="Moodle"
        state={state}
        closed={
          canOpen
            ? undefined
            : fill(piece.gone ? t.itemGone : t.notOpen, { site: 'Moodle' })
        }
        link={inFolder?.link ?? `${itemPath(piece)}&redirect=1`}
        open={open}
      />
    </Panel>
  );
}

/** A file below its title: what is in it, or why not and what can be done. */
function OneFile({
  name,
  site,
  state,
  closed,
  link,
  open,
}: {
  name: string;
  site: string;
  state: ShownFile['state'] | undefined;
  /** Why it cannot be opened at all. */
  closed?: string | undefined;
  /** Where it can be downloaded. */
  link: string;
  open: () => void;
}) {
  const { t, online } = useLook();
  const opened = state === 'reading' ? undefined : state;
  const canShow = opened?.kind === 'pdf' && navigator.pdfViewerEnabled;
  const canLoad =
    opened?.kind === 'pdf' ||
    opened?.kind === 'other' ||
    opened?.kind === 'tooLarge';
  const about =
    opened && 'name' in opened && opened.name !== name ? opened.name : '';
  const size =
    opened && 'size' in opened && opened.size ? inWords(opened.size) : '';
  const words =
    state === 'reading'
      ? t.fetchingFile
      : (closed ??
        (!opened
          ? t.fileNotKept
          : opened.kind !== 'pdf'
            ? fill(t[WHY[opened.kind]], { site })
            : canShow
              ? ''
              : t.noPdfViewer));
  return (
    <>
      {(about || size) && (
        <p className="posted">{[about, size].filter(Boolean).join(t.comma)}</p>
      )}
      <div className="instead">
        <p role="status">
          {words}
          {!closed && !canLoad && !online && ` ${t.needsConnection}`}
        </p>
        {state === 'reading' ? (
          <Reading />
        ) : (
          !closed &&
          !canShow && (
            <div className="actions">
              {opened?.kind === 'signedOut' && (
                <MoodleLink path={MOODLE_START} className="button">
                  {fill(t.openSignIn, { site })}
                </MoodleLink>
              )}
              {canLoad ? (
                <MoodleLink path={link} className="button">
                  {t.download}
                </MoodleLink>
              ) : (
                <button
                  type="button"
                  className="button"
                  disabled={!online}
                  onClick={open}
                >
                  {opened ? t.tryAgain : t.openFile}
                </button>
              )}
            </div>
          )
        )}
      </div>
      {canShow && <Pdf blob={opened.blob} name={name} />}
    </>
  );
}

const inWords = (bytes: number) =>
  bytes < 1_000_000
    ? `${Math.max(1, Math.round(bytes / 1000))} KB`
    : `${(bytes / 1_000_000).toFixed(1)} MB`;

/**
 * The browser's own viewer. An address like this one is a page of Unidock's
 * own, so nothing but a PDF, typed as such by the gate, may be behind it.
 */
function Pdf({ blob, name }: { blob: Blob; name: string }) {
  const [address, setAddress] = useState<string>();
  useEffect(() => {
    if (blob.type !== 'application/pdf') return;
    const made = URL.createObjectURL(blob);
    setAddress(made);
    return () => URL.revokeObjectURL(made);
  }, [blob]);
  return address ? <iframe src={address} title={name} /> : null;
}

/** The files of a folder that was opened in its week. */
export function Files({
  content,
  address,
  openFile,
}: {
  content: Content;
  /** Where a PDF of it is shown inside Unidock. */
  address: string;
  openFile: (file: FolderFile) => void;
}) {
  const { t } = useLook();
  const { piece, part, saved } = content;
  const files: readonly FolderFile[] | undefined = part?.files ?? saved?.files;
  const canOpen = piece.open && !piece.gone;
  return (
    <div className="files">
      {files === undefined ? (
        <Instead content={content} />
      ) : (
        <>
          {!part?.files && (
            <p className="posted">
              <Since content={content} />
            </p>
          )}
          {files.length === 0 && <p>{t.folderEmpty}</p>}
          <ul>
            {files.map((file) => {
              const isPdf = /\.pdf$/i.test(file.name) && canOpen;
              const words = (
                <>
                  <span className="icon" aria-hidden="true">
                    <Ink name="file" />
                  </span>
                  <b>{file.name}</b>
                  <small>{isPdf ? t.pdf : t.download}</small>
                </>
              );
              return (
                <li key={file.link}>
                  {isPdf ? (
                    <a
                      className="row"
                      href={address}
                      onClick={(event) => isHere(event) && openFile(file)}
                    >
                      {words}
                    </a>
                  ) : (
                    <MoodleLink path={file.link} className="row">
                      {words}
                    </MoodleLink>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {canOpen && (
        <MoodleLink path={itemPath(piece)} className="button">
          {t.openOnMoodle}
        </MoodleLink>
      )}
    </div>
  );
}

/** Not a press that opens another tab: there it would be fetched for nothing. */
export const isHere = (press: MouseEvent) =>
  !press.ctrlKey && !press.metaKey && !press.shiftKey;

/** Where a lesson, or one slide of it, is on Ed. */
export const lessonPath = (course: number, lesson: number, slide?: number) =>
  `${ED_START}courses/${course}/lessons/${lesson}${slide ? `/slides/${slide}` : ''}`;

/** The kinds of slides that Unidock leaves to Ed, in words. */
const ON_ED = {
  pdf: 'pdf',
  video: 'partVideo',
  web: 'webPage',
  code: 'codeTask',
  other: 'partOther',
} as const satisfies Record<Exclude<SlideKind, 'text' | 'quiz'>, keyof Texts>;

/** One lesson of Ed: its slides on the left, the open one beside them (S-07). */
export function LessonViewer({
  shelf: { courseId, slides: allSlides, quizzes, tasks },
  lesson,
  chosen,
  choose,
  state,
  read,
  fetchSlide,
  back,
}: {
  shelf: EdShelf;
  lesson: SavedLesson;
  /** The slide that the student chose. */
  chosen: number | undefined;
  choose: (slide: number) => void;
  state: Content['state'];
  read: () => void;
  fetchSlide: (slide: number) => Promise<OpenedFile>;
  back: ReactNode;
}) {
  const { t } = useLook();
  const title = useRef<HTMLHeadingElement>(null);
  const [isListOpen, setIsListOpen] = useState(false);
  const saved = allSlides.get(lesson.id);
  const slides = lesson.timed ? [] : (saved?.slides ?? []);
  // Where it opens stays the same when a slide is done meanwhile.
  const first = useRef<number>(undefined);
  first.current ??= (slides.find(({ done }) => !done) ?? slides[0])?.id;
  const open =
    slides.find(({ id }) => id === chosen) ??
    slides.find(({ id }) => id === first.current) ??
    slides[0];
  const at = open ? slides.indexOf(open) : -1;
  // What was pressed may be gone, so the keyboard goes on here.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each slide
  useEffect(() => {
    // Unless a player that was asked for in a list has it already.
    if (!document.activeElement?.closest('.video')) title.current?.focus();
  }, [lesson.id, open?.id]);
  const listed = useListed();
  const videos = useMemo(
    () => (open ? listed(slideSource(open)) : []),
    [listed, open],
  );
  // One alone needs no list.
  const hasList = videos.length > 1;
  const { playing, ask } = usePlaying();
  /** The slide whose videos are folded away. */
  const [folded, setFolded] = useState<number>();
  const name = lesson.name || t.noTitle;
  const canOpen = lesson.open && !lesson.gone;
  const bar = (
    <div className="actions">
      {back}
      {canOpen && !lesson.timed && (
        <MoodleLink
          path={lessonPath(courseId, lesson.id, open?.id)}
          className="button"
        >
          {fill(t.openOn, { site: 'Ed' })}
        </MoodleLink>
      )}
    </div>
  );
  if (!open)
    return (
      <Panel className="viewer">
        {bar}
        <h2 ref={title} tabIndex={-1}>
          {name}
        </h2>
        <NoSlides
          courseId={courseId}
          lesson={lesson}
          saved={saved}
          state={state}
          read={read}
        />
      </Panel>
    );
  const go = (slide: Slide | undefined) => {
    if (!slide) return;
    setIsListOpen(false);
    choose(slide.id);
  };
  const place = fill(t.slideOf, { i: at + 1, n: slides.length });
  return (
    <div className="lesson">
      <Panel className={`slides ${isListOpen ? 'open' : ''}`}>
        <h2>
          <span>{name}</span>
          <button
            type="button"
            aria-expanded={isListOpen}
            onClick={() => setIsListOpen(!isListOpen)}
          >
            <span>{name}</span>
            <small>
              {[place, hasList && fill(t.videoCount, { n: videos.length })]
                .filter(Boolean)
                .join(t.comma)}
            </small>
            <Ink name="down" className="sign" />
          </button>
        </h2>
        <ol aria-label={t.slides}>
          {slides.map((slide, n) => (
            <li key={slide.id}>
              <button
                type="button"
                aria-current={slide === open}
                {...(slide === open &&
                  hasList && { 'aria-expanded': folded !== slide.id })}
                onClick={() => {
                  if (slide !== open || !hasList) go(slide);
                  else setFolded(folded === slide.id ? undefined : slide.id);
                }}
              >
                <i aria-hidden="true">
                  {slide.done ? <Ink name="tick" /> : n + 1}
                </i>
                <span>
                  {slide.name || t.noTitle}
                  {slide.done && (
                    <span className="unseen">
                      {`${t.comma}${fill(t.complete, { site: 'Ed' })}`}
                    </span>
                  )}
                </span>
              </button>
              {slide === open && hasList && folded !== slide.id && (
                <ul aria-label={t.videos}>
                  {videos.map(({ id, name }) => (
                    <li key={id}>
                      <button
                        type="button"
                        aria-current={id === playing}
                        onClick={() => {
                          setIsListOpen(false);
                          ask(id);
                        }}
                      >
                        <i aria-hidden="true">
                          <Ink name="play" />
                        </i>
                        <span>
                          {name}
                          {id === playing && <small>{t.playing}</small>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </Panel>
      <Panel className="viewer">
        {bar}
        <h2 ref={title} tabIndex={-1}>
          {open.name || t.noTitle}
        </h2>
        <p className="posted" role="status">
          {place}
          {open.done && `${t.comma}${fill(t.complete, { site: 'Ed' })}`}
          <br />
          <Since
            content={{
              saved: quizzes.get(open.id) ?? tasks.get(open.id) ?? saved,
              state,
            }}
          />
          {!canOpen && (
            <>
              <br />
              {closedWords(lesson, t)}
            </>
          )}
        </p>
        <SlideContent
          key={open.id}
          slide={open}
          link={lessonPath(courseId, lesson.id, open.id)}
          canOpen={canOpen}
          fetchSlide={() => fetchSlide(open.id)}
          task={
            <CodeTask
              saved={tasks.get(open.id)}
              link={lessonPath(courseId, lesson.id, open.id)}
              canOpen={canOpen}
              mayRead={mayReadWork(lesson)}
              state={state}
              read={read}
            />
          }
          quiz={
            <Quiz
              quiz={quizzes.get(open.id)}
              link={lessonPath(courseId, lesson.id, open.id)}
              canOpen={canOpen}
              isDone={open.done}
              mayRead={mayReadWork(lesson)}
              state={state}
              read={read}
            />
          }
        />
        <div className="actions turn">
          <button
            type="button"
            className="button"
            disabled={at === 0}
            onClick={() => go(slides[at - 1])}
          >
            {t.previousSlide}
          </button>
          <button
            type="button"
            className="button"
            disabled={at === slides.length - 1}
            onClick={() => go(slides[at + 1])}
          >
            {t.nextSlide}
          </button>
        </div>
      </Panel>
    </div>
  );
}

/** Why a lesson is closed to the student. */
export const closedWords = (lesson: SavedLesson, t: Texts) =>
  !lesson.gone && lesson.later
    ? t.notReleased
    : fill(lesson.gone ? t.itemGone : t.notOpen, { site: 'Ed' });

/** A lesson without any slide to show: why, and what can be done. */
function NoSlides({
  courseId,
  lesson,
  saved,
  state,
  read,
}: {
  courseId: number;
  lesson: SavedLesson;
  saved: SavedSlides | undefined;
  state: Content['state'];
  read: () => void;
}) {
  const { t, online } = useLook();
  if (!lesson.open || lesson.gone)
    return (
      <div className="instead">
        <p>{closedWords(lesson, t)}</p>
      </div>
    );
  if (!mayReadLesson(lesson))
    return (
      <div className="instead">
        {lesson.minutes && <p>{fill(t.onceStarted, { n: lesson.minutes })}</p>}
        <p>{t.timedLesson}</p>
        <MoodleLink path={lessonPath(courseId, lesson.id)} className="button">
          {t.startOnEd}
        </MoodleLink>
      </div>
    );
  if (state === 'reading') return <Reading />;
  const isRead = saved?.readAt !== undefined;
  return (
    <div className="instead">
      <p role="status">
        {state === 'failed'
          ? t.textFailed
          : isRead
            ? t.noSlides
            : t.textNotRead}
        {!online && ` ${t.needsConnection}`}
      </p>
      {(!isRead || state === 'failed') && (
        <button
          type="button"
          className="button"
          disabled={!online}
          onClick={read}
        >
          {state === 'failed' ? t.tryAgain : t.readIt}
        </button>
      )}
    </div>
  );
}

/** What stands on a slide, or its kind and the way to it. */
function SlideContent({
  slide,
  link,
  canOpen,
  fetchSlide,
  quiz,
  task,
}: {
  slide: Slide;
  link: string;
  canOpen: boolean;
  fetchSlide: () => Promise<OpenedFile>;
  /** What stands there when it is a quiz. */
  quiz: ReactNode;
  /** What stands there when it is a code task. */
  task: ReactNode;
}) {
  const { t } = useLook();
  const { kind, html, file } = slide;
  const video = slide.video && videoAt(slide.video);
  const isFile = kind === 'pdf' && file !== undefined && canOpen;
  return (
    <>
      {html && (
        <Cleaned
          id={textNames.slide(slide.id)}
          html={html}
          link={link}
          site="Ed"
        />
      )}
      {isFile ? (
        <SlideFile slide={slide} link={file} fetchSlide={fetchSlide} />
      ) : video ? (
        <Player
          id={`${textNames.slide(slide.id)}/own`}
          video={video}
          name={slide.name}
        />
      ) : kind === 'quiz' ? (
        quiz
      ) : slide.task !== undefined ? (
        task
      ) : kind === 'text' ? (
        !html && <p>{fill(t.textEmpty, { site: 'Ed' })}</p>
      ) : (
        <p className="on-ed">
          {t[ON_ED[kind]]}{' '}
          {canOpen && (
            <MoodleLink path={link} className="button">
              {fill(t.opensOn, { site: 'Ed' })}
            </MoodleLink>
          )}
        </p>
      )}
    </>
  );
}

/**
 * The questions of a quiz with the student's own answers. Answering them, and
 * the right answers, stay on Ed.
 */
function Quiz({
  quiz,
  link,
  canOpen,
  isDone,
  mayRead: isFree,
  state,
  read,
}: {
  quiz: SavedQuiz | undefined;
  link: string;
  canOpen: boolean;
  isDone: boolean;
  /** Ed sets no limit to the attempts. */
  mayRead: boolean;
  state: Content['state'];
  read: () => void;
}) {
  const { t } = useLook();
  const onEd = (words: string) =>
    canOpen && (
      <MoodleLink path={link} className="button">
        {words}
      </MoodleLink>
    );
  const opensOn = onEd(fill(t.opensOn, { site: 'Ed' }));
  if (quiz?.readAt === undefined) {
    if (!isFree)
      return (
        <div className="instead">
          <p>{canOpen ? t.limitedQuiz : t.quizNotRead}</p>
          {opensOn}
        </div>
      );
    return (
      <WorkNotRead
        notRead={t.quizNotRead}
        failed={t.quizFailed}
        isMissed={quiz?.missed !== undefined}
        state={state}
        read={read}
        way={opensOn}
      />
    );
  }
  if (quiz.questions.length === 0)
    return (
      <div className="instead">
        <p>{t.noQuestions}</p>
        {opensOn}
      </div>
    );
  return (
    <>
      <ol className="questions">
        {quiz.questions.map((question) => (
          <li key={question.id}>
            {question.kind === 'other' ? (
              <p className="on-ed">
                {t.otherQuestion} {opensOn}
              </p>
            ) : (
              <>
                <Cleaned html={question.html} link={link} site="Ed" />
                <Choices question={question} link={link} />
              </>
            )}
            <Result question={question} />
          </li>
        ))}
      </ol>
      {!isDone && onEd(t.answerOnEd)}
    </>
  );
}

/** A quiz or a result that is not here yet, and the way to get it. */
function WorkNotRead({
  notRead,
  failed,
  isMissed,
  state,
  read,
  way,
}: {
  notRead: string;
  failed: string;
  isMissed: boolean;
  state: Content['state'];
  read: () => void;
  /** The link to Ed. */
  way: ReactNode;
}) {
  const { t, online } = useLook();
  if (state === 'reading') return <Reading />;
  const isFailed = state === 'failed' || isMissed;
  return (
    <div className="instead">
      <p role="status">
        {isFailed ? failed : notRead}
        {!online && ` ${t.needsConnection}`}
      </p>
      <div className="actions">
        <button
          type="button"
          className="button"
          disabled={!online}
          onClick={read}
        >
          {isFailed ? t.tryAgain : t.readIt}
        </button>
        {way}
      </div>
    </div>
  );
}

/** How a submission stands, in words. */
const SUBMITTED = {
  passed: 'taskPassed',
  failed: 'taskFailed',
  error: 'taskError',
  submitted: 'submitted',
  waiting: 'taskWaiting',
  unmarked: 'taskUnmarked',
  other: 'taskOther',
} as const satisfies Record<Submission['state'], keyof Texts>;

/** What came of the student's last submission. The code itself stays on Ed. */
function CodeTask({
  saved,
  link,
  canOpen,
  mayRead: isFree,
  state,
  read,
}: {
  saved: SavedTask | undefined;
  link: string;
  canOpen: boolean;
  /** Ed sets no limit to the attempts. */
  mayRead: boolean;
  state: Content['state'];
  read: () => void;
}) {
  const { t, write } = useLook();
  const way = canOpen && (
    <MoodleLink path={link} className="button">
      {t.openCode}
    </MoodleLink>
  );
  if (saved?.readAt === undefined && isFree)
    return (
      <WorkNotRead
        notRead={t.resultNotRead}
        failed={t.resultFailed}
        isMissed={saved?.missed !== undefined}
        state={state}
        read={read}
        way={way}
      />
    );
  if (!saved?.last)
    return (
      <div className="instead">
        <p>
          {saved?.readAt !== undefined
            ? t.nothingSubmitted
            : canOpen
              ? t.limitedResult
              : t.resultNotRead}
        </p>
        {way}
      </div>
    );
  const { at, state: outcome, tests, feedback, mark, more } = saved.last;
  return (
    <>
      <section className="submission">
        <h3>{t.lastSubmission}</h3>
        <p
          className={`result ${outcome === 'passed' ? 'right' : outcome === 'failed' || outcome === 'error' ? 'wrong' : ''}`}
        >
          {t[SUBMITTED[outcome]]}
        </p>
        {tests && (
          <p>{fill(t.testsPassed, { n: tests.passed, all: tests.all })}</p>
        )}
        <p className="posted">
          {fill(t.submittedAt, { time: write.since(at) })}
        </p>
        {(feedback || mark || more) && (
          <>
            <h3>{t.feedback}</h3>
            {mark && <p>{fill(t.markIs, { mark })}</p>}
            {feedback && <Cleaned html={feedback} link={link} site="Ed" />}
            {more && <p>{t.moreFeedback}</p>}
          </>
        )}
      </section>
      {way}
    </>
  );
}

/** What could be chosen, with the student's own choice marked. */
function Choices({ question, link }: { question: Question; link: string }) {
  const { t } = useLook();
  const { choices, answer } = question;
  const all = choices
    ? choices.map((html, n) => ({
        words: <Cleaned html={html} link={link} site="Ed" />,
        isMine: typeof answer === 'object' && answer.includes(n),
      }))
    : [true, false].map((claim) => ({
        words: claim ? t.isTrue : t.isFalse,
        isMine: answer === claim,
      }));
  return (
    <ul className="choices">
      {all.map(({ words, isMine }, n) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: Ed knows them by place
        <li key={n} className={isMine ? 'mine' : ''}>
          <div>{words}</div>
          {isMine && <small>{t.yourAnswer}</small>}
        </li>
      ))}
    </ul>
  );
}

/** Whether it was right, only where Ed says so. */
function Result({
  question: { kind, answered, right },
}: {
  question: Question;
}) {
  const { t } = useLook();
  if (!answered) return <p className="result">{t.notAnswered}</p>;
  if (right !== undefined)
    return (
      <p className={`result ${right ? 'right' : 'wrong'}`}>
        {right ? t.isRight : t.isWrong}
      </p>
    );
  return kind === 'other' ? <p className="result">{t.answered}</p> : null;
}

/** The PDF of the slide that is open. It is not kept once that is left. */
function SlideFile({
  slide,
  link,
  fetchSlide,
}: {
  slide: Slide;
  link: string;
  fetchSlide: () => Promise<OpenedFile>;
}) {
  const { t, online } = useLook();
  const [state, setState] = useState<'reading' | OpenedFile>();
  const isLeft = useRef(false);
  const open = async () => {
    setState('reading');
    const opened = await fetchSlide();
    if (!isLeft.current) setState(opened);
  };
  // Choosing the slide was the press on it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each slide
  useEffect(() => {
    isLeft.current = false;
    if (online) void open();
    return () => {
      isLeft.current = true;
    };
  }, []);
  return (
    <OneFile
      name={slide.name || t.pdf}
      site="Ed"
      state={state}
      link={link}
      open={open}
    />
  );
}
