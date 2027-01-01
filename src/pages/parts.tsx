import {
  type FocusEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import type { Announcement } from '../core/announcements';
import type { Command } from '../core/commands';
import type {
  FolderFile,
  Piece,
  SavedLesson,
  SavedPiece,
} from '../core/material';
import type { UnitKey } from '../core/units';
import { MOODLE_ORIGIN } from '../university/monash';
import { useLook } from './look';
import { fill, type Texts } from './texts';

/** The address of a unit's page, and of one part of it, inside Unidock. */
export const unitAddress = (key: UnitKey, part?: string) =>
  `#unit/${key}${part ? `/${part}` : ''}`;

/** What the student pressed elsewhere. The page it leads to goes on with it. */
export type Start =
  | (Readonly<{ id: Piece['id'] | `ed:${number}` }> &
      (
        | Readonly<{ piece: SavedPiece; file?: FolderFile }>
        | Readonly<{ lesson: SavedLesson }>
      ))
  /** A place on the left of the materials, and a text in it. */
  | Readonly<{ week: string; text?: string }>
  | Readonly<{ news: Announcement['id'] }>;

/** A lesson, and the slide the student chose in it. */
export type OpenLesson = Readonly<{ id: number; slide?: number }>;
/** Where a lesson opens inside Unidock. */
export const lessonAddress = (unit: UnitKey, { id, slide }: OpenLesson) =>
  unitAddress(unit, `lesson/${id}${slide ? `/${slide}` : ''}`);

/** A pane of frosted glass that holds text. */
export function Panel({
  className = '',
  busy,
  children,
}: {
  className?: string;
  busy?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={`panel glass ${className}`} aria-busy={busy}>
      <Glass />
      {children}
    </section>
  );
}

export const Glass = () => <span className="fx" aria-hidden="true" />;

/** A link to Moodle, or only its words while there is no network (G-04). */
export function MoodleLink({
  path,
  className,
  children,
}: {
  path: string | undefined;
  className?: string;
  children: ReactNode;
}) {
  const { t, online } = useLook();
  if (!path) return children;
  if (!online)
    return className ? (
      <button type="button" className={className} disabled>
        {children}
      </button>
    ) : (
      children
    );
  return (
    <a
      className={className}
      href={new URL(path, MOODLE_ORIGIN).href}
      target="_blank"
      rel="noreferrer"
    >
      {children}
      <span className="unseen"> {t.newTab}</span>
    </a>
  );
}

/**
 * A control with a card that opens beside it. Escape, a click elsewhere and the
 * keyboard moving on close the card, so it never covers what has the focus.
 */
export function WithCard({
  label,
  className = '',
  cardClass = 'card',
  button,
  buttonProps,
  lazy = false,
  children,
}: {
  /** What the card is about. */
  label: string;
  className?: string;
  cardClass?: string;
  button: ReactNode;
  buttonProps?: {
    id?: string;
    className?: string;
    title?: string;
    'data-due'?: true;
  };
  /** Fill the card only while it is open: its text may fetch pictures. */
  lazy?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const close = (event: FocusEvent<HTMLElement>) => {
    const to = event.relatedTarget;
    if (to && !event.currentTarget.contains(to))
      document.getElementById(id)?.hidePopover();
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only watches the focus leave
    <div className={`piece ${className}`} onBlur={close}>
      <button type="button" popoverTarget={id} {...buttonProps}>
        {button}
      </button>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms */}
      <div
        id={id}
        popover="auto"
        className={cardClass}
        role="group"
        aria-label={label}
        // Emptied only once it is closed: the focus goes back to the button
        // from inside the card, and is lost with what held it.
        onBeforeToggle={(event) => {
          if (event.newState === 'open') setIsOpen(true);
        }}
        onToggle={(event) => {
          if (event.newState === 'closed') setIsOpen(false);
        }}
      >
        {(!lazy || isOpen) && children}
      </div>
    </div>
  );
}

/** A list that starts short, with a button for the rest. */
export function Short<Item extends { id: string }>({
  rows,
  cap,
  className = '',
  due = false,
  latest = false,
  children,
}: {
  rows: readonly Item[];
  cap: number;
  className?: string;
  /** They are deadlines, which are counted at the lower edge of the page. */
  due?: boolean;
  /** Starts with the last ones. The rest comes above them, where the button is. */
  latest?: boolean;
  children: (row: Item, n: number) => ReactNode;
}) {
  const { t } = useLook();
  const [all, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  // The button that was pressed is gone: go on with the first new row.
  const from = latest ? 0 : cap;
  useEffect(() => {
    if (all)
      list.current?.children[from]
        ?.querySelector<HTMLElement>('a, button')
        ?.focus();
  }, [all, from]);
  if (rows.length === 0) return null;
  const more = rows.length - cap;
  const rest = !all && more > 0 && (
    <button
      type="button"
      className="button more"
      data-more={due && !latest ? more : undefined}
      onClick={() => setAll(true)}
    >
      {fill(t.showMore, { n: more })}
    </button>
  );
  const short = latest ? rows.slice(-cap) : rows.slice(0, cap);
  return (
    <>
      {latest && rest}
      <ul ref={list} className={className}>
        {(all ? rows : short).map((row, n) => (
          <li key={row.id}>{children(row, n)}</li>
        ))}
      </ul>
      {!latest && rest}
    </>
  );
}

/** Closes the card it stands in. */
export function closeCard(event: { currentTarget: HTMLElement }) {
  event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
}

/** A piece of material or a lesson of Ed, as the button beside it needs it. */
export type Markable = Readonly<{ id: string; name: string }>;
const markedName = ({ id, name }: Markable, t: Texts) =>
  name || (id.startsWith('ed:') ? t.noTitle : t.noName);

/**
 * What the student marks of the material (P-30, P-32): sends it, and says how that
 * went. The button that was pressed stays where it is and turns into the other
 * one, so the keyboard stays with it.
 */
export function useMarks(
  send: (command: Command) => Promise<void>,
  isMarked: (piece: Markable) => boolean,
) {
  const { t } = useLook();
  const [last, setLast] = useState<{ piece: Markable; done: boolean }>();
  const [failed, setFailed] = useState<Markable>();
  const mark = async (piece: Markable, done: boolean) => {
    setFailed(undefined);
    setLast({ piece, done });
    try {
      await send({ type: 'markDone', item: piece.id, done });
    } catch {
      setLast(undefined);
      setFailed(piece);
    }
  };
  const said = failed ? (
    <p className="banner">
      {fill(t.markFailed, { name: markedName(failed, t) })}
    </p>
  ) : (
    last &&
    isMarked(last.piece) === last.done && (
      <span className="unseen">
        {fill(last.done ? t.isNowDone : t.isNotDone, {
          name: markedName(last.piece, t),
        })}
      </span>
    )
  );
  return { mark, said };
}

/** Stands beside a piece of material that only the student can mark. */
export function MarkButton({
  piece,
  isMarked,
  mark,
}: {
  piece: Markable;
  isMarked: boolean;
  mark: (piece: Markable, done: boolean) => void;
}) {
  const { t } = useLook();
  return (
    <button
      type="button"
      className="button"
      onClick={() => mark(piece, !isMarked)}
    >
      {isMarked ? t.undo : t.markDone}
      <span className="unseen"> {markedName(piece, t)}</span>
    </button>
  );
}
