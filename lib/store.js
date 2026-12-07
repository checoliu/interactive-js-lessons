// Vercel KV (@vercel/kv) is no longer offered. Upstash Redis is the REST
// key-value replacement. Either the Upstash env names or the legacy KV names work.
import { Redis } from "@upstash/redis";
import { asCountMap, buildStats, canAddPath, recentDays } from "./pageviews.js";

const TOTAL_KEY = "ijsl:total";
const DAY_TTL_SEC = 120 * 24 * 60 * 60;

function dayKey(day) {
  return `ijsl:d:${day}`;
}

function rateKey(id) {
  return `ijsl:rl:${id}`;
}

export function credentialValue(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

export function redisCredentials(env = process.env) {
  const url = credentialValue(env.UPSTASH_REDIS_REST_URL, env.KV_REST_API_URL);
  const token = credentialValue(env.UPSTASH_REDIS_REST_TOKEN, env.KV_REST_API_TOKEN);
  if (!url || !token) return null;
  return { url, token };
}

export function createRedisFromEnv(env = process.env) {
  const credentials = redisCredentials(env);
  if (!credentials) return null;
  return new Redis(credentials);
}

export function createMemoryStore({ now = Date.now } = {}) {
  const totals = {};
  const days = new Map();
  const limits = new Map();
  return {
    async record(path, day) {
      if (!canAddPath(totals, path)) return false;
      totals[path] = (totals[path] || 0) + 1;
      const bucket = { ...(days.get(day) || {}) };
      bucket[path] = (bucket[path] || 0) + 1;
      days.set(day, bucket);
      return true;
    },
    async readStats(at = new Date()) {
      const byDay = {};
      for (const [day, bucket] of days) byDay[day] = { ...bucket };
      return buildStats({ totals: { ...totals }, byDay, now: at });
    },
    async rateLimit(id, limit, windowSec) {
      const at = now();
      let row = limits.get(id);
      if (!row || at >= row.resetAt) {
        row = { count: 0, resetAt: at + windowSec * 1000 };
        limits.set(id, row);
      }
      row.count += 1;
      return { allowed: row.count <= limit };
    },
    snapshot() {
      return {
        totals: { ...totals },
        days: Object.fromEntries([...days].map(([day, bucket]) => [day, { ...bucket }])),
        limitIds: [...limits.keys()],
      };
    },
  };
}

export function createRedisStore(redis) {
  return {
    async record(path, day) {
      const totals = asCountMap(await redis.hgetall(TOTAL_KEY));
      if (!canAddPath(totals, path)) return false;
      const key = dayKey(day);
      const pipe = redis.pipeline();
      pipe.hincrby(TOTAL_KEY, path, 1);
      pipe.hincrby(key, path, 1);
      pipe.expire(key, DAY_TTL_SEC);
      await pipe.exec();
      return true;
    },
    async readStats(at = new Date()) {
      const days = recentDays(30, at);
      const pipe = redis.pipeline();
      pipe.hgetall(TOTAL_KEY);
      for (const day of days) pipe.hgetall(dayKey(day));
      const rows = await pipe.exec();
      const byDay = {};
      days.forEach((day, index) => {
        byDay[day] = asCountMap(rows[index + 1]);
      });
      return buildStats({ totals: asCountMap(rows[0]), byDay, now: at });
    },
    async rateLimit(id, limit, windowSec) {
      const key = rateKey(id);
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, windowSec);
      } else {
        const ttl = await redis.ttl(key);
        if (typeof ttl === "number" && ttl < 0) await redis.expire(key, windowSec);
      }
      return { allowed: Number(count) <= limit };
    },
  };
}

let memoryStore;
let redisStore;

export function getStore() {
  if (process.env.PAGEVIEW_STORE === "memory") {
    if (!memoryStore) memoryStore = createMemoryStore();
    return memoryStore;
  }
  if (!redisStore) {
    const redis = createRedisFromEnv();
    if (!redis) return null;
    redisStore = createRedisStore(redis);
  }
  return redisStore;
}
