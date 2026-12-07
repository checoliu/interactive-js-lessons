import { handleCollect, handleCollectOptions } from "../lib/handlers.js";

export async function POST(request) {
  return handleCollect(request);
}

export async function OPTIONS(request) {
  return handleCollectOptions(request);
}
