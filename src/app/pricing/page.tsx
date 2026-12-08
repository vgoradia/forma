import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeader } from "@/components/marketing-header";
import { PricingPlans } from "@/components/pricing-plans";
import { SiteFooter } from "@/components/site-footer";
import { PRICING_NOTES, pricingIntro, pricingMetaDescription } from "@/lib/pricing-copy";
import { pageMetadata } from "@/lib/seo";
import { getFormaPlusPriceLabel } from "@/lib/stripe/public-config";

const description = pricingMetaDescription(getFormaPlusPriceLabel());

export const metadata: Metadata = {
  ...pageMetadata({
    path: "/pricing",
    title: "Pricing — Forma",
    description,
  }),
  twitter: {
    card: "summary_large_image",
    title: "Pricing — Forma",
    description,
  },
};

export default function PricingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#f9fafb]">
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
        <section className="mt-10 rounded-2xl border border-forma-border bg-white p-5 sm:p-6">
          <h2 className="text-base font-semibold text-gray-900">Good to know</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-gray-700">
            {PRICING_NOTES.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-forma-muted">
            Subscription terms are in the{" "}
            <Link href="/terms" className="font-medium text-forma-primary hover:underline">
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
