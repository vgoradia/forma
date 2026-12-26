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
  DUPES_INDEX_DESCRIPTION,
  dupesIndexMetadata,
  dupesIndexStructuredData,
  isSeoIndexServed,
  publishedGuides,
} from "@/lib/seo-pages";

export const dynamic = "force-static";

export const metadata: Metadata = dupesIndexMetadata();

export default function DupesIndexPage() {
  if (!isSeoIndexServed("dupes")) notFound();
  const published = publishedGuides("dupes");

  return (
    <SeoFrame jsonLd={dupesIndexStructuredData()}>
      <p className="text-sm font-medium text-forma-primary">Dupes</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">Dupes</h1>
      <p className="mt-4 text-base leading-relaxed text-forma-muted">{DUPES_INDEX_DESCRIPTION}</p>

      {published.length > 0 ? (
        <GuideIndexBrowser entries={guideIndexCards(published)} searchLabel="Search dupes guides" />
      ) : (
        <p className="mt-8 rounded-2xl border border-forma-border bg-white p-4 text-sm leading-relaxed text-forma-muted">
          No guides are published yet. Each one is reviewed before it is listed here.
        </p>
      )}

      <div className="mt-8">
        <ScanYourOwn content="dupes" />
      </div>

      <GuideConversionCards source={guideEmailSource("hub")} />
    </SeoFrame>
  );
}
