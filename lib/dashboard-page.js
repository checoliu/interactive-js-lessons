import { createHash } from "node:crypto";
import { formatChineseDate, formatMonthDay } from "./pageviews.js";

const DASH_SCRIPT = `document.addEventListener('pageshow',function(e){if(e.persisted)location.reload()});
document.addEventListener('click',function(e){
  var btn=e.target.closest('[data-reveal]');
  if(btn){
    var panel=document.getElementById(btn.getAttribute('aria-controls'));
    var open=btn.getAttribute('aria-expanded')==='true';
    btn.setAttribute('aria-expanded',open?'false':'true');
    if(open){panel.hidden=true;panel.classList.remove('open');}
    else{panel.hidden=false;requestAnimationFrame(function(){panel.classList.add('open');});}
    return;
  }
  var day=e.target.closest('[data-day]');
  if(day) showDay(day);
});
document.addEventListener('focusin',function(e){
  var day=e.target.closest('[data-day]');
  if(day) showDay(day);
});
function showDay(day){
  var note=document.getElementById(day.getAttribute('data-note'));
  if(!note) return;
  note.hidden=false;
  note.textContent=day.getAttribute('data-label');
  note.classList.add('open');
  var bars=day.parentNode.querySelectorAll('[data-day]');
  for(var i=0;i<bars.length;i++) bars[i].classList.toggle('is-on',bars[i]===day);
}`;

const DASH_HASH = createHash("sha256").update(DASH_SCRIPT).digest("base64");

