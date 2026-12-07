export const DEV_DASHBOARD_PATH = "/dev-owner";

function stripSlash(path) {
  if (path.length > 1 && path.endsWith("/")) return path.slice(0, -1);
  return path;
}

export function normalizeDashboardPath(value) {
  if (typeof value !== "string") return "";
  let path = value.trim();
  if (!path) return "";
  path = path.split("?")[0].split("#")[0];
  if (!path.startsWith("/")) path = `/${path}`;
  path = stripSlash(path);
  if (path.includes("..") || path.includes("//") || path.includes("\\")) return "";
  if (!/^\/[A-Za-z0-9/_-]{8,200}$/.test(path)) return "";
  if (/(^|\/)dashboard(\/|$)/i.test(path) || path.toLowerCase().startsWith("/api")) return "";
  return path;
}

export function resolveDashboardPath(env = process.env) {
  const configured = normalizeDashboardPath(env.DASHBOARD_PATH || "");
  if (configured) return configured;
  const onVercel = env.VERCEL === "1" || env.VERCEL === "true";
  if (onVercel) return "";
  return DEV_DASHBOARD_PATH;
}

export function requestPath(request) {
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return "";
  }
  if (url.pathname === "/api/gate") {
    const forwarded = url.searchParams.get("p") || "";
    const path = forwarded.startsWith("/") ? forwarded : `/${forwarded}`;
    return stripSlash(path);
  }
  return stripSlash(url.pathname);
}
