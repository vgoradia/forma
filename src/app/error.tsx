"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import { RecoveryPage } from "@/components/recovery-page";

export default function RootError({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    console.error("Forma error:", error instanceof Error ? error.name : "error");
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
    Sentry.captureException(error);
  }, [error]);

  return (
    <RecoveryPage
      title="Something went wrong"
      message="This page didn't load. You can scan a find, go home, or try the page again."
      onRetry={() => {
        if (retry) retry();
        else reset?.();
      }}
    />
  );
}