export function dashboardCsp() {
  return [
    "default-src 'none'",
    `script-src 'sha256-${DASH_HASH}'`,
    "style-src 'unsafe-inline' https://fonts.googleapis.com",
    "style-src-attr 'unsafe-inline'",
    "font-src https://fonts.gstatic.com",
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

function pretty(value) {
  if (Math.abs(value - Math.round(value)) < 0.05) return formatCount(Math.round(value));
  return value.toFixed(1);
}

let revealSeq = 0;

const CSS = `
:root {
  color-scheme: light;
  --ground: #e7eef3;
  --ink: #17212b;
  --muted: #3d4e5c;
  --line: #c5d3de;
  --pen: #0f5f78;
  --pen-soft: #b7d0dc;
  --track: #d5e2ea;
  --paper: #f4f8fa;
  --danger: #8e2f2f;
}
@media (prefers-color-scheme: dark) {
  :root {
    color-scheme: dark;
    --ground: #12181e;
    --ink: #e7eef3;
    --muted: #a9bccd;
    --line: #2c3b48;
    --pen: #8ec5d6;
    --pen-soft: #1e4d5e;
    --track: #24323c;
    --paper: #12181e;
    --danger: #f0b2b2;
  }
}
* { box-sizing: border-box; }
html, body { margin: 0; }
body {
  min-height: 100vh;
  background: var(--ground);
  color: var(--ink);
  font-family: "IBM Plex Sans", "IBM Plex Sans SC", "PingFang SC", "Noto Sans SC", "Noto Sans CJK SC", sans-serif;
  font-size: 17px;
  line-height: 1.45;
  text-rendering: optimizeLegibility;
}
main { max-width: 34rem; margin: 0 auto; padding: 1.5rem 1.15rem 3.4rem; }
header { display: flex; align-items: center; justify-content: space-between; min-height: 2.4rem; }
h1 { margin: 0; font-size: 1.35rem; font-weight: 500; }
h2 { margin: 0 0 0.55rem; font-size: 1.12rem; font-weight: 500; }
section h2:not(:first-child) { margin-top: 1.2rem; }
button, summary { font: inherit; color: inherit; }
button { cursor: pointer; -webkit-tap-highlight-color: transparent; }
button:focus-visible, summary:focus-visible { outline: 2px solid var(--pen); outline-offset: 3px; }
button.logout {
  font-size: 0.95rem;
  color: var(--muted);
  background: none;
  border: 0;
  padding: 0.45rem 0 0.45rem 0.75rem;
}
.total-row { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; margin-top: 1.15rem; }
.total { margin: 0; font-size: 2.7rem; line-height: 0.95; font-weight: 500; font-variant-numeric: tabular-nums; }
.total-label, .quiet, .detail { color: var(--muted); }
.total-label { margin: 0; }
.quiet { margin: 0.45rem 0 0; font-size: 0.92rem; }
.detail { margin: 0.15rem 0 0.7rem; font-size: 0.88rem; }
section { margin-top: 1.8rem; }
.pages, .path, .steps { list-style: none; margin: 0; padding: 0; }
.pages li { display: flex; justify-content: space-between; align-items: center; gap: 0.8rem; padding: 0.55rem 0; }
.who { min-width: 0; flex: 1; }
.name { font-size: 1.05rem; }
.meter {
  display: block;
  height: 0.62rem;
  margin-top: 0.35rem;
  background: var(--track);
  border-radius: 999px;
  overflow: hidden;
}
.fill { display: block; height: 100%; background: var(--pen); border-radius: inherit; }
.meter.enter .fill { background: var(--pen-soft); }
.passed { display: block; height: 100%; background: var(--pen); }
.reveal {
  width: 100%;
  display: block;
  text-align: left;
  background: transparent;
  border: 0;
  padding: 0.62rem 0 0.15rem;
}
.stage-line { display: flex; justify-content: space-between; align-items: baseline; gap: 0.75rem; }
.stage { font-size: 1.02rem; }
.meta { color: var(--muted); font-variant-numeric: tabular-nums; font-size: 0.92rem; }
.stage-count { font-size: 1.28rem; line-height: 1; font-variant-numeric: tabular-nums; }
.callout { display: grid; grid-template-rows: 0fr; }
.callout[hidden] { display: none !important; }
.callout.open { grid-template-rows: 1fr; transition: grid-template-rows 160ms ease; }
.callout p { min-height: 0; overflow: hidden; margin: 0; padding: 0.28rem 0 0.45rem; color: var(--pen); }
p.callout { display: block; margin: 0.35rem 0 0; color: var(--pen); }
.trend-head { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; }
.trend-head h2 { margin: 0; }
.trend-sum { margin: 0; font-size: 1.45rem; line-height: 1; font-variant-numeric: tabular-nums; }
.days {
  display: flex;
  align-items: flex-end;
  height: 5.4rem;
  gap: 0.35rem;
  margin-top: 0.7rem;
}
.days.month { gap: 2px; height: 4.4rem; }
.days button {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  border: 0;
  padding: 0;
  background: var(--pen);
  border-radius: 3px 3px 0 0;
}
.days button::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 2.5rem; }
.days button.is-on { background: var(--ink); }
.days button.empty { height: 3px; background: var(--track); }
.axis, .axis.days {
  display: flex;
  justify-content: space-between;
  gap: 0.25rem;
  margin-top: 0.35rem;
  color: var(--muted);
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
}
.axis.days span { flex: 1 1 0; text-align: center; }
.note { margin: 2rem 0 0; color: var(--muted); font-size: 0.92rem; }
body.login main { padding-top: 12vh; }
.lede { margin: 0.7rem 0 0; color: var(--muted); }
form.login { margin-top: 1.6rem; }
label { display: block; margin-bottom: 0.25rem; color: var(--muted); }
input[type="password"] {
  width: 100%;
  appearance: none;
  font: inherit;
  font-size: 1.25rem;
  padding: 0.55rem 0;
  color: var(--ink);
  background: transparent;
  border: 0;
  border-bottom: 2px solid var(--pen);
  border-radius: 0;
}
input[type="password"]:focus { outline: none; }
button.enter {
  width: 100%;
  margin-top: 1.25rem;
  font-size: 1.05rem;
  padding: 0.85rem 1rem;
  background: var(--pen);
  color: var(--paper);
  border: 0;
  border-radius: 4px;
}
.error { margin: 0.85rem 0 0; color: var(--danger); }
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
@media (prefers-reduced-motion: reduce) {
  .callout, .callout.open { transition: none; }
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
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+SC:wght@400;500&family=IBM+Plex+Sans:wght@400;500&display=swap" rel="stylesheet">
<style>${CSS}</style>
</head>
<body class="${mode}">
<main>
${body}
</main>
<script>${DASH_SCRIPT}</script>
</body>
</html>`;
}

function logoutForm() {
  return `<form method="post" action="/dashboard"><button class="logout" type="submit" name="logout" value="1">退出</button></form>`;
}

function reveal(label, countHtml, meter, callout) {
  revealSeq += 1;
  const id = `r${revealSeq}`;
  return `<li>
<button type="button" class="reveal" data-reveal aria-expanded="false" aria-controls="${id}">
<span class="stage-line">${label}<span class="stage-count">${countHtml}</span></span>
${meter}
</button>
<div class="callout" id="${id}" hidden><p>${callout}</p></div>
</li>`;
}

function meter(width, passWidth) {
  const pass = passWidth == null ? "" : `<span class="passed" style="width:${passWidth}%"></span>`;
  return `<span class="meter" aria-hidden="true"><span class="fill" style="width:${width}%">${pass}</span></span>`;
}

function stageCopy(name, count, previous) {
  const base = `${formatCount(count)} 次${name}`;
  if (previous == null) return base;
  const delta = previous - count;
  if (delta > 0) return `${base}，比上一段少 ${formatCount(delta)}`;
  if (delta < 0) return `${base}，比上一段多 ${formatCount(-delta)}`;
  return `${base}，和上一段一样`;
}

function lessonBlock(lesson) {
  const stages = [
    ["打开课程", lesson.open],
    ["进入练习", lesson.practice],
    ["完成练习", lesson.practiceDone],
    ["开始考试", lesson.examStart],
    ["完成考试", lesson.examDone],
    ["完成课程", lesson.lessonDone],
  ];
  const max = Math.max(...stages.map((stage) => stage[1]), 0);
  const rows = stages
    .map(([name, count], index) => {
      const width = max ? Math.round((count / max) * 100) : 0;
      const previous = index === 0 ? null : stages[index - 1][1];
      return reveal(
        `<span class="stage">${escapeHtml(name)}</span>`,
        escapeHtml(formatCount(count)),
        meter(width),
        escapeHtml(stageCopy(name, count, previous)),
      );
    })
    .join("");
  const average =
    lesson.examDone > 0
      ? `<p class="quiet">平均答对 ${escapeHtml(pretty(lesson.examCorrect / lesson.examDone))} / ${escapeHtml(pretty(lesson.examQuestions / lesson.examDone))}</p>`
      : "";
  const maxOpen = Math.max(...lesson.steps.map((step) => step.open), 0);
  const steps = lesson.steps
    .map((step) => {
      const width = maxOpen ? Math.round((step.open / maxOpen) * 100) : 0;
      const passWidth = step.open ? Math.round((step.pass / step.open) * 100) : 0;
      return reveal(
        `<span class="stage">步骤 ${step.step}</span><span class="meta">进入 ${escapeHtml(formatCount(step.open))}</span>`,
        escapeHtml(`通过 ${formatCount(step.pass)}`),
        meter(width, passWidth).replace('class="meter"', 'class="meter enter"'),
        escapeHtml(`进入 ${formatCount(step.open)} 次，通过 ${formatCount(step.pass)} 次。`),
      );
    })
    .join("");
  const detail = lesson.detail ? `<p class="detail">${escapeHtml(lesson.detail)}</p>` : "";
  return `<section>
<h2>${escapeHtml(lesson.label)}</h2>
${detail}
<ol class="path">${rows}</ol>
${average}
<h2>步骤</h2>
<p class="quiet">浅色是进入，深色是通过。</p>
<ol class="steps">${steps}</ol>
</section>`;
}

function bars(series, noteId) {
  const max = Math.max(...series.map((day) => day.visits), 0);
  return series
    .map((day) => {
      const label = `${formatChineseDate(day.date)}，${formatCount(day.visits)} 次`;
      if (!day.visits || max === 0) {
        return `<button type="button" class="empty" data-day="${escapeHtml(day.date)}" data-note="${noteId}" data-label="${escapeHtml(label)}" aria-label="${escapeHtml(label)}"></button>`;
      }
      const height = Math.max(8, Math.round((day.visits / max) * 100));
      return `<button type="button" data-day="${escapeHtml(day.date)}" data-note="${noteId}" data-label="${escapeHtml(label)}" aria-label="${escapeHtml(label)}" style="height:${height}%"></button>`;
    })
    .join("");
}

function axis(series, everyDay) {
  if (everyDay) {
    return `<div class="axis days" aria-hidden="true">${series
      .map((day) => `<span>${escapeHtml(formatMonthDay(day.date))}</span>`)
      .join("")}</div>`;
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

function trend(title, series, everyDay, noteId) {
  const total = series.reduce((sum, day) => sum + day.visits, 0);
  const kind = everyDay ? "days" : "days month";
  return `<section>
<div class="trend-head"><h2>${escapeHtml(title)}</h2><p class="trend-sum">${escapeHtml(formatCount(total))}</p></div>
<div class="${kind}">${bars(series, noteId)}</div>
${axis(series, everyDay)}
<p class="callout" id="${noteId}" hidden></p>
${dataTable(title, series)}
</section>`;
}

export function renderDashboard(stats) {
  revealSeq = 0;
  const maxVisits = Math.max(...stats.pages.map((page) => page.visits), 0);
  const pages = stats.pages
    .map((page) => {
      const width = maxVisits ? Math.round((page.visits / maxVisits) * 100) : 0;
      const detail = page.detail ? `<div class="detail">${escapeHtml(page.detail)}</div>` : "";
      return `<li><div class="who"><div class="name">${escapeHtml(page.label)}</div>${detail}${meter(width)}</div><div class="stage-count">${escapeHtml(formatCount(page.visits))}</div></li>`;
    })
    .join("");
  const empty = stats.total === 0 ? `<p class="quiet">还没有访问。</p>` : "";
  const lessons = (stats.lessons || []).map(lessonBlock).join("");
  return shell({
    mode: "dash",
    body: `<header><h1>访问</h1>${logoutForm()}</header>
<div class="total-row"><p class="total">${escapeHtml(formatCount(stats.total))}</p><p class="total-label">总访问</p></div>
${empty}
${lessons}
<section>
<h2>各页</h2>
<ul class="pages">${pages}</ul>
</section>
${trend("近 7 日", stats.last7, true, "note7")}
${trend("近 30 日", stats.last30, false, "note30")}
<p class="note">按北京时间分日。每次打开记一次，不识别个人。练习和考试的作答不会出现在这里。刷新会重新算作一次访问。</p>`,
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
