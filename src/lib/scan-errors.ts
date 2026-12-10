import { SCANS_UNAVAILABLE_MESSAGE } from "@/lib/scan-quota";

/** Hard cap for an uploaded photo. The number stays in code, never in copy. */
export const IMAGE_UPLOAD_LIMIT_BYTES = 8 * 1024 * 1024;

/** Vision call budget. Stays under the 60s route limit so the handler can still answer in JSON. */
export const MODEL_TIMEOUT_MS = 45_000;

/** Gives up on a scan request that never settles. Longer than the server budget, short of a hung tab. */
export const SCAN_CLIENT_TIMEOUT_MS = 75_000;

/** Image decode and preview must not leave the button spinning. */
export const PREPARE_TIMEOUT_MS = 12_000;

export const SCAN_ERROR_CODES = [
  "provider_timeout",
  "provider_rate_limited",
  "provider_unavailable",
  "search_unavailable",
  "image_too_large",
  "image_unsupported",
  "image_invalid",
  "image_empty",
  "invalid_input",
  "rate_limited",
  "scans_unavailable",
  "client_timeout",
  "network",
  "unknown",
] as const;

export type ScanErrorCode = (typeof SCAN_ERROR_CODES)[number];

const MESSAGES: Record<ScanErrorCode, string> = {
  provider_timeout: "That scan took too long. Try again in a moment.",
  provider_rate_limited: "Forma is busy right now. Wait a few seconds and try again.",
  provider_unavailable: "The scan service hit a snag. Try again in a moment.",
  search_unavailable: "Price search is unavailable right now. Try again in a moment.",
  image_too_large: "That photo is too large. Try a smaller one.",
  image_unsupported: "Use a photo or screenshot. That file type isn't supported.",
  image_invalid: "That file doesn't look like a photo. Try a different image.",
  image_empty: "That image is empty. Choose a different photo.",
  invalid_input: "Check the photo, link, or description and try again.",
  rate_limited: "Too many scans at once. Wait a minute and try again.",
  scans_unavailable: SCANS_UNAVAILABLE_MESSAGE,
  client_timeout: "That scan took too long. Your photo, link, or description is still here.",
  network: "You look offline. Check your connection and try again.",
  unknown: "Something went wrong. Please try again.",
};

const IMAGE_READ_MESSAGE =
  "We couldn't read that photo. Try a clearer one, or describe the product instead.";

const STATUS: Record<ScanErrorCode, number> = {
  provider_timeout: 504,
  provider_rate_limited: 429,
  provider_unavailable: 503,
  search_unavailable: 503,
  image_too_large: 400,
  image_unsupported: 400,
  image_invalid: 400,
  image_empty: 400,
  invalid_input: 400,
  rate_limited: 429,
  scans_unavailable: 503,
  client_timeout: 504,
  network: 503,
  unknown: 500,
};

const ALLOWED_VALIDATION = new Set([
  "Query is required",
  "Query must be 500 characters or fewer",
  "URL is required",
  "URL is too long",
  "Invalid URL",
  "URL must use http or https",
  "URL must use https",
  "URL is not allowed",
  "No input provided",
  "Invalid image data",
  IMAGE_READ_MESSAGE,
]);

const LEAKED_TEXT =
  /sk-ant-|sk-[A-Za-z0-9_-]{10,}|api[_-]?key|bearer\s+[A-Za-z0-9._-]+|BEGIN [A-Z ]+KEY|node_modules|\n\s*at\s+/i;

const IMAGE_NAME = /\.(jpe?g|png|webp|gif|heic|heif)$/i;

const MODEL_OUTPUT = /json|no response from ai/i;

export function isScanErrorCode(value: unknown): value is ScanErrorCode {
  return typeof value === "string" && (SCAN_ERROR_CODES as readonly string[]).includes(value);
}

export function messageForScanError(code: ScanErrorCode): string {
  return MESSAGES[code];
}

export function statusForScanError(code: ScanErrorCode): number {
  return STATUS[code];
}

/** True when text must never be shown or logged as a user-facing error. */
export function containsLeakedErrorText(value: string): boolean {
  return LEAKED_TEXT.test(value);
}

