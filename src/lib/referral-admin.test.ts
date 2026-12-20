import { beforeEach, describe, expect, it, vi } from "vitest";

const updateUserById = vi.hoisted(() => vi.fn());
const listUsers = vi.hoisted(() => vi.fn());
const getUserById = vi.hoisted(() => vi.fn());
const getSupabaseAdmin = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin,
}));

import { applyAuthReferral, ensureReferralCode, referralStatsForUser } from "./referral-admin";
import { referralCodeFromUserId } from "./referral";

beforeEach(() => {
  updateUserById.mockReset();
  listUsers.mockReset();
  getUserById.mockReset();
  getSupabaseAdmin.mockReset();
  getSupabaseAdmin.mockReturnValue({
    auth: { admin: { updateUserById, listUsers, getUserById } },
  });
  updateUserById.mockResolvedValue({ data: { user: {} }, error: null });
  listUsers.mockResolvedValue({
    data: { users: [], nextPage: null },
    error: null,
  });
});

describe("ensureReferralCode", () => {
  it("returns a stored code without writing", async () => {
    await expect(ensureReferralCode("user-1", { referral_code: "abc12345" })).resolves.toBe("abc12345");
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("writes a deterministic code when missing", async () => {
    const code = await referralCodeFromUserId("user-1");
    await expect(ensureReferralCode("user-1", {})).resolves.toBe(code);
    expect(updateUserById).toHaveBeenCalledWith("user-1", {
      app_metadata: { referral_code: code },
    });
  });

  it("still returns a code when admin is unavailable", async () => {
    getSupabaseAdmin.mockReturnValue(null);
    const code = await referralCodeFromUserId("user-1");
    await expect(ensureReferralCode("user-1", {})).resolves.toBe(code);
  });
});

describe("applyAuthReferral", () => {
  it("records referred_by for a valid foreign cookie and clears the cookie", async () => {
    const own = await referralCodeFromUserId("new-user");
    listUsers.mockResolvedValue({
      data: {
        users: [{ id: "referrer", app_metadata: { referral_code: "abc12345", referral_count: 1 } }],
        nextPage: null,
      },
      error: null,
    });
    getUserById.mockResolvedValue({
      data: { user: { id: "referrer", app_metadata: { referral_code: "abc12345", referral_count: 1 } } },
      error: null,
    });

    await expect(
      applyAuthReferral({
        userId: "new-user",
        appMetadata: {},
        cookieCode: "ABC12345",
      })
    ).resolves.toEqual({ referralCode: own, clearCookie: true });

    expect(updateUserById).toHaveBeenCalledWith("new-user", {
      app_metadata: { referral_code: own },
    });
    expect(updateUserById).toHaveBeenCalledWith("new-user", {
      app_metadata: { referred_by: "abc12345" },
    });
    expect(updateUserById).toHaveBeenCalledWith("referrer", {
      app_metadata: { referral_count: 2 },
    });
  });

  it("does not attribute a self-referral", async () => {
    const own = await referralCodeFromUserId("user-1");
    await expect(
      applyAuthReferral({
        userId: "user-1",
        appMetadata: { referral_code: own },
        cookieCode: own,
      })
    ).resolves.toEqual({ referralCode: own, clearCookie: true });
    expect(updateUserById).not.toHaveBeenCalledWith("user-1", {
      app_metadata: { referred_by: own },
    });
  });

  it("ignores an invalid cookie and does not fail when admin throws", async () => {
    updateUserById.mockRejectedValue(new Error("admin down"));
    const own = await referralCodeFromUserId("user-1");
    await expect(
      applyAuthReferral({
        userId: "user-1",
        appMetadata: {},
        cookieCode: "producthunt",
      })
    ).resolves.toEqual({ referralCode: own, clearCookie: false });
  });

  it("keeps the cookie when the referred_by write fails so a later callback can retry", async () => {
    const own = await referralCodeFromUserId("new-user");
    updateUserById
      .mockResolvedValueOnce({ data: { user: {} }, error: null })
      .mockResolvedValueOnce({ data: { user: null }, error: { message: "write failed" } });

    await expect(
      applyAuthReferral({
        userId: "new-user",
        appMetadata: {},
        cookieCode: "abc12345",
      })
    ).resolves.toEqual({ referralCode: own, clearCookie: false });
  });
});

describe("referralStatsForUser", () => {
  it("counts users whose referred_by matches the current code", async () => {
    listUsers.mockResolvedValue({
      data: {
        users: [
          { id: "a", app_metadata: { referred_by: "abc12345" } },
          { id: "b", app_metadata: { referred_by: "abc12345" } },
          { id: "c", app_metadata: { referred_by: "zzzz9999" } },
        ],
        nextPage: null,
      },
      error: null,
    });

    await expect(
      referralStatsForUser({
        userId: "user-1",
        appMetadata: { referral_code: "abc12345", referral_count: 1 },
      })
    ).resolves.toEqual({ referralCode: "abc12345", referralCount: 2 });
  });
});
