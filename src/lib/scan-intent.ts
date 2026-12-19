import type {
  ProductAnalysis,
  ReturnRecommendation,
  ScanIntent,
  VerdictRecommendation,
} from "./types";

export const DEFAULT_SCAN_INTENT: ScanIntent = "buy_check";

const SCAN_INTENTS = new Set<ScanIntent>(["buy_check", "return_check"]);

const BUY_RECOMMENDATIONS = new Set<VerdictRecommendation>([
  "buy",
  "wait",
  "skip",
  "consider-alternatives",
]);

const RETURN_RECOMMENDATIONS = new Set<VerdictRecommendation>(["keep", "return", "exchange"]);

const BUY_TO_RETURN: Record<string, ReturnRecommendation> = {
  buy: "keep",
  wait: "exchange",
  skip: "return",
  "consider-alternatives": "exchange",
};

const RETURN_TO_BUY: Record<string, VerdictRecommendation> = {
  keep: "buy",
  return: "skip",
  exchange: "consider-alternatives",
};

/** Accept only the two scan intents. Anything else becomes buy_check. */
export function parseScanIntent(value: unknown): ScanIntent {
  if (typeof value !== "string") return DEFAULT_SCAN_INTENT;
  const normalized = value.trim().toLowerCase();
  if (normalized === "return" || normalized === "return_check") return "return_check";
  if (SCAN_INTENTS.has(normalized as ScanIntent)) return normalized as ScanIntent;
  return DEFAULT_SCAN_INTENT;
}

export function isScanIntent(value: unknown): value is ScanIntent {
  return typeof value === "string" && SCAN_INTENTS.has(value as ScanIntent);
}

/**
 * `/scan?mode=return` and `/scan?intent=return_check` both open keep-or-return.
 * `mode=upload|link|search` stays the input method and does not change intent.
 */
export function scanIntentFromSearch(
  mode: string | null | undefined,
  intent: string | null | undefined
): ScanIntent | null {
  if (typeof intent === "string" && intent.trim()) {
    const parsed = parseScanIntent(intent);
    if (intent.trim().toLowerCase() === "return_check" || intent.trim().toLowerCase() === "buy_check") {
      return parsed;
    }
    if (intent.trim().toLowerCase() === "return") return "return_check";
    return null;
  }
  if (typeof mode === "string" && mode.trim().toLowerCase() === "return") return "return_check";
  return null;
}

export function resolveAnalysisIntent(
  analysis:
    | {
        intent?: ScanIntent;
        verdict?: { recommendation?: unknown };
      }
    | null
    | undefined
): ScanIntent {
  if (analysis?.intent === "return_check") return "return_check";
  const recommendation = analysis?.verdict?.recommendation;
  if (typeof recommendation === "string" && RETURN_RECOMMENDATIONS.has(recommendation as VerdictRecommendation)) {
    return "return_check";
  }
  return DEFAULT_SCAN_INTENT;
}

export function isReturnRecommendation(value: unknown): value is ReturnRecommendation {
  return typeof value === "string" && RETURN_RECOMMENDATIONS.has(value as VerdictRecommendation);
}

export function normalizeRecommendation(
  value: unknown,
  intent: ScanIntent
): VerdictRecommendation {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (intent === "return_check") {
    if (RETURN_RECOMMENDATIONS.has(raw as VerdictRecommendation)) {
      return raw as ReturnRecommendation;
    }
    return BUY_TO_RETURN[raw] ?? "keep";
  }
  if (BUY_RECOMMENDATIONS.has(raw as VerdictRecommendation)) {
    return raw as VerdictRecommendation;
  }
  return RETURN_TO_BUY[raw] ?? "buy";
}

const RETURN_HEADLINE: Record<ReturnRecommendation, string> = {
  keep: "Worth keeping if the current price and quality still look right",
  return: "Value or quality issues make returning this the better call",
  exchange: "A better size, color, or dupe makes exchange the practical next step",
};

const RETURN_REASONING: Record<ReturnRecommendation, string> = {
  keep: "Current retail, quality, and review signal still support holding onto this piece.",
  return: "Price, quality, or review issues make sending it back the clearer call.",
  exchange: "A closer dupe or a different size or color is a better next step than keeping this as-is.",
};

export function applyScanIntent(analysis: ProductAnalysis, intent: ScanIntent): ProductAnalysis {
  const original = analysis.verdict?.recommendation;
  const recommendation = normalizeRecommendation(original, intent);
  const next: ProductAnalysis = {
    ...analysis,
    intent,
    verdict: {
      ...analysis.verdict,
      recommendation,
    },
  };

  if (intent !== "return_check") return next;

  const mappedFromBuyCheck =
    original === "buy" || original === "wait" || original === "skip" || original === "consider-alternatives";
  if (!mappedFromBuyCheck || !isReturnRecommendation(recommendation)) {
    return {
      ...next,
      verdict: {
        ...next.verdict,
        headline: rewriteBuyCopyForReturn(analysis.verdict?.headline ?? "", recommendation),
        reasoning: rewriteBuyCopyForReturn(analysis.verdict?.reasoning ?? "", recommendation),
      },
    };
  }

  return {
    ...next,
    verdict: {
      ...next.verdict,
      headline: RETURN_HEADLINE[recommendation],
      reasoning: RETURN_REASONING[recommendation],
    },
  };
}

function rewriteBuyCopyForReturn(text: string, recommendation: VerdictRecommendation): string {
  if (!text) return text;
  if (recommendation === "keep") {
    return text
      .replace(/\bworth buying\b/gi, "worth keeping")
      .replace(/\bshould buy\b/gi, "should keep")
      .replace(/\bbuy it\b/gi, "keep it");
  }
  if (recommendation === "return") {
    return text.replace(/\bskip(?:ping)? it\b/gi, "return it");
  }
  return text;
}

export function scanIntentQueryValue(intent: ScanIntent | undefined): string | null {
  return intent === "return_check" ? "return_check" : null;
}

/** URL params win. Otherwise restore a saved draft intent on a plain /scan visit. */
export function restoreScanIntent(urlIntent: ScanIntent | null, draftIntent: unknown): ScanIntent {
  if (urlIntent) return urlIntent;
  return isScanIntent(draftIntent) ? draftIntent : DEFAULT_SCAN_INTENT;
}
