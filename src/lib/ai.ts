import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import type { AnalyzeInput, ProductAnalysis, ScanIntent } from "./types";
import { generateMockAnalysis } from "./mock-analysis";
import { enrichAnalysisLinks } from "./enrich-links";
import { resolveProductUrl, resolveAlternativeUrl, resolveSecondhandUrl } from "./product-links";
import { sanitizeLabel, sanitizeProductName, stripPlaceholderMentions } from "./product-label";
import { resolveRetailerLabel } from "./retailer-rows";
import { coercePrice, stripDuplicateBrand } from "./utils";
import { analysisSystemPrompt } from "./analysis-prompt";
import { applyScanIntent, parseScanIntent } from "./scan-intent";
import {
  applyReviewedGuideAfterEnrichment,
  applyReviewedGuideBeforeEnrichment,
  guideBriefForInput,
} from "./guide-scan";
import { createEarlyEnrichment, type EarlyEnrichment } from "./early-enrich";
import { compressImageForModel } from "./prepare-image";
import {
  asUnverifiedEstimate,
  flagModelPriceHistory,
  flagModelSalePrediction,
  normalizePriceTrend,
} from "./price-estimates";
import { normalizeRingScores } from "./ring-scores";
import { withTimeout } from "./resilience";
import { MODEL_TIMEOUT_MS, modelFailure, providerErrorLog } from "./scan-errors";
import { recordTiming, runWithScanTiming, timeStage } from "./scan-timing";

const ANTHROPIC_MODEL = "claude-haiku-4-5-20251001";

function getApiKey(): string | undefined {
  return process.env.ANTHROPIC_API_KEY ?? process.env.OPENAI_API_KEY;
}

function isAnthropicKey(key: string): boolean {
  return key.startsWith("sk-ant-");
}

function toStringArray(value: unknown): string[] {
  if (value == null) return [];
  if (Array.isArray(value)) return value.map(String);
  return [String(value)];
}

function normalizeAnalysis(
  raw: Omit<ProductAnalysis, "id" | "analyzedAt" | "lowestPrice">
): Omit<ProductAnalysis, "id" | "analyzedAt" | "lowestPrice"> {
  const confidence = raw.identifiedProduct?.confidence ?? 0.8;
  const brand = sanitizeLabel(raw.identifiedProduct?.brand);
  const name = stripDuplicateBrand(brand, sanitizeProductName(raw.identifiedProduct?.name ?? ""));

  const prices = (Array.isArray(raw.prices) ? raw.prices : []).map((p) =>
    asUnverifiedEstimate({
      ...p,
      retailer: resolveRetailerLabel(p.retailer, p.url),
      price: coercePrice(p.price) ?? 0,
      url: resolveProductUrl(p.url, sanitizeLabel(p.retailer), brand, name),
    })
  );

  const alternatives = (Array.isArray(raw.alternatives) ? raw.alternatives : []).map((alt) => {
    const altBrand = sanitizeLabel(alt.brand);
    const altName = stripDuplicateBrand(altBrand, sanitizeProductName(alt.name ?? ""));
    return asUnverifiedEstimate({
      ...alt,
      brand: altBrand,
      name: altName,
      price: coercePrice(alt.price) ?? 0,
      url: resolveAlternativeUrl(alt.url, altBrand, altName),
    });
  });

  const platforms = (Array.isArray(raw.secondhand?.platforms) ? raw.secondhand.platforms : []).map(
    (platform) => ({
      ...platform,
      price: coercePrice(platform.price) ?? 0,
      url: resolveSecondhandUrl(platform.url, platform.name, brand, name),
      estimated: true as const,
    })
  );

  const ringScores = normalizeRingScores(
    raw.verdict?.worthItScore,
    raw.reviewSummary?.qualityScore,
    raw.reviewSummary?.valueScore
  );

  return {
    ...raw,
    identifiedProduct: {
      ...raw.identifiedProduct,
      brand,
      name,
      description: stripPlaceholderMentions(raw.identifiedProduct?.description ?? ""),
      estimatedRetailPrice: coercePrice(raw.identifiedProduct?.estimatedRetailPrice) ?? 0,
      colors: toStringArray(raw.identifiedProduct?.colors),
      materials: toStringArray(raw.identifiedProduct?.materials),
      style: toStringArray(raw.identifiedProduct?.style),
      confidence: confidence > 1 ? confidence / 100 : confidence,
    },
    prices,
    alternatives,
    reviewSummary: {
      overallRating: raw.reviewSummary?.overallRating ?? 0,
      totalReviews: raw.reviewSummary?.totalReviews ?? 0,
      summary: raw.reviewSummary?.summary ?? "",
      qualityScore: ringScores.qualityScore,
      valueScore: ringScores.valueScore,
      pros: toStringArray(raw.reviewSummary?.pros),
      cons: toStringArray(raw.reviewSummary?.cons),
    },
    outfitSuggestions: Array.isArray(raw.outfitSuggestions) ? raw.outfitSuggestions : [],
    priceHistory: flagModelPriceHistory(raw.priceHistory, coercePrice),
    priceTrend: normalizePriceTrend(raw.priceTrend),
    salePrediction: flagModelSalePrediction(raw.salePrediction, coercePrice),
    verdict: {
      ...raw.verdict,
      headline: stripPlaceholderMentions(raw.verdict?.headline ?? ""),
      reasoning: stripPlaceholderMentions(raw.verdict?.reasoning ?? ""),
      worthItScore: ringScores.worthItScore,
    },
    stylingTips: toStringArray(raw.stylingTips),
    wardrobeMatches: Array.isArray(raw.wardrobeMatches) ? raw.wardrobeMatches : [],
    secondhand: {
      available: raw.secondhand?.available ?? false,
      platforms,
    },
  };
}

