import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { DraftStore } from "./scan-draft";
import {
  UPGRADE_SCAN_CONSUME_LOCK_MS,
  UPGRADE_SCAN_DRAFT_TTL_MS,
  createUpgradeScanPersistence,
  parseUpgradeScanRecord,
  preferRicherDraft,
  upgradeDraftHasContent,
  type UpgradeScanStore,
} from "./scan-upgrade-draft";

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function memorySession(): DraftStore {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function memoryIdb(): UpgradeScanStore & { value: string | null } {
  const box = { value: null as string | null };
  return {
    get value() {
      return box.value;
    },
    set value(next: string | null) {
      box.value = next;
    },
    async read() {
      return box.value;
    },
    async write(value) {
      box.value = value;
    },
    async remove() {
      box.value = null;
    },
  };
}

describe("upgrade scan draft", () => {
  it("stores a link, description, or screenshot and prefers the copy that kept the image", async () => {
    const now = 1_700_000_000_000;
    const session = memorySession();
    const idb = memoryIdb();
    const drafts = createUpgradeScanPersistence({ session, idb, now: () => now });

    const link = await drafts.save({
      mode: "link",
      link: "https://www.nordstrom.com/s/coat",
      query: "",
      imageDataUrl: null,
      imageName: "scan.jpg",
    });
    assert.equal(link?.link, "https://www.nordstrom.com/s/coat");
    assert.equal(link?.expiresAt, now + UPGRADE_SCAN_DRAFT_TTL_MS);
    assert.equal((await drafts.peek())?.link, "https://www.nordstrom.com/s/coat");

    idb.value = JSON.stringify({
      mode: "upload",
      link: "",
      query: "",
      imageDataUrl: TINY_PNG,
      imageName: "coat.png",
      savedAt: now,
      expiresAt: now + UPGRADE_SCAN_DRAFT_TTL_MS,
    });
    session.setItem(
      "forma_upgrade_scan_draft_v1",
      JSON.stringify({
        mode: "upload",
        link: "",
        query: "linen shirt",
        imageDataUrl: null,
        imageName: "coat.png",
        savedAt: now,
        expiresAt: now + UPGRADE_SCAN_DRAFT_TTL_MS,
      })
    );
    const peeked = await drafts.peek();
    assert.equal(peeked?.imageDataUrl, TINY_PNG);
    assert.equal(peeked?.query, "");
  });

  it("drops the image when storage rejects it and keeps the text", async () => {
    const session = memorySession();
    const original = session.setItem.bind(session);
    session.setItem = (key, value) => {
      if (value.includes("data:image")) throw new Error("quota");
      original(key, value);
    };
    const idb = memoryIdb();
    idb.write = async () => {
      throw new Error("idb quota");
    };
    const drafts = createUpgradeScanPersistence({ session, idb, now: () => 10 });
    const saved = await drafts.save({
      mode: "search",
      link: "",
      query: "camel blazer",
      imageDataUrl: TINY_PNG,
      imageName: "look.png",
    });
    assert.equal(saved?.imageDataUrl, null);
    assert.equal(saved?.query, "camel blazer");
    assert.equal((await drafts.peek())?.query, "camel blazer");
    assert.equal((await drafts.peek())?.imageDataUrl, null);
  });

  it("keeps the image in IndexedDB when session storage cannot hold it", async () => {
    const session = memorySession();
    const original = session.setItem.bind(session);
    session.setItem = (key, value) => {
      if (value.includes("data:image")) throw new Error("quota");
      original(key, value);
    };
    const drafts = createUpgradeScanPersistence({
      session,
      idb: memoryIdb(),
      now: () => 10,
    });
    const saved = await drafts.save({
      mode: "upload",
      link: "",
      query: "",
      imageDataUrl: TINY_PNG,
      imageName: "coat.png",
    });
    assert.equal(saved?.imageDataUrl, TINY_PNG);
    assert.equal((await drafts.peek())?.imageDataUrl, TINY_PNG);
  });

  it("returns null when both stores reject the draft", async () => {
    const session = memorySession();
    session.setItem = () => {
      throw new Error("quota");
    };
    const idb = memoryIdb();
    idb.write = async () => {
      throw new Error("quota");
    };
    const drafts = createUpgradeScanPersistence({ session, idb, now: () => 10 });
    const saved = await drafts.save({
      mode: "upload",
      link: "",
      query: "",
      imageDataUrl: TINY_PNG,
      imageName: "coat.png",
    });
    assert.equal(saved, null);
    assert.equal(await drafts.peek(), null);
  });

  it("ignores an expired draft and removes it", async () => {
    let now = 1_000;
    const session = memorySession();
    const idb = memoryIdb();
    const drafts = createUpgradeScanPersistence({ session, idb, now: () => now });
    await drafts.save({
      mode: "search",
      link: "",
      query: "wool coat",
      imageDataUrl: null,
      imageName: "scan.jpg",
    });
    now += UPGRADE_SCAN_DRAFT_TTL_MS + 1;
    assert.equal(await drafts.peek(), null);
    assert.equal(await idb.read(), null);
    assert.equal(upgradeDraftHasContent(null), false);
  });

  it("consumes a draft once, including a parallel second read", async () => {
    const session = memorySession();
    const idb = memoryIdb();
    let releaseRead: (value: string | null) => void = () => {};
    const blockingIdb: UpgradeScanStore = {
      read: () =>
        new Promise((resolve) => {
          releaseRead = resolve;
        }),
      write: (value) => idb.write(value),
      remove: () => idb.remove(),
    };
    const drafts = createUpgradeScanPersistence({
      session,
      idb: blockingIdb,
      now: () => 50,
    });
    await idb.write(
      JSON.stringify({
        mode: "link",
        link: "https://shop.example/coat",
        query: "",
        imageDataUrl: TINY_PNG,
        imageName: "coat.png",
        savedAt: 50,
        expiresAt: 50 + UPGRADE_SCAN_DRAFT_TTL_MS,
      })
    );
    session.setItem("forma_upgrade_scan_draft_v1", (await idb.read()) ?? "");

    const first = drafts.consume();
    const second = await drafts.consume();
    releaseRead(await idb.read());
    const ready = await first;

    assert.equal(second.status, "in-flight");
    assert.equal(ready.status, "ready");
    if (ready.status === "ready") {
      assert.equal(ready.draft.link, "https://shop.example/coat");
      assert.equal(ready.draft.imageDataUrl, TINY_PNG);
    }
    assert.equal((await drafts.consume()).status, "in-flight");
  });

  it("allows a later upgrade after the consume lock is cleared", async () => {
    let now = 80;
    const drafts = createUpgradeScanPersistence({
      session: memorySession(),
      idb: memoryIdb(),
      now: () => now,
    });
    await drafts.save({
      mode: "search",
      link: "",
      query: "first",
      imageDataUrl: null,
      imageName: "scan.jpg",
    });
    assert.equal((await drafts.consume()).status, "ready");
    assert.equal((await drafts.consume()).status, "in-flight");

    now += 5;
    await drafts.save({
      mode: "search",
      link: "",
      query: "second",
      imageDataUrl: null,
      imageName: "scan.jpg",
    });
    const again = await drafts.consume();
    assert.equal(again.status, "ready");
    if (again.status === "ready") assert.equal(again.draft.query, "second");
  });

  it("a second page respects a fresh consume lock", async () => {
    const session = memorySession();
    const idb = memoryIdb();
    const now = 90;
    const first = createUpgradeScanPersistence({ session, idb, now: () => now });
    const second = createUpgradeScanPersistence({ session, idb, now: () => now + 10 });
    await first.save({
      mode: "link",
      link: "https://shop.example/a",
      query: "",
      imageDataUrl: null,
      imageName: "scan.jpg",
    });
    assert.equal((await first.consume()).status, "ready");
    assert.equal((await second.consume()).status, "in-flight");

    const later = createUpgradeScanPersistence({
      session,
      idb,
      now: () => now + UPGRADE_SCAN_CONSUME_LOCK_MS + 1,
    });
    assert.equal((await later.consume()).status, "missing");
  });

  it("rejects a record whose expiry is longer than the draft window", () => {
    const now = 10;
    assert.equal(
      parseUpgradeScanRecord(
        JSON.stringify({
          mode: "search",
          link: "",
          query: "coat",
          imageDataUrl: null,
          imageName: "scan.jpg",
          savedAt: now,
          expiresAt: now + UPGRADE_SCAN_DRAFT_TTL_MS + 60_000,
        }),
        now
      ),
      null
    );
  });

  it("prefers the in-memory screenshot when session storage dropped it", () => {
    const memory = {
      mode: "upload" as const,
      link: "",
      query: "",
      imageDataUrl: TINY_PNG,
      imageName: "coat.png",
    };
    const stored = { ...memory, imageDataUrl: null, query: "backup" };
    const richer = preferRicherDraft(memory, stored);
    assert.equal(richer?.imageDataUrl, TINY_PNG);
    assert.equal(richer?.query, "backup");
    assert.equal(preferRicherDraft(null, stored), stored);
  });

  it("keeps keep-or-return intent through an upgrade draft save and resume", async () => {
    const drafts = createUpgradeScanPersistence({
      session: memorySession(),
      idb: memoryIdb(),
      now: () => 20,
    });
    await drafts.save({
      mode: "search",
      link: "",
      query: "gift coat",
      imageDataUrl: null,
      imageName: "scan.jpg",
      intent: "return_check",
    });
    assert.equal((await drafts.peek())?.intent, "return_check");
    const consumed = await drafts.consume();
    assert.equal(consumed.status, "ready");
    if (consumed.status === "ready") assert.equal(consumed.draft.intent, "return_check");
  });
});
