import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { generateMockAnalysis } from "./mock-analysis";
import { analysisSystemPrompt, RETURN_CHECK_SYSTEM_PROMPT } from "./analysis-prompt";
import { getVerdictLabel } from "./scan-helpers";
import { sanitizeProductAnalysis } from "./scan-validation";
import { toSharedVerdict, verdictSharePhrase } from "./shared-verdict";
import {
  applyScanIntent,
  parseScanIntent,
  restoreScanIntent,
  scanIntentFromSearch,
} from "./scan-intent";

describe("scan intent", () => {
  it("defaults missing or invalid values to buy_check and accepts return_check", () => {
    assert.equal(parseScanIntent(undefined), "buy_check");
    assert.equal(parseScanIntent(""), "buy_check");
    assert.equal(parseScanIntent("BUY_CHECK"), "buy_check");
    assert.equal(parseScanIntent("return_check"), "return_check");
    assert.equal(parseScanIntent("return"), "return_check");
    assert.equal(parseScanIntent("gift"), "buy_check");
    assert.equal(parseScanIntent({ intent: "return_check" }), "buy_check");
  });

  it("preselects keep-or-return from mode=return or intent=return_check", () => {
    assert.equal(scanIntentFromSearch("return", null), "return_check");
    assert.equal(scanIntentFromSearch("link", "return_check"), "return_check");
    assert.equal(scanIntentFromSearch("upload", "buy_check"), "buy_check");
    assert.equal(scanIntentFromSearch("link", null), null);
    assert.equal(scanIntentFromSearch("search", "nope"), null);
  });

  it("restores a saved keep-or-return intent on a plain /scan visit", () => {
    assert.equal(restoreScanIntent(null, "return_check"), "return_check");
    assert.equal(restoreScanIntent(null, "buy_check"), "buy_check");
    assert.equal(restoreScanIntent(null, undefined), "buy_check");
    assert.equal(restoreScanIntent("buy_check", "return_check"), "buy_check");
    assert.equal(restoreScanIntent("return_check", "buy_check"), "return_check");
  });

  it("maps buy-check calls onto keep, return, or exchange without changing stored buy scans", () => {
    const bought = generateMockAnalysis("dress");
    assert.equal(bought.intent, undefined);
    assert.equal(bought.verdict.recommendation, "buy");

    const kept = applyScanIntent(bought, "return_check");
    assert.equal(kept.intent, "return_check");
    assert.equal(kept.verdict.recommendation, "keep");
    assert.match(kept.verdict.headline, /keeping/i);
    assert.equal(getVerdictLabel(kept.verdict.recommendation), "Keep");

    const skipped = applyScanIntent(
      { ...bought, verdict: { ...bought.verdict, recommendation: "skip" } },
      "return_check"
    );
    assert.equal(skipped.verdict.recommendation, "return");
    assert.equal(getVerdictLabel("return"), "Return");
    assert.equal(getVerdictLabel("exchange"), "Exchange");
    assert.equal(getVerdictLabel("buy"), "Buy");
    assert.equal(getVerdictLabel("wait"), "Wait for sale");
    assert.equal(getVerdictLabel("skip"), "Skip");
  });

  it("sanitizes return_check analyses and leaves records without intent as buy checks", () => {
    const legacy = sanitizeProductAnalysis(generateMockAnalysis("dress"));
    assert.equal(legacy.intent, "buy_check");
    assert.equal(legacy.verdict.recommendation, "buy");

    const returned = sanitizeProductAnalysis(applyScanIntent(generateMockAnalysis("sneakers"), "return_check"));
    assert.equal(returned.intent, "return_check");
    assert.equal(returned.verdict.recommendation, "exchange");

    const shared = toSharedVerdict(returned);
    assert.ok(shared);
    assert.equal(shared.intent, "return_check");
    assert.equal(shared.verdict.recommendation, "exchange");
    assert.equal(verdictSharePhrase("keep"), "KEEP");
    assert.equal(verdictSharePhrase("return"), "RETURN");
    assert.equal(verdictSharePhrase("exchange"), "EXCHANGE");
    assert.equal(verdictSharePhrase("buy"), "BUY");
  });

  it("frames the return-check prompt around keep, return, or exchange", () => {
    assert.equal(analysisSystemPrompt("buy_check").includes("buy, wait, or skip"), true);
    assert.match(RETURN_CHECK_SYSTEM_PROMPT, /already bought or received as a gift/);
    assert.match(RETURN_CHECK_SYSTEM_PROMPT, /"keep"\|"return"\|"exchange"/);
    assert.match(RETURN_CHECK_SYSTEM_PROMPT, /price paid or current retail/);
    assert.equal(RETURN_CHECK_SYSTEM_PROMPT.includes("consider-alternatives"), false);
  });
});
