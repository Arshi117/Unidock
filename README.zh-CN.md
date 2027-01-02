<p align="center"><img src="assets/icon/icon.svg" width="112" alt="Unidock 图标：三笔毛笔画成的帆船"></p>
<h1 align="center">Unidock（课坞）</h1>
<p align="center">把 Moodle 和 Ed 放在一起看。<br>给 Monash 学生用的浏览器扩展。</p>
<p align="center">
  <a href="README.md">English</a>（以英文版为准） ·
  <a href="#你能用它做什么">你能用它做什么</a> ·
  <a href="#安装前请先看">安装前请先看</a> ·
  <a href="docs/README.md">设计文档</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/readme/today-dark.webp">
    <img src="assets/readme/today-light.webp" width="860" alt="Today 页面：时间线上是未来 7 天要交的内容，旁边是未读公告、新成绩和新资料">
  </picture>
</p>

截止日期在 Moodle，课在 Ed，录播又在别的地方。Unidock 把它们放到一个页面上，让你一分钟内就知道要交什么、老师说了什么、接下来该学什么。

> [!NOTE]
> **Unidock 正在开发，还没有可以安装的版本。** 目前做好了五个页面，界面有英文和简体中文：“今天”（未来 7 天要交的内容和未读公告）、你在 Moodle 上的作业和测验截止日期、老师在 Moodle 和 Ed 上发的公告、整理科目的页面，以及设置（语言和时区）。两个网站的内容都会自己定时更新。本页写的其他内容都还是计划。图片是设计稿，里面的科目和成绩都是编的。

## 你能用它做什么

| 你想知道 | 在 Unidock 里 |
| --- | --- |
| **我要交什么？** | 这学期所有科目里有截止日期的作业、测验和 Ed 课，都在一个列表里。能看到哪些逾期了、哪些交了、哪些改了日期。 |
| **老师说了什么？** | Moodle 和 Ed 的老师公告合在一起，未读的会标出来。 |
| **这周学什么？** | 每门课一个页面，课件、阅读材料、录播和 Ed 课按周排好。 |
| **我学完了哪些？** | 每项内容只有一个“完成”标记，Moodle 或 Ed 上也有的就保持一致，还能看到每门课的进度。 |
| **我学得怎么样？** | 每个成绩，以及到目前为止的总分。Moodle 没写各部分占多少时，由你填一次。 |
| **那个东西在哪？** | 一个搜索框，搜科目、截止日期、资料、课文和公告。 |
| **去哪找帮助？** | 直达 Monash 自己的页面：延期申请、图书馆、IT、健康、经济支持。 |

交作业和答题仍然在 Moodle 和 Ed 上完成，点一下就能过去。

<p align="center"><img src="assets/readme/unit.webp" width="860" alt="科目页面：左边是各周，右边是本周的课件、课、录播和文件"></p>

## 用起来是什么样

- **就地阅读。** 课文和视频保持老师排的顺序，视频就在原处播放。
- **只有你能做标记。** Unidock 不会因为你打开了某项内容，就把它标成已读或完成。（只有第一次同步例外：一周前的公告默认已读，而且只在 Unidock 里。）Moodle 上有少数页面看过就算完成，Unidock 会标明，只在你打开时才读取。你点了标记，Moodle 或 Ed 上有对应标记的，也会一起标上。
- **不确定就直说。** 日期读不到，或者两个地方写的不一样，这一项仍会留在列表里，并提醒你去 Moodle 核对。旧的内容会一直标明是什么时候读到的。
- **不会悄悄漏掉。** Unidock 显示不了的内容，也会列出名字和原网站的链接。
- **白天浅色，晚上深色，** 界面有英文和简体中文。

<p align="center"><img src="assets/readme/lesson.webp" width="860" alt="在 Unidock 里打开的 Ed 课：左边是各页，右边是按原来顺序排列的文字和视频"></p>

## 工作方式

- 点一下图标，Unidock 就在一个标签页里打开。没有网站，也没有服务器。
- 它在你自己已登录的浏览器里读取你的 Moodle 和 Ed，浏览器开着时大约每 30 分钟读一次；Echo360 只在你打开某门课的视频时才读。
- 需要连接或续上登录时，它可能在后台打开 Ed 或 Echo360 的标签页，开几秒钟。Moodle 大约 4 小时没人用就会退出，这时 Unidock 会请你重新登录。密码和验证码只能由你自己在 Monash 的页面上输入。
- 读到的内容只存在你的电脑上，移除扩展就会一起删掉。

