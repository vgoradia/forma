import { safeSameOriginPath } from "@/lib/plus-checkout";

/** Where Stripe sends a shopper who started checkout from the blocked scan form. */
export const SCAN_UPGRADE_RESUME_PATH = "/scan?resume=1";

/** Stripe cancel for a scan-originated checkout. Restores the draft and does not submit. */
export const SCAN_CHECKOUT_CANCELED_PATH = "/scan?checkout=canceled";

const MAX_RETURN_TO_LENGTH = 256;

/**
 * Relative app path for Stripe success. Must start with a single "/" so a value
 * like "//evil.example" or an absolute URL cannot leave the site. Invalid values
 * are rejected instead of being coerced into a fallback path.
 */
export function checkoutReturnPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value.length === 0 || value.length > MAX_RETURN_TO_LENGTH) return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes("\\") || /[\u0000-\u001F\u007F\s]/.test(value)) return null;

  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  if (!decoded.startsWith("/") || decoded.startsWith("//")) return null;
  if (decoded.includes("\\") || /[\u0000-\u001F\u007F]/.test(decoded)) return null;

  const safe = safeSameOriginPath(value, "");
  if (!safe || !safe.startsWith("/") || safe.startsWith("//")) return null;
  if (safe.includes("\\") || /[\u0000-\u001F\u007F]/.test(safe)) return null;
  return safe;
}

export function isScanCheckoutReturn(returnTo: string): boolean {
  try {
    return new URL(returnTo, "https://www.shopwithforma.com").pathname === "/scan";
  } catch {
    return false;
  }
}

/**
 * Build the Stripe success URL without URLSearchParams. Search params would
 * encode `{CHECKOUT_SESSION_ID}` and Stripe would stop substituting the id.
 */
export function stripeSuccessUrl(appUrl: string, returnTo: string | null): string {
  const origin = appUrl.replace(/\/$/, "");
  const base = `${origin}/plus/success?session_id={CHECKOUT_SESSION_ID}`;
  if (!returnTo) return base;
  return `${base}&returnTo=${encodeURIComponent(returnTo)}`;
}

export function stripeCancelUrl(appUrl: string, returnTo: string | null): string {
  const origin = appUrl.replace(/\/$/, "");
  if (returnTo && isScanCheckoutReturn(returnTo)) {
    return `${origin}${SCAN_CHECKOUT_CANCELED_PATH}`;
  }
  return `${origin}/profile?billing=canceled`;
}

/** Callers that omit returnTo keep the historical POST with an empty body. */
export function checkoutRequestInit(returnTo?: string | null): RequestInit {
  const safe = returnTo ? checkoutReturnPath(returnTo) : null;
  if (!safe) return { method: "POST" };
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ returnTo: safe }),
  };
}
