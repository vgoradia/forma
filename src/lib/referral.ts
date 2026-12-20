/** First-party cookie that holds a pending referral code until sign-up. */
export const REFERRAL_COOKIE_NAME = "forma_ref";

/** 30 days, in seconds. */
export const REFERRAL_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export const REFERRAL_CODE_LENGTH = 8;

/** Lowercase alphanumeric, exactly 8 characters. Untrusted query/cookie values must match. */
export const REFERRAL_CODE_PATTERN = /^[a-z0-9]{8}$/;

const REFERRAL_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

export type ReferralCookieOptions = {
  httpOnly: true;
  sameSite: "lax";
  path: "/";
  maxAge: number;
  secure: boolean;
};

export function referralCookieOptions(secure = false): ReferralCookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: REFERRAL_COOKIE_MAX_AGE,
    secure,
  };
}

export function clearReferralCookieOptions(secure = false): ReferralCookieOptions {
  return {
    ...referralCookieOptions(secure),
    maxAge: 0,
  };
}

/**
 * Sanitize an untrusted referral code from a query string or cookie.
 * Codes are case-insensitive; the stored form is lowercase.
 */
export function normalizeReferralCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  if (!REFERRAL_CODE_PATTERN.test(trimmed)) return null;
  return trimmed;
}

export function isReferralCode(value: unknown): value is string {
  return normalizeReferralCode(value) !== null;
}

/** Read a named cookie from a Cookie request header. */
export function parseCookieHeader(header: string | null | undefined, name: string): string | null {
  if (!header || !name) return null;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    if (key !== name) continue;
    const raw = part.slice(index + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

export function readReferralCookieValue(value: unknown): string | null {
  return normalizeReferralCode(value);
}

export function readReferralCookieFromHeader(header: string | null | undefined): string | null {
  return readReferralCookieValue(parseCookieHeader(header, REFERRAL_COOKIE_NAME));
}

function metadataRecord(appMetadata: unknown): Record<string, unknown> | null {
  if (!appMetadata || typeof appMetadata !== "object" || Array.isArray(appMetadata)) return null;
  return appMetadata as Record<string, unknown>;
}

export function readStoredReferralCode(appMetadata: unknown): string | null {
  return normalizeReferralCode(metadataRecord(appMetadata)?.referral_code);
}

export function readReferredBy(appMetadata: unknown): string | null {
  return normalizeReferralCode(metadataRecord(appMetadata)?.referred_by);
}

export function readReferralCount(appMetadata: unknown): number {
  const raw = metadataRecord(appMetadata)?.referral_count;
  const count = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(count) || count <= 0) return 0;
  return Math.min(1_000_000, Math.floor(count));
}

/**
 * Deterministic 8-character code from a user id.
 * Used until app_metadata.referral_code is persisted, and as a lookup fallback.
 */
export async function referralCodeFromUserId(userId: string): Promise<string> {
  const input = new TextEncoder().encode(`forma-ref:${userId}`);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", input));
  let code = "";
  for (let i = 0; i < REFERRAL_CODE_LENGTH; i += 1) {
    code += REFERRAL_ALPHABET[digest[i]! % REFERRAL_ALPHABET.length];
  }
  return code;
}

export function shouldAttributeReferral(input: {
  cookieCode: unknown;
  ownCode: unknown;
  existingReferredBy: unknown;
}): boolean {
  const cookieCode = normalizeReferralCode(input.cookieCode);
  if (!cookieCode) return false;
  if (normalizeReferralCode(input.existingReferredBy)) return false;
  const ownCode = normalizeReferralCode(input.ownCode);
  if (ownCode && cookieCode === ownCode) return false;
  return true;
}

export function personalReferralPath(code: string): string {
  const normalized = normalizeReferralCode(code);
  if (!normalized) return "/scan";
  return `/scan?ref=${encodeURIComponent(normalized)}`;
}

export function personalReferralUrl(
  code: string,
  origin = "https://www.shopwithforma.com"
): string {
  const base = origin.replace(/\/$/, "") || "https://www.shopwithforma.com";
  return `${base}${personalReferralPath(code)}`;
}

type CookieWriter = {
  cookies: {
    set: (
      name: string,
      value: string,
      options: ReferralCookieOptions
    ) => void;
  };
};

type ReferralRequest = {
  nextUrl: { searchParams: URLSearchParams; protocol: string };
};

/** Capture a valid ?ref= code onto the first-party cookie. Invalid codes are ignored. */
export function applyIncomingReferralCookie(request: ReferralRequest, response: CookieWriter): void {
  const code = normalizeReferralCode(request.nextUrl.searchParams.get("ref"));
  if (!code) return;
  response.cookies.set(
    REFERRAL_COOKIE_NAME,
    code,
    referralCookieOptions(request.nextUrl.protocol === "https:")
  );
}

export function clearReferralCookie(
  response: CookieWriter,
  secure = false
): void {
  response.cookies.set(REFERRAL_COOKIE_NAME, "", clearReferralCookieOptions(secure));
}
