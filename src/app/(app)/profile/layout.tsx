import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  path: "/profile",
  title: "Profile · Forma",
  description: "Your Forma profile, Forma Plus, and account settings.",
});

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return children;
}
