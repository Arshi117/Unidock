import type { Announcement } from './announcements';
import type { DeadlineLists, Row } from './deadlines';
import {
  type EdShelf,
  type FolderFile,
  hasAnything,
  isBetween,
  type Piece,
  type Place,
  placesOf,
  type SavedLesson,
  type SavedPiece,
  type Shelf,
} from './material';
import type { Group, Site, SortedUnit, UnitKey } from './units';
import { type Lecture, type SavedTool, type Source, sourcesOf } from './videos';

/*
 * What holds for the search, whatever else changes:
 * 1. It finds only what this file makes an entry of. Questions of a quiz,
 *    answers, marks and feedback are given to nobody here (search.test.ts).
 * 2. It asks no site for anything, and keeps nothing that was typed
 *    (store/search.test.ts, tests/screens).
 * 3. The index holds no more than the store does. Whatever is wrong with it,
 *    it is made again from there (store/search.test.ts).
 * 4. "No results" is said only once every entry was looked at.
 */

/** What an entry leads to. */
export type Subject =
  | Readonly<{ kind: 'unit'; unit: SortedUnit }>
  | Readonly<{ kind: 'deadline'; row: Row }>
  /** A week, a section in it, or a module of Ed. */
  | Readonly<{ kind: 'section'; place: Place }>
  | Readonly<{ kind: 'piece'; piece: SavedPiece; place: Place }>
  | Readonly<{
      kind: 'file';
      piece: SavedPiece;
      file: FolderFile;
      place: Place;
    }>
  | Readonly<{ kind: 'lesson'; lesson: SavedLesson; place: Place }>
  | Readonly<{ kind: 'lecture'; lecture: Lecture; tool: Piece['id'] }>
  | Readonly<{ kind: 'text'; id: string; on: Source['on'] }>
  | Readonly<{ kind: 'news'; news: News }>;

type News = Omit<Announcement, 'html' | 'read'>;

/** One thing that can be found. */
export type Entry = Readonly<{
  id: string;
  unit: UnitKey;
  /** The unit's code, or the page's name where there is none (P-03). */
  code: string;
  unitName?: string;
  /** Ed's number of its course, when it is there. */
  onEd?: number;
  /** The student moved its unit to "Completed". */
  isOver: boolean;
  title: string;
  text?: string;
  /** Another entry has this title, so a word in the title alone is not enough. */
  isNamedElsewhere?: true;
  of: Subject;
}>;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};
const TAG = /<(\/?)([a-z][\w:-]*)(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
const INSIDE =
  /^(?:a|abbr|b|bdi|bdo|cite|code|del|dfn|em|font|i|ins|kbd|mark|q|s|samp|small|span|strong|sub|sup|tt|u|var|wbr)$/i;

/**
 * The words of a text as the store keeps it, a line for each of its blocks.
 * They are only for searching and for showing as words, never as HTML. The
 * connectors write the HTML anew, so every tag in it is whole.
 */
export const wordsOf = (html: string): string =>
  html
    .replace(/<!--.*?-->|<(style|script)\b.*?<\/\1\s*>/gis, ' ')
    .replace(/\s+/g, ' ')
    .replace(TAG, (_, _close, name: string) =>
      INSIDE.test(name) ? '' : /^t[dh]$/i.test(name) ? ' ' : '\n',
    )
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, ten, hex, name) => {
      if (name) return ENTITIES[name] ?? all;
      const sign = ten ? Number(ten) : Number.parseInt(hex, 16);
      return sign > 0 && sign <= 0x10ffff ? String.fromCodePoint(sign) : ' ';
    })
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n[ \n]*/g, '\n')
    .trim();

/** All that is saved of one unit's material. */
export type Findable = Readonly<{
  units: Readonly<Record<Group, readonly SortedUnit[]>>;
  lists?: DeadlineLists | undefined;
  /** By the key of the unit in `units`. */
  material: ReadonlyMap<
    UnitKey,
    Readonly<{
      shelf?: Shelf | undefined;
      ed?: EdShelf | undefined;
      tools: readonly SavedTool[];
    }>
  >;
  news: readonly (Omit<Announcement, 'read'> & Readonly<{ read?: unknown }>)[];
}>;

