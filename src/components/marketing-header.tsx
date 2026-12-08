import Link from "next/link";
import { LogoWordmark } from "@/components/logo";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/#why-forma", label: "Why Forma" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/analysis/demo", label: "Sample verdict" },
] as const;

export function MarketingHeader({
  current,
  priority = false,
}: {
  current?: "pricing";
  priority?: boolean;
}) {
  return (
    <header className="sticky top-0 z-50 border-b border-forma-border bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <Link href="/" className="shrink-0">
          <LogoWordmark size="md" priority={priority} />
        </Link>
        <nav className="hidden items-center gap-8 md:flex" aria-label="Primary">
          {nav.map((item) => {
            const active = item.href === "/pricing" && current === "pricing";
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "text-sm hover:text-gray-900",
                  item.href === "/pricing" && "hidden lg:inline",
                  active ? "font-medium text-gray-900" : "text-forma-muted"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="flex shrink-0 items-center gap-3">
          <Link
            href="/pricing"
            aria-current={current === "pricing" ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center text-sm font-medium hover:text-gray-900 lg:hidden",
              current === "pricing" ? "text-gray-900" : "text-forma-muted"
            )}
          >
            Pricing
          </Link>
          <Link
            href="/login"
            className="hidden text-sm font-medium text-forma-muted hover:text-gray-900 sm:inline"
          >
            Sign in
          </Link>
          <Link
            href="/scan"
            className="hidden text-sm font-medium text-forma-muted hover:text-gray-900 md:inline"
          >
            Try now
          </Link>
          <Link
            href="/scan"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-forma-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forma-primary-dark"
          >
            Scan free
          </Link>
        </div>
      </div>
    </header>
  );
}
