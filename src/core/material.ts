import type { PointInTime } from './time';
import type { UnitKey } from './units';

/**
 * The material of a unit, section by section. What always holds:
 * - A list that could not be read, or is suddenly empty, changes nothing that
 *   is saved (P-21).
 * - Nothing leaves by itself: what a site no longer lists stays where it was,
 *   marked as gone.
 * - Done is what the site says. Progress counts only what the site keeps track
 *   of, and Unidock marks nothing done by itself (P-15).
 * - The background reads a text only when the page of its week, read in the
 *   same sync, says that viewing does not tick it (P-15 rule 4). Whatever is
 *   not known for sure waits for the student.
 */
export type Piece = Readonly<{
  id: `moodle:${number}`;
  name: string;
  /** Moodle's name of the kind: page, resource, folder… */
  module: string;
  /** False for one that is named, but not open to the student yet. */
  open: boolean;
  /** Whether Moodle keeps a completion for it. */
  tracked: boolean;
  done: boolean;
}>;

/** One section as the site has it, with its items in the site's order. */
export type Section = Readonly<{
  id: number;
  /** Its place in the unit. 0 is Moodle's opening section. */
  number: number;
  title: string;
  /** Moodle marks it as the one of this week. */
  current?: true;
  /** It has a text of its own. */
  hasText?: true;
  /** The number of the section on whose page it stands, if not its own. */
  page?: number;
  pieces: readonly Piece[];
}>;

export type SavedPiece = Piece &
  Readonly<{
    /** The last list that is believed no longer had it. */
    gone?: true;
  }>;
export type SavedSection = Omit<Section, 'pieces'> &
  Readonly<{ pieces: readonly SavedPiece[] }>;

/** What is saved of the material of one unit. */
export type Material = Readonly<{
  id: UnitKey;
  sections: readonly SavedSection[];
  /** When it was last read. */
  readAt: PointInTime;
  /** Since when a list that had items comes back empty (P-21). */
  emptySince?: PointInTime;
}>;

/** A list that stays empty for this long is believed, as in jobs.ts. */
const BELIEVE_EMPTY = 24 * 60 * 60 * 1000;

export const piecesOf = (sections: readonly SavedSection[]) =>
  sections.flatMap(({ pieces }) => pieces);

/** Puts what is gone behind the item it stood behind before. */
function withGone(
  found: readonly Piece[],
  before: readonly SavedPiece[],
  isListed: (piece: Piece) => boolean,
): SavedPiece[] {
  const pieces: SavedPiece[] = [...found];
  let place = 0;
  for (const piece of before) {
    const now = pieces.findIndex(({ id }) => id === piece.id);
    if (now >= 0) place = now + 1;
    else if (!isListed(piece)) {
      pieces.splice(place, 0, { ...piece, gone: true });
      place += 1;
    }
  }
  return pieces;
}

/** What to save of a unit whose sections were read at `at`. */
export function toKeep(
  id: UnitKey,
  found: readonly Section[],
  saved: Material | undefined,
  at: PointInTime,
): Material {
  const listed = new Set(piecesOf(found).map((piece) => piece.id));
  const before = saved?.sections ?? [];
  if (
    saved &&
    listed.size === 0 &&
    piecesOf(before).some((piece) => !piece.gone)
  ) {
    const emptySince = saved.emptySince ?? at;
    if (at - emptySince < BELIEVE_EMPTY) return { ...saved, emptySince };
  }
  const isListed = (piece: Piece) => listed.has(piece.id);
  const old = new Map(before.map((section) => [section.id, section]));
  const sections: SavedSection[] = found.map((section) => ({
    ...section,
    pieces: withGone(
      section.pieces,
      old.get(section.id)?.pieces ?? [],
      isListed,
    ),
  }));
  const here = new Set(found.map((section) => section.id));
  for (const { current: _, hasText: __, ...section } of before) {
    if (here.has(section.id)) continue;
    const pieces = withGone([], section.pieces, isListed);
    if (pieces.length > 0) sections.push({ ...section, pieces });
  }
  return { id, readAt: at, sections };
}

/** What stands on one page of the unit: a section with those inside it. */
export type Week = Readonly<{
  /** The ID and the number of the section that gives the page its name. */
  id: number;
  number: number;
  title: string;
  current: boolean;
  sections: readonly SavedSection[];
}>;

const pageOf = ({ page, number }: SavedSection) => page ?? number;

/** The pages of a unit, in the site's order. */
export function weeksOf(sections: readonly SavedSection[]): Week[] {
  const pages = Map.groupBy(sections, pageOf);
  return [...pages].flatMap(([number, inside]) => {
    const head = inside.find((one) => one.number === number) ?? inside[0];
    if (!head) return [];
    return {
      id: head.id,
      number,
      title: head.title,
      current: inside.some(({ current }) => current),
      sections: inside,
    };
  });
}

/** Whether there is anything in it to show. */
export const hasAnything = ({ pieces, hasText }: SavedSection) =>
  hasText === true || pieces.length > 0;

/**
 * The weeks as the page lists them: the latest first, so Moodle's opening one
 * last, and none without anything in it.
 */
