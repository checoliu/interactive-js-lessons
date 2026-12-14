// Public repository facts for the owner dashboard.
// Traffic (views and clones) is omitted unless the process already has a token;
// those numbers are never filled in from examples.

import { COURSE_LESSONS } from "./pageviews.js";

export const GITHUB_OWNER = "checoliu";
export const GITHUB_REPO = "interactive-js-lessons";
export const GITHUB_FULL_NAME = `${GITHUB_OWNER}/${GITHUB_REPO}`;

const API = "https://api.github.com";
const TTL_MS = 10 * 60 * 1000;

let liveCache = null;
let livePending = null;

export function clearPublicGithubCache() {
  liveCache = null;
  livePending = null;
}

export function githubToken(env = process.env) {
  for (const key of ["GITHUB_TOKEN", "GH_TOKEN", "GITHUB_PAT"]) {
    const value = env?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function repoPath(suffix = "") {
  return `/repos/${GITHUB_OWNER}/${GITHUB_REPO}${suffix}`;
}

function lessonFile(path) {
  if (typeof path !== "string" || !path.startsWith("/lessons/") || !path.endsWith("/")) return "";
  return `${path.slice(1)}index.html`;
}

function cleanText(value, max = 240) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function firstLine(value) {
  if (typeof value !== "string") return "";
  const line = value.split(/\r?\n/).find((item) => item.trim()) || "";
  return cleanText(line, 240);
}

function safeUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return url.href;
  } catch {
    return "";
  }
}

function countOrNull(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n);
}

