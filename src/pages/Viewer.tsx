import {
  type MouseEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { Command, OpenedFile } from '../core/commands';
import {
  type FolderFile,
  itemPath,
  mayRead,
  type Part,
  type SavedPiece,
  type SavedText,
} from '../core/material';
import { MOODLE_ORIGIN, MOODLE_START } from '../university/monash';
import { Cleaned } from './Cleaned';
import { Ink } from './ink';
import { useLook } from './look';
import { MoodleLink, Panel } from './parts';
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

/**
 * Why nothing can be shown, and what to do about it. The same words for a text
 * and a folder.
 */
function Instead({ content }: { content: Content }) {
  const { t, online } = useLook();
  const { piece, state, read } = content;
  if (state === 'reading')
    return (
      <div className="bars" aria-busy="true">
        <span className="unseen">{t.updating}</span>
        {Array.from({ length: 3 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: they are all alike
          <i key={i} />
        ))}
      </div>
    );
  const waits = isWaiting(content);
  const canRead = piece.open && !piece.gone;
  return (
    <div className="instead">
      <p>
        {!canRead
          ? piece.gone
            ? t.itemGone
            : t.notOpen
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
function Since({ content: { saved, state } }: { content: Content }) {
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
  useEffect(() => title.current?.focus(), [piece.id]);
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
            {piece.gone ? t.itemGone : t.notOpen}
          </>
        )}
      </p>
      {saved?.html === undefined ? (
        <Instead content={content} />
      ) : saved.html === '' ? (
        <p>{t.textEmpty}</p>
      ) : (
        <Cleaned
          html={saved.html}
          link={`${MOODLE_ORIGIN}${itemPath(piece)}`}
          site="Moodle"
        />
      )}
    </Panel>
  );
}

/** How long an answer may take that was already sent. */
const ON_ITS_WAY = 5000;

/**
 * Has one file fetched and waits for what became of it. It comes over a
 * channel of its own, because a message between the parts of an extension
 * cannot hold a file.
 */
export async function fetchFile(
  send: (command: Command) => Promise<void>,
  asked: Omit<Extract<Command, { type: 'openFile' }>, 'type' | 'to'>,
): Promise<OpenedFile> {
  const to = crypto.randomUUID();
  const channel = new BroadcastChannel(to);
  try {
    const came = new Promise<OpenedFile>((resolve) => {
      channel.onmessage = ({ data }) => resolve(data);
    });
    await send({ type: 'openFile', ...asked, to });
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
  const { t, online } = useLook();
  const title = useRef<HTMLHeadingElement>(null);
  // Its row is gone, so the keyboard goes on here.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each item
  useEffect(() => title.current?.focus(), [piece.id]);
  const { inFolder, state } = file ?? {};
  const opened = state === 'reading' ? undefined : state;
  const canShow = opened?.kind === 'pdf' && navigator.pdfViewerEnabled;
  const canLoad =
    opened?.kind === 'pdf' ||
    opened?.kind === 'other' ||
    opened?.kind === 'tooLarge';
  const canOpen = piece.open && !piece.gone;
  const name = inFolder?.name ?? (piece.name || t.noName);
  const about =
    opened && 'name' in opened && opened.name !== name ? opened.name : '';
  const size =
    opened && 'size' in opened && opened.size ? inWords(opened.size) : '';
  const words =
    state === 'reading'
      ? t.fetchingFile
      : !canOpen
        ? piece.gone
          ? t.itemGone
          : t.notOpen
        : !opened
          ? t.fileNotKept
          : opened.kind !== 'pdf'
            ? t[WHY[opened.kind]]
            : canShow
              ? ''
              : t.noPdfViewer;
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
      {(about || size) && (
        <p className="posted">{[about, size].filter(Boolean).join(t.comma)}</p>
      )}
      <div className="instead">
        <p role="status">
          {words}
          {canOpen && !canLoad && !online && ` ${t.needsConnection}`}
        </p>
        {state === 'reading' ? (
          <div className="bars" aria-busy="true">
            {Array.from({ length: 3 }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: they are all alike
              <i key={i} />
            ))}
          </div>
        ) : (
          canOpen &&
          !canShow && (
            <div className="actions">
              {opened?.kind === 'signedOut' && (
                <MoodleLink path={MOODLE_START} className="button">
                  {fill(t.openSignIn, { site: 'Moodle' })}
                </MoodleLink>
              )}
              {canLoad ? (
                <MoodleLink
                  path={inFolder?.link ?? `${itemPath(piece)}&redirect=1`}
                  className="button"
                >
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
    </Panel>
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
