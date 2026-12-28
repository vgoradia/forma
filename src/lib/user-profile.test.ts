import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { User } from "@supabase/supabase-js";
import { profileFromUser } from "./user-profile";

function user(partial: Partial<User> & Pick<User, "id">): User {
  return {
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
    created_at: "2026-01-01T00:00:00.000Z",
    ...partial,
  } as User;
}

describe("profileFromUser", () => {
  it("uses Google name and avatar when present", () => {
    const profile = profileFromUser(
      user({
        id: "google-user",
        email: "ada@example.com",
        user_metadata: { full_name: "Ada Lovelace", avatar_url: "https://example.com/ada.png" },
      })
    );
    assert.equal(profile.displayName, "Ada Lovelace");
    assert.equal(profile.initials, "AL");
    assert.equal(profile.avatarUrl, "https://example.com/ada.png");
    assert.equal(profile.email, "ada@example.com");
  });

  it("falls back to the email local part when Google profile fields are missing", () => {
    const profile = profileFromUser(
      user({
        id: "email-user",
        email: "forma-test+otp@example.com",
        user_metadata: {},
      })
    );
    assert.equal(profile.displayName, "forma-test+otp");
    assert.equal(profile.initials, "FO");
    assert.equal(profile.avatarUrl, undefined);
    assert.equal(profile.isAuthenticated, true);
  });
});