/** Everything that can be found, each once, in the order of its page. */
export function entriesOf(
  { units, lists, material, news }: Findable,
  words: (html: string) => string = wordsOf,
): ReadonlyMap<string, Entry> {
  const entries = new Map<string, Entry>();
  const add = (entry: Entry) => {
    if (!entries.has(entry.id) && (entry.title || entry.text))
      entries.set(entry.id, entry);
  };
  const all = [
    ...units.semester.map((unit) => ({ unit, isOver: false })),
    ...units.completed.map((unit) => ({ unit, isOver: true })),
  ];
  const own = ({ unit, isOver }: (typeof all)[number]) => ({
    unit: unit.id,
    code: unit.code,
    unitName: unit.name,
    ...(unit.onEd === undefined ? {} : { onEd: unit.onEd }),
    isOver,
  });
  for (const one of all)
    add({
      ...own(one),
      id: `unit ${one.unit.id}`,
      title: `${one.unit.code} ${one.unit.name}`.trim(),
      of: { kind: 'unit', unit: one.unit },
    });
  const due = new Set<string>();
  const { check = [], dated = [], noDate = [], done = [] } = lists ?? {};
  for (const row of [...check, ...dated, ...noDate, ...done]) {
    // A lesson stands among the materials, where it opens.
    if (row.lesson) continue;
    due.add(row.id);
    add({
      id: `due ${row.id}`,
      unit: row.unitKey,
      code: row.unit,
      ...(row.unitName ? { unitName: row.unitName } : {}),
      isOver: false,
      title: row.name,
      of: { kind: 'deadline', row },
    });
  }
  for (const one of all) {
    const { shelf, ed, tools = [] } = material.get(one.unit.id) ?? {};
    const unit = own(one);
    const places = placesOf(shelf?.sections ?? [], ed?.list);
    for (const place of places) {
      const { week, lessons } = place;
      if (!week)
        add({
          ...unit,
          id: `section ${unit.unit} ${place.id}`,
          title: place.title,
          of: { kind: 'section', place },
        });
      for (const section of week?.sections.filter(hasAnything) ?? []) {
        add({
          ...unit,
          id: `section ${unit.unit} ${section.id}`,
          title: section.title,
          of: { kind: 'section', place },
        });
        for (const piece of section.pieces) {
          const files =
            shelf?.weeks.get(week?.number ?? 0)?.parts[piece.id]?.files ??
            shelf?.texts.get(piece.id)?.files ??
            [];
          for (const file of files)
            add({
              ...unit,
              id: `file ${piece.id} ${file.link}`,
              title: file.name,
              of: { kind: 'file', piece, file, place },
            });
          // The name of a text between the items is only its beginning.
          if (isBetween(piece) || due.has(piece.id)) continue;
          add({
            ...unit,
            id: `item ${piece.id}`,
            title: piece.name,
            of: { kind: 'piece', piece, place },
          });
        }
      }
      for (const lesson of lessons)
        add({
          ...unit,
          id: `lesson ${lesson.id}`,
          title: lesson.name,
          of: { kind: 'lesson', lesson, place },
        });
    }
    for (const { lecture, tool } of tools.flatMap(({ id, lectures = [] }) =>
      lectures.map((lecture) => ({ lecture, tool: id })),
    ))
      add({
        ...unit,
        id: `lecture ${unit.unit} ${lecture.id}`,
        title: lecture.name,
        of: { kind: 'lecture', lecture, tool },
      });
    for (const { id, html, title, on } of sourcesOf(places, shelf, ed)
      .sources) {
      const isSlide = 'lesson' in on;
      add({
        ...unit,
        id: `text ${unit.unit} ${id}`,
        title,
        text: words(html ?? ''),
        // Only a slide is named nowhere else.
        ...(isSlide ? {} : { isNamedElsewhere: true }),
        of: { kind: 'text', id, on },
      });
    }
  }
  const unitOf = new Map(
    all.flatMap((one) => [
      [one.unit.id, one] as const,
      ...(one.unit.onEd === undefined
        ? []
        : [[`ed:${one.unit.onEd}`, one] as const]),
    ]),
  );
  for (const { html, read: _, ...one } of news.toSorted(
    (a, b) => b.postedAt - a.postedAt,
  )) {
    const unit = unitOf.get(one.unit);
    if (unit)
      add({
        ...own(unit),
        id: `news ${one.id}`,
        title: one.title,
        text: words(html),
        of: { kind: 'news', news: one },
      });
  }
  return entries;
}

