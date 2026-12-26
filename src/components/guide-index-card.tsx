import Link from "next/link";
import { SeoVerdictBadge } from "@/components/seo-verdict-badge";
import type { GuideIndexCardData } from "@/lib/guide-index-filter";

export function GuideIndexCard({ entry }: { entry: GuideIndexCardData }) {
  return (
    <Link
      href={entry.href}
      className="block rounded-2xl border border-forma-border bg-white p-4 transition hover:border-indigo-200"
    >
      <span className="flex flex-wrap items-center gap-2">
        <SeoVerdictBadge verdict={entry.verdict} />
        <span className="text-xs font-medium text-forma-muted">{entry.category}</span>
      </span>
      <h2 className="mt-2 text-lg font-semibold text-gray-900">{entry.heading}</h2>
      <span className="mt-2 block text-sm leading-relaxed text-forma-muted">{entry.priceLabel}</span>
    </Link>
  );
}
