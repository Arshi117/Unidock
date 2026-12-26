/** Everything a page can ask the background program to do (D-17). */
export type Command =
  /** The student pressed "Sync now". */
  | { readonly type: 'syncNow' }
  /** The page was opened or looked at again: read, unless that was just done. */
  | { readonly type: 'opened' };

/** A message from a page, or undefined when it is not one of the commands. */
export function readCommand(message: unknown): Command | undefined {
  if (typeof message !== 'object' || message === null) return undefined;
  if (!('type' in message)) return undefined;
  return message.type === 'syncNow' || message.type === 'opened'
    ? { type: message.type }
    : undefined;
}
