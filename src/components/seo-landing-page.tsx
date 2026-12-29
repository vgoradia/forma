import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { EmailSignupForm } from "@/components/email-signup-form";
import { GuideIndexCard } from "@/components/guide-index-card";
import { MarketingHeader } from "@/components/marketing-header";
import { SeoVerdictBadge } from "@/components/seo-verdict-badge";
import { SiteFooter } from "@/components/site-footer";
import { EMAIL_SIGNUP_SOURCES } from "@/lib/email-signup";
import { KEEP_OR_RETURN_PATH } from "@/lib/keep-or-return";
import { guideIndexCards } from "@/lib/guide-index-cards";
import { relatedReviewedGuides, reviewedPairedSeoGuide } from "@/lib/seo-guide-links";
import {
  SEO_PRICE_NOTE,
  formatPriceSources,
  priceEstimateSentence,
  seoBreadcrumbLabel,
  seoPageBreadcrumbs,
  seoPageHeading,
  seoPagePath,
  seoPageStructuredData,
  seoScanPath,
  serializeJsonLd,
  type SeoPageEntry,
  type SeoPageType,
} from "@/lib/seo-pages";
import { cn, formatPrice } from "@/lib/utils";

export { SeoVerdictBadge };

export const GUIDE_EMAIL_HEADING = "Want our next worth-it & dupe verdicts?";
export const GUIDE_EMAIL_HELPER =
  "Get new verified shopping verdicts and return-season roundups — no spam.";
export const KEEP_OR_RETURN_GUIDE_CTA =
  "Already bought it or got it as a gift? Check whether to keep or return it →";

export function guideEmailSource(type: SeoPageType | "hub"): string {
  if (type === "hub") return EMAIL_SIGNUP_SOURCES.guidesHub;
  return type === "worth-it" ? EMAIL_SIGNUP_SOURCES.guideWorthIt : EMAIL_SIGNUP_SOURCES.guideDupes;
}

function EstimateMark() {
  return (
    <span
      title={SEO_PRICE_NOTE}
      aria-label={SEO_PRICE_NOTE}
      className="ml-1.5 inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-amber-800 ring-1 ring-inset ring-amber-200"
    >
      Estimate
    </span>
  );
}

export function ScanYourOwn({
  content,
  query,
  className,
}: {
  content: string;
  query?: string;
  className?: string;
}) {
  return (
    <Link
      href={seoScanPath(content, query)}
      className={cn(
        "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-forma-primary px-6 py-3 text-sm font-semibold text-white transition hover:bg-forma-primary-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forma-primary sm:w-auto",
        className
      )}
    >
      Scan your own
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

export function KeepOrReturnGuideCta({ className }: { className?: string }) {
  return (
    <Link
      href={KEEP_OR_RETURN_PATH}
      className={cn(
        "flex min-h-11 w-full items-center rounded-2xl border border-forma-border bg-white px-4 py-3 text-sm font-semibold leading-snug text-gray-900 transition hover:border-indigo-200 sm:px-5",
        className
      )}
    >
      {KEEP_OR_RETURN_GUIDE_CTA}
    </Link>
  );
}

export function GuideEmailSignup({
  source,
  className,
}: {
  source: string;
  className?: string;
}) {
  return (
    <EmailSignupForm
      source={source}
      heading={GUIDE_EMAIL_HEADING}
      helper={GUIDE_EMAIL_HELPER}
      className={cn("p-4", className)}
    />
  );
}

export function GuideConversionCards({
  source,
  className,
}: {
  source: string;
  className?: string;
}) {
  return (
    <div className={cn("mt-8 space-y-3", className)}>
      <KeepOrReturnGuideCta />
      <GuideEmailSignup source={source} />
    </div>
  );
}

export function SeoFrame({ children, jsonLd }: { children: React.ReactNode; jsonLd?: unknown }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#f9fafb]">
      {jsonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      ) : null}
      <MarketingHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-10 sm:px-8 sm:py-16">{children}</main>
      <SiteFooter />
    </div>
  );
}

function Crumb({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center hover:text-gray-900">
      {children}
    </Link>
  );
}

function PairedGuideLink({ entry }: { entry: SeoPageEntry }) {
  const heading = seoPageHeading(entry);
  const label = entry.type === "dupes" ? `See the paired dupes guide: ${heading}` : `See the paired worth-it guide: ${heading}`;
  return (
    <Link
      href={seoPagePath(entry)}
      className="mt-3 flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-white px-4 py-3 text-sm font-semibold leading-snug text-gray-900 transition hover:border-indigo-300 sm:px-5"
    >
      <span>{label}</span>
      <ArrowRight className="h-4 w-4 shrink-0 text-forma-primary" aria-hidden="true" />
    </Link>
  );
}

function RelatedGuideLink({
  href,
  heading,
  category,
}: {
  href: string;
  heading: string;
  category: string;
}) {
  return (
    <Link
      href={href}
      className="flex min-h-11 w-full flex-col justify-center rounded-2xl border border-forma-border bg-white px-4 py-3 transition hover:border-indigo-200"
    >
      <span className="text-sm font-semibold leading-snug text-gray-900">{heading}</span>
      <span className="mt-1 text-xs font-medium text-forma-muted">{category}</span>
    </Link>
  );
}

