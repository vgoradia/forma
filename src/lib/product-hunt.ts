export const PRODUCT_HUNT_WELCOME =
  "Hey Product Hunt 👋 Scan a find free. No sign-up needed.";

export const PRODUCT_HUNT_GUEST_EMPTY =
  "Hey Product Hunt 👋 Out of guest scans? Sign in with Google or email for more free scans.";

/** Default welcome, or a sign-in prompt once a guest has no scans left. */
export function productHuntBannerCopy(input: {
  isGuest: boolean;
  remaining: number;
  quotaLoading: boolean;
}): { message: string; href: string } {
  if (!input.quotaLoading && input.isGuest && input.remaining === 0) {
    return { message: PRODUCT_HUNT_GUEST_EMPTY, href: "/login?next=/scan" };
  }
  return { message: PRODUCT_HUNT_WELCOME, href: "/scan" };
}

export const PRODUCT_HUNT_SESSION_KEY = "forma_product_hunt_visit";

export const PRODUCT_HUNT_DISMISS_KEY = "forma_product_hunt_dismissed";

const PRODUCT_HUNT_VALUE = "producthunt";

const APP_SHELL_PATH = /^\/(scan|home|profile|wardrobe|alerts|analysis)(\/|$)/;

export type FlagStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

function normalize(value: string | null | undefined): string {
  return value?.trim().toLowerCase() ?? "";
}

export function isProductHuntVisit(params: {
  ref?: string | null;
  utm_source?: string | null;
}): boolean {
  return (
    normalize(params.ref) === PRODUCT_HUNT_VALUE ||
    normalize(params.utm_source) === PRODUCT_HUNT_VALUE
  );
}

const PRODUCT_HUNT_EVENT = "forma-product-hunt";

/** Read-only. A matching URL shows the banner even before the visit is stored. */
export function productHuntBannerVisible(
  params: { ref?: string | null; utm_source?: string | null },
  store: FlagStore
): boolean {
  if (store.getItem(PRODUCT_HUNT_DISMISS_KEY) === "1") return false;
  if (isProductHuntVisit(params)) return true;
  return store.getItem(PRODUCT_HUNT_SESSION_KEY) === "1";
}

/** Remember a Product Hunt landing so later pages in this tab still show the banner. */
export function rememberProductHuntVisit(
  params: { ref?: string | null; utm_source?: string | null },
  store: FlagStore
): void {
  if (store.getItem(PRODUCT_HUNT_DISMISS_KEY) === "1") return;
  if (!isProductHuntVisit(params)) return;
  store.setItem(PRODUCT_HUNT_SESSION_KEY, "1");
}

/** True when the URL asked for the welcome, or this tab already saw it and has not dismissed it. */
export function readProductHuntBannerVisible(
  params: { ref?: string | null; utm_source?: string | null },
  store: FlagStore
): boolean {
  rememberProductHuntVisit(params, store);
  return productHuntBannerVisible(params, store);
}

export function subscribeProductHuntBanner(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(PRODUCT_HUNT_EVENT, onChange);
  return () => window.removeEventListener(PRODUCT_HUNT_EVENT, onChange);
}

export function notifyProductHuntBanner(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(PRODUCT_HUNT_EVENT));
}

export function dismissProductHuntBanner(store: FlagStore): void {
  store.setItem(PRODUCT_HUNT_DISMISS_KEY, "1");
}

export function safeSessionStore(): FlagStore {
  if (typeof window === "undefined") {
    return {
      getItem: () => null,
      setItem: () => {},
    };
  }

  return {
    getItem(key) {
      try {
        return window.sessionStorage.getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      try {
        window.sessionStorage.setItem(key, value);
      } catch {
        // Private mode and quota errors should not block the page.
      }
    },
  };
}

/** App routes sit beside a fixed sidebar, so the banner should clear it. */
export function isAppShellPath(pathname: string): boolean {
  return APP_SHELL_PATH.test(pathname);
}
