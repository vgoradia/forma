"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { UploadZone } from "@/components/upload-zone";
import type { ProductAnalysis, ScanIntent } from "@/lib/types";
import { parseScanIntent, restoreScanIntent, scanIntentFromSearch } from "@/lib/scan-intent";
import {
  clearScanDraft,
  getScanDraftSnapshot,
  getServerScanDraftSnapshot,
  subscribeScanDraft,
  updateScanDraft,
  type ScanDraft,
} from "@/lib/scan-draft";
import { completeOnboarding, saveScan } from "@/lib/storage";
import { sanitizeProductAnalysis } from "@/lib/scan-validation";
import { PageContainer } from "@/components/page-container";
import { trackEvent } from "@/lib/analytics";
import { recordScanUsage, requestScanQuotaRefresh } from "@/lib/scan-quota";
import { upgradeScanPersistence } from "@/lib/scan-upgrade-draft";
import { commitScanResume, runScanResume } from "@/lib/scan-upgrade-resume";
import {
  SCAN_CLIENT_TIMEOUT_MS,
  clientScanFailure,
  messageForScanError,
  type ScanErrorCode,
} from "@/lib/scan-errors";
import {
  limitKindFromFailure,
  readAnalyzeFailure,
  scanReturnPath,
  visibleLimitKind,
  type QuotaPreview,
  type ScanLimitKind,
} from "@/lib/scan-limit";
import { pushScanToCloud } from "@/lib/scans-cloud";
import { ScanLimitPanel } from "@/components/scan-limit-panel";
import { ScanQuotaBanner } from "@/components/scan-quota-banner";
import { useScanQuota } from "@/hooks/use-scan-quota";
import { useSubscriptionPlan } from "@/hooks/use-subscription-plan";
import { KEEP_OR_RETURN_PATH } from "@/lib/keep-or-return-routes";

const LOADING_STEPS = [
  "Identifying product...",
  "Comparing prices...",
  "Finding alternatives...",
  "Summarizing reviews...",
];

