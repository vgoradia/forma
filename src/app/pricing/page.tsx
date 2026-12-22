import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeader } from "@/components/marketing-header";
import { PricingExampleVerdicts } from "@/components/pricing-example-verdicts";
import { PricingPlanComparison } from "@/components/pricing-plan-comparison";
import { PricingPlans } from "@/components/pricing-plans";
import { SiteFooter } from "@/components/site-footer";
import {
  PRICING_FAQ_HEADING,
  PRICING_NOTES,
  RETURNS_SEASON_BODY,
  RETURNS_SEASON_CTA,
  RETURNS_SEASON_EYEBROW,
  RETURNS_SEASON_HREF,
  RETURNS_SEASON_TITLE,
  pricingFaqs,
  pricingIntro,
  pricingMetaDescription,
} from "@/lib/pricing-copy";
import { pageMetadata, pricingStructuredData } from "@/lib/seo";
import { serializeJsonLd } from "@/lib/seo-pages";
import { getFormaPlusPriceLabel } from "@/lib/stripe/public-config";

const plusPrice = getFormaPlusPriceLabel();
const description = pricingMetaDescription(plusPrice);

export const metadata: Metadata = pageMetadata({
  path: "/pricing",
  title: "Pricing — Forma",
  description,
});

export default function PricingPage() {
  const faqs = pricingFaqs();
  const jsonLd = pricingStructuredData(plusPrice);

  return (
    <div className="flex min-h-screen flex-col bg-[#f9fafb]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <MarketingHeader current="pricing" />
      <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-12 sm:px-8 sm:py-16">
        <p className="text-sm font-medium text-forma-primary">Pricing</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
          Start free. Upgrade when you want more scans.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-forma-muted">{pricingIntro()}</p>
        <div className="mt-8">
          <PricingPlans titleAs="h2" />
        </div>

        <PricingExampleVerdicts />
        <PricingPlanComparison />

        <section className="mt-12 rounded-2xl border border-forma-border bg-white p-5 sm:p-6">
          <p className="text-sm font-medium text-forma-primary">{RETURNS_SEASON_EYEBROW}</p>
          <h2 className="mt-2 text-xl font-semibold text-gray-900">{RETURNS_SEASON_TITLE}</h2>
          <p className="mt-2 text-sm leading-relaxed text-forma-muted">{RETURNS_SEASON_BODY}</p>
          <Link
            href={RETURNS_SEASON_HREF}
            className="tap-text mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-forma-primary hover:underline"
          >
            {RETURNS_SEASON_CTA}
          </Link>
        </section>

        <section className="mt-12" aria-labelledby="pricing-faq-heading">
          <h2 id="pricing-faq-heading" className="text-xl font-semibold text-gray-900">
            {PRICING_FAQ_HEADING}
          </h2>
          <dl className="mt-5 space-y-4">
            {faqs.map((faq) => (
              <div key={faq.question} className="rounded-2xl border border-forma-border bg-white p-5">
                <dt className="font-semibold text-gray-900">{faq.question}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-forma-muted">{faq.answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-10 rounded-2xl border border-forma-border bg-white p-5 sm:p-6">
          <h2 className="text-base font-semibold text-gray-900">Good to know</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-gray-700">
            {PRICING_NOTES.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-forma-muted">
            Subscription terms are in the{" "}
            <Link href="/terms" className="tap-text font-medium text-forma-primary hover:underline">
              Terms of Service
            </Link>
            .
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
