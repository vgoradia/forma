import {
  MAX_SCAN_DRAFT_IMAGE_CHARS,
  parseScanDraft,
  type DraftStore,
  type ScanDraft,
  browserDraftStore,
} from "@/lib/scan-draft";

export const UPGRADE_SCAN_DRAFT_KEY = "forma_upgrade_scan_draft_v1";
export const UPGRADE_SCAN_LOCK_KEY = "forma_upgrade_scan_lock_v1";

/** Long enough to finish Stripe Checkout, short enough that an abandoned scan does not linger. */
export const UPGRADE_SCAN_DRAFT_TTL_MS = 60 * 60 * 1000;

/** Same-tab refresh during resume sees this and does not submit a second time. */
export const UPGRADE_SCAN_CONSUME_LOCK_MS = 20_000;

const IDB_NAME = "forma-upgrade-scan";
const IDB_STORE = "drafts";
const IDB_KEY = "current";

export type UpgradeScanRecord = ScanDraft & {
  savedAt: number;
  expiresAt: number;
};

export type UpgradeScanStore = {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  remove(): Promise<void>;
};

export type ConsumeResult =
  | { status: "ready"; draft: ScanDraft }
  | { status: "missing" }
  | { status: "in-flight" };

export type UpgradeScanPersistence = {
  save(draft: ScanDraft | null): Promise<UpgradeScanRecord | null>;
  peek(): Promise<ScanDraft | null>;
  consume(): Promise<ConsumeResult>;
  clear(): Promise<void>;
};

export function upgradeDraftHasContent(draft: ScanDraft | null | undefined): boolean {
  if (!draft) return false;
  if (draft.mode === "link") return draft.link.trim().length > 0;
  if (draft.mode === "search") return draft.query.trim().length > 0;
  return typeof draft.imageDataUrl === "string" && draft.imageDataUrl.startsWith("data:image/");
}

export function preferRicherDraft(memory: ScanDraft | null, stored: ScanDraft | null): ScanDraft | null {
  if (!memory) return stored;
  if (!stored) return memory;
  return {
    mode: memory.mode,
    link: memory.link.trim() ? memory.link : stored.link,
    query: memory.query.trim() ? memory.query : stored.query,
    imageName: memory.imageName.trim() ? memory.imageName : stored.imageName,
    imageDataUrl: memory.imageDataUrl ?? stored.imageDataUrl,
    ...(memory.intent || stored.intent ? { intent: memory.intent ?? stored.intent } : {}),
  };
}

export function parseUpgradeScanRecord(raw: string | null, now: number): UpgradeScanRecord | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<UpgradeScanRecord>;
  if (typeof record.savedAt !== "number" || !Number.isFinite(record.savedAt)) return null;
  if (typeof record.expiresAt !== "number" || !Number.isFinite(record.expiresAt)) return null;
  if (record.expiresAt <= now || record.expiresAt <= record.savedAt) return null;
  if (record.expiresAt - record.savedAt > UPGRADE_SCAN_DRAFT_TTL_MS + 5_000) return null;

  const draft = parseScanDraft(
    JSON.stringify({
      mode: record.mode,
      link: record.link,
      query: record.query,
      imageDataUrl: record.imageDataUrl,
      imageName: record.imageName,
      intent: record.intent,
    })
  );
  if (!draft || !upgradeDraftHasContent(draft)) return null;
  if (draft.imageDataUrl && draft.imageDataUrl.length > MAX_SCAN_DRAFT_IMAGE_CHARS) return null;
  return { ...draft, savedAt: record.savedAt, expiresAt: record.expiresAt };
}

function toDraft(record: UpgradeScanRecord): ScanDraft {
  return {
    mode: record.mode,
    link: record.link,
    query: record.query,
    imageDataUrl: record.imageDataUrl,
    imageName: record.imageName,
    ...(record.intent ? { intent: record.intent } : {}),
  };
}

function richerRecord(
  primary: UpgradeScanRecord | null,
  secondary: UpgradeScanRecord | null
): UpgradeScanRecord | null {
  if (!primary) return secondary;
  if (!secondary) return primary;
  if (primary.imageDataUrl && !secondary.imageDataUrl) return primary;
  if (secondary.imageDataUrl && !primary.imageDataUrl) return secondary;
  return primary.savedAt >= secondary.savedAt ? primary : secondary;
}

