import { mayBeSaved, type PartWorth } from './grades';
import {
  type EdShelf,
  mayReadLesson,
  type Piece,
  piecesOf,
  type Shelf,
} from './material';
import { readChange, type SettingChange } from './settings';
import type { Group, UnitKey } from './units';

/**
 * What the small script on Ed's site tells the background program: the sign-in
 * that Ed's page keeps, or null when there is none (D-06).
 */
export type EdSignIn = Readonly<{ type: 'edSignIn'; token: string | null }>;

/** Three parts of letters, digits, - and _, so it fits in one header. */
export const isEdToken = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 4096 &&
  /^[\w-]+\.[\w-]+\.[\w-]+$/.test(value);

/** A message from that script, or undefined when it is anything else. */
export function readEdSignIn(message: unknown): EdSignIn | undefined {
  if (typeof message !== 'object' || message === null) return undefined;
  if (!('type' in message) || message.type !== 'edSignIn') return undefined;
  if (!('token' in message)) return undefined;
  const { token } = message;
  return token === null || isEdToken(token)
    ? { type: 'edSignIn', token }
    : undefined;
}

/**
 * One file on Moodle, an item of its own or one in a folder, or the PDF of a
 * slide on Ed.
 */
export type FileAsk =
  | Readonly<{ file: 'resource'; cmid: number }>
  | Readonly<{ file: 'folder' | 'slide'; link: string }>;

/**
 * What became of a file that the student opened. It goes to the page that
 * asked and is saved nowhere (D-22). The address it came from is not in it,
 * because it may hold a key.
 */
export type OpenedFile =
  /** `blob` begins like a PDF and is typed as one. */
  | Readonly<{ kind: 'pdf'; name?: string; blob: Blob }>
  /** Another kind of file, or a PDF that is too large to open here. */
  | Readonly<{ kind: 'other' | 'tooLarge'; name?: string; size?: number }>
  | Readonly<{
      kind:
        | 'signedOut'
        /** The site gave no file: it is closed to the student, or gone. */
        | 'refused'
        /** It lies at an address that Unidock may not read. */
        | 'elsewhere'
        | 'unreachable';
    }>;

/**
 * The file to fetch, or undefined when no such file is saved as open to the
 * student. So a page cannot have any other address fetched.
 */
export function fileAsked(
  { sections, weeks, texts }: Shelf,
  item: Piece['id'],
  link?: string,
): FileAsk | undefined {
  const piece = piecesOf(sections).find(({ id }) => id === item);
  if (!piece?.open || piece.gone) return undefined;
  if (piece.module === 'resource' && link === undefined)
    return { file: 'resource', cmid: Number(item.slice('moodle:'.length)) };
  if (piece.module !== 'folder') return undefined;
  const files = [
    texts.get(item)?.files,
    ...[...weeks.values()].map(({ parts }) => parts[item]?.files),
  ].flatMap((some) => some ?? []);
  const file = files.find((one) => one.link === link);
  return file && { file: 'folder', link: file.link };
}

/** The same for the PDF of a slide on Ed. */
export function slideAsked(
  { list, slides }: EdShelf,
  lesson: number,
  slide: number,
): FileAsk | undefined {
  const known = list.lessons.find(({ id }) => id === lesson);
  if (!known || !mayReadLesson(known)) return undefined;
  const link = slides
    .get(lesson)
    ?.slides.find(({ id, kind }) => id === slide && kind === 'pdf')?.file;
  return link ? { file: 'slide', link } : undefined;
}

/** Everything a page can ask the background program to do (D-17). */
export type Command =
  /** The student pressed "Sync now". */
  | { readonly type: 'syncNow' }
  /** The page was opened: read, unless that was just done. */
  | { readonly type: 'opened' }
  /** It is looked at again. The same, but no tab opens for it (D-09). */
  | { readonly type: 'lookedAt' }
  /** The same inside a completed unit: this one alone (P-18). */
  | { readonly type: 'syncUnit'; readonly unit: UnitKey }
  /** The student opened a text page or a folder: read it now (P-15). */
  | {
      readonly type: 'readItem';
      readonly unit: UnitKey;
      readonly item: `moodle:${number}`;
    }
  /**
   * The student opened a file: fetch it now (P-05, D-22). With a `link` it is
   * one in the folder `item`. What becomes of it goes over the channel `to`.
   */
  | {
      readonly type: 'openFile';
      readonly unit: UnitKey;
      readonly item: `moodle:${number}`;
      readonly link?: string;
      readonly to: string;
    }
  /** The student opened a lesson on Ed: read it now. */
  | {
      readonly type: 'readLesson';
      readonly unit: UnitKey;
      readonly lesson: number;
    }
  /** The student opened the PDF of a slide. As with `openFile`. */
  | {
      readonly type: 'openSlide';
      readonly unit: UnitKey;
      readonly lesson: number;
      readonly slide: number;
      readonly to: string;
    }
  /**
   * The student opened the videos of a unit, or pressed "Try again" there: read
   * its lectures, which may take a sign-in to Echo360 (D-09).
   */
  | {
      readonly type: 'readRecordings';
      readonly unit: UnitKey;
      readonly again?: true;
    }
  /** The student moved a unit to the other group (A-15). */
  | {
      readonly type: 'moveUnit';
      readonly unit: UnitKey;
      readonly to: Group;
    }
  /**
   * The student pressed "Mark done" on a deadline or a piece of material, or
   * "Undo" after it (P-26, P-30, P-32). It is kept in Unidock only.
   */
  | {
      readonly type: 'markDone';
      readonly item: string;
      readonly done: boolean;
    }
  /**
   * The student saved what the parts of a unit are worth (A-20). It is kept in
   * Unidock only.
   */
  | {
      readonly type: 'saveWorth';
      readonly unit: UnitKey;
      readonly parts: readonly PartWorth[];
    }
  /** The student chose something in Settings (S-09). */
  | (Readonly<{ type: 'changeSetting' }> & SettingChange);

