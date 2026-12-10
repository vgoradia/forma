import type { Metadata } from "next";
import { RecoveryPage } from "@/components/recovery-page";

export const metadata: Metadata = {
  title: "Page not found — Forma",
  description: "That page isn't on Forma. Scan a find or go back home.",
};

export default function NotFound() {
  return (
    <RecoveryPage
      title="Page not found"
      message="That link may be outdated. Scan a find, or head home and start from there."
    />
  );
}
