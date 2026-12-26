/** Every text of Unidock's own, in English and in 简体中文 (P-07, D-04). */

const en = {
  deadlines: 'Deadlines',
  syncNow: 'Sync now',
  updating: 'Updating…',
  lastUpdated: 'Last updated',
  neverUpdated:
    'Nothing has been read yet. Open Moodle with the link on this page, sign in, then come back here.',
  openMoodle: 'Open Moodle',
  otherMoodle:
    'Unidock reads this Moodle only. Signing in to Monash’s older one, lms.monash.edu, does not count.',
  monthsRead: 'Months read from Moodle’s calendar',
  noLongerListed: 'Moodle no longer lists this',
  check: 'Check the date on Moodle',
  checkWhy:
    'The date could not be read, or Moodle shows two different ones. If there are two, the earlier one counts here.',
  or: 'or',
  dateUnread: 'Date could not be read',
  coming: 'Coming up',
  past: 'Past, and Moodle does not show it as done',
  suggested: 'Suggested completion dates',
  suggestedWhy:
    'When your teacher expects these to be done. They are not deadlines, and nothing is late after them.',
  suggestedDate: 'Suggested completion date',
  noDate: 'No date set',
  closed: 'Not open to you on Moodle yet, so its date cannot be seen',
  done: 'Done',
  submitted: 'Submitted',
  attempted: 'Attempted',
  complete: 'Done on Moodle',
  completeUnsubmitted:
    'Moodle counts this as done, but shows no submission. Check it on Moodle if you still have to hand something in.',
  draft: 'Draft, not submitted',
  unreadOne: '1 item could not be read. Check it on Moodle:',
  unreadItems: '{n} items could not be read. Check them on Moodle:',
  unreadUnits: 'Some units could not be read completely. Check them on Moodle:',
  mayBeMore: 'there may be more that Unidock does not know',
  badgeUnknown:
    'What is due soon is not known right now. Open Unidock to see why.',
  badgeOne: '1 due in the next 7 days',
  badgeMany: '{n} due in the next 7 days',
  signedOut: 'Sign in to Moodle to update, then come back to this page.',
  notAllowed: 'Moodle did not allow this to be read.',
  changed:
    'Moodle can’t be read right now: its answer was incomplete or not in the form Unidock knows. Check your deadlines on Moodle.',
  unreachable:
    'Moodle can’t be reached right now. Unidock tries again by itself.',
  tooMany:
    'Moodle asked for fewer requests, so Unidock waits until the next update.',
  offline: 'Offline',
  showingFrom: 'Showing data from {time}.',
  otherAccount:
    'You are signed in to Moodle with a different account. The data saved here belongs to the other one, so it is hidden and nothing new was saved. It is back when that account is signed in and you come back here.',
  interrupted:
    'The update stopped because of a fault in Unidock. It tries again by itself; you can also press “Sync now”.',
  storeFailed:
    'The saved data on this computer cannot be opened. Close and open this page to try again.',
};

/** A text missing in one language does not pass the type check. */
export type Texts = Readonly<Record<keyof typeof en, string>>;

const zh: Texts = {
  deadlines: '截止日期',
  syncNow: '立即同步',
  updating: '正在更新…',
  lastUpdated: '上次更新',
  neverUpdated:
    '还没有读取任何内容。请用本页的链接打开 Moodle 并登录，再回到本页。',
  openMoodle: '打开 Moodle',
  otherMoodle:
    'Unidock 只读取这个 Moodle。登录 Monash 旧版的 lms.monash.edu 不算。',
  monthsRead: '已读取的 Moodle 日历月份',
  noLongerListed: 'Moodle 上已不再列出这一项',
  check: '请到 Moodle 核对日期',
  checkWhy:
    '日期没能读出来，或者 Moodle 上有两个不同的日期。有两个时，这里以较早的为准。',
  or: '或',
  dateUnread: '日期没能读出来',
  coming: '即将到来',
  past: '日期已过，Moodle 没有显示已完成',
  suggested: '建议完成日期',
  suggestedWhy: '老师希望你在这天前完成。这不是截止日期，过了也不算逾期。',
  suggestedDate: '建议完成日期',
  noDate: '没有设置日期',
  closed: 'Moodle 上还没有对你开放，所以看不到日期',
  done: '已完成',
  submitted: '已提交',
  attempted: '已作答',
  complete: 'Moodle 上已完成',
  completeUnsubmitted:
    'Moodle 把这一项算作完成，但没有显示提交记录。如果你还需要交东西，请到 Moodle 上核对。',
  draft: '草稿，尚未提交',
  unreadOne: '有 1 项没能读出来，请到 Moodle 上核对：',
  unreadItems: '有 {n} 项没能读出来，请到 Moodle 上核对：',
  unreadUnits: '有些单元没能完整读出来，请到 Moodle 上核对：',
  mayBeMore: '可能还有 Unidock 不知道的内容',
  badgeUnknown: '现在不知道最近有什么要交。打开 Unidock 查看原因。',
  badgeOne: '未来 7 天内有 1 项截止',
  badgeMany: '未来 7 天内有 {n} 项截止',
  signedOut: '请登录 Moodle 以便更新，然后回到本页。',
  notAllowed: 'Moodle 不允许读取这些内容。',
  changed:
    '现在读不了 Moodle：它的回答不完整，或者不是 Unidock 认识的格式。请到 Moodle 上核对截止日期。',
  unreachable: '现在连接不上 Moodle。Unidock 会自动再试。',
  tooMany: 'Moodle 要求减少请求，所以 Unidock 等到下次更新再读。',
  offline: '离线',
  showingFrom: '显示的是 {time} 的数据。',
  otherAccount:
    '你在 Moodle 上登录的是另一个账号。这里保存的数据属于原来的账号，所以已隐藏，也没有保存新内容。重新登录原来的账号并回到本页后，数据会重新显示。',
  interrupted:
    'Unidock 出了故障，更新中断了。它会自动再试，你也可以按“立即同步”。',
  storeFailed: '无法打开这台电脑上已保存的数据。请关闭并重新打开本页再试。',
};

export const texts = { en, 'zh-CN': zh } satisfies Record<string, Texts>;

export type Language = keyof typeof texts;

/** Puts values in the places of a text that are marked with braces. */
export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));

/** What the browser shows when the pointer rests on Unidock's icon. */
export function badgeTitle(t: Texts, dueSoon: number | undefined): string {
  if (dueSoon === undefined) return `Unidock. ${t.badgeUnknown}`;
  // Nothing found is not claimed to be nothing due (P-20).
  if (dueSoon === 0) return 'Unidock';
  const text = dueSoon === 1 ? t.badgeOne : t.badgeMany;
  return `Unidock. ${fill(text, { n: dueSoon })}`;
}
