import { type ReactNode, useEffect, useRef } from 'react';
import {
  type FolderFile,
  itemPath,
  mayRead,
  type Part,
  type SavedPiece,
  type SavedText,
} from '../core/material';
import { MOODLE_ORIGIN } from '../university/monash';
import { Cleaned } from './Cleaned';
import { Ink } from './ink';
import { useLook } from './look';
import { MoodleLink, Panel } from './parts';
import { fill } from './texts';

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

/** The files of a folder that was opened in its week. */
export function Files({ content }: { content: Content }) {
  const { t } = useLook();
  const { piece, part, saved } = content;
  const files: readonly FolderFile[] | undefined = part?.files ?? saved?.files;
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
            {files.map(({ name, link }) => (
              <li key={link}>
                <MoodleLink path={link} className="row">
                  <span className="icon" aria-hidden="true">
                    <Ink name="file" />
                  </span>
                  <b>{name}</b>
                </MoodleLink>
              </li>
            ))}
          </ul>
        </>
      )}
      {piece.open && !piece.gone && (
        <MoodleLink path={itemPath(piece)} className="button">
          {t.openOnMoodle}
        </MoodleLink>
      )}
    </div>
  );
}
