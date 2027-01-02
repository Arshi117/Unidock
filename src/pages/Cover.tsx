import { useContext, useEffect, useState } from 'react';
import type { PointInTime } from '../core/time';
import { PLAYERS, pictureOf, type Video } from '../university/players';
import { useLook } from './look';
import { UnitCode } from './playing';

/** YouTube answers with a grey picture of this width when it has none. */
const NO_PICTURE = 120;

/**
 * What stands at the place of a video before it plays (P-37): the site's own
 * picture of it, over a cover that is there while the picture loads and
 * whenever there is none. Both say nothing that the words beside them do not.
 */
export function Cover({
  video,
  about,
  readAt,
}: {
  /** Missing while there is nothing to watch. */
  video?: Video | undefined;
  /** Instead of the site's name, such as the date of a lecture. */
  about?: string | undefined;
  /** A new time here means that the site let Unidock in. */
  readAt?: PointInTime | undefined;
}) {
  const { online } = useLook();
  const unit = useContext(UnitCode);
  const [isMissing, setIsMissing] = useState(false);
  // What was missed without a network or a sign-in may come now. One that is
  // there already stays when the network goes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: for each new read
  useEffect(() => {
    if (online) setIsMissing(false);
  }, [online, readAt]);
  const picture = video && pictureOf(video);
  return (
    <>
      <span className="cover" aria-hidden="true">
        {unit && <strong>{unit}</strong>}
        <span>{about ?? (video && PLAYERS[video.on])}</span>
      </span>
      {picture && !isMissing && (
        <img
          key={picture}
          alt=""
          // Only once its place comes near, and without saying on which page.
          loading="lazy"
          referrerPolicy="no-referrer"
          decoding="async"
          src={picture}
          onLoad={({ currentTarget }) =>
            currentTarget.naturalWidth <= NO_PICTURE && setIsMissing(true)
          }
          onError={() => setIsMissing(true)}
        />
      )}
    </>
  );
}
