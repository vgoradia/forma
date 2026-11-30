"use client";

import { startTransition, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AnalysisDetail } from "@/components/analysis-detail";
import { getScan, saveScan } from "@/lib/storage";
import type { ProductAnalysis } from "@/lib/types";
import { generateMockAnalysis } from "@/lib/mock-analysis";
import { sanitizeProductAnalysis } from "@/lib/scan-validation";
import { PageContainer } from "@/components/page-container";
import { getAnalysisHeroImage, fetchProductImageUrl } from "@/lib/product-images";
import { trackEvent } from "@/lib/analytics";

const DEMO_ANALYZED_AT = "2026-11-30T00:00:00.000Z";

function demoAnalysis(): ProductAnalysis {
  const analysis = sanitizeProductAnalysis(generateMockAnalysis("dress"));
  return { ...analysis, id: "demo", analyzedAt: DEMO_ANALYZED_AT };
}

function loadScan(id: string): {
  analysis: ProductAnalysis | null;
  imagePreview?: string;
} {
  if (id === "demo") {
    return { analysis: demoAnalysis() };
  }
  if (typeof window === "undefined") {
    return { analysis: null };
  }
  const stored = getScan(id);
  if (stored) {
    return { analysis: stored.analysis, imagePreview: stored.imagePreview };
  }
  return { analysis: null };
}

function AnalysisContent({ id }: { id: string }) {
  const isDemo = id === "demo";
  const [analysis, setAnalysis] = useState<ProductAnalysis | null>(() => (isDemo ? demoAnalysis() : null));
  const [imagePreview, setImagePreview] = useState<string | undefined>();
  const [hydrated, setHydrated] = useState(isDemo);
  const backfillAttempted = useRef(false);

  useEffect(() => {
    if (id === "demo") return;
    const loaded = loadScan(id);
    startTransition(() => {
      setAnalysis(loaded.analysis);
      setImagePreview(loaded.imagePreview);
      setHydrated(true);
    });
    backfillAttempted.current = false;
  }, [id]);

  useEffect(() => {
    if (id === "demo") {
      trackEvent("view_demo");
    }
  }, [id]);

  useEffect(() => {
    if (id === "demo" || !analysis || backfillAttempted.current) return;

    const hero = getAnalysisHeroImage(analysis, imagePreview);
    const missingAltIndexes = analysis.alternatives
      .map((alt, index) => (!alt.imageUrl?.trim() ? index : -1))
      .filter((index) => index >= 0);

    if (hero && missingAltIndexes.length === 0) return;

    backfillAttempted.current = true;
    let cancelled = false;

    void (async () => {
      let next = analysis;

      if (!hero) {
        const imageUrl = await fetchProductImageUrl(analysis);
        if (imageUrl && !cancelled) {
          next = {
            ...next,
            identifiedProduct: { ...next.identifiedProduct, imageUrl },
            lowestPrice: {
              ...next.lowestPrice,
              imageUrl: next.lowestPrice.imageUrl ?? imageUrl,
            },
          };
        }
      }

      if (missingAltIndexes.length > 0 && !cancelled) {
        const alternatives = [...next.alternatives];
        await Promise.all(
          missingAltIndexes.map(async (index) => {
            const alt = alternatives[index];
            const imageUrl = await fetchProductImageUrl(next, `${alt.brand} ${alt.name}`);
            if (imageUrl) {
              alternatives[index] = { ...alt, imageUrl };
            }
          })
        );
        next = { ...next, alternatives };
      }

      if (next === analysis || cancelled) return;

      setAnalysis(next);

      if (id !== "demo") {
        const stored = getScan(id);
        if (stored) {
          saveScan({ ...stored, analysis: next });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id, analysis, imagePreview]);

  if (!hydrated) {
    return (
      <PageContainer>
        <div className="animate-pulse space-y-4 py-8">
          <div className="h-8 w-48 rounded-lg bg-gray-200" />
          <div className="h-56 rounded-3xl bg-gray-100" />
          <div className="h-32 rounded-2xl bg-gray-100" />
        </div>
      </PageContainer>
    );
  }

  if (!analysis) {
    return (
      <PageContainer>
        <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
          <p className="text-sm text-forma-muted">This scan isn&apos;t on this device.</p>
          <p className="mt-1 max-w-sm text-xs text-forma-muted">
            Saved scans stay in the browser that ran them. A shared verdict link opens on any phone.
          </p>
          <div className="mt-5 flex flex-col items-center gap-2 sm:flex-row sm:justify-center sm:gap-4">
            <Link href="/scan" className="text-sm font-semibold text-forma-primary">
              Start a new scan
            </Link>
            <Link href="/analysis/demo" className="text-sm font-semibold text-forma-muted">
              View demo
            </Link>
          </div>
        </div>
      </PageContainer>
    );
  }

  return <AnalysisDetail analysis={analysis} imagePreview={imagePreview} scanId={id === "demo" ? undefined : id} />;
}

export default function AnalysisPage() {
  const params = useParams<{ id: string }>();
  return <AnalysisContent key={params.id} id={params.id} />;
}