export function isSafePublicCopy(value: string): boolean {
  const message = value.trim();
  if (!message || message.length > 180) return false;
  if (message.startsWith("{") || message.startsWith("[")) return false;
  if (/<\/?[a-z][\s\S]*>/i.test(message)) return false;
  if (containsLeakedErrorText(message)) return false;
  if (/\b8\b/.test(message) || message.includes("300")) return false;
  return true;
}

export class ScanFailure extends Error {
  readonly code: ScanErrorCode;
  readonly status: number;
  readonly publicMessage: string;

  constructor(code: ScanErrorCode, message?: string) {
    const publicMessage =
      message && isSafePublicCopy(message) ? message.trim() : messageForScanError(code);
    super(publicMessage);
    this.name = "ScanFailure";
    this.code = code;
    this.status = statusForScanError(code);
    this.publicMessage = publicMessage;
  }
}

function errorName(error: unknown): string {
  if (error instanceof Error) return error.name;
  if (error && typeof error === "object" && "name" in error && typeof error.name === "string") {
    return error.name;
  }
  return "";
}

export function readHttpStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const record = error as { status?: unknown; statusCode?: unknown };
  for (const value of [record.status, record.statusCode]) {
    if (typeof value === "number" && value >= 400 && value <= 599) return value;
  }
  return undefined;
}

/** Name and status only. Provider messages can echo request details. */
export function providerErrorLog(error: unknown): string {
  const name = errorName(error) || "error";
  const status = readHttpStatus(error);
  return status === undefined ? name : `${name} ${status}`;
}

export function classifyProviderError(error: unknown): ScanErrorCode {
  if (error instanceof ScanFailure) return error.code;
  const name = errorName(error);
  const status = readHttpStatus(error);
  const message = error instanceof Error ? error.message : "";

  if (
    name === "TimeoutError" ||
    name === "APIConnectionTimeoutError" ||
    name === "AbortError" ||
    /timeout/i.test(name) ||
    /timed out/i.test(message)
  ) {
    return "provider_timeout";
  }
  if (status === 408) return "provider_timeout";
  if (status === 429 || name === "RateLimitError") return "provider_rate_limited";
  if (typeof status === "number" && status >= 500) return "provider_unavailable";
  if (name === "APIConnectionError" || name === "APIUserAbortError") return "provider_unavailable";
  return "provider_unavailable";
}

export function looksLikeProviderFailure(error: unknown): boolean {
  if (error instanceof ScanFailure) return true;
  if (readHttpStatus(error) !== undefined) return true;
  const name = errorName(error);
  if (/API|RateLimit|Timeout|Abort/i.test(name)) return true;
  return error instanceof Error && /timed out/i.test(error.message);
}

/** Map a model exception to a public failure. The original message is never returned. */
export function modelFailure(error: unknown, inputType: "image" | "url" | "text"): ScanFailure {
  const code = classifyProviderError(error);
  if (
    code === "provider_unavailable" &&
    inputType === "image" &&
    readHttpStatus(error) === undefined &&
    error instanceof Error &&
    MODEL_OUTPUT.test(error.message) &&
    !containsLeakedErrorText(error.message)
  ) {
    return new ScanFailure("provider_unavailable", IMAGE_READ_MESSAGE);
  }
  return new ScanFailure(code);
}

export type PublicScanError = {
  status: number;
  body: { error: string; code: ScanErrorCode };
};

/** JSON body for a failed scan. Never includes stacks, keys, or provider text. */
export function toPublicScanError(error: unknown): PublicScanError {
  if (error instanceof ScanFailure) {
    return {
      status: error.status,
      body: { error: error.publicMessage, code: error.code },
    };
  }
  if (looksLikeProviderFailure(error)) {
    const failure = new ScanFailure(classifyProviderError(error));
    return { status: failure.status, body: { error: failure.publicMessage, code: failure.code } };
  }
  const failure = new ScanFailure("unknown");
  return { status: failure.status, body: { error: failure.publicMessage, code: failure.code } };
}

