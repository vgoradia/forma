"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import { RecoveryPage } from "@/components/recovery-page";
import "./globals.css";

export default function GlobalError({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-full">
        <title>Something went wrong — Forma</title>
        <RecoveryPage
          title="Something went wrong"
          message="Forma hit an unexpected error. Scan a find, go home, or try again."
          onRetry={() => {
            if (retry) retry();
            else reset?.();
          }}
        />
      </body>
    </html>
  );
}