const isUnitKey = (value: unknown): value is UnitKey =>
  typeof value === 'string' && /^(moodle|ed):[1-9]\d*$/.test(value);
const isGroup = (value: unknown): value is Group =>
  value === 'semester' || value === 'completed';
const isItem = (value: unknown): value is `moodle:${number}` =>
  typeof value === 'string' && /^moodle:[1-9]\d*$/.test(value);
/** What the student can mark done: an item of Moodle or a lesson of Ed. */
const isMarkable = (value: unknown): value is string =>
  isItem(value) || (typeof value === 'string' && /^ed:[1-9]\d*$/.test(value));
const isNumber = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) > 0;
/** Percentages of different parts that may stand together, or undefined. */
function readWorth(value: unknown): PartWorth[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const found = value.flatMap((one: unknown): PartWorth | [] => {
    if (typeof one !== 'object' || one === null) return [];
    if (!('part' in one) || !('percent' in one)) return [];
    const { part, percent } = one;
    return typeof part === 'string' &&
      /^((item|group):[1-9]\d*|quizzes|attendance|other)$/.test(part) &&
      typeof percent === 'number'
      ? { part, percent }
      : [];
  });
  const isWhole =
    found.length === value.length &&
    new Set(found.map(({ part }) => part)).size === found.length &&
    mayBeSaved(found.map(({ percent }) => percent));
  return isWhole ? found : undefined;
}
/** A name that nobody else listens to. */
const isChannel = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(value);

/** A message from a page, or undefined when it is not one of the commands. */
export function readCommand(message: unknown): Command | undefined {
  if (typeof message !== 'object' || message === null) return undefined;
  if (!('type' in message)) return undefined;
  if (
    message.type === 'syncNow' ||
    message.type === 'opened' ||
    message.type === 'lookedAt'
  )
    return { type: message.type };
  if (message.type === 'markDone') {
    if (!('item' in message) || !('done' in message)) return undefined;
    const { item, done } = message;
    return isMarkable(item) && typeof done === 'boolean'
      ? { type: 'markDone', item, done }
      : undefined;
  }
  if (message.type === 'saveWorth') {
    if (!('unit' in message) || !('parts' in message)) return undefined;
    const parts = readWorth(message.parts);
    return isUnitKey(message.unit) && parts
      ? { type: 'saveWorth', unit: message.unit, parts }
      : undefined;
  }
  if (message.type === 'changeSetting') {
    if (!('name' in message) || !('value' in message)) return undefined;
    const change = readChange(message.name, message.value);
    return change && { type: 'changeSetting', ...change };
  }
  if (message.type === 'readItem') {
    if (!('unit' in message) || !('item' in message)) return undefined;
    const { unit, item } = message;
    return isUnitKey(unit) && isItem(item)
      ? { type: 'readItem', unit, item }
      : undefined;
  }
  if (message.type === 'openFile') {
    if (!('unit' in message) || !('item' in message)) return undefined;
    const { unit, item } = message;
    const to = 'to' in message ? message.to : undefined;
    const link = 'link' in message ? message.link : undefined;
    if (!isUnitKey(unit) || !isItem(item) || !isChannel(to)) return undefined;
    if (link !== undefined && typeof link !== 'string') return undefined;
    return { type: 'openFile', unit, item, to, ...(link && { link }) };
  }
  if (message.type === 'readLesson' || message.type === 'openSlide') {
    if (!('unit' in message) || !('lesson' in message)) return undefined;
    const { type, unit, lesson } = message;
    if (!isUnitKey(unit) || !isNumber(lesson)) return undefined;
    if (type === 'readLesson') return { type: 'readLesson', unit, lesson };
    const slide = 'slide' in message ? message.slide : undefined;
    const to = 'to' in message ? message.to : undefined;
    return isNumber(slide) && isChannel(to)
      ? { type: 'openSlide', unit, lesson, slide, to }
      : undefined;
  }
  if (message.type === 'readRecordings') {
    if (!('unit' in message) || !isUnitKey(message.unit)) return undefined;
    const again = 'again' in message && message.again === true;
    return {
      type: 'readRecordings',
      unit: message.unit,
      ...(again && { again }),
    };
  }
  if (message.type === 'syncUnit')
    return 'unit' in message && isUnitKey(message.unit)
      ? { type: 'syncUnit', unit: message.unit }
      : undefined;
  if (message.type !== 'moveUnit') return undefined;
  if (!('unit' in message) || !('to' in message)) return undefined;
  const { unit, to } = message;
  return isUnitKey(unit) && isGroup(to)
    ? { type: 'moveUnit', unit, to }
    : undefined;
}
