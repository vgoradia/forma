import type { Metadata, MetadataRoute } from "next";
import rawSeoPages from "../../content/seo-pages.json";
import { absoluteUrl, pageMetadata } from "@/lib/seo";
import { formatPrice } from "@/lib/utils";

export const SEO_PRICE_NOTE =
  "Estimate, not a live retailer price. Confirm it on the store site before you buy.";

const SEO_PAGE_TYPES = ["worth-it", "dupes"] as const;
const SEO_VERDICTS = ["Buy", "Wait", "Skip"] as const;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export type SeoPageType = (typeof SEO_PAGE_TYPES)[number];
export type SeoVerdict = (typeof SEO_VERDICTS)[number];

export type SeoSource = {
  retailer: string;
  url: string;
  checkedOn: string;
  price: number;
};

export type SeoDupe = {
  name: string;
  estimatedPrice: number;
  why: string;
  sources: SeoSource[];
};

export type SeoFaq = {
  question: string;
  answer: string;
};

export type SeoPriceEstimate = {
  low: number;
  high: number;
  currency: "USD";
  checkedOn: string;
  sources: SeoSource[];
};

export type SeoPageEntry = {
  slug: string;
  type: SeoPageType;
  itemName: string;
  category: string;
  occasion?: string;
  verdict: SeoVerdict;
  reasoning: string;
  priceEstimate: SeoPriceEstimate;
  dupes: SeoDupe[];
  faqs: SeoFaq[];
  reviewed: boolean;
};

type JsonLdNode = Record<string, unknown>;

export type SeoJsonLd = {
  "@context": "https://schema.org";
  "@graph": JsonLdNode[];
};

