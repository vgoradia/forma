"use client";

import Link from "next/link";
import { MarketingHeader } from "@/components/marketing-header";
import { SiteFooter } from "@/components/site-footer";

export function RecoveryActions({
  onRetry,
  retryLabel = "Try again",
}: {
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <div className="mt-8 flex w-full flex-col gap-3">
      <Link
        href="/scan"
        className="inline-flex min-h-11 w-full items-center justify-center rounded-2xl bg-forma-primary px-6 py-3 text-sm font-semibold text-white hover:bg-forma-primary-dark"
      >
        Scan a find
      </Link>
      <Link
        href="/"
        className="inline-flex min-h-11 w-full items-center justify-center rounded-2xl border border-forma-border bg-white px-6 py-3 text-sm font-semibold text-gray-700"
      >
        Home
      </Link>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 w-full items-center justify-center text-sm font-semibold text-forma-primary"
        >
          {retryLabel}
        </button>
      ) : null}
    </div>
  );
}

export function RecoveryPage({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#f9fafb]">
      <MarketingHeader />
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-5 py-12 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">{title}</h1>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-forma-muted">{message}</p>
        <RecoveryActions onRetry={onRetry} />
      </main>
      <SiteFooter />
    </div>
  );
}
