import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  path: "/alerts",
  title: "Alerts · Forma",
  description: "Price alerts on Forma. Price watches are not live yet.",
});

export default function AlertsLayout({ children }: { children: ReactNode }) {
  return children;
}
