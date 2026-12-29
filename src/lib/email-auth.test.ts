import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import {
  AUTH_CALLBACK_ERROR_MESSAGE,
  EMAIL_SIGN_IN_DISABLED_MESSAGE,
  EMAIL_SIGN_IN_GENERIC_ERROR,
  EMAIL_SIGN_IN_INVALID_MESSAGE,
  EMAIL_SIGN_IN_LINK_LABEL,
  EMAIL_SIGN_IN_RATE_LIMIT_MESSAGE,
  EMAIL_SIGN_IN_SENDING_LABEL,
  authCallbackUrl,
  emailInboxMessage,
  emailSignInErrorMessage,
  emailSignInFormView,
  isEmailOtpType,
  normalizeAuthEmail,
  signupMethodFromUser,
} from "./email-auth";
import { safeSameOriginPath } from "./plus-checkout";

const root = process.cwd();

function source(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), "utf8");
}

describe("email auth redirect sanitizer", () => {
  it("builds the existing callback URL and rejects open redirects", () => {
    const origin = "https://www.shopwithforma.com";
    assert.equal(
      authCallbackUrl(origin, "/scan?mode=search"),
      `${origin}/auth/callback?next=${encodeURIComponent("/scan?mode=search")}`
    );
    assert.equal(authCallbackUrl(origin, "/pricing?upgrade=1").includes("upgrade%3D1"), true);
    assert.equal(authCallbackUrl(origin, "//evil.example"), `${origin}/auth/callback?next=${encodeURIComponent("/home")}`);
    assert.equal(authCallbackUrl(origin, "https://evil.example"), `${origin}/auth/callback?next=${encodeURIComponent("/home")}`);
    assert.equal(authCallbackUrl(origin, "/\\evil.example"), `${origin}/auth/callback?next=${encodeURIComponent("/home")}`);
    assert.equal(safeSameOriginPath("//evil.example", "/home", origin), "/home");
    assert.equal(safeSameOriginPath("/scan", "/home", origin).startsWith("/"), true);
    assert.equal(safeSameOriginPath("/scan", "/home", origin).startsWith("//"), false);

    const provider = source("src/components/auth-provider.tsx");
    assert.match(provider, /signInWithOtp/);
    assert.match(provider, /shouldCreateUser:\s*true/);
    assert.match(provider, /emailRedirectTo:\s*authCallbackUrl\(origin, safeNext\)/);
    assert.match(provider, /safeSameOriginPath\(redirectTo, "\/home", origin\)/);
    assert.match(source("src/app/auth/callback/route.ts"), /safeSameOriginPath\(searchParams\.get\("next"\), "\/home", origin\)/);
    assert.match(source("src/app/auth/callback/route.ts"), /token_hash/);
    assert.match(source("src/app/auth/callback/route.ts"), /verifyOtp/);
  });
});