function utcMonthDay(iso) {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "";
  const date = new Date(time);
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}`;
}

function lastLink(header) {
  if (!header) return "";
  for (const part of String(header).split(",")) {
    const match = /<([^>]+)>;\s*rel="last"/.exec(part);
    if (match) return match[1];
  }
  return "";
}

async function getJson(fetchImpl, url, token, signal) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "interactive-js-lessons-owner-dashboard",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetchImpl(url, { headers, signal });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  const link = response.headers && typeof response.headers.get === "function" ? response.headers.get("link") : "";
  return { ok: response.ok, status: response.status, data, link: link || "" };
}

async function getPages(fetchImpl, url, token, signal, cap = 5) {
  const items = [];
  for (let page = 1; page <= cap; page += 1) {
    const joiner = url.includes("?") ? "&" : "?";
    const res = await getJson(fetchImpl, `${url}${joiner}per_page=100&page=${page}`, token, signal);
    if (!res.ok || !Array.isArray(res.data)) {
      return { ok: false, status: res.status, items, complete: false };
    }
    items.push(...res.data);
    if (res.data.length < 100) return { ok: true, items, complete: true };
  }
  return { ok: true, items, complete: false };
}

function normalizeCommit(commit) {
  if (!commit || typeof commit.sha !== "string") return null;
  const message = firstLine(commit.commit?.message);
  return {
    sha: commit.sha.slice(0, 7),
    fullSha: commit.sha,
    date: commit.commit?.author?.date || commit.commit?.committer?.date || "",
    authorLogin: cleanText(commit.author?.login || "", 80),
    authorName: cleanText(commit.commit?.author?.name || commit.author?.login || "", 80),
    message,
    merge: /^Merge pull request #\d+\b/.test(message),
  };
}

function normalizePull(pull) {
  if (!pull || !Number.isInteger(pull.number)) return null;
  const merged = Boolean(pull.merged_at);
  return {
    number: pull.number,
    title: firstLine(pull.title),
    state: pull.state === "open" ? "open" : "closed",
    merged,
    at: pull.merged_at || pull.closed_at || pull.updated_at || pull.created_at || "",
    user: cleanText(pull.user?.login || "", 80),
    branch: cleanText(pull.head?.ref || "", 160),
    headSha: typeof pull.head?.sha === "string" ? pull.head.sha : "",
  };
}

function lessonIntro(commits, pulls) {
  if (!Array.isArray(commits) || commits.length === 0) return { status: "none" };
  const oldest = normalizeCommit(commits[commits.length - 1]);
  if (!oldest) return { status: "none" };
  const exact = pulls.find((pull) => pull.headSha && pull.headSha === oldest.fullSha);
  const titled = pulls.filter((pull) => pull.title && pull.title === oldest.message);
  const pull = exact || (titled.length === 1 ? titled[0] : null);
  return {
    status: "ok",
    sha: oldest.sha,
    message: oldest.message,
    date: oldest.date,
    authorName: oldest.authorName,
    pr: pull ? pull.number : null,
    prMerged: pull ? pull.merged : false,
  };
}

function trafficRange(viewsBody, clonesBody) {
  const stamps = [...(viewsBody?.views || []), ...(clonesBody?.clones || [])]
    .map((day) => day?.timestamp)
    .filter((stamp) => typeof stamp === "string")
    .sort();
  if (!stamps.length) return null;
  return { start: utcMonthDay(stamps[0]), end: utcMonthDay(stamps[stamps.length - 1]) };
}

function normalizeTraffic(raw) {
  if (!raw || raw.available === false) {
    return { available: false, reason: raw?.reason || "error" };
  }
  const views = raw.views;
  const clones = raw.clones;
  if (!views || !clones || typeof views !== "object" || typeof clones !== "object") {
    return { available: false, reason: "error" };
  }
  const referrers = Array.isArray(raw.referrers) ? raw.referrers : [];
  const paths = Array.isArray(raw.paths) ? raw.paths : [];
  return {
    available: true,
    views: countOrNull(views.count) ?? 0,
    viewUniques: countOrNull(views.uniques) ?? 0,
    clones: countOrNull(clones.count) ?? 0,
    cloneUniques: countOrNull(clones.uniques) ?? 0,
    range: trafficRange(views, clones),
    referrersRead: raw.referrersRead !== false,
    pathsRead: raw.pathsRead !== false,
    referrers: referrers.slice(0, 20).map((item) => ({
      name: cleanText(item?.referrer || "", 120),
      count: countOrNull(item?.count) ?? 0,
      uniques: countOrNull(item?.uniques) ?? 0,
    })),
    paths: paths.slice(0, 20).map((item) => ({
      path: cleanText(item?.path || "", 180),
      title: cleanText(item?.title || "", 120),
      count: countOrNull(item?.count) ?? 0,
      uniques: countOrNull(item?.uniques) ?? 0,
    })),
  };
}

function contributorsFrom(commits, endpoint) {
  if (commits?.ok && commits.complete) {
    const totals = new Map();
    for (const item of commits.items) {
      const commit = normalizeCommit(item);
      if (!commit) continue;
      const key = commit.authorLogin || commit.authorName || "未知";
      totals.set(key, (totals.get(key) || 0) + 1);
    }
    return [...totals]
      .map(([login, count]) => ({ login, count }))
      .sort((a, b) => b.count - a.count || a.login.localeCompare(b.login));
  }
  if (endpoint?.ok && Array.isArray(endpoint.items)) {
    return endpoint.items
      .map((item) => ({
        login: cleanText(item?.login || "", 80),
        count: countOrNull(item?.contributions) ?? 0,
      }))
      .filter((item) => item.login)
      .sort((a, b) => b.count - a.count || a.login.localeCompare(b.login));
  }
  return null;
}

export function assembleGithub(parts = {}) {
  const repo = parts.repo;
  if (!repo || typeof repo !== "object" || typeof repo.full_name !== "string" || !repo.full_name) {
    return { ok: false };
  }
  const commits = parts.commits?.ok
    ? {
        count: parts.commits.items.length,
        complete: Boolean(parts.commits.complete),
        items: parts.commits.items.map(normalizeCommit).filter(Boolean),
      }
    : null;
  const pullItems = parts.pulls?.ok ? parts.pulls.items.map(normalizePull).filter(Boolean) : null;
  const pulls = pullItems
    ? {
        items: [...pullItems].sort((a, b) => String(b.at).localeCompare(String(a.at)) || b.number - a.number),
        merged: pullItems.filter((item) => item.merged).length,
        open: pullItems.filter((item) => item.state === "open").length,
        closed: pullItems.filter((item) => !item.merged && item.state !== "open").length,
        complete: Boolean(parts.pulls.complete),
      }
    : null;
  const languages = parts.languages?.ok && parts.languages.data && typeof parts.languages.data === "object"
    ? (() => {
        const items = Object.entries(parts.languages.data)
          .map(([name, bytes]) => ({ name: cleanText(name, 40), bytes: countOrNull(bytes) ?? 0 }))
          .filter((item) => item.name)
          .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));
        const total = items.reduce((sum, item) => sum + item.bytes, 0);
        return {
          total,
          items: items.map((item) => ({
            ...item,
            percent: total ? (item.bytes / total) * 100 : 0,
          })),
        };
      })()
    : null;
  const branchNames = parts.branches?.ok
    ? parts.branches.items.map((item) => cleanText(item?.name || "", 160)).filter(Boolean)
    : null;
  const releaseItems = parts.releases?.ok
    ? parts.releases.items.map((item) => ({
        name: cleanText(item?.name || item?.tag_name || "", 120),
        tag: cleanText(item?.tag_name || "", 80),
        date: item?.published_at || item?.created_at || "",
      }))
    : null;
  const tagNames = parts.tags?.ok
    ? parts.tags.items.map((item) => cleanText(item?.name || "", 80)).filter(Boolean)
    : null;
  let openIssues = null;
  let openIssuesComplete = false;
  if (parts.issues?.ok && Array.isArray(parts.issues.items)) {
    openIssues = parts.issues.items.filter((item) => item && !item.pull_request).length;
    openIssuesComplete = Boolean(parts.issues.complete);
  }
  const license = (() => {
    const spdx = cleanText(repo.license?.spdx_id || "", 40);
    if (spdx && spdx !== "NOASSERTION") return spdx;
    return cleanText(repo.license?.name || "", 40);
  })();
  const lessons = {};
  const lessonCommits = parts.lessonCommits || {};
  for (const path of COURSE_LESSONS) {
    const bag = lessonCommits[path];
    if (!bag || bag.ok === false) lessons[path] = { status: "unread" };
    else if (!bag.commit) lessons[path] = { status: "none" };
    else lessons[path] = lessonIntro([bag.commit], pullItems || []);
  }
  return {
    ok: true,
    fullName: cleanText(repo.full_name, 120),
    private: typeof repo.private === "boolean" ? repo.private : null,
    stars: countOrNull(repo.stargazers_count),
    forks: countOrNull(repo.forks_count),
    watchers: countOrNull(repo.subscribers_count),
    openIssues,
    openIssuesComplete,
    license,
    defaultBranch: cleanText(repo.default_branch || "", 80),
    createdAt: typeof repo.created_at === "string" ? repo.created_at : "",
    pushedAt: typeof repo.pushed_at === "string" ? repo.pushed_at : "",
    homepage: safeUrl(repo.homepage),
    htmlUrl: safeUrl(repo.html_url) || `https://github.com/${GITHUB_FULL_NAME}`,
    commits,
    pulls,
    branches: branchNames
      ? { names: branchNames, complete: Boolean(parts.branches.complete), defaultBranch: cleanText(repo.default_branch || "", 80) }
      : null,
    languages,
    contributors: contributorsFrom(parts.commits, parts.contributors),
    releases: releaseItems
      ? { count: releaseItems.length, complete: Boolean(parts.releases.complete), items: releaseItems.slice(0, 20) }
      : null,
    tags: tagNames ? { count: tagNames.length, complete: Boolean(parts.tags.complete), names: tagNames.slice(0, 30) } : null,
    traffic: normalizeTraffic(parts.traffic),
    lessons,
  };
}

