import { useMemo } from 'react';
import type { Source } from '../core/videos';
import { PLAYERS, type Video, videoAt } from '../university/players';
import { videosIn } from './Cleaned';
import { useLook } from './look';
import { fill } from './texts';

/** A video as the lists know it: by its text and its number in there. */
export type Listed = Readonly<{ id: string; video: Video; name: string }>;

/** The videos for which the place of a saved text has a player. */
export function useListed() {
  const { t } = useLook();
  return useMemo(() => {
    const named = (id: string, video: Video, name = ''): Listed => ({
      id,
      video,
      name: name || fill(t.videoOn, { site: PLAYERS[video.on] }),
    });
    return ({ id, html, address, name }: Omit<Source, 'on'>): Listed[] => {
      const own = address && videoAt(address);
      return [
        ...videosIn(html ?? '').map((one) =>
          named(`${id}/${one.n}`, one.video, one.name),
        ),
        ...(own ? [named(`${id}/own`, own, name)] : []),
      ];
    };
  }, [t]);
}
