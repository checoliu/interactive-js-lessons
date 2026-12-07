// Vercel KV (@vercel/kv) is no longer offered. Upstash Redis is the REST
// key-value replacement. Either the Upstash env names or the legacy KV names work.
import { Redis } from "@upstash/redis";
import {
  asCountMap,
  buildStats,
  canAddPath,
  dedupeKey,
  KNOWN_PATHS,
  KNOWN_STEP_COUNTS,
  listFunnels,
  MAX_PATHS,
  recentDays,
  stepsFromCounts,
} from "./pageviews.js";

const TOTAL_KEY = "ijsl:total";
const LESSONS_KEY = "ijsl:lessons";
const DAY_TTL_SEC = 120 * 24 * 60 * 60;
const ONCE_TTL_SEC = 24 * 60 * 60;

function funnelKey(path) {
  return `ijsl:fn:${path}`;
}

function stepKey(path) {
  return `ijsl:st:${path}`;
}

function knownLesson(path) {
  return Object.prototype.hasOwnProperty.call(KNOWN_STEP_COUNTS, path);
}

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

function emptyMemoryFunnel() {
  return {
    open: 0,
    lecture: 0,
    practice: 0,
    practiceDone: 0,
    examStart: 0,
    examDone: 0,
    lessonDone: 0,
    examCorrect: 0,
    examQuestions: 0,
  };
}

function applySignal(row, steps, signal) {
  if (signal.event === "page_view") row.open += 1;
  else if (signal.event === "section_view" && signal.section === "lecture") row.lecture += 1;
  else if (signal.event === "section_view" && signal.section === "practice") row.practice += 1;
  else if (signal.event === "practice_complete") row.practiceDone += 1;
  else if (signal.event === "exam_start") row.examStart += 1;
  else if (signal.event === "exam_complete") {
    row.examDone += 1;
    row.examCorrect += signal.correct;
    row.examQuestions += signal.total;
  } else if (signal.event === "lesson_complete") row.lessonDone += 1;
  else if (signal.event === "practice_step_open" || signal.event === "practice_step_pass") {
    const current = steps[signal.step] || { open: 0, pass: 0 };
    if (signal.event === "practice_step_open") current.open += 1;
    else current.pass += 1;
    steps[signal.step] = current;
  }
}

export function createMemoryStore({ now = Date.now } = {}) {
  const totals = {};
  const days = new Map();
  const limits = new Map();
  const funnels = new Map();
  const steps = new Map();
  const seen = new Map();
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
      const funnelMap = {};
      for (const [path, row] of funnels) {
        funnelMap[path] = {
          open: row.open,
          lecture: row.lecture,
          practice: row.practice,
          practice_done: row.practiceDone,
          exam_start: row.examStart,
          exam_done: row.examDone,
          lesson_done: row.lessonDone,
          exam_correct: row.examCorrect,
          exam_questions: row.examQuestions,
        };
      }
      const stepMap = {};
      for (const [path, row] of steps) stepMap[path] = { ...row };
      return {
        ...buildStats({ totals: { ...totals }, byDay, now: at }),
        lessons: listFunnels({ funnels: funnelMap, steps: stepMap }),
      };
    },
    async recordSignal(signal) {
      if (!signal.session || signal.path === "/") return false;
      const known = knownLesson(signal.path) || funnels.has(signal.path) || steps.has(signal.path);
      if (!known && funnels.size >= MAX_PATHS) return false;
      const stamp = `${signal.session}:${signal.path}:${dedupeKey(signal)}`;
      const at = now();
      const expires = seen.get(stamp);
      if (expires && expires > at) return false;
      seen.set(stamp, at + ONCE_TTL_SEC * 1000);
      const row = { ...(funnels.get(signal.path) || emptyMemoryFunnel()) };
      const stepRow = { ...(steps.get(signal.path) || {}) };
      applySignal(row, stepRow, signal);
      funnels.set(signal.path, row);
      steps.set(signal.path, stepRow);
      return true;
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
      const members = (await redis.smembers(LESSONS_KEY)) || [];
      const paths = [...new Set([...KNOWN_PATHS.filter((path) => path !== "/"), ...members])];
      const pipe = redis.pipeline();
      pipe.hgetall(TOTAL_KEY);
      for (const day of days) pipe.hgetall(dayKey(day));
      for (const path of paths) {
        pipe.hgetall(funnelKey(path));
        pipe.hgetall(stepKey(path));
      }
      const rows = await pipe.exec();
      const byDay = {};
      days.forEach((day, index) => {
        byDay[day] = asCountMap(rows[index + 1]);
      });
      const funnels = {};
      const stepRows = {};
      paths.forEach((path, index) => {
        const base = 1 + days.length + index * 2;
        funnels[path] = asCountMap(rows[base]);
        stepRows[path] = stepsFromCounts(asCountMap(rows[base + 1]));
      });
      return {
        ...buildStats({ totals: asCountMap(rows[0]), byDay, now: at }),
        lessons: listFunnels({ funnels, steps: stepRows }),
      };
    },
    async recordSignal(signal) {
      if (!signal.session || signal.path === "/") return false;
      const member = await redis.sismember(LESSONS_KEY, signal.path);
      if (!member && !knownLesson(signal.path)) {
        const count = Number(await redis.scard(LESSONS_KEY)) || 0;
        if (count >= MAX_PATHS) return false;
      }
      const stamp = `ijsl:once:${signal.session}:${signal.path}:${dedupeKey(signal)}`;
      const claimed = await redis.set(stamp, "1", { nx: true, ex: ONCE_TTL_SEC });
      if (claimed !== "OK") return false;
      await redis.sadd(LESSONS_KEY, signal.path);
      const pipe = redis.pipeline();
      const funnel = funnelKey(signal.path);
      const steps = stepKey(signal.path);
      if (signal.event === "page_view") pipe.hincrby(funnel, "open", 1);
      else if (signal.event === "section_view" && signal.section === "lecture") pipe.hincrby(funnel, "lecture", 1);
      else if (signal.event === "section_view" && signal.section === "practice") pipe.hincrby(funnel, "practice", 1);
      else if (signal.event === "section_view" && signal.section === "exam") pipe.hincrby(funnel, "exam_view", 1);
      else if (signal.event === "practice_complete") pipe.hincrby(funnel, "practice_done", 1);
      else if (signal.event === "exam_start") pipe.hincrby(funnel, "exam_start", 1);
      else if (signal.event === "exam_complete") {
        pipe.hincrby(funnel, "exam_done", 1);
        pipe.hincrby(funnel, "exam_correct", signal.correct);
        pipe.hincrby(funnel, "exam_questions", signal.total);
      } else if (signal.event === "lesson_complete") pipe.hincrby(funnel, "lesson_done", 1);
      else if (signal.event === "practice_step_open") pipe.hincrby(steps, `o:${signal.step}`, 1);
      else if (signal.event === "practice_step_pass") pipe.hincrby(steps, `p:${signal.step}`, 1);
      await pipe.exec();
      return true;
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
