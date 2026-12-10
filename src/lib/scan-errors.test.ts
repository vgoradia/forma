import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  IMAGE_UPLOAD_LIMIT_BYTES,
  MODEL_TIMEOUT_MS,
  SCAN_CLIENT_TIMEOUT_MS,
  SCAN_ERROR_CODES,
  ScanFailure,
  clientImageProblem,
  clientScanFailure,
  classifyProviderError,
  containsLeakedErrorText,
  imageExceedsUploadLimit,
  messageForScanError,
  modelFailure,
  providerErrorLog,
  toPublicScanError,
  validationErrorBody,
} from "./scan-errors";

const SECRET = "sk-ant-api03-supersecretvalue";

describe("scan error copy", () => {
  it("gives every code a short message without plan caps or secrets", () => {
    for (const code of SCAN_ERROR_CODES) {
      const message = messageForScanError(code);
      assert.equal(message.length > 0 && message.length <= 180, true);
      assert.equal(/\b8\b/.test(message), false);
      assert.equal(message.includes("300"), false);
      assert.equal(containsLeakedErrorText(message), false);
    }
    assert.equal(MODEL_TIMEOUT_MS < 60_000, true);
    assert.equal(SCAN_CLIENT_TIMEOUT_MS > MODEL_TIMEOUT_MS, true);
    assert.equal(SCAN_CLIENT_TIMEOUT_MS < 120_000, true);
  });
});

describe("provider error mapping", () => {
  it("maps timeout, 429, and 5xx without echoing the provider body", () => {
    const timeout = new Error("Model timed out after 45000ms");
    assert.equal(classifyProviderError(timeout), "provider_timeout");

    const rateLimited = Object.assign(new Error(`rate limit ${SECRET}`), { status: 429, name: "RateLimitError" });
    assert.equal(classifyProviderError(rateLimited), "provider_rate_limited");

    const overloaded = Object.assign(new Error("overloaded"), { status: 529 });
    assert.equal(classifyProviderError(overloaded), "provider_unavailable");

    const down = Object.assign(new Error("bad gateway"), { status: 502, name: "APIError" });
    assert.equal(classifyProviderError(down), "provider_unavailable");

    const connection = Object.assign(new Error("socket hang up"), { name: "APIConnectionError" });
    assert.equal(classifyProviderError(connection), "provider_unavailable");

    const publicTimeout = toPublicScanError(timeout);
    assert.equal(publicTimeout.status, 504);
    assert.equal(publicTimeout.body.code, "provider_timeout");
    assert.equal(publicTimeout.body.error.includes("45000"), false);
    assert.equal(JSON.stringify(publicTimeout.body).includes("timed out after"), false);

    const publicRate = toPublicScanError(rateLimited);
    assert.equal(publicRate.status, 429);
    assert.equal(publicRate.body.code, "provider_rate_limited");
    assert.equal(JSON.stringify(publicRate.body).includes(SECRET), false);
    assert.equal(JSON.stringify(publicRate.body).includes("stack"), false);
    assert.equal(providerErrorLog(rateLimited).includes(SECRET), false);
    assert.equal(providerErrorLog(rateLimited), "RateLimitError 429");
  });

  it("uses a photo hint only for unreadable image output, not for upstream outages", () => {
    const parsed = modelFailure(new Error("No JSON object found in AI response"), "image");
    assert.equal(parsed.code, "provider_unavailable");
    assert.match(parsed.publicMessage, /clearer one/);
    assert.equal(parsed.publicMessage.includes("JSON"), false);

    const outage = modelFailure(Object.assign(new Error("upstream"), { status: 503 }), "image");
    assert.equal(outage.publicMessage, messageForScanError("provider_unavailable"));

    const text = modelFailure(new Error("No response from AI"), "text");
    assert.equal(text.publicMessage, messageForScanError("provider_unavailable"));
  });

  it("hides unknown exceptions and planted keys", () => {
    const leaked = new Error(`Analysis failed ${SECRET}\n    at analyze (/app/route.ts:1:1)`);
    const pub = toPublicScanError(leaked);
    assert.equal(pub.status, 500);
    assert.equal(pub.body.code, "unknown");
    assert.equal(pub.body.error, messageForScanError("unknown"));
    assert.equal(JSON.stringify(pub).includes(SECRET), false);
    assert.equal(JSON.stringify(pub).includes("route.ts"), false);

    const typed = toPublicScanError(new ScanFailure("search_unavailable"));
    assert.equal(typed.status, 503);
    assert.equal(typed.body.code, "search_unavailable");
    assert.equal(typed.body.error, messageForScanError("search_unavailable"));
  });
});

