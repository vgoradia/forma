/** HTTPS page + CSP `img-src https:` cannot load an http image. Upgrade the scheme. */
export function toHttpsUrl(url: string): string {
  let trimmed = url.trim();
  if (trimmed.startsWith("//")) trimmed = `https:${trimmed}`;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:") parsed.protocol = "https:";
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

/**
 * Direct image URL. Google image-result pages store the file in `imgurl`,
 * often as http://. Unwrap that before it is stored or proxied.
 */
export function canonicalImageUrl(url: string): string {
  const upgraded = toHttpsUrl(url);
  try {
    const parsed = new URL(upgraded);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return upgraded;
    const host = parsed.hostname.toLowerCase();
    const google = host === "google.com" || host.endsWith(".google.com");
    if (!google) return parsed.protocol === "http:" ? toHttpsUrl(parsed.toString()) : parsed.toString();
    const nested = parsed.searchParams.get("imgurl")?.trim();
    if (!nested) return parsed.toString();
    const inner = toHttpsUrl(nested);
    const innerParsed = new URL(inner);
    if (innerParsed.protocol !== "https:") return parsed.toString();
    if (innerParsed.hostname.toLowerCase().endsWith(".google.com") && innerParsed.searchParams.has("imgurl")) {
      return parsed.toString();
    }
    return innerParsed.toString();
  } catch {
    return upgraded;
  }
}

export function proxiedImageUrl(url: string): string {
  if (url.startsWith("data:") || url.startsWith("/api/image")) return url;
  return `/api/image?url=${encodeURIComponent(canonicalImageUrl(url))}`;
}

/** Always proxy external http(s) URLs so retailer/CDN hotlink blocks don't break production. */
export function getDisplayImageSrc(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return trimmed;
  if (trimmed.startsWith("data:") || trimmed.startsWith("/")) return trimmed;
  if (trimmed.startsWith("//") || trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return proxiedImageUrl(trimmed);
  }
  return trimmed;
}

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

/** Header sets for one upstream image fetch. 403s often depend on Referer. */
export function imageFetchHeaders(target: string, attempt: number): Record<string, string> {
  let origin = "https://www.google.com/";
  let host = "";
  try {
    const parsed = new URL(target);
    origin = `${parsed.origin}/`;
    host = parsed.hostname.toLowerCase();
  } catch {
    // keep the google default
  }

  const wikimedia = host.endsWith(".wikimedia.org") || host.endsWith(".wikipedia.org");
  const headers: Record<string, string> = {
    "User-Agent": wikimedia
      ? "Forma/1.0 (https://www.shopwithforma.com; product images)"
      : BROWSER_UA,
    Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
  };
  if (wikimedia) headers["Api-User-Agent"] = "Forma/1.0 (https://www.shopwithforma.com)";
  if (attempt === 0) headers.Referer = origin;
  else if (attempt === 1) headers.Referer = "https://www.google.com/";
  return headers;
}

/** JPEG, PNG, GIF, WebP, or AVIF, from the bytes rather than a flaky Content-Type. */
export function sniffImageContentType(bytes: Uint8Array): string | undefined {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return "image/gif";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8] ?? 0, bytes[9] ?? 0, bytes[10] ?? 0, bytes[11] ?? 0);
    if (brand === "avif" || brand === "avis") return "image/avif";
  }
  return undefined;
}

function svgHasScript(bytes: Uint8Array): boolean {
  const sample = new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, 4096)).toLowerCase();
  return sample.includes("<script") || sample.includes("javascript:") || sample.includes("onload=");
}

/**
 * Content-Type safe to send for an upstream body. HTML error pages and
 * script-bearing SVGs are rejected so the card can show the placeholder.
 */
export function acceptedImageContentType(header: string | null, bytes: Uint8Array): string | undefined {
  const sniffed = sniffImageContentType(bytes);
  if (sniffed) return sniffed;
  const mime = header?.split(";")[0]?.trim().toLowerCase() ?? "";
  const head = new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, 64)).trim().toLowerCase();
  const html = head.startsWith("<!doctype") || head.startsWith("<html");
  if (html || (head.startsWith("<?xml") && mime !== "image/svg+xml")) {
    return undefined;
  }
  if (mime === "image/svg+xml") {
    if (svgHasScript(bytes) || head.startsWith("<!doctype") || head.startsWith("<html")) return undefined;
    return "image/svg+xml";
  }
  if (mime.startsWith("image/") && !head.startsWith("<")) return mime;
  return undefined;
}

/** On-brand card when a retailer image cannot be fetched. Same-origin, so CSP allows it. */
export const IMAGE_PLACEHOLDER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800" role="img" aria-label="Product image unavailable">
  <rect width="800" height="800" fill="#eef0ff"/>
  <g fill="none" stroke="#5558e6" stroke-width="16" stroke-linejoin="round" stroke-linecap="round" opacity="0.85">
    <rect x="210" y="230" width="380" height="300" rx="36"/>
    <circle cx="330" cy="330" r="36"/>
    <path d="M250 490 l90-100 70 70 55-70 115 100"/>
  </g>
</svg>`;

export const IMAGE_PLACEHOLDER_DATA_URI = `data:image/svg+xml,${encodeURIComponent(IMAGE_PLACEHOLDER_SVG)}`;
