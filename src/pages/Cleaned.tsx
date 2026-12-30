import DOMPurify from 'dompurify';
import { useLayoutEffect, useRef } from 'react';
import { ED_FILES } from '../core/announcements';
import { MOODLE_FILES } from '../university/monash';
import { useLook } from './look';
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
  online: boolean;
}>;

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

/**
 * Links open in a tab of their own. Without a network, or without a usable
 * address, only their words stay.
 */
function finishLinks(within: ParentNode, { t, online }: Place) {
  for (const way of within.querySelectorAll('a')) {
    if (!online || !way.getAttribute('href')) {
      way.replaceWith(...way.childNodes);
      continue;
    }
    way.target = '_blank';
    way.rel = 'noreferrer';
    const more = document.createElement('span');
    more.className = 'unseen';
    more.textContent = ` ${t.newTab}`;
    way.append(more);
  }
}

/**
 * The text without anything that could run, and with a line in place of what
 * is not shown, so that nothing vanishes (P-14).
 */
function clean(html: string, where: Place) {
  const { link, site, t } = where;
  // A document of its own, in which nothing runs and nothing is loaded.
  const page = new DOMParser().parseFromString(html, 'text/html');
  const opensOn = fill(t.opensOn, { site });
  for (const part of page.body.querySelectorAll(PARTS)) {
    if (part.parentElement?.closest(PARTS)) continue;
    const kind =
      PART_NAMES.get(part.getAttribute('type') ?? part.localName) ??
      'partOther';
    const name = part.getAttribute('title')?.trim() || t[kind];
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
    return words;
  }
  finishLinks(cleaned, where);
  // A picture can still fail to come: no network, or Moodle keeps it in a
  // place that the content policy does not know. It is named then (P-14).
  for (const picture of cleaned.querySelectorAll('img'))
    picture.addEventListener('error', () => {
      // In a link the name is enough: that link is the way, and none can stand
      // in another.
      if (isEmoji(picture.alt) || picture.closest('a'))
        return picture.replaceWith(picture.alt);
      const instead = line(picture.alt, link, opensOn);
      finishLinks(instead, where);
      picture.replaceWith(instead);
    });
  return cleaned;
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
}: {
  html: string;
  link: string;
  site: string;
}) {
  const { t, online } = useLook();
  const place = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    place.current?.replaceChildren(clean(html, { link, site, t, online }));
  }, [html, link, site, t, online]);
  return <div className="text" ref={place} />;
}
