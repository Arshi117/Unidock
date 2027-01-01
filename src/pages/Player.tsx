import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ECHO_ORIGIN } from '../university/monash';
import { Ink } from './ink';
import { useLook } from './look';
import { MoodleLink } from './parts';
import { fill } from './texts';

/** A video by its number on the site whose player shows it (D-13). */
export type Video = Readonly<{ on: 'echo360'; id: string }>;

const SITES = { echo360: 'Echo360' } as const satisfies Record<
  Video['on'],
  string
>;

/** The player, and where the video is on its own site. */
const addresses = ({ id }: Video) => {
  const page = `${ECHO_ORIGIN}/lesson/${encodeURIComponent(id)}/classroom`;
  return { player: page, original: page };
};

/**
 * One video at its place (P-36): a box with "Play", and after that press the
 * site's own player. Nothing of that site is loaded before. Unidock cannot look
 * into the player, so the way to the original always stands under it.
 */
export function Player({
  video,
  name,
  isPlaying,
  play,
  instead,
}: {
  video: Video;
  name: string;
  isPlaying: boolean;
  play: () => void;
  /** Stands in the box while the video cannot be played. */
  instead?: ReactNode;
}) {
  const { t, online } = useLook();
  const caption = useRef<HTMLElement>(null);
  const site = SITES[video.on];
  const { player, original } = addresses(video);
  // One that plays stays, whatever happens to the network or the sign-in.
  const [isShown, setIsShown] = useState(false);
  if (isPlaying && online && !instead && !isShown) setIsShown(true);
  return (
    <figure className="video">
      <button
        type="button"
        className="button skip"
        onClick={() => caption.current?.focus()}
      >
        {t.skipVideo}
      </button>
      <div className="screen">
        {isShown ? (
          <Frame key={player} address={player} name={name} />
        ) : (
          (instead ?? (
            <button
              type="button"
              className="play"
              disabled={!online}
              onClick={play}
            >
              <Ink name="play" />
              <b>{online ? t.play : t.needsConnection}</b>
              <span className="unseen"> {name}</span>
            </button>
          ))
        )}
      </div>
      <figcaption ref={caption} tabIndex={-1}>
        <span>{name}</span>{' '}
        <MoodleLink path={original} className="button">
          {fill(t.openOn, { site })}
        </MoodleLink>
      </figcaption>
    </figure>
  );
}

/** The button that was pressed is gone, so the keyboard goes on in the player. */
function Frame({ address, name }: { address: string; name: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => frame.current?.focus(), []);
  return (
    <iframe
      ref={frame}
      src={address}
      title={name}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
    />
  );
}
