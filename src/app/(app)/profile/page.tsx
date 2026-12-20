"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  User,
  Palette,
  Ruler,
  Wallet,
  Heart,
  Shirt,
  Search,
  Store,
  Upload,
  Trash2,
  Sparkles,
  ChevronRight,
  Bell,
  Copy,
  Check,
} from "lucide-react";
import { Toggle } from "@/components/toggle";
import {
  clearAllScans,
  getPrefs,
  savePrefs,
  useScans,
  type UserPrefs,
} from "@/lib/storage";
import { countWardrobeItems } from "@/lib/scan-helpers";
import { PageContainer } from "@/components/page-container";
import { LogoMark } from "@/components/logo";
import { GoogleSignInButton, UserAvatar } from "@/components/auth-ui";
import { FormaPlusBanner } from "@/components/forma-plus-cta";
import { useAuth } from "@/components/auth-provider";
import { useUserProfile } from "@/hooks/use-user-profile";
import { useSubscriptionPlan } from "@/hooks/use-subscription-plan";
import { fetchReferralStats } from "@/lib/referral-client";
import { personalReferralUrl } from "@/lib/referral";

function SettingsRow({
  icon: Icon,
  label,
  value,
  href,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value?: string;
  href?: string;
  onClick?: () => void;
}) {
  const content = (
    <div className="flex items-center justify-between py-3.5">
      <div className="flex items-center gap-3">
        <Icon className="h-4 w-4 text-forma-muted" />
        <span className="text-sm text-gray-900">{label}</span>
      </div>
      <div className="flex items-center gap-2">
        {value && <span className="max-w-[140px] truncate text-xs text-forma-muted">{value}</span>}
        <ChevronRight className="h-4 w-4 text-gray-300" />
      </div>
    </div>
  );

  if (href) {
    return <Link href={href}>{content}</Link>;
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="w-full text-left">
        {content}
      </button>
    );
  }
  return content;
}

function ToggleRow({
  icon: Icon,
  label,
  description,
  checked,
  onChange,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5">
      <div className="flex gap-3">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-forma-muted" />
        <div>
          <p className="text-sm text-gray-900">{label}</p>
          {description && <p className="mt-0.5 text-xs text-forma-muted">{description}</p>}
        </div>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  );
}

function authStatusFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const auth = new URLSearchParams(window.location.search).get("auth");
  if (auth === "error") return "Google sign-in failed. Try again.";
  if (auth === "unconfigured") return "Sign-in is not configured on this deployment yet.";
  return null;
}

