import { createHash } from "node:crypto";
import { formatChineseDate, formatMonthDay } from "./pageviews.js";

// Tokens: paper #f4f7f8, ink #162028, muted #5c6c78, track #d5dee5,
// reach #2c3d4a, pass #0d6a56. IBM Plex Sans for Latin and numbers,
// Noto Sans SC for Chinese. One column. Bars grow only when a lesson opens.

const DASH_SCRIPT = `document.addEventListener('pageshow',function(e){if(e.persisted)location.reload()});
document.addEventListener('DOMContentLoaded',function(){
  requestAnimationFrame(function(){document.body.classList.add('ready');});
});
document.addEventListener('click',function(e){
  var lesson=e.target.closest('[data-lesson]');
  if(lesson){toggleLesson(lesson);return;}
  var btn=e.target.closest('[data-reveal]');
  if(btn){toggleReveal(btn);return;}
  var day=e.target.closest('[data-day]');
  if(day) showDay(day);
});
document.addEventListener('focusin',function(e){
  var day=e.target.closest('[data-day]');
  if(day) showDay(day);
});
function toggleLesson(btn){
  var panel=document.getElementById(btn.getAttribute('aria-controls'));
  var open=btn.getAttribute('aria-expanded')==='true';
  var all=document.querySelectorAll('[data-lesson]');
  for(var i=0;i<all.length;i++){
    if(all[i]===btn) continue;
    all[i].setAttribute('aria-expanded','false');
    var other=document.getElementById(all[i].getAttribute('aria-controls'));
    if(other){other.hidden=true;other.classList.remove('open');}
  }
  btn.setAttribute('aria-expanded',open?'false':'true');
  if(open){panel.classList.remove('open');panel.hidden=true;return;}
  panel.hidden=false;
  requestAnimationFrame(function(){requestAnimationFrame(function(){panel.classList.add('open');});});
}
function toggleReveal(btn){
  var panel=document.getElementById(btn.getAttribute('aria-controls'));
  var open=btn.getAttribute('aria-expanded')==='true';
  btn.setAttribute('aria-expanded',open?'false':'true');
  if(open){panel.hidden=true;panel.classList.remove('open');}
  else{panel.hidden=false;requestAnimationFrame(function(){panel.classList.add('open');});}
}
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
  --paper: #f4f7f8;
  --ink: #162028;
  --muted: #3e4e5a;
  --track: #c3d0d8;
  --reach: #2c3d4a;
  --pass: #0d6a56;
  --danger: #8f3434;
  --field: #ffffff;
}
@media (prefers-color-scheme: dark) {
  :root {
    color-scheme: dark;
    --paper: #141a1f;
    --ink: #e7eef2;
    --muted: #a7b6c0;
    --track: #243038;
    --reach: #c5d4de;
    --pass: #7dcebb;
    --danger: #f0b4b4;
    --field: #1c252c;
  }
}
* { box-sizing: border-box; }
html, body { margin: 0; }
body {
  min-height: 100vh;
  background: var(--paper);
  color: var(--ink);
  font-family: "IBM Plex Sans", "Noto Sans SC", "PingFang SC", "Source Han Sans SC", sans-serif;
  font-size: 17px;
  line-height: 1.45;
}
main { max-width: 36rem; margin: 0 auto; padding: 1.35rem 1.1rem 3.2rem; }
header { display: flex; align-items: center; justify-content: space-between; min-height: 2.6rem; }
h1 { margin: 0; font-size: 1.25rem; font-weight: 500; }
h2 { margin: 0 0 0.65rem; font-size: 1.05rem; font-weight: 500; }
button { font: inherit; color: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
button:focus-visible { outline: 2px solid var(--pass); outline-offset: 3px; }
button.logout {
  background: none;
  border: 0;
  color: var(--muted);
  font-size: 0.95rem;
  padding: 0.5rem 0 0.5rem 0.8rem;
}
button.logout:hover { color: var(--ink); }
button.logout:active { color: var(--pass); }
.total-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  margin-top: 1.1rem;
}
.total, .stage-count, .trend-sum, .meta { font-variant-numeric: tabular-nums; }
.total { margin: 0; font-size: 2.35rem; line-height: 1; font-weight: 500; }
.total-label, .quiet, .detail, .meta { color: var(--muted); }
.total-label, .quiet { margin: 0; }
.quiet { margin-top: 0.35rem; font-size: 0.92rem; }
.detail { display: block; margin-top: 0.12rem; font-size: 0.86rem; }
section { margin-top: 1.7rem; }
.lesson { margin: 0 0 0.35rem; }
.lesson-open {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.8rem;
  text-align: left;
  background: transparent;
  border: 0;
  border-radius: 8px;
  padding: 0.7rem 0.45rem;
  min-height: 3.1rem;
}
.lesson-open:hover { background: rgba(22, 32, 40, 0.05); }
.lesson-open:active { background: rgba(22, 32, 40, 0.08); }
.lesson-open[aria-expanded="true"] { background: rgba(13, 106, 86, 0.08); }
.lesson-copy { min-width: 0; }
.lesson-side { display: flex; align-items: center; gap: 0.7rem; flex: none; }
.name { font-size: 1.08rem; font-weight: 500; }
.chev {
  width: 0.45rem;
  height: 0.45rem;
  border-right: 2px solid var(--muted);
  border-bottom: 2px solid var(--muted);
  transform: rotate(45deg);
  transition: transform 200ms ease-out;
}
.lesson-open[aria-expanded="true"] .chev { transform: rotate(-135deg); }
.lesson-body[hidden] { display: none !important; }
.lesson-body { padding: 0.15rem 0.45rem 0.8rem; }
.pages, .path, .steps { list-style: none; margin: 0; padding: 0; }
.pages li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.8rem;
  padding: 0.45rem 0;
}
.who { min-width: 0; flex: 1; }
.meter {
  display: block;
  height: 0.55rem;
  margin-top: 0.38rem;
  background: var(--track);
  border-radius: 999px;
  overflow: hidden;
}
.meters { display: grid; gap: 0.28rem; margin-top: 0.4rem; }
.meters .meter { margin-top: 0; }
.fill {
  display: block;
  width: 0;
  height: 100%;
  background: var(--reach);
  border-radius: inherit;
  transition: width 280ms ease-out;
}
.fill.accent { background: var(--pass); }
.passed { display: block; width: var(--w); height: 100%; background: var(--pass); }
body.ready .pages .fill, .lesson-body.open .fill { width: var(--w); }
.reveal {
  width: 100%;
  display: block;
  text-align: left;
  background: transparent;
  border: 0;
  border-radius: 8px;
  padding: 0.55rem 0.2rem 0.2rem;
}
.reveal:hover { background: rgba(22, 32, 40, 0.04); }
.reveal:active { background: rgba(22, 32, 40, 0.07); }
.reveal[aria-expanded="true"] { background: rgba(13, 106, 86, 0.07); }
.stage-line { display: flex; justify-content: space-between; align-items: baseline; gap: 0.75rem; }
.stage { font-size: 1rem; }
.stage-count { font-size: 1.2rem; line-height: 1; font-weight: 500; }
.callout { display: grid; grid-template-rows: 0fr; }
.callout[hidden] { display: none !important; }
.callout.open { grid-template-rows: 1fr; transition: grid-template-rows 180ms ease-out; }
.callout p { min-height: 0; overflow: hidden; margin: 0; padding: 0.2rem 0.2rem 0.45rem; color: var(--pass); }
p.callout { display: block; margin: 0.4rem 0 0; color: var(--pass); font-variant-numeric: tabular-nums; }
.trend-head { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; }
.trend-head h2 { margin: 0; }
.trend-sum { margin: 0; font-size: 1.35rem; font-weight: 500; }
.chart { display: flex; align-items: flex-end; height: 5.2rem; gap: 0.35rem; margin-top: 0.7rem; }
.chart.month { gap: 2px; height: 4.2rem; }
.chart button {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  min-height: 4px;
  border: 0;
  padding: 0;
  background: var(--reach);
  border-radius: 3px 3px 0 0;
}
.chart button::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 2.6rem; }
.chart button:hover { background: var(--pass); }
.chart button:active, .chart button.is-on { background: var(--pass); }
.chart button.empty { height: 4px; background: var(--track); }
.chart button.empty:hover, .chart button.empty.is-on { background: var(--muted); }
.axis {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.2rem;
  height: auto;
  margin-top: 0.35rem;
  color: var(--muted);
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
}
.axis.week span { flex: 1 1 0; text-align: center; }
.lesson-body h2 { margin-top: 1.35rem; }
p.callout { display: block; margin: 0.45rem 0 0; min-height: 1.35rem; }
.note { margin: 1.8rem 0 0; color: var(--muted); font-size: 0.92rem; }
body.login main { padding-top: 11vh; }
.lede { margin: 0.55rem 0 0; color: var(--muted); }
form.login { margin-top: 1.5rem; }
label { display: block; margin-bottom: 0.35rem; color: var(--muted); }
input[type="password"] {
  width: 100%;
  appearance: none;
  font: inherit;
  font-size: 1.15rem;
  padding: 0.75rem 0.8rem;
  color: var(--ink);
  background: var(--field);
  border: 1px solid var(--track);
  border-radius: 8px;
}
input[type="password"]:hover { border-color: var(--muted); }
input[type="password"]:focus { outline: 2px solid var(--pass); outline-offset: 1px; border-color: var(--pass); }
input[aria-invalid="true"] { border-color: var(--danger); }
button.enter {
  width: 100%;
  margin-top: 0.9rem;
  font-size: 1.02rem;
  font-weight: 500;
  padding: 0.8rem 1rem;
  background: var(--ink);
  color: var(--paper);
  border: 0;
  border-radius: 8px;
}
button.enter:hover { background: var(--pass); }
button.enter:active { background: var(--reach); }
.error { margin: 0.75rem 0 0; color: var(--danger); }
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
@media (prefers-reduced-motion: reduce) {
  .fill, .chev, .callout, .callout.open { transition: none; }
  .fill { width: var(--w); }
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
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500&family=Noto+Sans+SC:wght@400;500&display=swap" rel="stylesheet">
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

function logoutForm(action) {
  return `<form method="post" action="${escapeHtml(action)}"><button class="logout" type="submit" name="logout" value="1">退出</button></form>`;
}

function reveal(label, countHtml, bar, callout) {
  revealSeq += 1;
  const id = `r${revealSeq}`;
  return `<li>
