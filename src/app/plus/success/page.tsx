"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { LogoWordmark } from "@/components/logo";
import { useAuth } from "@/components/auth-provider";
import { trackEvent } from "@/lib/analytics";
import { checkoutReturnPath } from "@/lib/checkout-return";
import { upgradeScanPersistence } from "@/lib/scan-upgrade-draft";
import { planPlusHandoff, type PlusActivation } from "@/lib/scan-upgrade-resume";

const PLUS_STATUS_ATTEMPTS = 8;
const PLUS_STATUS_DELAY_MS = 1500;

function usePlusActivation(enabled: boolean): PlusActivation {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;
  const [result, setResult] = useState<{ userId: string; status: PlusActivation } | null>(null);

  useEffect(() => {
    if (!enabled || loading || !userId) return;

    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const watchedUserId = userId;

    const check = async () => {
      attempts += 1;
      try {
        const res = await fetch("/api/stripe/subscription-status", { cache: "no-store" });
        const data = (await res.json()) as { plan?: string };
        if (cancelled) return;
        if (data.plan === "plus") {
          setResult({ userId: watchedUserId, status: "active" });
          return;
        }
      } catch {
        if (cancelled) return;
      }
      if (attempts >= PLUS_STATUS_ATTEMPTS) {
        setResult({ userId: watchedUserId, status: "unconfirmed" });
        return;
      }
      timer = setTimeout(() => {
        void check();
      }, PLUS_STATUS_DELAY_MS);
    };

    void check();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [enabled, loading, userId]);

  if (!enabled) return "idle";
  if (loading) return "checking";
  if (!userId) return "unconfirmed";
  const status = result?.userId === userId ? result.status : "idle";
  return status === "idle" ? "checking" : status;
}

function PlusSuccessContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const returnTo = checkoutReturnPath(searchParams.get("returnTo"));
  const [hasDraft, setHasDraft] = useState<boolean | null>(returnTo ? null : false);
  const plus = usePlusActivation(Boolean(returnTo));

  useEffect(() => {
    trackEvent("plus_subscribed", { source: "success_page" });
  }, []);

  useEffect(() => {
    if (!returnTo) return;
    let cancelled = false;
    void upgradeScanPersistence()
      .peek()
      .then((draft) => {
        if (!cancelled) setHasDraft(draft !== null);
      })
      .catch(() => {
        if (!cancelled) setHasDraft(false);
      });
    return () => {
      cancelled = true;
    };
  }, [returnTo]);

  const handoff = planPlusHandoff({
    authLoading,
    signedIn: Boolean(user),
    plus,
    returnTo,
    hasDraft,
  });
  const autoHref = handoff.type === "resume" ? handoff.href : handoff.type === "profile" ? "/profile" : null;
  const autoDelay = handoff.type === "profile" ? 4000 : 700;

  useEffect(() => {
    if (!autoHref) return;
    const timer = setTimeout(() => {
      router.replace(autoHref);
    }, autoDelay);
    return () => clearTimeout(timer);
  }, [autoHref, autoDelay, router]);

  const confirming = Boolean(returnTo) && handoff.type === "wait";

  return (
    <div className="flex min-h-screen flex-col bg-[#f9fafb]">
      <header className="border-b border-forma-border bg-white px-5 py-4 sm:px-8">
        <Link href="/">
          <LogoWordmark size="md" />
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-5 py-12 text-center sm:px-8">
        <CheckCircle2 className="h-14 w-14 text-emerald-500" />
        <h1 className="mt-4 text-2xl font-bold text-gray-900">Welcome to Forma Plus</h1>
        <p className="mt-2 text-sm leading-relaxed text-forma-muted">
          {handoff.type === "resume"
            ? "Your subscription is active. We'll open the scan you just saved."
            : "Your subscription is active. Unlimited scans and Plus features unlock as we ship them."}
        </p>
        {confirming && (
          <p role="status" className="mt-3 text-sm text-forma-muted">
            Confirming your Forma Plus subscription…
          </p>
        )}
        {handoff.type === "stay" && returnTo && (
          <p role="status" className="mt-3 text-sm leading-relaxed text-forma-muted">
            We&apos;re still confirming Forma Plus. Your scan stays on this device. Refresh this page in a moment to
            continue it. Refreshing won&apos;t start checkout again.
          </p>
        )}
        {handoff.type === "resume" ? (
          <Link
            href={handoff.href}
            className="mt-8 inline-flex rounded-2xl bg-forma-primary px-6 py-3.5 text-sm font-semibold text-white"
          >
            See your verdict
          </Link>
        ) : confirming ? (
          <Link href="/profile" className="mt-8 text-sm font-medium text-forma-muted underline-offset-2 hover:underline">
            Go to profile
          </Link>
        ) : (
          <Link
            href="/profile"
            className="mt-8 inline-flex rounded-2xl bg-forma-primary px-6 py-3.5 text-sm font-semibold text-white"
          >
            Go to profile
          </Link>
        )}
      </main>
    </div>
  );
}

export default function PlusSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f9fafb] text-sm text-forma-muted">
          Loading…
        </div>
      }
    >
      <PlusSuccessContent />
    </Suspense>
  );
}
