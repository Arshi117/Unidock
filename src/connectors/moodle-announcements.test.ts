import { describe, expect, test } from 'vitest';
import { read } from '../core/reading';
import {
  forumPage,
  forumsPage,
  type MadeUpForum,
  type MadeUpPost,
  postsAnswer,
} from './moodle.fixture';
import {
  type ForumEntry,
  findForum,
  readForumPage,
  readPost,
} from './moodle-announcements';

const NEWS: MadeUpForum = { unitId: 101, id: 51, cmid: 501 };
const TALK: MadeUpForum = {
  ...NEWS,
  id: 52,
  cmid: 502,
  name: 'Student talk',
  kind: 'general',
  forced: false,
};
const entry = (forum: MadeUpForum): ForumEntry => ({
  cmid: forum.cmid,
  name: forum.name ?? 'Announcements',
  section: forum.section ?? 0,
  isTracked: forum.completion !== undefined,
});
const LIST = '/mod/forum/index.php?id=101';

describe('which forum holds the announcements', () => {
  test.each<[string, MadeUpForum[], object]>([
    ['the only one', [NEWS], { at: 'forum', id: 51, tracked: true }],
    ['beside a talk', [TALK, NEWS], { at: 'forum', id: 51, tracked: true }],
    [
      'further down, where only it is called general',
      [
        { ...NEWS, section: 3, forced: false },
        { ...TALK, forced: true },
      ],
      { at: 'forum', id: 51, tracked: true },
    ],
    [
      'without a read state',
      [{ ...NEWS, tracked: false }],
      { at: 'forum', id: 51, tracked: false },
    ],
    [
      'ticked when viewed, so not opened',
      [{ ...NEWS, name: 'Unit &amp; news', completion: 0 }],
      {
        at: 'elsewhere',
        name: 'Unit & news',
        path: '/mod/forum/view.php?id=501',
      },
    ],
    [
      'two that look the same',
      [NEWS, { ...TALK, forced: true }],
      { at: 'elsewhere', path: LIST },
    ],
    ['none with the signs', [TALK], { at: 'elsewhere', path: LIST }],
    ['only talks further down', [{ ...TALK, section: 2 }], { at: 'nowhere' }],
    [
      'none listed for this student',
      [{ ...NEWS, unlisted: true }],
      { at: 'elsewhere', path: LIST },
    ],
  ])('%s', (_, forums, expected) => {
    const html = forumsPage(forums);
    const entries = forums.map((forum) => ({
      ...entry(forum),
      name: entry(forum).name.replace('&amp;', '&'),
    }));
    expect(findForum(html, 101, entries)).toEqual(read(expected));
  });

  test.each<[string, string]>([
    ['another page', '<html><body>Welcome</body></html>'],
    ['nothing', ''],
    [
      'another language',
      forumsPage([NEWS]).replace('<th>Forum</th>', '<th>Foro</th>'),
    ],
    [
      'another kind of link',
      forumsPage([NEWS]).replaceAll('view.php?f', 'x?f'),
    ],
    ['a cell missing', forumsPage([NEWS]).replace('<td>Yes</td>', '')],
  ])('an altered page is told apart: %s', (_, html) => {
    expect(findForum(html, 101, [entry(NEWS)])).toEqual({
      ok: false,
      reason: 'changed',
    });
  });

  test('a forum that the unit does not name is not guessed', () => {
    expect(findForum(forumsPage([NEWS]), 101, [entry(TALK)])).toMatchObject({
      ok: false,
    });
    // Beside one that is known, it does not stop the reading.
    expect(findForum(forumsPage([NEWS, TALK]), 101, [entry(TALK)])).toEqual(
      read({ at: 'elsewhere', path: LIST }),
    );
    expect(
      findForum(forumsPage([NEWS, TALK]), 101, [entry(NEWS)]),
    ).toMatchObject({ value: { at: 'forum', id: 51 } });
  });
});

const post = (id: number, more: Partial<MadeUpPost> = {}): MadeUpPost => ({
  id,
  created: 1_793_000_000 + id,
  ...more,
});
const FORUM = { id: 51, tracked: true };
const posts = (n: number) => Array.from({ length: n }, (_, i) => post(i + 1));