function fail(message: string): never {
  throw new Error(`content/seo-pages.json: ${message}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(value: unknown, label: string, max: number): string {
  if (typeof value !== "string") fail(`${label} must be a string`);
  const trimmed = value.trim();
  if (!trimmed) fail(`${label} is empty`);
  if (trimmed.length > max) fail(`${label} is longer than ${max} characters`);
  if (/[<>]/.test(trimmed)) fail(`${label} cannot include HTML`);
  return trimmed;
}

function parseMoney(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    fail(`${label} must be a positive number`);
  }
  const cents = value * 100;
  if (Math.abs(cents - Math.round(cents)) > 1e-6) {
    fail(`${label} must have at most two decimal places`);
  }
  return value;
}

function parseCheckedOn(value: unknown, label: string): string {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) {
    fail(`${label} must be YYYY-MM-DD`);
  }
  const match = DATE_PATTERN.exec(value);
  if (!match) fail(`${label} must be YYYY-MM-DD`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    fail(`${label} is not a real date`);
  }
  return value;
}

function parseSource(value: unknown, label: string): SeoSource {
  if (!isRecord(value)) fail(`${label} must be an object`);
  const url = requiredString(value.url, `${label}.url`, 400);
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    fail(`${label}.url must be an https URL`);
  }
  if (parsed.protocol !== "https:") fail(`${label}.url must be an https URL`);
  return {
    retailer: requiredString(value.retailer, `${label}.retailer`, 80),
    url,
    checkedOn: parseCheckedOn(value.checkedOn, `${label}.checkedOn`),
    price: parseMoney(value.price, `${label}.price`),
  };
}

function parseSources(value: unknown, label: string): SeoSource[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail(`${label} must be an array`);
  return value.map((source, index) => parseSource(source, `${label}[${index}]`));
}

function parseDupe(value: unknown, label: string): SeoDupe {
  if (!isRecord(value)) fail(`${label} must be an object`);
  return {
    name: requiredString(value.name, `${label}.name`, 120),
    estimatedPrice: parseMoney(value.estimatedPrice, `${label}.estimatedPrice`),
    why: requiredString(value.why, `${label}.why`, 400),
    sources: parseSources(value.sources, `${label}.sources`),
  };
}

function parseFaq(value: unknown, label: string): SeoFaq {
  if (!isRecord(value)) fail(`${label} must be an object`);
  return {
    question: requiredString(value.question, `${label}.question`, 180),
    answer: requiredString(value.answer, `${label}.answer`, 600),
  };
}

function parseEntry(value: unknown, index: number): SeoPageEntry {
  if (!isRecord(value)) fail(`entry ${index} must be an object`);
  const slug = requiredString(value.slug, `entry ${index} slug`, 80);
  if (!SLUG_PATTERN.test(slug)) fail(`${slug}: slug must be lowercase words separated by hyphens`);

  const type = value.type;
  if (typeof type !== "string" || !(SEO_PAGE_TYPES as readonly string[]).includes(type)) {
    fail(`${slug}: type must be worth-it or dupes`);
  }

  const verdict = value.verdict;
  if (typeof verdict !== "string" || !(SEO_VERDICTS as readonly string[]).includes(verdict)) {
    fail(`${slug}: verdict must be Buy, Wait, or Skip`);
  }

  let reviewed = false;
  if (value.reviewed !== undefined) {
    if (typeof value.reviewed !== "boolean") fail(`${slug}: reviewed must be a boolean`);
    reviewed = value.reviewed;
  }

  if (!isRecord(value.priceEstimate)) fail(`${slug}: priceEstimate must be an object`);
  const low = parseMoney(value.priceEstimate.low, `${slug} priceEstimate.low`);
  const high = parseMoney(value.priceEstimate.high, `${slug} priceEstimate.high`);
  if (low > high) fail(`${slug}: priceEstimate.low cannot exceed priceEstimate.high`);
  if (value.priceEstimate.currency !== "USD") fail(`${slug}: priceEstimate.currency must be USD`);
  const sources = parseSources(value.priceEstimate.sources, `${slug} priceEstimate.sources`);

  const dupesSource = value.dupes ?? [];
  if (!Array.isArray(dupesSource)) fail(`${slug}: dupes must be an array`);
  const dupes = dupesSource.map((dupe, dupeIndex) => parseDupe(dupe, `${slug} dupes[${dupeIndex}]`));
  if (type === "dupes" && dupes.length === 0) fail(`${slug}: a dupes page needs at least one dupe`);
  const dupeNames = new Set(dupes.map((dupe) => dupe.name));
  if (dupeNames.size !== dupes.length) fail(`${slug}: dupe names must be unique`);

  if (reviewed) {
    if (sources.length === 0) fail(`${slug}: a reviewed guide needs at least one price source`);
    const sourcedPrices = sources.map((source) => source.price);
    const lowest = Math.min(...sourcedPrices);
    const highest = Math.max(...sourcedPrices);
    if (low !== lowest || high !== highest) {
      fail(`${slug}: priceEstimate.low and priceEstimate.high must match the lowest and highest source prices`);
    }
    dupes.forEach((dupe, index) => {
      if (dupe.sources.length === 0) fail(`${slug}: dupes[${index}] needs a price source`);
      if (!dupe.sources.some((source) => source.price === dupe.estimatedPrice)) {
        fail(`${slug}: dupes[${index}].estimatedPrice must match a source price`);
      }
    });
  }

  if (!Array.isArray(value.faqs)) fail(`${slug}: faqs must be an array`);
  if (value.faqs.length < 3 || value.faqs.length > 5) fail(`${slug}: faqs must include 3 to 5 items`);
  const faqs = value.faqs.map((faq, faqIndex) => parseFaq(faq, `${slug} faqs[${faqIndex}]`));
  const questions = new Set(faqs.map((faq) => faq.question));
  if (questions.size !== faqs.length) fail(`${slug}: FAQ questions must be unique`);

  const entry: SeoPageEntry = {
    slug,
    type: type as SeoPageType,
    itemName: requiredString(value.itemName, `${slug} itemName`, 80),
    category: requiredString(value.category, `${slug} category`, 40),
    verdict: verdict as SeoVerdict,
    reasoning: requiredString(value.reasoning, `${slug} reasoning`, 600),
    priceEstimate: {
      low,
      high,
      currency: "USD",
      checkedOn: parseCheckedOn(value.priceEstimate.checkedOn, `${slug} priceEstimate.checkedOn`),
      sources,
    },
    dupes,
    faqs,
    reviewed,
  };
  if (value.occasion !== undefined) {
    entry.occasion = requiredString(value.occasion, `${slug} occasion`, 40);
  }
  return entry;
}

/** Parse and validate the reviewed-content file. `reviewed` defaults to false. */
export function parseSeoPages(input: unknown): SeoPageEntry[] {
  if (!Array.isArray(input)) fail("the file must be an array");
  const entries = input.map((entry, index) => parseEntry(entry, index));
  const slugs = new Set<string>();
  for (const entry of entries) {
    if (slugs.has(entry.slug)) fail(`${entry.slug}: duplicate slug`);
    slugs.add(entry.slug);
  }
  return entries;
}

export const seoPages: readonly SeoPageEntry[] = parseSeoPages(rawSeoPages);

type DeployEnv = {
  VERCEL_ENV?: string;
};

function deployEnv(env?: DeployEnv): DeployEnv {
  if (env) return env;
  return { VERCEL_ENV: process.env.VERCEL_ENV };
}

/** Vercel sets this to `production` only for the production deployment. Preview and local builds do not. */
export function isProductionDeploy(env?: DeployEnv): boolean {
  return deployEnv(env).VERCEL_ENV === "production";
}

/**
 * Guides that may be built and served.
 * Production drops every unreviewed entry so example prices are not reachable.
 * Preview and local builds keep them for review, with noindex.
 */
export function guidesForDeploy(
  pages: readonly SeoPageEntry[] = seoPages,
  env?: DeployEnv
): SeoPageEntry[] {
  if (!isProductionDeploy(env)) return [...pages];
  return pages.filter((page) => page.reviewed);
}

export function isGuideServed(entry: SeoPageEntry | undefined, env?: DeployEnv): entry is SeoPageEntry {
  if (!entry) return false;
  if (!isProductionDeploy(env)) return true;
  return entry.reviewed;
}

/** Production index routes 404 until at least one reviewed guide of that type exists. */
export function isSeoIndexServed(
  type: SeoPageType,
  pages: readonly SeoPageEntry[] = seoPages,
  env?: DeployEnv
): boolean {
  if (!isProductionDeploy(env)) return true;
  return guidesForDeploy(pages, env).some((page) => page.type === type);
}

export function staticParamsFor(
  type: SeoPageType,
  pages: readonly SeoPageEntry[] = guidesForDeploy()
): Array<{ slug: string }> {
  return pages.filter((page) => page.type === type).map((page) => ({ slug: page.slug }));
}

export function getSeoPage(
  type: SeoPageType,
  slug: string,
  pages: readonly SeoPageEntry[] = seoPages
): SeoPageEntry | undefined {
  return pages.find((page) => page.type === type && page.slug === slug);
}

export function publishedGuides(
  type: SeoPageType,
  pages: readonly SeoPageEntry[] = seoPages
): SeoPageEntry[] {
  return pages.filter((page) => page.type === type && page.reviewed);
}

export function publishedWorthItPages(pages: readonly SeoPageEntry[] = seoPages): SeoPageEntry[] {
  return publishedGuides("worth-it", pages);
}

export function publishedDupesPages(pages: readonly SeoPageEntry[] = seoPages): SeoPageEntry[] {
  return publishedGuides("dupes", pages);
}

export function worthItIndexIsIndexable(pages: readonly SeoPageEntry[] = seoPages): boolean {
  return publishedWorthItPages(pages).length > 0;
}

export function seoPagePath(entry: Pick<SeoPageEntry, "type" | "slug">): string {
  return `/${entry.type}/${entry.slug}`;
}

export function seoScanPath(content: string, query?: string): string {
  const params = new URLSearchParams({ utm_source: "seo", utm_content: content });
  const q = query?.replace(/[\u0000-\u001F\u007F\\]/g, " ").trim().slice(0, 500);
  if (q) {
    params.set("mode", "search");
    params.set("q", q);
  }
  return `/scan?${params.toString()}`;
}

function capitalizeFirst(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function seoPageHeading(entry: Pick<SeoPageEntry, "type" | "itemName">): string {
  if (entry.type === "worth-it") return `Is the ${entry.itemName} worth it?`;
  return `${capitalizeFirst(entry.itemName)} dupes`;
}

export function seoBreadcrumbLabel(entry: Pick<SeoPageEntry, "type" | "itemName">): string {
  return entry.type === "dupes" ? seoPageHeading(entry) : entry.itemName;
}

export type SeoBreadcrumb = {
  href: string;
  label: string;
};

/** Visible and JSON-LD trail: Home (Forma) > Worth it|Dupes > item. */
export function seoPageBreadcrumbs(
  entry: Pick<SeoPageEntry, "type" | "itemName" | "slug">
): SeoBreadcrumb[] {
  const hub =
    entry.type === "worth-it"
      ? { href: "/worth-it", label: "Worth it" }
      : { href: "/dupes", label: "Dupes" };
  return [
    { href: "/", label: "Forma" },
    hub,
    { href: seoPagePath(entry), label: seoBreadcrumbLabel(entry) },
  ];
}

export function formatCheckedOn(isoDate: string): string {
  const match = DATE_PATTERN.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function priceEstimateSentence(entry: Pick<SeoPageEntry, "priceEstimate">): string {
  const { low, high, checkedOn } = entry.priceEstimate;
  const checked = formatCheckedOn(checkedOn);
  if (low === high) return `Estimated price ${formatPrice(low)}, checked ${checked}.`;
  return `Estimated price range ${formatPrice(low)}–${formatPrice(high)}, checked ${checked}.`;
}

function uniqueInOrder(values: string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const value of values) {
    if (seen.has(value)) continue;
    seen.add(value);
    unique.push(value);
  }
  return unique;
}

function joinList(values: string[]): string {
  if (values.length <= 1) return values[0] ?? "";
  if (values.length === 2) return `${values[0]} and ${values[1]}`;
  return `${values.slice(0, -1).join(", ")}, and ${values.at(-1)}`;
}

/** Small source line. This is a retailer and a date, not a rating. */
export function formatPriceSources(sources: readonly SeoSource[]): string {
  if (sources.length === 0) return "";
  const byDate = new Map<string, string[]>();
  for (const source of sources) {
    const retailers = byDate.get(source.checkedOn) ?? [];
    retailers.push(source.retailer);
    byDate.set(source.checkedOn, retailers);
  }
  const parts = [...byDate.entries()].map(
    ([date, retailers]) => `${formatCheckedOn(date)} at ${joinList(uniqueInOrder(retailers))}`
  );
  return `Prices checked ${parts.join("; ")}.`;
}

export function offerEstimateDescription(entry: Pick<SeoPageEntry, "priceEstimate">): string {
  return [priceEstimateSentence(entry), formatPriceSources(entry.priceEstimate.sources), "Not a live retailer price."]
    .filter(Boolean)
    .join(" ");
}

export function seoPageTitle(entry: SeoPageEntry): string {
  return `${seoPageHeading(entry)} — Forma`;
}

export function seoPageDescription(entry: SeoPageEntry): string {
  return `${entry.verdict} on a ${entry.itemName}. ${priceEstimateSentence(entry)} Not a live store price.`;
}

export const SEO_OG_IMAGE = {
  width: 1200,
  height: 630,
  type: "image/png",
} as const;

/** Per-guide share-image alt. Includes the item, verdict, and guide type. */
export function seoPageOgAlt(entry: Pick<SeoPageEntry, "type" | "itemName" | "verdict">): string {
  const guideType = entry.type === "worth-it" ? "worth-it guide" : "dupes guide";
  return `${entry.itemName} ${guideType} — ${entry.verdict} — Forma`;
}

export function seoPageShareImage(entry: SeoPageEntry) {
  return {
    url: absoluteUrl(`${seoPagePath(entry)}/opengraph-image`),
    width: SEO_OG_IMAGE.width,
    height: SEO_OG_IMAGE.height,
    alt: seoPageOgAlt(entry),
    type: SEO_OG_IMAGE.type,
  };
}

export function seoRobots(indexable: boolean): Metadata["robots"] {
  return indexable ? { index: true, follow: true } : { index: false, follow: false };
}

export function seoPageMetadata(entry: SeoPageEntry): Metadata {
  const image = seoPageShareImage(entry);
  const title = seoPageTitle(entry);
  const description = seoPageDescription(entry);
  const url = absoluteUrl(seoPagePath(entry));
  return {
    ...pageMetadata({
      path: seoPagePath(entry),
      title,
      description,
      // Point at the colocated opengraph-image route with a per-page alt.
      // Explicit images override the static `alt` export on that route.
      includeShareImage: false,
    }),
    openGraph: {
      title,
      description,
      url,
      type: "website",
      siteName: "Forma",
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
    robots: seoRobots(entry.reviewed),
  };
}

export const WORTH_IT_INDEX_TITLE = "Is it worth it? — Forma";
export const WORTH_IT_INDEX_DESCRIPTION =
  "Published Forma guides on whether a kind of item is worth buying. Each guide shows an estimated price range, the date it was checked, and a buy, wait, or skip call.";

export const DUPES_INDEX_TITLE = "Dupes — Forma";
export const DUPES_INDEX_DESCRIPTION =
  "Published Forma guides to similar items. Each guide shows estimated prices, the date they were checked, and a buy, wait, or skip call.";

export function worthItIndexMetadata(pages: readonly SeoPageEntry[] = seoPages): Metadata {
  return seoIndexMetadata("worth-it", pages);
}

export function dupesIndexMetadata(pages: readonly SeoPageEntry[] = seoPages): Metadata {
  return seoIndexMetadata("dupes", pages);
}

function seoIndexMetadata(type: SeoPageType, pages: readonly SeoPageEntry[]): Metadata {
  const copy =
    type === "worth-it"
      ? { title: WORTH_IT_INDEX_TITLE, description: WORTH_IT_INDEX_DESCRIPTION }
      : { title: DUPES_INDEX_TITLE, description: DUPES_INDEX_DESCRIPTION };
  return {
    ...pageMetadata({
      path: `/${type}`,
      title: copy.title,
      description: copy.description,
    }),
    robots: seoRobots(publishedGuides(type, pages).length > 0),
  };
}

export function indexableSeoSitemapEntries(
  pages: readonly SeoPageEntry[] = seoPages
): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];
  if (worthItIndexIsIndexable(pages)) {
    entries.push({
      url: absoluteUrl("/worth-it"),
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }
  if (publishedGuides("dupes", pages).length > 0) {
    entries.push({
      url: absoluteUrl("/dupes"),
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }
  for (const page of pages) {
    if (!page.reviewed) continue;
    entries.push({
      url: absoluteUrl(seoPagePath(page)),
      changeFrequency: "monthly",
      priority: 0.6,
    });
  }
  return entries;
}

function breadcrumbItem(position: number, name: string, path: string): JsonLdNode {
  return {
    "@type": "ListItem",
    position,
    name,
    item: absoluteUrl(path),
  };
}

export function seoPageStructuredData(entry: SeoPageEntry): SeoJsonLd {
  const path = seoPagePath(entry);
  const pageUrl = absoluteUrl(path);
  const crumbs: JsonLdNode[] = seoPageBreadcrumbs(entry).map((crumb, index) =>
    breadcrumbItem(index + 1, crumb.label, crumb.href)
  );

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: crumbs,
      },
      {
        "@type": "FAQPage",
        "@id": `${pageUrl}#faq`,
        url: pageUrl,
        mainEntity: entry.faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.answer,
          },
        })),
      },
      {
        "@type": "Product",
        "@id": `${pageUrl}#product`,
        name: entry.itemName,
        category: entry.category,
        description: entry.reasoning,
        offers: {
          "@type": "AggregateOffer",
          lowPrice: entry.priceEstimate.low.toFixed(2),
          highPrice: entry.priceEstimate.high.toFixed(2),
          priceCurrency: "USD",
          description: offerEstimateDescription(entry),
        },
      },
    ],
  };
}