describe("email sign-in form states", () => {
  it("normalizes emails and maps idle, sending, sent, and error views", () => {
    assert.equal(normalizeAuthEmail("  Forma-Test+otp@Example.com "), "forma-test+otp@example.com");
    assert.equal(normalizeAuthEmail("not-an-email"), null);
    assert.equal(normalizeAuthEmail(""), null);

    const idle = emailSignInFormView({ status: "idle", email: "" });
    assert.equal(idle.buttonLabel, EMAIL_SIGN_IN_LINK_LABEL);
    assert.equal(idle.liveMessage, null);
    assert.equal(idle.sending, false);
    assert.equal(idle.sent, false);

    const sending = emailSignInFormView({ status: "sending", email: "forma-test+otp@example.com" });
    assert.equal(sending.buttonLabel, EMAIL_SIGN_IN_SENDING_LABEL);
    assert.equal(sending.liveMessage, "Sending a sign-in link…");
    assert.equal(sending.sending, true);

    const sent = emailSignInFormView({ status: "sent", email: "forma-test+otp@example.com" });
    assert.equal(
      sent.liveMessage,
      "Check your inbox at forma-test+otp@example.com. If you don't see it, look in spam. You can also continue with Google."
    );
    assert.equal(emailInboxMessage("forma-test+otp@example.com"), sent.liveMessage);
    assert.equal(sent.sent, true);

    const invalid = emailSignInFormView({
      status: "error",
      email: "nope",
      error: EMAIL_SIGN_IN_INVALID_MESSAGE,
    });
    assert.equal(invalid.liveMessage, EMAIL_SIGN_IN_INVALID_MESSAGE);
    assert.equal(invalid.error, EMAIL_SIGN_IN_INVALID_MESSAGE);
  });

  it("maps invalid email, rate limits, and a disabled provider to friendly copy", () => {
    assert.equal(emailSignInErrorMessage({ message: "Unable to validate email address: invalid format" }), EMAIL_SIGN_IN_INVALID_MESSAGE);
    assert.equal(
      emailSignInErrorMessage({
        code: "email_address_invalid",
        message: 'Email address "forma-test+otp@example.com" is invalid',
      }),
      EMAIL_SIGN_IN_INVALID_MESSAGE
    );
    assert.equal(emailSignInErrorMessage({ status: 429, message: "email rate limit exceeded" }), EMAIL_SIGN_IN_RATE_LIMIT_MESSAGE);
    assert.equal(emailSignInErrorMessage({ code: "over_request_rate_limit" }), EMAIL_SIGN_IN_RATE_LIMIT_MESSAGE);
    assert.match(EMAIL_SIGN_IN_RATE_LIMIT_MESSAGE, /Continue with Google/);
    assert.match(EMAIL_SIGN_IN_GENERIC_ERROR, /Continue with Google/);
    assert.match(EMAIL_SIGN_IN_DISABLED_MESSAGE, /Continue with Google/);
    assert.equal(
      emailSignInErrorMessage({ code: "email_address_not_authorized", message: "Email address not authorized" }),
      EMAIL_SIGN_IN_DISABLED_MESSAGE
    );
    assert.equal(
      emailSignInErrorMessage({ message: "For security purposes, you can only request this after 51 seconds." }),
      EMAIL_SIGN_IN_RATE_LIMIT_MESSAGE
    );
    assert.equal(emailSignInErrorMessage({ message: "Email logins are disabled" }), EMAIL_SIGN_IN_DISABLED_MESSAGE);
    assert.equal(emailSignInErrorMessage({ code: "otp_disabled", message: "otp disabled" }), EMAIL_SIGN_IN_DISABLED_MESSAGE);
    assert.equal(emailSignInErrorMessage({ message: "unexpected boom" }), EMAIL_SIGN_IN_GENERIC_ERROR);
    assert.equal(AUTH_CALLBACK_ERROR_MESSAGE.includes("Google"), false);
  });

  it("keeps Google first and exposes an accessible email form on sign-in surfaces", () => {
    const authUi = source("src/components/auth-ui.tsx");
    assert.match(authUi, /GoogleSignInButton/);
    assert.match(authUi, /EmailSignInForm/);
    assert.match(authUi, /htmlFor=\{inputId\}/);
    assert.match(authUi, /aria-live="polite"/);
    assert.match(authUi, /Continue with Google/);
    assert.match(authUi, /view\.buttonLabel/);
    assert.match(source("src/lib/email-auth.ts"), /Email me a sign-in link/);
    assert.equal(authUi.includes("example.com"), false);
    assert.equal(authUi.indexOf("GoogleSignInButton") < authUi.indexOf("EmailSignInForm"), true);

    for (const file of [
      "src/app/login/login-content.tsx",
      "src/app/(app)/profile/page.tsx",
      "src/components/scan-limit-panel.tsx",
    ]) {
      assert.match(source(file), /SignInOptions/);
    }

    assert.equal(isEmailOtpType("email"), true);
    assert.equal(isEmailOtpType("magiclink"), true);
    assert.equal(isEmailOtpType("sms"), false);
    assert.equal(signupMethodFromUser({ app_metadata: { provider: "email" } }), "email");
    assert.equal(signupMethodFromUser({ app_metadata: { provider: "google" } }), "google");
  });
});