describe('the list of announcements', () => {
  const page = (more: Partial<MadeUpForum>, pageNumber = 0) =>
    readForumPage(
      forumPage({ ...NEWS, ...more }, { pageNumber }),
      FORUM,
      pageNumber,
    );

  test('has a line for each, which changes with title, time and read state', () => {
    const line = (more: Partial<MadeUpPost>) => {
      const found = page({ posts: [post(1, more)] });
      return found.ok && found.value !== 'otherKind' && found.value.lines[0];
    };
    const plain = line({});
    expect(plain).toMatchObject({ id: 1 });
    expect(line({})).toEqual(plain);
    for (const more of [
      { title: 'Other' },
      { modified: 1_793_000_100 },
      { unread: true },
    ])
      expect(line(more)).not.toEqual(plain);
  });

  test('goes on to the next page until the last', () => {
    const long = { posts: posts(250) };
    expect([0, 1, 2].map((n) => page(long, n))).toMatchObject([
      { value: { more: true } },
      { value: { more: true } },
      { value: { more: false } },
    ]);
  });

  test('of a forum of another kind gives nothing', () => {
    for (const kind of ['general', 'social', 'blog', 'single', 'qanda'])
      expect(page({ kind, posts: posts(3) })).toEqual(read('otherKind'));
  });

  test('an empty one is told apart from an altered one', () => {
    expect(page({})).toEqual(read({ lines: [], more: false }));
    const html = forumPage({ ...NEWS, posts: posts(2) });
    for (const altered of [
      '',
      '<html><body>Welcome</body></html>',
      html.replace('forumtype-news', ''),
      html.replaceAll('data-discussionid', 'data-other'),
      html.replaceAll('data-timestamp', 'data-other'),
      html.replaceAll('discuss.php', 'other.php'),
      html.replaceAll('data-forumid="51"', 'data-forumid="52"'),
    ])
      expect(readForumPage(altered, FORUM, 0)).toEqual({
        ok: false,
        reason: 'changed',
      });
  });
});

describe('the text of an announcement', () => {
  const LINE = { id: 1, line: 'line' };
  const text = (answer: unknown, tracked = true) =>
    readPost(read(answer), 101, LINE, tracked);

  test('comes with its times and read state, without names', () => {
    const found = text(
      postsAnswer(post(1, { title: 'Tea &amp; tides', unread: true })),
    );
    expect(found).toEqual(
      read({
        id: 'moodle:1',
        unit: 'moodle:101',
        title: 'Tea & tides',
        html: '<p>Made up.</p>',
        postedAt: 1_793_000_001_000,
        changedAt: 1_793_000_001_000,
        link: 'https://learning.monash.edu/mod/forum/discuss.php?d=1',
        line: 'line',
        read: false,
      }),
    );
  });

  test('names files and replies in a line, and keeps no word of a reply', () => {
    const found = text(
      postsAnswer(post(1, { files: ['a "b".pdf'], replies: 2 })),
    );
    expect(found).toMatchObject({
      value: {
        html: '<p>Made up.</p><object type="file" title="a &#34;b&#34;.pdf"></object><object type="other" title=""></object>',
      },
    });
    expect(JSON.stringify(found)).not.toContain('student');
  });

  test('says nothing about reading where Moodle keeps no state', () => {
    const answer = postsAnswer(post(1), false);
    expect(text(answer)).not.toHaveProperty('value.read');
    expect(text(postsAnswer(post(1)), false)).not.toHaveProperty('value.read');
  });

  test('an altered answer is told apart', () => {
    const [first] = postsAnswer(post(1)).posts;
    for (const answer of [
      undefined,
      {},
      { posts: [] },
      { posts: [{ ...first, message: null }] },
      { posts: [{ ...first, timecreated: 0 }] },
      { posts: [{ ...first, discussionid: 2 }] },
      { posts: [{ ...first, isdeleted: true }] },
      { posts: [{ ...first, hasparent: true }] },
      { posts: [first, first] },
    ])
      expect(text(answer)).toEqual({ ok: false, reason: 'changed' });
  });
});