<button type="button" class="reveal" data-reveal aria-expanded="false" aria-controls="${id}">
<span class="stage-line">${label}<span class="stage-count">${countHtml}</span></span>
${bar}
</button>
<div class="callout" id="${id}" hidden><p>${callout}</p></div>
</li>`;
}

function meter(width, passWidth, accent) {
  const pass = passWidth == null ? "" : `<span class="passed" style="width:${passWidth}%"></span>`;
  const tone = accent ? "fill accent" : "fill";
  return `<span class="meter" aria-hidden="true"><span class="${tone}" style="--w:${width}%">${pass}</span></span>`;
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
  revealSeq += 1;
  const panelId = `lesson${revealSeq}`;
  const stages = [
    ["打开课程", lesson.open, false],
    ["进入练习", lesson.practice, false],
    ["完成练习", lesson.practiceDone, true],
    ["开始考试", lesson.examStart, false],
    ["完成考试", lesson.examDone, true],
    ["完成课程", lesson.lessonDone, true],
  ];
  const max = Math.max(...stages.map((stage) => stage[1]), 0);
  const rows = stages
    .map(([name, count, accent], index) => {
      const width = max ? Math.round((count / max) * 100) : 0;
      const previous = index === 0 ? null : stages[index - 1][1];
      return reveal(
        `<span class="stage">${escapeHtml(name)}</span>`,
        escapeHtml(formatCount(count)),
        meter(width, null, accent),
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
      const enterWidth = maxOpen ? Math.round((step.open / maxOpen) * 100) : 0;
      const passWidth = maxOpen ? Math.round((step.pass / maxOpen) * 100) : 0;
      return reveal(
        `<span class="stage">步骤 ${step.step}</span><span class="meta">进入 ${escapeHtml(formatCount(step.open))}</span>`,
        escapeHtml(`通过 ${formatCount(step.pass)}`),
        `<span class="meters">${meter(enterWidth, null, false)}${meter(passWidth, null, true)}</span>`,
        escapeHtml(`进入 ${formatCount(step.open)} 次，通过 ${formatCount(step.pass)} 次。`),
      );
    })
    .join("");
  const detail = lesson.detail ? `<span class="detail">${escapeHtml(lesson.detail)}</span>` : "";
  return `<article class="lesson">