## 安装前请先看

目前还没有发布版本。有了以后，请先看这一段，因为用这种方式安装扩展时，浏览器不会弹出任何提醒。

- **它能访问什么。** Unidock 能以你的身份读取和改动下面这些网站，但它只会改一样东西：你自己点的“完成”和“已读”标记。

  | 网站 | 用来 |
  | --- | --- |
  | `learning.monash.edu` | 读 Moodle |
  | `edstem.org`，以及 `edusercontent.com` 下的 Ed 文件服务器 | 读 Ed 的课、公告和文件 |
  | `d25zr1xy094zys.cloudfront.net` | 只加载 Moodle 文字里的图片，以及你打开的、Moodle 存在那里的 PDF |
  | `echo360.net.au` | 看课程录播 |
  | `monash.au.panopto.com`、`www.youtube-nocookie.com` | 播放视频 |
  | `i.ytimg.com`、`s-cloudfront.cdn.au.panopto.com`、`content.echo360.net.au` | 只加载 YouTube、Panopto 和 Echo360 视频的截图。你还没按播放时截图就会显示，所以这些网站会知道你电脑的网络地址，以及这是哪个视频 |

- **请用你自己的电脑，** 不要用学校的电脑。如果和别人共用，请在浏览器里建一个你自己的个人资料（profile）：能打开这个个人资料的人，就能看到 Unidock 存下的内容。
- **它不是 Monash 或 Ed 做的，也没有得到它们的批准。** 它们的规定没有明确允许，所以要先拿到双方的书面答复才会发布。见[条款与隐私核查](docs/research/2026-12-19-terms-and-privacy.md)。
- **只从本仓库的 Releases 页面下载。**

## 安装步骤（计划）

需要：电脑上的 Chrome 或 Edge。

1. 在 Releases 页面下载 zip 文件，解压到一个你会一直保留的文件夹。
2. 在 Chrome 打开 `chrome://extensions`，在 Edge 打开 `edge://extensions`。
3. 打开“开发者模式”，之后要一直开着。
4. 点“加载已解压的扩展程序”（英文是 Load unpacked，不同浏览器的中文叫法略有不同），选中那个文件夹。
5. Unidock 的第一个页面会打开。它提示时，请在 Moodle 和 Ed 自己的页面上登录。

**更新。** Unidock 不会自动更新。下载新的 zip，替换同一个文件夹里的文件，再点扩展卡片上的重新加载按钮。已存的内容应该会保留，发布第一版时会再确认。

## 限制

- 只支持 Monash，只支持电脑上的 Chrome 和 Edge。手机、Safari 和 Firefox 都不行。
- 浏览器关着时，什么都不会读。
- 文件和视频不会存下来，要联网才能打开。截止日期、公告、课文和成绩可以离线看。
- 搜索不会搜文件里面的内容。
- 老师只在课上或文字里提到的截止日期，找不到。
- 考试日期（来自 Monash 考试时间表）和 Leganto 阅读清单是计划中的功能，还不保证。
- 还没验证：发送“完成”和“已读”标记，读取各部分成绩占多少，以及在 Edge 里后台读取和播放录播。在 Chrome 里，后台读取和播放录播在小测试中成功了。

## Unidock 绝不会做的事

- 不在 Moodle 或 Ed 上发帖、提交或答题。唯一会改动的是你自己点的“完成”和“已读”标记。
- 不索要、不存储、不截取你的密码或多重验证码。
- 不显示、不保存交际内容：学生的帖子和回复、聊天、私信、讨论区、课程成员名单。老师公告除外。
- 不会因为你打开了某项内容，就把它标为已读或已完成。Moodle 上有少数页面看过就算完成，那是 Moodle 自己的规则，Unidock 会在你打开前告诉你。

## 项目文档

到目前为止的所有决定都在 [docs/](docs/README.md) 里：Unidock 必须做什么、承诺什么、每个页面的样子，以及背后的调查。给编程 agent 的规则在 [AGENTS.md](AGENTS.md)。`python3 scripts/check.py` 用来检查这些文档和代码。

## 问题和建议

请提一个 [issue](https://github.com/Arshi117/Unidock/issues)。issue 是公开的，请不要写你的名字、科目和成绩。安全问题请改看 [SECURITY.md](SECURITY.md)。

## 非官方

Unidock 是独立的学生项目，与 Monash University、Moodle、Ed 无关，也未获得它们的认可或支持。提到它们的名字，只是为了说明 Unidock 读取哪些服务。

## 许可证

[MIT](LICENSE)
