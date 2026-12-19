import { isScanIntent, parseScanIntent } from "./scan-intent";
import type { ScanIntent } from "./types";

export const SCAN_DRAFT_KEY = "forma_scan_draft_v1";

/** Stay under typical sessionStorage quotas and leave room for the rest of the tab. */
export const MAX_SCAN_DRAFT_IMAGE_CHARS = 1_200_000;

export type ScanInputMode = "upload" | "link" | "search";

export type ScanDraft = {
  mode: ScanInputMode;
  link: string;
  query: string;
  imageDataUrl: string | null;
  imageName: string;
  intent?: ScanIntent;
};

export type DraftPatch = {
  mode?: ScanInputMode;
  link?: string;
  query?: string;
  imageDataUrl?: string | null;
  imageName?: string;
  intent?: ScanIntent;
};

export type DraftStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

const MODES = new Set<ScanInputMode>(["upload", "link", "search"]);

export function emptyScanDraft(): ScanDraft {
  return { mode: "upload", link: "", query: "", imageDataUrl: null, imageName: "scan.jpg" };
}

export function browserDraftStore(): DraftStore {
  if (typeof window === "undefined") {
    return {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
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
      window.sessionStorage.setItem(key, value);
    },
    removeItem(key) {
      try {
        window.sessionStorage.removeItem(key);
      } catch {
        // Ignore private-mode failures. The in-memory form still has the input.
      }
    },
  };
}

export function parseScanDraft(raw: string | null): ScanDraft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<ScanDraft>;
    if (!value || typeof value !== "object" || !MODES.has(value.mode as ScanInputMode)) return null;
    const imageDataUrl =
      typeof value.imageDataUrl === "string" &&
      value.imageDataUrl.startsWith("data:image/") &&
      value.imageDataUrl.length <= MAX_SCAN_DRAFT_IMAGE_CHARS
        ? value.imageDataUrl
        : null;
    return {
      mode: value.mode as ScanInputMode,
      link: typeof value.link === "string" ? value.link.slice(0, 2048) : "",
      query: typeof value.query === "string" ? value.query.slice(0, 500) : "",
      imageDataUrl,
      imageName: typeof value.imageName === "string" && value.imageName.trim()
        ? value.imageName.slice(0, 120)
        : "scan.jpg",
      ...(isScanIntent(value.intent) ? { intent: parseScanIntent(value.intent) } : {}),
    };
  } catch {
    return null;
  }
}

export function readScanDraft(store: DraftStore = browserDraftStore()): ScanDraft | null {
  return parseScanDraft(store.getItem(SCAN_DRAFT_KEY));
}

function mergeDraft(current: ScanDraft, partial: DraftPatch): ScanDraft {
  return {
    mode: partial.mode ?? current.mode,
    link: partial.link ?? current.link,
    query: partial.query ?? current.query,
    imageName: partial.imageName ?? current.imageName,
    imageDataUrl: partial.imageDataUrl === undefined ? current.imageDataUrl : partial.imageDataUrl,
    ...(partial.intent !== undefined
      ? { intent: parseScanIntent(partial.intent) }
      : current.intent
        ? { intent: current.intent }
        : {}),
  };
}

export function updateScanDraft(partial: DraftPatch, store?: DraftStore): ScanDraft {
  const target = store ?? browserDraftStore();
  const current = readScanDraft(target) ?? emptyScanDraft();
  const next = mergeDraft(current, partial);
  let saved = current;
  try {
    target.setItem(SCAN_DRAFT_KEY, JSON.stringify(next));
    saved = next;
  } catch {
    const withoutImage = { ...next, imageDataUrl: null };
    try {
      target.setItem(SCAN_DRAFT_KEY, JSON.stringify(withoutImage));
      saved = withoutImage;
    } catch {
      saved = current;
    }
  }
  if (!store) publishScanDraftSnapshot();
  return saved;
}

export function clearScanDraft(store?: DraftStore): void {
  const target = store ?? browserDraftStore();
  target.removeItem(SCAN_DRAFT_KEY);
  if (!store) publishScanDraftSnapshot();
}

let cachedRaw: string | null | undefined;
let cachedDraft: ScanDraft | null = null;
let cacheLoaded = false;
const draftListeners = new Set<() => void>();

function publishScanDraftSnapshot() {
  const raw = browserDraftStore().getItem(SCAN_DRAFT_KEY);
  if (cacheLoaded && raw === cachedRaw) return;
  cachedRaw = raw;
  cachedDraft = parseScanDraft(raw);
  cacheLoaded = true;
  for (const listener of draftListeners) listener();
}

export function subscribeScanDraft(onStoreChange: () => void): () => void {
  draftListeners.add(onStoreChange);
  return () => {
    draftListeners.delete(onStoreChange);
  };
}

/** Stable until sessionStorage changes. Server renders null so hydration matches. */
export function getScanDraftSnapshot(): ScanDraft | null {
  const raw = browserDraftStore().getItem(SCAN_DRAFT_KEY);
  if (!cacheLoaded || raw !== cachedRaw) {
    cachedRaw = raw;
    cachedDraft = parseScanDraft(raw);
    cacheLoaded = true;
  }
  return cachedDraft;
}

export function getServerScanDraftSnapshot(): null {
  return null;
}

let draftChain: Promise<void> = Promise.resolve();

export function queueScanDraftUpdate(partial: DraftPatch, store?: DraftStore): Promise<void> {
  const job = draftChain.then(() => {
    updateScanDraft(partial, store);
  });
  draftChain = job.then(
    () => undefined,
    () => undefined
  );
  return job;
}

/** Wait for an in-flight screenshot save before leaving for Google sign-in. */
export function flushScanDraft(): Promise<void> {
  return Promise.race([
    draftChain,
    new Promise<void>((resolve) => {
      setTimeout(resolve, 2000);
    }),
  ]);
}

/** Keep the longer saved text when the return URL only carried a prefix. */
export function preferKeptText(urlValue: string, savedValue: string): string {
  if (!savedValue) return urlValue;
  if (!urlValue) return savedValue;
  if (savedValue.startsWith(urlValue)) return savedValue;
  return urlValue;
}

export function fileFromDraftImage(dataUrl: string, name: string): File | null {
  if (!dataUrl.startsWith("data:image/") || dataUrl.length > MAX_SCAN_DRAFT_IMAGE_CHARS) return null;
  const comma = dataUrl.indexOf(",");
  if (comma < 0 || !dataUrl.slice(0, comma).includes("base64")) return null;
  const mime = dataUrl.slice(5, comma).split(";")[0] || "image/jpeg";
  try {
    const binary = atob(dataUrl.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return new File([bytes], name || "scan.jpg", { type: mime });
  } catch {
    return null;
  }
}
