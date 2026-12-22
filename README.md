# Interactive JS Lessons

A small series of single-file interactive JavaScript lessons you can open in a browser.

Built with Google Gemini. I directed the lessons and am sharing them so other beginners can try the same path I use when learning software development with real projects and AI.

X: [@xiaolinunlock](https://x.com/xiaolinunlock)

## Lessons

1. **[Lesson 1: Understanding Code & Output Commands](https://checoliu.github.io/interactive-js-lessons/lessons/01-understanding-code-and-output/)** — foundations, `console.log`, and tiny expressions
2. **[Lesson 2: Variables & Primitive Data Types](https://checoliu.github.io/interactive-js-lessons/lessons/02-variables-and-primitive-data-types/)** — variables and primitives, with vocab/flashcard-style examples
3. **[Lesson 3: Conditional Statements & Logical Decisions](https://checoliu.github.io/interactive-js-lessons/lessons/03-conditional-statements-and-logical-decisions/)** — `if / else`, `&&` / `||`, a Mistake Notebook saved in this browser on the published site, and a separate Lesson 2 Review
4. **[Lesson 4: Loops & Batch Repetition](https://checoliu.github.io/interactive-js-lessons/lessons/04-loops-and-batch-repetition/)** — `for` / `while`, `break` / `continue`, a Mistake Notebook saved in this browser on the published site, and a separate Lesson 2 Review
5. **[Lesson 5: Arrays & Batch List Management](https://checoliu.github.io/interactive-js-lessons/lessons/05-arrays-and-batch-list-management/)** — arrays, zero-based indexing, `.length`, `.push()`, `.pop()`, and `.includes()`, with a Mistake Notebook saved in this browser on the published site
6. **[Lesson 6: Function Encapsulation & Modular Reuse](https://checoliu.github.io/interactive-js-lessons/lessons/06-function-encapsulation-and-modular-reuse/)** — functions, parameters and arguments, `return` vs `console.log`, local scope, and arrow functions, with a Mistake Notebook saved in this browser on the published site
7. **[Lesson 7: Objects & Structured Data Modeling](https://checoliu.github.io/interactive-js-lessons/lessons/07-objects-and-structured-data-modeling/)** — objects, key-value pairs, dot and bracket notation, and arrays of objects, with a Mistake Notebook saved in this browser on the published site
8. **[Lesson 8: Higher-Order Array Methods & Data Pipelines](https://checoliu.github.io/interactive-js-lessons/lessons/08-higher-order-array-methods-and-data-pipelines/)** — `.filter()`, `.map()`, `.find()`, arrow functions, and chained data pipelines, with a Mistake Notebook saved in this browser on the published site
9. **[Lesson 9: JSON Data Conversion, Local Storage & try/catch Error Handling](https://checoliu.github.io/interactive-js-lessons/lessons/09-json-data-conversion-local-storage-and-try-catch/)** — `JSON.stringify()`, `JSON.parse()`, `localStorage`, and `try/catch`, with a Mistake Notebook saved in this browser on the published site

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
- **Lesson 4:** https://checoliu.github.io/interactive-js-lessons/lessons/04-loops-and-batch-repetition/
- **Lesson 5:** https://checoliu.github.io/interactive-js-lessons/lessons/05-arrays-and-batch-list-management/
- **Lesson 6:** https://checoliu.github.io/interactive-js-lessons/lessons/06-function-encapsulation-and-modular-reuse/
- **Lesson 7:** https://checoliu.github.io/interactive-js-lessons/lessons/07-objects-and-structured-data-modeling/
- **Lesson 8:** https://checoliu.github.io/interactive-js-lessons/lessons/08-higher-order-array-methods-and-data-pipelines/
- **Lesson 9:** https://checoliu.github.io/interactive-js-lessons/lessons/09-json-data-conversion-local-storage-and-try-catch/
- **Locally:** open a lesson's `index.html` in your browser (double-click or drag into a tab). A local static server also works if you prefer that.

## Honest notes

- **AI disclosure:** these lessons were made with Google Gemini. I shaped the content and am publishing them as a learning experiment, not as a polished curriculum product.
- **Ephemeral demo:** practice progress and exam answers stay in memory only. A refresh clears them on every host. Lessons do not save practice or exam progress in the browser or on a server, and they do not use sessionStorage, cookies, or IndexedDB. Lesson 2, Lesson 3, Lesson 4, Lesson 5, Lesson 6, and Lesson 7 can copy a Study Report Card to the clipboard only if you click the button — nothing is stored. Lesson 8 and Lesson 9 can copy a Learning Summary to the clipboard only if you click the button — nothing is stored. Lesson 3, Lesson 4, Lesson 5, Lesson 6, Lesson 7, Lesson 8, and Lesson 9 each have a Mistake Notebook that starts empty and lists only that visitor's exam misses for that lesson, which can be retried and marked done. On https://checoliu.github.io each notebook is saved in that browser only. Another device, another browser, a private window, or clearing site data starts empty. Nothing is synced to a server. On localhost, 127.0.0.1, a file open, and any other host, the notebook is not stored and a refresh clears it. Lesson 4 does not import Lesson 3 misses, Lesson 5 does not import earlier misses, Lesson 6 does not import earlier misses, Lesson 7 does not import earlier misses, Lesson 8 does not import earlier misses, and Lesson 9 does not import earlier misses. Lesson 9 practice runs `localStorage` exercises against an in-memory mock, so those sandbox writes never touch the browser's real storage. Lesson 2 Review, included in Lesson 3 and Lesson 4, is separate course material: 10 Lesson 2 questions shown to every visitor. It is not part of those notebooks, it is not counted as the visitor's mistakes, and it is not stored.
- **Page views:** anonymous event counts may be recorded for the author. Visitors do not see a counter or any entry point. Practice and exam progress is still not saved in the browser.
- **Tailwind CDN:** each page loads Tailwind from `cdn.tailwindcss.com`. Tailwind documents that Play CDN for development / prototyping, not production. Fine for a shareable lesson page; swap to a built CSS bundle if you harden it later.
- **Practice sandbox:** learner code runs with `new Function('console', code)`. That is enough for these beginner exercises. It is **not** a secure sandbox. Do not treat it as isolation for untrusted code.

## Feedback

Please open a [GitHub Issue](https://github.com/checoliu/interactive-js-lessons/issues).

No email for feedback — Issues only.

## License

[MIT](./LICENSE) © 2026 Leon Liu
