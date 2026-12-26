/** Why something could not be read. Never the same as "nothing there" (H-03). */
export type Reason =
  /** The site asks for a sign-in. */
  | 'signedOut'
  /** The site answered that this student may not read it. */
  | 'notAllowed'
  /** The answer does not have the shape Unidock knows, or is incomplete. */
  | 'changed'
  /** No usable answer: offline, too slow, or the site has a fault. */
  | 'unreachable'
  /** The site asks for fewer requests. Nothing more is asked until next time. */
  | 'tooMany';

/** What a reader gives back: records, or a reason (invariant 3). */
export type Read<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: Reason };

export const read = <T>(value: T): Read<T> => ({ ok: true, value });
export const unread = (reason: Reason): Read<never> => ({ ok: false, reason });

/**
 * How a sync ended. `otherAccount`: nothing was saved (P-17). `offline`: the
 * computer has no network, so nothing was asked.
 */
export type SyncOutcome = 'done' | 'otherAccount' | 'offline' | Reason;