export function ScanContent({ quotaPreview = null }: { quotaPreview?: QuotaPreview | null }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const initialLink = searchParams.get("url") ?? "";
  const modeParam = searchParams.get("mode");
  const intentParam = searchParams.get("intent");
  const urlIntent = scanIntentFromSearch(modeParam, intentParam);
  const initialMode =
    modeParam === "link" || (initialLink && modeParam !== "upload" && modeParam !== "search" && modeParam !== "return")
      ? "link"
      : modeParam === "upload"
        ? "upload"
        : modeParam === "search" || initialQuery
          ? "search"
          : undefined;

  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [serverLimit, setServerLimit] = useState<ScanLimitKind | null>(null);
  const [returnTo, setReturnTo] = useState("/scan");
  const [pinLimit, setPinLimit] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [injectedDraft, setInjectedDraft] = useState<ScanDraft | null>(null);
  const [scanIntent, setScanIntent] = useState<ScanIntent>(urlIntent ?? "buy_check");
  const intentLockedByUrl = urlIntent !== null;
  const [intentRestored, setIntentRestored] = useState(false);
  const storedDraft = useSyncExternalStore(subscribeScanDraft, getScanDraftSnapshot, getServerScanDraftSnapshot);
  const clientReady = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const panelRef = useRef<HTMLDivElement>(null);
  const trackedLimit = useRef<ScanLimitKind | null>(null);
  const pendingDraftRef = useRef<ScanDraft | null>(null);
  const scanInFlight = useRef(false);
  const submitRef = useRef<(() => void) | null>(null);
  const analyzeRef = useRef<(formData: FormData, meta?: { imagePreview?: string }) => void>(() => {});
  const bindSubmit = useCallback((submit: () => void) => {
    submitRef.current = submit;
  }, []);
  const { plan, loading: planLoading } = useSubscriptionPlan();
  const quota = useScanQuota();
  const isPlus = plan === "plus";

  if (clientReady && !intentLockedByUrl && !intentRestored) {
    setIntentRestored(true);
    const nextIntent = restoreScanIntent(null, storedDraft?.intent);
    if (nextIntent !== scanIntent) setScanIntent(nextIntent);
  }

  const blockedKind = visibleLimitKind({
    isPlus,
    planLoading,
    quotaLoading: quota.loading,
    isGuest: quota.isGuest,
    remaining: quota.remaining,
    serverLimit,
    preview: quotaPreview,
  });

  const onDraftChange = useCallback((draft: ScanDraft) => {
    const next = { ...draft, intent: draft.intent ?? scanIntent };
    pendingDraftRef.current = next;
    setReturnTo(scanReturnPath(next));
    if (!intentLockedByUrl && !intentRestored && draft.intent) {
      setIntentRestored(true);
      setScanIntent(parseScanIntent(draft.intent));
    }
  }, [intentLockedByUrl, intentRestored, scanIntent]);
  const getPendingDraft = useCallback(() => pendingDraftRef.current, []);

  useEffect(() => {
    completeOnboarding();
  }, []);

  useEffect(() => {
    if (!isLoading) return;
    const interval = setInterval(() => {
      setLoadingStep((step) => (step + 1) % LOADING_STEPS.length);
    }, 3500);
    return () => clearInterval(interval);
  }, [isLoading]);

  useEffect(() => {
    if (!pinLimit || !blockedKind) return;
    panelRef.current?.scrollIntoView({ block: "start" });
    panelRef.current?.focus();
  }, [pinLimit, blockedKind]);

  useEffect(() => {
    if (!blockedKind || blockedKind === "fair_use" || quotaPreview) return;
    if (trackedLimit.current === blockedKind) return;
    trackedLimit.current = blockedKind;
    trackEvent(blockedKind === "guest" ? "guest_limit_reached" : "scan_limit_reached");
  }, [blockedKind, quotaPreview]);

  const showLimit = (kind: ScanLimitKind) => {
    setServerLimit(kind);
    setError(null);
    setPinLimit(true);
  };

  const showScanError = (code: ScanErrorCode) => {
    setError(messageForScanError(code));
  };

  const handleAnalyze = async (formData: FormData, meta?: { imagePreview?: string }) => {
    const blocked = visibleLimitKind({
      isPlus,
      planLoading,
      quotaLoading: quota.loading,
      isGuest: quota.isGuest,
      remaining: quota.remaining,
      serverLimit,
      preview: quotaPreview,
    });
    if (blocked === "guest" || blocked === "free" || blocked === "fair_use") {
      showLimit(blocked);
      return;
    }
    if (scanInFlight.current) return;
    scanInFlight.current = true;

    setIsLoading(true);
    setLoadingStep(0);
    setError(null);

    if (scanIntent === "return_check" && !formData.has("intent")) {
      formData.append("intent", "return_check");
    }
    const source = formData.has("image") ? "upload" : formData.has("url") ? "link" : "search";
    trackEvent("scan_started", { source, intent: scanIntent });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), SCAN_CLIENT_TIMEOUT_MS);

    let res: Response | null = null;
    try {
      try {
        res = await fetch("/api/analyze", {
          method: "POST",
          body: formData,
          signal: controller.signal,
        });
      } catch (err) {
        setError(clientScanFailure({ thrown: err, phase: "request" }).message);
        return;
      }
      if (!res) return;

      if (!res.ok) {
        const failure = readAnalyzeFailure(await res.json().catch(() => null));
        const kind = limitKindFromFailure(res.status, failure);
        requestScanQuotaRefresh();
        if (kind) {
          showLimit(kind);
          return;
        }
        setError(clientScanFailure({ status: res.status, failure }).message);
        return;
      }

      const data: ProductAnalysis = await res.json();

      const analysisWithPreview = meta?.imagePreview
        ? {
            ...data,
            identifiedProduct: {
              ...data.identifiedProduct,
              imageUrl: data.identifiedProduct.imageUrl ?? meta.imagePreview,
            },
          }
        : data;

      const analysis = sanitizeProductAnalysis(analysisWithPreview);

      const stored = {
        id: data.id,
        analysis,
        source,
        label:
          source === "upload"
            ? "Image scan"
            : source === "link"
              ? "Product link"
              : String(formData.get("query") ?? "Text search"),
        savedAt: new Date().toISOString(),
        imagePreview: meta?.imagePreview,
      } as const;

      saveScan(stored);
      void pushScanToCloud(stored);

      recordScanUsage(isPlus);
      trackEvent("scan_completed", { source, product: data.identifiedProduct.brand, intent: scanIntent });
      clearScanDraft();

      router.push(`/analysis/${data.id}`);
    } catch (err) {
      setError(clientScanFailure({ thrown: err, phase: "response", status: res?.status }).message);
    } finally {
      clearTimeout(timeout);
      scanInFlight.current = false;
      setIsLoading(false);
    }
  };

  const resumeRequested = searchParams.get("resume") === "1";
  const checkoutCanceled = searchParams.get("checkout") === "canceled";
  const resumeMounted = useRef(true);

  useEffect(() => {
    resumeMounted.current = true;
    return () => {
      resumeMounted.current = false;
    };
  }, []);

  useEffect(() => {
    analyzeRef.current = handleAnalyze;
  });

  useEffect(() => {
    if (!resumeRequested && !checkoutCanceled) return;
    let active = true;
    const persistence = upgradeScanPersistence();
    void runScanResume({
      resume: resumeRequested,
      canceled: checkoutCanceled,
      planLoading,
      isPlus,
      peek: () => persistence.peek(),
    })
      .then((action) =>
        commitScanResume({
          action,
          isActive: () => active,
          isMounted: () => resumeMounted.current,
          consume: () => persistence.consume(),
          clear: () => persistence.clear(),
        })
      )
      .then((action) => {
        if (!resumeMounted.current || action.type === "wait" || action.type === "idle") return;
        if (action.type === "submit") {
          setNotice(null);
          updateScanDraft({
            mode: action.draft.mode,
            link: action.draft.link,
            query: action.draft.query,
            imageName: action.draft.imageName,
            imageDataUrl: action.draft.imageDataUrl,
            intent: action.draft.intent,
          });
          if (action.draft.intent) setScanIntent(parseScanIntent(action.draft.intent));
          setInjectedDraft(action.draft);
          void analyzeRef.current(action.submission.formData, {
            imagePreview: action.submission.imagePreview,
          });
          return;
        }
        if (action.type === "restore" && action.draft) {
          updateScanDraft({
            mode: action.draft.mode,
            link: action.draft.link,
            query: action.draft.query,
            imageName: action.draft.imageName,
            imageDataUrl: action.draft.imageDataUrl,
            intent: action.draft.intent,
          });
          if (action.draft.intent) setScanIntent(parseScanIntent(action.draft.intent));
          setInjectedDraft(action.draft);
        }
        if (action.notice) setNotice(action.notice);
        if (action.type === "missing" || checkoutCanceled || action.notice) {
          router.replace(action.href, { scroll: false });
        }
      });
    return () => {
      active = false;
    };
  }, [resumeRequested, checkoutCanceled, planLoading, isPlus, router]);

  return (
    <PageContainer narrow>
      <div className="mb-6 flex items-center gap-3">
        <Link
          href="/"
          aria-label="Back to home"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl p-2 text-forma-muted hover:bg-white"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            {scanIntent === "return_check" ? "Keep or return?" : "Get your verdict"}
          </h1>
          <p className="text-xs text-forma-muted">
            {scanIntent === "return_check"
              ? "Keep, return, or exchange — with prices and dupes"
              : "Buy, wait, or skip — with prices and dupes"}
          </p>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label="Scan mode"
        className="mb-4 flex rounded-2xl bg-gray-100 p-1"
      >
        {(
          [
            { id: "buy_check" as const, label: "Buying" },
            { id: "return_check" as const, label: "Keep or return?" },
          ] as const
        ).map(({ id, label }) => {
          const selected = scanIntent === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => {
                setIntentRestored(true);
                setScanIntent(id);
              }}
              className={`flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                selected ? "bg-white text-gray-900 shadow-sm" : "text-forma-muted hover:text-gray-700"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {scanIntent !== "return_check" ? (
        <p className="mb-4 text-sm leading-relaxed text-forma-muted">
          Already bought it or got it as a gift?{" "}
          <Link
            href={KEEP_OR_RETURN_PATH}
            className="tap-text whitespace-nowrap font-medium text-forma-primary hover:underline"
          >
            Try Keep or return{"\u00A0"}→
          </Link>
        </p>
      ) : null}

      {blockedKind ? (
        <div ref={panelRef} tabIndex={-1} className="mb-4 scroll-mt-4 outline-none">
          <ScanLimitPanel
            kind={blockedKind}
            returnTo={returnTo}
            preserveInput
            resumeAfterUpgrade
            getPendingDraft={getPendingDraft}
          />
        </div>
      ) : (
        <ScanQuotaBanner className="mb-4" preview={quotaPreview} intent={scanIntent} />
      )}

      <UploadZone
        onAnalyze={handleAnalyze}
        isLoading={isLoading}
        loadingMessage={isLoading ? LOADING_STEPS[loadingStep] : undefined}
        initialMode={initialMode}
        initialQuery={initialQuery}
        initialLink={initialLink}
        hideSubmit={Boolean(blockedKind)}
        onDraftChange={onDraftChange}
        onInputError={showScanError}
        onBindSubmit={bindSubmit}
        injectedDraft={injectedDraft}
        intent={scanIntent}
      />

      {notice && (
        <div role="status" className="mt-4 rounded-2xl border border-forma-border bg-white px-4 py-3 text-center">
          <p className="text-sm text-forma-muted">{notice}</p>
        </div>
      )}

      {error && (
        <div role="alert" className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-center">
          <p className="text-sm text-red-700">{error}</p>
          <button
            type="button"
            onClick={() => submitRef.current?.()}
            className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-forma-primary px-4 py-2 text-sm font-semibold text-white"
          >
            Try again
          </button>
        </div>
      )}
    </PageContainer>
  );
}
