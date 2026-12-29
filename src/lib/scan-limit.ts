import { safeSameOriginPath } from "@/lib/plus-checkout";
import { containsLeakedErrorText } from "@/lib/scan-errors";
import {
  FAIR_USE_LIMIT_MESSAGE,
  FREE_LIMIT_MESSAGE,
  GUEST_LIMIT_MESSAGE,
} from "@/lib/scan-quota";

export const GUEST_SIGN_IN_LABEL = "Sign in with Google for more free scans";

export const GUEST_SIGN_IN_LEAD =
  "Sign in with Google or email to keep scanning. A free account gives you:";

export const GUEST_SIGN_IN_BENEFITS = [
  "More free scans this month",
  "Verdicts saved to your account",
  "A personal referral link",
] as const;

export type ScanLimitKind = "guest" | "free" | "fair_use";

export type QuotaPreview = {
  audience: "guest" | "free";
  remaining: number;
};

const PREVIEW_VALUES: Record<string, QuotaPreview> = {
  "guest-0": { audience: "guest", remaining: 0 },
  "guest-1": { audience: "guest", remaining: 1 },
  "guest-2": { audience: "guest", remaining: 2 },
  "free-0": { audience: "free", remaining: 0 },
  "free-1": { audience: "free", remaining: 1 },
  "free-2": { audience: "free", remaining: 2 },
};

/**
 * Display-only states for preview and local screenshots.
 * Production ignores the param. It never changes the server reservation.
 */
export function quotaPreviewFromSearch(
  raw: string | string[] | undefined,
  vercelEnv: string | undefined
): QuotaPreview | null {
  if (vercelEnv === "production") return null;
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  return PREVIEW_VALUES[value] ?? null;
}

export type AnalyzeFailure = {
  code?: string;
  message?: string;
};

export function readAnalyzeFailure(payload: unknown): AnalyzeFailure {
  if (!payload || typeof payload !== "object") return {};
  const record = payload as Record<string, unknown>;
  const code = typeof record.code === "string" ? record.code : undefined;
  const message =
    typeof record.error === "string"
      ? record.error
      : typeof record.message === "string"
        ? record.message
        : undefined;
  return { code, message };
}

export function limitKindFromFailure(status: number, failure: AnalyzeFailure): ScanLimitKind | null {
  const code = failure.code ?? "";
  const message = failure.message ?? "";
  if (code === "guest_limit_reached" || message.includes("guest_limit_reached")) return "guest";
  if (code === "fair_use_limit_reached" || message.includes("fair_use_limit_reached")) return "fair_use";
  if (code === "scan_limit_reached" || message.includes("scan_limit_reached")) return "free";
  if (/guest scans/i.test(message) && status === 402) return "guest";
  if (/fair-use limit/i.test(message)) return "fair_use";
  if (status === 402) return "free";
  return null;
}

const GENERIC_ANALYZE_ERROR = "Something went wrong. Please try again.";

/** Human copy only. Never surface a raw code, JSON blob, or HTML error page. */
export function friendlyAnalyzeError(failure: AnalyzeFailure): string {
  const kind = limitKindFromFailure(0, failure);
  if (kind === "guest") return GUEST_LIMIT_MESSAGE;
  if (kind === "free") return FREE_LIMIT_MESSAGE;
  if (kind === "fair_use") return FAIR_USE_LIMIT_MESSAGE;

  const message = failure.message?.trim() ?? "";
  if (!message || message.length > 240) return GENERIC_ANALYZE_ERROR;
  if (message.startsWith("{") || message.startsWith("[")) return GENERIC_ANALYZE_ERROR;
  if (/<\/?[a-z][\s\S]*>/i.test(message)) return GENERIC_ANALYZE_ERROR;
  if (/^[a-z0-9_]+$/.test(message) && message.includes("_")) return GENERIC_ANALYZE_ERROR;
  if (containsLeakedErrorText(message)) return GENERIC_ANALYZE_ERROR;
  if (/\b8\b/.test(message)) return GENERIC_ANALYZE_ERROR;
  return message;
}

const UNSAFE_RETURN = /[\u0000-\u001F\u007F\\]/g;

export type ScanReturnDraft = {
  mode: "upload" | "link" | "search";
  link?: string;
  query?: string;
  intent?: "buy_check" | "return_check";
};

/** Same-origin /scan path so Google sign-in can restore text if storage is cleared. */
export function scanReturnPath(draft: ScanReturnDraft | null | undefined): string {
  if (!draft) return "/scan";
  const params = new URLSearchParams();
  params.set("mode", draft.mode);
  if (draft.mode === "search" && draft.query?.trim()) {
    params.set("q", draft.query.replace(UNSAFE_RETURN, " ").trim().slice(0, 500));
  }
  if (draft.mode === "link" && draft.link?.trim()) {
    params.set("url", draft.link.replace(UNSAFE_RETURN, "").trim().slice(0, 800));
  }
  if (draft.intent === "return_check") {
    params.set("intent", "return_check");
  }
  return safeSameOriginPath(`/scan?${params.toString()}`, "/scan");
}

export function visibleLimitKind(input: {
  isPlus: boolean;
  planLoading: boolean;
  quotaLoading: boolean;
  isGuest: boolean;
  remaining: number;
  serverLimit: ScanLimitKind | null;
  preview: QuotaPreview | null;
}): ScanLimitKind | null {
  if (input.serverLimit === "fair_use") return "fair_use";
  if (input.isPlus && !input.planLoading) return null;

  if (input.serverLimit === "guest" && !input.preview && !input.isGuest && !input.quotaLoading) {
    return input.remaining <= 0 ? "free" : null;
  }
  if (input.serverLimit === "guest" || input.serverLimit === "free") return input.serverLimit;

  if (input.preview) {
    if (input.preview.remaining > 0) return null;
    return input.preview.audience === "guest" ? "guest" : "free";
  }

  if (input.quotaLoading || input.planLoading) return null;
  if (input.remaining > 0) return null;
  return input.isGuest ? "guest" : "free";
}
