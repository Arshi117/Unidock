import { type FocusEvent, type ReactNode, useId } from 'react';
import { MOODLE_ORIGIN } from '../university/monash';
import { useLook } from './look';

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
  children: ReactNode;
}) {
  const id = useId();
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
      >
        {children}
      </div>
    </div>
  );
}

/** Closes the card it stands in. */
export function closeCard(event: { currentTarget: HTMLElement }) {
  event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
}
