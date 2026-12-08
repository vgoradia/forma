import Link from "next/link";
import type { Metadata } from "next";
import { LogoMark } from "@/components/logo";
import { MarketingHeader } from "@/components/marketing-header";
import { PricingPlans } from "@/components/pricing-plans";
import { ProductImage } from "@/components/product-image";
import { SiteFooter } from "@/components/site-footer";
import { EmailSignupForm } from "@/components/email-signup-form";
import { absoluteUrl } from "@/lib/seo";
import { getAppUrl } from "@/lib/app-url";
import { formaPlusOfferAmount, pricingIntro } from "@/lib/pricing-copy";
import { GUEST_SCANS_PER_MONTH } from "@/lib/scan-quota";
import { getFormaPlusPriceLabel } from "@/lib/stripe/public-config";
import {
  Camera,
  Tag,
  Share2,
  ArrowRight,
  CheckCircle2,
  Users,
} from "lucide-react";
import { sampleVerdictPreview } from "@/lib/sample-verdict";

const features = [
  {
    icon: Camera,
    title: "Scan the find",
    description: "Screenshot from TikTok, a Pinterest pin, or paste any product link.",
  },
  {
    icon: Tag,
    title: "Get the verdict",
    description: "Buy, wait, or skip — with prices, dupes, and review signal in one card.",
  },
  {
    icon: Share2,
    title: "Share the call",
    description: "Send your verdict to friends before anyone impulse-buys.",
  },
];

const steps = [
  { step: "1", title: "Scan", description: "Screenshot, link, or quick description" },
  { step: "2", title: "Verdict", description: "Buy · Wait · Skip with prices & dupes" },
  { step: "3", title: "Act", description: "Buy, wait, or move on" },
];

const proof = [
  { icon: Tag, label: "Prices & dupes", detail: "Compare stores side by side" },
  { icon: Users, label: `${GUEST_SCANS_PER_MONTH} free guest scans`, detail: "No account required" },
  { icon: CheckCircle2, label: "Buy / Wait / Skip", detail: "Clear AI verdict" },
];

export const metadata: Metadata = {
  alternates: { canonical: absoluteUrl("/") },
  openGraph: { url: absoluteUrl("/") },
};

