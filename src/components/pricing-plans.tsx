"use client";

import Link from "next/link";
import { PricingUpgradeResume } from "@/components/pricing-upgrade-resume";
import { useFormaPlusCheckout } from "@/hooks/use-forma-plus-checkout";
import {
  FREE_PLAN_NAME,
  FREE_PLAN_POINTS,
  FREE_PLAN_PRICE,
  PLUS_PLAN_CARD,
  PLUS_PLAN_NAME,
  PLUS_PLAN_POINTS,
  PLUS_RENEWAL,
  PRIMARY_SCAN_CTA,
  SECONDARY_UPGRADE_CTA,
  freePlanLead,
} from "@/lib/pricing-copy";
import { getFormaPlusPriceLabel } from "@/lib/stripe/public-config";

function Check() {
  return (
    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[11px] font-bold text-forma-primary">
      ✓
    </span>
  );
}

export function PricingUpgradeButton({ resumeCheckout = true }: { resumeCheckout?: boolean }) {
  const { isPlus, isAuthenticated, loading, pending, message, startCheckout } = useFormaPlusCheckout();

  const resume = resumeCheckout ? (
    <PricingUpgradeResume
      loading={loading}
      isAuthenticated={isAuthenticated}
      isPlus={isPlus}
      startCheckout={startCheckout}
    />
  ) : null;

  if (!loading && isPlus) {
    return (
      <div>
        {resume}
        <Link
          href="/profile"
          className="inline-flex w-full items-center justify-center rounded-2xl border border-forma-primary bg-white px-6 py-4 text-center text-base font-semibold text-forma-primary transition hover:bg-indigo-50"
        >
          You&apos;re on Forma Plus
        </Link>
      </div>
    );
  }

  return (
    <div>
      {resume}
      <button
        type="button"
        onClick={() => void startCheckout()}
        disabled={loading || pending}
        className="inline-flex w-full items-center justify-center rounded-2xl border border-forma-primary bg-white px-6 py-4 text-base font-semibold text-forma-primary transition hover:bg-indigo-50 disabled:opacity-60"
      >
        {pending ? "Redirecting…" : SECONDARY_UPGRADE_CTA}
      </button>
      {message ? (
        <p role="status" className="mt-2 text-center text-xs text-forma-muted">
          {message}
        </p>
      ) : null}
    </div>
  );
}

export function PricingPlans({ titleAs = "h3" }: { titleAs?: "h2" | "h3" }) {
  const Title = titleAs;
  const price = getFormaPlusPriceLabel();

  return (
    <div className="grid items-stretch gap-4 sm:grid-cols-2">
      <article className="flex flex-col rounded-3xl border border-forma-border bg-white p-5 sm:p-6">
        <Title className="text-sm font-bold uppercase tracking-widest text-forma-muted">
          {FREE_PLAN_NAME}
        </Title>
        <p className="mt-2 text-3xl font-bold text-gray-900">{FREE_PLAN_PRICE}</p>
        <p className="mt-1 text-xs text-forma-muted">No card required</p>
        <p className="mt-3 text-sm leading-relaxed text-gray-700">{freePlanLead()}</p>
        <ul className="mt-4 space-y-2.5">
          {FREE_PLAN_POINTS.map((point) => (
            <li key={point} className="flex items-start gap-2 text-sm text-gray-700">
              <Check />
              <span>{point}</span>
            </li>
          ))}
        </ul>
        <div className="mt-auto pt-6">
          <Link
            href="/scan"
            className="inline-flex w-full items-center justify-center rounded-2xl bg-forma-primary px-6 py-4 text-center text-base font-semibold text-white shadow-sm transition hover:bg-forma-primary-dark"
          >
            {PRIMARY_SCAN_CTA}
          </Link>
        </div>
      </article>

      <article className="flex flex-col rounded-3xl border border-indigo-200 bg-gradient-to-b from-indigo-50 to-white p-5 sm:p-6">
        <Title className="text-sm font-bold uppercase tracking-widest text-forma-primary">
          {PLUS_PLAN_NAME}
        </Title>
        <p className="mt-2 text-3xl font-bold text-gray-900">{price}</p>
        <p className="mt-1 text-xs text-forma-muted">Billed monthly</p>
        <p className="mt-3 text-sm leading-relaxed text-gray-700">{PLUS_PLAN_CARD}</p>
        <ul className="mt-4 space-y-2.5">
          {PLUS_PLAN_POINTS.map((point) => (
            <li key={point} className="flex items-start gap-2 text-sm text-gray-700">
              <Check />
              <span>{point}</span>
            </li>
          ))}
        </ul>
        <div className="mt-auto pt-6">
          <PricingUpgradeButton />
          <p className="mt-3 text-xs leading-relaxed text-forma-muted">{PLUS_RENEWAL}</p>
        </div>
      </article>
    </div>
  );
}
