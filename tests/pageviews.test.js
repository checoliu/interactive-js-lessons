import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { clearSessionCookie, createSession, passwordsMatch, sessionCookie, verifySession } from "../lib/auth.js";
import { renderDashboard, renderLogin } from "../lib/dashboard-page.js";
import { handleCollect, handleCollectOptions, handleDashboard, plainNotFound } from "../lib/handlers.js";
import { DEV_DASHBOARD_PATH } from "../lib/owner-path.js";
import {
  buildStats,
  clientHash,
  describePath,
  isAllowedOrigin,
  isBot,
  normalizePath,
  recentDays,
  shanghaiDate,
} from "../lib/pageviews.js";
import { createMemoryStore, createRedisStore, redisCredentials } from "../lib/store.js";
import { start } from "../scripts/dev-server.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const PASSWORD = "test-password-should-be-long";
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

process.env.DASHBOARD_PASSWORD = PASSWORD;
delete process.env.VERCEL;
delete process.env.DASHBOARD_PATH;

function browserHeaders(extra = {}) {
  return {
    "user-agent": UA,
    origin: "https://checoliu.github.io",
    "content-type": "text/plain;charset=UTF-8",
    "x-forwarded-for": "203.0.113.10",
    ...extra,
  };
}

function collectRequest(path, headers = {}, body) {
  return new Request("http://127.0.0.1/api/collect", {
    method: "POST",
    headers: browserHeaders(headers),
    body: body ?? JSON.stringify({ path }),
  });
}

function createFakeRedis() {
  const strings = new Map();
  const hashes = new Map();
  const sets = new Map();
  const expiry = new Map();
  const keys = [];
  let now = 0;
  function alive(key) {
    const exp = expiry.get(key);
    if (exp != null && exp <= now) {
      strings.delete(key);
      hashes.delete(key);
      expiry.delete(key);
      return false;
    }
    return true;
  }
  const api = {
    keys,
    async incr(key) {
      keys.push(key);
      alive(key);
      const next = Number(strings.get(key) || 0) + 1;
      strings.set(key, next);
      return next;
    },
    async expire(key, seconds) {
      keys.push(`expire:${key}:${seconds}`);
      expiry.set(key, now + seconds * 1000);
      return 1;
    },
    async ttl(key) {
      if (!alive(key) || (!strings.has(key) && !hashes.has(key))) return -2;
      const exp = expiry.get(key);
      if (exp == null) return -1;
      return Math.ceil((exp - now) / 1000);
    },
    async hgetall(key) {
      if (!alive(key)) return null;
      const hash = hashes.get(key);
      return hash ? { ...hash } : null;
    },
    async set(key, value, opts = {}) {
      keys.push(key);
      if (opts.nx && alive(key) && (strings.has(key) || sets.has(key))) return null;
      strings.set(key, value);
      if (opts.ex) expiry.set(key, now + opts.ex * 1000);
      return "OK";
    },
    async sadd(key, member) {
      const set = sets.get(key) || new Set();
      set.add(member);
      sets.set(key, set);
      return 1;
    },
    async smembers(key) {
      return [...(sets.get(key) || [])];
    },
    async sismember(key, member) {
      return (sets.get(key) || new Set()).has(member) ? 1 : 0;
    },
    async scard(key) {
      return (sets.get(key) || new Set()).size;
    },
    async hincrby(key, field, by) {
      keys.push(key);
      alive(key);
      const hash = hashes.get(key) || {};
      hash[field] = String(Number(hash[field] || 0) + by);
      hashes.set(key, hash);
      return Number(hash[field]);
    },
    pipeline() {
      const ops = [];
      const pipe = {
        hincrby(key, field, by) {
          ops.push(() => api.hincrby(key, field, by));
          return pipe;
        },
        hgetall(key) {
          ops.push(() => api.hgetall(key));
          return pipe;
        },
        expire(key, seconds) {
          ops.push(() => api.expire(key, seconds));
          return pipe;
        },
        async exec() {
          const out = [];
          for (const op of ops) out.push(await op());
          return out;
        },
      };
      return pipe;
    },
  };
  return api;
}

describe("paths and labels", () => {
  it("normalizes public pages and drops everything else", () => {
    const cases = [
      ["/", "/"],
      ["/index.html", "/"],
      ["/interactive-js-lessons", "/"],
      ["/interactive-js-lessons/", "/"],
      ["/interactive-js-lessons/index.html", "/"],
      ["/lessons/01-understanding-code-and-output", "/lessons/01-understanding-code-and-output/"],
      ["/lessons/01-understanding-code-and-output/", "/lessons/01-understanding-code-and-output/"],
      ["/lessons/01-understanding-code-and-output/index.html", "/lessons/01-understanding-code-and-output/"],
      [
        "/interactive-js-lessons/lessons/02-variables-and-primitive-data-types/",
        "/lessons/02-variables-and-primitive-data-types/",
      ],
      ["/Lessons/02-Variables-And-Primitive-Data-Types/", "/lessons/02-variables-and-primitive-data-types/"],
      ["/lessons//01-understanding-code-and-output/", "/lessons/01-understanding-code-and-output/"],
      ["/lessons/03-arrays-and-loops/", "/lessons/03-arrays-and-loops/"],
      ["../etc/passwd", null],
      ["/lessons/../", null],
      ["/%2e%2e/lessons/01-understanding-code-and-output/", null],
      ["/lessons/01-understanding-code-and-output/?x=1", null],
      ["/assets/pageview.js", null],
      ["/dashboard", null],
      ["", null],
      ["https://evil.example/", null],
    ];
    for (const [input, expected] of cases) {
      assert.equal(normalizePath(input), expected, input);
    }
  });

  it("labels home, current lessons, and a future lesson", () => {
    assert.deepEqual(describePath("/"), { path: "/", label: "首页", detail: "" });
    assert.equal(describePath("/lessons/01-understanding-code-and-output/").label, "第 1 课");
    assert.equal(
      describePath("/lessons/01-understanding-code-and-output/").detail,
      "Understanding Code & Output Commands",
    );
    assert.equal(describePath("/lessons/02-variables-and-primitive-data-types/").label, "第 2 课");
    const future = describePath("/lessons/03-arrays-and-loops/");
    assert.equal(future.label, "第 3 课");
    assert.equal(future.detail, "Arrays and Loops");
  });

  it("groups days in China Standard Time and fills empty days", () => {
    const evening = new Date("2026-12-07T15:00:00.000Z");
    const afterMidnight = new Date("2026-12-07T16:30:00.000Z");
    assert.equal(shanghaiDate(evening), "2026-12-07");
    assert.equal(shanghaiDate(afterMidnight), "2026-12-08");
    const days = recentDays(7, evening);
    assert.deepEqual(days, [
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
      "2026-12-07",
    ]);
    const stats = buildStats({
      totals: { "/": 3, "/lessons/03-arrays-and-loops/": 2 },
      byDay: { "2026-12-07": { "/": 3 } },
      now: evening,
    });
    assert.equal(stats.total, 5);
    assert.deepEqual(
      stats.pages.map((page) => [page.label, page.visits]),
      [
        ["首页", 3],
        ["第 1 课", 0],
        ["第 2 课", 0],
        ["第 3 课", 2],
      ],
    );
    assert.equal(stats.last7.at(-1).date, "2026-12-07");
    assert.equal(stats.last7.at(-1).visits, 3);
    assert.equal(stats.last7[0].visits, 0);
    assert.equal(stats.last30.length, 30);
    assert.equal(stats.last30[0].date, "2026-11-08");
    assert.deepEqual(stats.last7, stats.last30.slice(-7));
  });
});

describe("privacy guards", () => {
  it("allows the public site and localhost, and not other websites", () => {
    assert.equal(isAllowedOrigin("https://checoliu.github.io"), true);
    assert.equal(isAllowedOrigin("http://127.0.0.1:4173"), true);
    assert.equal(isAllowedOrigin("http://localhost:3000"), true);
    assert.equal(isAllowedOrigin(null), true);
    assert.equal(isAllowedOrigin("null"), false);
    assert.equal(isAllowedOrigin("https://evil.example"), false);
    assert.equal(isAllowedOrigin("http://localhost.evil.com"), false);
    assert.equal(isAllowedOrigin("https://checoliu.github.io.evil.com"), false);
    assert.equal(
      isAllowedOrigin("https://preview-abc.vercel.app", { VERCEL_URL: "preview-abc.vercel.app" }),
      true,
    );
    assert.equal(isAllowedOrigin("https://other.vercel.app", { VERCEL_URL: "preview-abc.vercel.app" }), false);
    assert.equal(
      isAllowedOrigin("https://notes.example", { COLLECT_ALLOWED_ORIGINS: "https://notes.example, https://other.example" }),
      true,
    );
  });

  it("ignores obvious bots and keeps prefetch from counting", () => {
    const bot = new Request("http://127.0.0.1/", { headers: { "user-agent": "Mozilla/5.0 Googlebot/2.1" } });
    const browser = new Request("http://127.0.0.1/", { headers: { "user-agent": UA } });
    const prefetch = new Request("http://127.0.0.1/", { headers: { "user-agent": UA, purpose: "prefetch" } });
    const empty = new Request("http://127.0.0.1/");
    const whatsappBrowser = new Request("http://127.0.0.1/", {
      headers: { "user-agent": `${UA} WhatsApp/2.22.22` },
    });
    const whatsappPreview = new Request("http://127.0.0.1/", { headers: { "user-agent": "WhatsApp/2.23.20.0" } });
    assert.equal(isBot(bot), true);
    assert.equal(isBot(browser), false);
    assert.equal(isBot(prefetch), true);
    assert.equal(isBot(empty), true);
    assert.equal(isBot(whatsappBrowser), false);
    assert.equal(isBot(whatsappPreview), true);
  });

  it("hashes the client address instead of keeping the raw IP", () => {
    const request = new Request("http://127.0.0.1/", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1", "user-agent": UA },
    });
    const hash = clientHash(request);
    assert.match(hash, /^[a-f0-9]{32}$/);
    assert.equal(hash.includes("203.0.113.10"), false);
    assert.equal(hash, clientHash(request));
    const other = new Request("http://127.0.0.1/", {
      headers: { "x-forwarded-for": "203.0.113.11", "user-agent": UA },
    });
    assert.notEqual(hash, clientHash(other));
  });
});

