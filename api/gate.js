import { handleDashboard } from "../lib/handlers.js";

export function GET(request) {
  return handleDashboard(request);
}

export function POST(request) {
  return handleDashboard(request);
}
