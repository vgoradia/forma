/**
 * Signed-out Upgrade returns to /pricing?upgrade=1 after Google sign-in.
 * That page starts Stripe checkout once. Plus members hit the same route,
 * which returns the billing portal.
 */

export const PLUS_CHECKOUT_RETURN_PATH = "/pricing?upgrade=1";

export const PLUS_CHECKOUT_LOGIN_PATH = `/login?next=${encodeURIComponent(PLUS_CHECKOUT_RETURN_PATH)}`;

export type PlusCheckoutClaim = { claimed: boolean };

const sharedClaim: PlusCheckoutClaim = { claimed: false };

/** Test isolation for the module claim the pricing page uses. */
export function resetPlusCheckoutAutoStartForTests(): void {
  sharedClaim.claimed = false;
}

export function claimPlusCheckoutAutoStart(claim: PlusCheckoutClaim = sharedClaim): boolean {
  if (claim.claimed) return false;
  claim.claimed = true;
  return true;
}

const UNSAFE_NEXT_CHAR = /[\u0000-\u001F\u007F\\]/;

/** Raw controls/backslashes, or the same characters hidden in percent-encoding. */
function hasUnsafeNextChar(value: string): boolean {
  if (UNSAFE_NEXT_CHAR.test(value)) return true;
  try {
    const decoded = decodeURIComponent(value);
    return decoded !== value && UNSAFE_NEXT_CHAR.test(decoded);
  } catch {
    return true;
  }
}

/**
 * Same-origin app path. Control characters and backslashes are rejected before
 * URL parsing: a tab or newline is stripped and "/[tab]/evil.com" becomes
 * protocol-relative "//evil.com". The result must still resolve on `origin`.
 */
export function safeSameOriginPath(
  next: string | null | undefined,
  fallback = "/home",
  origin = "https://www.shopwithforma.com"
): string {
  if (!next || hasUnsafeNextChar(next) || !next.startsWith("/")) return fallback;

  try {
    const url = new URL(next, origin);
    if (url.origin !== origin) return fallback;
    const safe = `${url.pathname}${url.search}${url.hash}`;
    if (!safe.startsWith("/") || hasUnsafeNextChar(safe)) return fallback;
    return safe;
  } catch {
    return fallback;
  }
}

export function nextRequestsPlusCheckout(next: string | null | undefined): boolean {
  const path = safeSameOriginPath(next, "");
  if (!path) return false;
  const withoutHash = path.split("#")[0] ?? "";
  const query = withoutHash.split("?")[1] ?? "";
  return new URLSearchParams(query).get("upgrade") === "1";
}

export function withoutUpgradeParam(pathname: string, search: string): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  params.delete("upgrade");
  const next = params.toString();
  return next ? `${pathname}?${next}` : pathname;
}

export async function requestStripeCheckoutUrl(fetchImpl: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetchImpl("/api/stripe/checkout", { method: "POST" });
    const data = (await res.json()) as { url?: unknown };
    if (!res.ok || typeof data.url !== "string" || data.url.length === 0) return null;
    return data.url;
  } catch {
    return null;
  }
}

export async function runPlusCheckoutResume(input: {
  pathname: string;
  upgrade: string | null;
  search: string;
  authenticated: boolean;
  loading: boolean;
  isPlus: boolean;
  strip: (href: string) => void;
  startCheckout: () => Promise<void | boolean>;
  redirect: (url: string) => void;
  fetchImpl?: typeof fetch;
  claim?: PlusCheckoutClaim;
}): Promise<void> {
  if (input.loading) return;
  if (input.pathname !== "/pricing") return;
  if (input.upgrade !== "1") return;
  if (!input.authenticated) return;

  const nextHref = withoutUpgradeParam(input.pathname, input.search);
  const currentHref = input.search ? `${input.pathname}?${input.search}` : input.pathname;
  if (nextHref !== currentHref) input.strip(nextHref);

  if (!claimPlusCheckoutAutoStart(input.claim)) return;

  if (input.isPlus) {
    const url = await requestStripeCheckoutUrl(input.fetchImpl);
    if (url) input.redirect(url);
    return;
  }

  await input.startCheckout();
}