describe("dashboard auth", () => {
  it("checks the password without echoing it", () => {
    assert.equal(passwordsMatch(PASSWORD, PASSWORD), true);
    assert.equal(passwordsMatch("nope", PASSWORD), false);
    assert.equal(passwordsMatch("", PASSWORD), false);
    assert.equal(passwordsMatch("x".repeat(201), PASSWORD), false);
  });

  it("signs a session cookie that is not the password", () => {
    const now = Date.UTC(2026, 11, 7);
    const token = createSession(PASSWORD, now);
    assert.equal(token.includes(PASSWORD), false);
    assert.equal(verifySession(token, PASSWORD, now + 1000), true);
    assert.equal(verifySession(token, "other-password", now + 1000), false);
    assert.equal(verifySession(`${token}x`, PASSWORD, now + 1000), false);
    assert.equal(verifySession(token, PASSWORD, now + 31 * 24 * 60 * 60 * 1000), false);
    const secure = sessionCookie(token, new Request("https://lessons.example/dev-owner"), "/dev-owner");
    assert.match(secure, /HttpOnly/);
    assert.match(secure, /SameSite=Lax/);
    assert.match(secure, /Secure/);
    assert.match(secure, /Path=\/dev-owner/);
    assert.equal(secure.includes(PASSWORD), false);
    const local = sessionCookie(token, new Request("http://127.0.0.1/dev-owner"), "/dev-owner");
    assert.equal(local.includes("Secure"), false);
    assert.match(clearSessionCookie(new Request("http://127.0.0.1/dev-owner"), "/dev-owner"), /Max-Age=0/);
  });
});

describe("collect and dashboard handlers", () => {
  it("counts a lesson view and ignores extra fields, bots, and other sites", async () => {
    const store = createMemoryStore();
    const ok = await handleCollect(
      collectRequest("/interactive-js-lessons/lessons/01-understanding-code-and-output/index.html", {}, JSON.stringify({
        path: "/interactive-js-lessons/lessons/01-understanding-code-and-output/index.html",
        practice: "secret answer",
        examScore: 20,
      })),
      { store, now: () => new Date("2026-12-07T16:30:00.000Z") },
    );
    assert.equal(ok.status, 204);
    assert.equal(await ok.text(), "");
    assert.equal(ok.headers.get("set-cookie"), null);
    assert.equal(ok.headers.get("access-control-allow-origin"), "https://checoliu.github.io");
    const snap = store.snapshot();
    assert.deepEqual(snap.totals, { "/lessons/01-understanding-code-and-output/": 1 });
    assert.equal(snap.days["2026-12-08"]["/lessons/01-understanding-code-and-output/"], 1);
    assert.equal(JSON.stringify(snap).includes("secret"), false);
    assert.equal(JSON.stringify(snap).includes("203.0.113.10"), false);

    const bot = await handleCollect(
      collectRequest("/", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }),
      { store },
    );
    assert.equal(bot.status, 204);
    assert.equal(store.snapshot().totals["/"], undefined);

    const foreign = await handleCollect(collectRequest("/", { origin: "https://evil.example" }), { store });
    assert.equal(foreign.status, 403);
    assert.equal(foreign.headers.get("access-control-allow-origin"), null);
    assert.equal(store.snapshot().totals["/"], undefined);
  });

  it("rate-limits repeated collects without storing the client address", async () => {
    let clock = 1_000_000;
    const store = createMemoryStore({ now: () => clock });
    const limits = { client: 2, clientWindow: 600, global: 100, globalWindow: 60 };
    const send = () => handleCollect(collectRequest("/"), { store, collectLimits: limits });
    assert.equal((await send()).status, 204);
    assert.equal((await send()).status, 204);
    assert.equal((await send()).status, 429);
    assert.equal(store.snapshot().totals["/"], 2);
    assert.equal(store.snapshot().limitIds.some((id) => id.includes("203.0.113.10")), false);
    clock += 601_000;
    assert.equal((await send()).status, 204);
  });

  it("stops counting new paths after fifty", async () => {
    const store = createMemoryStore();
    for (let i = 0; i < 50; i += 1) {
      const slug = String(i).padStart(2, "0");
      assert.equal(await store.record(`/lessons/${slug}-item/`, "2026-12-01"), true);
    }
    assert.equal(await store.record("/lessons/50-extra/", "2026-12-01"), false);
    assert.equal(await store.record("/lessons/00-item/", "2026-12-01"), true);
  });

  it("reads redis hashes without putting the IP in a key", async () => {
    const redis = createFakeRedis();
    const store = createRedisStore(redis);
    assert.equal(await store.record("/", "2026-12-07"), true);
    assert.equal(await store.record("/lessons/02-variables-and-primitive-data-types/", "2026-12-07"), true);
    const stats = await store.readStats(new Date("2026-12-07T12:00:00.000Z"));
    assert.equal(stats.total, 2);
    assert.equal(stats.pages.find((page) => page.label === "第 2 课").visits, 1);
    assert.equal(stats.last7.at(-1).visits, 2);
    assert.ok(redis.keys.includes("ijsl:total"));
    assert.ok(redis.keys.includes("ijsl:d:2026-12-07"));
    assert.ok(redis.keys.some((key) => key.startsWith("expire:ijsl:d:2026-12-07:")));
    const limited = await store.rateLimit("c:abc123", 1, 60);
    assert.equal(limited.allowed, true);
    assert.equal((await store.rateLimit("c:abc123", 1, 60)).allowed, false);
    assert.ok(redis.keys.includes("ijsl:rl:c:abc123"));
    assert.equal(redis.keys.some((key) => key.includes("203.0.113.10")), false);
  });

  it("serves a Chinese dashboard only after the password", async () => {
    const store = createMemoryStore();
    await store.record("/", "2026-12-07");
    await store.record("/lessons/01-understanding-code-and-output/", "2026-12-07");
    const locked = await handleDashboard(new Request("http://127.0.0.1/dev-owner"), { store, password: PASSWORD });
    assert.equal(locked.status, 200);
    const loginHtml = await locked.text();
    assert.match(loginHtml, /密码/);
    assert.equal(loginHtml.includes(PASSWORD), false);
    assert.doesNotMatch(loginHtml, /总访问/);

    const wrong = await handleDashboard(
      new Request("http://127.0.0.1/dev-owner", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": UA },
        body: "password=super-secret-attempt",
      }),
      { store, password: PASSWORD },
    );
    assert.equal(wrong.status, 401);
    const wrongHtml = await wrong.text();
    assert.match(wrongHtml, /密码不正确/);
    assert.equal(wrongHtml.includes("super-secret-attempt"), false);

    const signed = await handleDashboard(
      new Request("https://lessons.example/dev-owner", {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "user-agent": UA,
          "x-forwarded-for": "198.51.100.20",
        },
        body: `password=${encodeURIComponent(PASSWORD)}`,
      }),
      { store, password: PASSWORD, now: () => new Date("2026-12-07T12:00:00.000Z") },
    );
    assert.equal(signed.status, 303);
    assert.equal(signed.headers.get("location"), "/dev-owner");
    assert.match(signed.headers.get("x-robots-tag"), /noindex/);
    const cookie = signed.headers.get("set-cookie");
    assert.match(cookie, /HttpOnly/);
    assert.equal(cookie.includes(PASSWORD), false);

    const open = await handleDashboard(
      new Request("https://lessons.example/dev-owner", { headers: { cookie: cookie.split(";")[0] } }),
      { store, password: PASSWORD, now: () => new Date("2026-12-07T12:00:00.000Z") },
    );
    const html = await open.text();
    assert.match(html, /总访问/);
    assert.match(html, /首页/);
    assert.match(html, /第 1 课/);
    assert.match(html, /第 2 课/);
    assert.match(html, /Understanding Code &amp; Output Commands/);
    assert.match(html, /课程访问/);
    assert.match(html, /名词解释/);
    assert.match(html, /GitHub/);
    assert.equal(html.includes("198.51.100.20"), false);
    assert.equal(html.includes(PASSWORD), false);
    assert.doesNotMatch(html, /浏览器|城市|Chrome|Windows|macOS/);
  });

  it("locks the login form after repeated failures", async () => {
    const store = createMemoryStore();
    const send = (password) =>
      handleDashboard(
        new Request("http://127.0.0.1/dev-owner", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": UA },
          body: `password=${encodeURIComponent(password)}`,
        }),
        { store, password: PASSWORD, loginLimits: { client: 2, clientWindow: 900 } },
      );
    assert.equal((await send("nope")).status, 401);
    assert.equal((await send("still-no")).status, 401);
    const limited = await send(PASSWORD);
    assert.equal(limited.status, 429);
    assert.match(await limited.text(), /试得太频繁/);
  });

  it("escapes dashboard text", () => {
    const html = renderDashboard({
      total: 1284,
      pages: [{ path: "/", label: "<script>", detail: "a&b", visits: 1284 }],
      last7: [{ date: "2026-12-07", visits: 4 }],
      last30: [{ date: "2026-11-08", visits: 0 }, { date: "2026-12-07", visits: 4 }],
    }, "/dev-owner");
    assert.equal((html.match(/<script>/g) || []).length, 1);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /a&amp;b/);
    assert.match(html, /1,284/);
    assert.match(renderLogin(null, "/dev-owner"), /仅供站主查看/);
  });

  it("hides the owner window behind a secret path", async () => {
    const store = createMemoryStore();
    const secret = "/r/test-secret-path";
    const production = { VERCEL: "1", DASHBOARD_PASSWORD: PASSWORD };
    const missing = await handleDashboard(new Request("https://lessons.example/dashboard"), {
      store,
      env: production,
    });
    const missingHtml = await missing.text();
    assert.equal(missing.status, 404);
    assert.equal(missingHtml.includes("<form"), false);
    assert.equal(missingHtml.includes("password"), false);
    assert.equal(missingHtml.includes("密码"), false);
    assert.match(missing.headers.get("x-robots-tag"), /noindex, nofollow/);

    const slash = await handleDashboard(new Request("https://lessons.example/dashboard/"), {
      store,
      env: production,
    });
    assert.equal(slash.status, 404);

    const gated = await handleDashboard(new Request(`https://lessons.example/api/gate?p=${secret.slice(1)}`), {
      store,
      env: { ...production, DASHBOARD_PATH: secret },
    });
    assert.equal(gated.status, 200);
    const gatedHtml = await gated.text();
    assert.match(gatedHtml, /type="password"/);
    assert.match(gatedHtml, new RegExp(`action="${secret}"`));
    assert.match(gated.headers.get("x-robots-tag"), /noindex, nofollow/);

    const decoy = await handleDashboard(new Request("https://lessons.example/dashboard"), {
      store,
      env: { ...production, DASHBOARD_PATH: secret },
    });
    assert.equal(decoy.status, 404);
    assert.equal((await decoy.text()).includes("<form"), false);

    const direct = await plainNotFound();
    assert.equal(direct.status, 404);
    assert.equal(DEV_DASHBOARD_PATH.startsWith("/"), true);
  });

  it("answers the collect preflight for the public origin", async () => {
    const response = await handleCollectOptions(
      new Request("https://lessons.example/api/collect", {
        method: "OPTIONS",
        headers: { origin: "https://checoliu.github.io" },
      }),
    );
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), "https://checoliu.github.io");
    assert.match(response.headers.get("access-control-allow-methods"), /POST/);
  });

  it("counts a lesson funnel once per in-memory visit", async () => {
    const store = createMemoryStore();
    const session = "ab".repeat(8);
    const other = "cd".repeat(8);
    const path = "/lessons/01-understanding-code-and-output/";
    const send = (event, extra = {}, id = session) =>
      handleCollect(
        collectRequest(path, {}, JSON.stringify({ path, event, session: id, ...extra, code: "console.log(1)", answers: [1, 2] })),
        { store },
      );
    assert.equal((await send("page_view")).status, 204);
    assert.equal((await send("page_view")).status, 204);
    assert.equal((await send("section_view", { section: "practice" })).status, 204);
    assert.equal((await send("section_view", { section: "practice" })).status, 204);
    assert.equal((await send("practice_step_open", { step: 1 })).status, 204);
    assert.equal((await send("practice_step_open", { step: 1 })).status, 204);
    assert.equal((await send("practice_step_pass", { step: 1 })).status, 204);
    assert.equal((await send("practice_step_pass", { step: 2 })).status, 204);
    assert.equal((await send("practice_complete")).status, 204);
    assert.equal((await send("exam_start")).status, 204);
    assert.equal((await send("exam_complete", { correct: 16, total: 20 })).status, 204);
    assert.equal((await send("exam_complete", { correct: 1, total: 20 })).status, 204);
    assert.equal((await send("lesson_complete")).status, 204);
    assert.equal((await send("page_view", {}, other)).status, 204);
    assert.equal((await send("practice_step_open", { step: 1 }, other)).status, 204);

    const stats = await store.readStats(new Date("2026-12-07T12:00:00.000Z"));
    const lesson = stats.lessons.find((item) => item.path === path);
    assert.equal(lesson.open, 2);
    assert.equal(lesson.practice, 1);
    assert.equal(lesson.practiceDone, 1);
    assert.equal(lesson.examStart, 1);
    assert.equal(lesson.examDone, 1);
    assert.equal(lesson.lessonDone, 1);
    assert.equal(lesson.examCorrect, 16);
    assert.equal(lesson.steps[0].open, 2);
    assert.equal(lesson.steps[0].pass, 1);
    assert.equal(lesson.steps[1].pass, 1);
    assert.equal(stats.total, 3);
    const html = renderDashboard(stats, "/dev-owner");
    assert.match(html, /打开课程/);
    assert.match(html, /进入练习/);
    assert.match(html, /完成练习/);
    assert.match(html, /开始考试/);
    assert.match(html, /完成考试/);
    assert.match(html, /完成课程/);
    assert.match(html, /步骤 1/);
    assert.match(html, /平均答对 16 \/ 20/);
    assert.equal(html.includes(session), false);
    assert.equal(html.includes("console.log"), false);
    assert.equal(JSON.stringify(stats).includes(session), false);
    assert.equal((await send("exam_complete", { correct: 3, total: 2 })).status, 204);
    const again = await store.readStats(new Date("2026-12-07T12:00:00.000Z"));
    assert.equal(again.lessons.find((item) => item.path === path).examDone, 1);
  });

  it("selects Upstash credentials and falls back to the legacy KV names", () => {
    assert.equal(redisCredentials({}), null);
    assert.equal(redisCredentials({ UPSTASH_REDIS_REST_URL: " https://example.upstash.io " }), null);
    assert.deepEqual(
      redisCredentials({
        UPSTASH_REDIS_REST_URL: " https://upstash.example ",
        UPSTASH_REDIS_REST_TOKEN: " up-token ",
        KV_REST_API_URL: "https://kv.example",
        KV_REST_API_TOKEN: "kv-token",
      }),
      { url: "https://upstash.example", token: "up-token" },
    );
    assert.deepEqual(
      redisCredentials({ KV_REST_API_URL: "https://kv.example", KV_REST_API_TOKEN: "kv-token" }),
      { url: "https://kv.example", token: "kv-token" },
    );
  });
});

