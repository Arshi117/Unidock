import DOMPurify from 'dompurify';
import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ED_FILES } from '../core/announcements';
import { MOODLE_FILES } from '../university/monash';
import { type Video, videoAt } from '../university/players';
import { useLook } from './look';
import { Player } from './Player';
import { fill, type Texts } from './texts';

/** What may stand in a text from outside. Everything else is taken out. */
const TAGS =
  'p br hr div span b strong i em u s sub sup small h1 h2 h3 h4 h5 h6 ul ol li dl dt dd blockquote pre code a img table caption thead tbody tfoot tr th td'.split(
    ' ',
  );
const NUMBERS = 'width height start value colspan rowspan'.split(' ');
const ATTRIBUTES = ['href', 'src', 'alt', ...NUMBERS];
/** Parts that run or load something of their own (D-13). */
const PARTS =
  'iframe, frame, object, embed, applet, video, audio, canvas, svg, math, form, portal';
const PART_NAMES = new Map<string, keyof Texts>([
  ['file', 'partFile'],
  ['video', 'partVideo'],
  ['web', 'partWeb'],
  ['recording', 'partRecording'],
  ['poll', 'partPoll'],
]);

type Place = Readonly<{
  /** The text's own page: relative links start there. */
  link: string;
  site: string;
  t: Texts;
}>;

/** A video in a text: its number there, and its name when it has one. */
type Found = Readonly<{ n: number; video: Video; name: string }>;
/** The same with the element in which its player stands. */
type Placed = Found & Readonly<{ place: HTMLElement }>;
/** Pictures that did not come, by what stands there instead. */
type Lost = Map<ChildNode, HTMLImageElement>;

/**
 * Pictures come only from the places where the two sites keep files. Any other
 * address on Moodle could do something there, such as tick an activity.
 */
const isFile = ({ origin, href }: URL) =>
  origin === ED_FILES || href.startsWith(MOODLE_FILES);

/**
 * Mail and chat programs paste emoji as small pictures, with the emoji itself
 * as the other text. That shows the same without the picture.
 */
const isEmoji = (words: string) =>
  /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(words) &&
  /^[\p{Extended_Pictographic}\p{Emoji_Component}\s]+$/u.test(words);

const address = (written: string | null, base: string) => {
  try {
    return written ? new URL(written.trim(), base) : undefined;
  } catch {
    return undefined;
  }
};

/** The line in place of something that is not shown: its name and the way. */
function line(name: string, href: string, words: string) {
  const place = document.createElement('p');
  const what = document.createElement('small');
  const way = document.createElement('a');
  what.textContent = name;
  way.href = href;
  way.textContent = words;
  place.append(what, ' ', way);
  return place;
}

/** Where each link of a shown text leads, also while it is only words. */
const ways = new WeakMap<Element, string>();

/** Of a link without a usable address, only its words stay. */
function keepWays(within: ParentNode) {
  for (const way of within.querySelectorAll('a')) {
    const to = way.getAttribute('href');
    if (to) ways.set(way, to);
    else way.replaceWith(...way.childNodes);
  }
}

/**
 * Links open in a tab of their own. Without a network only their words stay.
 * This changes the text where it stands, so that a video goes on playing.
 */
function turnLinks(within: ParentNode, online: boolean, t: Texts) {
  for (const way of within.querySelectorAll('a')) {
    const to = ways.get(way);
    // The links under a video are not from the text.
    if (!to) continue;
    way.querySelector(':scope > .unseen')?.remove();
    if (!online) {
      for (const name of ['href', 'target', 'rel']) way.removeAttribute(name);
      continue;
    }
    way.href = to;
    way.target = '_blank';
    way.rel = 'noreferrer';
    const more = document.createElement('span');
    more.className = 'unseen';
    more.textContent = ` ${t.newTab}`;
    way.append(more);
  }
}

/** YouTube's own title for a player whose video nobody named. */
const NO_NAME = /^YouTube video player$/i;
const nameOf = (part: Element) => {
  const name = part.getAttribute('title')?.trim() ?? '';
  return NO_NAME.test(name) ? '' : name;
};

/**
 * The video in a part, when it is one that Unidock can play. Moodle writes the
 * address of some into a part inside it.
 */
function videoIn(part: Element, link: string): Video | undefined {
  const inside = part.querySelector('source[src], a.mediafallbacklink[href]');
  for (const written of [
    part.getAttribute('src'),
    part.getAttribute('data'),
    inside?.getAttribute('src') ?? inside?.getAttribute('href') ?? null,
  ]) {
    const video = videoAt(address(written, link)?.href ?? '');
    if (video) return video;
  }
  return undefined;
}

/** Parts that stand in no other. */
const partsIn = (page: Document) =>
  [...page.body.querySelectorAll(PARTS)].filter(
    (part) => !part.parentElement?.closest(PARTS),
  );

/** Most texts have none, which shows without taking them apart. */
const MAY_HAVE = /youtu|panopto|echo360/i;

/** The videos for which a text has a player, in its order. */
export function videosIn(html: string): readonly Found[] {
  if (!MAY_HAVE.test(html)) return [];
  return partsIn(new DOMParser().parseFromString(html, 'text/html'))
    .flatMap((part) => {
      const video = videoIn(part, MOODLE_FILES);
      return video ? { video, name: nameOf(part) } : [];
    })
    .map((one, n) => ({ ...one, n }));
}

