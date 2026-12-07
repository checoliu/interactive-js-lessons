import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { handleCollect, handleCollectOptions, handleDashboard, plainNotFound } from "../lib/handlers.js";
import { resolveDashboardPath } from "../lib/owner-path.js";
import { redisCredentials } from "../lib/store.js";

const root = fileURLToPath(new URL("..", import.meta.url));

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
};

const BLOCKED = new Set(["node_modules", "tests", "lib", "scripts", "api"]);

function loadEnvFile(file) {
  if (!existsSync(file)) return;
  const text = readFileSync(file, "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] == null || process.env[key] === "") process.env[key] = value;
  }
}

export function configureEnv({ memory = false } = {}) {
  loadEnvFile(join(root, ".env"));
  loadEnvFile(join(root, ".env.local"));
  if (memory || (!process.env.PAGEVIEW_STORE && !redisCredentials())) {
    process.env.PAGEVIEW_STORE = "memory";
  }
  let devPassword = false;
  if (!String(process.env.DASHBOARD_PASSWORD || "").trim()) {
    process.env.DASHBOARD_PASSWORD = "dev";
    devPassword = true;
  }
  return {
    devPassword,
    store: process.env.PAGEVIEW_STORE === "memory" ? "memory" : "redis",
  };
}

function fileFromUrl(rawUrl) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(rawUrl, "http://127.0.0.1").pathname);
  } catch {
    return null;
  }
  if (pathname.includes("\0") || pathname.includes("\\")) return null;
  const rel = pathname.replace(/^\/+|\/+$/g, "");
  if (!rel) return join(root, "index.html");
  const parts = rel.split("/");
  if (parts.some((part) => part === "" || part === "." || part === ".." || part.startsWith("."))) return null;
  if (BLOCKED.has(parts[0])) return null;
  const full = resolve(root, rel);
  const prefix = root.endsWith(sep) ? root : root + sep;
  if (full !== root && !full.startsWith(prefix)) return null;
  return full;
}

async function sendFile(res, file) {
  let target = file;
  let info = await stat(target).catch(() => null);
  if (info?.isDirectory()) {
    target = join(target, "index.html");
    info = await stat(target).catch(() => null);
  }
  if (!info?.isFile()) {
    res.statusCode = 404;
    res.end("Not found");
    return;
  }
  const type = TYPES[extname(target)];
  if (!type) {
    res.statusCode = 404;
    res.end("Not found");
    return;
  }
  const body = await readFile(target);
  res.statusCode = 200;
  res.setHeader("Content-Type", type);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(body);
}

async function sendResponse(res, response) {
  res.statusCode = response.status;
  const cookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie") return;
    res.setHeader(key, value);
  });
  if (cookies.length) res.setHeader("Set-Cookie", cookies);
  const body = Buffer.from(await response.arrayBuffer());
  res.end(body);
}

function toRequest(req, body, fallbackHost) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (["host", "connection", "content-length", "transfer-encoding", "keep-alive", "upgrade"].includes(key)) {
      continue;
    }
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else if (value != null) {
      headers.set(key, value);
    }
  }
  const host = req.headers.host || fallbackHost;
  return new Request(`http://${host}${req.url}`, {
    method: req.method,
    headers,
    body: body && body.length ? body : undefined,
  });
}

async function readBody(req) {
  if (req.method === "GET" || req.method === "HEAD") return Buffer.alloc(0);
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 64 * 1024) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function onRequest(req, res, fallbackHost) {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  const path = url.pathname;
  const ownerPath = resolveDashboardPath();
  const bare = path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
  if (bare === "/dashboard" || bare === "/api/dashboard" || bare === "/api/gate") {
    return sendResponse(res, plainNotFound());
  }
  if (path === "/api/collect" || bare === ownerPath) {
    const body = await readBody(req);
    if (body == null) {
      res.statusCode = 413;
      res.end();
      return;
    }
    const request = toRequest(req, body, fallbackHost);
    if (path === "/api/collect") {
      if (req.method === "POST") return sendResponse(res, await handleCollect(request));
      if (req.method === "OPTIONS") return sendResponse(res, await handleCollectOptions(request));
      res.statusCode = 405;
      res.end();
      return;
    }
    if (req.method === "GET" || req.method === "POST") return sendResponse(res, await handleDashboard(request));
    res.statusCode = 405;
    res.end();
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.statusCode = 405;
    res.end();
    return;
  }
  const file = fileFromUrl(req.url || "/");
  if (!file) {
    res.statusCode = 404;
    res.end("Not found");
    return;
  }
  await sendFile(res, file);
}

export function start({ port = 0, quiet = false, memory = false } = {}) {
  const envInfo = configureEnv({ memory });
  const host = "127.0.0.1";
  const server = createServer((req, res) => {
    const address = server.address();
    const actual = typeof address === "object" && address ? address.port : port;
    onRequest(req, res, `${host}:${actual}`).catch(() => {
      if (!quiet) console.error("request failed");
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    });
  });
  return new Promise((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const actual = server.address().port;
      const url = `http://${host}:${actual}`;
      if (!quiet) {
        const ownerPath = resolveDashboardPath();
        console.log(`Lessons    ${url}/`);
        if (ownerPath) console.log(`Owner      ${url}${ownerPath}`);
        console.log(`Store      ${envInfo.store}${envInfo.store === "memory" ? " (resets when this process stops)" : ""}`);
        console.log(envInfo.devPassword ? "Password   dev" : "Password   from DASHBOARD_PASSWORD");
      }
      resolvePromise({
        url,
        port: actual,
        envInfo,
        close: () =>
          new Promise((done) => {
            server.close(() => done());
          }),
      });
    });
  });
}

const entry = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : "";
if (import.meta.url === entry) {
  const port = Number(process.env.PORT || 4173);
  start({ port }).catch((err) => {
    if (err?.code === "EADDRINUSE") {
      console.error(`Port ${port} is already in use.`);
    } else {
      console.error("Could not start the dev server.");
    }
    process.exit(1);
  });
}