function publishedGuideItemList(
  type: SeoPageType,
  pages: readonly SeoPageEntry[],
  name: string
): JsonLdNode {
  const published = publishedGuides(type, pages);
  const path = `/${type}`;
  return {
    "@type": "ItemList",
    "@id": `${absoluteUrl(path)}#itemlist`,
    name,
    numberOfItems: published.length,
    itemListElement: published.map((entry, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: seoPageHeading(entry),
      url: absoluteUrl(seoPagePath(entry)),
    })),
  };
}

export function worthItIndexStructuredData(pages: readonly SeoPageEntry[] = seoPages): SeoJsonLd {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "@id": `${absoluteUrl("/worth-it")}#breadcrumb`,
        itemListElement: [breadcrumbItem(1, "Forma", "/"), breadcrumbItem(2, "Worth it", "/worth-it")],
      },
      publishedGuideItemList("worth-it", pages, "Worth it"),
    ],
  };
}

export function dupesIndexStructuredData(pages: readonly SeoPageEntry[] = seoPages): SeoJsonLd {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "@id": `${absoluteUrl("/dupes")}#breadcrumb`,
        itemListElement: [breadcrumbItem(1, "Forma", "/"), breadcrumbItem(2, "Dupes", "/dupes")],
      },
      publishedGuideItemList("dupes", pages, "Dupes"),
    ],
  };
}

