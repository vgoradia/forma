import { NextRequest, NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { enqueueServerEvent } from "@/lib/analytics-server";
import { analyzeProduct } from "@/lib/ai";
import { sanitizeProductAnalysis } from "@/lib/scan-validation";
import {
  ANALYZE_REQUESTS_PER_MINUTE,
  checkRateLimit,
  denyRateLimit,
  getClientIp,
  ipRateLimitKey,
} from "@/lib/rate-limit";
import { SCANS_UNAVAILABLE_MESSAGE } from "@/lib/scan-quota";
import { toPublicScanError, validationErrorBody } from "@/lib/scan-errors";
import { guestSubjectKey, releaseScan, reserveScan } from "@/lib/scan-usage-server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { validateImageUpload, validateProductUrl, validateTextQuery } from "@/lib/security";
import { parseScanIntent } from "@/lib/scan-intent";
import type { AnalyzeInput, ScanIntent } from "@/lib/types";

export const maxDuration = 60;

function decodeBase64Image(base64: string): ArrayBuffer | null {
  try {
    const normalized = base64.includes(",") ? base64.split(",").pop()! : base64;
    const buffer = Buffer.from(normalized, "base64");
    return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  } catch {
    return null;
  }
}

function intentFromUnknown(value: unknown): ScanIntent {
  if (typeof value !== "string") return parseScanIntent(undefined);
  return parseScanIntent(value);
}

function withIntent(input: AnalyzeInput, intent: ScanIntent): AnalyzeInput {
  return { ...input, intent };
}

async function parseAnalyzeInput(request: NextRequest): Promise<
  { ok: true; input: AnalyzeInput } | { ok: false; error: string; status: number }
> {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const file = formData.get("image") as File | null;
    const url = formData.get("url") as string | null;
    const query = formData.get("query") as string | null;
    const intent = intentFromUnknown(formData.get("intent"));

    if (file && file.size > 0) {
      const buffer = await file.arrayBuffer();
      const mimeType = file.type || "image/jpeg";
      const imageError = validateImageUpload(buffer, mimeType);
      if (imageError) {
        return { ok: false, error: imageError, status: 400 };
      }

      const base64 = Buffer.from(buffer).toString("base64");
      return { ok: true, input: withIntent({ type: "image", base64, mimeType }, intent) };
    }

    if (url) {
      const urlError = validateProductUrl(url);
      if (urlError) return { ok: false, error: urlError, status: 400 };
      return { ok: true, input: withIntent({ type: "url", url: url.trim() }, intent) };
    }

    if (query) {
      const queryError = validateTextQuery(String(query));
      if (queryError) return { ok: false, error: queryError, status: 400 };
      return { ok: true, input: withIntent({ type: "text", query: query.trim() }, intent) };
    }

    return { ok: false, error: "No input provided", status: 400 };
  }

  const body = (await request.json()) as {
    image?: string;
    mimeType?: string;
    url?: string;
    query?: string;
    intent?: unknown;
  };
  const intent = intentFromUnknown(body.intent);

  if (body.image) {
    const bytes = decodeBase64Image(body.image);
    if (!bytes) {
      return { ok: false, error: "Invalid image data", status: 400 };
    }
    const mimeType = body.mimeType ?? "image/jpeg";
    const imageError = validateImageUpload(bytes, mimeType);
    if (imageError) {
      return { ok: false, error: imageError, status: 400 };
    }
    const base64 = Buffer.from(bytes).toString("base64");
    return { ok: true, input: withIntent({ type: "image", base64, mimeType }, intent) };
  }

  if (body.url) {
    const urlError = validateProductUrl(body.url);
    if (urlError) return { ok: false, error: urlError, status: 400 };
    return { ok: true, input: withIntent({ type: "url", url: body.url.trim() }, intent) };
  }

  if (body.query) {
    const queryError = validateTextQuery(body.query);
    if (queryError) return { ok: false, error: queryError, status: 400 };
    return { ok: true, input: withIntent({ type: "text", query: body.query.trim() }, intent) };
  }

  return { ok: false, error: "No input provided", status: 400 };
}

const LIMIT_CODES = { limited: "rate_limited", unavailable: "scans_unavailable" } as const;

