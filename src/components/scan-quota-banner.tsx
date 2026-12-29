"use client";

import { ScanLimitPanel } from "@/components/scan-limit-panel";
import { useFormaPlusCheckout } from "@/hooks/use-forma-plus-checkout";
import { useScanQuota } from "@/hooks/use-scan-quota";
import { useSubscriptionPlan } from "@/hooks/use-subscription-plan";
import { remainingScanLabel } from "@/lib/scan-quota";
import type { QuotaPreview } from "@/lib/scan-limit";
import type { ScanIntent } from "@/lib/types";
import { getFormaPlusPriceLabel } from "@/lib/stripe/public-config";
import { cn } from "@/lib/utils";

export function ScanQuotaBanner({
  className,
  showUpgradeLink = true,
  showActions = true,
  preview = null,
  intent = "buy_check",
}: {
  className?: string;
  showUpgradeLink?: boolean;
  showActions?: boolean;
  preview?: QuotaPreview | null;
  intent?: ScanIntent;
}) {
  const { plan, loading: planLoading } = useSubscriptionPlan();
  const quota = useScanQuota();
  const checkout = useFormaPlusCheckout();

  const remaining = preview ? preview.remaining : quota.remaining;
  const isGuest = preview ? preview.audience === "guest" : quota.isGuest;
  const loading = preview ? false : planLoading || quota.loading;

  if (loading || (!preview && plan === "plus")) return null;

  const atLimit = remaining <= 0;
  const label = remainingScanLabel(remaining);
  if (!atLimit && !label) return null;

  if (atLimit) {
    if (!showActions) {
      return (
        <div className={cn("rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm", className)}>
          <p className="font-medium text-gray-900">
            {isGuest ? "You've used your guest scans this month" : "You've used your free scans this month"}
          </p>
          <p className="mt-0.5 text-xs text-forma-muted">
            {isGuest
              ? "Sign in with Google or email for more free scans, and to save verdicts to your account."
              : "Forma Plus is unlimited scans with generous fair use. Cancel anytime."}
          </p>
        </div>
      );
    }

    return (
      <ScanLimitPanel
        kind={isGuest ? "guest" : "free"}
        returnTo="/scan"
        className={className}
      />
    );
  }

  const price = getFormaPlusPriceLabel();

  return (
    <div className={cn("rounded-2xl border border-forma-border bg-white px-4 py-3 text-sm text-gray-700", className)}>
      <p className="font-medium text-gray-900">{label}</p>
      <p className="mt-0.5 text-xs text-forma-muted">
        {isGuest && remaining === 1
          ? "Sign in with Google or email when you want more free scans."
          : intent === "return_check"
            ? "Each scan gives you a keep / return / exchange call with prices and dupes."
            : "Each scan gives you a buy / wait / skip verdict with prices and dupes."}
      </p>
      {showUpgradeLink && !isGuest && (
        <button
          type="button"
          onClick={() => void checkout.startCheckout()}
          disabled={checkout.pending}
          className="mt-2 text-left text-xs font-semibold text-forma-primary hover:underline disabled:opacity-60"
        >
          {checkout.pending ? "Redirecting…" : `Go unlimited with Forma Plus · ${price} →`}
        </button>
      )}
    </div>
  );
}