const FORBIDDEN_JSON_LD_KEYS = new Set(["aggregateRating", "reviewCount", "ratingValue", "ratingCount"]);

function walkJsonLd(value: unknown, issues: string[], trail: string) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => walkJsonLd(item, issues, `${trail}[${index}]`));
    return;
  }
  if (!isRecord(value)) return;
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_JSON_LD_KEYS.has(key)) issues.push(`${trail}.${key} is not allowed`);
    walkJsonLd(child, issues, `${trail}.${key}`);
  }
}

/** Structural checks for the guide graph. Returns human-readable problems. */
export function jsonLdIssues(data: unknown): string[] {
  const issues: string[] = [];
  if (!isRecord(data)) return ["JSON-LD must be an object"];
  if (data["@context"] !== "https://schema.org") issues.push("@context must be https://schema.org");
  const graph = data["@graph"];
  if (!Array.isArray(graph) || graph.length === 0) {
    issues.push("@graph must be a non-empty array");
    return issues;
  }

  const nodes = graph.filter(isRecord);
  if (nodes.length !== graph.length) issues.push("every @graph node must be an object");

  const breadcrumb = nodes.find((node) => node["@type"] === "BreadcrumbList");
  const faq = nodes.find((node) => node["@type"] === "FAQPage");
  const product = nodes.find((node) => node["@type"] === "Product");

  if (!breadcrumb) issues.push("missing BreadcrumbList");
  if (breadcrumb) {
    const items = breadcrumb.itemListElement;
    if (!Array.isArray(items) || items.length < 2) {
      issues.push("BreadcrumbList needs at least two items");
    } else {
      items.forEach((item, index) => {
        if (!isRecord(item) || item["@type"] !== "ListItem") {
          issues.push(`breadcrumb ${index} must be a ListItem`);
          return;
        }
        if (item.position !== index + 1) issues.push(`breadcrumb position ${index} must be ${index + 1}`);
        if (typeof item.name !== "string" || !item.name.trim()) issues.push(`breadcrumb ${index} needs a name`);
        if (typeof item.item !== "string" || !item.item.startsWith("https://")) {
          issues.push(`breadcrumb ${index} needs an absolute item URL`);
        }
      });
      if (product && items.length !== 3) {
        issues.push("guide BreadcrumbList needs Home, hub, and item");
      }
    }
  }

  if (faq) {
    const mainEntity = faq.mainEntity;
    if (!Array.isArray(mainEntity) || mainEntity.length < 3 || mainEntity.length > 5) {
      issues.push("FAQPage needs 3 to 5 questions");
    } else {
      mainEntity.forEach((question, index) => {
        if (!isRecord(question) || question["@type"] !== "Question") {
          issues.push(`faq ${index} must be a Question`);
          return;
        }
        if (typeof question.name !== "string" || !question.name.trim()) issues.push(`faq ${index} needs a name`);
        const answer = question.acceptedAnswer;
        if (!isRecord(answer) || answer["@type"] !== "Answer" || typeof answer.text !== "string" || !answer.text.trim()) {
          issues.push(`faq ${index} needs an Answer text`);
        }
      });
    }
  }

  const itemList = nodes.find((node) => node["@type"] === "ItemList");
  if (itemList) {
    const items = itemList.itemListElement;
    if (!Array.isArray(items)) {
      issues.push("ItemList needs itemListElement");
    } else {
      items.forEach((item, index) => {
        if (!isRecord(item) || item["@type"] !== "ListItem") {
          issues.push(`item list ${index} must be a ListItem`);
          return;
        }
        if (item.position !== index + 1) issues.push(`item list position ${index} must be ${index + 1}`);
        if (typeof item.name !== "string" || !item.name.trim()) issues.push(`item list ${index} needs a name`);
        if (typeof item.url !== "string" || !item.url.startsWith("https://")) {
          issues.push(`item list ${index} needs an absolute url`);
        }
      });
    }
  }

  if (product) {
    if (typeof product.name !== "string" || !product.name.trim()) issues.push("Product needs a name");
    if (typeof product.category !== "string" || !product.category.trim()) issues.push("Product needs a category");
    if (typeof product.description !== "string" || !product.description.trim()) issues.push("Product needs a description");
    const offers = product.offers;
    if (!isRecord(offers) || offers["@type"] !== "AggregateOffer") {
      issues.push("Product needs an AggregateOffer");
    } else {
      if (typeof offers.lowPrice !== "string" || !/^\d+\.\d{2}$/.test(offers.lowPrice)) {
        issues.push("AggregateOffer lowPrice must be a two-decimal string");
      }
      if (typeof offers.highPrice !== "string" || !/^\d+\.\d{2}$/.test(offers.highPrice)) {
        issues.push("AggregateOffer highPrice must be a two-decimal string");
      }
      if (offers.priceCurrency !== "USD") issues.push("AggregateOffer priceCurrency must be USD");
      if (typeof offers.description !== "string" || !/estimate/i.test(offers.description)) {
        issues.push("AggregateOffer description must call the price an estimate");
      }
    }
  }

  walkJsonLd(data, issues, "$");
  return issues;
}

/** JSON-LD safe to embed in HTML. `<` is escaped so the payload cannot close the script tag. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
