/** Everything a page can ask the background program to do (D-17). */
export type Command = { readonly type: 'syncNow' };

/** A message from a page, or undefined when it is not one of the commands. */
export function readCommand(message: unknown): Command | undefined {
  if (typeof message !== 'object' || message === null) return undefined;
  return 'type' in message && message.type === 'syncNow'
    ? { type: 'syncNow' }
    : undefined;
}