export function SeoLandingPage({ entry }: { entry: SeoPageEntry }) {
  const heading = seoPageHeading(entry);
  const crumbs = seoPageBreadcrumbs(entry);
  const currentCrumb = crumbs.at(-1);
  const pair = reviewedPairedSeoGuide(entry);
  const related = guideIndexCards(relatedReviewedGuides(entry));

  return (
    <SeoFrame jsonLd={seoPageStructuredData(entry)}>
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-x-2 text-sm text-forma-muted">
          {crumbs.slice(0, -1).map((crumb, index) => (
            <li key={crumb.href} className="inline-flex items-center gap-2">
              {index > 0 ? (
                <span aria-hidden="true" className="text-forma-border">
                  /
                </span>
              ) : null}
              <Crumb href={crumb.href}>{crumb.label}</Crumb>
            </li>
          ))}
          <li className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="text-forma-border">
              /
            </span>
            <span aria-current="page" className="inline-flex min-h-11 items-center font-medium text-gray-900">
              {currentCrumb?.label ?? seoBreadcrumbLabel(entry)}
            </span>
          </li>
        </ol>
      </nav>

      {entry.reviewed ? null : (
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-relaxed text-amber-950">
          This guide is not published yet.
        </p>
      )}

      <p className="mt-6 text-sm font-medium text-forma-primary">{entry.category}</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">{heading}</h1>

      <div className="mt-6 rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/90 to-violet-50/80 p-4 sm:p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">Your verdict</p>
        <div className="mt-2">
          <SeoVerdictBadge verdict={entry.verdict} />
        </div>
        <p className="mt-3 text-sm leading-relaxed text-forma-muted sm:text-base">{entry.reasoning}</p>
        <ScanYourOwn content={entry.slug} query={entry.itemName} className="mt-4" />
      </div>

      <KeepOrReturnGuideCta className="mt-3" />

      {pair ? <PairedGuideLink entry={pair} /> : null}

      <section className="mt-8 rounded-2xl border border-forma-border bg-white p-4 sm:p-5" aria-labelledby="price-heading">
        <h2 id="price-heading" className="text-lg font-semibold text-gray-900">
          Estimated price
        </h2>
        <p className="mt-3 text-base leading-relaxed text-gray-900">
          {priceEstimateSentence(entry)}
          <EstimateMark />
        </p>
        {entry.priceEstimate.sources.length > 0 ? (
          <p className="mt-2 text-xs leading-relaxed text-forma-muted">
            {formatPriceSources(entry.priceEstimate.sources)}
          </p>
        ) : null}
        <p className="mt-3 text-sm leading-relaxed text-forma-muted">{SEO_PRICE_NOTE}</p>
      </section>

      {entry.dupes.length > 0 ? (
        <section className="mt-8" aria-labelledby="dupes-heading">
          <h2 id="dupes-heading" className="text-lg font-semibold text-gray-900">
            Dupes
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-forma-muted">Each price below is an estimate.</p>
          <ul className="mt-4 space-y-3">
            {entry.dupes.map((dupe) => (
              <li key={dupe.name} className="rounded-2xl border border-forma-border bg-white p-4">
                <h3 className="text-base font-semibold text-gray-900">{dupe.name}</h3>
                <p className="mt-2 text-sm text-gray-900">
                  Estimated price {formatPrice(dupe.estimatedPrice)}
                  <EstimateMark />
                </p>
                {dupe.sources.length > 0 ? (
                  <p className="mt-2 text-xs leading-relaxed text-forma-muted">{formatPriceSources(dupe.sources)}</p>
                ) : null}
                <p className="mt-2 text-sm leading-relaxed text-forma-muted">{dupe.why}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-8" aria-labelledby="faq-heading">
        <h2 id="faq-heading" className="text-lg font-semibold text-gray-900">
          Common questions
        </h2>
        <dl className="mt-4 space-y-3">
          {entry.faqs.map((faq) => (
            <div key={faq.question} className="rounded-2xl border border-forma-border bg-white p-4">
              <dt>
                <h3 className="text-base font-semibold text-gray-900">{faq.question}</h3>
              </dt>
              <dd className="mt-2 text-sm leading-relaxed text-forma-muted">{faq.answer}</dd>
            </div>
          ))}
        </dl>
      </section>

      {related.length > 0 ? (
        <section className="mt-8" aria-labelledby="related-guides-heading">
          <h2 id="related-guides-heading" className="text-lg font-semibold text-gray-900">
            Related guides
          </h2>
          <ul className="mt-4 space-y-3">
            {related.map((guide) => (
              <li key={guide.href}>
                <RelatedGuideLink href={guide.href} heading={guide.heading} category={guide.category} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-8 rounded-2xl border border-forma-border bg-white p-4 sm:p-5">
        <h2 className="text-lg font-semibold text-gray-900">Check the item in front of you</h2>
        <p className="mt-2 text-sm leading-relaxed text-forma-muted">
          {entry.priceEstimate.sources.length > 0
            ? "These prices are estimates. Scan a screenshot or paste a link for a buy, wait, or skip call on the item in front of you."
            : "This guide uses estimated prices for a kind of item. Scan a screenshot or paste a link for a buy, wait, or skip call on that specific find."}
        </p>
        <ScanYourOwn content={entry.slug} query={entry.itemName} className="mt-4" />
      </section>

      <div className="mt-8">
        <GuideEmailSignup source={guideEmailSource(entry.type)} />
      </div>
    </SeoFrame>
  );
}

export function WorthItGuideLink({ entry }: { entry: SeoPageEntry }) {
  return (
    <GuideIndexCard
      entry={{
        slug: entry.slug,
        itemName: entry.itemName,
        category: entry.category,
        verdict: entry.verdict,
        href: seoPagePath(entry),
        heading: seoPageHeading(entry),
        priceLabel: priceEstimateSentence(entry),
      }}
    />
  );
}
