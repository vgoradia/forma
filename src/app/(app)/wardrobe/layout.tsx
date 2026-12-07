import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  path: "/wardrobe",
  title: "Wardrobe · Forma",
  description: "Wardrobe matches learned from your Forma scans.",
});

export default function WardrobeLayout({ children }: { children: ReactNode }) {
  return children;
}
