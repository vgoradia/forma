import { KEEP_OR_RETURN_DESCRIPTION } from "@/lib/keep-or-return";
import { freePlanLead, PLUS_PLAN_NAME, pricingIntro, pricingMetaDescription } from "@/lib/pricing-copy";
import { GUEST_SCANS_PER_MONTH } from "@/lib/scan-quota";
import { absoluteUrl, HOME_DESCRIPTION } from "@/lib/seo";
import {
  DUPES_INDEX_DESCRIPTION,
  formatCheckedOn,
  publishedGuides,
  SEO_PRICE_NOTE,
  seoPageHeading,
  seoPagePath,
  seoPageTitle,
  seoPages,
  WORTH_IT_INDEX_DESCRIPTION,
  type SeoPageEntry,
  type SeoSource,
} from "@/lib/seo-pages";
import { getFormaPlusPriceLabel } from "@/lib/stripe/public-config";
import { formatPrice } from "@/lib/utils";

export const LLMS_TXT_CONTENT_TYPE = "text/plain; charset=utf-8";
export const LLMS_TXT_CACHE_CONTROL = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400";

const LLMS_SUMMARY =
  "Forma is an AI shopping copilot. Scan a screenshot or product link for estimated prices, dupe alternatives, and a buy, wait, or skip verdict before checkout. Keep or Return checks something you already bought or received as a gift.";

type LlmsPage = {
  path: string;
  title: string;
  description: string;
};

const CORE_PAGES: readonly LlmsPage[] = [
  { path: "/", title: "Home", description: HOME_DESCRIPTION },
  {
    path: "/scan",
    title: "Scan a find",
    description:
      "Upload a screenshot, paste a product link, or describe a piece. Get prices, dupes, and a buy, wait, or skip verdict — or check whether to keep, return, or exchange something you already have.",
  },
  { path: "/keep-or-return", title: "Keep or return?", description: KEEP_OR_RETURN_DESCRIPTION },
  {
    path: "/pricing",
    title: "Pricing",
    description: pricingMetaDescription(getFormaPlusPriceLabel()),
  },
  { path: "/worth-it", title: "Is it worth it?", description: WORTH_IT_INDEX_DESCRIPTION },
  { path: "/dupes", title: "Dupes", description: DUPES_INDEX_DESCRIPTION },
  {
    path: "/about",
    title: "About Forma",
    description:
      "Forma is the buy-or-skip button for viral fashion. Scan a find, get prices and dupes, and a clear buy / wait / skip verdict.",
  },
  {
    path: "/analysis/demo",
    title: "Sample verdict",
    description: "See a sample Forma verdict with prices, dupes, and a buy, wait, or skip call before you checkout.",
  },
  { path: "/privacy", title: "Privacy Policy", description: "How Forma handles your data." },
  { path: "/terms", title: "Terms of Service", description: "Terms for using Forma." },
  {
    path: "/affiliate-disclosure",
    title: "Affiliate disclosure",
    description: "How Forma earns from retailer links, and what a commission does not change.",
  },
];

export function llmsTextResponse(body: string): Response {
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": LLMS_TXT_CONTENT_TYPE,
      "Cache-Control": LLMS_TXT_CACHE_CONTROL,
    },
  });
}

function markdownLink(title: string, path: string, description: string): string {
  return `- [${title}](${absoluteUrl(path)}): ${description}`;
}

function estimatedPriceLabel(low: number, high: number): string {
  if (low === high) return `Est. ${formatPrice(low)}`;
  return `Est. ${formatPrice(low)}–${formatPrice(high)}`;
}

function sourceLines(sources: readonly SeoSource[]): string[] {
  return sources.map((source) => `  - ${source.retailer}: ${source.url}`);
}

function guideListItem(entry: SeoPageEntry): string {
  return markdownLink(
    seoPageHeading(entry),
    seoPagePath(entry),
    `${entry.verdict} on a ${entry.itemName}. ${entry.category}. ${estimatedPriceLabel(entry.priceEstimate.low, entry.priceEstimate.high)}, checked ${formatCheckedOn(entry.priceEstimate.checkedOn)}.`
  );
}

