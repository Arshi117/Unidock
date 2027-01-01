import { expect, test } from 'vitest';
import { SUPPORT } from './support';

const links = SUPPORT.flatMap(({ links }) => links);

test('there are 38 links in 8 groups, each on a site of Monash', () => {
  expect(SUPPORT.length).toBe(8);
  expect(links.length).toBe(38);
  for (const { url } of links) {
    const { protocol, host, username, search, hash } = new URL(url);
    expect(protocol).toBe('https:');
    expect(host).toMatch(/^(www|my|handbook)\.monash\.edu$/);
    // Nothing about the student goes with a press.
    expect([username, search, hash]).toEqual(['', '', '']);
  }
});

test('no address and no name stands there twice', () => {
  const all = (of: readonly string[]) => expect(new Set(of).size).toBe(38);
  all(links.map(({ url }) => url.replace(/\/$/, '')));
  all(links.map(({ name }) => name.en));
  all(links.map(({ name }) => name['zh-CN']));
});

test('only what Monash itself named is not translated', () => {
  expect(
    links.flatMap(({ name }) => (name.en === name['zh-CN'] ? name.en : [])),
  ).toEqual(['WES', 'Safer Community Unit', 'Monash Connect']);
});
