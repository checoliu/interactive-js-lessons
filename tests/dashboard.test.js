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

  it("explains a visible zero instead of treating it as unread", () => {
    const html = renderDashboard({ total: 0, pages: [], lessons: [] }, "/dev-owner", { ok: false });
    assert.match(html, /完成考试/);
    assert.match(html, /class="st-value zero">0</);
    assert.match(html, /线上不保存逐台设备和 IP/);
    assert.equal((html.match(/<script>/g) || []).length, 1);
  });
});
