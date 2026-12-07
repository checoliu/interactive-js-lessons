import { createHash } from "node:crypto";
import { formatChineseDate, formatMonthDay } from "./pageviews.js";

const RESTORE_SCRIPT =
  "document.addEventListener('pageshow',function(e){if(e.persisted)location.reload()})";

const RESTORE_HASH = createHash("sha256").update(RESTORE_SCRIPT).digest("base64");

export function dashboardCsp() {
  return [
    "default-src 'none'",
    `script-src 'sha256-${RESTORE_HASH}'`,
    "style-src 'unsafe-inline'",
    "style-src-attr 'unsafe-inline'",
    "img-src 'none'",
    "connect-src 'none'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join("; ");
}

const numberFormat = new Intl.NumberFormat("zh-CN");

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    if (char === "&") return "&amp;";
    if (char === "<") return "&lt;";
    if (char === ">") return "&gt;";
    if (char === '"') return "&quot;";
    return "&#39;";
  });
}

function formatCount(value) {
  return numberFormat.format(Number(value) || 0);
}

const CSS = `
:root {
  color-scheme: light;
  --bg: #f4f1ea;
  --ink: #1c1915;
  --muted: #5e584f;
  --line: #e3dcd2;
  --bar: #1c1915;
  --empty: #ddd6cc;
  --button-text: #f4f1ea;
  --danger: #8d3a2b;
}
@media (prefers-color-scheme: dark) {
  :root {
    color-scheme: dark;
    --bg: #161513;
    --ink: #f3efe6;
    --muted: #b7b0a4;
    --line: #34302b;
    --bar: #f3efe6;
    --empty: #3a362f;
    --button-text: #161513;
    --danger: #f0a598;
  }
}
* { box-sizing: border-box; }
html, body { margin: 0; }
body {
  min-height: 100vh;
  background: var(--bg);
  color: var(--ink);
  font-family: Palatino, "Palatino Linotype", Georgia, "Songti SC", "Noto Serif SC", "Noto Serif CJK SC", "Source Han Serif SC", STSong, SimSun, PMingLiU, serif;
  font-size: 18px;
  line-height: 1.45;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
}
main { max-width: 28rem; margin: 0 auto; padding: 2.5rem 1.35rem 4.5rem; }
header { display: flex; align-items: center; justify-content: space-between; min-height: 2.2rem; }
h1 { margin: 0; font-size: 1rem; font-weight: 400; color: var(--muted); }
h2 { margin: 0 0 0.85rem; font-size: 0.95rem; font-weight: 400; color: var(--muted); }
button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
button:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }
button.logout {
  font-size: 0.95rem;
  color: var(--muted);
  background: none;
  border: 0;
  padding: 0.45rem 0 0.45rem 0.75rem;
}
.total {
  margin: 1.35rem 0 0;
  font-size: clamp(4.4rem, 26vw, 6.4rem);
  line-height: 0.85;
  letter-spacing: -0.045em;
  font-variant-numeric: tabular-nums;
}
.total-label { margin: 0.45rem 0 0; color: var(--muted); }
.quiet { margin: 0.7rem 0 0; color: var(--muted); }
section { margin-top: 2.5rem; }
.pages { list-style: none; margin: 0; padding: 0; }
.pages li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 0.95rem 0;
  border-top: 1px solid var(--line);
}
.pages li:last-child { border-bottom: 1px solid var(--line); }
.who { min-width: 0; }
.name { font-size: 1.28rem; line-height: 1.25; overflow-wrap: anywhere; }
.detail { margin-top: 0.18rem; color: var(--muted); font-size: 0.84rem; line-height: 1.35; overflow-wrap: anywhere; }
.count { flex: none; font-size: 1.65rem; line-height: 1; font-variant-numeric: tabular-nums; letter-spacing: -0.03em; }
.trend-head { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; }
.trend-head h2 { margin: 0; }
.trend-sum { font-size: 1.7rem; line-height: 1; font-variant-numeric: tabular-nums; letter-spacing: -0.03em; }
.track { display: flex; align-items: flex-end; height: 5.6rem; margin-top: 0.85rem; }
.track.week { gap: 0.4rem; }
.track.month { gap: 2px; height: 4.6rem; }
.track span {
  display: block;
  flex: 1 1 0;
  min-width: 0;
  background: var(--bar);
  border-radius: 2px 2px 0 0;
}
.track.month span { border-radius: 1px 1px 0 0; }
.track span.empty { height: 2px; background: var(--empty); }
.axis {
  display: flex;
  justify-content: space-between;
  gap: 0.25rem;
  margin-top: 0.4rem;
  color: var(--muted);
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
}
.axis.days span { flex: 1 1 0; text-align: center; }
.note { margin: 2.6rem 0 0; color: var(--muted); font-size: 0.92rem; }
body.login main { padding-top: 16vh; }
.lede { margin: 0.85rem 0 0; color: var(--muted); }
form.login { margin-top: 2rem; }
label { display: block; margin-bottom: 0.3rem; color: var(--muted); }
input[type="password"] {
  width: 100%;
  appearance: none;
  font: inherit;
  font-size: 1.35rem;
  line-height: 1.3;
  padding: 0.6rem 0;
  color: var(--ink);
  background: transparent;
  border: 0;
  border-bottom: 1px solid var(--ink);
  border-radius: 0;
}
input[type="password"]:focus { outline: none; border-bottom-width: 2px; }
button.enter {
  width: 100%;
  margin-top: 1.5rem;
  font-size: 1.05rem;
  padding: 0.9rem 1rem;
  background: var(--ink);
  color: var(--button-text);
  border: 0;
}
.error { margin: 0.95rem 0 0; color: var(--danger); }
.sr {
  position: absolute;
  left: 0;
  top: 0;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
@media (min-width: 800px) {
  body:not(.login) main { padding-top: 4.25rem; }
}
`;

