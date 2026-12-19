import type { Metadata } from "next";
import { Suspense } from "react";
import { pageMetadata } from "@/lib/seo";
import { quotaPreviewFromSearch } from "@/lib/scan-limit";
import { ScanContent } from "./scan-content";

export const metadata: Metadata = pageMetadata({
  path: "/scan",
  title: "Scan a find — Forma",
  description:
    "Upload a screenshot, paste a product link, or describe a piece. Get prices, dupes, and a buy, wait, or skip verdict — or check whether to keep, return, or exchange something you already have.",
});

export default async function ScanPage({ searchParams }: PageProps<"/scan">) {
  const params = await searchParams;
  const quotaPreview = quotaPreviewFromSearch(params.quotaPreview, process.env.VERCEL_ENV);

  return (
    <Suspense fallback={<div className="px-5 pt-12 text-sm text-forma-muted">Loading...</div>}>
      <ScanContent quotaPreview={quotaPreview} />
    </Suspense>
  );
}
