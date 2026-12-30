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

const piecesOf = (sections: readonly SavedSection[]) =>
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

/** Whether there is anything in it to show. */
const hasAnything = ({ pieces, hasText }: SavedSection) =>
  hasText === true || pieces.length > 0;

/**
 * The sections as the page lists them: the latest first, Moodle's opening one
 * last, and none without anything in it.
 */
export const latestFirst = (
  sections: readonly SavedSection[],
): SavedSection[] =>
  sections.filter(hasAnything).sort((a, b) => b.number - a.number);

/**
 * The section the page opens on: the one Moodle marks as current, otherwise the
 * latest with something open to the student. Of sections as `latestFirst` gives.
 */
export const opensOn = (
  sections: readonly SavedSection[],
): SavedSection | undefined =>
  sections.find(({ current }) => current) ??
  sections.find(({ pieces }) =>
    pieces.some((piece) => piece.open && !piece.gone),
  ) ??
  sections[0];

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
