import { createHash } from "node:crypto";
import { GITHUB_FULL_NAME } from "./github-public.js";
import { COURSE_LESSONS, describePath } from "./pageviews.js";

const DASH_SCRIPT = `(function () {
  document.addEventListener("pageshow", function (e) {
    if (e.persisted) location.reload();
  });
  var cols = document.getElementById("cols");
  if (!cols) return;
  var state = { course: null, github: null, mode: "browse", view: "both" };
  function qs(sel) { return document.querySelector(sel); }
  function qsa(sel) { return document.querySelectorAll(sel); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      if (c === "&") return "&amp;";
      if (c === "<") return "&lt;";
      if (c === ">") return "&gt;";
      return "&quot;";
    });
  }
  function buttons(side) {
    return qsa('.item-open[data-side="' + side + '"]');
  }
  function button(side, id) {
    if (!id) return null;
    var all = buttons(side);
    for (var i = 0; i < all.length; i++) {
      if (all[i].getAttribute("data-item") === id) return all[i];
    }
    return null;
  }
  function setOpen(side, id) {
    var all = buttons(side);
    for (var i = 0; i < all.length; i++) {
      var btn = all[i];
      var on = !!(id && btn.getAttribute("data-item") === id);
      btn.setAttribute("aria-expanded", on ? "true" : "false");
      var body = document.getElementById(btn.getAttribute("aria-controls"));
      if (body) body.hidden = !on;
    }
  }
  function syncCompare() {
    var ready = !!(state.course && state.github);
    var all = qsa("[data-compare]");
    for (var i = 0; i < all.length; i++) {
      all[i].hidden = !ready;
      all[i].classList.toggle("ready", ready);
    }
  }
  function renderBar() {
    var pairs = [["course", "slotCourse", "课程"], ["github", "slotGh", "GitHub"]];
    for (var i = 0; i < pairs.length; i++) {
      var side = pairs[i][0];
      var el = document.getElementById(pairs[i][1]);
      var btn = button(side, state[side]);
      el.classList.toggle("on", !!btn);
      el.disabled = !btn;
      el.querySelector(".v").textContent = btn ? btn.getAttribute("data-short") : pairs[i][2];
    }
    var both = !!(state.course && state.github);
    var cmp = document.getElementById("cmpBtn");
    if (state.mode === "compare") {
      cmp.textContent = "返回";
      cmp.disabled = false;
      cmp.classList.add("ghost");
    } else {
      cmp.textContent = "对照";
      cmp.disabled = !both;
      cmp.classList.remove("ghost");
    }
  }
  function renderPane(side) {
    var pane = document.getElementById(side === "course" ? "paneCourse" : "paneGh");
    var btn = button(side, state[side]);
    if (!btn) { pane.innerHTML = ""; return; }
    var body = document.getElementById(btn.getAttribute("aria-controls"));
    var badge = btn.querySelector(".badge");
    var name = btn.querySelector(".name");
    var detail = btn.querySelector(".detail");
    var items = buttons(side);
    var switches = "";
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var id = item.getAttribute("data-item");
      var label = side === "course" ? item.getAttribute("data-switch") : item.getAttribute("data-short");
      switches += '<button type="button" data-switch="' + esc(id) + '" data-side="' + side + '" aria-pressed="' + (id === state[side]) + '">' + esc(label) + "</button>";
    }
    var kind = side === "course" ? "课程访问" : "GitHub";
    pane.innerHTML = '<div class="pane-head">' + (badge ? badge.outerHTML : "") +
      '<span class="pc-copy"><span class="pk">' + kind + "</span><h3>" + esc(name ? name.textContent : "") +
      '</h3><span class="pd">' + esc(detail ? detail.textContent : "") + "</span></span></div>" +
      '<div class="pane-switch" role="group" aria-label="' + kind + '">' + switches + "</div>" +
      '<div class="item-body">' + (body ? body.innerHTML : "") + "</div>";
  }
  function isPhone() { return window.matchMedia("(max-width: 959px)").matches; }
  function renderDock() {
    var dock = document.getElementById("dock");
    var any = state.course || state.github;
    var show = isPhone() && !!any;
    dock.classList.toggle("show", show);
    document.body.classList.toggle("docked", show);
    var both = !!(state.course && state.github);
    var all = dock.querySelectorAll("button");
    for (var i = 0; i < all.length; i++) {
      var b = all[i];
      var go = b.getAttribute("data-go");
      if (go === "compare") {
        b.disabled = !both;
        b.textContent = "对照";
      } else {
        var open = button(go, state[go]);
        b.disabled = !open;
        b.textContent = open ? open.getAttribute("data-short") : (go === "course" ? "课程" : "GitHub");
      }
      var on = false;
      if (state.mode === "compare") on = go === "compare" ? state.view === "both" : state.view === go;
      b.classList.toggle("on", on);
    }
  }
  function render() {
    var cmp = state.mode === "compare";
    cols.hidden = cmp;
    document.getElementById("cmpView").hidden = !cmp;
    if (cmp) {
      renderPane("course");
      renderPane("github");
      document.getElementById("cmpGrid").setAttribute("data-view", state.view);
      var segs = qsa(".seg button");
      for (var i = 0; i < segs.length; i++) {
        segs[i].setAttribute("aria-pressed", segs[i].getAttribute("data-view") === state.view ? "true" : "false");
      }
    } else {
      setOpen("course", state.course);
      setOpen("github", state.github);
    }
    syncCompare();
    renderBar();
    renderDock();
  }
  function scrollToItem(id) {
    var el = qs('.item-open[data-item="' + id + '"]');
    if (!el) return;
    var r = el.getBoundingClientRect();
    if (r.top < 60 || r.bottom > window.innerHeight - 70) {
      window.scrollTo({ top: r.top + window.scrollY - 80, behavior: "smooth" });
    }
  }
  function openItem(side, id) {
    state[side] = state[side] === id ? null : id;
    if (state.mode === "compare" && !(state.course && state.github)) state.mode = "browse";
    render();
    if (state[side] && state.mode !== "compare") scrollToItem(state[side]);
  }
  function enterCompare() {
    if (!(state.course && state.github)) return;
    state.mode = "compare";
    state.view = "both";
    render();
    window.scrollTo({ top: 0 });
  }
  function exitCompare() {
    state.mode = "browse";
    render();
    window.scrollTo({ top: 0 });
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t || t.disabled) return;
    if (t.hasAttribute("data-fold")) {
      var open = t.getAttribute("aria-expanded") === "true";
      t.setAttribute("aria-expanded", open ? "false" : "true");
      var panel = document.getElementById(t.getAttribute("aria-controls"));
      if (panel) panel.hidden = open;
      return;
    }
    if (t.classList.contains("item-open")) {
      openItem(t.getAttribute("data-side"), t.getAttribute("data-item"));
      return;
    }
    if (t.hasAttribute("data-compare")) { enterCompare(); return; }
    if (t.hasAttribute("data-jump-gh")) {
      var target = t.getAttribute("data-jump-gh");
      if (!button("github", target)) return;
      state.github = target;
      render();
      if (state.mode !== "compare" && !isPhone()) scrollToItem(target);
      return;
    }
    if (t.hasAttribute("data-switch")) {
      state[t.getAttribute("data-side")] = t.getAttribute("data-switch");
      render();
      return;
    }
    if (t.id === "cmpBtn") {
      if (state.mode === "compare") exitCompare();
      else enterCompare();
      return;
    }
    if (t.id === "slotCourse" && state.course) {
      if (state.mode === "compare") state.mode = "browse";
      openItem("course", state.course);
      return;
    }
    if (t.id === "slotGh" && state.github) {
      if (state.mode === "compare") state.mode = "browse";
      openItem("github", state.github);
      return;
    }
    if (t.closest(".seg")) {
      state.view = t.getAttribute("data-view");
      render();
      return;
    }
    if (t.closest("#dock")) {
      var go = t.getAttribute("data-go");
      if (go === "compare") {
        if (state.mode === "compare") { state.view = "both"; render(); window.scrollTo({ top: 0 }); }
        else enterCompare();
        return;
      }
      if (state.mode === "compare") {
        state.view = go;
        render();
        window.scrollTo({ top: 0 });
        return;
      }
      if (state[go]) scrollToItem(state[go]);
    }
  });
  window.addEventListener("resize", renderDock);
  render();
})();`;

export function dashboardScript() {
  return DASH_SCRIPT;
}

