"use client";

import { useRef } from "react";
import { SignInOptions } from "@/components/auth-ui";
import { useFormaPlusCheckout } from "@/hooks/use-forma-plus-checkout";
import { SCAN_UPGRADE_RESUME_PATH } from "@/lib/checkout-return";
import { FORMA_PLUS_PERKS } from "@/lib/plus-perks";
import { PLUS_RENEWAL } from "@/lib/pricing-copy";
import { FAIR_USE_LIMIT_MESSAGE } from "@/lib/scan-quota";
import { GUEST_SIGN_IN_BENEFITS, GUEST_SIGN_IN_LABEL, GUEST_SIGN_IN_LEAD, type ScanLimitKind } from "@/lib/scan-limit";
import { flushScanDraft, readScanDraft, type ScanDraft } from "@/lib/scan-draft";
import { preferRicherDraft } from "@/lib/scan-upgrade-draft";
import { saveUpgradeScanFromLimit } from "@/lib/scan-upgrade-resume";
import { getFormaPlusPriceLabel } from "@/lib/stripe/public-config";
import { cn } from "@/lib/utils";

export function ScanLimitPanel({
  kind,
  returnTo = "/scan",
  preserveInput = false,
  resumeAfterUpgrade = false,
  getPendingDraft,
  className,
}: {
  kind: ScanLimitKind;
  returnTo?: string;
  preserveInput?: boolean;
  resumeAfterUpgrade?: boolean;
  getPendingDraft?: () => ScanDraft | null;
  className?: string;
}) {
  const checkout = useFormaPlusCheckout();
  const upgradeLock = useRef(false);

  const onUpgrade = () => {
    if (upgradeLock.current || checkout.pending) return;
    upgradeLock.current = true;
    void (async () => {
      try {
        if (resumeAfterUpgrade) {
          await flushScanDraft();
          await saveUpgradeScanFromLimit(preferRicherDraft(getPendingDraft?.() ?? null, readScanDraft()));
          const started = await checkout.startCheckout({ returnTo: SCAN_UPGRADE_RESUME_PATH });
          if (!started) upgradeLock.current = false;
          return;
        }
        const started = await checkout.startCheckout();
        if (!started) upgradeLock.current = false;
      } catch {
        upgradeLock.current = false;
      }
    })();
  };

  if (kind === "fair_use") {
    return (
      <section
        aria-labelledby="scan-limit-title"
        className={cn("rounded-2xl border border-forma-border bg-white px-4 py-4 text-sm", className)}
      >
        <h2 id="scan-limit-title" className="text-base font-semibold text-gray-900">
          You&apos;ve reached this month&apos;s fair-use limit
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-forma-muted">{FAIR_USE_LIMIT_MESSAGE}</p>
      </section>
    );
  }

  if (kind === "guest") {
    return (
      <section
        aria-labelledby="scan-limit-title"
        data-scan-return={returnTo}
        className={cn("rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4", className)}
      >
        <h2 id="scan-limit-title" className="text-base font-semibold text-gray-900">
          You&apos;ve used your guest scans this month
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-amber-950">{GUEST_SIGN_IN_LEAD}</p>
        <ul className="mt-3 space-y-1.5">
          {GUEST_SIGN_IN_BENEFITS.map((benefit) => (
            <li key={benefit} className="flex items-start gap-2 text-sm font-medium text-gray-900">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-100 text-[11px] text-amber-900">
                ✓
              </span>
              <span>{benefit}</span>
            </li>
          ))}
        </ul>
        {preserveInput ? (
          <p className="mt-3 text-sm leading-relaxed text-amber-950">
            A screenshot, link, or description you add below stays on this page.
          </p>
        ) : null}
        <SignInOptions
          redirectTo={returnTo}
          googleLabel={GUEST_SIGN_IN_LABEL}
          googleVariant="primary"
          className="mt-4"
          onBeforeSignIn={flushScanDraft}
        />
      </section>
    );
  }

  const price = getFormaPlusPriceLabel();

  return (
    <section
      aria-labelledby="scan-limit-title"
      className={cn(
        "rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-600 via-violet-600 to-indigo-700 px-4 py-5 text-white shadow-lg shadow-indigo-200/60",
        className
      )}
    >
      <p className="text-xs font-bold uppercase tracking-widest text-indigo-100">Forma Plus</p>
      <h2 id="scan-limit-title" className="mt-1 text-lg font-bold leading-snug">
        You&apos;ve used your free scans this month
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-indigo-50">
        Forma Plus is unlimited scans with generous fair use.
      </p>
      <ul className="mt-4 space-y-2">
        {FORMA_PLUS_PERKS.map((perk) => (
          <li key={perk} className="flex items-start gap-2 text-sm font-medium text-white">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-[11px]">
              ✓
            </span>
            <span>{perk}</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onUpgrade}
        disabled={checkout.pending || checkout.loading}
        className="mt-5 flex w-full items-center justify-center rounded-2xl bg-white px-4 py-4 text-center text-base font-bold leading-snug text-forma-primary shadow-lg disabled:opacity-60"
      >
        {checkout.pending ? "Redirecting…" : `Get Forma Plus · ${price}`}
      </button>
      <p className="mt-3 text-xs leading-relaxed text-indigo-100">{PLUS_RENEWAL}</p>
      {checkout.message && <p className="mt-2 text-sm text-white">{checkout.message}</p>}
    </section>
  );
}
