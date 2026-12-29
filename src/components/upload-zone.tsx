"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Upload, Link2, Search, ImageIcon, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { compressImageFile, createStoragePreview, readFilePreview } from "@/lib/image";
import { withTimeout } from "@/lib/resilience";
import {
  PREPARE_TIMEOUT_MS,
  clientImageProblem,
  imageExceedsUploadLimit,
  type ScanErrorCode,
} from "@/lib/scan-errors";
import {
  MAX_SCAN_DRAFT_IMAGE_CHARS,
  fileFromDraftImage,
  preferKeptText,
  getScanDraftSnapshot,
  getServerScanDraftSnapshot,
  queueScanDraftUpdate,
  subscribeScanDraft,
  type ScanDraft,
  type ScanInputMode,
} from "@/lib/scan-draft";
import type { ScanIntent } from "@/lib/types";

type InputMode = ScanInputMode;

function subscribeToClient() {
  return () => {};
}

function clientIsReady() {
  return true;
}

function serverIsNotReady() {
  return false;
}

interface UploadZoneProps {
  onAnalyze: (data: FormData, meta?: { imagePreview?: string }) => void;
  isLoading: boolean;
  loadingMessage?: string;
  initialMode?: InputMode;
  initialQuery?: string;
  initialLink?: string;
  hideSubmit?: boolean;
  onDraftChange?: (draft: ScanDraft) => void;
  onInputError?: (code: ScanErrorCode) => void;
  onBindSubmit?: (submit: () => void) => void;
  injectedDraft?: ScanDraft | null;
  intent?: ScanIntent;
}