export const latestFirst = (sections: readonly SavedSection[]): Week[] =>
  weeksOf(sections)
    .filter((week) => week.sections.some(hasAnything))
    .sort((a, b) => b.number - a.number);

/**
 * The week the page opens on: the one Moodle marks as current, otherwise the
 * latest with something open to the student. Of weeks as `latestFirst` gives.
 */
export const opensOn = (weeks: readonly Week[]): Week | undefined =>
  weeks.find(({ current }) => current) ??
  weeks.find(({ sections }) =>
    piecesOf(sections).some((piece) => piece.open && !piece.gone),
  ) ??
  weeks[0];

/** How much is done of what the site keeps track of. */
export function progressOf(pieces: readonly SavedPiece[]): {
  done: number;
  all: number;
} {
  const tracked = pieces.filter((piece) => piece.tracked && !piece.gone);
  return {
    done: tracked.filter((piece) => piece.done).length,
    all: tracked.length,
  };
}

export const unitProgress = (sections: readonly SavedSection[]) =>
  progressOf(piecesOf(sections));

/**
 * How Moodle completes an item, as the page of its week says: not at all, by
 * the student's own tick, or by viewing it. Any other way is not known.
 */
export type Way = 'none' | 'manual' | 'viewing' | 'unknown';

/** A file in a folder. `link` is its address on Moodle. */
export type FolderFile = Readonly<{ name: string; link: string }>;

/** What the page of a week says of one item. */
export type Part = Readonly<{
  way: Way;
  /** The text that stands there, not cleaned yet. */
  html?: string;
  /** Of a folder that lies open on that page. */
  files?: readonly FolderFile[];
}>;

/** What was found on the page of one week. */
export type WeekFound = Readonly<{
  parts: Readonly<Record<Piece['id'], Part>>;
  /** The texts of the sections themselves, by their number. */
  texts: Readonly<Record<number, string>>;
}>;
/** The content of a text page or a folder. */
export type TextFound =
  Readonly<{ html: string }> | Readonly<{ files: readonly FolderFile[] }>;

/** In how many syncs in a row something could not be read (P-21). */
export type Missed = Readonly<{
  times: number;
  /** Which items were missing on the page. None: all of it. */
  ids?: readonly Piece['id'][];
}>;
/** So many are not worth a word: it may be a hiccup of the site. */
const QUIET = 2;

export type SavedWeek = WeekFound &
  Readonly<{
    id: `${number}/${number}`;
    unit: UnitKey;
    number: number;
    /** What stood in it when it was read, to notice a change. */
    sign?: string;
    readAt?: PointInTime;
    missed?: Missed;
  }>;
export type SavedText = Readonly<{
  id: Piece['id'];
  unit: UnitKey;
  /** Its name when it was read, to notice a change. */
  name?: string;
  readAt?: PointInTime;
  html?: string;
  files?: readonly FolderFile[];
  /** Since when a text that had words comes back empty (P-21). */
  emptySince?: PointInTime;
  missed?: Missed;
}>;

/** All that is saved of the material of one unit on Moodle. */
export type Shelf = Readonly<{
  unitId: number;
  sections: readonly SavedSection[];
  weeks: ReadonlyMap<number, SavedWeek>;
  texts: ReadonlyMap<string, SavedText>;
}>;

/** What has a content of its own that Unidock shows. */
export const isText = ({ module }: Pick<Piece, 'module'>) =>
  module === 'page' || module === 'folder';
/** Text between the items. `cms` is Monash's own kind of it. */
export const isBetween = ({ module }: Pick<Piece, 'module'>) =>
  module === 'label' || module === 'cms';

/**
 * Whether the background may read it. What the two places say of it has to
 * agree; where they do not, viewing may tick it.
 */
export const mayRead = (piece: Piece, part: Part | undefined): boolean =>
  isText(piece) &&
  piece.open &&
  (piece.tracked ? part?.way === 'manual' : part?.way === 'none');

const here = (week: Week) =>
  piecesOf(week.sections).filter((piece) => !piece.gone);

export const signOf = (week: Week) =>
  JSON.stringify([
    here(week).map(({ id, name, module, open, tracked }) => [
      id,
      name,
      module,
      open,
      tracked,
    ]),
    week.sections.filter(({ hasText }) => hasText).map(({ id }) => id),
  ]);

/** Texts are read again after this time, when nothing else asks for it. */
const REREAD = 7 * 24 * 60 * 60 * 1000;
const isOld = (
  saved: Readonly<{ readAt?: PointInTime; missed?: Missed }> | undefined,
  at: PointInTime,
) =>
  saved?.readAt === undefined ||
  saved.missed !== undefined ||
  at - saved.readAt >= REREAD ||
  at < saved.readAt;

/** One page to ask for: that of a week, or of an item in it. */
export type Ask = Readonly<{
  unitId: number;
  week: number;
  item?: Pick<Piece, 'id' | 'module' | 'name'>;
}>;

/**
 * What a sync that began at `at` still has to read of a unit: what is new,
 * changed, was missed, or is a week old (D-08). Computed anew after every step
 * from what is saved, so an interrupted sync goes on where it was.
 */
