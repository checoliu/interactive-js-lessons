import { handleDashboard } from "../lib/handlers.js";

export async function GET(request) {
  return handleDashboard(request);
}

export async function POST(request) {
  return handleDashboard(request);
}