export function UploadZone({
  onAnalyze,
  isLoading,
  loadingMessage,
  initialMode,
  initialQuery = "",
  initialLink = "",
  hideSubmit = false,
  onDraftChange,
  onInputError,
  onBindSubmit,
  injectedDraft = null,
  intent = "buy_check",
}: UploadZoneProps) {
  const [mode, setMode] = useState<InputMode>(initialMode ?? "upload");
  const [dragOver, setDragOver] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [link, setLink] = useState(initialLink);
  const [query, setQuery] = useState(initialQuery);
  const [draftImage, setDraftImage] = useState<string | null>(null);
  const [imageName, setImageName] = useState("scan.jpg");
  const [isPreparing, setIsPreparing] = useState(false);
  const [sendOriginal, setSendOriginal] = useState(false);
  const onDraftChangeRef = useRef(onDraftChange);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const storedDraft = useSyncExternalStore(subscribeScanDraft, getScanDraftSnapshot, getServerScanDraftSnapshot);
  const clientReady = useSyncExternalStore(subscribeToClient, clientIsReady, serverIsNotReady);
  const [appliedDraft, setAppliedDraft] = useState<ScanDraft | null>(null);
  const [appliedInjection, setAppliedInjection] = useState<ScanDraft | null>(null);

  if (injectedDraft && injectedDraft !== appliedInjection) {
    setAppliedInjection(injectedDraft);
    setMode(injectedDraft.mode);
    setLink(injectedDraft.link);
    setQuery(injectedDraft.query);
    setImageName(injectedDraft.imageName);
    if (injectedDraft.imageDataUrl) {
      setPreview(injectedDraft.imageDataUrl);
      setDraftImage(injectedDraft.imageDataUrl);
      const restored = fileFromDraftImage(injectedDraft.imageDataUrl, injectedDraft.imageName);
      if (restored) setSelectedFile(restored);
    }
  }

  if (clientReady && storedDraft !== appliedDraft) {
    setAppliedDraft(storedDraft);
    if (storedDraft) {
      if (!initialMode && storedDraft.mode !== mode) setMode(storedDraft.mode);
      const nextQuery = preferKeptText(query, storedDraft.query);
      if (nextQuery !== query) setQuery(nextQuery);
      const nextLink = preferKeptText(link, storedDraft.link);
      if (nextLink !== link) setLink(nextLink);
      if (storedDraft.imageDataUrl && storedDraft.imageDataUrl !== draftImage) {
        setPreview(storedDraft.imageDataUrl);
        setDraftImage(storedDraft.imageDataUrl);
        setImageName(storedDraft.imageName);
        const restored = fileFromDraftImage(storedDraft.imageDataUrl, storedDraft.imageName);
        if (restored) setSelectedFile(restored);
      }
    }
  }

  useEffect(() => {
    onDraftChangeRef.current = onDraftChange;
  }, [onDraftChange]);

  useEffect(() => {
    if (!clientReady) return;
    const formIsBlank = !link.trim() && !query.trim() && !draftImage && !selectedFile;
    if (formIsBlank && storedDraft && (storedDraft.link || storedDraft.query || storedDraft.imageDataUrl)) {
      return;
    }
    const draft: ScanDraft = {
      mode,
      link,
      query,
      imageName,
      imageDataUrl: draftImage,
      intent,
    };
    const patch =
      draftImage || !selectedFile
        ? draft
        : { mode, link, query, imageName, intent };
    onDraftChangeRef.current?.(draft);
    void queueScanDraftUpdate(patch);
  }, [clientReady, mode, link, query, draftImage, imageName, selectedFile, storedDraft, intent]);

  const handleFile = useCallback(async (file: File) => {
    const problem = clientImageProblem({ type: file.type, name: file.name, size: file.size });
    if (problem) {
      onInputError?.(problem);
      return;
    }
    setSelectedFile(file);
    setImageName(file.name);
    setPreview(null);
    setDraftImage(null);
    setSendOriginal(false);
    try {
      const compressed = await withTimeout(compressImageFile(file), PREPARE_TIMEOUT_MS, "Image");
      let stored = await readFilePreview(compressed);
      if (stored.length > MAX_SCAN_DRAFT_IMAGE_CHARS) {
        stored = await withTimeout(createStoragePreview(stored, 960), PREPARE_TIMEOUT_MS, "Preview");
      }
      if (stored.length > MAX_SCAN_DRAFT_IMAGE_CHARS) {
        stored = await withTimeout(createStoragePreview(stored, 480), PREPARE_TIMEOUT_MS, "Preview");
      }
      if (stored.startsWith("data:image/") && stored.length <= MAX_SCAN_DRAFT_IMAGE_CHARS) {
        setDraftImage(stored);
        setPreview(stored);
        setImageName(compressed.name);
      } else {
        setSendOriginal(true);
      }
    } catch {
      // Chrome cannot decode HEIC. Keep the original file and let the server read it.
      setPreview(null);
      setDraftImage(null);
      setSendOriginal(true);
    }
  }, [onInputError]);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) void handleFile(file);
    },
    [handleFile]
  );

  const handleSubmit = useCallback(async () => {
    if (hideSubmit) return;
    const formData = new FormData();

    if (mode === "upload" && !selectedFile) {
      fileInputRef.current?.click();
      return;
    }

    if (mode === "upload" && selectedFile) {
      setIsPreparing(true);
      try {
        let upload = selectedFile;
        if (!sendOriginal) {
          try {
            const compressed = await withTimeout(compressImageFile(selectedFile), PREPARE_TIMEOUT_MS, "Image");
            upload = compressed;
          } catch {
            upload = selectedFile;
          }
        }
        if (imageExceedsUploadLimit(upload.size)) {
          onInputError?.("image_too_large");
          return;
        }
        formData.append("image", upload, upload.name);
        if (intent === "return_check") formData.append("intent", "return_check");
        let storagePreview: string | undefined;
        if (preview) {
          try {
            storagePreview = await withTimeout(createStoragePreview(preview), PREPARE_TIMEOUT_MS, "Preview");
          } catch {
            storagePreview = undefined;
          }
        }
        onAnalyze(formData, { imagePreview: storagePreview });
      } finally {
        setIsPreparing(false);
      }
    } else if (mode === "link" && link.trim()) {
      formData.append("url", link.trim());
      if (intent === "return_check") formData.append("intent", "return_check");
      onAnalyze(formData);
    } else if (mode === "search" && query.trim()) {
      formData.append("query", query.trim());
      if (intent === "return_check") formData.append("intent", "return_check");
      onAnalyze(formData);
    }
  }, [hideSubmit, intent, link, mode, onAnalyze, onInputError, preview, query, selectedFile, sendOriginal]);

  useEffect(() => {
    onBindSubmit?.(() => {
      void handleSubmit();
    });
  }, [handleSubmit, onBindSubmit]);

  const canSubmit =
    (mode === "upload" && selectedFile) ||
    (mode === "link" && link.trim()) ||
    (mode === "search" && query.trim());

  const clearPreview = () => {
    setPreview(null);
    setSelectedFile(null);
    setDraftImage(null);
    setSendOriginal(false);
  };

  const busy = isLoading || isPreparing;

  return (
    <div className="w-full max-w-2xl lg:max-w-none">
      <div className="mb-6 flex rounded-2xl bg-gray-100 p-1">
        {(
          [
            { id: "upload" as const, label: "Upload", icon: Upload },
            { id: "link" as const, label: "Paste link", icon: Link2 },
            { id: "search" as const, label: "Describe", icon: Search },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setMode(id)}
            className={cn(
              "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium transition-all",
              mode === id
                ? "bg-white text-gray-900 shadow-sm"
                : "text-forma-muted hover:text-gray-700"
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {mode === "upload" && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={cn(
            "relative flex min-h-[280px] flex-col items-center justify-center rounded-3xl border-2 border-dashed transition-all",
            dragOver
              ? "border-stone-400 bg-stone-50"
              : "border-stone-200 bg-white hover:border-stone-300",
            (preview || selectedFile) && "border-solid p-2"
          )}
        >
          {preview ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="Upload preview" className="max-h-[260px] rounded-2xl object-contain" />
              <button
                type="button"
                onClick={clearPreview}
                aria-label="Remove image"
                className="absolute right-4 top-4 rounded-full bg-white/90 p-2 shadow-md backdrop-blur-sm transition hover:bg-white"
              >
                <X className="h-4 w-4 text-stone-600" aria-hidden="true" />
              </button>
            </>
          ) : selectedFile ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-stone-100">
                <ImageIcon className="h-8 w-8 text-stone-400" aria-hidden="true" />
              </div>
              <p className="max-w-full truncate text-sm font-medium text-stone-800">{imageName}</p>
              <button
                type="button"
                onClick={clearPreview}
                aria-label="Remove image"
                className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-stone-600"
              >
                Remove
              </button>
            </div>
          ) : (
            <>
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-stone-100">
                <ImageIcon className="h-8 w-8 text-stone-400" />
              </div>
              <p className="mb-1 text-base font-medium text-stone-800">
                Drop a screenshot or photo
              </p>
              <p className="mb-4 text-sm text-stone-600">
                From TikTok, Pinterest, Instagram, or anywhere
              </p>
              <label className="cursor-pointer rounded-full bg-forma-primary px-6 py-2.5 text-sm font-medium text-white transition hover:bg-forma-primary-dark">
                Choose file
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void handleFile(file);
                  }}
                />
              </label>
            </>
          )}
        </div>
      )}

      {mode === "link" && (
        <div className="rounded-3xl border border-stone-200 bg-white p-8">
          <label htmlFor="product-url" className="mb-2 block text-sm font-medium text-stone-700">
            Product URL
          </label>
          <input
            id="product-url"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && canSubmit && !busy) {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder="https://www.nordstrom.com/s/..."
            className="w-full rounded-xl border border-stone-200 bg-stone-50 px-4 py-3.5 text-stone-900 placeholder:text-stone-600 focus:border-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-200"
          />
          <p className="mt-3 text-xs text-stone-600">
            Paste a link from any retailer — Amazon, Nordstrom, Zara, and more
          </p>
        </div>
      )}

      {mode === "search" && (
        <div className="rounded-3xl border border-stone-200 bg-white p-8">
          <label htmlFor="product-query" className="mb-2 block text-sm font-medium text-stone-700">
            Describe the item
          </label>
          <textarea
            id="product-query"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && canSubmit && !busy) {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder="Oversized camel blazer from TikTok, double-breasted with relaxed fit..."
            rows={4}
            className="w-full resize-none rounded-xl border border-stone-200 bg-stone-50 px-4 py-3.5 text-stone-900 placeholder:text-stone-600 focus:border-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-200"
          />
        </div>
      )}

      {!hideSubmit && (
      <button
        type="button"
        onClick={() => void handleSubmit()}
        disabled={!canSubmit || busy}
        aria-busy={busy}
        className={cn(
          "mt-6 w-full rounded-2xl py-4 text-base font-medium transition-all",
          busy
            ? "cursor-wait bg-forma-primary text-white disabled:cursor-wait disabled:bg-forma-primary disabled:text-white disabled:opacity-100"
            : canSubmit
              ? "bg-forma-primary text-white hover:bg-forma-primary-dark hover:shadow-lg"
              : "cursor-not-allowed bg-gray-200 text-gray-400"
        )}
      >
        {busy ? (
          <span className="flex flex-col items-center justify-center gap-1">
            <span className="flex items-center gap-2">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              {isPreparing ? "Preparing image..." : "Analyzing..."}
            </span>
            {loadingMessage && !isPreparing && (
              <span className="text-xs font-normal text-white/70">{loadingMessage}</span>
            )}
            {!isPreparing && (
              <span className="text-xs font-normal text-white/70">This usually takes a few seconds. Keep this page open.</span>
            )}
          </span>
        ) : intent === "return_check" ? (
          "Keep, return, or exchange?"
        ) : (
          "Get my verdict"
        )}
      </button>
      )}
    </div>
  );
}
