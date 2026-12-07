# Interactive JS Lessons

A small series of single-file interactive JavaScript lessons you can open in a browser.

Built with Google Gemini. I directed the lessons and am sharing them so other beginners can try the same path I use when learning software development with real projects and AI.

X: [@xiaolinunlock](https://x.com/xiaolinunlock)

## Lessons

1. **[Lesson 1: Understanding Code & Output Commands](https://checoliu.github.io/interactive-js-lessons/lessons/01-understanding-code-and-output/)** — foundations, `console.log`, and tiny expressions
2. **[Lesson 2: Variables & Primitive Data Types](https://checoliu.github.io/interactive-js-lessons/lessons/02-variables-and-primitive-data-types/)** — variables and primitives, with vocab/flashcard-style examples
3. **[Lesson 3: Conditional Statements & Logical Decisions](https://checoliu.github.io/interactive-js-lessons/lessons/03-conditional-statements-and-logical-decisions/)** — `if / else`, `&&` / `||`, an in-memory Mistake Notebook, and a separate Lesson 2 Review

Series landing page: https://checoliu.github.io/interactive-js-lessons/

## Who it's for

Absolute beginners who want a gentle first look at JavaScript without install, account, or framework setup.

## What's in each lesson

One HTML page with three tabs:

1. **Lecture**
2. **Practice** — four graded sandbox steps
3. **Exam** — 20 questions

Later lessons can land under `lessons/` the same way.

## Try it

- **Landing:** https://checoliu.github.io/interactive-js-lessons/
- **Lesson 1:** https://checoliu.github.io/interactive-js-lessons/lessons/01-understanding-code-and-output/
- **Lesson 2:** https://checoliu.github.io/interactive-js-lessons/lessons/02-variables-and-primitive-data-types/
- **Lesson 3:** https://checoliu.github.io/interactive-js-lessons/lessons/03-conditional-statements-and-logical-decisions/
- **Locally:** open a lesson's `index.html` in your browser (double-click or drag into a tab). A local static server also works if you prefer that.

## Honest notes

- **AI disclosure:** these lessons were made with Google Gemini. I shaped the content and am publishing them as a learning experiment, not as a polished curriculum product.
- **Ephemeral demo:** practice progress, exam answers, and missed-question lists stay in memory only. A refresh clears them. Lessons do not use localStorage, sessionStorage, cookies, or IndexedDB, and they do not save practice or exam progress on a server. Lesson 2 and Lesson 3 can copy a Study Report Card to the clipboard only if you click the button — nothing is stored. Lesson 3's Mistake Notebook starts empty. Misses from that visit's exam can be retried and marked done, and a refresh clears them. Lesson 2 Review is separate course material: 10 Lesson 2 questions shown to every visitor. It is not part of the notebook and is not counted as the visitor's mistakes. Neither the notebook nor any review interaction is stored in the browser.
- **Page views:** anonymous event counts may be recorded for the author. Visitors do not see a counter or any entry point. Practice and exam progress is still not saved in the browser.
- **Tailwind CDN:** each page loads Tailwind from `cdn.tailwindcss.com`. Tailwind documents that Play CDN for development / prototyping, not production. Fine for a shareable lesson page; swap to a built CSS bundle if you harden it later.
- **Practice sandbox:** learner code runs with `new Function('console', code)`. That is enough for these beginner exercises. It is **not** a secure sandbox. Do not treat it as isolation for untrusted code.

## Feedback

Please open a [GitHub Issue](https://github.com/checoliu/interactive-js-lessons/issues).

No email for feedback — Issues only.

## License

[MIT](./LICENSE) © 2026 Leon Liu
