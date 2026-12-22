import { NextRequest, NextResponse } from "next/server";
import {
  acceptedImageContentType,
  canonicalImageUrl,
  IMAGE_PLACEHOLDER_SVG,
  imageFetchHeaders,
} from "@/lib/image-proxy";
import { checkRateLimit, getClientIp, ipRateLimitKey, MAX_IMAGE_LOOKUP_REQUESTS } from "@/lib/rate-limit";
import { fetchPublicHttp, ResponseTooLargeError, UnsafeUrlError } from "@/lib/safe-public-fetch";
import { isAllowedProxyImageUrl } from "@/lib/security";

const ATTEMPTS = 3;

function placeholderImage() {
  return new NextResponse(IMAGE_PLACEHOLDER_SVG, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Forma-Image": "placeholder",
    },
  });
}

function logProxy(started: number, ok: boolean, host: string, status?: number) {
  console.info(
    `[image-proxy] ${JSON.stringify({
      ms: Math.round(performance.now() - started),
      ok,
      host,
      ...(status !== undefined ? { status } : {}),
    })}`
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}

async function fetchImageBytes(target: string): Promise<{ bytes: Uint8Array; contentType: string; status: number } | null> {
  let sawAuthFailure = false;

  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    if (attempt > 0 && !sawAuthFailure) return null;

    const upstream = await fetchPublicHttp(target, {
      headers: imageFetchHeaders(target, attempt),
      allowHttp: true,
      signal: AbortSignal.timeout(6_000),
    });

    if (upstream.status === 401 || upstream.status === 403 || upstream.status === 429) {
      sawAuthFailure = true;
      if (attempt < ATTEMPTS - 1) continue;
    }

    if (!upstream.ok) return null;

    const bytes = new Uint8Array(await upstream.arrayBuffer());
    if (bytes.byteLength > 10 * 1024 * 1024) return null;
    const contentType = acceptedImageContentType(upstream.headers.get("content-type"), bytes);
    if (!contentType) {
      // An HTML challenge often arrives as 200. Try the next referer once.
      sawAuthFailure = true;
      if (attempt < ATTEMPTS - 1) continue;
      return null;
    }
    return { bytes, contentType, status: upstream.status };
  }

  return null;
}

export async function GET(request: NextRequest) {
  const started = performance.now();
  const ip = getClientIp(request);
  const limit = await checkRateLimit(ipRateLimitKey("image-proxy", ip), MAX_IMAGE_LOOKUP_REQUESTS);

  if (!limit.ok) {
    logProxy(started, false, "", "retryAfter" in limit ? 429 : 503);
    return placeholderImage();
  }

  const raw = request.nextUrl.searchParams.get("url")?.trim() ?? "";
  const httpsTarget = raw ? canonicalImageUrl(raw) : "";
  const host = hostOf(httpsTarget);

  if (!httpsTarget || !isAllowedProxyImageUrl(httpsTarget)) {
    logProxy(started, false, host, 400);
    return placeholderImage();
  }

  const httpTarget =
    raw.startsWith("http://") && raw !== httpsTarget && isAllowedProxyImageUrl(raw, { allowHttp: true })
      ? raw
      : "";

  try {
    let httpsFailedOpen = false;
    try {
      const image = await fetchImageBytes(httpsTarget);
      if (image) {
        logProxy(started, true, host, image.status);
        return imageResponse(image.bytes, image.contentType);
      }
    } catch (error) {
      if (error instanceof ResponseTooLargeError) throw error;
      httpsFailedOpen = true;
      if (!httpTarget || error instanceof UnsafeUrlError) throw error;
    }

    if (httpTarget && httpsFailedOpen) {
      const image = await fetchImageBytes(httpTarget);
      if (image) {
        logProxy(started, true, hostOf(httpTarget), image.status);
        return imageResponse(image.bytes, image.contentType);
      }
    }

    logProxy(started, false, host, 502);
    return placeholderImage();
  } catch (error) {
    const status = error instanceof UnsafeUrlError ? 400 : error instanceof ResponseTooLargeError ? 413 : 502;
    logProxy(started, false, host, status);
    return placeholderImage();
  }
}

function imageResponse(bytes: Uint8Array, contentType: string) {
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
