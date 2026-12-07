import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  path: "/onboarding",
  title: "Onboarding · Forma",
  description: "Get started with Forma. Scan a find and get a buy, wait, or skip verdict.",
});

export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return children;
}