function extractJson(text: string): string {
  const cleaned = text.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
  const start = cleaned.indexOf("{");
  if (start === -1) throw new Error("No JSON object found in AI response");

  let depth = 0;
  let inString = false;
  let escape = false;

  for (let i = start; i < cleaned.length; i++) {
    const char = cleaned[i];

    if (escape) {
      escape = false;
      continue;
    }

    if (char === "\\" && inString) {
      escape = true;
      continue;
    }

    if (char === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (char === "{") depth++;
    if (char === "}") {
      depth--;
      if (depth === 0) return cleaned.slice(start, i + 1);
    }
  }

  throw new Error("Incomplete JSON in AI response");
}

function repairJson(raw: string): string {
  return raw
    .replace(/,\s*([}\]])/g, "$1")
    .replace(/\u201c|\u201d/g, '"')
    .replace(/\u2018|\u2019/g, "'");
}

function parseAnalysis(raw: string): Omit<ProductAnalysis, "id" | "analyzedAt" | "lowestPrice"> {
  const jsonText = extractJson(raw);
  try {
    return normalizeAnalysis(JSON.parse(jsonText));
  } catch {
    return normalizeAnalysis(JSON.parse(repairJson(jsonText)));
  }
}

function scanIntentOf(input: AnalyzeInput): ScanIntent {
  return parseScanIntent(input.intent);
}

function buildUserText(input: AnalyzeInput): string {
  const intent = scanIntentOf(input);
  if (intent === "return_check") {
    if (input.type === "image") {
      return "Identify this fashion/product item the shopper already owns or received as a gift. Give a clear keep, return, or exchange call with practical reasoning about value versus price paid or current retail, better dupes or alternatives, quality or review issues, and whether it is worth holding onto.";
    }
    if (input.type === "url") {
      return `Analyze this product link for an item the shopper already owns or received as a gift. Give a clear keep, return, or exchange call: ${input.url}`;
    }
    return `Analyze this product query for an item the shopper already owns or received as a gift. Give a clear keep, return, or exchange call. Use the user's exact search terms to identify the most likely product match: ${input.query}`;
  }
  if (input.type === "image") {
    return "Identify this fashion/product item and provide a complete shopping analysis to help me decide whether to buy it.";
  }
  if (input.type === "url") {
    return `Analyze this product link and provide a complete shopping decision analysis: ${input.url}`;
  }
  return `Analyze this product query and provide a complete shopping decision analysis. Use the user's exact search terms to identify the most likely product match: ${input.query}`;
}

function finalizeAnalysis(
  analysis: Omit<ProductAnalysis, "id" | "analyzedAt" | "lowestPrice">
): ProductAnalysis {
  const normalized = normalizeAnalysis(analysis);
  const prices = [...normalized.prices]
    .map((p) => ({ ...p, price: coercePrice(p.price) ?? 0 }))
    .filter((p) => coercePrice(p.price) !== undefined || p.price === 0)
    .sort((a, b) => (coercePrice(a.price) ?? Infinity) - (coercePrice(b.price) ?? Infinity));
  const lowestValid = prices.find((p) => coercePrice(p.price) !== undefined);
  const lowestPrice = asUnverifiedEstimate(
    lowestValid ?? {
      retailer: sanitizeLabel(normalized.identifiedProduct.brand),
      price: coercePrice(normalized.identifiedProduct.estimatedRetailPrice) ?? 0,
      url: "#",
      inStock: true,
    }
  );

  return {
    ...normalized,
    id: crypto.randomUUID(),
    prices,
    lowestPrice,
    analyzedAt: new Date().toISOString(),
  };
}

async function streamAnthropicAnalysis(
  client: Anthropic,
  content: Anthropic.MessageCreateParams["messages"][0]["content"],
  early: ReturnType<typeof createEarlyEnrichment>,
  intent: ScanIntent,
  guideBrief?: string
): Promise<ProductAnalysis> {
  const started = performance.now();
  let firstTokenAt: number | undefined;
  const stream = await client.messages.create({
    model: ANTHROPIC_MODEL,
    max_tokens: 3072,
    system: analysisSystemPrompt(intent, guideBrief),

    messages: [{ role: "user", content }],
    stream: true,
  });

  let text = "";
  let inputTokens: number | undefined;
  let outputTokens: number | undefined;

  for await (const event of stream) {
    if (event.type === "message_start") {
      inputTokens = event.message.usage?.input_tokens;
    } else if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      if (firstTokenAt === undefined) firstTokenAt = performance.now();
      text += event.delta.text;
      early.push(text);
    } else if (event.type === "message_delta") {
      outputTokens = event.usage.output_tokens;
    }
  }

  if (firstTokenAt !== undefined) {
    recordTiming({ stage: "model.haiku.ttft", ms: Math.round(firstTokenAt - started) });
  }
  recordTiming({
    stage: "model.haiku",
    ms: Math.round(performance.now() - started),
    detail: `in=${inputTokens ?? "?"} out=${outputTokens ?? "?"}`,
  });

  if (!text.trim()) throw new Error("No response from AI");
  return applyScanIntent(finalizeAnalysis(parseAnalysis(text)), intent);
}

