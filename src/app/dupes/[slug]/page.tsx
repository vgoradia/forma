import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SeoLandingPage } from "@/components/seo-landing-page";
import { getSeoPage, isGuideServed, seoPageMetadata, seoRobots, staticParamsFor } from "@/lib/seo-pages";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return staticParamsFor("dupes");
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const entry = getSeoPage("dupes", slug);
  if (!isGuideServed(entry)) return { robots: seoRobots(false) };
  return seoPageMetadata(entry);
}

export default async function DupesGuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = getSeoPage("dupes", slug);
  if (!isGuideServed(entry)) notFound();
  return <SeoLandingPage entry={entry} />;
}
