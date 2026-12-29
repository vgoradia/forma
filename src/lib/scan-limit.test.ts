import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import { FREE_LIMIT_MESSAGE, GUEST_LIMIT_MESSAGE } from "./scan-quota";
import {
  GUEST_SIGN_IN_BENEFITS,
  GUEST_SIGN_IN_LABEL,
  GUEST_SIGN_IN_LEAD,
  friendlyAnalyzeError,
  limitKindFromFailure,
  quotaPreviewFromSearch,
  readAnalyzeFailure,
  scanReturnPath,
  visibleLimitKind,
} from "./scan-limit";

const root = process.cwd();

function source(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), "utf8");
}

describe("out-of-scans copy", () => {
  it("asks guests to sign in for more free scans and never prints the signed-in cap", () => {
    assert.equal(GUEST_SIGN_IN_LABEL, "Sign in with Google for more free scans");
    assert.match(GUEST_SIGN_IN_LEAD, /Google or email/);
    assert.deepEqual([...GUEST_SIGN_IN_BENEFITS], [
      "More free scans this month",
      "Verdicts saved to your account",
      "A personal referral link",
    ]);
    assert.equal(/\b8\b/.test(GUEST_SIGN_IN_LABEL), false);
    assert.equal(/\b8\b/.test(GUEST_SIGN_IN_LEAD), false);
    assert.equal(GUEST_SIGN_IN_BENEFITS.join(" ").includes("8"), false);
    assert.equal(GUEST_LIMIT_MESSAGE.includes("8"), false);
    assert.match(GUEST_LIMIT_MESSAGE, /Google or email/);

    const panel = source("src/components/scan-limit-panel.tsx");
    const banner = source("src/components/scan-quota-banner.tsx");
    const scan = source("src/app/(app)/scan/scan-content.tsx");
    for (const file of [panel, banner, scan]) {
      assert.equal(/8\s+free\s+scans/i.test(file), false);
      assert.equal(/8\s+scans/i.test(file), false);
      assert.equal(file.includes("300"), false);
    }
    assert.match(panel, /GUEST_SIGN_IN_LABEL/);
    assert.match(panel, /GUEST_SIGN_IN_BENEFITS/);
    assert.match(panel, /SignInOptions/);
    assert.match(panel, /startCheckout/);
    assert.match(panel, /FORMA_PLUS_PERKS/);
    assert.equal(panel.includes('href="/profile'), false);
    assert.equal(banner.includes("/profile"), false);
    assert.equal(banner.includes("of ${limit}"), false);
    assert.match(banner, /Go unlimited with Forma Plus/);
    assert.match(banner, /remainingScanLabel/);
    assert.match(scan, /visibleLimitKind/);
    assert.match(scan, /clientScanFailure/);
    assert.match(scan, /Try again/);
    assert.match(scan, /clearScanDraft/);
    assert.equal(scan.includes("Dismiss"), false);
    assert.equal(scan.includes("Dismiss and try again"), false);
  });
});

describe("quota preview", () => {
  it("is display-only and disabled in production", () => {
    assert.equal(quotaPreviewFromSearch("free-0", "production"), null);
    assert.equal(quotaPreviewFromSearch("guest-0", "production"), null);
    assert.deepEqual(quotaPreviewFromSearch("free-0", "preview"), { audience: "free", remaining: 0 });
    assert.deepEqual(quotaPreviewFromSearch("guest-1", undefined), { audience: "guest", remaining: 1 });
    assert.deepEqual(quotaPreviewFromSearch(["guest-2"], "preview"), { audience: "guest", remaining: 2 });
    assert.equal(quotaPreviewFromSearch("plus-0", "preview"), null);
    assert.equal(quotaPreviewFromSearch(undefined, "preview"), null);
  });
});