async function analyzeWithAnthropic(
  input: AnalyzeInput,
  apiKey: string
): Promise<{ analysis: ProductAnalysis; prefetch: EarlyEnrichment }> {
  const client = new Anthropic({ apiKey });
  const intent = scanIntentOf(input);
  const userText = buildUserText(input);
  const guideBrief = guideBriefForInput(input);

  const content: Anthropic.MessageCreateParams["messages"][0]["content"] =
    input.type === "image"
      ? [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: input.mimeType as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
              data: input.base64,
            },
          },
          { type: "text", text: userText },
        ]
      : userText;

  let lastError: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    const early = createEarlyEnrichment(input);
    try {
      const analysis = await streamAnthropicAnalysis(client, content, early, intent, guideBrief);
      return { analysis, prefetch: early.state };
    } catch (error) {
      lastError = error;
      if (attempt === 0) {
        console.warn("Anthropic analysis attempt failed, retrying once:", providerErrorLog(error));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Analysis failed");
}

async function analyzeWithOpenAI(input: AnalyzeInput, apiKey: string): Promise<ProductAnalysis> {
  const openai = new OpenAI({ apiKey });
  const intent = scanIntentOf(input);
  const guideBrief = guideBriefForInput(input);
  const userContent: OpenAI.Chat.Completions.ChatCompletionContentPart[] = [];

  if (input.type === "image") {
    userContent.push({
      type: "image_url",
      image_url: {
        url: `data:${input.mimeType};base64,${input.base64}`,
        detail: "high",
      },
    });
    userContent.push({ type: "text", text: buildUserText(input) });
  } else {
    userContent.push({ type: "text", text: buildUserText(input) });
  }

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: analysisSystemPrompt(intent, guideBrief) },
      { role: "user", content: userContent },
    ],
    max_tokens: 2048,
    temperature: 0.7,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) throw new Error("No response from AI");

  return applyScanIntent(finalizeAnalysis(parseAnalysis(content)), intent);
}

async function analyzeProductTimed(input: AnalyzeInput): Promise<ProductAnalysis> {
  const started = performance.now();
  const apiKey = getApiKey();
  const prepared =
    input.type === "image"
      ? await timeStage("image.preprocess", async () => {
          const before = input.base64.length;
          const next = await compressImageForModel(input);
          recordTiming({
            stage: "image.preprocess.bytes",
            ms: 0,
            detail: `${before}→${next.base64.length} b64`,
          });
          return next;
        })
      : input;

  let analysis: ProductAnalysis;
  let prefetch: EarlyEnrichment | undefined;
  const intent = scanIntentOf(prepared);

  try {
    if (!apiKey || apiKey === "sk-your-key-here") {
      const query =
        prepared.type === "text" ? prepared.query : prepared.type === "url" ? prepared.url : undefined;
      analysis = applyScanIntent(generateMockAnalysis(query), intent);
      analysis = applyReviewedGuideBeforeEnrichment(analysis, prepared);
    } else if (isAnthropicKey(apiKey)) {
      const anthropic = await withTimeout(
        analyzeWithAnthropic(prepared, apiKey),
        MODEL_TIMEOUT_MS,
        "Model"
      );
      analysis = anthropic.analysis;
      prefetch = anthropic.prefetch;
    } else {
      analysis = await withTimeout(
        timeStage("model.openai", () => analyzeWithOpenAI(prepared, apiKey)),
        MODEL_TIMEOUT_MS,
        "Model"
      );
    }
  } catch (error) {
    console.error("Core analysis failed:", providerErrorLog(error));
    throw modelFailure(error, prepared.type);
  }

  // A slow model that already produced a verdict should not be thrown away when the
  // platform is about to stop the function. Live prices are best-effort after that.
  const framed = applyReviewedGuideBeforeEnrichment(applyScanIntent(analysis, intent), prepared);
  if (performance.now() - started > 50_000) {
    return applyReviewedGuideAfterEnrichment(framed, prepared);
  }

  return timeStage("enrich", async () =>
    applyReviewedGuideAfterEnrichment(
      applyScanIntent(await enrichAnalysisLinks(framed, prepared, prefetch), intent),
      prepared
    )
  );
}

export async function analyzeProduct(input: AnalyzeInput): Promise<ProductAnalysis> {
  return runWithScanTiming({ input: input.type }, () => analyzeProductTimed(input));
}
