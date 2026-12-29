import { describe, expect, test } from 'vitest';
import { createEd, readAccount, readThreads, signInEnds, toHtml } from './ed';
import {
  accountAnswer,
  madeUpEdGate,
  SIGNED_OUT,
  TOKEN,
  TOO_MANY,
  threadsAnswer,
  tokenUntil,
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

test('a sign-in says when it ends; one that does not is no fault', () => {
  const end = Date.UTC(2026, 10, 20);
  expect(signInEnds(tokenUntil(end))).toBe(end);
  const middle = (value: unknown) => `a.${btoa(JSON.stringify(value))}.b`;
  for (const other of [
    TOKEN,
    '',
    'a.b',
    middle({}),
    middle({ exp: 'soon' }),
    middle({ exp: 0 }),
    middle({ exp: null }),
    middle(null),
  ])
    expect(signInEnds(other)).toBeUndefined();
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

describe('announcements', () => {
  test('are read with their text, and a question by staff leaves nothing behind', () => {
    const found = readThreads(
      threadsAnswer([
        { id: 1, title: ' Boats leave early ', is_seen: true },
        { id: 2, type: 'question', title: 'Private words' },
        { id: 3, type: 'post' },
      ]),
      9001,
    );
    expect(found).toEqual({
      ok: true,
      value: {
        ids: [1, 2, 3],
        sortKey: 'made-up',
        announcements: [
          {
            id: 'ed:1',
            unit: 'ed:9001',
            title: 'Boats leave early',
            html: '<p>Made up.</p>',
            postedAt: Date.UTC(2026, 10, 13, 22, 30, 0, 123),
            link: 'https://edstem.org/au/courses/9001/discussion/1',
            read: true,
          },
        ],
      },
    });
    expect(JSON.stringify(found)).not.toMatch(/Private|Teacher|example/);
  });

  test.each<[string, Answer, string]>([
    ['a refused sign-in', SIGNED_OUT, 'signedOut'],
    ['too many requests', TOO_MANY, 'tooMany'],
    ['no answer', { kind: 'none' }, 'unreachable'],
    ['an answer without threads', text(200, '{}'), 'changed'],
    ['a page in place of data', text(200, '<html></html>'), 'changed'],
    [
      'a time without its zone',
      threadsAnswer([{ id: 1, created_at: '2026-11-14T09:30:00' }]),
      'changed',
    ],
    [
      'a time that does not exist',
      threadsAnswer([{ id: 1, created_at: '2026-13-41T09:30:00Z' }]),
      'changed',
    ],
    [
      'no word on whether it was read',
      threadsAnswer([{ id: 1, is_seen: undefined as unknown as boolean }]),
      'changed',
    ],
  ])('%s is told apart from "no announcements"', (_, answer, reason) => {
    expect(readThreads(answer, 1)).toEqual({ ok: false, reason });
  });

  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ id: i + 1 }));

  test('a long list is followed to its end', async () => {
    const { gate, requests } = madeUpEdGate({ threads: { 9001: many(230) } });
    const found = await createEd(gate).announcements(TOKEN, 9001);
    expect(found).toMatchObject({ ok: true, value: { complete: true } });
    expect(found.ok && found.value.announcements).toHaveLength(230);
    expect(requests).toMatchObject([
      { offset: 0 },
      { offset: 100, sortKey: 'made-up' },
      { offset: 200, sortKey: 'made-up' },
    ]);
    const full = madeUpEdGate({ threads: { 9001: many(100) } });
    expect(await createEd(full.gate).announcements(TOKEN, 9001)).toMatchObject({
      value: { complete: true },
    });
  });

  test.each([
    ['Ed gives the same part again', () => threadsAnswer(many(100))],
    [
      'Ed’s list changed between two parts',
      (_: unknown, n: number) => threadsAnswer(many(100), `key ${n}`),
    ],
  ])('a list is not taken for complete when %s', async (_, threadsInstead) => {
    const { gate, requests } = madeUpEdGate({ threadsInstead });
    const found = await createEd(gate).announcements(TOKEN, 9001);
    expect(found).toMatchObject({ ok: true, value: { complete: false } });
    expect(requests).toHaveLength(2);
  });

  test('a part that fails is a failure of the whole list', async () => {
    const { gate } = madeUpEdGate({
      threads: { 9001: many(150) },
      threadsInstead: (_, n) => (n === 1 ? TOO_MANY : undefined),
    });
    expect(await createEd(gate).announcements(TOKEN, 9001)).toEqual({
      ok: false,
      reason: 'tooMany',
    });
  });
});

describe('Ed’s text as HTML', () => {
  const html = (inside: string) =>
    toHtml(`<document version="2.0">${inside}</document>`);

  test.each([
    [
      '<paragraph>One <bold>two</bold><break/><italic>three</italic></paragraph>',
      '<p>One <b>two</b><br><i>three</i></p>',
    ],
    ['<heading level="1">Tides</heading>', '<h3>Tides</h3>'],
    [
      '<list style="number" start="3"><list-item><paragraph>c</paragraph></list-item></list>',
      '<ol start="3"><li><p>c</p></li></ol>',
    ],
    [
      '<list style="bullet"><list-item>a</list-item></list>',
      '<ul><li>a</li></ul>',
    ],
    [
      '<paragraph><link href="https://example.com/?a=1&amp;b=2">there</link></paragraph>',
      '<p><a href="https://example.com/?a=1&#38;b=2">there</a></p>',
    ],
    [
      '<figure><image src="https://static.au.edusercontent.com/files/x" alt="A boat" width="10" height="5"/></figure>',
      '<p><img src="https://static.au.edusercontent.com/files/x" alt="A boat" width="10" height="5"></p>',
    ],
    [
      '<callout type="warning">Mind the <code>tide</code></callout>',
      '<blockquote>Mind the <code>tide</code></blockquote>',
    ],
    [
      '<snippet language="py" runnable="true"><snippet-file id="code">if a &lt; b: pass</snippet-file></snippet>',
      '<pre>if a &#60; b: pass</pre>',
    ],
    [
      '<table><table-row><table-cell header="true" col-span="2">H</table-cell></table-row></table>',
      '<table><tr><th colspan="2">H</th></tr></table>',
    ],
  ])('%s', (ed, expected) => expect(html(ed)).toBe(expected));

  test('what cannot be shown is named, and an unknown part keeps its words', () => {
    expect(
      html('<file url="https://x" filename="tide &quot;1&quot;.pdf"/>'),
    ).toBe('<object type="file" title="tide &#34;1&#34;.pdf"></object>');
    expect(
      html(
        '<web-snippet><web-snippet-file language="js">alert(1)</web-snippet-file></web-snippet>',
      ),
    ).toBe('<object type="web" title=""></object>');
    expect(html('<hologram>Words</hologram>')).toBe(
      'Words<object type="other" title=""></object>',
    );
    expect(toHtml('no document')).toBe(
      '<object type="other" title=""></object>',
    );
    expect(toHtml('')).toBe('');
  });

  test('words that look like HTML stay words', () => {
    expect(
      html('<paragraph>&lt;img src=x onerror=alert(1)&gt;</paragraph>'),
    ).toBe('<p>&#60;img src=x onerror=alert(1)&#62;</p>');
    expect(html('<constructor>a</constructor>')).toContain('a<object');
  });
});