describe("validation and image mapping", () => {
  it("turns image problems into codes and strips the old size sentence", () => {
    assert.deepEqual(validationErrorBody("Image must be 8 MB or smaller"), {
      error: messageForScanError("image_too_large"),
      code: "image_too_large",
    });
    assert.equal(/\b8\b/.test(validationErrorBody("Image must be 8 MB or smaller").error), false);
    assert.equal(validationErrorBody("Unsupported image type").code, "image_unsupported");
    assert.equal(validationErrorBody("File does not look like a valid image").code, "image_invalid");
    assert.equal(validationErrorBody("Image is empty").code, "image_empty");
    assert.deepEqual(validationErrorBody("Query is required"), {
      error: "Query is required",
      code: "invalid_input",
    });
    assert.equal(validationErrorBody(`bad ${SECRET}`).error.includes(SECRET), false);
    assert.equal(validationErrorBody("<html>nope</html>").code, "invalid_input");
    assert.equal(validationErrorBody("<html>nope</html>").error.includes("<html>"), false);
  });

  it("accepts phone photos with a missing type and rejects other files", () => {
    assert.equal(clientImageProblem({ type: "", name: "IMG_2041.HEIC", size: 1200 }), null);
    assert.equal(clientImageProblem({ type: "image/jpeg", name: "shot.jpg", size: 1200 }), null);
    assert.equal(clientImageProblem({ type: "text/plain", name: "notes.txt", size: 12 }) , "image_unsupported");
    assert.equal(clientImageProblem({ type: "", name: "notes.txt", size: 12 }), "image_unsupported");
    assert.equal(clientImageProblem({ type: "image/jpeg", name: "empty.jpg", size: 0 }), "image_empty");
    assert.equal(imageExceedsUploadLimit(IMAGE_UPLOAD_LIMIT_BYTES), false);
    assert.equal(imageExceedsUploadLimit(IMAGE_UPLOAD_LIMIT_BYTES + 1), true);
  });
});

describe("client scan failure", () => {
  it("keeps request failures distinct and never shows a raw or blank message", () => {
    assert.equal(
      clientScanFailure({ thrown: Object.assign(new Error("aborted"), { name: "AbortError" }), phase: "request" })
        .code,
      "client_timeout"
    );
    assert.equal(
      clientScanFailure({ thrown: new TypeError("Failed to fetch"), phase: "request" }).message,
      messageForScanError("network")
    );
    assert.equal(
      clientScanFailure({ thrown: new TypeError("Cannot read properties of null"), phase: "response" }).code,
      "unknown"
    );

    const html = clientScanFailure({ status: 500, failure: {} });
    assert.equal(html.message, messageForScanError("unknown"));
    assert.equal(html.message.length > 0, true);

    const coded = clientScanFailure({
      status: 500,
      failure: { code: "provider_unavailable", message: `<html>${SECRET}</html>` },
    });
    assert.equal(coded.code, "provider_unavailable");
    assert.equal(coded.message.includes(SECRET), false);
    assert.equal(coded.message.includes("<html>"), false);

    assert.equal(
      clientScanFailure({ status: 400, failure: { error: "URL is too long" } as { message?: string } }).message,
      messageForScanError("invalid_input")
    );
    assert.equal(
      clientScanFailure({ status: 400, failure: { message: "URL is too long" } }).message,
      "URL is too long"
    );
    assert.equal(clientScanFailure({ status: 429 }).code, "rate_limited");
    assert.equal(clientScanFailure({ status: 504 }).code, "provider_timeout");
    assert.equal(clientScanFailure({ status: 503, failure: { code: "search_unavailable" } }).code, "search_unavailable");
  });
});
