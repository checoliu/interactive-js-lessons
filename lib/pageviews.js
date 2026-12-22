import { createHash } from "node:crypto";

export const PAGE_BASE = "/interactive-js-lessons";
export const MAX_PATHS = 50;
export const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

const LESSON_PATH = /^\/lessons\/\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\/$/;

const LESSON_TITLES = {
  "01-understanding-code-and-output": "Understanding Code & Output Commands",
  "02-variables-and-primitive-data-types": "Variables & Primitive Data Types",
};

export const KNOWN_PATHS = [
  "/",
  "/lessons/01-understanding-code-and-output/",
  "/lessons/02-variables-and-primitive-data-types/",
];

export const COURSE_LESSONS = [
  "/lessons/01-understanding-code-and-output/",
  "/lessons/02-variables-and-primitive-data-types/",
  "/lessons/03-conditional-statements-and-logical-decisions/",
  "/lessons/04-loops-and-batch-repetition/",
  "/lessons/05-arrays-and-batch-list-management/",
  "/lessons/06-function-encapsulation-and-modular-reuse/",
  "/lessons/07-objects-and-structured-data-modeling/",
  "/lessons/08-higher-order-array-methods-and-data-pipelines/",
  "/lessons/09-json-data-conversion-local-storage-and-try-catch/",
];

const CRAWLER_UA =
  /bot|crawler|spider|slurp|facebookexternalhit|embedly|quora link preview|applebot|bingbot|duckduckbot|baiduspider|yandexbot|semrush|ahrefs|petalbot|bytespider|gptbot|claudebot|amazonbot|headless|phantomjs|selenium|puppeteer|playwright|lighthouse|pingdom|uptimerobot|curl\/|wget\/|python-requests|go-http-client|scrapy|axios\/|node-fetch/i;

const PREVIEW_UA = /whatsapp|telegrambot|slackbot-linkexpanding|pinterest\/|skypeuripreview/i;

export function shanghaiDate(now = new Date()) {
  return new Date(now.getTime() + SHANGHAI_OFFSET_MS).toISOString().slice(0, 10);
}

export function recentDays(count, now = new Date()) {
  const end = shanghaiDate(now);
  const [year, month, day] = end.split("-").map(Number);
  const endUtc = Date.UTC(year, month - 1, day);
  const days = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    days.push(new Date(endUtc - i * 86400000).toISOString().slice(0, 10));
  }
  return days;
}

export function formatMonthDay(iso) {
  const [, month, day] = iso.split("-").map(Number);
  return `${month}/${day}`;
}

export function formatChineseDate(iso) {
  const [, month, day] = iso.split("-").map(Number);
  return `${month}月${day}日`;
}