async function oldestCommit(fetchImpl, file, token, signal) {
  const first = await getJson(
    fetchImpl,
    `${API}${repoPath("/commits")}?path=${encodeURIComponent(file)}&per_page=100`,
    token,
    signal,
  );
  if (!first.ok || !Array.isArray(first.data)) return { ok: false };
  if (first.data.length === 0) return { ok: true, commit: null };
  if (first.data.length < 100) return { ok: true, commit: first.data[first.data.length - 1] };
  const tailUrl = lastLink(first.link);
  if (!tailUrl) return { ok: true, commit: first.data[first.data.length - 1] };
  const tail = await getJson(fetchImpl, tailUrl, token, signal);
  if (!tail.ok || !Array.isArray(tail.data) || tail.data.length === 0) {
    return { ok: true, commit: first.data[first.data.length - 1] };
  }
  return { ok: true, commit: tail.data[tail.data.length - 1] };
}

async function loadTraffic(fetchImpl, token, signal) {
  if (!token) return { available: false, reason: "no-token" };
  const [views, clones, paths, referrers] = await Promise.all([
    getJson(fetchImpl, `${API}${repoPath("/traffic/views")}`, token, signal),
    getJson(fetchImpl, `${API}${repoPath("/traffic/clones")}`, token, signal),
    getJson(fetchImpl, `${API}${repoPath("/traffic/popular/paths")}`, token, signal),
    getJson(fetchImpl, `${API}${repoPath("/traffic/popular/referrers")}`, token, signal),
  ]);
  if (!views.ok || !clones.ok) return { available: false, reason: "denied" };
  return {
    available: true,
    views: views.data,
    clones: clones.data,
    paths: Array.isArray(paths.data) ? paths.data : [],
    referrers: Array.isArray(referrers.data) ? referrers.data : [],
    pathsRead: paths.ok,
    referrersRead: referrers.ok,
  };
}

