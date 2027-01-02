import { type ReactNode, useEffect, useRef, useState } from 'react';
import { YOUTUBE_ORIGIN } from '../university/monash';
import {
  ASK_YOUTUBE,
  originalOf,
  PLAYERS,
  playerOf,
  saysItFailed,
  type Video,
} from '../university/players';
import { Cover } from './Cover';
import { Ink } from './ink';
import { useLook } from './look';
import { MoodleLink } from './parts';
import { usePlaying } from './playing';
import { fill } from './texts';

/**
 * One video at its place (P-36): its picture with "Play" (P-37), and after that
 * press the site's own player, which is never loaded before. Unidock cannot look
 * into the player, so the way to the original always stands under it.
 */
export function Player({
  video,
  name: given,
  about,
  starts = false,
  instead,
  id,
}: {
  video: Video;
  name: string;
  /** What its cover says instead of the site's name. */
  about?: string | undefined;
  /** What the lists of videos know it by. */
  id?: string;
  /** The student pressed on it already, in a list of videos. */
  starts?: boolean;
  /** Stands in the box while the video cannot be played. */
  instead?: ReactNode;
}) {
  const { t, online } = useLook();
  const caption = useRef<HTMLElement>(null);
  const [isPressed, setIsPressed] = useState(starts);
  // One that plays stays, whatever happens to the network or the sign-in.
  const [isShown, setIsShown] = useState(false);
  const [isFailed, setIsFailed] = useState(false);
  if (isPressed && online && !instead && !isShown) setIsShown(true);
  const box = useRef<HTMLElement>(null);
  const { asked, took, begins, ends } = usePlaying();
  const isAsked = id !== undefined && asked === id;
  // A press in a list does the same as one here, and leads here (A-13).
  useEffect(() => {
    if (!isAsked) return;
    took();
    box.current?.scrollIntoView({ block: 'center' });
    if (online) setIsPressed(true);
    const goOn = box.current?.querySelector('iframe') ?? caption.current;
    goOn?.focus({ preventScroll: true });
  }, [isAsked, took, online]);
  const isPlaying = isShown && !isFailed;
  useEffect(() => {
    if (!id || !isPlaying) return;
    begins(id);
    return () => ends(id);
  }, [id, isPlaying, begins, ends]);
  const site = PLAYERS[video.on];
  const name = given || fill(t.videoOn, { site });
  return (
    <figure className="video" ref={box}>
      <button
        type="button"
        className="button skip"
        onClick={() => caption.current?.focus()}
      >
        {t.skipVideo}
      </button>
      <div className="screen">
        {isFailed ? (
          <div className="instead">
            <p role="status">{t.videoFailed}</p>
          </div>
        ) : isShown ? (
          <Frame video={video} name={name} fail={() => setIsFailed(true)} />
        ) : (
          (instead ?? (
            <button
              type="button"
              className="play"
              disabled={!online}
              onClick={() => setIsPressed(true)}
            >
              <Cover video={video} about={about} />
              <span className="go">
                <Ink name="play" />
                <b>{online ? t.play : t.needsConnection}</b>
              </span>
              <span className="unseen"> {name}</span>
            </button>
          ))
        )}
      </div>
      <figcaption ref={caption} tabIndex={-1}>
        <span>{name}</span>{' '}
        <MoodleLink path={originalOf(video)} className="button">
          {fill(t.openOn, { site })}
        </MoodleLink>
      </figcaption>
    </figure>
  );
}

function Frame({
  video,
  name,
  fail,
}: {
  video: Video;
  name: string;
  fail: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const failed = useRef(fail);
  failed.current = fail;
  // The button that was pressed is gone, so the keyboard goes on in the player.
  useEffect(() => frame.current?.focus(), []);
  // Only YouTube says when it cannot play a video, and only once it is asked.
  const tells = video.on === 'youtube';
  useEffect(() => {
    if (!tells) return;
    const hear = ({ source, origin, data }: MessageEvent) => {
      if (
        source === frame.current?.contentWindow &&
        origin === YOUTUBE_ORIGIN &&
        saysItFailed(data)
      )
        failed.current();
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [tells]);
  return (
    <iframe
      ref={frame}
      src={playerOf(video)}
      title={name}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      onLoad={() =>
        tells &&
        frame.current?.contentWindow?.postMessage(ASK_YOUTUBE, YOUTUBE_ORIGIN)
      }
    />
  );
}