export function normalizePath(input) {
  if (typeof input !== "string") return null;
  let path = input.trim();
  if (!path || path.length > 200) return null;
  if (/[?#\\\u0000]/.test(path)) return null;
  try {
    path = decodeURIComponent(path);
  } catch {
    return null;
  }
  if (/[?#%\\\u0000]/.test(path) || path.includes("..")) return null;
  if (!path.startsWith("/")) return null;
  path = path.replace(/\/+/g, "/").toLowerCase();
  if (path === PAGE_BASE) path = "/";
  else if (path.startsWith(`${PAGE_BASE}/`)) path = path.slice(PAGE_BASE.length) || "/";
  if (path.endsWith("/index.html")) path = path.slice(0, -"index.html".length) || "/";
  if (!path.startsWith("/")) path = `/${path}`;
  if (path !== "/" && !path.endsWith("/")) path += "/";
  if (path.length > 80) return null;
  if (path === "/") return "/";
  if (LESSON_PATH.test(path)) return path;
  return null;
}

function titleFromSlug(slug) {
  const small = new Set(["and", "or", "of", "the", "a", "to", "in", "on"]);
  return slug
    .replace(/^\d{2}-/, "")
    .split("-")
    .filter(Boolean)
    .map((word, index) => {
      if (index > 0 && small.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

export function describePath(path) {
  if (path === "/") return { path, label: "首页", detail: "" };
  const match = /^\/lessons\/(\d{2}-[a-z0-9-]+)\/$/.exec(path);
  if (!match) return { path, label: path, detail: "" };
  const slug = match[1];
  const number = Number(slug.slice(0, 2));
  return {
    path,
    label: `第 ${number} 课`,
    detail: LESSON_TITLES[slug] || titleFromSlug(slug),
  };
}

function pageRank(path) {
  if (path === "/") return [0, 0, path];
  const match = /^\/lessons\/(\d+)/.exec(path);
  if (match) return [1, Number(match[1]), path];
  return [2, 0, path];
}

export function listPages(totals) {
  const paths = new Set([...KNOWN_PATHS, ...Object.keys(totals)]);
  return [...paths]
    .map((path) => ({ ...describePath(path), visits: totals[path] || 0 }))
    .sort((a, b) => {
      const left = pageRank(a.path);
      const right = pageRank(b.path);
      return left[0] - right[0] || left[1] - right[1] || left[2].localeCompare(right[2]);
    });
}

export function sumCounts(map) {
  return Object.values(map).reduce((sum, value) => sum + value, 0);
}

export function seriesFor(byDay, days) {
  return days.map((date) => ({ date, visits: sumCounts(byDay[date] || {}) }));
}

export function buildStats({ totals = {}, byDay = {}, now = new Date() } = {}) {
  const last30Days = recentDays(30, now);
  const last7Days = last30Days.slice(-7);
  const cleanTotals = {};
  for (const [path, visits] of Object.entries(totals)) {
    const count = Number(visits);
    if (Number.isFinite(count) && count > 0) cleanTotals[path] = count;
  }
  return {
    total: sumCounts(cleanTotals),
    pages: listPages(cleanTotals),
    last7: seriesFor(byDay, last7Days),
    last30: seriesFor(byDay, last30Days),
  };
}

export function canAddPath(totals, path) {
  if (totals[path]) return true;
  return Object.keys(totals).length < MAX_PATHS;
}

export function isAllowedOrigin(origin, env = process.env) {
  if (origin == null || origin === "") return true;
  if (origin === "null") return false;
  if (origin === "https://checoliu.github.io") return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(origin)) return true;
  const extra = String(env.COLLECT_ALLOWED_ORIGINS || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (extra.includes(origin)) return true;
  const hosts = [env.VERCEL_PROJECT_PRODUCTION_URL, env.VERCEL_URL]
    .map((host) => (typeof host === "string" ? host.trim() : ""))
    .filter(Boolean);
  return hosts.some((host) => origin === `https://${host}`);
}

export function corsHeaders(origin, env = process.env) {
  const headers = new Headers();
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Cache-Control", "no-store");
  headers.set("Referrer-Policy", "no-referrer");
  if (origin && isAllowedOrigin(origin, env) && origin !== "null") {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
    headers.set("Access-Control-Max-Age", "86400");
  }
  return headers;
}

export function isBot(request) {
  const purpose = `${request.headers.get("purpose") || ""} ${request.headers.get("sec-purpose") || ""}`.toLowerCase();
  if (purpose.includes("prefetch") || purpose.includes("prerender")) return true;
  const ua = (request.headers.get("user-agent") || "").trim();
  if (ua.length < 12) return true;
  if (CRAWLER_UA.test(ua)) return true;
  if (PREVIEW_UA.test(ua) && !/mozilla\/5\.0/i.test(ua)) return true;
  return false;
}

export function clientHash(request) {
  const forwarded = request.headers.get("x-forwarded-for") || "";
  const ip = forwarded.split(",")[0].trim() || request.headers.get("x-real-ip") || "";
  const ua = request.headers.get("user-agent") || "";
  return createHash("sha256").update(`${ip}\n${ua}`).digest("hex").slice(0, 32);
}

export function asCountMap(value) {
  if (!value || typeof value !== "object") return {};
  const counts = {};
  for (const [key, raw] of Object.entries(value)) {
    const count = Number(raw);
    if (Number.isFinite(count) && count > 0) counts[key] = count;
  }
  return counts;
}

const FUNNEL_EVENTS = new Set([
  "section_view",
  "practice_step_open",
  "practice_step_pass",
  "practice_complete",
  "exam_start",
  "exam_complete",
  "lesson_complete",
]);

const SECTIONS = new Set(["lecture", "practice", "exam"]);

export const KNOWN_STEP_COUNTS = {
  "/lessons/01-understanding-code-and-output/": 4,
  "/lessons/02-variables-and-primitive-data-types/": 4,
};

export function cleanSession(value) {
  if (typeof value !== "string") return "";
  const session = value.trim().toLowerCase();
  if (!/^[a-f0-9]{16,32}$/.test(session)) return "";
  return session;
}

export function parseCollect(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) || typeof data.path !== "string") {
    return { ok: false, status: 400 };
  }
  const path = normalizePath(data.path);
  if (!path) return { ok: false, ignore: true };
  const event = data.event == null ? "page_view" : data.event;
  if (event === "page_view") {
    return { ok: true, path, event, session: cleanSession(data.session) };
  }
  if (!FUNNEL_EVENTS.has(event) || path === "/") return { ok: false, ignore: true };
  const session = cleanSession(data.session);
  if (!session) return { ok: false, ignore: true };
  const parsed = { ok: true, path, event, session };
  if (event === "section_view") {
    if (!SECTIONS.has(data.section)) return { ok: false, ignore: true };
    parsed.section = data.section;
    return parsed;
  }
  if (event === "practice_step_open" || event === "practice_step_pass") {
    const step = Number(data.step);
    if (!Number.isInteger(step) || step < 1 || step > 30) return { ok: false, ignore: true };
    parsed.step = step;
    return parsed;
  }
  if (event === "exam_complete") {
    const correct = Number(data.correct);
    const total = Number(data.total);
    if (!Number.isInteger(correct) || !Number.isInteger(total)) return { ok: false, ignore: true };
    if (total < 1 || total > 200 || correct < 0 || correct > total) return { ok: false, ignore: true };
    parsed.correct = correct;
    parsed.total = total;
    return parsed;
  }
  return parsed;
}

export function dedupeKey(signal) {
  if (signal.event === "page_view") return "open";
  if (signal.event === "section_view") return `section:${signal.section}`;
  if (signal.event === "practice_step_open") return `step-open:${signal.step}`;
  if (signal.event === "practice_step_pass") return `step-pass:${signal.step}`;
  return signal.event;
}

function emptyFunnel() {
  return {
    open: 0,
    practice: 0,
    practiceDone: 0,
    examStart: 0,
    examDone: 0,
    lessonDone: 0,
    examCorrect: 0,
    examQuestions: 0,
    lecture: 0,
  };
}

export function funnelFromCounts(counts) {
  const row = emptyFunnel();
  row.open = counts.open || 0;
  row.practice = counts.practice || 0;
  row.practiceDone = counts.practice_done || 0;
  row.examStart = counts.exam_start || 0;
  row.examDone = counts.exam_done || 0;
  row.lessonDone = counts.lesson_done || 0;
  row.examCorrect = counts.exam_correct || 0;
  row.examQuestions = counts.exam_questions || 0;
  row.lecture = counts.lecture || 0;
  return row;
}

export function stepsFromCounts(counts) {
  const steps = {};
  for (const [key, value] of Object.entries(counts)) {
    const match = /^(o|p):(\d+)$/.exec(key);
    if (!match) continue;
    const step = Number(match[2]);
    steps[step] = steps[step] || { open: 0, pass: 0 };
    if (match[1] === "o") steps[step].open = value;
    else steps[step].pass = value;
  }
  return steps;
}

export function listFunnels({ funnels = {}, steps = {} } = {}) {
  const paths = new Set([
    ...KNOWN_PATHS.filter((path) => path !== "/"),
    ...Object.keys(funnels),
    ...Object.keys(steps),
  ]);
  return [...paths]
    .map((path) => {
      const counts = funnelFromCounts(funnels[path] || {});
      const stepMap = steps[path] || {};
      const numbered = Object.keys(stepMap)
        .map(Number)
        .filter((step) => step >= 1);
      const max = Math.max(KNOWN_STEP_COUNTS[path] || 0, ...numbered, 0);
      const stepRows = [];
      for (let step = 1; step <= max; step += 1) {
        const row = stepMap[step] || {};
        stepRows.push({ step, open: row.open || 0, pass: row.pass || 0 });
      }
      return { ...describePath(path), ...counts, steps: stepRows };
    })
    .sort((a, b) => {
      const left = /^\/lessons\/(\d+)/.exec(a.path);
      const right = /^\/lessons\/(\d+)/.exec(b.path);
      return (left ? Number(left[1]) : 99) - (right ? Number(right[1]) : 99);
    });
}
