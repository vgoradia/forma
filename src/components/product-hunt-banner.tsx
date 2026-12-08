"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import {
  PRODUCT_HUNT_WELCOME,
  dismissProductHuntBanner,
  isAppShellPath,
  notifyProductHuntBanner,
  productHuntBannerVisible,
  rememberProductHuntVisit,
  safeSessionStore,
  subscribeProductHuntBanner,
} from "@/lib/product-hunt";
import { cn } from "@/lib/utils";

export function ProductHuntBanner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const ref = searchParams.get("ref");
  const utmSource = searchParams.get("utm_source");
  const visible = useSyncExternalStore(
    subscribeProductHuntBanner,
    () => productHuntBannerVisible({ ref, utm_source: utmSource }, safeSessionStore()),
    () => false
  );

  useEffect(() => {
    rememberProductHuntVisit({ ref, utm_source: utmSource }, safeSessionStore());
  }, [ref, utmSource]);

  if (!visible) return null;

  return (
    <aside
      aria-label="Product Hunt welcome"
      className="border-b border-indigo-700 bg-indigo-600 text-white"
    >
      <div
        className={cn(
          "mx-auto flex max-w-6xl items-center gap-2 px-5 py-1 sm:px-8",
          isAppShellPath(pathname) && "lg:pl-64"
        )}
      >
        <Link
          href="/scan"
          className="min-w-0 flex-1 py-2 text-sm font-medium leading-snug underline-offset-2 hover:underline"
        >
          {PRODUCT_HUNT_WELCOME}
        </Link>
        <button
          type="button"
          onClick={() => {
            dismissProductHuntBanner(safeSessionStore());
            notifyProductHuntBanner();
          }}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/10"
          aria-label="Dismiss welcome"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
