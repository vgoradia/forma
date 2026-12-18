"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { runPlusCheckoutResume } from "@/lib/plus-checkout";

function PricingUpgradeResumeInner({
  loading,
  isAuthenticated,
  isPlus,
  startCheckout,
}: {
  loading: boolean;
  isAuthenticated: boolean;
  isPlus: boolean;
  startCheckout: () => Promise<void | boolean>;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const upgrade = searchParams.get("upgrade");
  const search = searchParams.toString();

  useEffect(() => {
    void runPlusCheckoutResume({
      pathname,
      upgrade,
      search,
      authenticated: isAuthenticated,
      loading,
      isPlus,
      strip: (href) => router.replace(href, { scroll: false }),
      startCheckout,
      redirect: (url) => {
        window.location.assign(url);
      },
    });
  }, [pathname, upgrade, search, isAuthenticated, loading, isPlus, router, startCheckout]);

  return null;
}

export function PricingUpgradeResume(props: {
  loading: boolean;
  isAuthenticated: boolean;
  isPlus: boolean;
  startCheckout: () => Promise<void | boolean>;
}) {
  const pathname = usePathname();
  if (pathname !== "/pricing") return null;

  return (
    <Suspense fallback={null}>
      <PricingUpgradeResumeInner {...props} />
    </Suspense>
  );
}