<button type="button" class="lesson-open" data-lesson aria-expanded="false" aria-controls="${panelId}">
<span class="lesson-copy"><span class="name">${escapeHtml(lesson.label)}</span>${detail}</span>
<span class="lesson-side"><span class="stage-count">${escapeHtml(formatCount(lesson.open))}</span><span class="chev" aria-hidden="true"></span></span>
</button>
<div class="lesson-body" id="${panelId}" hidden>
<ol class="path">${rows}</ol>
${average}
<h2>步骤</h2>
<p class="quiet">墨色是进入，绿色是通过。</p>
<ol class="steps">${steps}</ol>
</div>
</article>`;
}

function bars(series, noteId) {
  const max = Math.max(...series.map((day) => day.visits), 0);
  return series
    .map((day) => {
      const label = `${formatChineseDate(day.date)}，${formatCount(day.visits)} 次`;
      const empty = !day.visits || max === 0;
      const height = empty ? "" : ` style="height:${Math.max(8, Math.round((day.visits / max) * 100))}%"`;
      return `<button type="button" class="${empty ? "empty" : ""}" data-day="${escapeHtml(day.date)}" data-note="${noteId}" data-label="${escapeHtml(label)}" aria-label="${escapeHtml(label)}"${height}></button>`;
    })
    .join("");
}

function axis(series, everyDay) {
  if (everyDay) {
    return `<div class="axis week" aria-hidden="true">${series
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
  const kind = everyDay ? "chart" : "chart month";
  return `<section>
<div class="trend-head"><h2>${escapeHtml(title)}</h2><p class="trend-sum">${escapeHtml(formatCount(total))}</p></div>
<div class="${kind}">${bars(series, noteId)}</div>
${axis(series, everyDay)}
<p class="callout" id="${noteId}" hidden></p>
${dataTable(title, series)}
</section>`;
}