export default function ProfilePage() {
  const scans = useScans();
  const [prefs, setPrefs] = useState<UserPrefs>(() => getPrefs());
  const [status, setStatus] = useState<string | null>(authStatusFromUrl);
  const [portalPending, setPortalPending] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
  const wardrobeCount = countWardrobeItems(scans);
  const profile = useUserProfile();
  const { signOut } = useAuth();
  const { plan } = useSubscriptionPlan();
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [referralCount, setReferralCount] = useState(0);
  const [referralCopied, setReferralCopied] = useState(false);

  useEffect(() => {
    if (!profile.isAuthenticated) return;
    let cancelled = false;
    void fetchReferralStats().then((stats) => {
      if (cancelled || !stats) return;
      setReferralCode(stats.referralCode);
      setReferralCount(stats.referralCount);
    });
    return () => {
      cancelled = true;
    };
  }, [profile.isAuthenticated]);

  const referralLink = referralCode
    ? personalReferralUrl(
        referralCode,
        typeof window !== "undefined" ? window.location.origin : "https://www.shopwithforma.com"
      )
    : null;

  const copyReferralLink = async () => {
    if (!referralLink) return;
    try {
      await navigator.clipboard.writeText(referralLink);
      setReferralCopied(true);
      window.setTimeout(() => setReferralCopied(false), 2000);
    } catch {
      setStatus("Could not copy the link. Try again.");
      window.setTimeout(() => setStatus(null), 2500);
    }
  };

  const updatePref = (key: keyof UserPrefs, value: boolean) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    savePrefs(next);
  };

  const handleDeleteHistory = () => {
    if (!window.confirm("Delete all scan history and saved items? This cannot be undone.")) return;
    clearAllScans();
    setStatus("Scan history deleted.");
    setTimeout(() => setStatus(null), 2500);
  };

  const handleSignOut = async () => {
    await signOut();
    setStatus("Signed out.");
    setTimeout(() => setStatus(null), 2500);
  };

  const openBillingPortal = async () => {
    if (portalPending) return;
    setPortalPending(true);
    setPortalError(null);
    try {
      const res = await fetch("/api/stripe/portal", { method: "POST" });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setPortalError(data.error ?? "Could not open billing. Try again in a moment.");
        setPortalPending(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setPortalError("Could not open billing. Try again in a moment.");
      setPortalPending(false);
    }
  };

  return (
    <PageContainer>
      <h1 className="text-2xl font-bold text-gray-900 lg:text-3xl">Profile</h1>
      <p className="mt-1 text-sm text-forma-muted">Forma Plus and account</p>

      {status && (
        <p className="mt-4 rounded-xl bg-violet-50 px-4 py-3 text-sm text-violet-800">{status}</p>
      )}

      <FormaPlusBanner
        variant="hero"
        className="mt-6"
        headline="Unlimited verdicts when you're hooked"
      />

      {!profile.isAuthenticated && scans.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed border-forma-border bg-white p-5 text-center">
          <p className="text-sm font-medium text-gray-900">Try Forma first</p>
          <p className="mt-1 text-xs text-forma-muted">No account needed — run a scan from your phone or laptop.</p>
          <Link
            href="/scan"
            className="mt-4 inline-flex rounded-xl bg-forma-primary px-5 py-2.5 text-sm font-semibold text-white"
          >
            Start scanning
          </Link>
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-forma-border bg-white p-4">
        <div className="flex items-center gap-4">
          <UserAvatar
            initials={profile.initials}
            avatarUrl={profile.avatarUrl}
            name={profile.displayName}
          />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-gray-900">{profile.displayName}</p>
            <p className="truncate text-sm text-forma-muted">
              {profile.isAuthenticated
                ? plan === "plus"
                  ? "Forma Plus"
                  : profile.email ?? "Signed in with Google"
                : `Guest · ${scans.length} scans saved locally`}
            </p>
          </div>
        </div>

        <div className="mt-4">
          {profile.isAuthenticated ? (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full rounded-2xl border border-forma-border bg-white py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
            >
              Sign out
            </button>
          ) : (
            <GoogleSignInButton redirectTo="/profile" label="Sign in with Google" />
          )}
        </div>
      </div>

      {profile.isAuthenticated && (
        <section className="mt-6 rounded-2xl border border-forma-border bg-white p-4">
          <h2 className="text-sm font-semibold text-gray-900">Share Forma</h2>
          <p className="mt-1 text-xs leading-relaxed text-forma-muted">
            Send your personal link. Friends who join from it are counted here.
          </p>
          {referralLink ? (
            <>
              <p className="mt-3 break-all rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-700">{referralLink}</p>
              <button
                type="button"
                onClick={() => void copyReferralLink()}
                className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-forma-border bg-white py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
              >
                {referralCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {referralCopied ? "Link copied" : "Copy link"}
              </button>
            </>
          ) : (
            <p className="mt-3 text-xs text-forma-muted">Your share link will appear in a moment.</p>
          )}
          <p className="mt-3 text-sm text-gray-900">
            Friends joined: <span className="font-semibold">{referralCount}</span>
          </p>
          {referralCount === 0 && (
            <p className="mt-1 text-xs text-forma-muted">No friends have joined from your link yet.</p>
          )}
        </section>
      )}

      <section className="mt-6">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-forma-muted">Account</h2>
        <div className="divide-y divide-gray-100 rounded-2xl border border-forma-border bg-white px-4">
          <SettingsRow icon={Palette} label="Personal style" value="Set after more scans" />
          <SettingsRow icon={Ruler} label="Sizes" value="Not available yet" />
          <SettingsRow icon={Wallet} label="Budget" value="Under $200" />
          <SettingsRow icon={Heart} label="Favorite brands" value="Learned from scans" />
          <SettingsRow
            icon={Shirt}
            label="Wardrobe sync"
            value={wardrobeCount > 0 ? `${wardrobeCount} items from scans` : "Scan to start"}
            href="/wardrobe"
          />
          <SettingsRow icon={Bell} label="Price watches" value="Coming soon" href="/alerts" />
        </div>
      </section>

      <div className="mt-6 space-y-6 lg:grid lg:grid-cols-2 lg:gap-6 lg:space-y-0">
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-forma-muted">
            Shopping intelligence
          </h2>
          <div className="divide-y divide-gray-100 rounded-2xl border border-forma-border bg-white px-4">
            <ToggleRow
              icon={Wallet}
              label="Notify me when price alerts launch"
              description="Saves your interest on this device only. Forma is not watching prices and will not email you yet."
              checked={prefs.priceDropAlerts}
              onChange={(v) => updatePref("priceDropAlerts", v)}
            />
            <ToggleRow
              icon={Sparkles}
              label="Sale estimates"
              description="Show an AI guess about sale timing on verdicts. Not a confirmed sale or price history."
              checked={prefs.salePredictions}
              onChange={(v) => updatePref("salePredictions", v)}
            />
            <ToggleRow
              icon={Search}
              label="Alternative alerts"
              description="Suggest higher-quality or lower-cost options"
              checked={prefs.alternativeAlerts}
              onChange={(v) => updatePref("alternativeAlerts", v)}
            />
            <ToggleRow
              icon={User}
              label="Review summaries"
              description="Summarize fit, quality, and value from reviews"
              checked={prefs.reviewSummaries}
              onChange={(v) => updatePref("reviewSummaries", v)}
            />
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-forma-muted">Privacy and data</h2>
          <div className="divide-y divide-gray-100 rounded-2xl border border-forma-border bg-white px-4">
            <SettingsRow
              icon={Search}
              label="Search history"
              value={
                profile.isAuthenticated
                  ? `${scans.length} scans saved to your account`
                  : `${scans.length} scans stored locally`
              }
            />
            <SettingsRow icon={Store} label="Connected retailers" value="Live via Serper" />
            <SettingsRow icon={Upload} label="Upload permissions" value="Photos, clipboard, links" />
            <SettingsRow
              icon={Trash2}
              label="Delete scan history"
              value="Clear all local data"
              onClick={handleDeleteHistory}
            />
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-forma-muted">Notifications</h2>
          <div className="divide-y divide-gray-100 rounded-2xl border border-forma-border bg-white px-4">
            <ToggleRow
              icon={Sparkles}
              label="Weekly digest"
              checked={prefs.weeklyDigest}
              onChange={(v) => updatePref("weeklyDigest", v)}
            />
            <SettingsRow icon={Wallet} label="Price-drop push alerts" value="Coming soon" />
            <ToggleRow
              icon={Heart}
              label="Saved item reminders"
              checked={prefs.savedItemReminders}
              onChange={(v) => updatePref("savedItemReminders", v)}
            />
            <ToggleRow
              icon={User}
              label="Email updates"
              checked={prefs.emailUpdates}
              onChange={(v) => updatePref("emailUpdates", v)}
            />
          </div>
        </section>
      </div>

      {plan === "plus" && (
        <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 lg:max-w-xl">
          <div className="mb-1 flex items-center gap-2">
            <LogoMark sizePx={32} />
            <h3 className="font-semibold text-gray-900">Forma Plus active</h3>
          </div>
          <p className="text-xs text-forma-muted">Thanks for supporting Forma — unlimited scans and Plus features are yours.</p>
          <button
            type="button"
            onClick={() => void openBillingPortal()}
            disabled={portalPending}
            className="mt-4 w-full rounded-2xl bg-forma-primary py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
          >
            {portalPending ? "Opening billing portal…" : "Manage or cancel subscription"}
          </button>
          {portalError && <p className="mt-2 text-xs text-red-700">{portalError}</p>}
        </div>
      )}

      <p className="mt-10 text-center text-xs text-forma-muted">
        <Link href="/privacy" className="hover:text-gray-700">
          Privacy
        </Link>
        {" · "}
        <Link href="/terms" className="hover:text-gray-700">
          Terms
        </Link>
        {" · "}
        <a href="mailto:contact@shopwithforma.com" className="hover:text-gray-700">
          Contact
        </a>
      </p>
    </PageContainer>
  );
}
