import { safeSameOriginPath } from "@/lib/plus-checkout";

const EMAIL_PATTERN =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export const EMAIL_SIGN_IN_LINK_LABEL = "Email me a sign-in link";
export const EMAIL_SIGN_IN_SENDING_LABEL = "Sending…";
export const EMAIL_SIGN_IN_INVALID_MESSAGE = "Enter a valid email address.";
export const EMAIL_SIGN_IN_RATE_LIMIT_MESSAGE =
  "We couldn't send a sign-in link right now. Continue with Google above, or wait a few minutes and try email again.";
export const EMAIL_SIGN_IN_DISABLED_MESSAGE =
  "Email sign-in isn't available right now. Continue with Google instead.";
export const EMAIL_SIGN_IN_GENERIC_ERROR =
  "Could not send a sign-in link. Continue with Google above, or try email again.";
export const AUTH_CALLBACK_ERROR_MESSAGE = "Sign-in failed. Try again.";

export type EmailSignInStatus = "idle" | "sending" | "sent" | "error";

export type EmailSignInFormView = {
  status: EmailSignInStatus;
  email: string;
  error: string | null;
  sending: boolean;
  sent: boolean;
  buttonLabel: string;
  liveMessage: string | null;
};

const EMAIL_OTP_TYPES = new Set(["signup", "invite", "magiclink", "recovery", "email_change", "email"]);

export function normalizeAuthEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > 254) return null;
  if (email.includes("..") || !EMAIL_PATTERN.test(email)) return null;
  return email;
}

export function authCallbackUrl(origin: string, next: string | null | undefined): string {
  const safeNext = safeSameOriginPath(next, "/home", origin);
  return `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
}

export function emailInboxMessage(email: string): string {
  return `Check your inbox at ${email}. If you don't see it, look in spam. You can also continue with Google.`;
}

export function emailSignInErrorMessage(error: unknown): string {
  const message = errorMessage(error).toLowerCase();
  const status = errorStatus(error);
  const code = errorCode(error).toLowerCase();

  if (
    status === 429 ||
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    code.includes("rate_limit") ||
    message.includes("rate limit") ||
    message.includes("too many") ||
    message.includes("only request this after") ||
    message.includes("email rate limit")
  ) {
    return EMAIL_SIGN_IN_RATE_LIMIT_MESSAGE;
  }

  if (
    code === "email_address_invalid" ||
    code === "validation_failed" ||
    message.includes("invalid email") ||
    message.includes("unable to validate email") ||
    message.includes("email address is invalid") ||
    /email address ".+" is invalid/.test(message)
  ) {
    return EMAIL_SIGN_IN_INVALID_MESSAGE;
  }

  if (
    code === "otp_disabled" ||
    code === "email_provider_disabled" ||
    code === "email_address_not_authorized" ||
    message.includes("email logins are disabled") ||
    message.includes("email provider is disabled") ||
    message.includes("signups not allowed") ||
    message.includes("unsupported provider") ||
    message.includes("provider is not enabled") ||
    message.includes("email address not authorized")
  ) {
    return EMAIL_SIGN_IN_DISABLED_MESSAGE;
  }

  return EMAIL_SIGN_IN_GENERIC_ERROR;
}

export function emailSignInFormView(input: {
  status: EmailSignInStatus;
  email: string;
  error?: string | null;
}): EmailSignInFormView {
  const email = input.email.trim();
  const error = input.status === "error" ? input.error?.trim() || EMAIL_SIGN_IN_GENERIC_ERROR : null;
  const sending = input.status === "sending";
  const sent = input.status === "sent";

  let liveMessage: string | null = null;
  if (sending) liveMessage = "Sending a sign-in link…";
  else if (sent) liveMessage = emailInboxMessage(email);
  else if (error) liveMessage = error;

  return {
    status: input.status,
    email,
    error,
    sending,
    sent,
    buttonLabel: sending ? EMAIL_SIGN_IN_SENDING_LABEL : EMAIL_SIGN_IN_LINK_LABEL,
    liveMessage,
  };
}

export function isEmailOtpType(value: string | null | undefined): value is
  | "signup"
  | "invite"
  | "magiclink"
  | "recovery"
  | "email_change"
  | "email" {
  return Boolean(value && EMAIL_OTP_TYPES.has(value));
}

export function signupMethodFromUser(user: {
  app_metadata?: { provider?: unknown } | null;
  identities?: Array<{ provider?: unknown }> | null;
}): "google" | "email" {
  const provider =
    (typeof user.app_metadata?.provider === "string" && user.app_metadata.provider) ||
    (typeof user.identities?.[0]?.provider === "string" && user.identities[0].provider) ||
    "";
  return provider === "email" ? "email" : "google";
}

function errorMessage(error: unknown): string {
  if (!error) return "";
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return "";
}

function errorStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  if ("status" in error && typeof error.status === "number") return error.status;
  return null;
}

function errorCode(error: unknown): string {
  if (!error || typeof error !== "object") return "";
  if ("code" in error && typeof error.code === "string") return error.code;
  return "";
}
