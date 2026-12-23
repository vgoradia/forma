import { renderGuideOgImage, GUIDE_OG } from "@/lib/guide-og-card";
import { getSeoPage, isGuideServed, staticParamsFor } from "@/lib/seo-pages";

export const alt = "Forma worth-it guide";
export const size = { width: GUIDE_OG.width, height: GUIDE_OG.height };
export const contentType = GUIDE_OG.type;
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return staticParamsFor("worth-it");
}

export default async function OpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = getSeoPage("worth-it", slug);
  if (!isGuideServed(entry)) {
    return new Response("Not found", { status: 404 });
  }

  return renderGuideOgImage(entry);
}
