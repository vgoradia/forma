import { FORMA_PLUS_PERKS } from "@/lib/plus-perks";
import { GUEST_SCANS_PER_MONTH } from "@/lib/scan-quota";

/**
 * Public pricing language. Do not cite the signed-in free cap or the Plus fair-use ceiling.
 * Guest scans use the real guest constant. Plus benefits are only what the product delivers.
 */

export const FREE_PLAN_NAME = "Free";

export const FREE_PLAN_PRICE = "$0";

export function freePlanLead(): string {
  return `${GUEST_SCANS_PER_MONTH} free scans a month as a guest. Sign in with Google for more free scans.`;
}

export const FREE_PLAN_POINTS = [
  "No sign-up to start",
  "Prices, dupes, and a buy / wait / skip verdict",
] as const;

export const PLUS_PLAN_NAME = "Forma Plus";

export const PLUS_PLAN_CARD = `For when ${GUEST_SCANS_PER_MONTH} free scans a month isn't enough.`;

export const PLUS_PLAN_POINTS = FORMA_PLUS_PERKS;

export const PLUS_RENEWAL = "Renews monthly. Cancel anytime in Profile.";

export const PRIMARY_SCAN_CTA = "Start a free scan";

export const SECONDARY_UPGRADE_CTA = "Upgrade to Forma Plus";

export function pricingIntro(): string {
  return `Start free with ${GUEST_SCANS_PER_MONTH} guest scans a month. Sign in with Google to get more free scans. Go Plus when you want unlimited scans.`;
}

export function pricingMetaDescription(plusPrice: string): string {
  return `${freePlanLead()} Forma Plus (${plusPrice}) is unlimited scans with generous fair-use. Cancel anytime.`;
}

export const PRICING_NOTES = [
  "A free scan does not ask for a credit card.",
  "Forma Plus renews monthly until you cancel. You can cancel anytime in Profile.",
  "Stripe handles checkout. Forma does not store your card number.",
] as const;

/** Numeric amount for structured data. Display copy keeps the full price label. */
export function formaPlusOfferAmount(label: string): string | null {
  const match = label.match(/(\d+(?:\.\d{1,2})?)/);
  return match?.[1] ?? null;
}

export const PRICING_EXAMPLES_HEADING = "See what Forma catches";

export const PRICING_EXAMPLES_INTRO =
  "Three reviewed Forma guides: a Buy, a Wait, and a Skip. Prices on those cards are estimates.";

export const PLAN_COMPARISON_HEADING = "Guest, free account, or Forma Plus";

export const PLAN_COMPARISON_INTRO =
  "Prices, secondhand options, dupes, and saved verdicts are on free scans too. Plus lifts the monthly scan cap.";

export const PLAN_COMPARISON_COLUMNS = [
  { id: "guest", label: "Guest" },
  { id: "free", label: "Free account" },
  { id: "plus", label: "Forma Plus" },
] as const;

export function planComparisonRows() {
  return [
    {
      feature: "Monthly scans",
      guest: `${GUEST_SCANS_PER_MONTH} guest scans`,
      free: "More free scans with Google",
      plus: "Unlimited scans (generous fair use)",
    },
    {
      feature: "Save verdicts & referral link",
      guest: "Verdicts stay on this device",
      free: "Saved to your account, plus a personal referral link",
      plus: "Saved to your account, plus a personal referral link",
    },
    {
      feature: "Keep or Return check",
      guest: "Included",
      free: "Included",
      plus: "Included",
    },
    {
      feature: "Prices, secondhand, and dupes",
      guest: "Included on every verdict",
      free: "Included on every verdict",
      plus: "Included on every verdict",
    },
    {
      feature: "Cancel anytime",
      guest: "No subscription",
      free: "No subscription",
      plus: "Cancel anytime from Profile",
    },
  ] as const;
}

export const RETURNS_SEASON_EYEBROW = "Holiday returns";

export const RETURNS_SEASON_TITLE = "Already bought it?";

export const RETURNS_SEASON_BODY =
  "Scan a gift or a recent buy for a Keep, Return, or Exchange call, with estimated prices and dupes.";

export const RETURNS_SEASON_CTA = "Already bought it? Try Keep or Return";

export const RETURNS_SEASON_HREF = "/keep-or-return";

export const PRICING_FAQ_HEADING = "Questions before you upgrade";

export function pricingFaqs() {
  return [
    {
      question: "Is Forma really free to try?",
      answer: `Yes. You can start with ${GUEST_SCANS_PER_MONTH} free scans a month as a guest, and a free scan does not ask for a credit card. Sign in with Google for more free scans.`,
    },
    {
      question: "Why sign in with Google?",
      answer:
        "Google sign-in creates your account, gives you more free scans, saves verdicts to your account, and unlocks your personal referral link. Guests can still scan without an account.",
    },
    {
      question: "Are prices exact?",
      answer:
        "No. Forma labels prices as estimates. Estimate, not a live retailer price. Confirm it on the store site before you buy.",
    },
    {
      question: "What is Keep or Return mode?",
      answer:
        "Already bought it or opened it as a gift? Keep or Return scans the item for a Keep, Return, or Exchange call with estimated prices, dupes, and review signal.",
    },
    {
      question: "Can I cancel Forma Plus anytime?",
      answer:
        "Yes. Forma Plus renews monthly until you cancel. You can cancel anytime in Profile. Stripe handles checkout. Forma does not store your card number.",
    },
  ] as const;
}
