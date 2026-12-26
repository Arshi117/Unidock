import type { PointInTime } from '../core/time';

/** Light by day, dark by night, by the clock of this computer (P-11). */
const DAY_BEGINS = 7;
const DAY_ENDS = 19;

export function isNight(now: PointInTime): boolean {
  const hour = new Date(now).getHours();
  return hour < DAY_BEGINS || hour >= DAY_ENDS;
}

/** Sets the colours at once, before the first picture of the page. */
export const setNight = (night: boolean) =>
  document.documentElement.classList.toggle('dark', night);

/** Without a key, click or scroll for this long, nobody is in an action. */
const IDLE = 5_000;

/**
 * Changes the colours slowly, and never during an action: it waits until the
 * student has not touched anything for a moment. Gives back how to call it off.
 */
export function turnTo(night: boolean): () => void {
  const root = document.documentElement;
  if (root.classList.contains('dark') === night) return () => {};
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const turn = () => {
    stop();
    if (still || document.hidden) setNight(night);
    else document.startViewTransition(() => setNight(night));
  };
  let timer = setTimeout(turn, IDLE);
  const wait = () => {
    clearTimeout(timer);
    timer = setTimeout(turn, IDLE);
  };
  const ACTIONS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
  for (const action of ACTIONS) addEventListener(action, wait);
  const stop = () => {
    clearTimeout(timer);
    for (const action of ACTIONS) removeEventListener(action, wait);
  };
  return stop;
}
