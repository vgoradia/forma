/** Shown wherever a model-written review blurb could be read as a retailer rating. */
export const AI_REVIEW_NOTE =
  "AI summary of review signal. Not a verified retailer rating or review count.";

export interface PublicReviewSignal {
  heading: "AI review summary";
  note: string;
  summary: string;
  pros: string[];
  cons: string[];
}

/**
 * Qualitative review signal only. Star ratings and "from N reviews" counts
 * are model-written and must not be presented as a verified rating.
 */
export function publicReviewSignal(review: {
  summary?: string | null;
  pros?: readonly string[] | null;
  cons?: readonly string[] | null;
  overallRating?: number | null;
  totalReviews?: number | null;
}): PublicReviewSignal {
  const lines = (values: readonly string[] | null | undefined) =>
    (values ?? []).map((item) => item.trim()).filter(Boolean);

  return {
    heading: "AI review summary",
    note: AI_REVIEW_NOTE,
    summary: review.summary?.trim() ?? "",
    pros: lines(review.pros),
    cons: lines(review.cons),
  };
}
