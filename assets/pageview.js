/* Anonymous page-view ping. Visitors see nothing.
   On GitHub Pages, set COLLECT_ENDPOINT to the Vercel collect URL:
   https://<project>.vercel.app/api/collect
   An empty string pings same-origin /api/collect on localhost and *.vercel.app. */
(function () {
  var COLLECT_ENDPOINT = "";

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
    var configured = allowed(COLLECT_ENDPOINT);
    if (configured) return configured;
    var host = location.hostname;
    var same =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.slice(-11) === ".vercel.app";
    if (!same) return "";
    return allowed(location.origin + "/api/collect");
  }

  function send() {
    var url = endpoint();
    if (!url) return;
    var path = location.pathname || "/";
    if (path.length > 200) return;
    var payload = JSON.stringify({ path: path });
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

  function start() {
    send();
    window.addEventListener("pageshow", function (event) {
      if (event.persisted) send();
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