export function dashboardCsp(script = "") {
  const scriptSrc = script
    ? `script-src 'sha256-${createHash("sha256").update(script).digest("base64")}'`
    : "script-src 'none'";
  return [
    "default-src 'none'",
    scriptSrc,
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

const CSS = `
:root {
  color-scheme: light;
  --paper: #f6f7f9; --card: #ffffff; --ink: #1f2937; --muted: #6b7280; --faint: #9ca3af;
  --line: #e6e8ec; --track: #eceef2;
  --blue: #5b84c4; --blue-ink: #3f6499; --blue-soft: #eaf0f9; --blue-mid: #a9bfdf;
  --green: #5a9e78; --green-ink: #3d7a59; --green-soft: #e8f3ec;
  --red: #c97070; --red-ink: #a34f4f; --red-soft: #f8eaea;
  --shadow: 0 1px 2px rgba(16, 24, 40, 0.04), 0 4px 14px -8px rgba(16, 24, 40, 0.10);
  --open-bg: #fbfcfe; --edge: #c9d7ec;
}
@media (prefers-color-scheme: dark) {
  :root {
    color-scheme: dark;
    --paper: #111418; --card: #181c22; --ink: #e6e9ee; --muted: #9aa3b2; --faint: #6b7484;
    --line: #262c35; --track: #232932; --blue: #7fa3d8; --blue-ink: #9dbbe6; --blue-soft: #1d2838; --blue-mid: #4d6a96;
    --green: #7cbd97; --green-ink: #95d0ac; --green-soft: #1a2c22; --red: #d98c8c; --red-ink: #e6a3a3; --red-soft: #33201f;
    --shadow: none; --open-bg: #1b2027; --edge: #2f4360;
  }
}
* { box-sizing: border-box; }
html, body { margin: 0; }
body {
  min-height: 100vh; background: var(--paper); color: var(--ink);
  font-family: "IBM Plex Sans", "Noto Sans SC", "Noto Sans CJK SC", "PingFang SC", sans-serif;
  font-size: 16px; line-height: 1.45; -webkit-font-smoothing: antialiased;
}
button { font: inherit; color: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
button:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }
a { color: var(--blue-ink); text-decoration: none; }
a:hover { text-decoration: underline; }
[hidden] { display: none !important; }
code { font-family: "IBM Plex Mono", ui-monospace, monospace; }
main { max-width: 44rem; margin: 0 auto; padding: 1.1rem 1rem 6rem; }
@media (min-width: 960px) { main { max-width: 76rem; padding: 1.6rem 1.5rem 4rem; } }
header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 2.8rem; }
header form { margin: 0; }
.brand { display: flex; align-items: baseline; gap: 0.55rem; min-width: 0; }
h1 { margin: 0; font-size: 1.3rem; font-weight: 600; letter-spacing: -0.01em; }
.brand small { color: var(--muted); font-size: 0.8rem; }
.logout { background: var(--card); border: 1px solid var(--line); border-radius: 999px; color: var(--muted); font-size: 0.88rem; padding: 0.38rem 0.9rem; }
.cmp-bar {
  display: flex; align-items: center; gap: 0.5rem; margin-top: 0.9rem;
  padding: 0.45rem 0.5rem;
  background: var(--card); border: 1px solid var(--line); border-radius: 14px; box-shadow: var(--shadow);
}
.slot {
  flex: 1 1 0; min-width: 0; display: flex; align-items: center; gap: 0.5rem;
  border: 1px dashed var(--line); border-radius: 10px; padding: 0.35rem 0.65rem; background: transparent; text-align: left;
  min-height: 2.5rem;
}
.slot:disabled { cursor: default; }
.slot.on { border-style: solid; border-color: var(--edge); background: var(--blue-soft); }
.slot .k { flex: none; font-size: 0.7rem; color: var(--faint); font-weight: 500; }
.slot.on .k { color: var(--blue-ink); }
.slot .v { min-width: 0; font-size: 0.88rem; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--faint); }
.slot.on .v { color: var(--ink); }
.cmp-vs { flex: none; color: var(--faint); font-size: 0.9rem; }
.cmp-btn {
  flex: none; border: 0; border-radius: 10px; padding: 0.5rem 1.05rem; font-weight: 600; font-size: 0.88rem;
  background: var(--blue-ink); color: #fff;
}
.cmp-btn:disabled { background: var(--track); color: var(--faint); cursor: default; }
.cmp-btn.ghost { background: var(--card); color: var(--muted); border: 1px solid var(--line); font-weight: 500; }
@media (max-width: 600px) {
  .cmp-bar { gap: 0.35rem; }
  .slot { padding: 0.35rem 0.55rem; }
  .slot .k { display: none; }
  .cmp-btn { padding: 0.5rem 0.85rem; }
}
.cols { display: grid; gap: 1.5rem; margin-top: 1.2rem; }
.col, .strip, .st, .list, .item, .item-open, .tiles, .tile, .steps4, .stp4, .pair, .kinds, .kind, .figs, .fig, .pane, .cmp-grid { min-width: 0; }
@media (min-width: 960px) { .cols { grid-template-columns: minmax(0, 1fr) minmax(0, 1.12fr); gap: 1.3rem; align-items: start; } }
.col-head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.8rem; margin: 0 0 0.6rem; padding: 0 0.15rem; min-width: 0; }
.col-head h2 { margin: 0; font-size: 1.02rem; font-weight: 600; display: flex; align-items: center; gap: 0.45rem; flex: none; }
.col-head h2::before { content: ""; width: 0.5rem; height: 0.5rem; border-radius: 50%; background: var(--blue); }
.col-gh .col-head h2::before { background: var(--ink); opacity: 0.65; }
.col-meta { color: var(--faint); font-size: 0.78rem; font-variant-numeric: tabular-nums; white-space: nowrap; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.strip {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
  background: var(--card); border: 1px solid var(--line); border-radius: 16px; box-shadow: var(--shadow);
  overflow: hidden; margin-bottom: 0.7rem;
}
.st { padding: 0.7rem 0.85rem 0.75rem; min-width: 0; }
.st + .st { border-left: 1px solid var(--line); }
.st-label { margin: 0; font-size: 0.76rem; color: var(--muted); display: flex; align-items: center; gap: 0.35rem; white-space: nowrap; min-width: 0; overflow: hidden; }
.st-label::before { content: ""; width: 0.42rem; height: 0.42rem; border-radius: 50%; background: var(--blue); flex: none; }
.col-gh .st-label::before { background: var(--ink); opacity: 0.45; }
.st-value { margin: 0.2rem 0 0; font-size: 1.5rem; line-height: 1.05; font-weight: 600; font-variant-numeric: tabular-nums; }
.st-value.unknown { color: var(--faint); font-weight: 500; }
.st-value.zero { color: var(--red-ink); }
.st-value.reach, .tile dd.reach { color: var(--blue-ink); }
.st-value.done, .tile dd.done, .side-num.done { color: var(--green-ink); }
.side-num.zero { color: var(--red-ink); }
.side-num.noise { color: var(--ink); font-weight: 500; }
.side-split .side-num.noise small::before, .side-split .side-num.reach small::before {
  content: ""; display: inline-block; width: 0.38rem; height: 0.38rem; margin-right: 0.22rem;
  border-radius: 50%; vertical-align: 0.05rem;
}
.side-split .side-num.noise small::before { background: var(--faint); }
.side-split .side-num.reach small::before { background: var(--blue); }
.side-split { display: flex; align-items: flex-start; gap: 0.7rem; }
@media (max-width: 380px) { .side-split { gap: 0.45rem; } .side-split .side-num { font-size: 1.05rem; } }
@media (max-width: 420px) { .st { padding: 0.65rem 0.6rem 0.7rem; } .st-label { font-size: 0.7rem; } .st-value { font-size: 1.3rem; } }
.list { background: var(--card); border: 1px solid var(--line); border-radius: 16px; box-shadow: var(--shadow); overflow: hidden; }
.item + .item { border-top: 1px solid var(--line); }
.item-open {
  width: 100%; display: flex; align-items: center; gap: 0.75rem; text-align: left;
  background: transparent; border: 0; padding: 0.72rem 0.9rem; min-height: 3.4rem; position: relative;
}
.item-open:hover { background: var(--paper); }
.item-open[aria-expanded="true"] { background: var(--open-bg); }
.item-open[aria-expanded="true"]::before { content: ""; position: absolute; left: 0; top: 0.6rem; bottom: 0.6rem; width: 3px; border-radius: 0 3px 3px 0; background: var(--blue); }
.badge {
  flex: none; width: 2.1rem; height: 2.1rem; border-radius: 10px; display: grid; place-items: center;
  font-weight: 600; font-size: 0.95rem; color: var(--blue-ink); background: var(--blue-soft); font-variant-numeric: tabular-nums;
}
.badge.gh { color: var(--muted); background: var(--paper); border: 1px solid var(--line); }
.badge.gh svg { width: 1.1rem; height: 1.1rem; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.item-copy { min-width: 0; flex: 1; }
.name { display: block; font-size: 0.98rem; font-weight: 600; }
.detail { display: block; margin-top: 0.06rem; font-size: 0.79rem; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.item-side { display: flex; align-items: center; gap: 0.6rem; flex: none; }
.side-num { font-size: 1.2rem; font-weight: 600; color: var(--blue-ink); font-variant-numeric: tabular-nums; text-align: right; line-height: 1; }
.side-num.unknown { color: var(--faint); font-weight: 500; }
.side-num small { display: block; margin-top: 0.22rem; font-size: 0.66rem; font-weight: 400; color: var(--faint); }
.chev { width: 0.45rem; height: 0.45rem; border-right: 1.8px solid var(--faint); border-bottom: 1.8px solid var(--faint); transform: rotate(45deg); transition: transform 200ms ease-out; margin: -0.2rem 0.1rem 0 0; }
.item-open[aria-expanded="true"] .chev { transform: rotate(-135deg); margin-top: 0.2rem; }
.item-body { padding: 0.3rem 0.95rem 1rem; background: var(--open-bg); border-top: 1px solid var(--line); }
.body-actions { display: flex; justify-content: flex-end; align-items: center; gap: .5rem; margin: 0.4rem 0 0.1rem; }
.mini-btn { border: 1px solid var(--line); background: var(--card); color: var(--muted); border-radius: 999px; font-size: 0.76rem; padding: 0.18rem 0.65rem; white-space: nowrap; }
.mini-btn:hover:not(:disabled) { color: var(--blue-ink); border-color: var(--edge); }
.mini-btn.ready { color: #fff; background: var(--blue-ink); border-color: var(--blue-ink); font-weight: 500; }
.mini-btn:disabled { cursor: default; color: var(--faint); }
.d-title { display: flex; align-items: baseline; gap: 0.5rem; flex-wrap: wrap; margin: 0.2rem 0 0.1rem; }
.d-title h3 { margin: 0; font-size: 1rem; font-weight: 600; }
.d-title small { color: var(--muted); font-size: 0.8rem; }
.pill { display: inline-flex; align-items: center; font-size: 0.72rem; font-weight: 500; border-radius: 999px; padding: 0.1rem 0.5rem; white-space: nowrap; }
.pill.done { color: var(--green-ink); background: var(--green-soft); }
.pill.reach { color: var(--blue-ink); background: var(--blue-soft); }
.pill.stop { color: var(--red-ink); background: var(--red-soft); }
.pill.mute { color: var(--muted); background: var(--track); }
.tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.4rem; margin: 0.55rem 0 0.4rem; }
.tiles.four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.tiles.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.tile { margin: 0; background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 0.42rem 0.55rem 0.48rem; min-width: 0; }
.tile dt { margin: 0; font-size: 0.68rem; color: var(--faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tile dd { margin: 0.08rem 0 0; font-size: 1.1rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.tile dd.unknown { color: var(--faint); font-weight: 500; }
.tile dd.zero { color: var(--red-ink); }
@media (max-width: 420px) { .tiles.four { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.props { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.15rem 1rem; margin: 0.55rem 0 0; padding: 0 0.1rem; }
.props div { display: flex; gap: 0.45rem; min-width: 0; font-size: 0.8rem; line-height: 1.65; }
.props dt { flex: none; color: var(--faint); }
.props dd { margin: 0; min-width: 0; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.props .full { grid-column: 1 / -1; }
@media (max-width: 520px) { .props { grid-template-columns: 1fr; } }
.sub { margin: 0.9rem 0 0.35rem; font-size: 0.78rem; font-weight: 500; color: var(--faint); display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
.sub b { font-weight: 500; color: var(--muted); font-variant-numeric: tabular-nums; }
.quiet { margin: 0.75rem 0 0; font-size: 0.76rem; color: var(--faint); }
.unread { display: inline-flex; align-items: center; font-size: 0.7rem; color: var(--faint); border: 1px solid var(--line); border-radius: 6px; padding: 0 0.36rem; font-weight: 500; }
.funnel { list-style: none; margin: 0; padding: 0; }
.funnel li { display: grid; grid-template-columns: 1.35rem 1fr auto; gap: 0.55rem; align-items: center; padding: 0.34rem 0.1rem; }
.fdot { width: 1.35rem; height: 1.35rem; border-radius: 50%; display: grid; place-items: center; font-size: 0.7rem; font-weight: 600; color: var(--muted); background: var(--track); }
.frow { min-width: 0; }
.frow .fl { display: block; font-size: 0.9rem; font-weight: 500; }
.fmeter { display: block; height: 0.34rem; margin-top: 0.32rem; border-radius: 999px; background: repeating-linear-gradient(90deg, var(--track) 0 6px, transparent 6px 10px); overflow: hidden; }
.fmeter i { display: block; height: 100%; border-radius: inherit; background: var(--blue); }
.fmeter i.done { background: var(--green); }
.fnum { font-size: 1.05rem; font-weight: 500; color: var(--faint); min-width: 1.6rem; text-align: right; font-variant-numeric: tabular-nums; }
.fnum.zero { color: var(--red-ink); font-weight: 600; }
.fnum.reach { color: var(--blue-ink); font-weight: 600; }
.fnum.done { color: var(--green-ink); font-weight: 600; }
.steps4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.35rem; }
.stp4 { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 0.4rem 0.5rem 0.45rem; }
.stp4 span { display: block; font-size: 0.7rem; color: var(--faint); }
.stp4 b { display: block; font-size: 0.98rem; font-weight: 600; color: var(--faint); font-variant-numeric: tabular-nums; }
.stp4 b.zero { color: var(--red-ink); }
.stp4 b.done { color: var(--green-ink); }
.stp4 b.reach { color: var(--blue-ink); }
.stp4 em { display: block; margin-top: 0.12rem; font-style: normal; font-size: 0.68rem; color: var(--blue-ink); font-weight: 500; }
.stp4 em.zero { color: var(--red-ink); }
.stp4 i { display: block; height: 0.26rem; margin-top: 0.3rem; border-radius: 999px; background: repeating-linear-gradient(90deg, var(--track) 0 5px, transparent 5px 8px); }
.stp4 i.known { background: var(--green); }
.bars { display: grid; gap: 0.5rem; }
.bar-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.22rem 0.6rem; align-items: baseline; }
.bar-row .bl { font-size: 0.84rem; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bar-row .bv { font-size: 0.8rem; font-variant-numeric: tabular-nums; color: var(--muted); white-space: nowrap; }
.bar-row .bv b { color: var(--blue-ink); font-weight: 600; font-size: 0.9rem; }
.bar-row .bv b.zero { color: var(--red-ink); }
.track { grid-column: 1 / -1; display: block; height: 0.36rem; border-radius: 999px; background: var(--track); overflow: hidden; }
.track i { display: block; height: 100%; background: var(--blue); border-radius: inherit; }
.split-bar { display: flex; height: 0.7rem; border-radius: 999px; overflow: hidden; background: var(--track); margin: 0.55rem 0 0.5rem; }
.split-bar i { display: block; height: 100%; }
.split-bar .a { background: var(--blue); }
.split-bar .b { background: var(--blue-mid); }
.split-bar .c { background: var(--faint); }
.lang-legend { display: flex; gap: 1rem; flex-wrap: wrap; font-size: 0.8rem; color: var(--muted); }
.lang-legend span { display: inline-flex; align-items: center; gap: 0.35rem; font-variant-numeric: tabular-nums; }
.lang-legend i { width: 0.55rem; height: 0.55rem; border-radius: 3px; }
.lang-legend b { color: var(--ink); font-weight: 600; }
.tl { list-style: none; margin: 0; padding: 0; position: relative; }
.tl li { position: relative; display: grid; grid-template-columns: 0.75rem 3.2rem minmax(0, 1fr); gap: 0.55rem; padding: 0.32rem 0; align-items: start; }
.tl li:not(.day)::before { content: ""; position: absolute; left: 0.36rem; top: 0; bottom: 0; width: 1px; background: var(--line); }
.tl li:first-child::before, .tl li.day + li::before { top: 0.7rem; }
.tl .d { width: 0.72rem; height: 0.72rem; border-radius: 50%; background: var(--card); border: 2.2px solid var(--blue); margin-top: 0.32rem; position: relative; z-index: 1; }
.tl .d.merge { border-color: var(--green); background: var(--green); }
.tl .w { font-size: 0.72rem; color: var(--faint); font-variant-numeric: tabular-nums; line-height: 1.25; padding-top: 0.1rem; }
.tl .w b { display: block; font-weight: 500; color: var(--ink); font-size: 0.8rem; }
.tl .c { min-width: 0; }
.tl .msg { display: block; font-size: 0.87rem; line-height: 1.35; overflow-wrap: anywhere; }
.tl .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 0.1rem 0.5rem; font-size: 0.72rem; color: var(--faint); margin-top: 0.08rem; font-variant-numeric: tabular-nums; }
.tl .meta code { font-size: 0.72rem; color: var(--muted); }
.tl .day { display: block; font-size: 0.7rem; color: var(--faint); padding: 0.45rem 0 0.05rem 1.3rem; font-variant-numeric: tabular-nums; letter-spacing: .01em; }
.tl .day:first-child { padding-top: 0.1rem; }
.chips { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.chip { font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 0.72rem; color: var(--muted); background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 0.18rem 0.48rem; overflow-wrap: anywhere; }
.chip.main { color: var(--green-ink); background: var(--green-soft); border-color: transparent; font-weight: 500; }
.pair { display: grid; gap: 0.5rem; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.pair .pc { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 0.55rem 0.7rem 0.65rem; }
.pair .pc h5 { margin: 0; font-size: 0.72rem; font-weight: 500; color: var(--faint); }
.pair .pc .pv { display: flex; align-items: baseline; gap: 0.4rem; margin-top: 0.1rem; }
.pair .pc .pv b { font-size: 1.5rem; font-weight: 600; color: var(--blue-ink); font-variant-numeric: tabular-nums; }
.pair .pc .pv b.zero { color: var(--red-ink); }
.pair .pc .pv span { font-size: 0.76rem; color: var(--muted); font-variant-numeric: tabular-nums; }
.pair .pc .track { margin-top: 0.4rem; }
.kinds { display: grid; gap: 0.5rem; margin-top: 0.55rem; }
.kind { border: 1px solid var(--line); border-left-width: 3px; border-radius: 12px; padding: 0.55rem 0.7rem 0.62rem; background: var(--card); }
.kind.noise { border-left-color: var(--faint); background: var(--card); }
.kind.open { background: var(--blue-soft); border-color: var(--edge); border-left-color: var(--blue); }
.kind-top { display: flex; align-items: center; justify-content: space-between; gap: 0.45rem; }
.kind-k { font-size: 0.78rem; font-weight: 600; color: var(--muted); }
.kind.open .kind-k { color: var(--blue-ink); }
.figs { display: flex; flex-wrap: wrap; gap: 0.45rem 1.05rem; margin-top: 0.32rem; }
.fig b { display: block; font-size: 1.45rem; line-height: 1.05; font-weight: 600; color: var(--ink); font-variant-numeric: tabular-nums; }
.fig b.reach { color: var(--blue-ink); }
.fig b.zero { color: var(--red-ink); }
.fig b.unknown { color: var(--faint); font-weight: 500; }
.fig span { display: block; margin-top: 0.08rem; font-size: 0.72rem; color: var(--muted); }
.fig em { display: block; margin-top: 0.02rem; font-style: normal; font-size: 0.66rem; color: var(--faint); }
.fig.course { padding-left: 0.85rem; border-left: 1px solid var(--edge); }
.kind p { margin: 0.42rem 0 0; font-size: 0.74rem; line-height: 1.45; color: var(--muted); }
.kind.open .track { background: var(--card); }
.kind .sub { margin-top: 0.75rem; }
.rel { display: flex; align-items: center; gap: 0.6rem; background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 0.5rem 0.7rem; margin-top: 0.3rem; }
.rel .rc { min-width: 0; flex: 1; }
.rel .rm { display: block; font-size: 0.84rem; overflow-wrap: anywhere; }
.rel .rs { display: block; font-size: 0.72rem; color: var(--faint); font-variant-numeric: tabular-nums; }
.rel .rs code { color: var(--muted); }
.rel button { flex: none; }
.cmp { margin-top: 1.2rem; }
.cmp-head { display: flex; align-items: center; justify-content: space-between; gap: 0.8rem; margin-bottom: 0.7rem; }
.cmp-head h2 { margin: 0; font-size: 1.02rem; font-weight: 600; }
.seg { display: none; padding: 3px; gap: 2px; background: var(--track); border-radius: 999px; }
.seg button { border: 0; background: transparent; border-radius: 999px; padding: 0.28rem 0.8rem; font-size: 0.82rem; color: var(--muted); }
.seg button[aria-pressed="true"] { background: var(--card); color: var(--ink); box-shadow: 0 1px 2px rgba(16,24,40,.08); font-weight: 500; }
.cmp-grid { display: grid; gap: 1rem; }
@media (min-width: 960px) { .cmp-grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; } }
.pane { background: var(--card); border: 1px solid var(--line); border-radius: 16px; box-shadow: var(--shadow); overflow: hidden; }
.pane-head { display: flex; align-items: center; gap: 0.7rem; padding: 0.8rem 0.95rem 0.65rem; border-bottom: 1px solid var(--line); }
.pane-head .pc-copy { flex: 1; min-width: 0; }
.pane-head .pk { display: block; font-size: 0.7rem; color: var(--faint); }
.pane-head h3 { margin: 0; font-size: 1.02rem; font-weight: 600; }
.pane-head .pd { display: block; font-size: 0.78rem; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pane-switch { display: flex; gap: 0.25rem; padding: 0.5rem 0.95rem; border-bottom: 1px solid var(--line); overflow-x: auto; scrollbar-width: none; }
.pane-switch::-webkit-scrollbar { display: none; }
.pane-switch button { flex: none; border: 1px solid var(--line); background: var(--card); color: var(--muted); border-radius: 999px; font-size: 0.76rem; padding: 0.16rem 0.6rem; white-space: nowrap; }
.pane-switch button[aria-pressed="true"] { background: var(--blue-soft); color: var(--blue-ink); border-color: var(--edge); font-weight: 500; }
.pane .item-body { background: var(--card); border-top: 0; padding-top: 0.5rem; }
.pane .item-body .tile, .pane .item-body .stp4, .pane .item-body .rel, .pane .item-body .pair .pc, .pane .item-body .chip { background: var(--open-bg); }
.pane .body-actions { display: none; }
.pane .item-body > .d-title { display: none; }
@media (max-width: 959px) {
  .seg { display: inline-flex; }
  .cmp-grid[data-view="course"] .pane-gh, .cmp-grid[data-view="github"] .pane-course { display: none; }
}
.dock { display: none; }
@media (max-width: 959px) {
  .dock.show {
    display: flex; position: fixed; left: 0.8rem; right: 0.8rem; bottom: 0.8rem; z-index: 20;
    gap: 0.3rem; padding: 0.3rem; background: var(--card); border: 1px solid var(--line); border-radius: 14px;
    box-shadow: 0 6px 24px -8px rgba(16,24,40,0.25);
  }
  .dock button { flex: 1; border: 0; background: transparent; border-radius: 10px; padding: 0.5rem 0.3rem; font-size: 0.8rem; color: var(--muted); min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dock button:disabled { color: var(--faint); opacity: 0.55; }
  .dock button.on { background: var(--blue-soft); color: var(--blue-ink); font-weight: 500; }
}
@media (prefers-reduced-motion: reduce) { .chev, .fold .tri { transition: none; } }
@media (max-width: 959px) { body.docked main { padding-bottom: 6.5rem; } }
@media (max-width: 520px) {
  .steps4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.gloss { margin-top: 2.4rem; }
.gloss-head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.8rem; margin: 0 0 0.7rem; padding: 0 0.15rem; }
.gloss-head h2 { margin: 0; font-size: 1.02rem; font-weight: 600; display: block; }
.gloss-grid { display: grid; gap: 0.9rem; }
@media (min-width: 960px) { .gloss-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; } .gx.wide { grid-column: 1 / -1; } }
.gx { background: var(--card); border: 1px solid var(--line); border-radius: 16px; box-shadow: var(--shadow); padding: 0.35rem 1rem; }
.gx > h3 { margin: 0; }
.gx dl { margin: 0; padding-bottom: 0.3rem; }
.gx dl > div { padding: 0; }
.gx dt { font-size: 0.9rem; font-weight: 600; }
.gx dd { margin: 0 0 0.65rem 1.05rem; font-size: 0.84rem; line-height: 1.65; color: var(--muted); }
.gx dd b { color: var(--ink); font-weight: 500; }
.gx dd code { font-size: 0.78rem; color: var(--ink); background: var(--paper); border-radius: 4px; padding: 0 0.25rem; overflow-wrap: anywhere; }
.gx dt .gv, .gv { font-size: 0.74rem; font-weight: 500; color: var(--blue-ink); background: var(--blue-soft); border-radius: 999px; padding: 0.02rem 0.45rem; font-variant-numeric: tabular-nums; }
.gv.zero { color: var(--red-ink); background: var(--red-soft); }
.gv.done { color: var(--green-ink); background: var(--green-soft); }
.gv.mute { color: var(--muted); background: var(--track); }
.gv.noise { color: var(--ink); background: var(--track); }
@media (min-width: 960px) {
  .gx.wide dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 1.6rem; }
  .gx.wide dl > div:nth-child(2) { border-top: 0; }
}
.fold { display: flex; align-items: center; gap: 0.55rem; width: 100%; text-align: left; background: transparent; border: 0; padding: 0; border-radius: 8px; font: inherit; color: inherit; }
.fold .tri { flex: none; width: 0; height: 0; border-top: 0.3rem solid transparent; border-bottom: 0.3rem solid transparent; border-left: 0.46rem solid var(--faint); transition: transform 160ms ease-out; transform-origin: 40% 50%; }
.fold[aria-expanded="true"] .tri { transform: rotate(90deg); border-left-color: var(--muted); }
.fold-main { font-size: 1.02rem; font-weight: 600; padding: 0.2rem 0; width: auto; }
.fold-main .tri { border-top-width: 0.34rem; border-bottom-width: 0.34rem; border-left-width: 0.52rem; }
.fold-group { font-size: 0.95rem; font-weight: 600; padding: 0.55rem 0; }
.fold-group .gi { font-size: 0.7rem; font-weight: 500; color: var(--faint); border: 1px solid var(--line); border-radius: 6px; padding: 0 0.34rem; }
.fold-term { padding: 0.55rem 0; align-items: baseline; font-size: 0.9rem; font-weight: 600; }
.fold-term .tri { align-self: center; border-top-width: 0.26rem; border-bottom-width: 0.26rem; border-left-width: 0.4rem; }
.fold-term .tl { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.25rem 0.5rem; min-width: 0; }
.fold:hover .tri { border-left-color: var(--muted); }
.gx dl > div.gt { border-top: 1px solid var(--line); }
.gx dl > div.gt:first-child { border-top: 0; }
body.login main { padding-top: 11vh; }
.lede { margin: 0.55rem 0 0; color: var(--muted); }
form.login { margin-top: 1.5rem; }
label { display: block; margin-bottom: 0.35rem; color: var(--muted); }
input[type="password"] {
  width: 100%; appearance: none; font: inherit; font-size: 1.05rem; padding: 0.75rem 0.8rem;
  color: var(--ink); background: var(--card); border: 1px solid var(--line); border-radius: 10px;
}
input[type="password"]:focus { outline: 2px solid var(--blue); outline-offset: 1px; }
input[aria-invalid="true"] { border-color: var(--red); }
button.enter {
  width: 100%; margin-top: 0.9rem; font-size: 1.02rem; font-weight: 600; padding: 0.8rem 1rem;
  background: var(--blue-ink); color: #fff; border: 0; border-radius: 10px;
}
button.enter:hover { background: var(--blue); }
.error { margin: 0.75rem 0 0; color: var(--red-ink); }
.sr {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden;
  clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
}
`;

const ICON = {
  repo: '<svg viewBox="0 0 24 24"><path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z"/><path d="M5 16h14"/></svg>',
  traffic: '<svg viewBox="0 0 24 24"><path d="M4 18l5-6 4 3 7-9"/></svg>',
  commit: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M3 12h5.8M15.2 12H21"/></svg>',
  pr: '<svg viewBox="0 0 24 24"><circle cx="6.5" cy="6" r="2.2"/><circle cx="6.5" cy="18" r="2.2"/><circle cx="17.5" cy="18" r="2.2"/><path d="M6.5 8.2v7.6M17.5 15.8V9a2 2 0 0 0-2-2h-3"/><path d="M14.5 5l-2 2 2 2"/></svg>',
  code: '<svg viewBox="0 0 24 24"><path d="M9 8l-4 4 4 4M15 8l4 4-4 4"/></svg>',
  branch: '<svg viewBox="0 0 24 24"><circle cx="7" cy="5.5" r="2"/><circle cx="7" cy="18.5" r="2"/><circle cx="17" cy="8" r="2"/><path d="M7 7.5v9M17 10c0 4-4 4.5-8 5.5"/></svg>',
};

const BAR_COLORS = ["var(--blue)", "var(--blue-mid)", "var(--faint)", "var(--muted)"];
const numberFormat = new Intl.NumberFormat("zh-CN");
const FUNNEL_STEPS = [
  ["打开课程", "open", "reach"],
  ["进入练习", "practice", "reach"],
  ["完成练习", "practiceDone", "done"],
  ["开始考试", "examStart", "reach"],
  ["完成考试", "examDone", "done"],
  ["完成课程", "lessonDone", "done"],
];

let seq = 0;

function nextId(prefix) {
  seq += 1;
  return `${prefix}${seq}`;
}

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
  if (!Number.isFinite(value)) return "0";
  if (Math.abs(value - Math.round(value)) < 0.05) return formatCount(Math.round(value));
  return value.toFixed(1);
}

function asCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

function shown(value, tone) {
  if (value == null || !Number.isFinite(Number(value))) return { n: null, text: "—", cls: "unknown" };
  const n = Math.round(Number(value));
  if (n === 0) return { n, text: formatCount(0), cls: "zero" };
  return { n, text: formatCount(n), cls: tone || "" };
}

function gv(value, tone) {
  const view = shown(value, tone);
  let cls = "gv";
  if (view.cls === "zero") cls = "gv zero";
  else if (view.cls === "unknown") cls = "gv mute";
  else if (tone === "done") cls = "gv done";
  else if (tone === "noise") cls = "gv noise";
  return `<span class="${cls}">${escapeHtml(view.text)}</span>`;
}

function gvText(text, kind) {
  return `<span class="gv${kind ? ` ${kind}` : ""}">${escapeHtml(text)}</span>`;
}

function code(value) {
  return `<code>${escapeHtml(value)}</code>`;
}

function term(titleHtml, bodyHtml) {
  const id = nextId("gt");
  return `<div class="gt"><dt><button type="button" class="fold fold-term" data-fold aria-expanded="false" aria-controls="${id}"><span class="tri" aria-hidden="true"></span><span class="tl">${titleHtml}</span></button></dt><dd id="${id}" hidden>${bodyHtml}</dd></div>`;
}

function group(mark, title, inner, wide = false) {
  const id = nextId("gx");
  return `<div class="gx${wide ? " wide" : ""}"><h3><button type="button" class="fold fold-group" data-fold aria-expanded="false" aria-controls="${id}"><span class="tri" aria-hidden="true"></span><span class="gi">${escapeHtml(mark)}</span>${escapeHtml(title)}</button></h3><dl id="${id}" hidden>${inner}</dl></div>`;
}

function beijingParts(iso) {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return null;
  const date = new Date(time + 8 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return {
    date: `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`,
    md: `${pad(date.getUTCMonth() + 1)}/${pad(date.getUTCDate())}`,
    time: `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`,
  };
}

function beijingText(iso) {
  const parts = beijingParts(iso);
  return parts ? `${parts.date} ${parts.time}` : "—";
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

function urlLabel(href) {
  try {
    const url = new URL(href);
    return `${url.host}${url.pathname}`;
  } catch {
    return href;
  }
}

function linkHtml(href) {
  const safe = safeUrl(href);
  if (!safe) return "—";
  return `<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${escapeHtml(urlLabel(safe))}</a>`;
}

function lessonNumber(path) {
  const match = /^\/lessons\/(\d+)/.exec(path || "");
  return match ? Number(match[1]) : null;
}

function repoFolder(path) {
  if (!path || path === "/") return "/";
  return String(path).replace(/^\//, "");
}

function widthOf(count, max) {
  if (!max || count <= 0) return 0;
  return Math.max(1, Math.round((count / max) * 100));
}

function stat(label, value, tone) {
  const view = shown(value, tone);
  return `<div class="st"><p class="st-label">${escapeHtml(label)}</p><p class="st-value ${view.cls}">${escapeHtml(view.text)}</p></div>`;
}

function tile(label, value, tone) {
  const view = shown(value, tone);
  return `<dl class="tile"><dt>${escapeHtml(label)}</dt><dd class="${view.cls}">${escapeHtml(view.text)}</dd></dl>`;
}

function sideNum(value, tone, small) {
  const view = shown(value, tone);
  const extra = view.n == null || !small ? "" : `<small>${escapeHtml(small)}</small>`;
  return `<span class="side-num ${view.cls}">${escapeHtml(view.text)}${extra}</span>`;
}

function sideText(text, cls, small) {
  const extra = small ? `<small>${escapeHtml(small)}</small>` : "";
  return `<span class="side-num ${cls}">${escapeHtml(text)}${extra}</span>`;
}

function percentText(value) {
  if (!Number.isFinite(value)) return "—";
  return `${value.toFixed(1)}%`;
}

function listItem({ id, side, short, switchLabel, badge, name, detail, sideHtml, body }) {
  return `<article class="item"><button type="button" class="item-open" data-item="${escapeHtml(id)}" data-side="${side}" data-short="${escapeHtml(short)}" data-switch="${escapeHtml(switchLabel || short)}" aria-expanded="false" aria-controls="body-${escapeHtml(id)}">${badge}<span class="item-copy"><span class="name">${escapeHtml(name)}</span><span class="detail">${escapeHtml(detail)}</span></span><span class="item-side">${sideHtml}<span class="chev" aria-hidden="true"></span></span></button><div class="item-body" id="body-${escapeHtml(id)}" hidden><div class="body-actions"><button type="button" class="mini-btn" data-compare hidden>⇄ 对照</button></div>${body}</div></article>`;
}

function ghBadge(icon) {
  return `<span class="badge gh" aria-hidden="true">${ICON[icon]}</span>`;
}

function buildCourse(stats) {
  const pages = new Map();
  for (const page of stats?.pages || []) pages.set(page.path, page);
  const funnels = new Map();
  for (const lesson of stats?.lessons || []) funnels.set(lesson.path, lesson);
  const order = [];
  const seen = new Set();
  const push = (path) => {
    if (!path || seen.has(path)) return;
    seen.add(path);
    order.push(path);
  };
  push("/");
  for (const path of COURSE_LESSONS) push(path);
  for (const page of stats?.pages || []) push(page.path);
  for (const lesson of stats?.lessons || []) push(lesson.path);
  const rows = order.map((path) => {
    const page = pages.get(path);
    const lesson = funnels.get(path);
    const described = describePath(path);
    const given = lesson?.steps || [];
    const published = COURSE_LESSONS.includes(path);
    let maxStep = published ? 4 : 0;
    for (const step of given) maxStep = Math.max(maxStep, Number(step.step) || 0);
    const steps = [];
    for (let step = 1; step <= maxStep; step += 1) {
      const found = given.find((item) => Number(item.step) === step) || {};
      steps.push({ step, open: asCount(found.open), pass: asCount(found.pass) });
    }
    return {
      path,
      label: page?.label || lesson?.label || described.label,
      detail: page ? page.detail || "" : lesson?.detail || described.detail || "",
      visits: page ? asCount(page.visits) : 0,
      isHome: path === "/",
      isLesson: path.startsWith("/lessons/"),
      number: lessonNumber(path),
      open: asCount(lesson?.open),
      practice: asCount(lesson?.practice),
      practiceDone: asCount(lesson?.practiceDone),
      examStart: asCount(lesson?.examStart),
      examDone: asCount(lesson?.examDone),
      lessonDone: asCount(lesson?.lessonDone),
      examCorrect: asCount(lesson?.examCorrect),
      examQuestions: asCount(lesson?.examQuestions),
      steps,
    };
  });
  return {
    rows,
    total: asCount(stats?.total),
    lessonOpens: rows.filter((row) => row.isLesson).reduce((sum, row) => sum + row.visits, 0),
    practice: rows.reduce((sum, row) => sum + row.practice, 0),
    examDone: rows.reduce((sum, row) => sum + row.examDone, 0),
  };
}

function funnelHtml(row) {
  const max = Math.max(...FUNNEL_STEPS.map(([name, key]) => row[key]), 0);
  return `<ol class="funnel">${FUNNEL_STEPS.map(([name, key, tone], index) => {
    const view = shown(row[key], tone);
    const width = widthOf(row[key], max);
    const fill = width ? `<i class="${tone === "done" ? "done" : "reach"}" style="width:${width}%"></i>` : "";
    return `<li><span class="fdot">${index + 1}</span><span class="frow"><span class="fl">${escapeHtml(name)}</span><span class="fmeter">${fill}</span></span><span class="fnum ${view.cls}">${escapeHtml(view.text)}</span></li>`;
  }).join("")}</ol>`;
}

function stepsHtml(row) {
  if (!row.steps.length) return "";
  const maxPass = Math.max(...row.steps.map((step) => step.pass), 0);
  return `<div class="sub"><span>练习步骤</span></div><div class="steps4">${row.steps.map((step) => {
    const pass = shown(step.pass, "done");
    const enter = shown(step.open, "reach");
    const width = widthOf(step.pass, maxPass);
    const bar = width ? `<i class="known" style="width:${width}%"></i>` : "<i></i>";
    return `<div class="stp4"><span>步骤 ${step.step}</span><b class="${pass.cls}">${escapeHtml(pass.text)}</b><em class="${enter.cls}">进入 ${escapeHtml(enter.text)}</em>${bar}</div>`;
  }).join("")}</div>`;
}

function lessonRepoHtml(row, github) {
  const info = github?.ok ? github.lessons?.[row.path] : { status: "unread" };
  const status = info?.status || "unread";
  if (status !== "ok") {
    const unread = status === "none" ? "没有找到修改这一课的提交。" : "这次没有读到这一课在仓库里的提交。";
    const badge = status === "unread" ? `<span class="unread">本次未读取</span>` : "";
    return `<div class="sub"><span>仓库里的这一课</span>${badge}</div><p class="quiet">${escapeHtml(unread)}</p>`;
  }
  const when = beijingText(info.date);
  const pr = info.pr == null
    ? ""
    : ` · PR #${info.pr}${info.prMerged ? " 已合并" : ""}`;
  const jump = info.pr == null ? "g-commits" : "g-prs";
  return `<div class="sub"><span>仓库里的这一课</span></div><div class="rel"><span class="badge gh" aria-hidden="true">${ICON.commit}</span><span class="rc"><span class="rm">${escapeHtml(info.message || "（没有说明）")}</span><span class="rs"><code>${escapeHtml(info.sha || "")}</code> · ${escapeHtml(when)} · ${escapeHtml(info.authorName || "未知")}${escapeHtml(pr)}</span></span><button type="button" class="mini-btn" data-jump-gh="${jump}">GitHub ›</button></div>`;
}

function lessonBody(row, github) {
  const average = row.examDone > 0
    ? `<p class="quiet">平均答对 ${escapeHtml(pretty(row.examCorrect / row.examDone))} / ${escapeHtml(pretty(row.examQuestions / row.examDone))}</p>`
    : "";
  return `<div class="d-title"><h3>${escapeHtml(row.label)}</h3>${row.detail ? `<small>${escapeHtml(row.detail)}</small>` : ""}<span class="pill done">已发布</span></div><div class="tiles">${tile("打开课程", row.visits, "reach")}${tile("完成练习", row.practiceDone, "done")}${tile("完成考试", row.examDone, "done")}</div>${average}<div class="sub"><span>课程漏斗</span></div>${funnelHtml(row)}${stepsHtml(row)}<dl class="props"><div class="full"><dt>路径</dt><dd>${escapeHtml(repoFolder(row.path))}</dd></div></dl>${lessonRepoHtml(row, github)}<p class="quiet">线上不保存逐台设备和 IP。</p>`;
}

function pageBody(row) {
  return `<div class="d-title"><h3>${escapeHtml(row.label)}</h3>${row.detail ? `<small>${escapeHtml(row.detail)}</small>` : ""}</div><div class="tiles">${tile("页面打开", row.visits, "reach")}</div><dl class="props"><div class="full"><dt>路径</dt><dd>${escapeHtml(row.path)}</dd></div></dl><p class="quiet">这是页面被打开的次数。线上不保存逐台设备和 IP。</p>`;
}

function courseColumn(course, github) {
  const items = course.rows.map((row, index) => listItem({
    id: `c${index}`,
    side: "course",
    short: row.label,
    switchLabel: row.isHome ? "首" : row.number != null ? String(row.number) : String(index + 1),
    badge: `<span class="badge" aria-hidden="true">${escapeHtml(row.isHome ? "首" : row.number != null ? String(row.number) : "·")}</span>`,
    name: row.label,
    detail: row.detail,
    sideHtml: sideNum(row.visits, "reach"),
    body: row.isLesson ? lessonBody(row, github) : pageBody(row),
  })).join("");
  return `<section class="col col-course" aria-labelledby="hCourse"><div class="col-head"><h2 id="hCourse">课程访问</h2></div><div class="strip">${stat("总访问", course.total, "reach")}${stat("课程打开", course.lessonOpens, "reach")}${stat("进入练习", course.practice, "reach")}${stat("完成考试", course.examDone, "done")}</div><div class="list" id="courseList">${items}</div></section>`;
}

function countPill(value, label, tone) {
  const view = shown(value, tone);
  const kind = view.cls === "zero" ? "stop" : tone === "done" ? "done" : tone === "reach" ? "reach" : "mute";
  return `<span class="pill ${kind}">${escapeHtml(view.text)} ${escapeHtml(label)}</span>`;
}

function releaseTiles(github) {
  const releases = github?.releases ? github.releases.count : null;
  const tags = github?.tags ? github.tags.count : null;
  const releaseTone = github?.releases && !github.releases.complete ? "" : "done";
  const tagTone = github?.tags && !github.tags.complete ? "" : "done";
  return `<div class="tiles two">${tile("Releases", releases, releaseTone)}${tile("Tags", tags, tagTone)}</div>`;
}

function repoBody(github) {
  if (!github?.ok) {
    return `<div class="d-title"><h3>${escapeHtml(GITHUB_FULL_NAME.split("/")[1] || "仓库")}</h3><span class="unread">本次未读取</span></div><p class="quiet">这次没有读到仓库概况。没有读到的数字是「—」，不是 0。</p>`;
  }
  const pills = [];
  if (github.private === false) pills.push(`<span class="pill reach">Public</span>`);
  if (github.private === true) pills.push(`<span class="pill stop">Private</span>`);
  if (github.license) pills.push(`<span class="pill mute">${escapeHtml(github.license)}</span>`);
  const name = github.fullName.split("/")[1] || github.fullName;
  return `<div class="d-title"><h3>${escapeHtml(name)}</h3>${pills.join("")}</div><div class="tiles four">${tile("Stars", github.stars, "reach")}${tile("Forks", github.forks, "reach")}${tile("Watching", github.watchers, "reach")}${tile("Open issues", github.openIssues, "reach")}</div><dl class="props"><div><dt>默认分支</dt><dd>${github.defaultBranch ? escapeHtml(github.defaultBranch) : "—"}</dd></div><div><dt>许可</dt><dd>${github.license ? escapeHtml(github.license) : "—"}</dd></div><div><dt>创建</dt><dd>${escapeHtml(beijingText(github.createdAt))}</dd></div><div><dt>最近推送</dt><dd>${escapeHtml(beijingText(github.pushedAt))}</dd></div><div class="full"><dt>主页</dt><dd>${github.homepage ? linkHtml(github.homepage) : "没有填写"}</dd></div><div class="full"><dt>仓库</dt><dd>${linkHtml(github.htmlUrl)}</dd></div></dl><div class="sub"><span>发布</span></div>${releaseTiles(github)}${releaseList(github)}`;
}

function releaseList(github) {
  if (!github?.releases?.items?.length && !github?.tags?.names?.length) return "";
  const releases = (github.releases?.items || []).map((item) => `<div class="rel"><span class="rc"><span class="rm">${escapeHtml(item.name || item.tag || "未命名")}</span><span class="rs">${escapeHtml(item.tag || "")}${item.date ? ` · ${escapeHtml(beijingText(item.date))}` : ""}</span></span></div>`).join("");
  const tags = (github.tags?.names || []).map((name) => `<span class="chip">${escapeHtml(name)}</span>`).join("");
  return `${releases}${tags ? `<div class="chips" style="margin-top:.6rem">${tags}</div>` : ""}`;
}

function trafficDetail(traffic) {
  if (!traffic?.available) return "流量没有读到";
  if (traffic.range?.start && traffic.range?.end) return `近 14 天 · ${traffic.range.start} – ${traffic.range.end}`;
  return "近 14 天";
}

function trafficFig(label, value, tone, note, extraClass) {
  const view = shown(value, tone);
  const noteHtml = note ? `<em>${escapeHtml(note)}</em>` : "";
  const cls = extraClass ? `fig ${extraClass}` : "fig";
  return `<div class="${cls}"><b class="${view.cls}">${escapeHtml(view.text)}</b><span>${escapeHtml(label)}</span>${noteHtml}</div>`;
}

function trafficSide(traffic) {
  if (!traffic?.available) return sideNum(null);
  return `<span class="side-split">${sideNum(traffic.clones, "noise", "克隆")}${sideNum(traffic.views, "reach", "浏览")}</span>`;
}

function trafficBody(github, course) {
  const traffic = github?.traffic;
  if (!github?.ok || !traffic?.available) {
    const reason = traffic?.reason;
    const why = reason === "no-token"
      ? "读取 GitHub 流量需要仓库权限。当前环境没有可以读取流量的令牌，所以不显示浏览次数和克隆次数。"
      : reason === "denied"
        ? "这次向 GitHub 读取流量被拒绝，所以不显示浏览次数和克隆次数。"
        : "这次没有读到 GitHub 流量。";
    return `<div class="d-title"><h3>GitHub 流量</h3><span class="unread">本次未读取</span></div><p class="quiet">${escapeHtml(why)}这些数字是 github.com 上仓库页面的浏览和克隆，不是课程网站的访问。这里不用示例数字代替。</p>`;
  }
  const courseTotal = course ? course.total : null;
  const maxRef = Math.max(...traffic.referrers.map((item) => item.count), 0);
  const maxPath = Math.max(...traffic.paths.map((item) => item.count), 0);
  const referrerRows = traffic.referrersRead
    ? traffic.referrers.length
      ? `<div class="bars">${traffic.referrers.map((item) => barRow(item.name || "（空）", item.count, item.uniques, maxRef)).join("")}</div>`
      : `<p class="quiet">这 14 天没有记录来源网站。直接打开地址，或从 GitHub 里面点进来，不会出现在来源里。</p>`
    : `<p class="quiet">来源网站这次没有读到。</p>`;
  const pathRows = traffic.pathsRead
    ? traffic.paths.length
      ? `<div class="bars">${traffic.paths.map((item) => barRow(item.title || item.path || "（空）", item.count, item.uniques, maxPath, item.path)).join("")}</div>`
      : `<p class="quiet">这 14 天没有热门内容记录。</p>`
    : `<p class="quiet">热门内容这次没有读到。</p>`;
  return `<div class="d-title"><h3>GitHub 流量</h3><small>${escapeHtml(trafficDetail(traffic))}</small></div><div class="kinds"><div class="kind noise"><div class="kind-top"><span class="kind-k">下载</span><span class="pill mute">含自动程序</span></div><div class="figs">${trafficFig("克隆", traffic.clones, "noise")}${trafficFig("独立克隆者", traffic.cloneUniques, "noise")}</div><p>完整下载。混有自动程序，不是打开页面的人。</p></div><div class="kind open"><div class="kind-top"><span class="kind-k">打开页面</span></div><div class="figs">${trafficFig("仓库浏览", traffic.views, "reach")}${trafficFig("独立访客", traffic.viewUniques, "reach")}${trafficFig("课程网站", courseTotal, "reach", "本站合计", "course")}</div><p>仓库页近 14 天。课程网站是本站全部打开，不是这 14 天。</p><div class="sub"><span>来源网站</span><b>浏览 · 独立</b></div>${referrerRows}<div class="sub"><span>热门内容</span><b>浏览 · 独立</b></div>${pathRows}</div></div><p class="quiet">GitHub 按 UTC 日期统计，比北京时间晚 8 小时。</p>`;
}

function barRow(label, count, uniques, max, title) {
  const width = widthOf(count, max);
  const view = shown(count, "reach");
  const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
  return `<div class="bar-row"><span class="bl"${titleAttr}>${escapeHtml(label)}</span><span class="bv"><b class="${view.cls}">${escapeHtml(view.text)}</b> · ${escapeHtml(formatCount(uniques))}</span><span class="track"><i style="width:${width}%"></i></span></div>`;
}

function timeline(items, kind) {
  let last = "";
  let out = "";
  for (const item of items) {
    const when = beijingParts(kind === "commit" ? item.date : item.at);
    if (!when) continue;
    if (when.date !== last) {
      out += `<li class="day" aria-hidden="true">${escapeHtml(when.date)}</li>`;
      last = when.date;
    }
    if (kind === "commit") {
      const who = item.authorName || item.authorLogin || "未知";
      out += `<li><span class="d${item.merge ? " merge" : ""}"></span><span class="w"><b>${escapeHtml(when.time)}</b>${escapeHtml(when.md)}</span><span class="c"><span class="msg">${escapeHtml(item.message || "（没有说明）")}</span><span class="meta"><code>${escapeHtml(item.sha)}</code><span>${escapeHtml(who)}</span>${item.merge ? '<span class="pill done">合并</span>' : ""}</span></span></li>`;
    } else {
      const pill = item.merged
        ? '<span class="pill done">已合并</span>'
        : item.state === "open"
          ? '<span class="pill reach">打开中</span>'
          : '<span class="pill mute">已关闭</span>';
      out += `<li><span class="d${item.merged ? " merge" : ""}"></span><span class="w"><b>${escapeHtml(when.time)}</b>${escapeHtml(when.md)}</span><span class="c"><span class="msg">${escapeHtml(item.title || "（没有标题）")}</span><span class="meta"><code>#${escapeHtml(item.number)}</code><span>${escapeHtml(item.branch || "")}</span><span>${escapeHtml(item.user || "")}</span>${pill}</span></span></li>`;
    }
  }
  return `<ol class="tl">${out}</ol>`;
}

function splitBar(parts) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  if (!total) return "";
  return `<div class="split-bar" aria-hidden="true">${parts.map((part, index) => {
    const cls = index === 0 ? "a" : index === 1 ? "b" : "c";
    return `<i class="${cls}" style="width:${((part.value / total) * 100).toFixed(1)}%"></i>`;
  }).join("")}</div>`;
}

function legend(parts) {
  return `<div class="lang-legend">${parts.map((part, index) => `<span><i style="background:${BAR_COLORS[index % BAR_COLORS.length]}"></i>${escapeHtml(part.label)} <b>${escapeHtml(part.text)}</b>${part.extra ? ` ${escapeHtml(part.extra)}` : ""}</span>`).join("")}</div>`;
}

function commitsBody(github) {
  const commits = github?.commits;
  if (!commits) {
    return `<div class="d-title"><h3>提交</h3><span class="unread">本次未读取</span></div><p class="quiet">这次没有读到提交记录。提交次数显示为「—」，不是 0。</p>`;
  }
  const people = github.contributors || [];
  const parts = people.map((person) => ({ label: person.login, value: person.count, text: formatCount(person.count) }));
  const note = commits.complete ? "" : `<p class="quiet">时间线只列出最近 ${escapeHtml(formatCount(commits.items.length))} 次，更早的提交这次没有列完，所以上面的次数不是全部。</p>`;
  const authors = splitBar(parts);
  return `<div class="d-title"><h3>提交</h3><small>${escapeHtml(formatCount(commits.count))} 次${commits.complete ? "" : "（未列完）"}</small></div>${authors}${parts.length ? legend(parts) : ""}<div class="sub"><span>时间线</span><b>北京时间</b></div>${commits.items.length ? timeline(commits.items, "commit") : `<p class="quiet">还没有提交。</p>`}${note}`;
}

function pullsBody(github) {
  const pulls = github?.pulls;
  if (!pulls) {
    return `<div class="d-title"><h3>Pull requests</h3><span class="unread">本次未读取</span></div><p class="quiet">这次没有读到 Pull request。已合并的数量显示为「—」，不是 0。</p>`;
  }
  const pills = [countPill(pulls.merged, "已合并", "done"), countPill(pulls.open, "打开", "reach")];
  if (pulls.closed > 0) pills.push(countPill(pulls.closed, "已关闭", ""));
  const note = pulls.complete ? "" : `<p class="quiet">列表可能没有列完。</p>`;
  return `<div class="d-title"><h3>Pull requests</h3>${pills.join("")}</div><div class="sub"><span>按时间</span><b>北京时间</b></div>${pulls.items.length ? timeline(pulls.items, "pr") : `<p class="quiet">还没有 Pull request。</p>`}${note}`;
}

function codeBody(github) {
  const languages = github?.languages;
  const people = github?.contributors;
  if (!github?.ok) {
    return `<div class="d-title"><h3>语言与贡献者</h3><span class="unread">本次未读取</span></div><p class="quiet">这次没有读到语言和贡献者。</p>`;
  }
  const langBlock = !languages
    ? `<p class="quiet">语言这次没有读到。</p>`
    : languages.items.length
      ? `<div class="sub"><span>语言</span><b>${escapeHtml(formatCount(languages.total))} bytes</b></div>${splitBar(languages.items.map((item) => ({ value: item.bytes })))}${legend(languages.items.map((item) => ({ label: item.name, text: percentText(item.percent), extra: formatCount(item.bytes) })))}`
      : `<p class="quiet">GitHub 没有返回语言统计。</p>`;
  const max = people?.length ? Math.max(...people.map((person) => person.count), 0) : 0;
  const peopleBlock = !people
    ? `<p class="quiet">贡献者这次没有读到。</p>`
    : `<div class="sub"><span>贡献者</span><b>${escapeHtml(formatCount(people.reduce((sum, person) => sum + person.count, 0)))} 次提交</b></div>${people.length ? `<div class="bars">${people.map((person) => `<div class="bar-row"><span class="bl">${escapeHtml(person.login)}</span><span class="bv"><b>${escapeHtml(formatCount(person.count))}</b> 次</span><span class="track"><i style="width:${widthOf(person.count, max)}%"></i></span></div>`).join("")}</div>` : `<p class="quiet">还没有贡献者。</p>`}`;
  return `<div class="d-title"><h3>语言与贡献者</h3></div>${langBlock}${peopleBlock}<p class="quiet">语言比例只说明代码文件的大小，不代表访问量。贡献者是提交代码的 GitHub 账号，不是课程访客。</p>`;
}

function branchesBody(github) {
  const branches = github?.branches;
  if (!branches) {
    return `<div class="d-title"><h3>分支</h3><span class="unread">本次未读取</span></div><p class="quiet">这次没有读到分支。</p>${releaseTiles(github)}`;
  }
  const fallback = branches.defaultBranch || github.defaultBranch || "";
  const chips = branches.names.map((name) => `<span class="chip${name === fallback ? " main" : ""}">${escapeHtml(name)}</span>`).join("");
  const note = branches.complete ? "" : `<p class="quiet">分支没有列完。</p>`;
  return `<div class="d-title"><h3>分支</h3><small>${escapeHtml(formatCount(branches.names.length))} 个${branches.complete ? "" : "（未列完）"}</small></div><div class="chips" style="margin-top:.5rem">${chips}</div>${note}<div class="tiles two" style="margin-top:.8rem">${tile("Releases", github.releases ? github.releases.count : null, "done")}${tile("Tags", github.tags ? github.tags.count : null, "done")}</div>`;
}

function repoDetailLine(github) {
  if (!github?.ok) return "这次没有读到";
  const bits = [];
  if (github.private === false) bits.push("Public");
  if (github.private === true) bits.push("Private");
  if (github.license) bits.push(github.license);
  if (github.defaultBranch) bits.push(github.defaultBranch);
  return bits.join(" · ") || "已读取";
}

function commitsDetail(github) {
  const commits = github?.commits;
  if (!commits?.items?.length) return commits ? "还没有提交" : "这次没有读到";
  const latest = commits.items[0];
  const when = beijingParts(latest.date);
  const stamp = when ? `${when.md} ${when.time}` : "";
  return `最新 ${stamp}${stamp ? " · " : ""}${latest.message || ""}`.trim();
}

function pullsDetail(github) {
  const pulls = github?.pulls;
  if (!pulls) return "这次没有读到";
  if (!pulls.items.length) return "还没有 Pull request";
  const latest = pulls.items[0];
  const head = pulls.merged === pulls.items.length && pulls.open === 0 ? "全部已合并" : `${formatCount(pulls.open)} 打开`;
  return `${head} · 最新 #${latest.number} ${latest.title || ""}`.trim();
}

function codeDetail(github) {
  const items = github?.languages?.items || [];
  if (!github?.ok) return "这次没有读到";
  if (!github.languages) return "语言没有读到";
  if (!items.length) return "没有语言统计";
  return items.map((item) => item.name).join(" · ");
}

function codeSide(github) {
  const top = github?.languages?.items?.[0];
  if (!github?.ok || !github.languages) return sideText("—", "unknown");
  if (!top) return sideNum(0, "");
  return sideText(percentText(top.percent), "", top.name);
}

function branchDetail(github) {
  if (!github?.branches) return "这次没有读到";
  const name = github.branches.defaultBranch || github.defaultBranch;
  return name ? `默认 ${name}` : "已读取";
}

function githubColumn(github, course) {
  const ready = Boolean(github?.ok);
  const name = ready && github.fullName ? github.fullName : GITHUB_FULL_NAME;
  const meta = ready
    ? escapeHtml(name)
    : `${escapeHtml(GITHUB_FULL_NAME)} <span class="unread">本次未读取</span>`;
  const traffic = github?.traffic;
  const items = [
    listItem({
      id: "g-repo",
      side: "github",
      short: "仓库概况",
      badge: ghBadge("repo"),
      name: "仓库概况",
      detail: repoDetailLine(github),
      sideHtml: sideNum(ready ? github.stars : null, "reach", ready && github.stars != null ? "Stars" : ""),
      body: repoBody(github),
    }),
    listItem({
      id: "g-traffic",
      side: "github",
      short: "GitHub 流量",
      badge: ghBadge("traffic"),
      name: "GitHub 流量",
      detail: trafficDetail(traffic),
      sideHtml: trafficSide(traffic),
      body: trafficBody(github, course),
    }),
    listItem({
      id: "g-commits",
      side: "github",
      short: "提交",
      badge: ghBadge("commit"),
      name: "提交",
      detail: commitsDetail(github),
      sideHtml: sideNum(github?.commits ? github.commits.count : null, "", github?.commits ? "次" : ""),
      body: commitsBody(github),
    }),
    listItem({
      id: "g-prs",
      side: "github",
      short: "Pull requests",
      badge: ghBadge("pr"),
      name: "Pull requests",
      detail: pullsDetail(github),
      sideHtml: sideNum(github?.pulls ? github.pulls.merged : null, "done", github?.pulls ? "已合并" : ""),
      body: pullsBody(github),
    }),
    listItem({
      id: "g-code",
      side: "github",
      short: "语言与贡献者",
      badge: ghBadge("code"),
      name: "语言与贡献者",
      detail: codeDetail(github),
      sideHtml: codeSide(github),
      body: codeBody(github),
    }),
    listItem({
      id: "g-branches",
      side: "github",
      short: "分支",
      badge: ghBadge("branch"),
      name: "分支",
      detail: branchDetail(github),
      sideHtml: sideNum(github?.branches ? github.branches.names.length : null, "", github?.branches ? "个" : ""),
      body: branchesBody(github),
    }),
  ].join("");
  const commitCount = github?.commits ? github.commits.count : null;
  const merged = github?.pulls ? github.pulls.merged : null;
  return `<section class="col col-gh" aria-labelledby="hGh"><div class="col-head"><h2 id="hGh">GitHub</h2><span class="col-meta">${meta}</span></div><div class="strip">${stat("Stars", ready ? github.stars : null, "reach")}${stat("Forks", ready ? github.forks : null, "reach")}${stat("提交", commitCount, "")}${stat("已合并 PR", merged, "done")}</div><div class="list" id="ghList">${items}</div></section>`;
}

function glossaryChrome() {
  return group("页面", "页面与操作", [
    term("访问", "页面左上角的标题，表示这是查看访问情况的后台。「Interactive JS Lessons」是这个课程网站的名字。"),
    term("退出", "右上角的按钮，用来退出登录。退出之后，要重新输入密码才能再看这些数字。"),
    term("顶部对照栏", "标题下面那一条。左边一格显示已打开的课程，右边一格显示已打开的 GitHub 项目；还没打开时显示「课程」「GitHub」。点已打开的那一格，会收起对应的详情。"),
    term("⇄", "表示左右两边放在一起对照。"),
    term("对照", "两边都打开了一项以后，这个按钮才能点（变蓝）。点了以后进入对照模式，把打开的课程详情和打开的 GitHub 详情放在一起看。只打开一边时按钮是灰色的，点不了。"),
    term("返回", "在对照模式里，顶部原来「对照」的位置会变成「返回」。点它回到左右两栏，之前打开的两项仍然保持打开。"),
    term("每一行右边的小箭头", "向下的箭头表示这一行可以点开；点开后箭头朝上，表示再点一次可以收起。"),
    term("⇄ 对照（详情里的小按钮）", "另一边也打开了一项时，展开的详情右上角会出现这个小按钮，作用和顶部的「对照」一样。"),
    term("对照模式的两个面板", "左边面板是打开的课程，右边面板是打开的 GitHub 项目。面板上方的小字「课程访问」「GitHub」说明这一边来自哪一栏。"),
    term("面板上的切换按钮", "课程面板上方是课的序号，GitHub 面板上方是各个项目名。点一下就换成那一项的详情，另一边不变。"),
    term("手机上的「课程 / GitHub / 上下」", "手机屏幕窄，对照时用这三个按钮切换：只看课程详情、只看 GitHub 详情，或者「上下」把两个详情叠在一起。"),
    term("手机底部的切换条", "手机上打开任意一项后，屏幕底部出现一条：左边是已打开的课程，中间是已打开的 GitHub 项目，右边是「对照」。点前两个会滚动到那一项；两边都打开后，点「对照」进入对照。"),
    term("颜色", "<b>蓝色</b>表示打开、进入或点过；<b>绿色</b>表示已发布、已合并、完成、通过；<b>红色</b>表示数量是 0，或还没通过、还没完成；<b>灰色的「—」</b>表示这次没有读到数字，不是 0。"),
    term("名词解释", "页面最下面这一块。默认收着。点左边的三角展开或收起。里面的每一组和每一条也默认收着，各自有一个三角。"),
  ].join(""));
}

function lessonNumbers(row) {
  const steps = row.steps.map((step) => `步骤 ${step.step} 通过 ${formatCount(step.pass)}、进入 ${formatCount(step.open)}`).join("；");
  return `${escapeHtml(row.label)}：页面打开 ${escapeHtml(formatCount(row.visits))}；漏斗打开 ${escapeHtml(formatCount(row.open))}、进入练习 ${escapeHtml(formatCount(row.practice))}、完成练习 ${escapeHtml(formatCount(row.practiceDone))}、开始考试 ${escapeHtml(formatCount(row.examStart))}、完成考试 ${escapeHtml(formatCount(row.examDone))}、完成课程 ${escapeHtml(formatCount(row.lessonDone))}。${steps ? escapeHtml(steps) : ""}`;
}

function glossaryCourse(course) {
  const lessons = course.rows.filter((row) => row.isLesson);
  const homes = course.rows.filter((row) => !row.isLesson);
  const lessonList = lessons.map((row) => `${escapeHtml(row.label)}（${escapeHtml(row.detail || "没有英文名")}）页面打开 ${escapeHtml(formatCount(row.visits))} 次`).join("；");
  const homeTerms = homes.map((row) => term(
    `${escapeHtml(row.label)} ${gv(row.visits, "reach")}`,
    `${escapeHtml(row.label)}这一行是课程网站里这个页面被打开的次数，右边的数字是 ${escapeHtml(formatCount(row.visits))}。路径是 ${code(row.path)}。它算进「总访问」，不算进「课程打开」。点开后的「页面打开」是同一个数字。`,
  )).join("");
  const averages = course.rows.filter((row) => row.examDone > 0).map((row) => `${escapeHtml(row.label)} 平均答对 ${escapeHtml(pretty(row.examCorrect / row.examDone))} / ${escapeHtml(pretty(row.examQuestions / row.examDone))}`);
  return [
    group("左栏", "课程访问", [
      term("课程访问", "左栏的标题，指课程网站本身被访问的情况。右边 GitHub 上的仓库信息不是一回事。"),
      term(`总访问 ${gv(course.total, "reach")}`, `课程网站所有页面被打开的总次数，包括首页和各课，现在是 ${escapeHtml(formatCount(course.total))}。同一个人打开两次会算两次。刷新也会再算一次。`),
      term(`课程打开 ${gv(course.lessonOpens, "reach")}`, `各个课程页面被打开的次数合计，现在是 ${escapeHtml(formatCount(course.lessonOpens))}。首页不算在这里。它不等于人数。`),
      term(`进入练习 ${gv(course.practice, "reach")}`, `各课「进入练习」的次数合计，现在是 ${escapeHtml(formatCount(course.practice))}。这是学习漏斗里的次数：同一次打开里重复发送只记一次，刷新会再记一次。`),
      term(`完成考试 ${gv(course.examDone, "done")}`, `各课做完测验的次数合计，现在是 ${escapeHtml(formatCount(course.examDone))}。大于 0 时是绿色，0 是红色。`),
      term("每一行右边的数字", "这一行页面被打开的次数。大于 0 是蓝色，0 是红色。点这一行可以展开详情。"),
      homeTerms,
      term("各课", lessonList || "现在没有课程行。"),
    ].join("")),
    group("左栏", "课程详情", [
      term(`已发布 ${gvText("绿色", "done")}`, "这节课已经放在公开的课程网站上。"),
      term("打开课程 / 完成练习 / 完成考试", "三个小卡片。打开课程是这节课页面被打开的次数，和这一行右边的数字相同。完成练习、完成考试是漏斗里的次数。"),
      averages.length ? term("平均答对", `有人交过卷时才出现。它是交卷时记下的答对题数和题目数，按完成次数平均。现在：${averages.join("；")}。这里没有每一份答卷，也没有题目内容。`) : "",
      term("课程漏斗", "按学习顺序的六步，用来看从打开课程到完成课程，每一步记下多少次。蓝色是打开或进入，绿色是完成，红色的 0 是还没有。横条按这一课六步里最大的数字缩放。"),
      term("1 打开课程", "漏斗第一步，是记入学习漏斗的打开次数。同一次打开里重复发送只记一次。它和上面「打开课程」卡片的页面打开次数通常接近；同一次打开被重复发送时，页面次数会更大。"),
      term("2 进入练习", "学习者进入了这一课的练习部分。"),
      term("3 完成练习", "学习者把这一课的练习步骤都做完了。"),
      term("4 开始考试", "学习者开始做这一课的测验。"),
      term("5 完成考试", "学习者交了这一课的测验。"),
      term("6 完成课程", "学习者完成了这一课。"),
      term("各课目前的数字", lessons.map(lessonNumbers).join("<br>") || "没有课程。"),
      term("练习步骤", "每课练习的每个步骤。大数字是通过次数：大于 0 是绿色，0 是红色。下面的「进入」是打开这个步骤的次数，大于 0 是蓝色，0 是红色。绿色横条按这一课里通过次数最多的步骤缩放。没有数字时的虚线只是占位。"),
      term("路径", "这节课在仓库里的文件夹，例如某一课的 lessons/ 开头的路径。"),
      term("仓库里的这一课", "GitHub 上最早改到这一课文件的那次提交：说明、提交编号的前 7 位、北京时间、提交者。能对应到 Pull request 时会写 PR 编号；已经合并的会写「已合并」。没有 PR 编号，表示这是直接提交，不是通过 Pull request 合并的。没读到时显示「本次未读取」，不填示例编号。"),
      term("GitHub ›", "小按钮。点它会在右边打开「Pull requests」或「提交」，看这一课对应的那一项。"),
      term("线上不保存逐台设备和 IP。", "课程网站只保存合计次数，不保存每一台设备的记录，也不保存访客的 IP 地址。这里没有这类明细，也不能补出来。"),
    ].join("")),
  ].join("");
}

function joinList(items) {
  return items.length ? items.join("、") : "没有";
}

function glossaryGithub(github, course) {
  if (!github?.ok) {
    return [
      group("右栏", "GitHub", [
        term("GitHub", "右栏的标题。GitHub 是存放这个项目代码的网站。"),
        term(`${escapeHtml(GITHUB_FULL_NAME)} ${gvText("本次未读取", "mute")}`, "这是要查看的仓库。这次没有读到它的公开信息，所以 Stars、Forks、提交、已合并 PR 都是「—」，不是 0。"),
        term("Stars / Forks / 提交 / 已合并 PR", "顶上四个数字。这次都没有读到。"),
        term("仓库概况", "点开后说明这次没有读到仓库的公开、许可、分支、时间和链接。"),
        term("GitHub 流量", "GitHub 自己统计的仓库页面浏览和克隆。它不是课程网站的访问。这次没有读到，页面不显示猜测的浏览或克隆数字。"),
        term("提交", "这次没有读到提交记录。"),
        term("Pull requests", "这次没有读到 Pull request。"),
        term("语言与贡献者", "这次没有读到语言比例和贡献者。"),
        term("分支", "这次没有读到分支、Releases 和 Tags。"),
        term("—", "表示这个数字这次没有读到，不代表是 0。"),
      ].join("")),
    ].join("");
  }
  const traffic = github.traffic;
  const people = github.contributors || [];
  const authorNames = [...new Set((github.commits?.items || []).map((item) => item.authorName).filter(Boolean))];
  const pulls = github.pulls?.items || [];
  const languages = github.languages?.items || [];
  const branches = github.branches?.names || [];
  const trafficTerms = !traffic?.available
    ? [
        term(`GitHub 流量 ${gvText("本次未读取", "mute")}`, `${traffic?.reason === "no-token" ? "读取浏览和克隆需要仓库权限，当前环境没有这种令牌。" : traffic?.reason === "denied" ? "这次读取被拒绝。" : "这次没有读到。"}所以这一行是「—」。GitHub 流量只统计 github.com 上的仓库页面，不是课程网站。这里不填示例里的克隆或浏览数字。`),
      ]
    : [
        term(`GitHub 流量 ${gv(traffic.clones, "noise")} ${gv(traffic.views)}`, `这一行右边并排两个数字。墨色 ${escapeHtml(formatCount(traffic.clones))} 是克隆，蓝色 ${escapeHtml(formatCount(traffic.views))} 是仓库浏览。小字是 ${escapeHtml(trafficDetail(traffic))}。GitHub 按 UTC 日期划分每一天，UTC 比北京时间晚 8 小时。这不是课程网站的访问。`),
        term(`克隆 ${gv(traffic.clones, "noise")}`, `这 14 天里仓库被完整下载（git clone）的次数，一共 ${escapeHtml(formatCount(traffic.clones))}。已经下载过之后再更新（git pull）不算在里面。克隆里包括自动程序，所以次数不等于人数。`),
        term(`独立克隆者 ${gv(traffic.cloneUniques, "noise")}`, `GitHub 认为的不同克隆来源，一共 ${escapeHtml(formatCount(traffic.cloneUniques))}。GitHub 没有说明怎样区分，所以这不等于人数。`),
        term(`浏览 ${gv(traffic.views)}`, `这 14 天里，github.com 上这个仓库页面被浏览了 ${escapeHtml(formatCount(traffic.views))} 次。不算课程页面。`),
        term(`独立访客 ${gv(traffic.viewUniques)}`, `这些浏览来自 GitHub 认为的 ${escapeHtml(formatCount(traffic.viewUniques))} 个不同访客。GitHub 没有说明怎样区分。`),
        term("机器噪声和打开页面", `同一块里分成两层，只说明每个数字在数什么。下载是克隆 ${escapeHtml(formatCount(traffic.clones))} 和独立克隆者 ${escapeHtml(formatCount(traffic.cloneUniques))}，混有自动程序、持续集成、镜像和扫描。GitHub 不说明各占多少，所以不拆出真人次数，也不写比例。打开页面是仓库浏览 ${escapeHtml(formatCount(traffic.views))}、独立访客 ${escapeHtml(formatCount(traffic.viewUniques))}，以及课程网站的总访问 ${escapeHtml(formatCount(course?.total))}。前两个是 github.com 上的仓库页，近 14 天；课程网站是本站记下的全部打开，不是这 14 天。蓝色只用于打开页面，下载用墨色。`),
        term("来源网站", traffic.referrersRead ? (traffic.referrers.length ? `右边两个数字，前一个是浏览次数，后一个是独立访客。这次读到：${traffic.referrers.map((item) => `${escapeHtml(item.name)} ${escapeHtml(formatCount(item.count))} · ${escapeHtml(formatCount(item.uniques))}`).join("；")}。直接打开或从 GitHub 里面点进来的不会出现在这里。` : "这次读到了，但这 14 天没有来源网站。直接打开或从 GitHub 里面点进来的不会出现在来源里。") : "来源网站这次没有读到。"),
        term("热门内容", traffic.pathsRead ? (traffic.paths.length ? `被浏览过的仓库页面。${traffic.paths.map((item) => `${escapeHtml(item.title || item.path)}（${escapeHtml(item.path)}）${escapeHtml(formatCount(item.count))} · ${escapeHtml(formatCount(item.uniques))}`).join("；")}。` : "这次读到了，但这 14 天没有热门内容。") : "热门内容这次没有读到。"),
      ];
  return [
    group("右栏", "GitHub 概览", [
      term("GitHub", "右栏的标题。这里是仓库本身的公开信息，不是课程网站的访问。"),
      term(escapeHtml(github.fullName), "仓库名字。斜线前面是账号，后面是项目。"),
      term(`Stars ${gv(github.stars, "reach")}`, `星标数，现在是 ${escapeHtml(shown(github.stars).text)}。点 Star 表示收藏或觉得有用。星标不等于访问次数，也不等于学过这门课的人数。这里不列出点星标的账号。`),
      term(`Forks ${gv(github.forks, "reach")}`, `别人把仓库复制到自己账号下的次数，现在是 ${escapeHtml(shown(github.forks).text)}。0 是红色，表示目前没有。`),
      term(`提交 ${gv(github.commits ? github.commits.count : null, "")}`, github.commits ? `默认分支上读到的提交次数是 ${escapeHtml(formatCount(github.commits.count))}${github.commits.complete ? "" : "，列表还没有列完"}。详见下面的「提交」。` : "提交次数这次没有读到。"),
      term(`已合并 PR ${gv(github.pulls ? github.pulls.merged : null, "done")}`, github.pulls ? `已经合并进默认分支的 Pull request 数量，现在是 ${escapeHtml(formatCount(github.pulls.merged))}。详见下面的「Pull requests」。` : "已合并的 Pull request 这次没有读到。"),
      term("仓库概况", `这一行点开后是仓库的基本信息。小字「${escapeHtml(repoDetailLine(github))}」是公开状态、许可证和默认分支里这次读到的部分。`),
      term("Public / Private", github.private === false ? "Public 表示仓库是公开的，任何人都能在 GitHub 上看到代码。" : github.private === true ? "Private 表示仓库不是公开的。" : "这次没有读到仓库是公开还是私有。"),
      term(`许可 ${github.license ? gvText(github.license, "mute") : gv(null)}`, github.license ? `${escapeHtml(github.license)} 是仓库标明的许可证。MIT 是一种宽松的开源许可证：别人可以自由使用、修改和分享这些代码，但要保留原来的版权和许可证声明。` : "这次没有读到许可证。"),
      term(`Watching ${gv(github.watchers, "reach")}`, `关注仓库的账号数，现在是 ${escapeHtml(shown(github.watchers).text)}。有新动态时他们会收到通知。它不等于访问量。这里不列出关注的人。`),
      term(`Open issues ${gv(github.openIssues, "reach")}`, github.openIssues == null ? "未关闭的 Issue 这次没有读到。" : `Issue 是 GitHub 上的问题或讨论。Open 表示还没关闭。现在是 ${escapeHtml(formatCount(github.openIssues))}${github.openIssuesComplete ? "" : "，列表可能没有列完"}。0 表示没有未关闭的 Issue，所以是红色。`),
      term(`默认分支 ${github.defaultBranch ? gvText(github.defaultBranch, "mute") : gv(null)}`, github.defaultBranch ? `打开仓库时默认看到的分支，现在是 ${escapeHtml(github.defaultBranch)}。` : "默认分支这次没有读到。"),
      term(`创建 ${gvText(beijingText(github.createdAt), "mute")}`, "仓库建立的时间，已经换成北京时间。"),
      term(`最近推送 ${gvText(beijingText(github.pushedAt), "mute")}`, "最后一次把代码推送到 GitHub 的时间，北京时间。"),
      term("主页", github.homepage ? `仓库设置里填写的网站地址，现在是 ${code(urlLabel(github.homepage))}。点它可以打开。` : "仓库没有填写主页，所以这里写「没有填写」。"),
      term("仓库", `这个项目在 GitHub 上的地址 ${code(urlLabel(github.htmlUrl))}。点它可以打开。`),
      term("发布", "这一小块是 Releases 和 Tags 的数量。分支那一行点开后，下面再次显示同一组数字。"),
      term(`Releases ${gv(github.releases ? github.releases.count : null, "done")}`, github.releases ? `Release 是 GitHub 上正式标出的版本。现在是 ${escapeHtml(formatCount(github.releases.count))}${github.releases.complete ? "" : "，可能没有列完"}。0 表示还没有 Release。课程网站的发布不依赖 Release，所以 0 不代表课程没有发布。${github.releases.items.length ? `已列出：${github.releases.items.map((item) => escapeHtml(item.name || item.tag)).join("、")}。` : ""}` : "Releases 这次没有读到。"),
      term(`Tags ${gv(github.tags ? github.tags.count : null, "done")}`, github.tags ? `Tag 是给某一次提交起的版本标记。现在是 ${escapeHtml(formatCount(github.tags.count))}${github.tags.complete ? "" : "，可能没有列完"}。${github.tags.names.length ? `已列出：${github.tags.names.map((name) => escapeHtml(name)).join("、")}。` : "0 表示还没有打过标记。"}` : "Tags 这次没有读到。"),
    ].join("")),
    group("右栏", "GitHub 流量", trafficTerms.join(""), true),
    group("右栏", "提交", [
      term(`提交 ${gv(github.commits ? github.commits.count : null, "")}`, github.commits ? `提交是一次保存下来的代码改动。这里读到 ${escapeHtml(formatCount(github.commits.count))} 次${github.commits.complete ? "" : "，时间线没有列完"}。提交多不代表访问多。` : "提交这次没有读到。"),
      ...people.map((person) => term(`${escapeHtml(person.login)} ${gv(person.count, "reach")}`, `${escapeHtml(person.login)} 是 GitHub 账号，在已统计的提交里有 ${escapeHtml(formatCount(person.count))} 次。这是改代码的人，不是课程访客。`)),
      term("时间线上的作者名", authorNames.length ? `每条提交下面的名字是提交时写的作者名，现在能看到：${authorNames.map((name) => escapeHtml(name)).join("、")}。它和上面的 GitHub 账号可能不一样，例如同一个人可以换显示名。` : "这次没有读到作者名。"),
      term("上方的比例条", people.length ? `按贡献者的提交数分成几段：${people.map((person) => `${escapeHtml(person.login)} ${escapeHtml(formatCount(person.count))}`).join("，")}。` : "这次没有可以分成比例的贡献者。"),
      term("时间线", "提交按时间从新到旧排列。每一行的文字是该次提交说明的第一行。"),
      term("北京时间", "提交和 Pull request 的时间都已换成北京时间（UTC+8）。"),
      term("日期分隔", "时间线里的小日期，表示下面这些记录发生在北京时间的这一天。"),
      term("时间线左侧的时间和日期", "上面是时:分，下面是月/日，都是北京时间。"),
      term("提交编号", "每次提交的唯一编号，这里显示前 7 位，用来找到某一次具体的改动。"),
      term(`合并 ${gvText("合并", "done")}`, "以「Merge pull request」开头的提交，是把一个 Pull request 合并进来时生成的。绿色圆点和「合并」标出这类提交。"),
      github.commits && !github.commits.complete ? term("未列完", "提交太多，时间线只列出最近的一部分。顶上的次数就不是全部。") : "",
    ].join("")),
    group("右栏", "Pull requests、分支、语言", [
      term(`Pull requests ${gv(github.pulls ? github.pulls.items.length : null, "reach")}`, github.pulls ? `Pull request 是「请把这个分支的改动合并进来」的请求。这次读到 ${escapeHtml(formatCount(github.pulls.items.length))} 个${github.pulls.complete ? "" : "，可能没有列完"}。` : "Pull request 这次没有读到。"),
      term(`已合并 ${gv(github.pulls ? github.pulls.merged : null, "done")}`, "改动已经进入默认分支。绿色表示已经合并，数量是 0 时改成红色。"),
      term(`打开 ${gv(github.pulls ? github.pulls.open : null, "reach")}`, "还没合并、也没关闭的 Pull request。0 是红色，表示现在没有等待处理的。大于 0 是蓝色。"),
      github.pulls?.closed ? term(`已关闭 ${gv(github.pulls.closed, "")}`, "关闭了但没有合并的 Pull request。") : "",
      term("PR 编号和标题", pulls.length ? `每一行是一个 Pull request 的标题。现在有：${pulls.map((item) => `#${item.number} ${escapeHtml(item.title || "（没有标题）")}`).join("；")}。` : "现在没有 Pull request 行。"),
      term("PR 下面的分支名和账号", "分支名是改动来自哪条分支。旁边的账号是发起这个 Pull request 的人。"),
      term("按时间", "Pull request 按合并、关闭或更新的时间从新到旧排列，时间是北京时间。"),
      term("语言与贡献者", languages.length ? `按文件大小统计编程语言。合计 ${escapeHtml(formatCount(github.languages.total))} bytes。${languages.map((item) => `${escapeHtml(item.name)} ${escapeHtml(formatCount(item.bytes))} bytes，${escapeHtml(percentText(item.percent))}`).join("；")}。比例只说明文件大小，不代表访问量或课程内容多少。` : "语言统计这次没有可显示的结果。"),
      ...languages.map((item) => term(`${escapeHtml(item.name)} ${gvText(`${formatCount(item.bytes)} bytes · ${percentText(item.percent)}`, "")}`, `${escapeHtml(item.name)} 文件的总大小是 ${escapeHtml(formatCount(item.bytes))} bytes，占 ${escapeHtml(percentText(item.percent))}。bytes（字节）是文件大小的单位。`)),
      term("贡献者", people.length ? `每位贡献者的提交数：${people.map((person) => `${escapeHtml(person.login)} ${escapeHtml(formatCount(person.count))} 次`).join("，")}。横条按其中最多的次数缩放。` : "贡献者这次没有可显示的结果。"),
      term(`分支 ${gv(github.branches ? github.branches.names.length : null, "")}`, github.branches ? `分支是代码的一条独立路线。这次读到 ${escapeHtml(formatCount(github.branches.names.length))} 个${github.branches.complete ? "" : "，可能没有列完"}。名字：${joinList(branches.map((name) => escapeHtml(name)))}。` : "分支这次没有读到。"),
      term(`默认分支标记 ${gvText(github.defaultBranch || "默认", "done")}`, "列表里和默认分支同名的那一枚是绿色，表示课程网站从这条分支发布。其他分支不是另一个已发布版本。"),
      term("分支这一行的小字", `「${escapeHtml(branchDetail(github))}」表示默认分支是哪一条。`),
    ].join("")),
  ].join("");
}

function shell({ mode, body, dock = "", script = "" }) {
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
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&family=Noto+Sans+SC:wght@400;500;600&display=swap" rel="stylesheet">
<style>${CSS}</style>
</head>
<body class="${mode}">
<main>
${body}
</main>
${dock}
${script ? `<script>${script}</script>` : ""}
</body>
</html>`;
}

function logoutForm(action) {
  return `<form method="post" action="${escapeHtml(action)}"><button class="logout" type="submit" name="logout" value="1">退出</button></form>`;
}

const DOCK = `<div class="dock" id="dock" role="group" aria-label="切换已打开的详情"><button type="button" data-go="course">课程</button><button type="button" data-go="github">GitHub</button><button type="button" data-go="compare">对照</button></div>`;

export function renderDashboard(stats, action, github = null) {
  seq = 0;
  const ready = github?.ok ? github : null;
  const course = buildCourse(stats || {});
  const source = ready || { ok: false, traffic: github?.traffic || { available: false, reason: github?.ok === false ? "error" : "error" } };
  const body = `<header><div class="brand"><h1>访问</h1><small>Interactive JS Lessons</small></div>${logoutForm(action)}</header>
<div class="cmp-bar" id="cmpBar"><button type="button" class="slot" id="slotCourse" disabled><span class="k">课程</span><span class="v">课程</span></button><span class="cmp-vs" aria-hidden="true">⇄</span><button type="button" class="slot" id="slotGh" disabled><span class="k">GitHub</span><span class="v">GitHub</span></button><button type="button" class="cmp-btn" id="cmpBtn" disabled>对照</button></div>
<div class="cols" id="cols">${courseColumn(course, ready)}${githubColumn(ready, course)}</div>
<section class="cmp" id="cmpView" hidden aria-label="对照"><div class="cmp-head"><h2>对照</h2><div class="seg" role="group" aria-label="切换"><button type="button" data-view="course" aria-pressed="false">课程</button><button type="button" data-view="github" aria-pressed="false">GitHub</button><button type="button" data-view="both" aria-pressed="true">上下</button></div></div><div class="cmp-grid" id="cmpGrid" data-view="both"><article class="pane pane-course" id="paneCourse"></article><article class="pane pane-gh" id="paneGh"></article></div></section>
<section class="gloss" id="gloss" aria-labelledby="hGloss"><div class="gloss-head"><h2 id="hGloss"><button type="button" class="fold fold-main" data-fold aria-expanded="false" aria-controls="glossBody"><span class="tri" aria-hidden="true"></span><span>名词解释</span></button></h2></div><div class="gloss-grid" id="glossBody" hidden>${glossaryChrome()}${glossaryCourse(course)}${glossaryGithub(source, course)}</div></section>`;
  return shell({ mode: "dash", body, dock: DOCK, script: DASH_SCRIPT });
}

export function renderLogin(error, action) {
  const message = error === "rate"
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
