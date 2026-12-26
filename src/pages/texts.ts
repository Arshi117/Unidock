/** Every text of Unidock's own, in English and in 简体中文 (P-07, D-04). */

const en = {
  deadlines: 'Deadlines',
  syncNow: 'Sync now',
  updating: 'Updating…',
  lastUpdated: 'Last updated',
  neverUpdated:
    'Nothing has been read yet. Open Moodle with the link on this page, sign in, then come back and press “Sync now”.',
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
  partly:
    'The assignments or quizzes of these units could not all be read. Check them on Moodle',
  signedOut:
    'You are signed out of Moodle. Open it with the link on this page, sign in, then come back and press “Sync now”. What was saved stays here.',
  notAllowed:
    'Moodle did not allow this to be read. What was saved stays here.',
  changed:
    'Moodle’s answer was incomplete or not in the form Unidock knows, so nothing was changed here. Check your deadlines on Moodle.',
  unreachable:
    'Moodle can’t be reached right now. What was saved stays here. Try again later.',
  otherAccount:
    'You are signed in to Moodle with a different account. The data saved here belongs to the other one, so it is hidden and nothing new was saved. It is back when that account is signed in and you press “Sync now”.',
  interrupted:
    'The update stopped before it was finished. Press “Sync now” again.',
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
    '还没有读取任何内容。请用本页的链接打开 Moodle 并登录，再回来按“立即同步”。',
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
  partly: '这些单元的作业或测验没能全部读出来，请到 Moodle 上核对',
  signedOut:
    '你已退出 Moodle。请用本页的链接打开并登录，再回来按“立即同步”。已保存的内容仍在这里。',
  notAllowed: 'Moodle 不允许读取这些内容。已保存的内容仍在这里。',
  changed:
    'Moodle 的回答不完整，或者不是 Unidock 认识的格式，所以这里没有做任何改动。请到 Moodle 上核对截止日期。',
  unreachable: '现在连接不上 Moodle。已保存的内容仍在这里，请稍后再试。',
  otherAccount:
    '你在 Moodle 上登录的是另一个账号。这里保存的数据属于原来的账号，所以已隐藏，也没有保存新内容。重新登录原来的账号并按“立即同步”后，数据会重新显示。',
  interrupted: '更新在完成前中断了。请再按一次“立即同步”。',
  storeFailed: '无法打开这台电脑上已保存的数据。请关闭并重新打开本页再试。',
};

export const texts = { en, 'zh-CN': zh } satisfies Record<string, Texts>;

export type Language = keyof typeof texts;