export function renderDashboard(stats, action) {
  revealSeq = 0;
  const maxVisits = Math.max(...stats.pages.map((page) => page.visits), 0);
  const pages = stats.pages
    .map((page) => {
      const width = maxVisits ? Math.round((page.visits / maxVisits) * 100) : 0;
      const detail = page.detail ? `<span class="detail">${escapeHtml(page.detail)}</span>` : "";
      return `<li><div class="who"><span class="name">${escapeHtml(page.label)}</span>${detail}${meter(width, null, false)}</div><span class="stage-count">${escapeHtml(formatCount(page.visits))}</span></li>`;
    })
    .join("");
  const empty = stats.total === 0 ? `<p class="quiet">还没有访问。</p>` : "";
  const lessons = (stats.lessons || []).map(lessonBlock).join("");
  return shell({
    mode: "dash",
    body: `<header><h1>访问</h1>${logoutForm(action)}</header>
<div class="total-row"><p class="total">${escapeHtml(formatCount(stats.total))}</p><p class="total-label">总访问</p></div>
${empty}
<section>
<h2>课程</h2>
${lessons}
</section>
<section>
<h2>各页</h2>
<ul class="pages">${pages}</ul>
</section>
${trend("近 7 日", stats.last7, true, "note7")}
${trend("近 30 日", stats.last30, false, "note30")}
<p class="note">按北京时间分日。每次打开记一次，不识别个人。练习和考试的作答不会出现在这里。刷新会重新算作一次访问。</p>`,
  });
}

export function renderLogin(error, action) {
  const message =
    error === "rate"
      ? `<p class="error" role="alert">试得太频繁，请稍后再来。</p>`
      : error === "password"
        ? `<p class="error" role="alert">密码不正确。</p>`
        : "";
  const invalid = error === "password" ? ` aria-invalid="true"` : "";
  return shell({
    mode: "login",
    body: `<header><h1>访问</h1></header>
<p class="lede">仅供站主查看。</p>
<form class="login" method="post" action="${escapeHtml(action)}">
<label class="sr" for="user">账号</label>
<input class="sr" id="user" name="username" value="owner" autocomplete="username" readonly>
<label for="password">密码</label>
<input id="password" name="password" type="password" autocomplete="current-password" maxlength="200" enterkeyhint="go" required${invalid}>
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