/** The groups of results, in their order (S-08). */
export const GROUPS = [
  'units',
  'deadlines',
  'materials',
  'texts',
  'announcements',
  'completed',
] as const;
export type ResultGroup = (typeof GROUPS)[number];

/** Where it comes from. Undefined for a unit, which can be on both. */
export function siteOf({ of }: Entry): Site | 'echo360' | undefined {
  switch (of.kind) {
    case 'unit':
      return undefined;
    case 'lecture':
      return 'echo360';
    case 'lesson':
      return 'ed';
    case 'section':
      return of.place.week ? 'moodle' : 'ed';
    case 'text':
      return 'lesson' in of.on ? 'ed' : 'moodle';
    case 'news':
      return of.news.id.startsWith('ed:') ? 'ed' : 'moodle';
    default:
      return 'moodle';
  }
}

export function groupOf({ of: { kind }, isOver }: Entry): ResultGroup {
  if (kind === 'unit') return 'units';
  if (isOver) return 'completed';
  if (kind === 'deadline') return 'deadlines';
  if (kind === 'text') return 'texts';
  return kind === 'news' ? 'announcements' : 'materials';
}

/** The index as it is saved. */
export type SavedIndex = Readonly<{
  id: 'index';
  /** How words were cut when it was made. */
  version: number;
  index: string;
  /** What each entry looked like when it went in. */
  signs: readonly (readonly [id: string, sign: string])[];
  /** Made from `index`, to notice one that is damaged. */
  sum: string;
}>;

