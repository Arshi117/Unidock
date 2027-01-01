import { type ReactNode, useEffect, useRef, useState } from 'react';
import { itemPath } from '../core/material';
import { type Recordings, recordingsOf } from '../core/videos';
import type { UnitPage } from '../store/material';
import { Heading } from './Deadlines';
import { Ink } from './ink';
import { useLook } from './look';
import { Player } from './Player';
import { MoodleLink, Panel } from './parts';
import { fill } from './texts';
import { isHere } from './Viewer';

const SITE = 'Echo360';
/** Where a link to recordings stands on Moodle. */
const linkPath = ({ id }: Recordings['links'][number]) =>
  itemPath({ id, module: 'lti' });

/**
 * The videos of one unit (S-06): its lecture recordings, or the one that is
 * open. What was not read is said, never shown as none (H-03).
 */
export function Videos({
  page: { material, tools = [] },
  isOnMoodle,
  open,
  addressOf,
  back,
  isOver,
  state,
  read,
}: {
  page: UnitPage;
  isOnMoodle: boolean;
  /** The number of the lecture that is open. */
  open: string | undefined;
  addressOf: (lecture: string) => string;
  /** The address of the list. */
  back: string;
  /** A completed unit is read once, and then only by "Sync now" (P-18). */
  isOver: boolean;
  /** Whether the lectures are being read, or the last try failed. */
  state: 'reading' | 'failed' | undefined;
  /** `again` is the student's press. */
  read: (again: boolean) => void;
}) {
  const { t, write, online } = useLook();
  /** Loaded by a press alone: an address that is opened again plays nothing. */
  const [playing, setPlaying] = useState<string>();
  const found = recordingsOf(isOnMoodle ? material?.sections : [], tools);
  /** The way back leads to the row of the one that was open. */
  const seen = useRef<string>(undefined);
  useEffect(() => {
    if (open) seen.current = open;
    else {
      setPlaying(undefined);
      if (seen.current) document.getElementById(rowId(seen.current))?.focus();
    }
  }, [open]);

  const isWanted =
    online &&
    found !== undefined &&
    found.links.length + found.notRead.length > 0 &&
    !(isOver && found.readAt !== undefined && found.notRead.length === 0);
  const latest = useRef(read);
  latest.current = read;
  // Opening the videos is what asks for them (P-09), and so is coming back
  // online here.
  useEffect(() => {
    if (isWanted) latest.current(false);
  }, [isWanted]);

  const isOut =
    state === 'failed' &&
    tools.some(({ lastTry }) => lastTry?.outcome === 'signedOut');
  const ways = (links: Recordings['links']) =>
    links.map((link) => (
      <MoodleLink key={link.id} path={linkPath(link)} className="button">
        {fill(t.openOn, { site: SITE })}
        {links.length > 1 && ` (${link.name || t.noName})`}
      </MoodleLink>
    ));
  const again = (
    <button
      type="button"
      className="button"
      disabled={!online}
      aria-disabled={state === 'reading'}
      onClick={() => read(true)}
    >
      {state === 'reading' ? t.updating : t.tryAgain}
    </button>
  );
  /** Also while Unidock signs in, which takes some seconds (S-07). */
  const signIn = (links: Recordings['links']) => (
    <div className="instead" aria-busy={state === 'reading'}>
      <p role="status">
        {t.echoSignIn}
        {state === 'reading' && ` ${t.updating}`}
      </p>
      {state !== 'reading' && (
        <div className="actions">
          {ways(links)}
          {again}
        </div>
      )}
    </div>
  );

  if (open) {
    const lecture = found?.lectures.find(({ id }) => id === open);
    const name = lecture?.name || t.lecture;
    return (
      <OneVideo
        key={open}
        title={name}
        when={
          lecture &&
          (lecture.at === undefined ? t.noDate : write.full(lecture.at))
        }
        back={
          <a className="button" href={back}>
            {fill(t.backTo, { week: t.videos })}
          </a>
        }
      >
        {!lecture ? (
          <p>{t.lectureNotFound}</p>
        ) : lecture.isWaiting ? (
          <p>{t.noRecordingYet}</p>
        ) : (
          <Player
            video={{ on: 'echo360', id: lecture.id }}
            name={name}
            isPlaying={playing === lecture.id}
            play={() => setPlaying(lecture.id)}
            {...(online && (state === 'reading' || isOut)
              ? { instead: signIn(found?.links ?? []) }
              : {})}
          />
        )}
      </OneVideo>
    );
  }

  const waits = state === 'reading' && !found?.lectures.length;
  const title = <Heading n={0}>{t.videos}</Heading>;
  if (!found)
    return (
      <Panel className="week-items">
        {title}
        <p className="note">{t.materialNotRead}</p>
      </Panel>
    );
  const { lectures, links, notRead, isCut, readAt } = found;
  return (
    <>
      <div role="status">
        {state === 'failed' && readAt !== undefined && !isOut && (
          <p className="banner">
            <span>{fill(t.videosOld, { time: write.since(readAt) })}</span>
            {again}
          </p>
        )}
      </div>
      <Panel className="week-items" busy={waits}>
        {title}
        {(waits && links.length > 0) || isOut ? (
          signIn(links)
        ) : waits ? (
          <div className="bars">
            <span className="unseen">{t.updating}</span>
            {Array.from({ length: 4 }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: they are all alike
              <i key={i} />
            ))}
          </div>
        ) : notRead.length > 0 ? (
          <div className="instead">
            <p>{online ? t.videosNotRead : t.videosNotKept}</p>
            <div className="actions">
              {notRead.map((link) => (
                <MoodleLink
                  key={link.id}
                  path={linkPath(link)}
                  className="button"
                >
                  {link.name || t.noName}
                </MoodleLink>
              ))}
              {again}
            </div>
          </div>
        ) : (
          lectures.length === 0 && (
            <p className="note">
              {links.length > 0 ? t.noLectures : t.noVideos}
            </p>
          )
        )}
        {lectures.length > 0 && (
          <ul className="videos">
            {lectures.map(({ id, name, at, isWaiting }) => {
              const words = (
                <>
                  <span className="screen" aria-hidden="true">
                    {!isWaiting && <Ink name="play" />}
                  </span>
                  <b>{name || t.lecture}</b>
                  <small>
                    {[
                      at === undefined ? t.noDate : write.full(at),
                      SITE,
                      isWaiting && t.noRecordingYet,
                    ]
                      .filter(Boolean)
                      .join(t.comma)}
                  </small>
                </>
              );
              return (
                <li key={id}>
                  {isWaiting ? (
                    <div className="still">{words}</div>
                  ) : (
                    <a
                      id={rowId(id)}
                      href={addressOf(id)}
                      onClick={(event) => isHere(event) && setPlaying(id)}
                    >
                      {words}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {isCut && (
          <div className="instead">
            <p>{t.videosCut}</p>
            <div className="actions">{ways(links)}</div>
          </div>
        )}
      </Panel>
    </>
  );
}

const rowId = (lecture: string) => `video-${lecture}`;

function OneVideo({
  title,
  when,
  back,
  children,
}: {
  title: string;
  when: string | undefined;
  back: ReactNode;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Its row is gone, so the keyboard goes on here. A player that was asked for
  // takes it from there.
  useEffect(() => {
    if (!document.activeElement?.matches('iframe')) heading.current?.focus();
  }, []);
  return (
    <Panel className="viewer">
      <div className="actions">{back}</div>
      <h2 ref={heading} tabIndex={-1}>
        {title}
      </h2>
      {when && <p className="posted">{when}</p>}
      {children}
    </Panel>
  );
}
