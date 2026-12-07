/* Anonymous lesson events. Visitors see nothing.
   COLLECT_ENDPOINT is sent only from GitHub Pages and localhost.
   This app on *.vercel.app uses same-origin /api/collect.
   The session id lives only in this page's memory. A refresh starts a new visit. */
(function () {
  var COLLECT_ENDPOINT = "https://interactive-js-lessons.vercel.app/api/collect";
  var session = newSession();
  var sent = {};
  var practiceDone = false;
  var examDone = false;
  var lessonDone = false;

  function newSession() {
    var bytes = new Uint8Array(8);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else {
      for (var i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    var hex = "";
    for (var j = 0; j < bytes.length; j += 1) hex += (bytes[j] + 256).toString(16).slice(1);
    return hex;
  }

  function allowed(value) {
    var text = String(value || "").trim();
    if (!text) return "";
    try {
      var parsed = new URL(text, location.origin);
      var host = parsed.hostname;
      var local = host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
      if (parsed.protocol === "https:") return parsed.href;
      if (parsed.protocol === "http:" && local) return parsed.href;
    } catch (e) {}
    return "";
  }

  function endpoint() {
    var host = location.hostname;
    var local = host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
    var pages = host === "checoliu.github.io" || (host.length > 10 && host.slice(-10) === ".github.io");
    if (pages || local) {
      var configured = allowed(COLLECT_ENDPOINT);
      if (configured) return configured;
    }
    if (local || (host.length > 11 && host.slice(-11) === ".vercel.app")) {
      return allowed(location.origin + "/api/collect");
    }
    return "";
  }

  function post(detail) {
    var url = endpoint();
    if (!url || !detail || !detail.event) return;
    var path = location.pathname || "/";
    if (path.length > 200) return;
    var body = { path: path, event: detail.event, session: session };
    if (detail.event === "section_view") body.section = detail.section;
    if (detail.event === "practice_step_open" || detail.event === "practice_step_pass") body.step = detail.step;
    if (detail.event === "exam_complete") {
      body.correct = detail.correct;
      body.total = detail.total;
    }
    var payload = JSON.stringify(body);
    try {
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=UTF-8" },
        body: payload,
        keepalive: true,
        credentials: "omit",
        mode: "cors",
        cache: "no-store",
        referrerPolicy: "no-referrer",
      }).catch(function () {});
    } catch (e) {}
  }

  function eventKey(detail) {
    if (detail.event === "section_view") return "section:" + detail.section;
    if (detail.event === "practice_step_open" || detail.event === "practice_step_pass") {
      return detail.event + ":" + detail.step;
    }
    return detail.event;
  }

  function track(detail) {
    if (!detail || typeof detail.event !== "string") return;
    var key = eventKey(detail);
    if (sent[key]) return;
    sent[key] = true;
    post(detail);
    if (detail.event === "practice_complete") practiceDone = true;
    if (detail.event === "exam_complete") examDone = true;
    if (practiceDone && examDone && !lessonDone) {
      lessonDone = true;
      sent.lesson_complete = true;
      post({ event: "lesson_complete" });
    }
  }

  window.ijslTrack = track;

  function currentSection() {
    var path = location.pathname || "";
    if (path.indexOf("/lessons/") === -1) return "";
    var practice = document.getElementById("view-practice");
    var quiz = document.getElementById("view-quiz");
    var learn = document.getElementById("view-learn");
    if (practice && !practice.classList.contains("hidden")) return "practice";
    if (quiz && !quiz.classList.contains("hidden")) return "exam";
    if (learn && !learn.classList.contains("hidden")) return "lecture";
    return "";
  }

  function sendPage() {
    post({ event: "page_view" });
    var section = currentSection();
    if (!section) return;
    track({ event: "section_view", section: section });
    if (section === "exam") track({ event: "exam_start" });
  }

  function start() {
    sendPage();
    window.addEventListener("pageshow", function (event) {
      if (event.persisted) post({ event: "page_view" });
    });
  }

  if (document.prerendering) {
    document.addEventListener(
      "prerenderingchange",
      function () {
        if (!document.prerendering) start();
      },
      { once: true },
    );
  } else {
    start();
  }
})();
