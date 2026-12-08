import { GUEST_SCANS_PER_MONTH } from "@/lib/scan-quota";
import { FORMA_PLUS_PERKS } from "@/lib/plus-perks";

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
