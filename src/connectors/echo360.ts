import { load } from 'cheerio/slim';
import * as v from 'valibot';
import { type Read, type Reason, read, unread } from '../core/reading';
import { pointInTime } from '../core/time';
import type { Lecture, LecturesFound } from '../core/videos';
import { ECHO_ORIGIN } from '../university/monash';
import { isLectureId, isPicturePath } from '../university/players';
import { type Answer, type EchoRequest, type Gate, isSection } from './gate';

/**
 * Echo360 keeps the lecture recordings. It publishes no description of this
 * list; the shape was seen once in the owner's account (2027-01-01), and
 * anything else counts as changed (D-07).
 */
export interface Echo360 {
  /** The lectures of one list. Says nothing about who is signed in. */
  lectures(section: string): Promise<Read<LecturesFound>>;
}

export const createEcho360 = (gate: Gate<EchoRequest>): Echo360 => ({
  lectures: async (section) =>
    readLectures(await gate({ echo: 'lectures', section })),
});

/** The number of the list in the address where a sign-in to Echo360 ends. */
export function sectionIn(address: string | undefined): string | undefined {
  if (!address || !URL.canParse(address)) return undefined;
  const { origin, pathname } = new URL(address);
  const [, start, section] = pathname.split('/');
  return origin === ECHO_ORIGIN && start === 'section' && isSection(section)
    ? section
    : undefined;
}

/**
 * Whether Moodle's page that leads on to a tool leads to Echo360. That page
 * also holds the student's name and a key, of which nothing is given back.
 */
export function leadsToEcho(html: string): Read<boolean> {
  try {
    const $ = load(html);
    const forms = $('form#ltiLaunchForm, form#ltiInitiateLoginForm');
    const to = forms.attr('action') ?? '';
    if (forms.length !== 1 || !URL.canParse(to)) return unread('changed');
    return read(new URL(to).origin === ECHO_ORIGIN);
  } catch {
    // A page nested so deeply that the parser gives up.
    return unread('changed');
  }
}

function refusal(answer: Answer): Reason | undefined {
  if (answer.kind === 'none') return 'unreachable';
  if (answer.kind === 'redirect' || answer.status === 401) return 'signedOut';
  if (answer.status === 200) return undefined;
  if (answer.status === 403) return 'notAllowed';
  if (answer.status === 429) return 'tooMany';
  // It gives this for a list that is not there, too.
  return answer.status >= 500 ? 'unreachable' : 'changed';
}

const List = v.object({ data: v.array(v.unknown()) });
const Entry = v.object({
  lesson: v.object({
    lesson: v.object({
      id: v.custom<string>(isLectureId),
      name: v.nullish(v.string()),
    }),
    hasVideo: v.boolean(),
    startTimeUTC: v.nullish(v.string()),
    // Only for the picture, so nothing odd in it costs the lecture.
    medias: v.optional(v.unknown()),
  }),
});
const Media = v.object({ thumbnailUri: v.string() });

/** Where the picture of a lecture lies. The host it is named with is not kept. */
function pictureIn(medias: unknown): string | undefined {
  for (const media of Array.isArray(medias) ? medias : []) {
    const parsed = v.safeParse(Media, media);
    if (!parsed.success || !URL.canParse(parsed.output.thumbnailUri)) continue;
    const { pathname } = new URL(parsed.output.thumbnailUri);
    if (isPicturePath(pathname)) return pathname;
  }
  return undefined;
}

function toLecture(entry: unknown): Lecture | undefined {
  const parsed = v.safeParse(Entry, entry);
  if (!parsed.success) return undefined;
  const { lesson, hasVideo, startTimeUTC, medias } = parsed.output.lesson;
  const picture = hasVideo && pictureIn(medias);
  const at = Date.parse(startTimeUTC ?? '');
  return {
    id: lesson.id,
    name: lesson.name?.trim() ?? '',
    ...(at > 0 ? { at: pointInTime(at) } : {}),
    ...(hasVideo ? {} : { isWaiting: true }),
    ...(picture ? { picture } : {}),
  };
}

export function readLectures(answer: Answer): Read<LecturesFound> {
  const reason = refusal(answer);
  if (reason) return unread(reason);
  const parsed = v.safeParse(List, toJson(answer));
  if (!parsed.success) return unread('changed');
  const { data } = parsed.output;
  const lectures = data.flatMap((entry) => toLecture(entry) ?? []);
  // One strange entry is said on the page; nothing but such is another list.
  if (data.length > 0 && lectures.length === 0) return unread('changed');
  return read({ lectures, isWhole: lectures.length === data.length });
}

function toJson(answer: Answer): unknown {
  try {
    return JSON.parse(answer.kind === 'text' ? answer.text : '');
  } catch {
    return undefined;
  }
}
