import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  path: "/home",
  title: "Home · Forma",
  description: "Your Forma home. Scan a find and pick up recent buy, wait, or skip verdicts.",
});

export default function HomeLayout({ children }: { children: ReactNode }) {
  return children;
}
