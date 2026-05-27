import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { env } from "@/lib/env";

// Single Redis client reused across limiters.
const redis = new Redis({
  url: env.UPSTASH_REDIS_REST_URL,
  token: env.UPSTASH_REDIS_REST_TOKEN,
});

// Fail-open: if Upstash times out (network blip, free-tier throttle, etc.)
// we let the request through after 1s rather than blocking legit users.
// Combined with Vercel Firewall in front, this is acceptable.
const common = {
  redis,
  analytics: true,
  timeout: 1000,
  ephemeralCache: new Map(),
};

// Per-user Claude generation (heavy + expensive)
export const generateLimiter = new Ratelimit({
  ...common,
  limiter: Ratelimit.slidingWindow(5, "1 m"),
  prefix: "rl:gen",
});

// Per-user Claude chat edits (lighter)
export const chatLimiter = new Ratelimit({
  ...common,
  limiter: Ratelimit.slidingWindow(30, "1 m"),
  prefix: "rl:chat",
});

// Per-IP catch-all for any AI endpoint
export const ipLimiter = new Ratelimit({
  ...common,
  limiter: Ratelimit.slidingWindow(50, "1 m"),
  prefix: "rl:ip",
});

// Auth email (magic link) throttle
export const authEmailLimiter = new Ratelimit({
  ...common,
  limiter: Ratelimit.slidingWindow(3, "1 h"),
  prefix: "rl:authemail",
});

// Waitlist + signup: 10 attempts per IP block per day
export const signupLimiter = new Ratelimit({
  ...common,
  limiter: Ratelimit.slidingWindow(10, "1 d"),
  prefix: "rl:signup",
});

export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

// Reduce a full IP to its /24 block for rate-limiting signups
// (so attacker rotating through a single subnet still hits the cap).
export function ipBlock24(ip: string): string {
  const parts = ip.split(".");
  if (parts.length !== 4) return ip;
  return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
}
