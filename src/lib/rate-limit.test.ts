import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSupabaseAdmin: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  deleteRows: vi.fn(),
  lt: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
}));

import {
  ANALYZE_REQUESTS_PER_MINUTE,
  checkRateLimit,
  getClientIp,
  hashClientIp,
  ipRateLimitKey,
  pruneStaleRateLimits,
} from "./rate-limit";

const hits = new Map<string, number>();
const RAW_IPV4 = "203.0.113.8";
const RAW_IPV6 = "2001:db8:85a3::8a2e:370:7334";

async function withNodeEnv<T>(value: string, run: () => Promise<T>): Promise<T> {
  const env = process.env as Record<string, string | undefined>;
  const previous = env.NODE_ENV;
  env.NODE_ENV = value;
  try {
    return await run();
  } finally {
    if (previous === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = previous;
  }
}

function sha256Prefix(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}

function adminClient() {
  return { rpc: mocks.rpc, from: mocks.from };
}

beforeEach(() => {
  hits.clear();
  mocks.getSupabaseAdmin.mockReset();
  mocks.rpc.mockReset();
  mocks.from.mockReset();
  mocks.deleteRows.mockReset();
  mocks.lt.mockReset();
  mocks.rpc.mockImplementation(async (fn: string, args: Record<string, unknown>) => {
    if (fn !== "rate_limit_hit") return { data: null, error: { message: "unexpected" } };
    const key = String(args.p_key);
    const max = Number(args.p_max);
    const count = (hits.get(key) ?? 0) + 1;
    hits.set(key, count);
    return { data: count <= max, error: null };
  });
  mocks.lt.mockResolvedValue({ error: null });
  mocks.deleteRows.mockReturnValue({ lt: mocks.lt });
  mocks.from.mockReturnValue({ delete: mocks.deleteRows });
  mocks.getSupabaseAdmin.mockReturnValue(adminClient());
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  delete process.env.RATE_LIMIT_IP_SALT;
});

afterEach(() => {
  vi.mocked(Math.random).mockRestore();
  vi.mocked(console.warn).mockRestore();
  delete process.env.RATE_LIMIT_IP_SALT;
});

describe("getClientIp", () => {
  it("reads x-vercel-forwarded-for, then x-forwarded-for, then x-real-ip", () => {
    const vercel = new Request("https://www.shopwithforma.com/api/analyze", {
      headers: {
        "x-vercel-forwarded-for": "198.51.100.10, 10.0.0.1",
        "x-forwarded-for": "203.0.113.5",
        "x-real-ip": "192.0.2.1",
      },
    });
    expect(getClientIp(vercel)).toBe("198.51.100.10");

    const forwarded = new Request("https://www.shopwithforma.com/api/analyze", {
      headers: {
        "x-forwarded-for": "203.0.113.5, 10.0.0.2",
        "x-real-ip": "192.0.2.1",
      },
    });
    expect(getClientIp(forwarded)).toBe("203.0.113.5");

    const real = new Request("https://www.shopwithforma.com/api/analyze", {
      headers: { "x-real-ip": "192.0.2.1" },
    });
    expect(getClientIp(real)).toBe("192.0.2.1");
    expect(getClientIp(new Request("https://www.shopwithforma.com/api/analyze"))).toBe("unknown");
  });
});

describe("hashClientIp", () => {
  it("hashes IPv4 and IPv6 deterministically without echoing the raw address", () => {
    const ipv4 = hashClientIp(RAW_IPV4);
    const ipv6 = hashClientIp(RAW_IPV6);

    expect(ipv4).toBe(sha256Prefix(RAW_IPV4));
    expect(ipv6).toBe(sha256Prefix(RAW_IPV6));
    expect(hashClientIp(RAW_IPV4)).toBe(ipv4);
    expect(ipv4).not.toBe(ipv6);
    expect(ipv4).toMatch(/^[0-9a-f]{32}$/);
    expect(ipv6).toMatch(/^[0-9a-f]{32}$/);
    expect(ipv4).not.toContain(RAW_IPV4);
    expect(ipv6).not.toContain(RAW_IPV6);
    expect(ipv6.includes("2001:db8")).toBe(false);
  });

  it("hashes unknown and blank values without storing the raw token", () => {
    const unknown = hashClientIp("unknown");
    const blank = hashClientIp("   ");

    expect(unknown).toBe(sha256Prefix("unknown"));
    expect(blank).toBe(unknown);
    expect(unknown).not.toContain("unknown");
    expect(unknown).toMatch(/^[0-9a-f]{32}$/);
  });

  it("uses an optional salt when configured and stays deterministic without one", () => {
    const unsalted = hashClientIp(RAW_IPV4);
    process.env.RATE_LIMIT_IP_SALT = "test-salt";
    const salted = hashClientIp(RAW_IPV4);

    expect(unsalted).toBe(sha256Prefix(RAW_IPV4));
    expect(salted).toBe(sha256Prefix(`test-salt:${RAW_IPV4}`));
    expect(salted).not.toBe(unsalted);
    expect(salted).not.toContain(RAW_IPV4);
  });
});

describe("ipRateLimitKey", () => {
  it("formats hashed IP keys and never includes the raw address", () => {
    const key = ipRateLimitKey("analyze", RAW_IPV4);
    const ipv6Key = ipRateLimitKey("share", RAW_IPV6);
    const unknownKey = ipRateLimitKey("email-signup", "unknown");

    expect(key).toBe(`analyze:ip:${hashClientIp(RAW_IPV4)}`);
    expect(ipv6Key).toBe(`share:ip:${hashClientIp(RAW_IPV6)}`);
    expect(unknownKey).toBe(`email-signup:ip:${hashClientIp("unknown")}`);
    expect(key).not.toContain(RAW_IPV4);
    expect(ipv6Key).not.toContain(RAW_IPV6);
    expect(unknownKey).not.toContain("unknown");
  });
});

describe("checkRateLimit", () => {
  it("allows six hits per key and rejects the seventh", async () => {
    const key = ipRateLimitKey("analyze", RAW_IPV4);
    const other = ipRateLimitKey("analyze", "198.51.100.2");

    for (let hit = 0; hit < ANALYZE_REQUESTS_PER_MINUTE; hit += 1) {
      await expect(checkRateLimit(key, ANALYZE_REQUESTS_PER_MINUTE)).resolves.toEqual({
        ok: true,
      });
    }

    await expect(checkRateLimit(key, ANALYZE_REQUESTS_PER_MINUTE)).resolves.toEqual({
      ok: false,
      retryAfter: 60,
    });
    await expect(checkRateLimit(other, ANALYZE_REQUESTS_PER_MINUTE)).resolves.toEqual({
      ok: true,
    });
    expect(mocks.rpc).toHaveBeenCalledWith("rate_limit_hit", {
      p_key: key,
      p_window_seconds: 60,
      p_max: ANALYZE_REQUESTS_PER_MINUTE,
    });
    for (const call of mocks.rpc.mock.calls) {
      expect(String(call[1]?.p_key)).not.toContain(RAW_IPV4);
      expect(String(call[1]?.p_key)).not.toContain("198.51.100.2");
    }
  });

  it("fails closed in production and stays permissive in local dev", async () => {
    await withNodeEnv("production", async () => {
      mocks.getSupabaseAdmin.mockReturnValue(null);
      await expect(checkRateLimit("analyze:ip:1")).resolves.toEqual({ ok: false, unavailable: true });

      mocks.getSupabaseAdmin.mockReturnValue(adminClient());
      mocks.rpc.mockResolvedValue({ data: null, error: { message: "rate_limits missing" } });
      await expect(checkRateLimit("analyze:ip:1")).resolves.toEqual({ ok: false, unavailable: true });
    });

    await withNodeEnv("development", async () => {
      mocks.getSupabaseAdmin.mockReturnValue(null);
      await expect(checkRateLimit("analyze:ip:1")).resolves.toEqual({ ok: true });

      mocks.getSupabaseAdmin.mockReturnValue(adminClient());
      mocks.rpc.mockRejectedValue(new Error("network"));
      await expect(checkRateLimit("analyze:ip:1")).resolves.toEqual({ ok: true });
    });
  });

  it("still allows the request when opportunistic pruning throws", async () => {
    vi.mocked(Math.random).mockReturnValue(0);
    mocks.lt.mockRejectedValue(new Error("prune failed"));

    await expect(checkRateLimit(ipRateLimitKey("analyze", RAW_IPV4))).resolves.toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(mocks.from).toHaveBeenCalledWith("rate_limits");
    });
    expect(mocks.rpc).toHaveBeenCalledWith(
      "rate_limit_hit",
      expect.objectContaining({ p_key: ipRateLimitKey("analyze", RAW_IPV4) })
    );
  });
});

describe("pruneStaleRateLimits", () => {
  it("deletes rows older than 7 days and swallows errors", async () => {
    await pruneStaleRateLimits();

    expect(mocks.from).toHaveBeenCalledWith("rate_limits");
    expect(mocks.deleteRows).toHaveBeenCalled();
    const cutoff = String(mocks.lt.mock.calls[0]?.[1]);
    const ageMs = Date.now() - Date.parse(cutoff);
    expect(mocks.lt.mock.calls[0]?.[0]).toBe("window_start");
    expect(ageMs).toBeGreaterThan(6.9 * 24 * 60 * 60 * 1000);
    expect(ageMs).toBeLessThan(7.1 * 24 * 60 * 60 * 1000);

    mocks.lt.mockRejectedValue(new Error("db down"));
    await expect(pruneStaleRateLimits()).resolves.toBeUndefined();
  });
});
