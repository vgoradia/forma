import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  denyRateLimit,
  getClientIp,
  ipRateLimitKey,
  MAX_IMAGE_LOOKUP_REQUESTS,
} from "@/lib/rate-limit";
import { resolveProductImageUrl, resolveQueryImageUrl } from "@/lib/resolve-image";
import { messageForScanError, toPublicScanError, validationErrorBody } from "@/lib/scan-errors";
import { validateTextQuery } from "@/lib/security";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = await checkRateLimit(ipRateLimitKey("product-image", ip), MAX_IMAGE_LOOKUP_REQUESTS);

  if (!limit.ok) {
    return denyRateLimit(
      limit,
      (seconds) => `Too many requests. Try again in ${seconds}s.`,
      "Try again in a minute."
    );
  }

  let body: {
    brand?: string;
    name?: string;
    colors?: string[];
    category?: string;
    query?: string;
    retailer?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: messageForScanError("invalid_input"), code: "invalid_input" },
      { status: 400 }
    );
  }

  try {
    const parsed = body as {
      brand?: string;
      name?: string;
      colors?: string[];
      category?: string;
      query?: string;
      retailer?: string;
    };

    const brand = String(parsed.brand ?? "").slice(0, 120);
    const name = String(parsed.name ?? "").slice(0, 200);
    const category = String(parsed.category ?? "").slice(0, 80);
    const retailer = parsed.retailer ? String(parsed.retailer).slice(0, 80) : undefined;

    if (parsed.query) {
      const queryError = validateTextQuery(parsed.query);
      if (queryError) {
        return NextResponse.json(validationErrorBody(queryError), { status: 400 });
      }
    }

    const product = {
      brand,
      name,
      colors: Array.isArray(parsed.colors)
        ? parsed.colors.map((c) => String(c).slice(0, 40)).slice(0, 8)
        : [],
      category,
      retailer,
      query: parsed.query?.trim(),
    };

    const imageUrl =
      (await resolveProductImageUrl(product)) ??
      (product.query ? await resolveQueryImageUrl(product.query) : undefined) ??
      (await resolveQueryImageUrl(`${product.brand} ${product.name}`.trim()));

    if (!imageUrl) {
      return NextResponse.json({ error: "No image found" }, { status: 404 });
    }

    return NextResponse.json({ imageUrl });
  } catch (error) {
    console.error("Product image lookup error:", error instanceof Error ? error.name : "error");
    const pub = toPublicScanError(error);
    const body =
      pub.body.code === "unknown"
        ? { error: messageForScanError("search_unavailable"), code: "search_unavailable" as const }
        : pub.body;
    const status = pub.body.code === "unknown" ? 503 : pub.status;
    return NextResponse.json(body, { status });
  }
}
