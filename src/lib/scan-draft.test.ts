import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  fileFromDraftImage,
  preferKeptText,
  readScanDraft,
  updateScanDraft,
  type DraftStore,
} from "./scan-draft";

function memoryStore(): DraftStore {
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

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("scan draft", () => {
  it("keeps link text and a screenshot together, and drops the image if storage rejects it", () => {
    const store = memoryStore();
    updateScanDraft({ mode: "link", link: "https://example.com/coat" }, store);
    updateScanDraft({ imageDataUrl: TINY_PNG, imageName: "coat.png" }, store);

    const saved = readScanDraft(store);
    assert.equal(saved?.mode, "link");
    assert.equal(saved?.link, "https://example.com/coat");
    assert.equal(saved?.imageDataUrl, TINY_PNG);

    updateScanDraft({ imageDataUrl: null }, store);
    assert.equal(readScanDraft(store)?.imageDataUrl, null);
    assert.equal(readScanDraft(store)?.link, "https://example.com/coat");

    const quota = memoryStore();
    const original = quota.setItem.bind(quota);
    quota.setItem = (key, value) => {
      if (value.includes("data:image")) throw new Error("quota");
      original(key, value);
    };
    const fallback = updateScanDraft({ mode: "upload", imageDataUrl: TINY_PNG, query: "linen shirt" }, quota);
    assert.equal(fallback.imageDataUrl, null);
    assert.equal(fallback.query, "linen shirt");
    assert.equal(readScanDraft(quota)?.query, "linen shirt");
  });

  it("prefers the saved text when the return URL only has a prefix", () => {
    assert.equal(preferKeptText("https://shop.example/p", "https://shop.example/p?color=red"), "https://shop.example/p?color=red");
    assert.equal(preferKeptText("https://other.example/new", "https://shop.example/old"), "https://other.example/new");
    assert.equal(preferKeptText("", "camel blazer"), "camel blazer");
  });

  it("keeps keep-or-return intent on the saved draft and ignores unknown values", () => {
    const store = memoryStore();
    updateScanDraft({ mode: "search", query: "gift sweater", intent: "return_check" }, store);
    assert.equal(readScanDraft(store)?.intent, "return_check");
    updateScanDraft({ query: "gift sweater" }, store);
    assert.equal(readScanDraft(store)?.intent, "return_check");
    updateScanDraft({ intent: "buy_check" }, store);
    assert.equal(readScanDraft(store)?.intent, "buy_check");

    store.setItem(
      "forma_scan_draft_v1",
      JSON.stringify({ mode: "link", link: "https://example.com/coat", intent: "nope" })
    );
    assert.equal(readScanDraft(store)?.intent, undefined);
    assert.equal(readScanDraft(store)?.link, "https://example.com/coat");
  });

  it("restores a file from a stored image and ignores other data URLs", () => {
    const file = fileFromDraftImage(TINY_PNG, "coat.png");
    assert.ok(file);
    assert.equal(file?.name, "coat.png");
    assert.equal(file?.type, "image/png");
    assert.ok((file?.size ?? 0) > 0);
    assert.equal(fileFromDraftImage("data:text/plain;base64,aGk=", "nope.txt"), null);
    assert.equal(fileFromDraftImage("https://example.com/a.png", "nope.png"), null);
  });
});
