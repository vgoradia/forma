import { createHash } from "node:crypto";
import { after, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const WINDOW_SECONDS = 60;
const IP_HASH_HEX_LENGTH = 32;
const RATE_LIMIT_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const PRUNE_PROBABILITY = 0.01;

/** Burst cap for /api/analyze, applied per IP and per signed-in user id. */
export const ANALYZE_REQUESTS_PER_MINUTE = 6;
/** Image proxy and product-image lookups per IP per minute. Not a scan quota. */
export const MAX_IMAGE_LOOKUP_REQUESTS = 120;
export const RATE_LIMIT_WINDOW_SECONDS = WINDOW_SECONDS;
export const RATE_LIMIT_RETENTION_DAYS = 7;

export type RateLimitResult =
  | { ok: true }
  | { ok: false; retryAfter: number }
  | { ok: false; unavailable: true };

function production(): boolean {
  return process.env.NODE_ENV === "production";
}

function firstForwardedIp(value: string | null): string | null {
  if (!value) return null;
  const ip = value.split(",")[0]?.trim();
  return ip ? ip : null;
}

export function getClientIp(request: Request): string {
  return (
    firstForwardedIp(request.headers.get("x-vercel-forwarded-for")) ??
    firstForwardedIp(request.headers.get("x-forwarded-for")) ??
    firstForwardedIp(request.headers.get("x-real-ip")) ??
    "unknown"
  );
}

/**
 * SHA-256 of a client IP, truncated like guestSubjectKey.
 * An optional RATE_LIMIT_IP_SALT is mixed in when set; missing salt still
 * produces a deterministic hash so rate limiting never fails closed.
 */
export function hashClientIp(ip: string): string {
  const normalized = ip.trim() || "unknown";
  const salt = process.env.RATE_LIMIT_IP_SALT?.trim() ?? "";
  const material = salt ? `${salt}:${normalized}` : normalized;
  return createHash("sha256").update(material).digest("hex").slice(0, IP_HASH_HEX_LENGTH);
}

/** Rate-limit key for an IP. Never includes the raw address. */
export function ipRateLimitKey(scope: string, ip: string): string {
  return `${scope}:ip:${hashClientIp(ip)}`;
}

/**
 * Best-effort delete of rate_limits rows whose window started more than 7 days
 * ago. Errors are swallowed so a prune can never fail a request.
 */
export async function pruneStaleRateLimits(): Promise<void> {
  try {
    const admin = getSupabaseAdmin();
    if (!admin) return;

    const cutoff = new Date(Date.now() - RATE_LIMIT_RETENTION_MS).toISOString();
    const { error } = await admin.from("rate_limits").delete().lt("window_start", cutoff);
    if (error) console.warn("rate_limits prune failed:", error.message);
  } catch (error) {
    console.warn("rate_limits prune failed:", error instanceof Error ? error.message : error);
  }
}

function scheduleRateLimitPrune(): void {
  if (Math.random() >= PRUNE_PROBABILITY) return;

  const run = () => pruneStaleRateLimits();
  try {
    after(run);
  } catch {
    void run();
  }
}

/**
 * Shared limiter backed by rate_limit_hit. The boolean from Postgres is true
 * when this hit is still inside the window cap.
 * Production fails closed when the admin client or the RPC is unavailable.
 * Local dev stays permissive so missing Supabase does not block the app.
 */
export async function checkRateLimit(
  key: string,
  maxRequests = ANALYZE_REQUESTS_PER_MINUTE,
  windowSeconds = WINDOW_SECONDS
): Promise<RateLimitResult> {
  scheduleRateLimitPrune();

  const admin = getSupabaseAdmin();
  if (!admin) {
    return production() ? { ok: false, unavailable: true } : { ok: true };
  }

  try {
    const { data, error } = await admin.rpc("rate_limit_hit", {
      p_key: key,
      p_window_seconds: windowSeconds,
      p_max: maxRequests,
    });

    if (error || typeof data !== "boolean") {
      if (error) console.warn("rate_limit_hit failed:", error.message);
      return production() ? { ok: false, unavailable: true } : { ok: true };
    }

    if (data) return { ok: true };
    return { ok: false, retryAfter: windowSeconds };
  } catch (error) {
    console.warn("rate_limit_hit failed:", error instanceof Error ? error.message : error);
    return production() ? { ok: false, unavailable: true } : { ok: true };
  }
}

export function denyRateLimit(
  decision: Exclude<RateLimitResult, { ok: true }>,
  limited: (retryAfter: number) => string,
  unavailable: string,
  codes?: { limited: string; unavailable: string }
) {
  if ("unavailable" in decision) {
    return NextResponse.json(
      codes ? { error: unavailable, code: codes.unavailable } : { error: unavailable },
      { status: 503 }
    );
  }

  return NextResponse.json(
    codes
      ? { error: limited(decision.retryAfter), code: codes.limited }
      : { error: limited(decision.retryAfter) },
    { status: 429, headers: { "Retry-After": String(decision.retryAfter) } }
  );
}
