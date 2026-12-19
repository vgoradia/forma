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
  | {
      type: "restore";
      draft: ScanDraft | null;
      href: string;
      notice: string | null;
      /** Cancel returns the draft to the form and then deletes the saved copy. */
      releaseDraft?: boolean;
    }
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

function appendDraftIntent(formData: FormData, draft: ScanDraft): void {
  if (draft.intent === "return_check") formData.append("intent", "return_check");
}

export function submissionFromDraft(draft: ScanDraft): ScanDraftSubmission | null {
  if (draft.mode === "link") {
    const url = draft.link.trim();
    if (!url) return null;
    const formData = new FormData();
    formData.append("url", url);
    appendDraftIntent(formData, draft);
    return { formData };
  }
  if (draft.mode === "search") {
    const query = draft.query.trim();
    if (!query) return null;
    const formData = new FormData();
    formData.append("query", query);
    appendDraftIntent(formData, draft);
    return { formData };
  }
  if (!draft.imageDataUrl) return null;
  const file = fileFromDraftImage(draft.imageDataUrl, draft.imageName);
  if (!file || imageExceedsUploadLimit(file.size)) return null;
  const formData = new FormData();
  formData.append("image", file, file.name);
  appendDraftIntent(formData, draft);
  return { formData, imagePreview: draft.imageDataUrl };
}

type ResumeInput = {
  resume: boolean;
  canceled: boolean;
  planLoading: boolean;
  isPlus: boolean;
  peek: () => Promise<ScanDraft | null>;
  claims?: ResumeClaims;
};

/**
 * Decide what /scan should do. This only reads the draft.
 * Deleting it happens in commitScanResume, after the page is still mounted.
 */
export async function planScanResume(input: ResumeInput): Promise<ScanResumePlan> {
  const claims = input.claims ?? moduleClaims;
  if (!input.resume && !input.canceled) return { type: "idle" };

  if (input.canceled) {
    const draft = await input.peek();
    return {
      type: "restore",
      draft,
      href: "/scan",
      notice: draft ? CHECKOUT_CANCELED_NOTICE : null,
      releaseDraft: true,
    };
  }

  if (input.planLoading) return { type: "wait" };

  if (!input.isPlus) {
    if (claims.free) return { type: "idle" };
    claims.free = true;
    const draft = await input.peek();
    return { type: "restore", draft, href: "/scan", notice: null };
  }

  const draft = await input.peek();
  if (!draft) return { type: "missing", href: "/scan", notice: EXPIRED_SCAN_NOTICE };
  const submission = submissionFromDraft(draft);
  if (!submission) {
    return {
      type: "restore",
      draft,
      href: "/scan",
      notice: SCREENSHOT_AGAIN_NOTICE,
    };
  }
  return { type: "submit", draft, submission };
}

/**
 * Delete the saved draft only when this effect is still the active one and the
 * page is mounted. If a re-render cancels the effect after that delete has
 * started, the submit still runs while the page is mounted so the scan is not lost.
 */
export async function commitScanResume(input: {
  action: ScanResumePlan;
  isActive: () => boolean;
  isMounted: () => boolean;
  consume: () => Promise<ConsumeResult>;
  clear: () => Promise<void>;
  claims?: ResumeClaims;
}): Promise<ScanResumePlan> {
  const claims = input.claims ?? moduleClaims;
  const { action } = input;

  if (action.type === "wait" || action.type === "idle") return action;

  const needsDelete =
    action.type === "submit" || (action.type === "restore" && action.notice === SCREENSHOT_AGAIN_NOTICE);

  if (needsDelete) {
    if (!input.isMounted() || !input.isActive()) return { type: "idle" };
    if (claims.resume) return { type: "idle" };
    claims.resume = true;
    const consumed = await input.consume();
    if (!input.isMounted()) return { type: "idle" };

    if (action.type === "restore") return action;

    if (consumed.status === "ready") {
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

    if (!input.isActive()) return { type: "idle" };
    if (consumed.status === "in-flight") {
      return { type: "missing", href: "/scan", notice: ALREADY_RESUMED_NOTICE };
    }
    return { type: "missing", href: "/scan", notice: EXPIRED_SCAN_NOTICE };
  }

  if (action.type === "restore" && action.releaseDraft) {
    if (!input.isMounted() || !input.isActive()) return { type: "idle" };
    if (claims.cancel) return { type: "idle" };
    claims.cancel = true;
    await input.clear();
    if (!input.isMounted()) return { type: "idle" };
    return action;
  }

  if (!input.isMounted() || !input.isActive()) return { type: "idle" };
  return action;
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
