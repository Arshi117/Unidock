import { expect, test } from 'vitest';
import { createEd, readAccount } from './ed';
import {
  accountAnswer,
  madeUpEdGate,
  SIGNED_OUT,
  TOKEN,
  TOO_MANY,
} from './ed.fixture';
import type { Answer } from './gate';

const text = (status: number, body: string): Answer => ({
  kind: 'text',
  status,
  text: body,
});

test('the account and its courses are read, and nothing personal is kept', async () => {
  const { gate, requests } = madeUpEdGate({});
  const found = await createEd(gate).account(TOKEN);
  expect(found).toEqual({
    ok: true,
    value: {
      accountId: 70,
      courses: [
        {
          id: 9001,
          written: 'ABC1234',
          code: 'ABC1234',
          name: 'Boats and Tides',
          session: 'Semester 2',
          year: '2026',
        },
        {
          id: 9002,
          written: 'ABC77** S2 2026',
          name: 'Sails',
          session: 'Semester 2',
          year: '2026',
        },
      ],
    },
  });
  expect(requests).toEqual([{ ed: 'account', token: TOKEN }]);
});

test('an account without courses is an empty list, not a failure', () => {
  expect(readAccount(accountAnswer(70, []))).toEqual({
    ok: true,
    value: { accountId: 70, courses: [] },
  });
});

test('the code is also found in the name, and a missing semester is no fault', () => {
  const named = {
    id: 1,
    code: 'Boats',
    name: 'ABC1234/ABC5678 Boats',
    session: null,
    year: null,
  };
  expect(readAccount(accountAnswer(70, [named]))).toMatchObject({
    value: { courses: [{ code: 'ABC1234/ABC5678', session: '', year: '' }] },
  });
});

test.each<[string, Answer, string]>([
  ['a refused sign-in', SIGNED_OUT, 'signedOut'],
  ['too many requests', TOO_MANY, 'tooMany'],
  // Only 401 counts as signed out (D-09).
  ['not allowed', text(403, '{}'), 'notAllowed'],
  ['a wrong request', text(400, '{"code":"bad_token"}'), 'changed'],
  ['a fault of Ed', text(502, 'Bad gateway'), 'unreachable'],
  ['no answer', { kind: 'none' }, 'unreachable'],
  ['sent elsewhere', { kind: 'redirect' }, 'changed'],
  ['a page in place of data', text(200, '<html></html>'), 'changed'],
  ['an answer without courses', text(200, '{"user":{"id":70}}'), 'changed'],
  [
    'a course without its number',
    text(200, '{"user":{"id":70},"courses":[{"course":{"code":"A"}}]}'),
    'changed',
  ],
  ['no account', text(200, '{"user":null,"courses":[]}'), 'changed'],
])('%s is told apart from "nothing there"', (_, answer, reason) => {
  expect(readAccount(answer)).toEqual({ ok: false, reason });
});
