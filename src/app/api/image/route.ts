import { NextRequest, NextResponse } from "next/server";
import { IMAGE_PLACEHOLDER_SVG, toHttpsUrl } from "@/lib/image-proxy";
import { checkRateLimit, denyRateLimit, getClientIp, MAX_IMAGE_LOOKUP_REQUESTS } from "@/lib/rate-limit";
import { fetchPublicHttp, ResponseTooLargeError, UnsafeUrlError } from "@/lib/safe-public-fetch";
import { isAllowedProxyImageUrl } from "@/lib/security";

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

export async function GET(request: NextRequest) {
  const started = performance.now();
  const ip = getClientIp(request);
  const limit = await checkRateLimit(`image-proxy:${ip}`, MAX_IMAGE_LOOKUP_REQUESTS);

  if (!limit.ok) {
    return denyRateLimit(
      limit,
      (seconds) => `Too many requests. Try again in ${seconds}s.`,
      "Try again in a minute."
    );
  }

  const raw = request.nextUrl.searchParams.get("url");
  const target = raw ? toHttpsUrl(raw) : "";
  let host = "";
  try {
    host = target ? new URL(target).host : "";
  } catch {
    host = "";
  }

  if (!target || !isAllowedProxyImageUrl(target)) {
    logProxy(started, false, host, 400);
    return placeholderImage();
  }

  try {
    let referer = "https://www.google.com/";
    try {
      referer = new URL(target).origin + "/";
    } catch {
      // keep default referer
    }

    const upstream = await fetchPublicHttp(target, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
        Referer: referer,
      },
      signal: AbortSignal.timeout(8_000),
    });

    if (!upstream.ok) {
      logProxy(started, false, host, upstream.status);
      return placeholderImage();
    }

    const contentType = upstream.headers.get("content-type") ?? "image/jpeg";
    if (!contentType.startsWith("image/") && contentType !== "application/octet-stream") {
      logProxy(started, false, host, 415);
      return placeholderImage();
    }

    const buffer = await upstream.arrayBuffer();
    if (buffer.byteLength > 10 * 1024 * 1024) {
      logProxy(started, false, host, 413);
      return placeholderImage();
    }

    logProxy(started, true, host, upstream.status);
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": contentType.startsWith("image/") ? contentType : "image/jpeg",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch (error) {
    const status = error instanceof UnsafeUrlError ? 400 : error instanceof ResponseTooLargeError ? 413 : 502;
    logProxy(started, false, host, status);
    return placeholderImage();
  }
}
