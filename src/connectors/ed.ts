import * as v from 'valibot';
import { type Read, type Reason, read, unread } from '../core/reading';
import type { EdCourse } from '../core/units';
import { unitCode } from '../university/monash';
import type { Answer, EdRequest, Gate } from './gate';

/** Who is signed in to Ed, and all courses, archived ones included. */
export type EdAccount = Readonly<{ accountId: number; courses: EdCourse[] }>;

export interface Ed {
  account(token: string): Promise<Read<EdAccount>>;
}

export const createEd = (gate: Gate<EdRequest>): Ed => ({
  account: async (token) => readAccount(await gate({ ed: 'account', token })),
});

function refusal(answer: Answer): Reason | undefined {
  if (answer.kind === 'none') return 'unreachable';
  if (answer.kind === 'redirect') return 'changed';
  if (answer.status === 200) return undefined;
  // Without a sign-in, or with one Ed does not take (looked at 2026-12-27).
  // Nothing else counts as signed out (D-09).
  if (answer.status === 401) return 'signedOut';
  if (answer.status === 403) return 'notAllowed';
  if (answer.status === 429) return 'tooMany';
  if (answer.status >= 500) return 'unreachable';
  return 'changed';
}

const Id = v.pipe(v.number(), v.integer(), v.minValue(1));
const Written = v.optional(v.nullable(v.string(), ''), '');
/** Ed sends far more, the student's name and address too. It is not kept. */
const Account = v.object({
  user: v.object({ id: Id }),
  courses: v.array(
    v.object({
      course: v.object({
        id: Id,
        code: v.string(),
        name: v.string(),
        session: Written,
        year: Written,
      }),
    }),
  ),
});

export function readAccount(answer: Answer): Read<EdAccount> {
  const reason = refusal(answer);
  if (reason) return unread(reason);
  const parsed = v.safeParse(
    Account,
    parseJson(answer.kind === 'text' ? answer.text : ''),
  );
  if (!parsed.success) return unread('changed');
  const { user, courses } = parsed.output;
  return read({
    accountId: user.id,
    courses: courses.map(({ course: { id, code, name, session, year } }) => {
      const found = unitCode(code, name);
      return {
        id,
        written: code.trim(),
        name: name.trim(),
        session,
        year,
        ...(found ? { code: found } : {}),
      };
    }),
  });
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
