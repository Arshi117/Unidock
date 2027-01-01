import { ED_LESSON } from '../core/material';
import { DRAWINGS, type DrawingName } from './drawings';
import type { Texts } from './texts';

/** A drawing. The words beside it say the same, so screen readers skip it. */
export function Ink({
  name,
  big = false,
  className = '',
}: {
  name: DrawingName;
  big?: boolean;
  className?: string;
}) {
  const { ink, paint, bigInk, bigPaint } = DRAWINGS[name];
  const sweep = (big && bigPaint) || paint;
  return (
    <svg className={`ink ${className}`} viewBox="0 0 48 48" aria-hidden="true">
      {sweep && <path className={`paint ${name}`} d={sweep} />}
      <path d={(big && bigInk) || ink} />
    </svg>
  );
}

const KINDS: Record<string, readonly [DrawingName, keyof Texts]> = {
  assign: ['assignment', 'assignment'],
  quiz: ['quiz', 'quiz'],
  [ED_LESSON]: ['lesson', 'edLesson'],
};

/** The kind of an item in words. */
export const kindName = (module: string | undefined, t: Texts) =>
  t[KINDS[module ?? '']?.[1] ?? 'activity'];

export const kindDrawing = (module: string | undefined): DrawingName =>
  KINDS[module ?? '']?.[0] ?? 'page';

/** The drawing for a kind, as a tick or in red ink when that is its state. */
export function KindIcon({
  module,
  state,
  big = false,
}: {
  module: string | undefined;
  state?: 'handedIn' | 'late' | undefined;
  big?: boolean;
}) {
  const name = kindDrawing(module);
  return (
    <span className={`icon ${state ?? ''}`} aria-hidden="true">
      <Ink name={state === 'handedIn' ? 'tick' : name} big={big} />
    </span>
  );
}
