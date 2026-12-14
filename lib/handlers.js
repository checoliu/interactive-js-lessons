import {
  clearSessionCookie,
  createSession,
  passwordsMatch,
  readCookie,
  sessionCookie,
  SESSION_COOKIE,
  verifySession,
} from "./auth.js";
import { dashboardCsp, dashboardScript, renderDashboard, renderLogin, renderMessage } from "./dashboard-page.js";
import { loadPublicGithub } from "./github-public.js";
import { clientHash, corsHeaders, isAllowedOrigin, isBot, parseCollect, shanghaiDate } from "./pageviews.js";
import { requestPath, resolveDashboardPath } from "./owner-path.js";
import { getStore } from "./store.js";

const COLLECT_LIMITS = { client: 180, clientWindow: 10 * 60, global: 600, globalWindow: 60 };
const LOGIN_LIMITS = { client: 12, clientWindow: 15 * 60 };
const COLLECT_BODY_MAX = 800;
const LOGIN_BODY_MAX = 2000;

function configuredPassword(deps) {
  const raw = deps.password ?? process.env.DASHBOARD_PASSWORD ?? "";
  return String(raw).trim();
}

function collectResponse(status, origin, env, extra) {
  const headers = corsHeaders(origin, env);
  if (extra) {
    for (const [key, value] of Object.entries(extra)) headers.set(key, value);
  }
  return new Response(null, { status, headers });
}

async function readText(request, max) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(declared) && declared > max) return { error: "size" };
  try {
    const text = await request.text();
    if (text.length > max) return { error: "size" };
    return { text };
  } catch {
    return { error: "body" };
  }
}

export async function handleCollectOptions(request, deps = {}) {
  const env = deps.env ?? process.env;
  const origin = request.headers.get("origin");
  if (origin && !isAllowedOrigin(origin, env)) return collectResponse(403, null, env);
  return collectResponse(204, origin, env);
}

export async function handleCollect(request, deps = {}) {
  const env = deps.env ?? process.env;
  const origin = request.headers.get("origin");
  if (origin && !isAllowedOrigin(origin, env)) return collectResponse(403, null, env);
  if (isBot(request)) return collectResponse(204, origin, env);

  const store = deps.store === undefined ? getStore() : deps.store;
  if (!store) return collectResponse(503, origin, env);

  const limits = { ...COLLECT_LIMITS, ...deps.collectLimits };
  const hash = clientHash(request);
  try {
    const client = await store.rateLimit(`c:${hash}`, limits.client, limits.clientWindow);
    const global = await store.rateLimit("c:all", limits.global, limits.globalWindow);
    if (!client.allowed || !global.allowed) {
      return collectResponse(429, origin, env, { "Retry-After": String(limits.clientWindow) });
    }
  } catch {
    return collectResponse(503, origin, env);
  }

  const body = await readText(request, COLLECT_BODY_MAX);
  if (body.error) return collectResponse(400, origin, env);
  let data;
  try {
    data = JSON.parse(body.text);
  } catch {
    return collectResponse(400, origin, env);
  }
  const parsed = parseCollect(data);
  if (!parsed.ok) return collectResponse(parsed.status || 204, origin, env);

  const now = deps.now ? deps.now() : new Date();
  try {
    if (parsed.event === "page_view") await store.record(parsed.path, shanghaiDate(now));
    if (parsed.session && parsed.path !== "/") await store.recordSignal(parsed);
  } catch {
    return collectResponse(503, origin, env);
  }
  return collectResponse(204, origin, env);
}

function dashboardHeaders(extra, script = "") {
  const headers = new Headers(extra);
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Content-Security-Policy", dashboardCsp(script));
  return headers;
}

function html(body, status, extra, script = "") {
  return new Response(body, { status, headers: dashboardHeaders(extra, script) });
}

export function plainNotFound() {
  const headers = new Headers();
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("Referrer-Policy", "no-referrer");
  return new Response(
    "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>Not found</title></head><body><p>Not found</p></body></html>",
    { status: 404, headers },
  );
}

function redirect(request, cookie, path) {
  const headers = new Headers();
  headers.set("Location", path);
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("Referrer-Policy", "no-referrer");
  if (cookie) headers.set("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

async function parseLogin(request) {
  const body = await readText(request, LOGIN_BODY_MAX);
  if (body.error) return { error: "size" };
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) {
    try {
      const data = JSON.parse(body.text);
      return {
        password: typeof data.password === "string" ? data.password : "",
        logout: Boolean(data.logout),
      };
    } catch {
      return { error: "body" };
    }
  }
  const params = new URLSearchParams(body.text);
  const logout = params.get("logout");
  return { password: params.get("password") || "", logout: logout != null && logout !== "" };
}

export async function handleDashboard(request, deps = {}) {
  const env = deps.env ?? process.env;
  const ownerPath = resolveDashboardPath(env);
  const incoming = requestPath(request);
  if (!ownerPath || incoming !== ownerPath) return plainNotFound();

  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "POST") {
    return new Response(null, { status: 405, headers: dashboardHeaders() });
  }

  const password = configuredPassword({ ...deps, password: deps.password ?? env.DASHBOARD_PASSWORD });
  const store = deps.store === undefined ? getStore() : deps.store;
  if (!password || store == null) {
    return html(renderMessage("还不能查看。请先在托管环境里设好存储和密码。"), 503);
  }

  if (method === "POST") {
    const fields = await parseLogin(request);
    if (fields.error) return html(renderLogin("password", ownerPath), 400);
    if (fields.logout) return redirect(request, clearSessionCookie(request, ownerPath), ownerPath);

    const limits = { ...LOGIN_LIMITS, ...deps.loginLimits };
    try {
      const gate = await store.rateLimit(`d:${clientHash(request)}`, limits.client, limits.clientWindow);
      if (!gate.allowed) return html(renderLogin("rate", ownerPath), 429);
    } catch {
      return html(renderMessage("暂时读不到记录。"), 500);
    }
    if (!passwordsMatch(fields.password, password)) return html(renderLogin("password", ownerPath), 401);
    return redirect(request, sessionCookie(createSession(password), request, ownerPath), ownerPath);
  }

  const token = readCookie(request, SESSION_COOKIE);
  if (!verifySession(token, password)) {
    const extra = token ? { "Set-Cookie": clearSessionCookie(request, ownerPath) } : undefined;
    return html(renderLogin(null, ownerPath), 200, extra);
  }

  try {
    const stats = await store.readStats(deps.now ? deps.now() : new Date());
    let github = { ok: false };
    if (Object.prototype.hasOwnProperty.call(deps, "github")) github = deps.github;
    else {
      try {
        github = await loadPublicGithub({ env, fetch: deps.fetch });
      } catch {
        github = { ok: false };
      }
    }
    return html(renderDashboard(stats, ownerPath, github), 200, undefined, dashboardScript());
  } catch {
    return html(renderMessage("暂时读不到记录。"), 500);
  }
}