export function imageCodeFromMessage(message: string): ScanErrorCode | null {
  const normalized = message.trim().toLowerCase();
  if (!normalized) return null;
  if (normalized.includes("empty")) return "image_empty";
  if (normalized.includes("too large") || /\b8\s*mb\b/.test(normalized)) return "image_too_large";
  if (normalized.includes("unsupported") || normalized.includes("file type")) return "image_unsupported";
  if (
    normalized.includes("does not look") ||
    normalized.includes("doesn't look") ||
    normalized.includes("not a photo")
  ) {
    return "image_invalid";
  }
  return null;
}

export function validationErrorBody(message: string): { error: string; code: ScanErrorCode } {
  const image = imageCodeFromMessage(message);
  if (image) return { error: messageForScanError(image), code: image };
  const trimmed = message.trim();
  if (ALLOWED_VALIDATION.has(trimmed) && isSafePublicCopy(trimmed)) {
    return { error: trimmed, code: "invalid_input" };
  }
  return { error: messageForScanError("invalid_input"), code: "invalid_input" };
}

export function safeValidationMessage(message: string | undefined): string | null {
  if (!message) return null;
  const body = validationErrorBody(message);
  if (body.code === "invalid_input" && body.error === messageForScanError("invalid_input") && !ALLOWED_VALIDATION.has(message.trim())) {
    if (!isSafePublicCopy(message) || imageCodeFromMessage(message)) return body.error;
    if (message.trim().startsWith("{") || message.trim().startsWith("[")) return body.error;
    if (/<\/?[a-z][\s\S]*>/i.test(message)) return body.error;
    return null;
  }
  return body.error;
}

function present(code: ScanErrorCode): { code: ScanErrorCode; message: string } {
  return { code, message: messageForScanError(code) };
}

function isClientTimeout(error: unknown): boolean {
  const name = errorName(error);
  return name === "AbortError" || name === "TimeoutError";
}

/**
 * What the scan screen should say. Request failures are network or timeout.
 * Failures while reading a response are never described as offline.
 */
export function clientScanFailure(input: {
  status?: number;
  failure?: { code?: string; message?: string };
  thrown?: unknown;
  phase?: "request" | "response";
}): { code: ScanErrorCode; message: string } {
  if (input.thrown && input.phase !== "response") {
    if (isClientTimeout(input.thrown)) return present("client_timeout");
    if (input.thrown instanceof TypeError) return present("network");
    return present("unknown");
  }

  if (input.thrown && input.phase === "response") {
    return present("unknown");
  }

  const code = input.failure?.code;
  if (isScanErrorCode(code)) {
    if (code === "invalid_input") {
      const safe = safeValidationMessage(input.failure?.message);
      return { code, message: safe ?? messageForScanError(code) };
    }
    return present(code);
  }

  const status = input.status;
  if (status === 408 || status === 504) return present("provider_timeout");
  if (status === 429) return present("rate_limited");
  if (status === 503) return present("scans_unavailable");
  if (status === 400) {
    const image = imageCodeFromMessage(input.failure?.message ?? "");
    if (image) return present(image);
    const safe = safeValidationMessage(input.failure?.message);
    return { code: "invalid_input", message: safe ?? messageForScanError("invalid_input") };
  }
  if (typeof status === "number" && status >= 500) return present("unknown");

  const image = imageCodeFromMessage(input.failure?.message ?? "");
  if (image) return present(image);
  const safe = safeValidationMessage(input.failure?.message);
  if (safe && isSafePublicCopy(safe)) return { code: "invalid_input", message: safe };
  return present("unknown");
}

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/pjpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]);

/** Reject a file before upload. Empty types with a photo extension are phone-camera files. */
export function clientImageProblem(file: { type: string; name: string; size: number }): ScanErrorCode | null {
  if (file.size <= 0) return "image_empty";
  const type = file.type.toLowerCase().split(";")[0]?.trim() ?? "";
  if (!type) return IMAGE_NAME.test(file.name) ? null : "image_unsupported";
  if (!type.startsWith("image/")) return "image_unsupported";
  if (!ALLOWED_IMAGE_TYPES.has(type) && !IMAGE_NAME.test(file.name)) return "image_unsupported";
  return null;
}

export function imageExceedsUploadLimit(bytes: number): boolean {
  return bytes > IMAGE_UPLOAD_LIMIT_BYTES;
}
