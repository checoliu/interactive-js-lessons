import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderDashboard } from "../lib/dashboard-page.js";
import { assembleGithub } from "../lib/github-public.js";
import { createMemoryStore } from "../lib/store.js";

const sampleCommit = {
  sha: "abcdef1234567890",
  commit: {
    message: "Add Lesson 6: Function Encapsulation & Modular Reuse",
    author: { name: "Cursor Agent", email: "hidden@example.com", date: "2026-12-14T02:20:29Z" },
  },
  author: { login: "cursoragent" },
};

function fixtureGithub() {
  return assembleGithub({
    repo: {
      full_name: "checoliu/interactive-js-lessons",
      private: false,
      stargazers_count: 2,
      forks_count: 0,
      subscribers_count: 1,
      license: { spdx_id: "MIT" },
      default_branch: "main",
      created_at: "2026-12-06T06:27:05Z",
      pushed_at: "2026-12-14T02:33:53Z",
      homepage: "https://checoliu.github.io/interactive-js-lessons/",
      html_url: "https://github.com/checoliu/interactive-js-lessons",
    },
    commits: {
      ok: true,
      complete: true,
      items: [
        {
          sha: "4f76832000000000000000000000000000000000",
          commit: {
            message: "Merge pull request #11 from checoliu/cursor/lesson-6-functions-4bc5",
            author: { name: "checoliu", date: "2026-12-14T02:33:52Z" },
          },
          author: { login: "checoliu" },
        },
        sampleCommit,
      ],
    },
    pulls: {
      ok: true,
      complete: true,
      items: [
        {
          number: 11,
          title: "Add Lesson 6: Function Encapsulation & Modular Reuse",
          state: "closed",
          merged_at: "2026-12-14T02:33:53Z",
          user: { login: "checoliu" },
          head: { ref: "cursor/lesson-6-functions-4bc5", sha: "abcdef1234567890" },
        },
      ],
    },
    branches: { ok: true, complete: true, items: [{ name: "main" }, { name: "cursor/lesson-6-functions-4bc5" }] },
    languages: { ok: true, data: { HTML: 300, JavaScript: 100 } },
    releases: { ok: true, complete: true, items: [] },
    tags: { ok: true, complete: true, items: [] },
    issues: { ok: true, complete: true, items: [] },
    traffic: { available: false, reason: "no-token" },
    lessonCommits: {
      "/lessons/06-function-encapsulation-and-modular-reuse/": { ok: true, commit: sampleCommit },
    },
  });
}

describe("owner dashboard", () => {
  it("shows stored lesson counts and keeps the glossary closed", async () => {
    const store = createMemoryStore();
    const path = "/lessons/01-understanding-code-and-output/";
    await store.record(path, "2026-12-07");
    await store.recordSignal({ path, event: "page_view", session: "ab".repeat(8) });
    await store.recordSignal({ path, event: "practice_step_pass", step: 1, session: "ab".repeat(8) });
    const stats = await store.readStats(new Date("2026-12-07T12:00:00.000Z"));
    const html = renderDashboard(stats, "/dev-owner", { ok: false });
    assert.match(html, /课程访问/);
    assert.match(html, /总访问/);
    assert.match(html, /第 1 课/);
    assert.match(html, /aria-expanded="false"[^>]*aria-controls="glossBody"/);
    assert.match(html, /id="glossBody" hidden/);
    assert.match(html, /class="st-value reach">1</);
    assert.match(html, /class="[^"]*zero/);
    assert.doesNotMatch(html, /(?:^|[^a-z])t\.co(?:[^a-z]|$)/i);
    assert.equal(html.includes("11/28"), false);
    assert.match(html, /没有可以读取流量的令牌|流量没有读到|这次没有读到/);
    assert.equal(html.includes("hidden@example.com"), false);
    assert.equal(html.includes("203.0.113.10"), false);
  });

  it("renders public repository facts and does not invent traffic", () => {
    const github = fixtureGithub();
    const html = renderDashboard({ total: 0, pages: [], lessons: [] }, "/dev-owner", github);
    assert.match(html, /class="st-value reach">2</);
    assert.match(html, /class="st-value zero">0</);
    assert.match(html, /checoliu\/interactive-js-lessons/);
    assert.match(html, /cursoragent/);
    assert.match(html, /MIT/);
    assert.match(html, /abcdef1/);
    assert.match(html, /PR #11 已合并/);
    assert.match(html, /当前环境没有可以读取流量的令牌/);
    assert.equal(html.includes("含自动程序"), false);
    assert.equal(html.includes("机器噪声和打开页面"), false);
    assert.doesNotMatch(html, /(?:^|[^a-z])t\.co(?:[^a-z]|$)/i);
    assert.equal(html.includes("310"), false);
    assert.equal(html.includes("hidden@example.com"), false);
    assert.equal(JSON.stringify(github).includes("hidden@example.com"), false);
    assert.equal(github.traffic.available, false);
    assert.equal(github.stars, 2);
    assert.equal(github.forks, 0);
    assert.equal(github.watchers, 1);
    assert.equal(github.lessons["/lessons/06-function-encapsulation-and-modular-reuse/"].pr, 11);
  });

  it("separates clone noise from page opens without inventing a real-visitor split", () => {
    const github = fixtureGithub();
    github.traffic = {
      available: true,
      clones: 310,
      cloneUniques: 140,
      views: 4,
      viewUniques: 2,
      range: { start: "11/28", end: "12/11" },
      referrersRead: true,
      referrers: [{ name: "t.co", count: 1, uniques: 1 }],
      pathsRead: true,
      paths: [
        { title: "Overview", path: "/checoliu/interactive-js-lessons", count: 2, uniques: 2 },
        { title: "README", path: "/checoliu/interactive-js-lessons/README.md", count: 1, uniques: 1 },
      ],
    };
    const html = renderDashboard({
      total: 26,
      pages: [{ path: "/", label: "首页", detail: "", visits: 26 }],
      lessons: [],
    }, "/dev-owner", github);
    assert.match(html, /class="kind noise"/);
    assert.match(html, /class="kind open"/);
    assert.match(html, /含自动程序/);
    assert.match(html, /打开页面/);
    assert.match(html, /课程网站/);
    assert.match(html, /本站合计/);
    assert.match(html, /class="side-num noise">310<small>克隆/);
    assert.match(html, /class="side-num reach">4<small>浏览/);
    assert.match(html, /class="fig course"[\s\S]*?<b class="reach">26<\/b>/);
    const termAt = html.indexOf("机器噪声和打开页面");
    assert.notEqual(termAt, -1);
    const termButton = html.slice(Math.max(0, termAt - 280), termAt);
    assert.match(termButton, /aria-expanded="false"/);
    assert.match(html.slice(termAt, termAt + 500), /<dd id="gt\d+" hidden>/);
    assert.match(html, /不拆出真人次数/);
    assert.match(html, /也不写比例/);
    assert.equal(html.includes("45.2"), false);
    assert.equal(html.includes("45.1"), false);
    assert.doesNotMatch(html, /真实访客/);
  });

  it("explains a visible zero instead of treating it as unread", () => {
    const html = renderDashboard({ total: 0, pages: [], lessons: [] }, "/dev-owner", { ok: false });
    assert.match(html, /完成考试/);
    assert.match(html, /class="st-value zero">0</);
    assert.match(html, /线上不保存逐台设备和 IP/);
    assert.equal((html.match(/<script>/g) || []).length, 1);
  });
});
