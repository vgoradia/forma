import { fileFromDraftImage, type ScanDraft } from "@/lib/scan-draft";
import { imageExceedsUploadLimit } from "@/lib/scan-errors";
import { checkoutReturnPath } from "@/lib/checkout-return";
import {
  upgradeScanPersistence,
  type ConsumeResult,
} from "@/lib/scan-upgrade-draft";

export const CHECKOUT_CANCELED_NOTICE = "Checkout canceled. Your scan is still here.";
export const EXPIRED_SCAN_NOTICE =
  "That saved scan expired. Add a screenshot, link, or description to get a verdict.";
export const ALREADY_RESUMED_NOTICE = "That scan was already started. Refreshing won't run it again.";
export const SCREENSHOT_AGAIN_NOTICE = "Add the screenshot again to get your verdict.";

export type ScanDraftSubmission = {
  formData: FormData;
  imagePreview?: string;
};

export type ResumeClaims = {
  resume: boolean;
  cancel: boolean;
  free: boolean;
};

export type ScanResumePlan =
  | { type: "wait" }
  | { type: "idle" }
  | { type: "restore"; draft: ScanDraft | null; href: string; notice: string | null }
  | { type: "submit"; draft: ScanDraft; submission: ScanDraftSubmission }
  | { type: "missing"; href: string; notice: string };

export type PlusActivation = "idle" | "checking" | "active" | "unconfirmed";

export type PlusHandoff =
  | { type: "wait" }
  | { type: "resume"; href: string }
  | { type: "profile" }
  | { type: "stay" };

const moduleClaims: ResumeClaims = { resume: false, cancel: false, free: false };

export function resetScanResumeClaimsForTests(): void {
  moduleClaims.resume = false;
  moduleClaims.cancel = false;
  moduleClaims.free = false;
  inflight = null;
}

/** A new upgrade from the limit panel may resume again in this tab. */
export function allowAnotherScanResume(): void {
  moduleClaims.resume = false;
  moduleClaims.free = false;
}

export function submissionFromDraft(draft: ScanDraft): ScanDraftSubmission | null {
  if (draft.mode === "link") {
    const url = draft.link.trim();
    if (!url) return null;
    const formData = new FormData();
    formData.append("url", url);
    return { formData };
  }
  if (draft.mode === "search") {
    const query = draft.query.trim();
    if (!query) return null;
    const formData = new FormData();
    formData.append("query", query);
    return { formData };
  }
  if (!draft.imageDataUrl) return null;
  const file = fileFromDraftImage(draft.imageDataUrl, draft.imageName);
  if (!file || imageExceedsUploadLimit(file.size)) return null;
  const formData = new FormData();
  formData.append("image", file, file.name);
  return { formData, imagePreview: draft.imageDataUrl };
}

type ResumeInput = {
  resume: boolean;
  canceled: boolean;
  planLoading: boolean;
  isPlus: boolean;
  peek: () => Promise<ScanDraft | null>;
  consume: () => Promise<ConsumeResult>;
  clear: () => Promise<void>;
  claims?: ResumeClaims;
};

/**
 * Decide what /scan should do with a saved upgrade draft.
 * A free plan never submits, so a late Plus confirmation can still run once
 * without a redirect loop. Cancel restores the form and clears the draft.
 */
export async function planScanResume(input: ResumeInput): Promise<ScanResumePlan> {
  const claims = input.claims ?? moduleClaims;
  if (!input.resume && !input.canceled) return { type: "idle" };

  if (input.canceled) {
    if (claims.cancel) return { type: "idle" };
    claims.cancel = true;
    const draft = await input.peek();
    await input.clear();
    return {
      type: "restore",
      draft,
      href: "/scan",
      notice: draft ? CHECKOUT_CANCELED_NOTICE : null,
    };
  }

  if (input.planLoading) return { type: "wait" };

  if (!input.isPlus) {
    if (claims.free) return { type: "idle" };
    claims.free = true;
    const draft = await input.peek();
    return { type: "restore", draft, href: "/scan", notice: null };
  }

  if (claims.resume) return { type: "idle" };
  claims.resume = true;
  const consumed = await input.consume();
  if (consumed.status === "in-flight") {
    return { type: "missing", href: "/scan", notice: ALREADY_RESUMED_NOTICE };
  }
  if (consumed.status !== "ready") {
    return { type: "missing", href: "/scan", notice: EXPIRED_SCAN_NOTICE };
  }
  const submission = submissionFromDraft(consumed.draft);
  if (!submission) {
    return {
      type: "restore",
      draft: consumed.draft,
      href: "/scan",
      notice: SCREENSHOT_AGAIN_NOTICE,
    };
  }
  return { type: "submit", draft: consumed.draft, submission };
}

let inflight: { key: string; promise: Promise<ScanResumePlan> } | null = null;

/**
 * Share one in-flight plan across a re-render. Plan loading flips while a
 * canceled checkout is restoring; a second call must join that work instead of
 * seeing the claim and doing nothing.
 */
export function runScanResume(input: ResumeInput): Promise<ScanResumePlan> {
  if (!input.resume && !input.canceled) return planScanResume(input);
  if (input.resume && !input.canceled && input.planLoading) return planScanResume(input);

  const key = input.canceled ? "cancel" : `resume|${input.isPlus ? 1 : 0}`;
  if (inflight?.key === key) return inflight.promise;
  const promise = planScanResume(input).finally(() => {
    if (inflight?.promise === promise) inflight = null;
  });
  inflight = { key, promise };
  return promise;
}

export async function saveUpgradeScanFromLimit(draft: ScanDraft | null): Promise<void> {
  allowAnotherScanResume();
  await upgradeScanPersistence().save(draft);
}

export function planPlusHandoff(input: {
  authLoading: boolean;
  signedIn: boolean;
  plus: PlusActivation;
  returnTo: string | null;
  hasDraft: boolean | null;
}): PlusHandoff {
  if (input.authLoading) return { type: "wait" };
  const href = checkoutReturnPath(input.returnTo);
  if (!href) return input.signedIn ? { type: "profile" } : { type: "stay" };
  if (!input.signedIn) return { type: "stay" };
  if (input.plus === "checking" || input.plus === "idle" || input.hasDraft === null) {
    return { type: "wait" };
  }
  if (input.plus !== "active") return { type: "stay" };
  if (!input.hasDraft) return { type: "profile" };
  return { type: "resume", href };
}