describe("public pages", () => {
  it("includes the hidden script and no other analytics", async () => {
    const pages = [
      ["index.html", "assets/pageview.js"],
      ["lessons/01-understanding-code-and-output/index.html", "../../assets/pageview.js"],
      ["lessons/02-variables-and-primitive-data-types/index.html", "../../assets/pageview.js"],
      ["lessons/03-conditional-statements-and-logical-decisions/index.html", "../../assets/pageview.js"],
      ["lessons/04-loops-and-batch-repetition/index.html", "../../assets/pageview.js"],
      ["lessons/07-objects-and-structured-data-modeling/index.html", "../../assets/pageview.js"],
      ["lessons/08-higher-order-array-methods-and-data-pipelines/index.html", "../../assets/pageview.js"],
      ["lessons/09-json-data-conversion-local-storage-and-try-catch/index.html", "../../assets/pageview.js"],
    ];
    for (const [file, src] of pages) {
      const html = await readFile(join(root, file), "utf8");
      const tags = html.match(new RegExp(`<script src="${src.replaceAll("/", "\\/")}" defer></script>`, "g"));
      assert.equal(tags?.length, 1, file);
      assert.equal(html.includes("/dashboard"), false, file);
      assert.equal(html.toLowerCase().includes("goatcounter"), false, file);
      assert.equal(html.includes("gc.zgo.at"), false, file);
      assert.equal(html.includes("sessionStorage"), false, file);
      assert.equal(html.includes("indexedDB"), false, file);
      assert.equal(/document\.cookie|openDatabase|cookieStore/i.test(html), false, file);
      if (file.startsWith("lessons/03-")) {
        assert.match(html, /ijsl_lesson3_notebook_v1/);
        assert.match(html, /hostname === "checoliu\.github\.io"/);
        assert.equal(html.includes("mentor_lesson3"), false, file);
      } else if (file.startsWith("lessons/04-")) {
        assert.match(html, /ijsl_lesson4_notebook_v1/);
        assert.match(html, /hostname === "checoliu\.github\.io"/);
        assert.equal(html.includes("mentor_lesson3"), false, file);
        assert.equal(html.includes("sd_mentor"), false, file);
        assert.equal(html.includes("seedMistakes"), false, file);
      } else if (file.startsWith("lessons/07-")) {
        assert.match(html, /ijsl_lesson7_notebook_v1/);
        assert.match(html, /hostname === 'checoliu\.github\.io'/);
        assert.equal(html.includes("safeStorage"), false, file);
        assert.equal(html.includes("js_lesson7_en_v1"), false, file);
      } else if (file.startsWith("lessons/08-")) {
        assert.match(html, /ijsl_lesson8_notebook_v1/);
        assert.match(html, /hostname === 'checoliu\.github\.io'/);
        assert.equal(html.includes("safeStorage"), false, file);
        assert.equal(html.includes("js_course_lesson8_en_v1"), false, file);
        assert.equal(html.includes("js_course_error_book_en_v1"), false, file);
      } else if (file.startsWith("lessons/09-")) {
        assert.match(html, /ijsl_lesson9_notebook_v1/);
        assert.match(html, /hostname === 'checoliu\.github\.io'/);
        assert.equal(html.includes("safeStorage"), false, file);
        assert.equal(html.includes("js_course_lesson9_en_v1"), false, file);
        assert.match(html, /new Function\('localStorage', 'console', 'window', 'globalThis'/);
      } else {
        assert.equal(html.includes("localStorage"), false, file);
      }
    }
    const script = await readFile(join(root, "assets/pageview.js"), "utf8");
    assert.ok(script.length < 6000);
    assert.match(script, /var COLLECT_ENDPOINT = "https:\/\/interactive-js-lessons\.vercel\.app\/api\/collect";/);
    assert.match(script, /github\.io/);
    assert.match(script, /localhost/);
    assert.match(script, /if \(!text\) return "";/);
    assert.match(script, /event: detail\.event/);
    assert.match(script, /credentials:\s*"omit"/);
    assert.match(script, /window\.ijslTrack = track/);
    assert.doesNotMatch(script, /localStorage|sessionStorage|indexedDB|document\.cookie|goatcounter|dashboard/i);
    const lessonOne = await readFile(join(root, "lessons/01-understanding-code-and-output/index.html"), "utf8");
    const lessonTwo = await readFile(join(root, "lessons/02-variables-and-primitive-data-types/index.html"), "utf8");
    assert.match(lessonOne, /practice_step_pass/);
    assert.match(lessonTwo, /exam_complete/);
    assert.equal(lessonOne.includes("localStorage"), false);
    assert.equal(lessonTwo.includes("sessionStorage"), false);
    const lessonThree = await readFile(
      join(root, "lessons/03-conditional-statements-and-logical-decisions/index.html"),
      "utf8",
    );
    assert.match(lessonThree, /exam_complete/);
    assert.match(lessonThree, /practice_step_pass/);
    assert.match(lessonThree, /practice_complete/);
    const lessonFour = await readFile(
      join(root, "lessons/04-loops-and-batch-repetition/index.html"),
      "utf8",
    );
    assert.match(lessonFour, /exam_complete/);
    assert.match(lessonFour, /practice_step_pass/);
    assert.match(lessonFour, /practice_complete/);
    assert.match(lessonFour, /section_view/);
    const readme = await readFile(join(root, "README.md"), "utf8");
    const config = await readFile(join(root, "vercel.json"), "utf8");
    const example = await readFile(join(root, ".env.example"), "utf8");
    for (const text of [readme, config, example, script]) {
      assert.equal(text.includes("/dashboard"), false);
      assert.equal(text.includes("vercel.app/dashboard"), false);
      assert.equal(text.includes("127.0.0.1:4173/dashboard"), false);
    }
  });

  it("keeps lesson 3 in memory, with practice starters on first entry", async () => {
    const html = await readFile(
      join(root, "lessons/03-conditional-statements-and-logical-decisions/index.html"),
      "utf8",
    );
    assert.equal(/sessionStorage|indexedDB|document\.cookie|openDatabase|cookieStore|safeStorage|mentor_lesson3/i.test(html), false);
    assert.equal((html.match(/localStorage/g) || []).length, 2);
    const loadFn = html.slice(html.indexOf("function loadSavedNotebook"), html.indexOf("function saveNotebook"));
    const saveFn = html.slice(html.indexOf("function saveNotebook"), html.indexOf("/* end-notebook-store */"));
    assert.ok(loadFn.indexOf("if (!persistNotebookEnabled()) return;") < loadFn.indexOf("localStorage.getItem"));
    assert.ok(saveFn.indexOf("if (!persistNotebookEnabled()) return;") < saveFn.indexOf("localStorage.setItem"));
    assert.match(html, /NOTEBOOK_STORAGE_KEY = "ijsl_lesson3_notebook_v1"/);
    assert.match(html, /Saved in this browser only/);
    assert.match(html, /A refresh clears it/);
    assert.doesNotMatch(html, /cloud sync|sign in|create an account/i);
    assert.match(html, /let practiceEditorReady = false/);
    assert.match(html, /if \(ed && practiceEditorReady\) state\.drafts\[state\.stepIdx\] = ed\.value/);
    assert.match(html, /drafts: practiceSteps\.map\(s => s\.init\)/);
    assert.match(html, /selectStep\(0\)/);
    assert.match(html, /let score = 65;/);
    assert.match(html, /const isReviewed = true;/);
    assert.match(html, /const score = 85;/);
    assert.match(html, /let score = 74;/);
    assert.equal(html.includes("defaultMistakes"), false);
    assert.match(html, /mistakes:\s*\[\]/);
    assert.doesNotMatch(html, /mistakes:\s*lesson2Review/);
    assert.match(html, /const lesson2Review = \[/);
    assert.equal(
      (html.match(/lesson: 'Lesson 2 · Q(?:3|7|9|10|11|13|15|17|19|20)'/g) || []).length,
      10,
    );
    assert.match(html, /id="view-review"/);
    assert.match(html, /id="btn-open-review"/);
    assert.match(html, /id="btn-close-review"/);
    const closeReviewFn = html.slice(html.indexOf("function closeReview"), html.indexOf("function renderReview"));
    assert.match(closeReviewFn, /opener\.focus\(\{ focusVisible: true \}\)/);
    assert.match(closeReviewFn, /getElementById\('btn-open-review'\)/);
    assert.match(html, /Course review/);
    assert.match(html, /not counted in To Master/);
    assert.match(html, /id="view-mistakes"/);
    assert.match(html, /id="fab-book"/);
    assert.match(html, /Mark as Mastered/);
    assert.match(html, /og-lesson-3\.png/);
    assert.match(html, /Lesson 3/);
    assert.doesNotMatch(html, /mailto:|bit\.ly|tinyurl|is\.gd|t\.co\//i);

    const drafts = ["let score = 65;\nif (score >= 80) {\n  console.log(\"Mastery Reached\");\n}"];
    let stepIdx = 0;
    let practiceEditorReady = false;
    const editor = { value: "" };
    if (editor && practiceEditorReady) drafts[stepIdx] = editor.value;
    stepIdx = 0;
    editor.value = drafts[stepIdx];
    practiceEditorReady = true;
    assert.match(editor.value, /let score = 65;/);
    assert.match(drafts[0], /let score = 65;/);
    editor.value = "let score = 88;";
    if (editor && practiceEditorReady) drafts[stepIdx] = editor.value;
    assert.match(drafts[0], /let score = 88;/);

    const home = await readFile(join(root, "index.html"), "utf8");
    assert.match(home, /lessons\/03-conditional-statements-and-logical-decisions\//);
    assert.match(home, /saved in this browser only/);
    const readme = await readFile(join(root, "README.md"), "utf8");
    assert.match(readme, /https:\/\/checoliu\.github\.io\/interactive-js-lessons\/lessons\/03-conditional-statements-and-logical-decisions\//);
    assert.match(readme, /https:\/\/github\.com\/checoliu\/interactive-js-lessons\/issues/);
    assert.match(readme, /saved in that browser only/);
    assert.match(readme, /localhost, 127\.0\.0\.1/);
    assert.doesNotMatch(readme, /Lessons do not use localStorage/);

    const store = html.slice(html.indexOf("/* notebook-store */"), html.indexOf("/* end-notebook-store */"));
    const quiz = [{ id: 1, tag: "= vs ===", q: "Check score", opts: ["A", "B", "C"], ans: 2, exp: "Use ===." }];
    const preview = runNotebookStore(store, { hostname: "localhost" });
    preview.state.mistakes = [{ uid: "L3_1", done: false }];
    preview.retryMap.L3_1 = 0;
    preview.saveNotebook();
    preview.loadSavedNotebook();
    assert.deepEqual(preview.storage.writes, []);
    assert.deepEqual(preview.storage.reads, []);
    assert.deepEqual(preview.state.drafts, ["let score = 65;"]);
    assert.deepEqual(preview.state.answers, {});

    for (const hostname of ["127.0.0.1", "", "checoliu.github.io.evil.com", "www.checoliu.github.io", "other.github.io"]) {
      const blocked = runNotebookStore(store, { hostname });
      assert.equal(blocked.notebookPersistsHere(hostname), false);
      blocked.saveNotebook();
      blocked.loadSavedNotebook();
      assert.deepEqual(blocked.storage.writes, []);
    }

    const published = runNotebookStore(store, { hostname: "checoliu.github.io", quiz });
    assert.equal(published.notebookPersistsHere("checoliu.github.io"), true);
    published.loadSavedNotebook();
    assert.deepEqual(published.state.mistakes, []);
    assert.deepEqual(published.storage.writes, []);
    published.state.mistakes = [{
      uid: "L3_1",
      lesson: "Lesson 3 · Q1",
      tag: quiz[0].tag,
      q: quiz[0].q,
      opts: quiz[0].opts,
      ans: quiz[0].ans,
      exp: quiz[0].exp,
      done: false,
    }];
    published.retryMap.L3_1 = 0;
    published.state.drafts = ["changed draft"];
    published.state.answers = { 1: 0 };
    published.state.passed = [true, false, false, false];
    published.saveNotebook();
    assert.deepEqual(Object.keys(published.storage.data), ["ijsl_lesson3_notebook_v1"]);
    const saved = JSON.parse(published.storage.data.ijsl_lesson3_notebook_v1);
    assert.deepEqual(saved, { items: [{ uid: "L3_1", done: false, retry: 0 }] });
    assert.equal(JSON.stringify(saved).includes("changed draft"), false);
    assert.equal(JSON.stringify(saved).includes("Lesson 2"), false);

    published.state.mistakes = [];
    published.retryMap = {};
    published.state.drafts = ["let score = 65;"];
    published.state.answers = {};
    published.state.passed = [false, false, false, false];
    published.loadSavedNotebook();
    assert.equal(published.state.mistakes.length, 1);
    assert.equal(published.state.mistakes[0].q, "Check score");
    assert.equal(published.state.mistakes[0].done, false);
    assert.equal(published.retryMap.L3_1, 0);
    assert.deepEqual(published.state.answers, {});
    assert.deepEqual(published.state.drafts, ["let score = 65;"]);
    assert.deepEqual(published.state.passed, [false, false, false, false]);

    published.state.mistakes[0].done = true;
    published.saveNotebook();
    published.state.mistakes = [];
    delete published.retryMap.L3_1;
    published.loadSavedNotebook();
    assert.equal(published.state.mistakes[0].done, true);
    assert.equal(published.retryMap.L3_1, 0);

    const poisoned = runNotebookStore(store, {
      hostname: "checoliu.github.io",
      quiz,
      raw: JSON.stringify({
        items: [
          { uid: "L2_3", done: false, q: "personal miss" },
          { uid: "L3_1", done: false, q: "tampered question", retry: 0 },
          { uid: "L3_99", done: false },
        ],
      }),
    });
    poisoned.loadSavedNotebook();
    assert.equal(poisoned.state.mistakes.length, 1);
    assert.equal(poisoned.state.mistakes[0].uid, "L3_1");
    assert.equal(poisoned.state.mistakes[0].q, "Check score");
    assert.equal(JSON.stringify(poisoned.state.mistakes).includes("personal miss"), false);

    for (const raw of [null, "", "not-json", "[]", "{}", "{\"mistakes\":[]}", "{\"items\":{}}"]) {
      const invalid = runNotebookStore(store, { hostname: "checoliu.github.io", quiz, raw });
      invalid.loadSavedNotebook();
      assert.deepEqual(invalid.state.mistakes, [], raw === null ? "missing" : String(raw));
    }
    const png = await readFile(join(root, "assets/og-lesson-3.png"));
    assert.equal(png.readUInt32BE(16), 1200);
    assert.equal(png.readUInt32BE(20), 630);
  });

  it("keeps lesson 4 in memory, and stores only this lesson's notebook on the published host", async () => {
    const html = await readFile(join(root, "lessons/04-loops-and-batch-repetition/index.html"), "utf8");
    assert.equal(
      /sessionStorage|indexedDB|document\.cookie|openDatabase|cookieStore|safeStorage|mentor_lesson3|sd_mentor|seedMistakes/i.test(html),
      false,
    );
    assert.equal((html.match(/localStorage/g) || []).length, 2);
    const loadFn = html.slice(html.indexOf("function loadSavedNotebook"), html.indexOf("function saveNotebook"));
    const saveFn = html.slice(html.indexOf("function saveNotebook"), html.indexOf("/* end-notebook-store */"));
    assert.ok(loadFn.indexOf("if (!persistNotebookEnabled()) return;") < loadFn.indexOf("localStorage.getItem"));
    assert.ok(saveFn.indexOf("if (!persistNotebookEnabled()) return;") < saveFn.indexOf("localStorage.setItem"));
    assert.match(html, /NOTEBOOK_STORAGE_KEY = "ijsl_lesson4_notebook_v1"/);
    assert.equal(html.includes("ijsl_lesson3_notebook_v1"), false);
    assert.match(html, /Saved in this browser only/);
    assert.match(html, /A refresh clears it/);
    assert.doesNotMatch(html, /cloud sync|sign in|create an account|Progress auto-saved/i);
    assert.match(html, /let practiceEditorReady = false/);
    assert.match(html, /if \(ed && practiceEditorReady\) state\.drafts\[state\.stepIdx\] = ed\.value/);
    assert.match(html, /drafts: practiceSteps\.map\(s => s\.init\)/);
    assert.match(html, /selectStep\(0\)/);
    assert.equal(html.includes("selectStep(state.stepIdx"), false);
    assert.match(html, /for \(let i = 1; i <= 5; i\+\+\)/);
    assert.match(html, /let total = 0;/);
    assert.match(html, /let words = 0;/);
    assert.match(html, /Skip already-mastered word #3/);
    assert.match(html, /mistakes:\s*\[\]/);
    assert.doesNotMatch(html, /mistakes:\s*lesson2Review/);
    assert.match(html, /const lesson2Review = \[/);
    assert.equal(
      (html.match(/lesson: 'Lesson 2 · Q(?:3|7|9|10|11|13|15|17|19|20)'/g) || []).length,
      10,
    );
    assert.match(html, /id="view-learn"/);
    assert.match(html, /id="view-practice"/);
    assert.match(html, /id="view-quiz"/);
    assert.match(html, /id="view-review"/);
    assert.match(html, /id="btn-open-review"/);
    assert.match(html, /id="btn-close-review"/);
    const closeReviewFn = html.slice(html.indexOf("function closeReview"), html.indexOf("function renderReview"));
    assert.match(closeReviewFn, /opener\.focus\(\{ focusVisible: true \}\)/);
    assert.match(closeReviewFn, /getElementById\('btn-open-review'\)/);
    assert.match(html, /Course review/);
    assert.match(html, /not counted in To Master/);
    assert.match(html, /id="view-mistakes"/);
    assert.match(html, /id="fab-book"/);
    assert.match(html, /Mark as Mastered/);
    assert.match(html, /og-lesson-4\.png/);
    assert.match(html, /Lesson 4/);
    assert.match(html, /practice_step_pass/);
    assert.match(html, /practice_complete/);
    assert.match(html, /exam_complete/);
    assert.doesNotMatch(html, /mailto:|bit\.ly|tinyurl|is\.gd|t\.co\//i);

    const drafts = ["// Write a for loop that runs i from 1 to 5 (inclusive) and prints i inside the braces\nfor (let i = 1; i <= 5; i++) {\n  \n}"];
    let stepIdx = 0;
    let practiceEditorReady = false;
    const editor = { value: "" };
    if (editor && practiceEditorReady) drafts[stepIdx] = editor.value;
    stepIdx = 0;
    editor.value = drafts[stepIdx];
    practiceEditorReady = true;
    assert.match(editor.value, /for \(let i = 1; i <= 5; i\+\+\)/);
    assert.match(drafts[0], /for \(let i = 1; i <= 5; i\+\+\)/);
    editor.value = "for (let i = 1; i <= 5; i++) { console.log(i); }";
    if (editor && practiceEditorReady) drafts[stepIdx] = editor.value;
    assert.match(drafts[0], /console\.log\(i\)/);

    const home = await readFile(join(root, "index.html"), "utf8");
    assert.match(home, /lessons\/04-loops-and-batch-repetition\//);
    assert.match(home, /lessons\/05-arrays-and-batch-list-management\//);
    assert.match(home, /lessons\/06-function-encapsulation-and-modular-reuse\//);
    assert.match(home, /lessons\/07-objects-and-structured-data-modeling\//);
    assert.match(home, /lessons\/08-higher-order-array-methods-and-data-pipelines\//);
    assert.match(home, /lessons\/09-json-data-conversion-local-storage-and-try-catch\//);
    assert.match(home, /assets\/og-lesson-9\.png/);
    assert.match(home, /saved in this browser only/);
    const readme = await readFile(join(root, "README.md"), "utf8");
    assert.match(readme, /https:\/\/checoliu\.github\.io\/interactive-js-lessons\/lessons\/04-loops-and-batch-repetition\//);
    assert.match(readme, /does not import Lesson 3 misses/);
    assert.match(readme, /saved in that browser only/);
    assert.match(readme, /localhost, 127\.0\.0\.1/);

    const store = html.slice(html.indexOf("/* notebook-store */"), html.indexOf("/* end-notebook-store */"));
    const quiz = [{ id: 1, tag: "for Three-Part Order", q: "Check the for header", opts: ["A", "B", "C"], ans: 2, exp: "Init, condition, step." }];
    const starter = ["for (let i = 1; i <= 5; i++) {\n  \n}"];
    const preview = runNotebookStore(store, { hostname: "localhost", drafts: starter });
    preview.state.mistakes = [{ uid: "L4_1", done: false }];
    preview.retryMap.L4_1 = 0;
    preview.saveNotebook();
    preview.loadSavedNotebook();
    assert.deepEqual(preview.storage.writes, []);
    assert.deepEqual(preview.storage.reads, []);
    assert.deepEqual(preview.state.drafts, starter);
    assert.deepEqual(preview.state.answers, {});

    for (const hostname of ["127.0.0.1", "", "checoliu.github.io.evil.com", "www.checoliu.github.io", "other.github.io", "interactive-js-lessons.vercel.app"]) {
      const blocked = runNotebookStore(store, { hostname, drafts: starter });
      assert.equal(blocked.notebookPersistsHere(hostname), false);
      blocked.saveNotebook();
      blocked.loadSavedNotebook();
      assert.deepEqual(blocked.storage.writes, []);
    }

    const published = runNotebookStore(store, { hostname: "checoliu.github.io", quiz, drafts: starter, storageKey: "ijsl_lesson4_notebook_v1" });
    assert.equal(published.notebookPersistsHere("checoliu.github.io"), true);
    published.loadSavedNotebook();
    assert.deepEqual(published.state.mistakes, []);
    assert.deepEqual(published.storage.writes, []);
    published.state.mistakes = [{
      uid: "L4_1",
      lesson: "Lesson 4 · Q1",
      tag: quiz[0].tag,
      q: quiz[0].q,
      opts: quiz[0].opts,
      ans: quiz[0].ans,
      exp: quiz[0].exp,
      done: false,
    }];
    published.retryMap.L4_1 = 0;
    published.state.drafts = ["changed draft"];
    published.state.answers = { 1: 0 };
    published.state.passed = [true, false, false, false];
    published.saveNotebook();
    assert.deepEqual(Object.keys(published.storage.data), ["ijsl_lesson4_notebook_v1"]);
    const saved = JSON.parse(published.storage.data.ijsl_lesson4_notebook_v1);
    assert.deepEqual(saved, { items: [{ uid: "L4_1", done: false, retry: 0 }] });
    assert.equal(JSON.stringify(saved).includes("changed draft"), false);
    assert.equal(JSON.stringify(saved).includes("Lesson 2"), false);
    assert.equal(JSON.stringify(saved).includes("Lesson 3"), false);

    published.state.mistakes = [];
    published.retryMap = {};
    published.state.drafts = starter.slice();
    published.state.answers = {};
    published.state.passed = [false, false, false, false];
    published.loadSavedNotebook();
    assert.equal(published.state.mistakes.length, 1);
    assert.equal(published.state.mistakes[0].q, "Check the for header");
    assert.equal(published.state.mistakes[0].done, false);
    assert.equal(published.retryMap.L4_1, 0);
    assert.deepEqual(published.state.answers, {});
    assert.deepEqual(published.state.drafts, starter);
    assert.deepEqual(published.state.passed, [false, false, false, false]);

    published.state.mistakes[0].done = true;
    published.saveNotebook();
    published.state.mistakes = [];
    delete published.retryMap.L4_1;
    published.loadSavedNotebook();
    assert.equal(published.state.mistakes[0].done, true);
    assert.equal(published.retryMap.L4_1, 0);

    const poisoned = runNotebookStore(store, {
      hostname: "checoliu.github.io",
      quiz,
      drafts: starter,
      storageKey: "ijsl_lesson4_notebook_v1",
      raw: JSON.stringify({
        items: [
          { uid: "L2_3", done: false, q: "personal miss" },
          { uid: "L3_1", done: false, q: "lesson 3 miss" },
          { uid: "L4_1", done: false, q: "tampered question", retry: 0 },
          { uid: "L4_99", done: false },
        ],
      }),
    });
    poisoned.loadSavedNotebook();
    assert.equal(poisoned.state.mistakes.length, 1);
    assert.equal(poisoned.state.mistakes[0].uid, "L4_1");
    assert.equal(poisoned.state.mistakes[0].q, "Check the for header");
    assert.equal(JSON.stringify(poisoned.state.mistakes).includes("personal miss"), false);
    assert.equal(JSON.stringify(poisoned.state.mistakes).includes("lesson 3 miss"), false);

    for (const raw of [null, "", "not-json", "[]", "{}", "{\"mistakes\":[]}", "{\"items\":{}}"]) {
      const invalid = runNotebookStore(store, {
        hostname: "checoliu.github.io",
        quiz,
        drafts: starter,
        storageKey: "ijsl_lesson4_notebook_v1",
        raw,
      });
      invalid.loadSavedNotebook();
      assert.deepEqual(invalid.state.mistakes, [], raw === null ? "missing" : String(raw));
    }
    const png = await readFile(join(root, "assets/og-lesson-4.png"));
    assert.equal(png.readUInt32BE(16), 1200);
    assert.equal(png.readUInt32BE(20), 630);
  });

  it("keeps lesson 7 practice and exam in memory, and stores only this lesson's notebook on the published host", async () => {
    const html = await readFile(join(root, "lessons/07-objects-and-structured-data-modeling/index.html"), "utf8");
    assert.equal(
      /sessionStorage|indexedDB|document\.cookie|openDatabase|cookieStore|safeStorage|js_lesson7_en_v1/i.test(html),
      false,
    );
    assert.equal((html.match(/localStorage/g) || []).length, 2);
    const loadFn = html.slice(html.indexOf("function loadSavedNotebook"), html.indexOf("function saveNotebook"));
    const saveFn = html.slice(html.indexOf("function saveNotebook"), html.indexOf("/* end-notebook-store */"));
    assert.ok(loadFn.indexOf("if (!persistNotebookEnabled()) return;") < loadFn.indexOf("localStorage.getItem"));
    assert.ok(saveFn.indexOf("if (!persistNotebookEnabled()) return;") < saveFn.indexOf("localStorage.setItem"));
    assert.match(html, /NOTEBOOK_STORAGE_KEY = 'ijsl_lesson7_notebook_v1'/);
    assert.equal(html.includes("ijsl_lesson6_notebook_v1"), false);
    assert.match(html, /mistakes: \[\]/);
    assert.match(html, /const pet = \{ name: "Pudding", age: 2 \};/);
    assert.match(html, /selectPracticeStep\(state\.stepIdx \|\| 0, true\)/);
    assert.match(html, /practice_step_pass/);
    assert.match(html, /practice_complete/);
    assert.match(html, /exam_complete/);
    assert.match(html, /section_view/);
    assert.match(html, /\.\.\/\.\.\/assets\/pageview\.js/);
    assert.match(html, /og-lesson-7\.png/);
    assert.match(html, /Lesson 7/);
    assert.equal(html.includes("/dashboard"), false);
    assert.doesNotMatch(html, /mailto:|bit\.ly|tinyurl|is\.gd|t\.co\//i);
    assert.doesNotMatch(html, /cloud sync|sign in|create an account|Progress auto-saved/i);

    const store = html.slice(html.indexOf("/* notebook-store */"), html.indexOf("/* end-notebook-store */"));
    const quiz = [{ id: 1, tag: "Object Literal Syntax", q: "Which symbol connects a key and its value?", opts: ["=", ";", ":", "=>"], ans: 2, exp: "A colon connects each key and value." }];
    const starter = ['const pet = { name: "Pudding", age: 2 };\n'];
    const preview = runNotebookStore(store, { hostname: "localhost", drafts: starter, storageKey: "ijsl_lesson7_notebook_v1" });
    preview.state.mistakes = [{ uid: "L7_1", mastered: false }];
    preview.retryPick.L7_1 = 0;
    preview.state.drafts = ["changed draft"];
    preview.state.answers = { 1: 0 };
    preview.state.passed = [true, false, false, false];
    preview.saveNotebook();
    preview.loadSavedNotebook();
    assert.deepEqual(preview.storage.writes, []);
    assert.deepEqual(preview.storage.reads, []);
    assert.deepEqual(preview.state.drafts, ["changed draft"]);
    assert.deepEqual(preview.state.answers, { 1: 0 });

    for (const hostname of ["127.0.0.1", "", "checoliu.github.io.evil.com", "www.checoliu.github.io", "other.github.io", "interactive-js-lessons.vercel.app"]) {
      const blocked = runNotebookStore(store, { hostname, drafts: starter, storageKey: "ijsl_lesson7_notebook_v1" });
      assert.equal(blocked.notebookPersistsHere(hostname), false);
      blocked.saveNotebook();
      blocked.loadSavedNotebook();
      assert.deepEqual(blocked.storage.writes, []);
    }

    const published = runNotebookStore(store, { hostname: "checoliu.github.io", quiz, drafts: starter, storageKey: "ijsl_lesson7_notebook_v1" });
    assert.equal(published.notebookPersistsHere("checoliu.github.io"), true);
    published.loadSavedNotebook();
    assert.deepEqual(published.state.mistakes, []);
    assert.deepEqual(published.storage.writes, []);
    published.state.mistakes = [{
      uid: "L7_1",
      lessonTag: "Lesson 7 · Q1",
      tag: quiz[0].tag,
      q: quiz[0].q,
      opts: quiz[0].opts,
      ans: quiz[0].ans,
      exp: quiz[0].exp,
      mastered: false,
    }];
    published.retryPick.L7_1 = 0;
    published.state.drafts = ["changed draft"];
    published.state.answers = { 1: 0 };
    published.state.passed = [true, false, false, false];
    published.state.tab = "quiz";
    published.state.stepIdx = 2;
    published.saveNotebook();
    assert.deepEqual(Object.keys(published.storage.data), ["ijsl_lesson7_notebook_v1"]);
    const saved = JSON.parse(published.storage.data.ijsl_lesson7_notebook_v1);
    assert.deepEqual(saved, { items: [{ uid: "L7_1", done: false, retry: 0 }] });
    assert.equal(JSON.stringify(saved).includes("changed draft"), false);
    assert.equal(JSON.stringify(saved).includes("Pudding"), false);
    assert.equal(JSON.stringify(saved).includes("Lesson 6"), false);

    published.state.mistakes = [];
    published.retryPick = {};
    published.state.drafts = starter.slice();
    published.state.answers = {};
    published.state.passed = [false, false, false, false];
    published.state.tab = "learn";
    published.state.stepIdx = 0;
    published.loadSavedNotebook();
    assert.equal(published.state.mistakes.length, 1);
    assert.equal(published.state.mistakes[0].q, "Which symbol connects a key and its value?");
    assert.equal(published.state.mistakes[0].mastered, false);
    assert.equal(published.retryPick.L7_1, 0);
    assert.deepEqual(published.state.answers, {});
    assert.deepEqual(published.state.drafts, starter);
    assert.deepEqual(published.state.passed, [false, false, false, false]);
    assert.equal(published.state.stepIdx, 0);

    published.state.mistakes[0].mastered = true;
    published.saveNotebook();
    published.state.mistakes = [];
    delete published.retryPick.L7_1;
    published.loadSavedNotebook();
    assert.equal(published.state.mistakes[0].mastered, true);
    assert.equal(published.retryPick.L7_1, 0);

    const poisoned = runNotebookStore(store, {
      hostname: "checoliu.github.io",
      quiz,
      drafts: starter,
      storageKey: "ijsl_lesson7_notebook_v1",
      raw: JSON.stringify({
        items: [
          { uid: "L6_1", done: false, q: "lesson 6 miss" },
          { uid: "L2_3", done: false, q: "personal miss" },
          { uid: "L7_1", done: false, q: "tampered question", retry: 0 },
          { uid: "L7_99", done: false },
        ],
        drafts: ["stolen draft"],
        answers: { 1: 0 },
        passed: [true, true, true, true],
      }),
    });
    poisoned.loadSavedNotebook();
    assert.equal(poisoned.state.mistakes.length, 1);
    assert.equal(poisoned.state.mistakes[0].uid, "L7_1");
    assert.equal(poisoned.state.mistakes[0].q, "Which symbol connects a key and its value?");
    assert.equal(JSON.stringify(poisoned.state.mistakes).includes("lesson 6 miss"), false);
    assert.equal(JSON.stringify(poisoned.state.mistakes).includes("personal miss"), false);
    assert.deepEqual(poisoned.state.answers, {});
    assert.deepEqual(poisoned.state.drafts, starter);

    for (const raw of [null, "", "not-json", "[]", "{}", "{\"mistakes\":[]}", "{\"items\":{}}"]) {
      const invalid = runNotebookStore(store, {
        hostname: "checoliu.github.io",
        quiz,
        drafts: starter,
        storageKey: "ijsl_lesson7_notebook_v1",
        raw,
      });
      invalid.loadSavedNotebook();
      assert.deepEqual(invalid.state.mistakes, [], raw === null ? "missing" : String(raw));
    }

    const home = await readFile(join(root, "index.html"), "utf8");
    assert.match(home, /lessons\/07-objects-and-structured-data-modeling\//);
    assert.match(home, /assets\/og-lesson-9\.png/);
    const readme = await readFile(join(root, "README.md"), "utf8");
    assert.match(readme, /https:\/\/checoliu\.github\.io\/interactive-js-lessons\/lessons\/07-objects-and-structured-data-modeling\//);
    assert.match(readme, /Lesson 7 does not import earlier misses/);
    const lessonPng = await readFile(join(root, "assets/og-lesson-7.png"));
    assert.equal(lessonPng.readUInt32BE(16), 1200);
    assert.equal(lessonPng.readUInt32BE(20), 630);
  });

  it("keeps lesson 8 practice and exam in memory, and stores only this lesson's notebook on the published host", async () => {
    const html = await readFile(join(root, "lessons/08-higher-order-array-methods-and-data-pipelines/index.html"), "utf8");
    assert.equal(
      /sessionStorage|indexedDB|document\.cookie|openDatabase|cookieStore|safeStorage|js_course_lesson8_en_v1|js_course_error_book_en_v1/i.test(html),
      false,
    );
    assert.equal((html.match(/localStorage/g) || []).length, 2);
    const loadFn = html.slice(html.indexOf("function loadSavedNotebook"), html.indexOf("function saveNotebook"));
    const saveFn = html.slice(html.indexOf("function saveNotebook"), html.indexOf("/* end-notebook-store */"));
    assert.ok(loadFn.indexOf("if (!persistNotebookEnabled()) return;") < loadFn.indexOf("localStorage.getItem"));
    assert.ok(saveFn.indexOf("if (!persistNotebookEnabled()) return;") < saveFn.indexOf("localStorage.setItem"));
    assert.match(html, /NOTEBOOK_STORAGE_KEY = 'ijsl_lesson8_notebook_v1'/);
    assert.equal(html.includes("ijsl_lesson7_notebook_v1"), false);
    assert.match(html, /mistakes: \[\]/);
    assert.match(html, /const tasks = \[/);
    assert.match(html, /selectPracticeStep\(state\.stepIdx \|\| 0, true\)/);
    assert.match(html, /practice_step_pass/);
    assert.match(html, /practice_complete/);
    assert.match(html, /exam_complete/);
    assert.match(html, /section_view/);
    assert.match(html, /\.\.\/\.\.\/assets\/pageview\.js/);
    assert.match(html, /og-lesson-8\.png/);
    assert.match(html, /Lesson 8/);
    assert.match(html, /Lesson 8 Learning Summary/);
    assert.match(html, /aria-live="polite"/);
    assert.match(html, /role="progressbar"/);
    assert.equal(html.includes("/dashboard"), false);
    assert.equal(html.includes("Dedicated Software Engineering Mentor"), false);
    assert.equal(html.includes("Open-Source JavaScript Course"), false);
    assert.doesNotMatch(html, /mailto:|bit\.ly|tinyurl|is\.gd|t\.co\//i);
    assert.doesNotMatch(html, /cloud sync|sign in|create an account|Progress auto-saved/i);

    const store = html.slice(html.indexOf("/* notebook-store */"), html.indexOf("/* end-notebook-store */"));
    const quiz = [{ id: 1, tag: ".filter() no match", q: "What is res?", opts: ["A", "B", "C", "D"], ans: 2, exp: ".filter() returns []." }];
    const starter = ['const tasks = [\n  { title: "Setup repo", level: 1 }\n];\n'];
    const preview = runNotebookStore(store, { hostname: "localhost", drafts: starter, storageKey: "ijsl_lesson8_notebook_v1" });
    preview.state.mistakes = [{ uid: "L8_1", mastered: false }];
    preview.retryPick.L8_1 = 0;
    preview.state.drafts = ["changed draft"];
    preview.state.answers = { 1: 0 };
    preview.state.passed = [true, false, false, false];
    preview.saveNotebook();
    preview.loadSavedNotebook();
    assert.deepEqual(preview.storage.writes, []);
    assert.deepEqual(preview.storage.reads, []);
    assert.deepEqual(preview.state.drafts, ["changed draft"]);
    assert.deepEqual(preview.state.answers, { 1: 0 });

    for (const hostname of ["127.0.0.1", "", "checoliu.github.io.evil.com", "www.checoliu.github.io", "other.github.io", "interactive-js-lessons.vercel.app"]) {
      const blocked = runNotebookStore(store, { hostname, drafts: starter, storageKey: "ijsl_lesson8_notebook_v1" });
      assert.equal(blocked.notebookPersistsHere(hostname), false);
      blocked.saveNotebook();
      blocked.loadSavedNotebook();
      assert.deepEqual(blocked.storage.writes, []);
    }

    const published = runNotebookStore(store, { hostname: "checoliu.github.io", quiz, drafts: starter, storageKey: "ijsl_lesson8_notebook_v1" });
    assert.equal(published.notebookPersistsHere("checoliu.github.io"), true);
    published.loadSavedNotebook();
    assert.deepEqual(published.state.mistakes, []);
    assert.deepEqual(published.storage.writes, []);
    published.state.mistakes = [{
      uid: "L8_1",
      lessonTag: "Lesson 8 · Q1",
      tag: quiz[0].tag,
      q: quiz[0].q,
      opts: quiz[0].opts,
      ans: quiz[0].ans,
      exp: quiz[0].exp,
      mastered: false,
    }];
    published.retryPick.L8_1 = 0;
    published.state.drafts = ["changed draft"];
    published.state.answers = { 1: 0 };
    published.state.passed = [true, false, false, false];
    published.state.tab = "quiz";
    published.state.stepIdx = 2;
    published.saveNotebook();
    assert.deepEqual(Object.keys(published.storage.data), ["ijsl_lesson8_notebook_v1"]);
    const saved = JSON.parse(published.storage.data.ijsl_lesson8_notebook_v1);
    assert.deepEqual(saved, { items: [{ uid: "L8_1", done: false, retry: 0 }] });
    assert.equal(JSON.stringify(saved).includes("changed draft"), false);
    assert.equal(JSON.stringify(saved).includes("Setup repo"), false);
    assert.equal(JSON.stringify(saved).includes("Lesson 7"), false);

    published.state.mistakes = [];
    published.retryPick = {};
    published.state.drafts = starter.slice();
    published.state.answers = {};
    published.state.passed = [false, false, false, false];
    published.state.tab = "learn";
    published.state.stepIdx = 0;
    published.loadSavedNotebook();
    assert.equal(published.state.mistakes.length, 1);
    assert.equal(published.state.mistakes[0].q, "What is res?");
    assert.equal(published.state.mistakes[0].mastered, false);
    assert.equal(published.retryPick.L8_1, 0);
    assert.deepEqual(published.state.answers, {});
    assert.deepEqual(published.state.drafts, starter);
    assert.deepEqual(published.state.passed, [false, false, false, false]);
    assert.equal(published.state.stepIdx, 0);

    published.state.mistakes[0].mastered = true;
    published.saveNotebook();
    published.state.mistakes = [];
    delete published.retryPick.L8_1;
    published.loadSavedNotebook();
    assert.equal(published.state.mistakes[0].mastered, true);
    assert.equal(published.retryPick.L8_1, 0);

    const poisoned = runNotebookStore(store, {
      hostname: "checoliu.github.io",
      quiz,
      drafts: starter,
      storageKey: "ijsl_lesson8_notebook_v1",
      raw: JSON.stringify({
        items: [
          { uid: "L7_1", done: false, q: "lesson 7 miss" },
          { uid: "L2_3", done: false, q: "personal miss" },
          { uid: "L8_1", done: false, q: "tampered question", retry: 0 },
          { uid: "L8_99", done: false },
        ],
        drafts: ["stolen draft"],
        answers: { 1: 0 },
        passed: [true, true, true, true],
      }),
    });
    poisoned.loadSavedNotebook();
    assert.equal(poisoned.state.mistakes.length, 1);
    assert.equal(poisoned.state.mistakes[0].uid, "L8_1");
    assert.equal(poisoned.state.mistakes[0].q, "What is res?");
    assert.equal(JSON.stringify(poisoned.state.mistakes).includes("lesson 7 miss"), false);
    assert.equal(JSON.stringify(poisoned.state.mistakes).includes("personal miss"), false);
    assert.deepEqual(poisoned.state.answers, {});
    assert.deepEqual(poisoned.state.drafts, starter);

    for (const raw of [null, "", "not-json", "[]", "{}", "{\"mistakes\":[]}", "{\"items\":{}}"]) {
      const invalid = runNotebookStore(store, {
        hostname: "checoliu.github.io",
        quiz,
        drafts: starter,
        storageKey: "ijsl_lesson8_notebook_v1",
        raw,
      });
      invalid.loadSavedNotebook();
      assert.deepEqual(invalid.state.mistakes, [], raw === null ? "missing" : String(raw));
    }

    const home = await readFile(join(root, "index.html"), "utf8");
    assert.match(home, /lessons\/08-higher-order-array-methods-and-data-pipelines\//);
    assert.match(home, /assets\/og-lesson-9\.png/);
    const readme = await readFile(join(root, "README.md"), "utf8");
    assert.match(readme, /https:\/\/checoliu\.github\.io\/interactive-js-lessons\/lessons\/08-higher-order-array-methods-and-data-pipelines\//);
    assert.match(readme, /Lesson 8 does not import earlier misses/);
    const lessonPng = await readFile(join(root, "assets/og-lesson-8.png"));
    assert.equal(lessonPng.readUInt32BE(16), 1200);
    assert.equal(lessonPng.readUInt32BE(20), 630);
  });

  it("keeps lesson 9 practice and exam in memory, mocks sandbox localStorage, and stores only this lesson's notebook on the published host", async () => {
    const html = await readFile(join(root, "lessons/09-json-data-conversion-local-storage-and-try-catch/index.html"), "utf8");
    assert.equal(
      /sessionStorage|indexedDB|document\.cookie|openDatabase|cookieStore|safeStorage|js_course_lesson9_en_v1/i.test(html),
      false,
    );
    const loadFn = html.slice(html.indexOf("function loadSavedNotebook"), html.indexOf("function saveNotebook"));
    const saveFn = html.slice(html.indexOf("function saveNotebook"), html.indexOf("/* end-notebook-store */"));
    assert.ok(loadFn.indexOf("if (!persistNotebookEnabled()) return;") < loadFn.indexOf("localStorage.getItem"));
    assert.ok(saveFn.indexOf("if (!persistNotebookEnabled()) return;") < saveFn.indexOf("localStorage.setItem"));
    assert.match(html, /NOTEBOOK_STORAGE_KEY = 'ijsl_lesson9_notebook_v1'/);
    assert.equal(html.includes("ijsl_lesson8_notebook_v1"), false);
    assert.match(html, /mistakes: \[\]/);
    assert.match(html, /const prefs = \{ theme: "dark", fontSize: 16 \};/);
    assert.match(html, /selectPracticeStep\(state\.stepIdx \|\| 0, true\)/);
    assert.match(html, /practice_step_pass/);
    assert.match(html, /practice_complete/);
    assert.match(html, /exam_complete/);
    assert.match(html, /section_view/);
    assert.match(html, /\.\.\/\.\.\/assets\/pageview\.js/);
    assert.match(html, /og-lesson-9\.png/);
    assert.match(html, /Lesson 9/);
    assert.match(html, /Lesson 9 Learning Summary/);
    assert.match(html, /aria-live="polite"/);
    assert.match(html, /role="progressbar"/);
    assert.match(html, /new Function\('localStorage', 'console', 'window', 'globalThis'/);
    assert.match(html, /var mockStorage = \{/);
    assert.equal(html.includes("/dashboard"), false);
    assert.equal(html.includes("Interactive JS Tutor"), false);
    assert.doesNotMatch(html, /mailto:|bit\.ly|tinyurl|is\.gd|t\.co\//i);
    assert.doesNotMatch(html, /cloud sync|sign in|create an account|Progress auto-saved/i);

    const store = html.slice(html.indexOf("/* notebook-store */"), html.indexOf("/* end-notebook-store */"));
    const quiz = [{ id: 1, tag: "JSON Conversion", q: "What data type does JSON.stringify return?", opts: ["string", "Object", "Array", "undefined"], ans: 0, exp: "JSON.stringify() always returns a plain string." }];
    const starter = ['const prefs = { theme: "dark", fontSize: 16 };\n'];
    const preview = runNotebookStore(store, { hostname: "localhost", drafts: starter, storageKey: "ijsl_lesson9_notebook_v1" });
    preview.state.mistakes = [{ uid: "L9_1", mastered: false }];
    preview.retryPick.L9_1 = 0;
    preview.state.drafts = ["changed draft"];
    preview.state.answers = { 1: 0 };
    preview.state.passed = [true, false, false, false];
    preview.saveNotebook();
    preview.loadSavedNotebook();
    assert.deepEqual(preview.storage.writes, []);
    assert.deepEqual(preview.storage.reads, []);
    assert.deepEqual(preview.state.drafts, ["changed draft"]);
    assert.deepEqual(preview.state.answers, { 1: 0 });

    for (const hostname of ["127.0.0.1", "", "checoliu.github.io.evil.com", "www.checoliu.github.io", "other.github.io", "interactive-js-lessons.vercel.app"]) {
      const blocked = runNotebookStore(store, { hostname, drafts: starter, storageKey: "ijsl_lesson9_notebook_v1" });
      assert.equal(blocked.notebookPersistsHere(hostname), false);
      blocked.saveNotebook();
      blocked.loadSavedNotebook();
      assert.deepEqual(blocked.storage.writes, []);
    }

    const published = runNotebookStore(store, { hostname: "checoliu.github.io", quiz, drafts: starter, storageKey: "ijsl_lesson9_notebook_v1" });
    assert.equal(published.notebookPersistsHere("checoliu.github.io"), true);
    published.loadSavedNotebook();
    assert.deepEqual(published.state.mistakes, []);
    assert.deepEqual(published.storage.writes, []);
    published.state.mistakes = [{
      uid: "L9_1",
      lessonTag: "Lesson 9 · Q1",
      tag: quiz[0].tag,
      q: quiz[0].q,
      opts: quiz[0].opts,
      ans: quiz[0].ans,
      exp: quiz[0].exp,
      mastered: false,
    }];
    published.retryPick.L9_1 = 0;
    published.state.drafts = ["changed draft"];
    published.state.answers = { 1: 0 };
    published.state.passed = [true, false, false, false];
    published.state.tab = "quiz";
    published.state.stepIdx = 2;
    published.saveNotebook();
    assert.deepEqual(Object.keys(published.storage.data), ["ijsl_lesson9_notebook_v1"]);
    const saved = JSON.parse(published.storage.data.ijsl_lesson9_notebook_v1);
    assert.deepEqual(saved, { items: [{ uid: "L9_1", done: false, retry: 0 }] });
    assert.equal(JSON.stringify(saved).includes("changed draft"), false);
    assert.equal(JSON.stringify(saved).includes("theme"), false);
    assert.equal(JSON.stringify(saved).includes("Lesson 8"), false);

    published.state.mistakes = [];
    published.retryPick = {};
    published.state.drafts = starter.slice();
    published.state.answers = {};
    published.state.passed = [false, false, false, false];
    published.state.tab = "learn";
    published.state.stepIdx = 0;
    published.loadSavedNotebook();
    assert.equal(published.state.mistakes.length, 1);
    assert.equal(published.state.mistakes[0].q, "What data type does JSON.stringify return?");
    assert.equal(published.state.mistakes[0].mastered, false);
    assert.equal(published.retryPick.L9_1, 0);
    assert.deepEqual(published.state.answers, {});
    assert.deepEqual(published.state.drafts, starter);
    assert.deepEqual(published.state.passed, [false, false, false, false]);
    assert.equal(published.state.stepIdx, 0);

    published.state.mistakes[0].mastered = true;
    published.saveNotebook();
    published.state.mistakes = [];
    delete published.retryPick.L9_1;
    published.loadSavedNotebook();
    assert.equal(published.state.mistakes[0].mastered, true);
    assert.equal(published.retryPick.L9_1, 0);

    const poisoned = runNotebookStore(store, {
      hostname: "checoliu.github.io",
      quiz,
      drafts: starter,
      storageKey: "ijsl_lesson9_notebook_v1",
      raw: JSON.stringify({
        items: [
          { uid: "L8_1", done: false, q: "lesson 8 miss" },
          { uid: "L2_3", done: false, q: "personal miss" },
          { uid: "L9_1", done: false, q: "tampered question", retry: 0 },
          { uid: "L9_99", done: false },
        ],
        drafts: ["stolen draft"],
        answers: { 1: 0 },
        passed: [true, true, true, true],
      }),
    });
    poisoned.loadSavedNotebook();
    assert.equal(poisoned.state.mistakes.length, 1);
    assert.equal(poisoned.state.mistakes[0].uid, "L9_1");
    assert.equal(poisoned.state.mistakes[0].q, "What data type does JSON.stringify return?");
    assert.equal(JSON.stringify(poisoned.state.mistakes).includes("lesson 8 miss"), false);
    assert.equal(JSON.stringify(poisoned.state.mistakes).includes("personal miss"), false);
    assert.deepEqual(poisoned.state.answers, {});
    assert.deepEqual(poisoned.state.drafts, starter);

    for (const raw of [null, "", "not-json", "[]", "{}", "{\"mistakes\":[]}", "{\"items\":{}}"]) {
      const invalid = runNotebookStore(store, {
        hostname: "checoliu.github.io",
        quiz,
        drafts: starter,
        storageKey: "ijsl_lesson9_notebook_v1",
        raw,
      });
      invalid.loadSavedNotebook();
      assert.deepEqual(invalid.state.mistakes, [], raw === null ? "missing" : String(raw));
    }

    const home = await readFile(join(root, "index.html"), "utf8");
    assert.match(home, /lessons\/09-json-data-conversion-local-storage-and-try-catch\//);
    assert.match(home, /assets\/og-lesson-9\.png/);
    const readme = await readFile(join(root, "README.md"), "utf8");
    assert.match(readme, /https:\/\/checoliu\.github\.io\/interactive-js-lessons\/lessons\/09-json-data-conversion-local-storage-and-try-catch\//);
    assert.match(readme, /Lesson 9 does not import earlier misses/);
    const lessonPng = await readFile(join(root, "assets/og-lesson-9.png"));
    assert.equal(lessonPng.readUInt32BE(16), 1200);
    assert.equal(lessonPng.readUInt32BE(20), 630);
  });

  it("does not mention the retired counter host anywhere in the source", async () => {
    const files = await listTextFiles(root);
    const banned = /goatcounter|gc\.zgo\.at|goatcounter\.com/i;
    for (const file of files) {
      const text = await readFile(file, "utf8");
      assert.equal(banned.test(text), false, file);
    }
  });
});

describe("dev server", () => {
  it("serves the lessons and the password-protected counts", async () => {
    const server = await start({ port: 0, quiet: true, memory: true });
    try {
      const home = await fetch(`${server.url}/`);
      const homeHtml = await home.text();
      assert.equal(home.status, 200);
      assert.match(homeHtml, /assets\/pageview\.js/);
      assert.equal(homeHtml.includes("/dashboard"), false);

      const lesson = await fetch(`${server.url}/lessons/02-variables-and-primitive-data-types/`);
      assert.equal(lesson.status, 200);
      assert.match(await lesson.text(), /\.\.\/\.\.\/assets\/pageview\.js/);

      const lessonThree = await fetch(`${server.url}/lessons/03-conditional-statements-and-logical-decisions/`);
      assert.equal(lessonThree.status, 200);
      const lessonThreeHtml = await lessonThree.text();
      assert.match(lessonThreeHtml, /\.\.\/\.\.\/assets\/pageview\.js/);
      assert.match(lessonThreeHtml, /let score = 65;/);
      assert.match(lessonThreeHtml, /hostname === "checoliu\.github\.io"/);
      assert.match(lessonThreeHtml, /ijsl_lesson3_notebook_v1/);
      assert.equal(lessonThreeHtml.includes("sessionStorage"), false);
      assert.equal(lessonThreeHtml.includes("mentor_lesson3"), false);

      const lessonFour = await fetch(`${server.url}/lessons/04-loops-and-batch-repetition/`);
      assert.equal(lessonFour.status, 200);
      const lessonFourHtml = await lessonFour.text();
      assert.match(lessonFourHtml, /\.\.\/\.\.\/assets\/pageview\.js/);
      assert.match(lessonFourHtml, /for \(let i = 1; i <= 5; i\+\+\)/);
      assert.match(lessonFourHtml, /hostname === "checoliu\.github\.io"/);
      assert.match(lessonFourHtml, /ijsl_lesson4_notebook_v1/);
      assert.equal(lessonFourHtml.includes("sessionStorage"), false);
      assert.equal(lessonFourHtml.includes("seedMistakes"), false);
      assert.equal(lessonFourHtml.includes("mentor_lesson3"), false);

      const lessonSeven = await fetch(`${server.url}/lessons/07-objects-and-structured-data-modeling/`);
      assert.equal(lessonSeven.status, 200);
      const lessonSevenHtml = await lessonSeven.text();
      assert.match(lessonSevenHtml, /\.\.\/\.\.\/assets\/pageview\.js/);
      assert.match(lessonSevenHtml, /hostname === 'checoliu\.github\.io'/);
      assert.match(lessonSevenHtml, /ijsl_lesson7_notebook_v1/);
      assert.equal(lessonSevenHtml.includes("sessionStorage"), false);
      assert.equal(lessonSevenHtml.includes("safeStorage"), false);
      assert.equal(lessonSevenHtml.includes("js_lesson7_en_v1"), false);
      assert.equal(lessonSevenHtml.includes("/dashboard"), false);

      const lessonEight = await fetch(`${server.url}/lessons/08-higher-order-array-methods-and-data-pipelines/`);
      assert.equal(lessonEight.status, 200);
      const lessonEightHtml = await lessonEight.text();
      assert.match(lessonEightHtml, /\.\.\/\.\.\/assets\/pageview\.js/);
      assert.match(lessonEightHtml, /hostname === 'checoliu\.github\.io'/);
      assert.match(lessonEightHtml, /ijsl_lesson8_notebook_v1/);
      assert.equal(lessonEightHtml.includes("sessionStorage"), false);
      assert.equal(lessonEightHtml.includes("safeStorage"), false);
      assert.equal(lessonEightHtml.includes("js_course_lesson8_en_v1"), false);
      assert.equal(lessonEightHtml.includes("/dashboard"), false);

      const lessonNine = await fetch(`${server.url}/lessons/09-json-data-conversion-local-storage-and-try-catch/`);
      assert.equal(lessonNine.status, 200);
      const lessonNineHtml = await lessonNine.text();
      assert.match(lessonNineHtml, /\.\.\/\.\.\/assets\/pageview\.js/);
      assert.match(lessonNineHtml, /hostname === 'checoliu\.github\.io'/);
      assert.match(lessonNineHtml, /ijsl_lesson9_notebook_v1/);
      assert.match(lessonNineHtml, /new Function\('localStorage', 'console', 'window', 'globalThis'/);
      assert.equal(lessonNineHtml.includes("sessionStorage"), false);
      assert.equal(lessonNineHtml.includes("safeStorage"), false);
      assert.equal(lessonNineHtml.includes("js_course_lesson9_en_v1"), false);
      assert.equal(lessonNineHtml.includes("/dashboard"), false);

      const hidden = await fetch(`${server.url}/lib/handlers.js`);
      assert.equal(hidden.status, 404);

      const recorded = await fetch(`${server.url}/api/collect`, {
        method: "POST",
        headers: browserHeaders({ origin: server.url }),
        body: JSON.stringify({ path: "/lessons/02-variables-and-primitive-data-types/" }),
      });
      assert.equal(recorded.status, 204);

      const hiddenWindow = await fetch(`${server.url}/dashboard`, { redirect: "manual" });
      const hiddenHtml = await hiddenWindow.text();
      assert.equal(hiddenWindow.status, 404);
      assert.equal(hiddenHtml.includes("password"), false);
      assert.equal(hiddenHtml.includes("<form"), false);
      assert.match(hiddenWindow.headers.get("x-robots-tag"), /noindex/);

      const login = await fetch(`${server.url}/dev-owner`, { redirect: "manual" });
      assert.match(await login.text(), /仅供站主查看/);
      assert.match(login.headers.get("x-robots-tag"), /noindex/);

      const failed = await fetch(`${server.url}/dev-owner`, {
        method: "POST",
        redirect: "manual",
        headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": UA },
        body: "password=wrong-password",
      });
      assert.equal(failed.status, 401);

      const signed = await fetch(`${server.url}/dev-owner`, {
        method: "POST",
        redirect: "manual",
        headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": UA },
        body: `password=${encodeURIComponent(PASSWORD)}`,
      });
      assert.equal(signed.status, 303);
      const cookie = signed.headers.get("set-cookie") || "";
      assert.equal(cookie.includes("Secure"), false);
      const open = await fetch(`${server.url}/dev-owner`, {
        headers: { cookie: cookie.split(";")[0] },
      });
      const dashboard = await open.text();
      assert.match(dashboard, /第 2 课/);
      assert.match(dashboard, /总访问/);
      assert.equal(dashboard.includes("203.0.113.10"), false);
    } finally {
      await server.close();
    }
  });
});

function runNotebookStore(code, { hostname, quiz = [], raw = null, storageKey = "ijsl_lesson3_notebook_v1", drafts = ["let score = 65;"] } = {}) {
  const storage = { reads: [], writes: [], data: {} };
  if (raw != null) storage.data[storageKey] = raw;
  const context = {
    location: { hostname },
    localStorage: {
      getItem(key) {
        storage.reads.push(key);
        return Object.prototype.hasOwnProperty.call(storage.data, key) ? storage.data[key] : null;
      },
      setItem(key, value) {
        storage.writes.push(key);
        storage.data[key] = value;
      },
    },
    document: { getElementById() { return { textContent: "" }; } },
    state: { mistakes: [], drafts, answers: {}, passed: [false, false, false, false], tab: "learn", stepIdx: 0 },
    retryMap: {},
    retryPick: {},
    quizData: quiz,
    examQuestions: quiz,
  };
  context.retryPick = context.retryMap;
  context.storage = storage;
  vm.createContext(context);
  vm.runInContext(`${code}
this.notebookPersistsHere = notebookPersistsHere;
this.loadSavedNotebook = loadSavedNotebook;
this.saveNotebook = saveNotebook;
`, context);
  context.storage = storage;
  return context;
}

async function listTextFiles(dir) {
  const found = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "tests") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...(await listTextFiles(full)));
      continue;
    }
    const extension = extname(entry.name);
    if ([".html", ".js", ".mjs", ".md", ".json", ".css", ".txt", ".example"].includes(extension)) {
      found.push(full);
    }
  }
  return found;
}

