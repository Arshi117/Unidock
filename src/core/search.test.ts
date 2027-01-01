import { expect, test } from 'vitest';
import {
  around,
  hasHan,
  type Mark,
  marked,
  queryOf,
  termsIn,
  wordsOf,
} from './search';

const NONE = new Set<string>();
/** The marked words stand in brackets. */
const shown = (marks: readonly Mark[]) =>
  marks.map(({ text, isFound }) => (isFound ? `[${text}]` : text)).join('');

test('a text becomes its words, a line for each block', () => {
  expect(
    wordsOf(
      '<h2 title="a > b">Tides</h2><p>The <b>we</b>dge &amp; the\n sea&#x2019;s&nbsp;edge<br>&#128031;</p><ul><li>one<li>two</ul><table><tr><td>3</td><td>4</td></tr></table>',
    ),
  ).toBe('Tides\nThe wedge & the sea’s edge\n🐟\none\ntwo\n3 4');
});

test('what is never shown is no word of it, and a sign stays a sign', () => {
  expect(
    wordsOf(
      '<style>p { color: red }</style><!-- note <b> --><p>1 &lt; 2 &copy; &#0;</p><script>alert(1)</script>',
    ),
  ).toBe('1 < 2 &copy;');
});

test('words are cut the same way in a text and in what is typed', () => {
  expect(termsIn("The Café's ABC1001, week-10 (x<y)")).toEqual([
    'the',
    'cafes',
    'abc1001',
    '1001',
    'week',
    '10',
    'x',
    'y',
  ]);
  expect(queryOf("CAFÉ'S abc1001").words).toEqual(['cafes', 'abc1001']);
  expect(queryOf(' <( ').words).toEqual([]);
});

test('Chinese is found by its words and by each sign, also beside English', () => {
  const terms = termsIn('学习海岸生物学week3');
  for (const term of ['海岸', '海', '物', 'week3', '3'])
    expect(terms).toContain(term);
  expect(queryOf('海岸').han).toEqual(['海岸']);
  expect(hasHan(queryOf('岸生'), '海岸生物学')).toBe(true);
  // Both signs are there, but not beside each other.
  expect(hasHan(queryOf('海学'), '海岸生物学')).toBe(
    queryOf('海学').han.length > 1,
  );
});

test('one wrong sign is forgiven only when nothing else was found', () => {
  expect(hasHan(queryOf('河口演度', true), '测量河口盐度')).toBe(true);
  expect(hasHan(queryOf('河口演渡', true), '测量河口盐度')).toBe(false);
  // Of two signs, one is too much to forgive.
  expect(hasHan(queryOf('海暗', true), '海岸')).toBe(false);
});

test('what was typed is marked where it stands, and nothing else is changed', () => {
  const mark = (text: string, typed: string, terms = NONE, isLoose = false) =>
    shown(marked(text, queryOf(typed, isLoose), terms));
  expect(mark('The tide and Tidelands', 'tide')).toBe(
    'The [tide] and [Tide]lands',
  );
  expect(mark('ABC1001 is it', '1001')).toBe('ABC[1001] is it');
  expect(mark('海岸和海', '海')).toBe('[海]岸和[海]');
  expect(mark('测量河口盐度', '河口演度', NONE, true)).toBe('测量[河口盐度]');
  expect(mark('a <b> (c)', '<(')).toBe('a <b> (c)');
  expect(mark('The estuary', 'estaury', new Set(['estuary']), true)).toBe(
    'The [estuary]',
  );
  // With its accent it is longer than what it is found by.
  expect(mark('cafe\u0301s', 'cafe')).toBe('[cafe\u0301s]');
});

test('a long text is cut around the first word that was found', () => {
  const text = `${'before '.repeat(30)}the wedge ${'after '.repeat(50)}`.trim();
  const line = shown(around(text, queryOf('wedge'), NONE));
  expect(line).toMatch(/^…before before .*the \[wedge\] after .*…$/);
  expect(line.length).toBeLessThan(130);
  expect(shown(around('the wedge', queryOf('wedge'), NONE))).toBe(
    'the [wedge]',
  );
  expect(shown(around(text, queryOf('nowhere'), NONE))).toMatch(/^before .*…$/);
});
