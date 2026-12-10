"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import { RecoveryActions } from "@/components/recovery-page";
import { clearAllScans } from "@/lib/storage";

export default function AppError({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    console.error("Forma app error:", error instanceof Error ? error.name : "error");
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
    Sentry.captureException(error);
  }, [error]);

  const recover = () => {
    if (retry) retry();
    else reset?.();
  };

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-5 py-12 pb-28 text-center lg:pb-12">
      <div className="w-full max-w-md rounded-3xl border border-forma-border bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-lg font-semibold text-gray-900">This page couldn&apos;t load</h1>
        <p className="mt-2 text-sm leading-relaxed text-forma-muted">
          Something went wrong while loading your data. Scan a find, go home, or try this page again.
        </p>
        <RecoveryActions onRetry={recover} />
        <button
          type="button"
          onClick={() => {
            clearAllScans();
            recover();
          }}
          className="mt-2 inline-flex min-h-11 items-center justify-center text-sm font-medium text-forma-muted"
        >
          Reset saved scans
        </button>
      </div>
    </div>
  );
}
