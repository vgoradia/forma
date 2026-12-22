import Link from "next/link";
import { SeoVerdictBadge } from "@/components/seo-landing-page";
import { PRICING_EXAMPLES_HEADING, PRICING_EXAMPLES_INTRO } from "@/lib/pricing-copy";
import { pricingExampleVerdicts } from "@/lib/pricing-examples";

export function PricingExampleVerdicts() {
  const examples = pricingExampleVerdicts();

  return (
    <section className="mt-12" aria-labelledby="pricing-examples-heading">
      <h2 id="pricing-examples-heading" className="text-xl font-semibold text-gray-900">
        {PRICING_EXAMPLES_HEADING}
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-forma-muted">{PRICING_EXAMPLES_INTRO}</p>
      <ul className="mt-5 grid gap-4 md:grid-cols-3">
        {examples.map((example) => (
          <li key={example.slug}>
            <article className="flex h-full min-w-0 flex-col rounded-2xl border border-forma-border bg-white p-5">
              <SeoVerdictBadge verdict={example.verdict} />
              <h3 className="mt-3 text-base font-semibold leading-snug text-gray-900">{example.itemName}</h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-700">{example.headline}</p>
              <p className="mt-3 text-xs leading-relaxed text-forma-muted">{example.priceNote}</p>
              <Link
                href={example.href}
                className="tap-text mt-auto inline-flex min-h-11 items-center pt-4 text-sm font-semibold text-forma-primary hover:underline"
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
