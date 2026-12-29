import type { Metadata } from "next";
import { KEEP_OR_RETURN_PATH, KEEP_OR_RETURN_SCAN_HREF } from "@/lib/keep-or-return-routes";
import { GUEST_SCANS_PER_MONTH } from "@/lib/scan-quota";
import { absoluteUrl } from "@/lib/seo";
import {
  publishedGuides,
  seoPagePath,
  seoPages,
  type SeoPageEntry,
} from "@/lib/seo-pages";

export { KEEP_OR_RETURN_PATH, KEEP_OR_RETURN_SCAN_HREF };

export const KEEP_OR_RETURN_TITLE = "Keep or return? — Forma";

export const KEEP_OR_RETURN_DESCRIPTION =
  "Already bought it or got it as a gift? Scan the item for a keep, return, or exchange call with estimated prices, dupes, and review signal.";

export const KEEP_OR_RETURN_FAQS = [
  {
    question: "What does a Keep verdict mean?",
    answer: "Keep means the item is worth holding onto versus current retail, quality, and review signal.",
  },
  {
    question: "What does a Return verdict mean?",
    answer: "Return means value, quality, or review issues make sending it back the better call.",
  },
  {
    question: "What does an Exchange verdict mean?",
    answer: "Exchange means a different size, color, or a better dupe or alternative is the practical next step.",
  },
  {
    question: "Can I scan a gift without a receipt or tag?",
    answer:
      "Yes. Upload a photo of the item, paste a product link, or describe it. Forma identifies the piece and returns a Keep, Return, or Exchange call. A receipt can matter for the store's return window, but Forma does not need one to scan.",
  },
  {
    question: "How do estimated prices work?",
    answer:
      "Forma shows estimated prices, not live retailer prices. Confirm the current price on the store site before you buy, return, or exchange.",
  },
  {
    question: "Do I need an account to scan?",
    answer: `No. Guests get ${GUEST_SCANS_PER_MONTH} free scans without an account. Sign in with Google or email for more free scans.`,
  },
] as const;

export const KEEP_OR_RETURN_EMAIL_HEADING = "Want new reviewed worth-it, dupe, and return-season verdicts?";
export const KEEP_OR_RETURN_EMAIL_HELPER =
  "Get roundups of newly reviewed worth-it and dupe guides, plus return-season verdicts. No spam.";

export const KEEP_OR_RETURN_GIFTS_HEADING = "Popular gifts people double-check";
export const KEEP_OR_RETURN_GIFTS_INTRO =
  "Reviewed Forma guides for gifts that often come back after the holidays. Each price on those pages is an estimate.";

/** Gift and return-heavy reviewed worth-it slugs, in display order. */
export const KEEP_OR_RETURN_GIFT_GUIDES = [
  { worthItSlug: "ugg-classic-ultra-mini", dupesSlug: "ugg-classic-ultra-mini-dupes" },
  { worthItSlug: "aritzia-super-puff", dupesSlug: "aritzia-super-puff-dupes" },
  { worthItSlug: "patagonia-better-sweater-fleece-jacket", dupesSlug: "patagonia-better-sweater-dupes" },
  { worthItSlug: "lululemon-everywhere-belt-bag", dupesSlug: "lululemon-everywhere-belt-bag-dupes" },
  { worthItSlug: "birkenstock-boston-soft-footbed", dupesSlug: "birkenstock-boston-clog-dupes" },
  { worthItSlug: "stanley-quencher-h2-0-flowstate-tumbler", dupesSlug: "stanley-quencher-dupes" },
] as const;

export const KEEP_OR_RETURN_GIFT_LIMIT = 6;

export type KeepOrReturnGiftGuide = {
  itemName: string;
  worthIt?: SeoPageEntry;
  dupes?: SeoPageEntry;
};

function nameTokens(value: string): Set<string> {
  return new Set(
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((token) => token.length > 2)
  );
}

function itemNamesRelated(left: string, right: string): boolean {
  const a = nameTokens(left);
  const b = nameTokens(right);
  let overlap = 0;
  for (const token of a) {
    if (b.has(token)) overlap += 1;
  }
  return overlap >= 2;
}