export default function LandingPage() {
  const appUrl = getAppUrl();
  const sample = sampleVerdictPreview();
  const plusAmount = formaPlusOfferAmount(getFormaPlusPriceLabel());
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Forma",
    url: appUrl,
    description:
      "Buy-or-skip for viral fashion. Scan a find and get prices, dupes, and a buy / wait / skip verdict.",
    applicationCategory: "ShoppingApplication",
    operatingSystem: "Web",
    offers: [
      {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      ...(plusAmount
        ? [
            {
              "@type": "Offer",
              price: plusAmount,
              priceCurrency: "USD",
            },
          ]
        : []),
    ],
  };

  return (
    <div className="min-h-screen bg-[#f9fafb]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <MarketingHeader priority />

      <main>
        <section className="relative overflow-hidden px-5 pb-10 pt-4 sm:px-8 sm:pb-24 sm:pt-20 lg:pb-32">
          <div className="pointer-events-none absolute inset-0 -z-10">
            <div className="absolute left-1/2 top-0 h-[480px] w-[720px] -translate-x-1/2 rounded-full bg-indigo-100/60 blur-3xl" />
          </div>

          <div className="mx-auto max-w-6xl">
            <div className="grid items-center gap-4 sm:gap-12 lg:grid-cols-2 lg:gap-16">
              <div>
                <p className="mb-2 inline-flex items-center gap-2.5 rounded-full border border-indigo-100 bg-white py-1.5 pl-1.5 pr-3.5 text-sm text-indigo-700 sm:mb-4">
                  <LogoMark sizePx={28} className="!rounded-lg" priority />
                  The buy-or-skip button for viral fashion
                </p>
                <h1 className="text-4xl font-bold tracking-tight text-gray-900 sm:text-5xl lg:text-6xl">
                  Should you buy it?
                  <span className="mt-1 block text-forma-primary sm:mt-2">Forma decides.</span>
                </h1>
                <p className="mt-3 max-w-xl text-base leading-snug text-forma-muted sm:mt-6 sm:text-lg sm:leading-relaxed">
                  Before you check out on impulse, scan the screenshot or paste the link. Get one verdict (buy, wait or
                  skip) with prices, dupes and why.
                </p>
                <div className="mt-4 flex flex-col gap-2.5 sm:mt-8 sm:flex-row sm:gap-3">
                  <Link
                    href="/scan"
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-forma-primary px-6 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-forma-primary-dark sm:py-4"
                  >
                    Scan a find free
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/analysis/demo"
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-forma-border bg-white px-6 py-3 text-base font-semibold text-gray-700 transition hover:bg-gray-50 sm:py-4"
                  >
                    See a sample
                  </Link>
                </div>
                <p className="mt-2 text-sm leading-snug text-forma-muted sm:mt-4">
                  Sign in with Google or try as guest • Works on mobile & desktop
                </p>

                <div className="mt-3 grid grid-cols-3 gap-2 sm:mt-8 sm:gap-3">
                  {proof.map(({ icon: Icon, label, detail }) => (
                    <div key={label} className="min-w-0 rounded-xl border border-forma-border bg-white p-2 sm:p-3">
                      <Icon className="mb-1 h-4 w-4 text-forma-primary" />
                      <p className="text-xs font-semibold leading-snug text-gray-900">{label}</p>
                      <p className="text-[10px] leading-snug text-forma-muted">{detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              <Link
                href="/analysis/demo"
                className="block rounded-3xl border border-forma-border bg-white p-3 shadow-lg shadow-indigo-100/50 transition hover:shadow-xl sm:p-6 lg:p-8"
              >
                <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 sm:mb-4">
                  <span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-medium text-violet-700">
                    Sample verdict
                  </span>
                  <span className="text-xs text-forma-muted">Sample · estimated prices →</span>
                </div>
                <div className="flex items-start gap-3 sm:grid sm:grid-cols-5 sm:gap-4">
                  <ProductImage
                    src={sample.imageUrl}
                    alt={sample.title}
                    fit="cover"
                    className="h-28 w-28 shrink-0 rounded-2xl sm:col-span-2 sm:h-full sm:min-h-[220px] sm:w-full"
                  />
                  <div className="min-w-0 flex-1 space-y-2 sm:col-span-3 sm:space-y-3">
                    <div>
                      <p className="text-xs text-forma-muted">{sample.title}</p>
                      <p className="text-xl font-bold text-emerald-700 sm:text-2xl">{sample.priceLabel}</p>
                      <p className="text-sm text-gray-600">at {sample.retailer}</p>
                      <p className="text-[11px] text-forma-muted">AI sample — not a live {sample.retailer} price</p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">
                      {sample.matchPercent}% match • Sample buy
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      {sample.scores.map((s) => (
                        <div key={s.label} className="rounded-xl bg-gray-50 p-2">
                          <p className="text-lg font-semibold text-gray-900">{s.score}</p>
                          <p className="text-[10px] text-forma-muted">{s.label}</p>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-forma-muted">{sample.footnote}</p>
                  </div>
                </div>
              </Link>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-24 border-y border-forma-border bg-white px-5 py-16 sm:px-8 sm:py-20">
          <div className="mx-auto max-w-6xl text-center">
            <h2 className="text-3xl font-bold text-gray-900 sm:text-4xl">How Forma works</h2>
            <p className="mt-3 text-forma-muted">Three steps. One decision.</p>
            <div className="mt-12 grid gap-8 md:grid-cols-3">
              {steps.map((s) => (
                <div key={s.step} className="flex flex-col items-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-forma-primary text-lg font-bold text-white">
                    {s.step}
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-gray-900">{s.title}</h3>
                  <p className="mt-2 text-sm text-forma-muted">{s.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="why-forma" className="scroll-mt-24 px-5 py-16 sm:px-8 sm:py-20">
          <div className="mx-auto max-w-6xl">
            <div className="mb-12 text-center">
              <h2 className="text-3xl font-bold text-gray-900 sm:text-4xl">
                Lens finds it. Forma tells you if it&apos;s worth it.
              </h2>
              <p className="mt-3 text-forma-muted">
                One job: stop expensive impulse buys from social feeds.
              </p>
            </div>
            <div className="mx-auto grid max-w-4xl gap-6 sm:grid-cols-3">
              {features.map(({ icon: Icon, title, description }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-forma-border bg-white p-6 transition hover:border-indigo-200 hover:shadow-md"
                >
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100">
                    <Icon className="h-5 w-5 text-forma-primary" />
                  </div>
                  <h3 className="font-semibold text-gray-900">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-forma-muted">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="pricing" className="scroll-mt-24 border-y border-forma-border bg-white px-5 py-12 sm:px-8 sm:py-16">
          <div className="mx-auto max-w-4xl">
            <div className="mx-auto mb-8 max-w-2xl text-center">
              <h2 className="text-3xl font-bold text-gray-900 sm:text-4xl">Pricing</h2>
              <p className="mt-3 text-forma-muted">{pricingIntro()}</p>
            </div>
            <PricingPlans />
          </div>
        </section>

        <section className="px-5 pb-4 sm:px-8" aria-label="Email updates">
          <div className="mx-auto max-w-xl">
            <EmailSignupForm source="landing" />
          </div>
        </section>

        <section className="px-5 pb-16 sm:px-8 sm:pb-24">
          <div className="mx-auto max-w-4xl rounded-3xl bg-forma-primary px-8 py-14 text-center text-white sm:px-12">
            <h2 className="text-3xl font-bold sm:text-4xl">Buy with confidence — or skip with confidence.</h2>
            <p className="mx-auto mt-4 max-w-2xl text-white">
              {GUEST_SCANS_PER_MONTH} free guest scans a month. Scan a screenshot and share your verdict before anyone
              else checks out.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/scan"
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-8 py-4 text-base font-semibold text-forma-primary transition hover:shadow-lg"
              >
                Scan a find free
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/analysis/demo"
                className="inline-flex items-center gap-2 rounded-2xl border border-white/30 px-8 py-4 text-base font-semibold text-white transition hover:bg-white/10"
              >
                See a sample verdict
              </Link>
            </div>
          </div>
        </section>

      </main>
      <SiteFooter />
    </div>
  );
}