/**
 * The text without anything that could run, with a place for each video, and
 * with a line in place of what is not shown, so that nothing vanishes (P-14).
 */
function clean(
  html: string,
  { link, site, t }: Place,
  isOnline: RefObject<boolean>,
  lost: Lost,
): { text: DocumentFragment; videos: readonly Placed[] } {
  // A document of its own, in which nothing runs and nothing is loaded.
  const page = new DOMParser().parseFromString(html, 'text/html');
  const opensOn = fill(t.opensOn, { site });
  // No text can guess the words that mark such a place.
  const mark = crypto.randomUUID();
  const found: Found[] = [];
  for (const part of partsIn(page)) {
    const video = videoIn(part, link);
    if (video) {
      const place = document.createElement('div');
      place.textContent = `${mark} ${found.length}`;
      found.push({ n: found.length, video, name: nameOf(part) });
      part.replaceWith(place);
      continue;
    }
    const kind =
      PART_NAMES.get(part.getAttribute('type') ?? part.localName) ??
      'partOther';
    const name = nameOf(part) || t[kind];
    part.replaceWith(line(name, link, opensOn));
  }
  for (const picture of page.body.querySelectorAll('img')) {
    const from = address(picture.getAttribute('src'), link);
    const name = picture.alt.trim() || t.picture;
    if (from && isFile(from)) {
      picture.src = from.href;
      picture.alt = name;
    } else if (isEmoji(name)) picture.replaceWith(name);
    else if (from && /^https?:$/.test(from.protocol))
      picture.replaceWith(line(name, from.href, from.host));
    else picture.replaceWith(line(name, link, opensOn));
  }
  for (const way of page.body.querySelectorAll('a')) {
    // One that folds a part open leads nowhere: here every part is open.
    const to = way.matches('[data-toggle], [data-bs-toggle]')
      ? null
      : way.getAttribute('href');
    way.setAttribute('href', address(to, link)?.href ?? '');
  }

  const cleaned = DOMPurify.sanitize(page.body, {
    ALLOWED_TAGS: TAGS,
    ALLOWED_ATTR: ATTRIBUTES,
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    // These hold no address, so the next rule is not for them.
    ADD_URI_SAFE_ATTR: NUMBERS,
    ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i,
    RETURN_DOM_FRAGMENT: true,
  });

  if (!cleaned) {
    const words = new DocumentFragment();
    words.append(page.body.textContent);
    return { text: words, videos: [] };
  }
  keepWays(cleaned);
  const places = new Map(
    [...cleaned.querySelectorAll('div')].map((one) => [one.textContent, one]),
  );
  const videos = found.flatMap((one) => {
    const place = places.get(`${mark} ${one.n}`);
    place?.replaceChildren();
    return place ? { ...one, place } : [];
  });
  // A picture can still fail to come: no network, or Moodle keeps it in a
  // place that the content policy does not know. It is named then (P-14).
  for (const picture of cleaned.querySelectorAll('img'))
    picture.addEventListener('error', () => {
      const put = (instead: ChildNode) => {
        picture.replaceWith(instead);
        lost.set(instead, picture);
      };
      // In a link the name is enough: that link is the way, and none can stand
      // in another.
      if (isEmoji(picture.alt) || picture.closest('a'))
        return put(document.createTextNode(picture.alt));
      const instead = line(picture.alt, link, opensOn);
      keepWays(instead);
      turnLinks(instead, isOnline.current, t);
      put(instead);
    });
  return { text: cleaned, videos };
}

/**
 * The one place that shows text written by somebody else (D-13, lock 1).
 * scripts/check_layers.py refuses any other. Lock 2 is the extension's own
 * content policy in wxt.config.ts.
 */
export function Cleaned({
  html,
  link,
  site,
  id,
}: {
  html: string;
  link: string;
  site: string;
  /** What a list of videos knows this text by. */
  id?: string;
}) {
  const { t, online } = useLook();
  const place = useRef<HTMLDivElement>(null);
  const isOnline = useRef(online);
  isOnline.current = online;
  const lost = useRef<Lost>(new Map());
  const [videos, setVideos] = useState<readonly Placed[]>([]);
  useLayoutEffect(() => {
    lost.current = new Map();
    const made = clean(html, { link, site, t }, isOnline, lost.current);
    place.current?.replaceChildren(made.text);
    setVideos(made.videos);
  }, [html, link, site, t]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: for each new text
  useLayoutEffect(() => {
    if (place.current) turnLinks(place.current, online, t);
    if (!online) return;
    // Missed without a network, a picture may come now.
    for (const [instead, picture] of lost.current) {
      lost.current.delete(instead);
      instead.replaceWith(picture);
      // biome-ignore lint/correctness/noSelfAssign: this asks for it again
      picture.src = picture.src;
    }
  }, [html, link, site, t, online]);
  return (
    <>
      <div className="text" ref={place} />
      {videos.map(({ n, place, video, name }) =>
        createPortal(
          <Player
            video={video}
            name={name}
            {...(id && { id: `${id}/${n}` })}
          />,
          place,
          String(n),
        ),
      )}
    </>
  );
}
