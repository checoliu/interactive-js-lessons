# Interactive JS Lessons

A small series of single-file interactive JavaScript lessons you can open in a browser.

**Lesson 1** is live: [Understanding Code & Output Commands](https://checoliu.github.io/interactive-js-lessons/lessons/01-understanding-code-and-output/)

Built with Google Gemini. I directed the lesson and am sharing it so other beginners can try the same path I use when learning software development with real projects and AI.

X: [@xiaolinunlock](https://x.com/xiaolinunlock)

## Who it's for

Absolute beginners who want a gentle first look at:

- what code is doing line by line
- `console.log` and basic output
- writing tiny snippets and checking answers

No install, no account, no framework setup.

## What's in Lesson 1

One HTML page with three tabs:

1. **Lecture** — foundations, a line-by-line code walkthrough, and syntax rules
2. **Practice** — four graded sandbox steps (change welcome text, write `console.log` from scratch, compute `365 * 24`, add a comment and a motto)
3. **Exam** — 20 questions

Later lessons can land under `lessons/` the same way.

## Try it

- **Live demo:** https://checoliu.github.io/interactive-js-lessons/lessons/01-understanding-code-and-output/
- **Locally:** open `lessons/01-understanding-code-and-output/index.html` in your browser (double-click or drag into a tab). A local static server also works if you prefer that.

## Honest notes

- **AI disclosure:** this lesson was made with Google Gemini. I shaped the content and am publishing it as a learning experiment, not as a polished curriculum product.
- **Tailwind CDN:** the page loads Tailwind from `cdn.tailwindcss.com`. Tailwind documents that Play CDN for development / prototyping, not production. Fine for a shareable lesson page; swap to a built CSS bundle if you harden it later.
- **Ephemeral demo:** practice progress, exam answers, and missed-question lists stay in memory only. A refresh clears everything. Nothing is saved to localStorage, cookies, or a server.
- **Practice sandbox:** learner code runs with `new Function('console', code)`. That is enough for these beginner exercises. It is **not** a secure sandbox. Do not treat it as isolation for untrusted code.

## Feedback

Please open a [GitHub Issue](https://github.com/checoliu/interactive-js-lessons/issues).

No email for feedback — Issues only.

## License

[MIT](./LICENSE) © 2026 Leon Liu
