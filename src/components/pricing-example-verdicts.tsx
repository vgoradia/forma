import Link from "next/link";
import { SeoVerdictBadge } from "@/components/seo-landing-page";
import { PRICING_EXAMPLES_HEADING, PRICING_EXAMPLES_INTRO } from "@/lib/pricing-copy";
import { pricingExampleVerdicts } from "@/lib/pricing-examples";

export function PricingExampleVerdicts() {
  const examples = pricingExampleVerdicts();

  return (
    <section className="mt-8" aria-labelledby="pricing-examples-heading">
      <h2 id="pricing-examples-heading" className="text-lg font-semibold text-gray-900 sm:text-xl">
        {PRICING_EXAMPLES_HEADING}
      </h2>
      <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-forma-muted">{PRICING_EXAMPLES_INTRO}</p>
      <ul className="mt-3 grid gap-3 md:grid-cols-3">
        {examples.map((example) => (
          <li key={example.slug}>
            <article className="flex h-full min-w-0 flex-col rounded-2xl border border-forma-border bg-white p-4">
              <SeoVerdictBadge verdict={example.verdict} />
              <h3 className="mt-2 text-sm font-semibold leading-snug text-gray-900 sm:text-base">{example.itemName}</h3>
              <p className="mt-1.5 text-sm leading-snug text-gray-700">{example.headline}</p>
              <p className="mt-2 text-xs leading-snug text-forma-muted">{example.priceNote}</p>
              <Link
                href={example.href}
                className="tap-text mt-auto inline-flex min-h-11 items-center pt-2 text-sm font-semibold text-forma-primary hover:underline"
              >
                Read the full verdict
              </Link>
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}
