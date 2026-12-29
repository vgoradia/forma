"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { SignInOptions } from "@/components/auth-ui";
import { useAuth } from "@/components/auth-provider";
import { getAuthSiteOrigin } from "@/lib/app-url";
import { nextRequestsPlusCheckout, safeSameOriginPath } from "@/lib/plus-checkout";

export function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const origin = getAuthSiteOrigin();
  const next = safeSameOriginPath(rawNext, "/home", origin);
  const guestNext = safeSameOriginPath(rawNext, "/scan", origin);
  const continueToCheckout = nextRequestsPlusCheckout(rawNext);
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && user) {
      router.replace(next);
    }
  }, [loading, user, next, router]);

  return (
    <>
      <h1 className="text-2xl font-bold text-gray-900">Sign in to Forma</h1>
      <p className="mt-2 text-sm leading-relaxed text-forma-muted">
        {continueToCheckout
          ? "Sign in to continue to Forma Plus checkout."
          : "Sign in with Google or email for more free scans. Verdicts save to your account. Guests can still scan free — no account required."}
      </p>

      <div className="mt-8 space-y-3">
        <SignInOptions redirectTo={next} />
        <Link
          href={guestNext}
          className="flex w-full items-center justify-center rounded-2xl border border-forma-border bg-white py-3.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
        >
          Try without signing in
        </Link>
      </div>

      <p className="mt-4 text-center text-xs text-forma-muted">
        Sign-in creates your account automatically and saves your scan history to it.
      </p>
    </>
  );
}
