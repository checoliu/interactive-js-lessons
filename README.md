# Interactive JS Lessons

A small series of single-file interactive JavaScript lessons you can open in a browser.

Built with Google Gemini. I directed the lessons and am sharing them so other beginners can try the same path I use when learning software development with real projects and AI.

X: [@xiaolinunlock](https://x.com/xiaolinunlock)

## Lessons

1. **[Lesson 1: Understanding Code & Output Commands](https://checoliu.github.io/interactive-js-lessons/lessons/01-understanding-code-and-output/)** — foundations, `console.log`, and tiny expressions
2. **[Lesson 2: Variables & Primitive Data Types](https://checoliu.github.io/interactive-js-lessons/lessons/02-variables-and-primitive-data-types/)** — variables and primitives, with vocab/flashcard-style examples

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
- **Locally:** open a lesson's `index.html` in your browser (double-click or drag into a tab). A local static server also works if you prefer that. `npm run dev` serves the pages together with the page-view counter below.

## Honest notes

- **AI disclosure:** these lessons were made with Google Gemini. I shaped the content and am publishing them as a learning experiment, not as a polished curriculum product.
- **Ephemeral demo:** practice progress, exam answers, and missed-question lists stay in memory only. A refresh clears them. Lessons do not use localStorage, sessionStorage, cookies, or IndexedDB, and they do not save practice or exam progress on a server. Lesson 2's optional Study Report Card copies a score summary to the clipboard only if you click the button — nothing is stored.
- **Page views:** the GitHub Pages demo records anonymous event counts for me through a small counter hosted with this repo: page views, which section of a lesson was opened, which practice steps were entered and passed, and whether the exam and the whole lesson were finished. Visitors do not see a counter, a badge, or a dashboard link. The script does not send code, answers, names, or email. It does not identify a person, and it does not use cookies, localStorage, sessionStorage, or IndexedDB. A refresh still clears the learner's work and starts a new visit.
- **Tailwind CDN:** each page loads Tailwind from `cdn.tailwindcss.com`. Tailwind documents that Play CDN for development / prototyping, not production. Fine for a shareable lesson page; swap to a built CSS bundle if you harden it later.
- **Practice sandbox:** learner code runs with `new Function('console', code)`. That is enough for these beginner exercises. It is **not** a secure sandbox. Do not treat it as isolation for untrusted code.

## Page-view counter

The public lessons stay on GitHub Pages. `POST /api/collect` and the owner dashboard are a Vercel deployment of this same repository. The dashboard is at `/dashboard` on that deployment. It is not linked from the lesson pages.

Vercel KV (`@vercel/kv`) is no longer offered. Counts are stored in Upstash Redis, the Vercel Marketplace replacement: a REST key-value store, same idea as KV. Create a database from the Marketplace and set one of these pairs in the Vercel project. Do not commit the values.

- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`
- or `KV_REST_API_URL` and `KV_REST_API_TOKEN`, used only if the Upstash pair is unset

Also set `DASHBOARD_PASSWORD` to a long password. The names, with no secrets, are in `.env.example`.

After deploy:

1. Open `https://<your-project>.vercel.app/dashboard` and sign in. The page is in Chinese.
2. Set `COLLECT_ENDPOINT` in `assets/pageview.js` to `https://<your-project>.vercel.app/api/collect` and push, so GitHub Pages can reach the API.

Until that line is set, the script on GitHub Pages does not send anything. On localhost and on this project's `*.vercel.app` host, an empty `COLLECT_ENDPOINT` sends to same-origin `/api/collect`.

The dashboard shows total visits, visits for each page (home, lesson 1, lesson 2, and later lessons under `lessons/`), and a simple last-7-day and last-30-day trend. For each lesson it also shows a funnel: opened the lesson, entered practice, finished every practice step, started the exam, finished the exam, and finished the lesson in that same visit. Each practice step has an entered count and a passed count. An exam completion can add a non-identifying summary (how many were correct out of the total), not which options were chosen.

Days use China Standard Time (UTC+8). These are counts of events, not unique people. One visit is stitched together with an id that stays in page memory only; it is never written to browser storage, and a refresh starts another visit. Raw IP addresses are not stored or shown. Obvious bots are ignored, and the collect endpoint is rate-limited. Up to 50 distinct page paths are kept.

Event names sent to `POST /api/collect`: `page_view`, `section_view` (`lecture`, `practice`, or `exam`), `practice_step_open`, `practice_step_pass`, `practice_complete`, `exam_start`, `exam_complete`, and `lesson_complete`. `lesson_complete` is sent only after every practice step has passed and the exam is complete in that visit.

The lessons still set no cookies. The dashboard, on its own host, keeps the owner signed in with one httpOnly cookie. That cookie is not used for analytics or lesson progress.

Local preview keeps counts in memory when Redis is not configured. They disappear when the process stops:

```bash
npm install
npm test
npm run dev
```

Then open http://127.0.0.1:4173/ and http://127.0.0.1:4173/dashboard. If `DASHBOARD_PASSWORD` is unset, the dev server's password is `dev`.

`COLLECT_ALLOWED_ORIGINS` is an optional comma-separated list of extra browser origins allowed to post counts. GitHub Pages and localhost are already allowed.

## Feedback

Please open a [GitHub Issue](https://github.com/checoliu/interactive-js-lessons/issues).

No email for feedback — Issues only.

## License

[MIT](./LICENSE) © 2026 Leon Liu