function pricingLines(): string[] {
  const plusPrice = getFormaPlusPriceLabel();
  return [
    "## Pricing",
    "",
    pricingIntro(),
    "",
    `- Guest: ${GUEST_SCANS_PER_MONTH} scans per month. ${freePlanLead()}`,
    `- Signed-in free: Sign in with Google or email for more free scans.`,
    `- ${PLUS_PLAN_NAME}: ${plusPrice} for unlimited scans with generous fair use. Cancel anytime.`,
    "",
  ];
}

function publishedGuideSections(pages: readonly SeoPageEntry[]): string[] {
  const worthIt = publishedGuides("worth-it", pages);
  const dupes = publishedGuides("dupes", pages);
  const lines: string[] = [];

  lines.push("## Worth-it guides", "");
  if (worthIt.length === 0) {
    lines.push("No worth-it guides are published yet.", "");
  } else {
    lines.push(...worthIt.map(guideListItem), "");
  }

  lines.push("## Dupes guides", "");
  if (dupes.length === 0) {
    lines.push("No dupes guides are published yet.", "");
  } else {
    lines.push(...dupes.map(guideListItem), "");
  }

  return lines;
}

function fullGuideBlock(entry: SeoPageEntry): string[] {
  const lines = [
    `### ${seoPageHeading(entry)}`,
    "",
    `- Title: ${seoPageTitle(entry)}`,
    `- URL: ${absoluteUrl(seoPagePath(entry))}`,
    `- Category: ${entry.category}`,
    `- Verdict: ${entry.verdict}`,
    `- Reasoning: ${entry.reasoning}`,
    `- Estimated price: ${estimatedPriceLabel(entry.priceEstimate.low, entry.priceEstimate.high)}`,
    `- Checked on: ${entry.priceEstimate.checkedOn}`,
    `- Sources:`,
    ...sourceLines(entry.priceEstimate.sources),
  ];

  if (entry.dupes.length > 0) {
    lines.push("- Dupes:");
    for (const dupe of entry.dupes) {
      lines.push(`  - ${dupe.name}: ${estimatedPriceLabel(dupe.estimatedPrice, dupe.estimatedPrice)}`);
      if (dupe.sources.length > 0) {
        lines.push(...sourceLines(dupe.sources).map((line) => `  ${line}`));
      }
    }
  }

  lines.push("");
  return lines;
}

/** Concise llms.txt index of public pages and published guides. */
export function buildLlmsTxt(pages: readonly SeoPageEntry[] = seoPages): string {
  return [
    "# Forma",
    "",
    `> ${LLMS_SUMMARY}`,
    "",
    "Prices on Forma guides are estimates, not live retailer prices. Confirm the price on the store site before you buy.",
    "",
    "## Pages",
    "",
    ...CORE_PAGES.map((page) => markdownLink(page.title, page.path, page.description)),
    "",
    ...pricingLines(),
    ...publishedGuideSections(pages),
    "## Optional",
    "",
    markdownLink("Full Forma summary", "/llms-full.txt", "Published guide details generated from the same reviewed content."),
    "",
  ].join("\n");
}

/** Longer llms-full.txt with per-guide fields copied from published JSON. */
export function buildLlmsFullTxt(pages: readonly SeoPageEntry[] = seoPages): string {
  const worthIt = publishedGuides("worth-it", pages);
  const dupes = publishedGuides("dupes", pages);

  return [
    "# Forma",
    "",
    `> ${LLMS_SUMMARY}`,
    "",
    SEO_PRICE_NOTE,
    "",
    "## Product",
    "",
    HOME_DESCRIPTION,
    "",
    KEEP_OR_RETURN_DESCRIPTION,
    "",
    ...CORE_PAGES.map((page) => markdownLink(page.title, page.path, page.description)),
    "",
    ...pricingLines(),
    "## Worth-it guides",
    "",
    ...(worthIt.length === 0 ? ["No worth-it guides are published yet.", ""] : worthIt.flatMap(fullGuideBlock)),
    "## Dupes guides",
    "",
    ...(dupes.length === 0 ? ["No dupes guides are published yet.", ""] : dupes.flatMap(fullGuideBlock)),
  ].join("\n");
}
