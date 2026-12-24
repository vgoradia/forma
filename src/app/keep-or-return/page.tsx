import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, RefreshCcw, Tag, Undo2 } from "lucide-react";
import { EmailSignupForm } from "@/components/email-signup-form";
import { MarketingHeader } from "@/components/marketing-header";
import { SiteFooter } from "@/components/site-footer";
import { EMAIL_SIGNUP_SOURCES } from "@/lib/email-signup";
import {
  KEEP_OR_RETURN_EMAIL_HEADING,
  KEEP_OR_RETURN_EMAIL_HELPER,
  KEEP_OR_RETURN_FAQS,
  KEEP_OR_RETURN_GIFTS_HEADING,
  KEEP_OR_RETURN_GIFTS_INTRO,
  KEEP_OR_RETURN_SCAN_HREF,
  keepOrReturnMetadata,
  keepOrReturnPopularGifts,
  keepOrReturnStructuredData,
} from "@/lib/keep-or-return";
import { seoPagePath } from "@/lib/seo-pages";

export const metadata: Metadata = keepOrReturnMetadata();

const verdicts = [
  {
    icon: CheckCircle2,
    title: "Keep",
    detail: "The piece is worth holding onto versus current retail, quality, and review signal.",
    tone: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  {
    icon: Undo2,
    title: "Return",
    detail: "Value, quality, or review issues make sending it back the better call.",
    tone: "border-red-200 bg-red-50 text-red-700",
  },
  {
    icon: RefreshCcw,
    title: "Exchange",
    detail: "A different size, color, or a better dupe is the practical next step.",
    tone: "border-orange-200 bg-orange-50 text-orange-700",
  },
] as const;

const checks = [
  {
    icon: Tag,
    title: "Price estimates",
    detail: "See estimated prices for the same item, so a gift or recent buy can be judged against current retail.",
  },
  {
    icon: RefreshCcw,
    title: "Dupes and alternatives",
    detail: "If a closer match costs less, Forma flags it so exchange is a real option, not a guess.",
  },
  {
    icon: CheckCircle2,
    title: "Review signal",
    detail: "Quality notes, recurring complaints, and value scores help decide whether the item is worth keeping.",
  },
] as const;

export default function KeepOrReturnPage() {
  const jsonLd = keepOrReturnStructuredData();
  const gifts = keepOrReturnPopularGifts();

  return (
    <div className="flex min-h-screen flex-col bg-[#f9fafb]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <MarketingHeader />

      <main className="flex-1">
        <section className="px-5 pb-12 pt-10 sm:px-8 sm:pb-16 sm:pt-16">
          <div className="mx-auto max-w-3xl">
            <p className="text-sm font-medium text-forma-primary">Holiday returns · Dec 26 through mid-January</p>
            <h1 className="mt-3 text-4xl font-bold tracking-tight text-gray-900 sm:text-5xl">
              Keep or return?
              <span className="mt-1 block text-forma-primary">Forma decides.</span>
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-forma-muted sm:text-lg">
              Already bought it, or opened it as a gift? Scan the item for a clear Keep, Return, or Exchange call —
              with prices, dupes, and review signal in one card.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href={KEEP_OR_RETURN_SCAN_HREF}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-forma-primary px-6 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-forma-primary-dark"
              >
                Check a gift or buy
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/scan"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-forma-border bg-white px-6 py-3.5 text-base font-semibold text-gray-700 transition hover:bg-gray-50"
              >
                Still deciding whether to buy?
              </Link>
            </div>
          </div>
        </section>

        {gifts.length > 0 ? (
          <section className="border-y border-forma-border bg-white px-5 py-14 sm:px-8 sm:py-16" aria-labelledby="popular-gifts-heading">
            <div className="mx-auto max-w-5xl">
              <h2 id="popular-gifts-heading" className="text-3xl font-bold text-gray-900">
                {KEEP_OR_RETURN_GIFTS_HEADING}
              </h2>
              <p className="mt-3 max-w-2xl text-forma-muted">{KEEP_OR_RETURN_GIFTS_INTRO}</p>
              <ul className="mt-8 grid gap-4 sm:grid-cols-2">
                {gifts.map((gift) => (
                  <li key={gift.worthIt?.slug ?? gift.dupes?.slug} className="rounded-2xl border border-forma-border bg-[#f9fafb] p-5">
                    <h3 className="font-semibold text-gray-900">{gift.itemName}</h3>
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      {gift.worthIt ? (
                        <Link
                          href={seoPagePath(gift.worthIt)}
                          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-forma-border bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 transition hover:border-indigo-200"
                        >
                          Worth-it guide
                        </Link>
                      ) : null}
                      {gift.dupes ? (
                        <Link
                          href={seoPagePath(gift.dupes)}
                          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-forma-border bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 transition hover:border-indigo-200"
                        >
                          Dupes guide
                        </Link>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-sm text-forma-muted">
                More reviewed guides:{" "}
                <Link href="/worth-it" className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 font-semibold text-forma-primary hover:underline">
                  Worth it
                </Link>
                {" · "}
                <Link href="/dupes" className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 font-semibold text-forma-primary hover:underline">
                  Dupes
                </Link>
              </p>
            </div>
          </section>
        ) : null}

        <section className="px-5 py-10 sm:px-8 sm:py-12" aria-label="Email updates">
          <div className="mx-auto max-w-xl">
            <EmailSignupForm
              source={EMAIL_SIGNUP_SOURCES.keepOrReturn}
              heading={KEEP_OR_RETURN_EMAIL_HEADING}
              helper={KEEP_OR_RETURN_EMAIL_HELPER}
            />
          </div>
        </section>

        <section className="border-y border-forma-border bg-white px-5 py-14 sm:px-8 sm:py-16">
          <div className="mx-auto max-w-5xl">
            <h2 className="text-center text-3xl font-bold text-gray-900">Three calls. One scan.</h2>
            <p className="mx-auto mt-3 max-w-2xl text-center text-forma-muted">
              Keep or return uses the same Forma scan as buy, wait, or skip — framed for something you already have.
            </p>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {verdicts.map(({ icon: Icon, title, detail, tone }) => (
                <div key={title} className="rounded-2xl border border-forma-border bg-[#f9fafb] p-5">
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${tone}`}>
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {title}
                  </span>
                  <p className="mt-3 text-sm leading-relaxed text-forma-muted">{detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="px-5 py-14 sm:px-8 sm:py-16">
          <div className="mx-auto max-w-5xl">
            <h2 className="text-3xl font-bold text-gray-900">Same price, dupe, and review pipeline</h2>
            <p className="mt-3 max-w-2xl text-forma-muted">
              Forma still identifies the item, estimates current prices, looks for dupes, and reads review signal. The
              verdict answers a different question: should this stay with you?
            </p>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {checks.map(({ icon: Icon, title, detail }) => (
                <div key={title} className="rounded-2xl border border-forma-border bg-white p-5">
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100">
                    <Icon className="h-5 w-5 text-forma-primary" aria-hidden="true" />
                  </div>
                  <h3 className="font-semibold text-gray-900">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-forma-muted">{detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-forma-border bg-white px-5 py-14 sm:px-8 sm:py-16">
          <div className="mx-auto max-w-3xl">
            <h2 className="text-3xl font-bold text-gray-900">Keep, return, or exchange?</h2>
            <dl className="mt-8 space-y-5">
              {KEEP_OR_RETURN_FAQS.map((faq) => (
                <div key={faq.question} className="rounded-2xl border border-forma-border bg-[#f9fafb] p-5">
                  <dt className="font-semibold text-gray-900">{faq.question}</dt>
                  <dd className="mt-2 text-sm leading-relaxed text-forma-muted">{faq.answer}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="px-5 pb-16 sm:px-8 sm:pb-24">
          <div className="mx-auto max-w-4xl rounded-3xl bg-forma-primary px-8 py-14 text-center text-white sm:px-12">
            <h2 className="text-3xl font-bold sm:text-4xl">Scan it before the return window closes.</h2>
            <p className="mx-auto mt-4 max-w-2xl text-white">
              Upload a photo, paste a link, or describe the piece. Forma returns Keep, Return, or Exchange with the
              prices and dupes behind the call.
            </p>
            <div className="mt-8">
              <Link
                href={KEEP_OR_RETURN_SCAN_HREF}
                className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-white px-8 py-4 text-base font-semibold text-forma-primary transition hover:shadow-lg"
              >
                Keep or return?
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
