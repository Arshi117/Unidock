import {
  type ReactNode,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { itemPath, placesOf } from '../core/material';
import type { PointInTime } from '../core/time';
import {
  type Lecture,
  type Recordings,
  recordingsOf,
  type Source,
  sourcesOf,
} from '../core/videos';
import type { UnitPage } from '../store/material';
import { PLAYERS, type Video } from '../university/players';
import { Cover } from './Cover';
import { Heading } from './Deadlines';
import { Ink } from './ink';
import { useListed } from './listed';
import { useLook } from './look';
import { Player } from './Player';
import { MoodleLink, Panel } from './parts';
import { usePlaying } from './playing';
import { fill, type Texts } from './texts';
import { isHere } from './Viewer';

const SITE = PLAYERS.echo360;
const videoOf = ({ id, picture }: Lecture): Video => ({
  on: 'echo360',
  id,
  ...(picture && { picture }),
});
/** Where a link to recordings stands on Moodle. */
const linkPath = ({ id }: Recordings['links'][number]) =>
  itemPath({ id, module: 'lti' });

/**
 * The videos of one unit (S-06): its lecture recordings and those in its texts,
 * or the recording that is open. What was not read is said, never shown as none
 * (H-03).
 */
export function Videos({
  page: { material, shelf, ed, tools = [] },
  isOnMoodle,
  isOnEd,
  last,
  addressIn,
  openIn,
  open,
  addressOf,
  back,
  isOver,
  state,
  read,
}: {
  page: UnitPage;
  isOnMoodle: boolean;
  isOnEd: boolean;
  /** The video in a text that was pressed last. */
  last: RefObject<string | undefined>;
  /** Where a text is shown, and what else shows it there. */
  addressIn: (source: Source) => string;
  openIn: (source: Source) => void;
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
  const listed = useListed();
  const inTexts = useMemo(() => {
    const { sources, notRead } = sourcesOf(
      placesOf(material?.sections ?? [], ed?.list),
      shelf,
      ed,
    );
    const videos = sources.flatMap((source) =>
      listed(source).map((one) => ({ ...one, source })),
    );
    return { videos, notRead };
  }, [material, shelf, ed, listed]);
  const { ask } = usePlaying();
  // Back from one in a text, when nothing else has the keyboard.
  useEffect(() => {
    if (last.current && document.activeElement === document.body)
      document.getElementById(rowId(last.current))?.focus();
    last.current = undefined;
  }, [last]);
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
            video={videoOf(lecture)}
            name={name}
            about={
              lecture.at === undefined ? undefined : write.full(lecture.at)
            }
            starts={playing === lecture.id}
            {...(online && (state === 'reading' || isOut)
              ? { instead: signIn(found?.links ?? []) }
              : {})}
          />
        )}
      </OneVideo>
    );
  }

  const waits = state === 'reading' && !found?.lectures.length;
  const {
    lectures = [],
    links = [],
    notRead = [],
    isCut,
    readAt,
  } = found ?? {};
  const isEdRead = !isOnEd || ed?.list.readAt !== undefined;
  const isAllRead = found && notRead.length === 0 && isEdRead;
  const textsMissing = inTexts.notRead;
  const notes = [
    !found && t.materialNotRead,
    !isEdRead && t.lessonsNotRead,
    links.length > 0 &&
      lectures.length === 0 &&
      notRead.length === 0 &&
      !waits &&
      !isOut &&
      t.noLectures,
    textsMissing > 0 && fill(t.videosMissing, { n: textsMissing }),
    isAllRead &&
      textsMissing === 0 &&
      links.length === 0 &&
      inTexts.videos.length === 0 &&
      t.noVideos,
  ].filter((note) => note !== false && note !== undefined);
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
        <Heading n={0}>{t.videos}</Heading>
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
        ) : (
          notRead.length > 0 && (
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
          )
        )}
        {lectures.length > 0 && (
          <ul className="videos" aria-label={t.lectures}>
            {lectures.map((lecture) => {
              const { id, name, at, isWaiting } = lecture;
              const when = at === undefined ? undefined : write.full(at);
              return (
                <Row
                  key={id}
                  id={id}
                  name={name || t.lecture}
                  video={isWaiting ? undefined : videoOf(lecture)}
                  cover={when ?? SITE}
                  readAt={readAt}
                  about={[
                    when ?? t.noDate,
                    SITE,
                    isWaiting && t.noRecordingYet,
                  ]}
                  {...(!isWaiting && {
                    href: addressOf(id),
                    press: () => setPlaying(id),
                  })}
                />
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
        {inTexts.videos.length > 0 && (
          <>
            {links.length > 0 && <h3>{t.videosInTexts}</h3>}
            <ul className="videos" aria-label={t.videosInTexts}>
              {inTexts.videos.map(({ id, name, video, source }) => (
                <Row
                  key={id}
                  id={id}
                  name={name}
                  video={video}
                  cover={PLAYERS[video.on]}
                  about={[placeOf(source, t), PLAYERS[video.on]]}
                  href={addressIn(source)}
                  press={() => {
                    last.current = id;
                    openIn(source);
                    ask(id);
                  }}
                />
              ))}
            </ul>
          </>
        )}
        {notes.map((note) => (
          <p key={note} className="note">
            {note}
          </p>
        ))}
      </Panel>
    </>
  );
}

/** In which text of the unit a video stands. */
function placeOf({ on }: Source, t: Texts): string {
  if ('place' in on) return on.place.title || t.noTitle;
  if ('piece' in on) return on.piece.name || t.noName;
  const { lesson, slide, n, all } = on;
  return [
    lesson.name || t.noTitle,
    slide.name || fill(t.slideOf, { i: n, n: all }),
  ].join(t.comma);
}

/** One video in a list, with a way to it when there is something to play. */
function Row({
  id,
  name,
  video,
  cover,
  readAt,
  about,
  href,
  press,
}: {
  id: string;
  name: string;
  video: Video | undefined;
  /** What stands in its place without a picture. */
  cover: string;
  /** When its list was read, which needs a sign-in, as its picture does. */
  readAt?: PointInTime | undefined;
  about: readonly (string | false | undefined)[];
  href?: string;
  press?: () => void;
}) {
  const { t } = useLook();
  const words = (
    <>
      <span className="screen" aria-hidden="true">
        <Cover video={video} about={cover} readAt={readAt} />
        {href && (
          <span className="go">
            <Ink name="play" />
          </span>
        )}
      </span>
      <b>{name}</b>
      <small>{about.filter(Boolean).join(t.comma)}</small>
    </>
  );
  return (
    <li>
      {href ? (
        <a
          id={rowId(id)}
          href={href}
          onClick={(event) => isHere(event) && press?.()}
        >
          {words}
        </a>
      ) : (
        <div className="still">{words}</div>
      )}
    </li>
  );
}

const rowId = (video: string) => `video-${video}`;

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
