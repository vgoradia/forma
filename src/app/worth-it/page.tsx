import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideIndexBrowser } from "@/components/guide-index-browser";
import {
  GuideConversionCards,
  ScanYourOwn,
  SeoFrame,
  guideEmailSource,
} from "@/components/seo-landing-page";
import { guideIndexCards } from "@/lib/guide-index-cards";
import {
  isSeoIndexServed,
  publishedWorthItPages,
  worthItIndexMetadata,
  worthItIndexStructuredData,
  WORTH_IT_INDEX_DESCRIPTION,
} from "@/lib/seo-pages";

export const dynamic = "force-static";

export const metadata: Metadata = worthItIndexMetadata();

export default function WorthItIndexPage() {
  if (!isSeoIndexServed("worth-it")) notFound();
  const published = publishedWorthItPages();

  return (
    <SeoFrame jsonLd={worthItIndexStructuredData()}>
      <p className="text-sm font-medium text-forma-primary">Worth it</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">Is it worth it?</h1>
      <p className="mt-4 text-base leading-relaxed text-forma-muted">{WORTH_IT_INDEX_DESCRIPTION}</p>

      {published.length > 0 ? (
        <GuideIndexBrowser entries={guideIndexCards(published)} searchLabel="Search worth-it guides" />
      ) : (
        <p className="mt-8 rounded-2xl border border-forma-border bg-white p-4 text-sm leading-relaxed text-forma-muted">
          No guides are published yet. Each one is reviewed before it is listed here.
        </p>
      )}

      <div className="mt-8">
        <ScanYourOwn content="worth-it" />
      </div>

      <GuideConversionCards source={guideEmailSource("hub")} />
    </SeoFrame>
  );
}