function safeGet(store: DraftStore, key: string): string | null {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

function safeRemove(store: DraftStore, key: string): void {
  try {
    store.removeItem(key);
  } catch {
    // Private mode can reject storage. The in-memory copy still resumes this attempt.
  }
}

function buildRecord(draft: ScanDraft | null, now: number): UpgradeScanRecord | null {
  if (!draft) return null;
  const normalized = parseScanDraft(JSON.stringify(draft));
  if (!normalized || !upgradeDraftHasContent(normalized)) return null;
  return {
    ...normalized,
    savedAt: now,
    expiresAt: now + UPGRADE_SCAN_DRAFT_TTL_MS,
  };
}

export function createIndexedDbUpgradeStore(factory: IDBFactory): UpgradeScanStore {
  let dbPromise: Promise<IDBDatabase> | null = null;

  const open = () => {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const request = factory.open(IDB_NAME, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => {
          dbPromise = null;
          reject(request.error ?? new Error("Could not open scan draft storage"));
        };
      });
    }
    return dbPromise;
  };

  const requestResult = <T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest): Promise<T> =>
    open().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          const tx = db.transaction(IDB_STORE, mode);
          const request = run(tx.objectStore(IDB_STORE));
          request.onsuccess = () => resolve(request.result as T);
          request.onerror = () => reject(request.error ?? new Error("Scan draft storage failed"));
        })
    );

  return {
    async read() {
      const value = await requestResult<unknown>("readonly", (store) => store.get(IDB_KEY));
      return typeof value === "string" ? value : null;
    },
    async write(value) {
      await requestResult("readwrite", (store) => store.put(value, IDB_KEY));
    },
    async remove() {
      await requestResult("readwrite", (store) => store.delete(IDB_KEY));
    },
  };
}

export function createUpgradeScanPersistence(options: {
  session: DraftStore;
  idb?: UpgradeScanStore | null;
  now?: () => number;
  draftKey?: string;
  lockKey?: string;
}): UpgradeScanPersistence {
  const session = options.session;
  const idb = options.idb ?? null;
  const now = options.now ?? (() => Date.now());
  const draftKey = options.draftKey ?? UPGRADE_SCAN_DRAFT_KEY;
  const lockKey = options.lockKey ?? UPGRADE_SCAN_LOCK_KEY;

  const readIdb = async (): Promise<UpgradeScanRecord | null> => {
    if (!idb) return null;
    try {
      return parseUpgradeScanRecord(await idb.read(), now());
    } catch {
      return null;
    }
  };

  const takeSession = ():
    | { status: "locked" }
    | { status: "ok"; record: UpgradeScanRecord | null } => {
    const current = now();
    const lock = safeGet(session, lockKey);
    const lockAt = lock ? Number(lock) : Number.NaN;
    if (Number.isFinite(lockAt) && current - lockAt >= 0 && current - lockAt < UPGRADE_SCAN_CONSUME_LOCK_MS) {
      return { status: "locked" };
    }
    try {
      session.setItem(lockKey, String(current));
    } catch {
      // Continue. This tab still owns the single resume attempt.
    }
    const raw = safeGet(session, draftKey);
    safeRemove(session, draftKey);
    return { status: "ok", record: parseUpgradeScanRecord(raw, current) };
  };

  return {
    async save(draft) {
      const record = buildRecord(draft, now());
      if (!record) return null;
      safeRemove(session, lockKey);
      const raw = JSON.stringify(record);

      let idbOk = false;
      if (idb) {
        try {
          await idb.write(raw);
          idbOk = true;
        } catch {
          idbOk = false;
        }
      }

      try {
        session.setItem(draftKey, raw);
        return record;
      } catch {
        const slim = { ...record, imageDataUrl: null };
        if (!upgradeDraftHasContent(slim)) {
          return idbOk ? record : null;
        }
        try {
          session.setItem(draftKey, JSON.stringify(slim));
          return idbOk ? record : slim;
        } catch {
          return idbOk ? record : null;
        }
      }
    },

    async peek() {
      const sessionRecord = parseUpgradeScanRecord(safeGet(session, draftKey), now());
      const idbRecord = await readIdb();
      if (!sessionRecord && !idbRecord) {
        safeRemove(session, draftKey);
        if (idb) {
          try {
            await idb.remove();
          } catch {
            // Expired leftovers can stay until the next successful write.
          }
        }
        return null;
      }
      const best = richerRecord(idbRecord, sessionRecord);
      return best ? toDraft(best) : null;
    },

    async consume() {
      const taken = takeSession();
      if (taken.status === "locked") return { status: "in-flight" };
      const idbRecord = await readIdb();
      if (idb) {
        try {
          await idb.remove();
        } catch {
          // Session storage already dropped the draft, so a refresh cannot submit it again.
        }
      }
      const best = richerRecord(idbRecord, taken.record);
      if (!best) return { status: "missing" };
      return { status: "ready", draft: toDraft(best) };
    },

    async clear() {
      safeRemove(session, draftKey);
      safeRemove(session, lockKey);
      if (idb) {
        try {
          await idb.remove();
        } catch {
          // The session copy is the one the form restores from after cancel.
        }
      }
    },
  };
}

let browserPersistence: UpgradeScanPersistence | null = null;

export function upgradeScanPersistence(): UpgradeScanPersistence {
  if (typeof window === "undefined") {
    return createUpgradeScanPersistence({ session: browserDraftStore(), idb: null });
  }
  if (!browserPersistence) {
    const idb = typeof indexedDB === "undefined" ? null : createIndexedDbUpgradeStore(indexedDB);
    browserPersistence = createUpgradeScanPersistence({
      session: browserDraftStore(),
      idb,
    });
  }
  return browserPersistence;
}