describe("analyze limit failures", () => {
  it("maps limit codes to a panel and hides raw JSON or error codes", () => {
    assert.equal(
      limitKindFromFailure(402, readAnalyzeFailure({ code: "guest_limit_reached", error: GUEST_LIMIT_MESSAGE })),
      "guest"
    );
    assert.equal(
      limitKindFromFailure(402, readAnalyzeFailure({ code: "scan_limit_reached", error: { unexpected: true } })),
      "free"
    );
    assert.equal(limitKindFromFailure(402, readAnalyzeFailure({ code: "fair_use_limit_reached" })), "fair_use");
    assert.equal(limitKindFromFailure(402, readAnalyzeFailure({})), "free");
    assert.equal(limitKindFromFailure(400, readAnalyzeFailure({ error: "Query is required" })), null);
    assert.equal(limitKindFromFailure(500, readAnalyzeFailure(null)), null);
    assert.equal(limitKindFromFailure(500, readAnalyzeFailure("nope")), null);

    assert.equal(
      friendlyAnalyzeError(readAnalyzeFailure({ error: { code: "guest_limit_reached" }, code: "guest_limit_reached" })),
      GUEST_LIMIT_MESSAGE
    );
    assert.equal(friendlyAnalyzeError(readAnalyzeFailure({ error: '{"code":"scan_limit_reached"}' })), FREE_LIMIT_MESSAGE);
    assert.equal(friendlyAnalyzeError(readAnalyzeFailure({ error: '{"oops":true}' })), "Something went wrong. Please try again.");
    assert.equal(friendlyAnalyzeError(readAnalyzeFailure({ error: "<html>bad gateway</html>" })), "Something went wrong. Please try again.");
    assert.equal(friendlyAnalyzeError(readAnalyzeFailure({ error: "guest_limit_reached" })), GUEST_LIMIT_MESSAGE);
    assert.equal(friendlyAnalyzeError(readAnalyzeFailure({ error: "Query is required" })), "Query is required");
    assert.equal(friendlyAnalyzeError({ message: "x".repeat(300) }), "Something went wrong. Please try again.");
    assert.equal(
      friendlyAnalyzeError({ message: "request failed sk-ant-api03-secretvalue" }),
      "Something went wrong. Please try again."
    );
    assert.equal(
      friendlyAnalyzeError({ message: "Image must be 8 MB or smaller" }),
      "Something went wrong. Please try again."
    );
  });
});

describe("scan return path", () => {
  it("returns to /scan with the text input and rejects unsafe characters", () => {
    assert.equal(scanReturnPath(null), "/scan");
    assert.equal(scanReturnPath({ mode: "upload" }), "/scan?mode=upload");
    assert.equal(
      scanReturnPath({ mode: "search", query: "camel blazer" }),
      "/scan?mode=search&q=camel+blazer"
    );
    assert.equal(
      scanReturnPath({ mode: "link", link: "https://www.nordstrom.com/s/coat" }),
      "/scan?mode=link&url=https%3A%2F%2Fwww.nordstrom.com%2Fs%2Fcoat"
    );
    assert.equal(scanReturnPath({ mode: "search", query: "ok\nnext" }).includes("\n"), false);
    assert.equal(scanReturnPath({ mode: "search", query: "tab\there" }).includes("\t"), false);
    assert.match(scanReturnPath({ mode: "link", link: "https://shop.example/a\u0000b" }), /^\/scan\?/);
    assert.equal(
      scanReturnPath({ mode: "search", query: "gift sweater", intent: "return_check" }),
      "/scan?mode=search&q=gift+sweater&intent=return_check"
    );
  });
});

describe("visible limit panel", () => {
  const base = {
    isPlus: false,
    planLoading: false,
    quotaLoading: false,
    isGuest: true,
    remaining: 3,
    serverLimit: null,
    preview: null,
  };

  it("shows the guest panel at zero, the free panel for a signed-in limit, and stays quiet while scans remain", () => {
    assert.equal(visibleLimitKind({ ...base, remaining: 0 }), "guest");
    assert.equal(visibleLimitKind({ ...base, remaining: 1 }), null);
    assert.equal(visibleLimitKind({ ...base, quotaLoading: true, remaining: 0 }), null);
    assert.equal(visibleLimitKind({ ...base, isGuest: false, remaining: 0 }), "free");
    assert.equal(visibleLimitKind({ ...base, isPlus: true, remaining: 0 }), null);
    assert.equal(visibleLimitKind({ ...base, serverLimit: "fair_use", isPlus: true, remaining: 0 }), "fair_use");
    assert.equal(visibleLimitKind({ ...base, remaining: 1, serverLimit: "guest" }), "guest");
    assert.equal(
      visibleLimitKind({ ...base, isGuest: false, remaining: 4, serverLimit: "guest" }),
      null
    );
    assert.equal(
      visibleLimitKind({ ...base, isGuest: false, remaining: 0, serverLimit: "guest" }),
      "free"
    );
    assert.equal(
      visibleLimitKind({ ...base, preview: { audience: "free", remaining: 0 }, remaining: 3 }),
      "free"
    );
    assert.equal(
      visibleLimitKind({ ...base, preview: { audience: "guest", remaining: 1 }, remaining: 0 }),
      null
    );
  });
});
