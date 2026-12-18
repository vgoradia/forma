"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useSubscriptionPlan } from "@/hooks/use-subscription-plan";
import { useUserProfile } from "@/hooks/use-user-profile";
import { trackEvent } from "@/lib/analytics";
import { checkoutRequestInit } from "@/lib/checkout-return";
import { PLUS_CHECKOUT_RETURN_PATH, safeSameOriginPath } from "@/lib/plus-checkout";

export function useFormaPlusCheckout() {
  const router = useRouter();
  const profile = useUserProfile();
  const { plan, configured, loading } = useSubscriptionPlan();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const startCheckout = useCallback(async (options?: { returnTo?: string }): Promise<boolean> => {
    if (loading || pending) return false;

    if (plan !== "plus") {
      trackEvent("upgrade_clicked", { source: "plus_cta" });
    }

    if (!profile.isAuthenticated) {
      const next = safeSameOriginPath(PLUS_CHECKOUT_RETURN_PATH, "/home");
      router.push(`/login?next=${encodeURIComponent(next)}`);
      return false;
    }

    if (!configured) {
      setMessage("Billing is being set up — check back soon.");
      setTimeout(() => setMessage(null), 3500);
      return false;
    }

    if (plan === "plus") {
      setMessage("You're already on Forma Plus!");
      setTimeout(() => setMessage(null), 3000);
      return false;
    }

    setPending(true);
    setMessage("Redirecting to secure checkout…");
    trackEvent("checkout_started");

    try {
      const res = await fetch("/api/stripe/checkout", checkoutRequestInit(options?.returnTo));
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error ?? "Checkout failed");
      }
      window.location.href = data.url;
      return true;
    } catch {
      setMessage("Could not start checkout. Try again in a moment.");
      setPending(false);
      setTimeout(() => setMessage(null), 3500);
      return false;
    }
  }, [configured, loading, pending, plan, profile.isAuthenticated, router]);

  return {
    plan,
    isPlus: plan === "plus",
    isAuthenticated: profile.isAuthenticated,
    configured,
    loading,
    pending,
    message,
    startCheckout,
  };
}