function logAnalysisError(error: unknown) {
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string") {
    console.error("Analysis error:", error.code);
    return;
  }
  console.error("Analysis error:", error instanceof Error ? error.name : "error");
}

function scanDistinctId(user: User | null, ip: string): string {
  const userId = user?.id?.trim();
  return userId ? userId : guestSubjectKey(ip);
}

function scanPlan(user: User | null, plan: "plus" | "free"): "guest" | "free" | "plus" {
  if (!user) return "guest";
  return plan;
}

function limitKind(
  code: "scan_limit_reached" | "guest_limit_reached" | "fair_use_limit_reached" | "scans_unavailable"
): "guest" | "free" | "fair_use" | null {
  if (code === "guest_limit_reached") return "guest";
  if (code === "scan_limit_reached") return "free";
  if (code === "fair_use_limit_reached") return "fair_use";
  return null;
}

function trackScanEvent(
  name: string,
  user: User | null,
  ip: string,
  props?: Record<string, string | number | boolean | null | undefined>
) {
  try {
    enqueueServerEvent(name, scanDistinctId(user, ip), props);
  } catch {
    // Analytics should never break the scan response.
  }
}

async function identityFromRequest(request: NextRequest): Promise<{ user: User | null; ip: string }> {
  const ip = getClientIp(request);
  let user: User | null = null;
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      user = data.user;
    } catch {
      user = null;
    }
  }
  return { user, ip };
}

export async function POST(request: NextRequest) {
  try {
    return await postAnalyze(request);
  } catch (error) {
    logAnalysisError(error);
    const pub = toPublicScanError(error);
    const identity = await identityFromRequest(request);
    trackScanEvent("scan_failed", identity.user, identity.ip, {
      error_type: pub.body.code,
      status: pub.status,
    });
    return NextResponse.json(pub.body, { status: pub.status });
  }
}

async function postAnalyze(request: NextRequest) {
  const ip = getClientIp(request);
  const ipLimit = await checkRateLimit(ipRateLimitKey("analyze", ip), ANALYZE_REQUESTS_PER_MINUTE);
  if (!ipLimit.ok) {
    return denyRateLimit(
      ipLimit,
      (seconds) => `Too many requests. Try again in ${seconds}s.`,
      SCANS_UNAVAILABLE_MESSAGE,
      LIMIT_CODES
    );
  }

  let user = null;
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    user = data.user;
  }

  if (user) {
    const userLimit = await checkRateLimit(
      `analyze:user:${user.id}`,
      ANALYZE_REQUESTS_PER_MINUTE
    );
    if (!userLimit.ok) {
      return denyRateLimit(
        userLimit,
        (seconds) => `Too many requests. Try again in ${seconds}s.`,
        SCANS_UNAVAILABLE_MESSAGE,
        LIMIT_CODES
      );
    }
  }

  const entitlement = await reserveScan({ user, ip });
  if (!entitlement.ok) {
    const kind = limitKind(entitlement.code);
    if (kind) {
      trackScanEvent("scan_limit_hit", user, ip, { kind });
    } else {
      trackScanEvent("scan_failed", user, ip, {
        error_type: entitlement.code,
        status: entitlement.status,
      });
    }
    return NextResponse.json(
      {
        error: entitlement.message,
        code: entitlement.code,
        used: entitlement.used,
        limit: entitlement.limit,
      },
      { status: entitlement.status }
    );
  }

  try {
    const parsed = await parseAnalyzeInput(request);
    if (!parsed.ok) {
      if (entitlement.reserved) await releaseScan(entitlement.subjectKey, entitlement.month);
      return NextResponse.json(validationErrorBody(parsed.error), { status: parsed.status });
    }

    const analysis = sanitizeProductAnalysis(await analyzeProduct(parsed.input));
    trackScanEvent("scan_completed", user, ip, {
      plan: scanPlan(user, entitlement.plan),
      intent: parsed.input.intent ?? "buy_check",
      verdict: analysis.verdict.recommendation,
      is_guest: !user,
    });
    return NextResponse.json(analysis);
  } catch (error) {
    if (entitlement.reserved) await releaseScan(entitlement.subjectKey, entitlement.month);
    throw error;
  }
}
