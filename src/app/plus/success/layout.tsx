import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  path: "/plus/success",
  title: "Plus · Forma",
  description: "Your Forma Plus subscription is active.",
});

export default function PlusSuccessLayout({ children }: { children: ReactNode }) {
  return children;
}