function matchingDupes(
  worthIt: SeoPageEntry,
  dupes: readonly SeoPageEntry[],
  usedDupes: ReadonlySet<string>
): SeoPageEntry | undefined {
  const preferred = KEEP_OR_RETURN_GIFT_GUIDES.find((pair) => pair.worthItSlug === worthIt.slug);
  if (preferred) {
    const paired = dupes.find((page) => page.slug === preferred.dupesSlug);
    if (paired && !usedDupes.has(paired.slug)) return paired;
  }
  const suffix = dupes.find((page) => page.slug === `${worthIt.slug}-dupes` && !usedDupes.has(page.slug));
  if (suffix) return suffix;
  return dupes.find((page) => !usedDupes.has(page.slug) && itemNamesRelated(worthIt.itemName, page.itemName));
}

/**
 * Reviewed worth-it and dupes guides for the seasonal landing page.
 * Unreviewed placeholders are never included, even on preview builds.
 */
export function keepOrReturnPopularGifts(
  pages: readonly SeoPageEntry[] = seoPages,
  limit = KEEP_OR_RETURN_GIFT_LIMIT
): KeepOrReturnGiftGuide[] {
  const worthItPages = publishedGuides("worth-it", pages);
  const dupesPages = publishedGuides("dupes", pages);
  const selected: KeepOrReturnGiftGuide[] = [];
  const usedWorthIt = new Set<string>();
  const usedDupes = new Set<string>();

  const add = (worthIt?: SeoPageEntry, dupes?: SeoPageEntry) => {
    if (!worthIt && !dupes) return;
    if (selected.length >= limit) return;
    selected.push({
      itemName: worthIt?.itemName ?? dupes!.itemName,
      worthIt,
      dupes,
    });
    if (worthIt) usedWorthIt.add(worthIt.slug);
    if (dupes) usedDupes.add(dupes.slug);
  };

  for (const pair of KEEP_OR_RETURN_GIFT_GUIDES) {
    if (selected.length >= limit) break;
    const worthIt = worthItPages.find((page) => page.slug === pair.worthItSlug);
    const dupes = dupesPages.find((page) => page.slug === pair.dupesSlug);
    add(worthIt, dupes);
  }

  for (const worthIt of worthItPages) {
    if (selected.length >= limit) break;
    if (usedWorthIt.has(worthIt.slug)) continue;
    add(worthIt, matchingDupes(worthIt, dupesPages, usedDupes));
  }

  for (const dupes of dupesPages) {
    if (selected.length >= limit) break;
    if (usedDupes.has(dupes.slug)) continue;
    add(undefined, dupes);
  }

  return selected;
}

export function keepOrReturnGiftHrefs(guides: readonly KeepOrReturnGiftGuide[] = keepOrReturnPopularGifts()): string[] {
  const hrefs: string[] = [];
  for (const guide of guides) {
    if (guide.worthIt) hrefs.push(seoPagePath(guide.worthIt));
    if (guide.dupes) hrefs.push(seoPagePath(guide.dupes));
  }
  return hrefs;
}

export const KEEP_OR_RETURN_OG = {
  path: "/keep-or-return/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Forma — Keep, return, or exchange",
  type: "image/png",
} as const;

export function keepOrReturnShareImage() {
  return {
    url: absoluteUrl(KEEP_OR_RETURN_OG.path),
    width: KEEP_OR_RETURN_OG.width,
    height: KEEP_OR_RETURN_OG.height,
    alt: KEEP_OR_RETURN_OG.alt,
    type: KEEP_OR_RETURN_OG.type,
  };
}

export function keepOrReturnMetadata(): Metadata {
  const url = absoluteUrl(KEEP_OR_RETURN_PATH);
  const image = keepOrReturnShareImage();
  return {
    title: KEEP_OR_RETURN_TITLE,
    description: KEEP_OR_RETURN_DESCRIPTION,
    alternates: { canonical: url },
    openGraph: {
      title: KEEP_OR_RETURN_TITLE,
      description: KEEP_OR_RETURN_DESCRIPTION,
      url,
      type: "website",
      siteName: "Forma",
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: KEEP_OR_RETURN_TITLE,
      description: KEEP_OR_RETURN_DESCRIPTION,
      images: [image],
    },
  };
}

export function keepOrReturnStructuredData() {
  const url = absoluteUrl(KEEP_OR_RETURN_PATH);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#page`,
        name: KEEP_OR_RETURN_TITLE,
        description: KEEP_OR_RETURN_DESCRIPTION,
        url,
        inLanguage: "en",
        isPartOf: { "@id": `${absoluteUrl("/")}#website` },
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        mainEntity: KEEP_OR_RETURN_FAQS.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.answer,
          },
        })),
      },
    ],
  };
}