function shell({ mode, body }) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>访问</title>
<style>${CSS}</style>
</head>
<body class="${mode}">
<main>
${body}
</main>
<script>${RESTORE_SCRIPT}</script>
</body>
</html>`;
}

function logoutForm() {
  return `<form method="post" action="/dashboard"><button class="logout" type="submit" name="logout" value="1">退出</button></form>`;
}

function bars(series, kind) {
  const max = Math.max(...series.map((day) => day.visits), 0);
  const columns = series
    .map((day) => {
      if (!day.visits || max === 0) {
        return `<span class="empty" style="height:2px"></span>`;
      }
      const height = Math.max(8, Math.round((day.visits / max) * 100));
      return `<span style="height:${height}%"></span>`;
    })
    .join("");
  return `<div class="track ${kind}" aria-hidden="true">${columns}</div>`;
}

function axis(series, everyDay) {
  if (everyDay) {
    const labels = series.map((day) => `<span>${escapeHtml(formatMonthDay(day.date))}</span>`).join("");
    return `<div class="axis days" aria-hidden="true">${labels}</div>`;
  }
  const first = series[0];
  const last = series[series.length - 1];
  return `<div class="axis" aria-hidden="true"><span>${escapeHtml(formatMonthDay(first.date))}</span><span>${escapeHtml(formatMonthDay(last.date))}</span></div>`;
}

function dataTable(caption, series) {
  const rows = series
    .map(
      (day) =>
        `<tr><td>${escapeHtml(formatChineseDate(day.date))}</td><td>${escapeHtml(formatCount(day.visits))}</td></tr>`,
    )
    .join("");
  return `<div class="sr"><table><caption>${escapeHtml(caption)}</caption><thead><tr><th>日期</th><th>访问</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function trend(title, series, everyDay) {
  const total = series.reduce((sum, day) => sum + day.visits, 0);
  const kind = everyDay ? "week" : "month";
  return `<section>
<div class="trend-head"><h2>${escapeHtml(title)}</h2><p class="trend-sum">${escapeHtml(formatCount(total))}</p></div>
${bars(series, kind)}
${axis(series, everyDay)}
${dataTable(title, series)}
</section>`;
}

export function renderDashboard(stats) {
  const pages = stats.pages
    .map((page) => {
      const detail = page.detail ? `<div class="detail">${escapeHtml(page.detail)}</div>` : "";
      return `<li><div class="who"><div class="name">${escapeHtml(page.label)}</div>${detail}</div><div class="count">${escapeHtml(formatCount(page.visits))}</div></li>`;
    })
    .join("");
  const empty = stats.total === 0 ? `<p class="quiet">还没有访问。</p>` : "";
  return shell({
    mode: "dash",
    body: `<header><h1>访问</h1>${logoutForm()}</header>
<p class="total">${escapeHtml(formatCount(stats.total))}</p>
<p class="total-label">总访问</p>
${empty}
<section>
<h2>各页</h2>
<ol class="pages">${pages}</ol>
</section>
${trend("近 7 日", stats.last7, true)}
${trend("近 30 日", stats.last30, false)}
<p class="note">按北京时间分日。每次打开记一次，不识别个人。练习和考试的作答不会出现在这里。</p>`,
  });
}

export function renderLogin(error) {
  const message =
    error === "rate"
      ? `<p class="error">试得太频繁，请稍后再来。</p>`
      : error === "password"
        ? `<p class="error">密码不正确。</p>`
        : "";
  return shell({
    mode: "login",
    body: `<header><h1>访问</h1></header>
<p class="lede">仅供站主查看。</p>
<form class="login" method="post" action="/dashboard">
<label class="sr" for="user">账号</label>
<input class="sr" id="user" name="username" value="owner" autocomplete="username" readonly>
<label for="password">密码</label>
<input id="password" name="password" type="password" autocomplete="current-password" maxlength="200" enterkeyhint="go" required>
${message}
<button class="enter" type="submit">进入</button>
</form>`,
  });
}

export function renderMessage(text) {
  return shell({
    mode: "login",
    body: `<header><h1>访问</h1></header><p class="lede">${escapeHtml(text)}</p>`,
  });
}
