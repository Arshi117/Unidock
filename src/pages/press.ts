/** Each way, with almost no overshoot (P-11, Press feel). */
const TIMING = {
  duration: 280,
  easing: 'cubic-bezier(.3, 1.3, .5, 1)',
} as const;
const PRESSED = 0.97;
/** A quick click stays down for this long, so that it can be seen. */
const HOLD = 160;

/**
 * Lets every button and link of the page shrink a little while it is pressed,
 * by mouse and by keyboard alike. With "reduce motion" on nothing moves; the
 * style sheet draws an outline instead.
 */
export function feelPresses(): () => void {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let down: { piece: HTMLElement; since: number } | undefined;

  const scale = (piece: HTMLElement, to: number) => {
    const from = getComputedStyle(piece).scale;
    for (const old of piece.getAnimations())
      if (old.id === 'press') old.cancel();
    const move = piece.animate([{ scale: from }, { scale: String(to) }], {
      ...TIMING,
      fill: to === 1 ? 'none' : 'forwards',
    });
    move.id = 'press';
  };
  const press = (target: EventTarget | null) => {
    if (calm.matches || !(target instanceof Element)) return;
    const control = target.closest<HTMLElement>('button, a, summary');
    if (!control || control.matches(':disabled, [aria-disabled=true]')) return;
    release();
    const piece = control.closest<HTMLElement>('.piece') ?? control;
    down = { piece, since: performance.now() };
    scale(piece, PRESSED);
  };
  const release = () => {
    if (!down) return;
    const { piece, since } = down;
    down = undefined;
    const rest = Math.max(0, HOLD - (performance.now() - since));
    setTimeout(() => scale(piece, 1), rest);
  };

  const pointer = (event: PointerEvent) => {
    if (event.button === 0) press(event.target);
  };
  const key = (event: KeyboardEvent) => {
    const link = event.target instanceof HTMLAnchorElement;
    if (
      !event.repeat &&
      (event.key === 'Enter' || (event.key === ' ' && !link))
    )
      press(event.target);
  };
  const ENDS = ['pointerup', 'pointercancel', 'keyup', 'blur'] as const;
  addEventListener('pointerdown', pointer);
  addEventListener('keydown', key);
  for (const end of ENDS) addEventListener(end, release);
  return () => {
    removeEventListener('pointerdown', pointer);
    removeEventListener('keydown', key);
    for (const end of ENDS) removeEventListener(end, release);
  };
}
