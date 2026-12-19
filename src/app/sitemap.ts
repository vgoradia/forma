import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";
import { indexableSeoSitemapEntries, type SeoPageEntry } from "@/lib/seo-pages";

const pages: Array<{
  path: string;
  changeFrequency: "weekly" | "monthly" | "yearly";
  priority: number;
}> = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/scan", changeFrequency: "weekly", priority: 0.9 },
  { path: "/keep-or-return", changeFrequency: "weekly", priority: 0.85 },
  { path: "/pricing", changeFrequency: "monthly", priority: 0.8 },
  { path: "/about", changeFrequency: "monthly", priority: 0.8 },
  { path: "/analysis/demo", changeFrequency: "weekly", priority: 0.8 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.4 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.4 },
  { path: "/affiliate-disclosure", changeFrequency: "yearly", priority: 0.4 },
];

export function buildSitemap(entries?: readonly SeoPageEntry[]): MetadataRoute.Sitemap {
  return [
    ...pages.map((page) => ({
      url: absoluteUrl(page.path),
      changeFrequency: page.changeFrequency,
      priority: page.priority,
    })),
    ...indexableSeoSitemapEntries(entries),
  ];
}

export default function sitemap(): MetadataRoute.Sitemap {
  return buildSitemap();
}
