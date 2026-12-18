import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import type { ScanDraft } from "./scan-draft";
import type { ConsumeResult } from "./scan-upgrade-draft";
import {
  ALREADY_RESUMED_NOTICE,
  CHECKOUT_CANCELED_NOTICE,
  EXPIRED_SCAN_NOTICE,
  SCREENSHOT_AGAIN_NOTICE,
  allowAnotherScanResume,
  planPlusHandoff,
  planScanResume,
  resetScanResumeClaimsForTests,
  runScanResume,
  submissionFromDraft,
  type ResumeClaims,
} from "./scan-upgrade-resume";

const root = process.cwd();

function source(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), "utf8");
}

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function draft(partial: Partial<ScanDraft> = {}): ScanDraft {
  return {
    mode: "link",
    link: "https://www.nordstrom.com/s/coat",
    query: "",
    imageDataUrl: null,
    imageName: "scan.jpg",
    ...partial,
  };
}

function claims(): ResumeClaims {
  return { resume: false, cancel: false, free: false };
}

describe("scan upgrade resume", () => {
  it("builds one submission for a link, description, or screenshot", () => {
    const link = submissionFromDraft(draft());
    assert.equal(link?.formData.get("url"), "https://www.nordstrom.com/s/coat");
    assert.equal(link?.formData.get("image"), null);

    const text = submissionFromDraft(draft({ mode: "search", link: "", query: "camel blazer" }));
    assert.equal(text?.formData.get("query"), "camel blazer");

    const image = submissionFromDraft(
      draft({ mode: "upload", link: "", imageDataUrl: TINY_PNG, imageName: "coat.png" })
    );
    const file = image?.formData.get("image");
    assert.ok(file instanceof File);
    assert.equal((file as File).name, "coat.png");
    assert.equal(image?.imagePreview, TINY_PNG);

    assert.equal(submissionFromDraft(draft({ mode: "upload", link: "", imageDataUrl: null })), null);
    assert.equal(submissionFromDraft(draft({ link: "  " })), null);
  });

  it("submits once for Plus and does not submit while the plan is still loading or free", async () => {
    const saved = draft();
    let peeks = 0;
    let consumes = 0;
    const state = claims();
    const input = {
      resume: true,
      canceled: false,
      planLoading: false,
      isPlus: true,
      peek: async () => {
        peeks += 1;
        return saved;
      },
      consume: async (): Promise<ConsumeResult> => {
        consumes += 1;
        return { status: "ready", draft: saved };
      },
      clear: async () => {},
      claims: state,
    };

    const waiting = await planScanResume({ ...input, planLoading: true, isPlus: false });
    assert.equal(waiting.type, "wait");
    assert.equal(consumes, 0);

    const free = await planScanResume({ ...input, isPlus: false });
    assert.equal(free.type, "restore");
    if (free.type === "restore") assert.equal(free.draft?.link, saved.link);
    assert.equal(consumes, 0);
    const freeAgain = await planScanResume({ ...input, isPlus: false });
    assert.equal(freeAgain.type, "idle");
    assert.equal(peeks, 1);

    const first = await planScanResume(input);
    const second = await planScanResume(input);
    assert.equal(first.type, "submit");
    assert.equal(second.type, "idle");
    assert.equal(consumes, 1);
    if (first.type === "submit") {
      assert.equal(first.submission.formData.get("url"), saved.link);
    }
  });

  it("keeps a canceled restore when plan loading flips mid-flight", async () => {
    resetScanResumeClaimsForTests();
    let release: (draft: ScanDraft | null) => void = () => {};
    let peeks = 0;
    let clears = 0;
    const input = {
      resume: false,
      canceled: true,
      planLoading: true,
      isPlus: false,
      peek: () => {
        peeks += 1;
        return new Promise<ScanDraft | null>((resolve) => {
          release = resolve;
        });
      },
      consume: async (): Promise<ConsumeResult> => ({ status: "missing" }),
      clear: async () => {
        clears += 1;
      },
    };

    const first = runScanResume(input);
    const second = runScanResume({ ...input, planLoading: false });
    release(draft({ query: "wool coat", mode: "search", link: "" }));
    const [firstPlan, secondPlan] = await Promise.all([first, second]);

    assert.equal(peeks, 1);
    assert.equal(clears, 1);
    assert.equal(firstPlan.type, "restore");
    assert.equal(secondPlan.type, "restore");
    if (secondPlan.type === "restore") assert.equal(secondPlan.draft?.query, "wool coat");
  });

  it("shares one Plus resume across overlapping calls", async () => {
    resetScanResumeClaimsForTests();
    let consumes = 0;
    const input = {
      resume: true,
      canceled: false,
      planLoading: false,
      isPlus: true,
      peek: async () => draft(),
      consume: async (): Promise<ConsumeResult> => {
        consumes += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return { status: "ready", draft: draft({ query: "once", mode: "search", link: "" }) };
      },
      clear: async () => {},
    };
    const [first, second] = await Promise.all([runScanResume(input), runScanResume(input)]);
    assert.equal(consumes, 1);
    assert.equal(first.type, "submit");
    assert.equal(second.type, "submit");

    allowAnotherScanResume();
    const third = await runScanResume(input);
    assert.equal(third.type, "submit");
    assert.equal(consumes, 2);
  });

  it("does not submit a missing, in-flight, or canceled draft", async () => {
    const state = claims();
    const cleared: string[] = [];
    const base = {
      resume: true,
      canceled: false,
      planLoading: false,
      isPlus: true,
      peek: async () => draft(),
      consume: async (): Promise<ConsumeResult> => ({ status: "missing" }),
      clear: async () => {
        cleared.push("clear");
      },
      claims: state,
    };

    const missing = await planScanResume(base);
    assert.equal(missing.type, "missing");
    if (missing.type === "missing") assert.equal(missing.notice, EXPIRED_SCAN_NOTICE);

    const inflight = await planScanResume({
      ...base,
      claims: claims(),
      consume: async () => ({ status: "in-flight" }),
    });
    assert.equal(inflight.type, "missing");
    if (inflight.type === "missing") assert.equal(inflight.notice, ALREADY_RESUMED_NOTICE);

    const canceled = await planScanResume({
      ...base,
      resume: false,
      canceled: true,
      isPlus: false,
    });
    assert.equal(canceled.type, "restore");
    if (canceled.type === "restore") assert.equal(canceled.notice, CHECKOUT_CANCELED_NOTICE);
    assert.deepEqual(cleared, ["clear"]);
    const canceledAgain = await planScanResume({
      ...base,
      resume: false,
      canceled: true,
      isPlus: true,
    });
    assert.equal(canceledAgain.type, "idle");
    assert.deepEqual(cleared, ["clear"]);

    const noImage = await planScanResume({
      ...base,
      claims: claims(),
      consume: async () => ({
        status: "ready",
        draft: draft({ mode: "upload", link: "", imageDataUrl: null }),
      }),
    });
    assert.equal(noImage.type, "restore");
    if (noImage.type === "restore") assert.equal(noImage.notice, SCREENSHOT_AGAIN_NOTICE);
  });

  it("hands off from Plus success only after Plus is active and a draft exists", () => {
    assert.deepEqual(
      planPlusHandoff({
        authLoading: false,
        signedIn: true,
        plus: "active",
        returnTo: "/scan?resume=1",
        hasDraft: true,
      }),
      { type: "resume", href: "/scan?resume=1" }
    );
    assert.equal(
      planPlusHandoff({
        authLoading: true,
        signedIn: true,
        plus: "active",
        returnTo: "/scan?resume=1",
        hasDraft: true,
      }).type,
      "wait"
    );
    assert.equal(
      planPlusHandoff({
        authLoading: false,
        signedIn: true,
        plus: "checking",
        returnTo: "/scan?resume=1",
        hasDraft: true,
      }).type,
      "wait"
    );
    assert.equal(
      planPlusHandoff({
        authLoading: false,
        signedIn: true,
        plus: "active",
        returnTo: "/scan?resume=1",
        hasDraft: null,
      }).type,
      "wait"
    );
    assert.equal(
      planPlusHandoff({
        authLoading: false,
        signedIn: true,
        plus: "unconfirmed",
        returnTo: "/scan?resume=1",
        hasDraft: true,
      }).type,
      "stay"
    );
    assert.equal(
      planPlusHandoff({
        authLoading: false,
        signedIn: true,
        plus: "active",
        returnTo: "//evil.example",
        hasDraft: true,
      }).type,
      "profile"
    );
    assert.equal(
      planPlusHandoff({
        authLoading: false,
        signedIn: true,
        plus: "active",
        returnTo: "/scan?resume=1",
        hasDraft: false,
      }).type,
      "profile"
    );
    assert.equal(
      planPlusHandoff({
        authLoading: false,
        signedIn: false,
        plus: "idle",
        returnTo: null,
        hasDraft: false,
      }).type,
      "stay"
    );
    assert.equal(
      planPlusHandoff({
        authLoading: false,
        signedIn: true,
        plus: "idle",
        returnTo: null,
        hasDraft: false,
      }).type,
      "profile"
    );
  });

  it("wires scan checkout, success, and resume without quoting scan caps", () => {
    const panel = source("src/components/scan-limit-panel.tsx");
    const scan = source("src/app/(app)/scan/scan-content.tsx");
    const success = source("src/app/plus/success/page.tsx");
    const hook = source("src/hooks/use-forma-plus-checkout.ts");
    const route = source("src/app/api/stripe/checkout/route.ts");

    assert.match(panel, /saveUpgradeScanFromLimit/);
    assert.match(panel, /SCAN_UPGRADE_RESUME_PATH/);
    assert.match(hook, /checkoutRequestInit/);
    assert.match(route, /stripeSuccessUrl/);
    assert.match(route, /stripeCancelUrl/);
    assert.match(scan, /runScanResume/);
    assert.match(scan, /scanInFlight/);
    assert.match(success, /planPlusHandoff/);
    assert.match(success, /See your verdict/);
    assert.equal(success.includes("/api/stripe/checkout"), false);

    for (const file of [panel, scan, success]) {
      assert.equal(file.includes("300"), false);
      assert.equal(/8\s+free\s+scans/i.test(file), false);
      assert.equal(/8\s+scans/i.test(file), false);
    }
    for (const notice of [CHECKOUT_CANCELED_NOTICE, EXPIRED_SCAN_NOTICE, ALREADY_RESUMED_NOTICE, SCREENSHOT_AGAIN_NOTICE]) {
      assert.equal(notice.includes("300"), false);
      assert.equal(/\b8\b/.test(notice), false);
    }
  });
});