export function materialToRead(
  { unitId, sections, weeks, texts }: Shelf,
  at: PointInTime,
): Ask[] {
  return weeksOf(sections).flatMap((week): Ask[] => {
    const pieces = here(week).filter(({ open }) => open);
    const hasText = week.sections.some((one) => one.hasText);
    if (pieces.length === 0 && !hasText) return [];
    const saved = weeks.get(week.number);
    const items = pieces
      .filter((piece) => {
        const part = saved?.parts[piece.id];
        if (!mayRead(piece, part) || part?.files) return false;
        const text = texts.get(piece.id);
        return isOld(text, at) || text?.name !== piece.name;
      })
      .map(({ id, module, name }) => ({ id, module, name }));
    const ask = { unitId, week: week.number };
    if (saved?.readAt === at) return items.map((item) => ({ ...ask, item }));
    return isOld(saved, at) || saved?.sign !== signOf(week) || items.length > 0
      ? [ask]
      : [];
  });
}

const missedAgain = (before: Missed | undefined, ids?: Piece['id'][]) => ({
  times: (before?.times ?? 0) + 1,
  ...(ids ? { ids } : {}),
});

/** The items whose content must stand on the page of the week, and does not. */
export const missingOn = (week: Week, { parts }: WeekFound): Piece['id'][] =>
  here(week)
    .filter((piece) => {
      if (!piece.open) return false;
      const part = parts[piece.id];
      return isBetween(piece)
        ? part?.html === undefined
        : isText(piece) && !part;
    })
    .map(({ id }) => id);

/** What to save of the page of a week. What is missing on it stays as it was. */
export function weekToKeep(
  unitId: number,
  week: Week,
  found: WeekFound,
  saved: SavedWeek | undefined,
  at: PointInTime,
): SavedWeek {
  const ids = missingOn(week, found);
  const known = new Set<string>(ids);
  // Of what Moodle no longer lists, the text stays with it.
  for (const piece of piecesOf(week.sections))
    if (piece.gone) known.add(piece.id);
  const kept = Object.entries(saved?.parts ?? {}).flatMap(([id, part]) =>
    known.has(id)
      ? // How it is completed may have changed since, so that is forgotten.
        [[id, { ...part, way: 'unknown' as const }] as const]
      : [],
  );
  return {
    id: `${unitId}/${week.number}`,
    unit: `moodle:${unitId}`,
    number: week.number,
    sign: signOf(week),
    readAt: at,
    parts: { ...Object.fromEntries(kept), ...found.parts },
    texts: found.texts,
    ...(ids.length > 0 ? { missed: missedAgain(saved?.missed, ids) } : {}),
  };
}

/** What to save of a text. Undefined when it is suddenly empty: doubted. */
export function textToKeep(
  unit: UnitKey,
  { id, name }: Pick<Piece, 'id' | 'name'>,
  found: TextFound,
  saved: SavedText | undefined,
  at: PointInTime,
): { text: SavedText; isBelieved: boolean } {
  const isEmpty = 'html' in found ? found.html === '' : !found.files.length;
  const hadAny = !!saved?.html || !!saved?.files?.length;
  if (saved && isEmpty && hadAny) {
    const emptySince = saved.emptySince ?? at;
    if (at - emptySince < BELIEVE_EMPTY)
      return { text: { ...saved, emptySince }, isBelieved: false };
  }
  return { text: { id, unit, name, readAt: at, ...found }, isBelieved: true };
}

/** Notes that it could not be read in this sync either. The rest stays. */
export const missOnce = <T extends SavedWeek | SavedText>(saved: T): T => ({
  ...saved,
  missed: missedAgain(saved.missed),
});

/** One line for each thing that Unidock could not read for a while (G-09). */
export type NotRead = Readonly<{ id: string; name: string; path: string }>;

export const weekPath = (unitId: number, number: number) =>
  `/course/view.php?id=${unitId}${number > 0 ? `&section=${number}` : ''}`;
export const itemPath = ({ id, module }: Pick<Piece, 'id' | 'module'>) =>
  `/mod/${module}/view.php?id=${id.slice('moodle:'.length)}`;

/** What was not read in three syncs in a row, by name (P-21). */
export function notRead({ unitId, sections, weeks, texts }: Shelf): NotRead[] {
  const isLate = (saved: { missed?: Missed } | undefined) =>
    (saved?.missed?.times ?? 0) > QUIET;
  return weeksOf(sections).flatMap((week) => {
    const path = weekPath(unitId, week.number);
    const saved = weeks.get(week.number);
    const ids = isLate(saved) ? saved?.missed?.ids : [];
    if (!ids) return { id: `week ${week.number}`, name: week.title, path };
    return here(week).flatMap((piece) =>
      ids.includes(piece.id)
        ? { id: piece.id, name: piece.name, path }
        : piece.open && isText(piece) && isLate(texts.get(piece.id))
          ? { id: piece.id, name: piece.name, path: itemPath(piece) }
          : [],
    );
  });
}
