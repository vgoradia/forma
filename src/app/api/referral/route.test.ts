import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@supabase/supabase-js";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  isSupabaseConfigured: vi.fn(),
  referralStatsForUser: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));

vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: mocks.isSupabaseConfigured,
}));

vi.mock("@/lib/referral-admin", () => ({
  referralStatsForUser: mocks.referralStatsForUser,
}));

import { GET } from "./route";

function signedInUser(): User {
  return {
    id: "user-1",
    app_metadata: { referral_code: "abc12345" },
    user_metadata: {},
    aud: "authenticated",
    created_at: "2026-01-01T00:00:00.000Z",
  } as User;
}

beforeEach(() => {
  mocks.createClient.mockReset();
  mocks.isSupabaseConfigured.mockReset();
  mocks.referralStatsForUser.mockReset();
  mocks.isSupabaseConfigured.mockReturnValue(true);
  mocks.createClient.mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: signedInUser() } }) },
  });
});

describe("GET /api/referral", () => {
  it("requires a signed-in user", async () => {
    mocks.createClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: null } }) },
    });
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("returns the initialized referral code and friend count", async () => {
    mocks.referralStatsForUser.mockResolvedValue({
      referralCode: "abc12345",
      referralCount: 3,
    });
    const res = await GET();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      referralCode: "abc12345",
      referralCount: 3,
    });
  });

  it("falls back to a derived code when admin stats fail", async () => {
    mocks.referralStatsForUser.mockRejectedValue(new Error("admin down"));
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { referralCode: string; referralCount: number };
    expect(body.referralCode).toMatch(/^[a-z0-9]{8}$/);
    expect(body.referralCount).toBe(0);
  });
});