async function fetchPublic({ fetchImpl, token, timeoutMs }) {
  const signal = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined;
  const repoUrl = `${API}${repoPath()}`;
  const [repo, commits, pulls, branches, languages, contributors, releases, tags, issues, traffic, lessonList] =
    await Promise.all([
      getJson(fetchImpl, repoUrl, token, signal).catch(() => ({ ok: false, data: null })),
      getPages(fetchImpl, `${API}${repoPath("/commits")}`, token, signal, 5).catch(() => ({ ok: false, items: [], complete: false })),
      getPages(fetchImpl, `${API}${repoPath("/pulls")}?state=all`, token, signal, 5).catch(() => ({ ok: false, items: [], complete: false })),
      getPages(fetchImpl, `${API}${repoPath("/branches")}`, token, signal, 3).catch(() => ({ ok: false, items: [], complete: false })),
      getJson(fetchImpl, `${API}${repoPath("/languages")}`, token, signal)
        .then((res) => ({ ok: res.ok, data: res.data }))
        .catch(() => ({ ok: false, data: null })),
      getPages(fetchImpl, `${API}${repoPath("/contributors")}`, token, signal, 2).catch(() => ({ ok: false, items: [], complete: false })),
      getPages(fetchImpl, `${API}${repoPath("/releases")}`, token, signal, 2).catch(() => ({ ok: false, items: [], complete: false })),
      getPages(fetchImpl, `${API}${repoPath("/tags")}`, token, signal, 2).catch(() => ({ ok: false, items: [], complete: false })),
      getPages(fetchImpl, `${API}${repoPath("/issues")}?state=open`, token, signal, 2).catch(() => ({ ok: false, items: [], complete: false })),
      loadTraffic(fetchImpl, token, signal).catch(() => ({ available: false, reason: "error" })),
      Promise.all(
        COURSE_LESSONS.map(async (path) => {
          const file = lessonFile(path);
          try {
            return [path, await oldestCommit(fetchImpl, file, token, signal)];
          } catch {
            return [path, { ok: false }];
          }
        }),
      ),
    ]);
  return assembleGithub({
    repo: repo.ok ? repo.data : null,
    commits,
    pulls,
    branches,
    languages,
    contributors,
    releases,
    tags,
    issues,
    traffic,
    lessonCommits: Object.fromEntries(lessonList),
  });
}

export async function loadPublicGithub({
  env = process.env,
  fetch: fetchImpl = globalThis.fetch,
  fresh = false,
  timeoutMs = 8000,
} = {}) {
  const token = githubToken(env);
  const live = fetchImpl === globalThis.fetch;
  if (live && !fresh && liveCache && liveCache.token === Boolean(token) && Date.now() - liveCache.at < TTL_MS) {
    return liveCache.value;
  }
  if (live && !fresh && livePending && livePending.token === Boolean(token)) return livePending.promise;
  const promise = fetchPublic({ fetchImpl, token, timeoutMs })
    .then((value) => {
      if (live && value?.ok) liveCache = { token: Boolean(token), at: Date.now(), value };
      return value?.ok ? value : { ok: false };
    })
    .catch(() => ({ ok: false }));
  if (!live) return promise;
  livePending = { token: Boolean(token), promise };
  try {
    return await promise;
  } finally {
    if (livePending?.promise === promise) livePending = null;
  }
}
