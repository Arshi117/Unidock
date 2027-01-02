import {
  ECHO_ORIGIN,
  ECHO_PICTURES,
  PANOPTO_ORIGIN,
  PANOPTO_PICTURES,
  YOUTUBE_ORIGIN,
  YOUTUBE_PICTURES,
} from './monash';

/**
 * A video as Unidock knows it: on which of the three sites, and its number
 * there (D-13). An address that somebody wrote never goes further than here.
 */
export type Video = Readonly<
  | { on: 'youtube' | 'panopto'; id: string; start?: number }
  /** `picture`: where its picture lies there, which only the list tells. */
  | { on: 'echo360'; id: string; picture?: string }
>;

export const PLAYERS = {
  youtube: 'YouTube',
  panopto: 'Panopto',
  echo360: 'Echo360',
} as const satisfies Record<Video['on'], string>;

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
]);
/** They stand where a number stands, and are as long as one. */
const NO_NUMBER = new Set(['videoseries', 'live_stream']);
const isYouTubeId = (id: string | null | undefined): id is string =>
  !!id && /^[\w-]{11}$/.test(id) && !NO_NUMBER.has(id);
const isUuid = (id: string | null): id is string =>
  !!id && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id);
/** Echo360 knows a lecture by letters, digits and a few signs. */
export const isLectureId = (value: unknown): value is string =>
  typeof value === 'string' && /^\w[\w.:-]{0,199}$/.test(value);

/**
 * The path of a picture at Echo360. Its list names it with a host that refuses
 * everybody, so only this part is taken over (D-23).
 */
export const isPicturePath = (path: string) =>
  path.length <= 300 &&
  /^(?:\/\w[\w.~:=+,@%-]*){2,8}\.(?:jpe?g|png)$/i.test(path);

/** "90", "90s", "1m30s" and "1h2m3s". Undefined for anything else, and for 0. */
function seconds(written: string | null): { start?: number } {
  const [, h = 0, m = 0, s = 0] =
    /^(?:(\d{1,2})h)?(?:(\d{1,4})m)?(?:(\d{1,6})(?:\.\d+)?s?)?$/.exec(
      written ?? '',
    ) ?? [];
  const start = Number(h) * 3600 + Number(m) * 60 + Number(s);
  return start > 0 ? { start } : {};
}

/** The video to which an address leads, when it is one of the three sites. */
export function videoAt(address: string): Video | undefined {
  if (!URL.canParse(address)) return undefined;
  const { protocol, hostname, port, pathname, searchParams } = new URL(address);
  if (!/^https?:$/.test(protocol) || port) return undefined;
  const [, first = '', second = '', third] = pathname.split('/');
  if (YOUTUBE_HOSTS.has(hostname)) {
    const id =
      hostname === 'youtu.be'
        ? first
        : first === 'watch'
          ? searchParams.get('v')
          : /^(embed|shorts|live|v)$/.test(first)
            ? second
            : undefined;
    const start = ['start', 't', 'time_continue'].find((name) =>
      searchParams.has(name),
    );
    return isYouTubeId(id)
      ? {
          on: 'youtube',
          id,
          ...(start ? seconds(searchParams.get(start)) : {}),
        }
      : undefined;
  }
  if (hostname === new URL(PANOPTO_ORIGIN).hostname) {
    const id = searchParams.get('id');
    return /^\/Panopto\/Pages\/(Viewer|Embed)\.aspx$/i.test(pathname) &&
      isUuid(id)
      ? { on: 'panopto', id, ...seconds(searchParams.get('start')) }
      : undefined;
  }
  if (hostname === new URL(ECHO_ORIGIN).hostname && first === 'lesson') {
    const id = decoded(second);
    return third === 'classroom' && isLectureId(id)
      ? { on: 'echo360', id }
      : undefined;
  }
  return undefined;
}

function decoded(part: string) {
  try {
    return decodeURIComponent(part);
  } catch {
    return undefined;
  }
}

const withQuery = (
  address: string,
  query: Record<string, string | number | undefined>,
) => {
  const url = new URL(address);
  for (const [name, value] of Object.entries(query))
    if (value !== undefined) url.searchParams.set(name, String(value));
  return url.href;
};
const lessonAt = (id: string) =>
  `${ECHO_ORIGIN}/lesson/${encodeURIComponent(id)}/classroom`;

/** The player of a video, which starts by itself: it comes with a press. */
export function playerOf(video: Video): string {
  if (video.on === 'echo360') return lessonAt(video.id);
  const { id, start } = video;
  return video.on === 'youtube'
    ? withQuery(`${YOUTUBE_ORIGIN}/embed/${id}`, {
        autoplay: 1,
        // So that it says when a video cannot be played.
        enablejsapi: 1,
        rel: 0,
        start,
      })
    : withQuery(`${PANOPTO_ORIGIN}/Panopto/Pages/Embed.aspx`, {
        id,
        autoplay: 'true',
        start,
      });
}

/** Where the video is on its own site. */
export function originalOf(video: Video): string {
  if (video.on === 'echo360') return lessonAt(video.id);
  const { id, start } = video;
  return video.on === 'youtube'
    ? withQuery('https://www.youtube.com/watch', {
        v: id,
        t: start && `${start}s`,
      })
    : withQuery(`${PANOPTO_ORIGIN}/Panopto/Pages/Viewer.aspx`, { id, start });
}

/** The picture that the site has of a video (P-37), where one is known. */
export function pictureOf(video: Video): string | undefined {
  if (video.on === 'echo360')
    return video.picture && ECHO_PICTURES + video.picture;
  return video.on === 'youtube'
    ? `${YOUTUBE_PICTURES}/vi/${video.id}/hqdefault.jpg`
    : withQuery(`${PANOPTO_PICTURES}SessionPreviewImage`, { id: video.id });
}

/** YouTube's player tells the page around it about faults once it is asked to. */
export const ASK_YOUTUBE = JSON.stringify({
  event: 'listening',
  id: 1,
  channel: 'widget',
});
export function saysItFailed(message: unknown): boolean {
  if (typeof message !== 'string') return false;
  try {
    const said: unknown = JSON.parse(message);
    return (
      typeof said === 'object' &&
      said !== null &&
      'event' in said &&
      said.event === 'onError'
    );
  } catch {
    return false;
  }
}
