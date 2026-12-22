# Unidock

[简体中文](README.zh-CN.md)

One modern place to read your own university learning content: what is due, what your lecturers announced, your course materials, recordings and grades, without switching between Moodle and Ed.

**Status: design stage.** Requirements, product decisions and feasibility probes are done; there is no app code yet. See [docs/README.md](docs/README.md) for which document answers which question.

## How it will work

- A website plus a browser extension for Chrome and Edge on a computer.
- The extension reads your own Monash Moodle, Ed and exam timetable inside your own signed-in browser. Our servers never sign in to them.
- Your data stays on your device.

## What Unidock never does

- It never posts, submits or answers anything on Moodle or Ed. The only thing it changes there is your own "done" and "read" marks, when you press them.
- It never asks for, stores or captures your password or MFA code.
- It never shows or keeps social content: student threads and replies, chat, private messages, discussion forums or participant lists. Staff announcements are included.
- It never marks anything read or done just because you opened it.

## Not affiliated

Unidock is an independent student project. It is not made, endorsed or supported by Monash University, Moodle or Ed. Their names are used only to say which services Unidock reads.

## Security

See [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