const HAN = /\p{Script=Han}+/gu;
export const isHan = (term: string) => /^\p{Script=Han}/u.test(term);
/** A word of any other writing, with what stands behind an apostrophe. */
const WORD =
  /[[\p{L}\p{N}\p{M}]--\p{Script=Han}]+(?:['’][[\p{L}\p{M}]--\p{Script=Han}]+)*/gv;
const splitter = new Intl.Segmenter('zh', { granularity: 'word' });

/** "Café's" is found as "cafes". */
const folded = (word: string) =>
  /^[a-z0-9]+$/i.test(word)
    ? word.toLowerCase()
    : word
        .normalize('NFKD')
        .replace(/[\p{M}'’]/gu, '')
        .toLowerCase();
/** The number in a code, which many type alone: "1001" of "abc1001". */
const numberIn = (word: string) => /^[a-z]+(\d+)$/.exec(word)?.[1];

/**
 * The words an entry is found by. Chinese is split by the browser's own
 * function, and each sign counts as a word too, because where a word ends
 * depends on what stands around it.
 */
export function termsIn(text: string): string[] {
  const terms: string[] = [];
  for (const [word] of text.matchAll(WORD)) {
    const term = folded(word);
    const number = numberIn(term);
    if (term) terms.push(term);
    if (number) terms.push(number);
  }
  for (const [run] of text.matchAll(HAN)) {
    terms.push(...run);
    for (const { segment } of splitter.segment(run))
      if (segment.length > 1) terms.push(segment);
  }
  return terms;
}

/** What was typed. */
export type Query = Readonly<{
  /** Each of them has to be there, or a word that begins with it. */
  words: readonly string[];
  /** The same for Chinese. */
  han: readonly string[];
  /** Nothing was found so. Now a word may have a small mistake. */
  isLoose: boolean;
}>;

export const queryOf = (typed: string, isLoose = false): Query => {
  const runs = [...typed.matchAll(HAN)].map(([run]) => run);
  return {
    words: [
      ...new Set([...typed.matchAll(WORD)].map(([word]) => folded(word))),
    ].filter(Boolean),
    // A mistake can split a run in other places, so that stays whole.
    han: isLoose
      ? runs
      : runs.flatMap((run) =>
          [...splitter.segment(run)].map(({ segment }) => segment),
        ),
    isLoose,
  };
};

/** How many letters of a word may be wrong. */
export const mistakesIn = (word: string) =>
  word.length < 4 ? 0 : word.length < 7 ? 1 : 2;
/** From so many signs on, one of them may be another. */
const LONG = 3;

/** Where a run of Chinese stands in a text, as pairs of start and end. */
function* placesIn(
  text: string,
  run: string,
  isLoose: boolean,
): Generator<[number, number]> {
  if (!isLoose || run.length < LONG) {
    for (let at = text.indexOf(run); at >= 0; at = text.indexOf(run, at + 1))
      yield [at, at + run.length];
    return;
  }
  for (let at = 0; at + run.length <= text.length; at++) {
    let wrong = 0;
    for (let n = 0; n < run.length && wrong < 2; n++)
      if (text[at + n] !== run[n]) wrong++;
    if (wrong < 2) yield [at, at + run.length];
  }
}

/** Whether all that was typed in Chinese stands in it. */
export const hasHan = (
  { han, isLoose }: Query,
  ...texts: readonly string[]
): boolean =>
  han.every((run) =>
    texts.some((text) => !placesIn(text, run, isLoose).next().done),
  );

export type Mark = Readonly<{ text: string; isFound: boolean }>;
/** The words a result was found by, as they stand in it. */
export type Terms = ReadonlySet<string>;

/** A text in pieces, of which those that were looked for are marked. */
export function marked(text: string, query: Query, terms: Terms): Mark[] {
  const places: [number, number][] = [];
  if (query.words.length > 0)
    for (const { 0: word, index } of text.matchAll(WORD)) {
      const term = folded(word);
      const number = numberIn(term);
      const typed = query.words.find((one) => term.startsWith(one));
      const end = index + word.length;
      if (typed)
        // A sign with an accent can be longer than what it is found by.
        places.push([
          index,
          term.length === word.length ? index + typed.length : end,
        ]);
      else if (number && query.words.some((one) => number.startsWith(one)))
        places.push([end - number.length, end]);
      else if (query.isLoose && terms.has(term)) places.push([index, end]);
    }
  for (const run of query.han)
    places.push(...placesIn(text, run, query.isLoose));
  places.sort(([a], [b]) => a - b);
  const pieces: Mark[] = [];
  let done = 0;
  const add = (until: number, isFound: boolean) => {
    if (until > done) pieces.push({ text: text.slice(done, until), isFound });
    done = Math.max(done, until);
  };
  for (const [start, end] of places) {
    add(start, false);
    add(end, true);
  }
  add(text.length, false);
  return pieces;
}

const BEFORE = 40;
const SHOWN = 120;
/** One line of a long text, around the first word that was found. */
export function around(text: string, query: Query, terms: Terms): Mark[] {
  const pieces = marked(text, query, terms);
  const first = pieces.findIndex(({ isFound }) => isFound);
  const at = pieces
    .slice(0, Math.max(first, 0))
    .reduce((sum, { text }) => sum + text.length, 0);
  const space = text.indexOf(' ', at - BEFORE);
  const from =
    at <= BEFORE ? 0 : space >= 0 && space < at ? space + 1 : at - BEFORE;
  let left = SHOWN;
  let passed = 0;
  const line = pieces.flatMap((piece) => {
    const start = Math.max(from - passed, 0);
    passed += piece.text.length;
    const words = piece.text.slice(start, start + left);
    left -= words.length;
    return words ? { ...piece, text: words } : [];
  });
  const more = { text: '…', isFound: false };
  return [
    ...(from > 0 ? [more] : []),
    ...line,
    ...(from + SHOWN < text.length ? [more] : []),
  ];
}
