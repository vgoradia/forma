/** HTTPS page + CSP `img-src https:` cannot load an http image. Upgrade the scheme. */
export function toHttpsUrl(url: string): string {
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:") parsed.protocol = "https:";
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export function proxiedImageUrl(url: string): string {
  if (url.startsWith("data:") || url.startsWith("/api/image")) return url;
  return `/api/image?url=${encodeURIComponent(toHttpsUrl(url))}`;
}

/** Always proxy external http(s) URLs so retailer/CDN hotlink blocks don't break production. */
export function getDisplayImageSrc(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return trimmed;
  if (trimmed.startsWith("data:") || trimmed.startsWith("/")) return trimmed;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return proxiedImageUrl(trimmed);
  }
  return trimmed;
}

/** Neutral card shown when a retailer image cannot be fetched. Same-origin, so CSP allows it. */
export const IMAGE_PLACEHOLDER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800" role="img" aria-label="Product image unavailable">
  <rect width="800" height="800" fill="#f3f4f6"/>
  <g fill="none" stroke="#d1d5db" stroke-width="10" stroke-linejoin="round" stroke-linecap="round">
    <rect x="250" y="270" width="300" height="220" rx="24"/>
    <circle cx="340" cy="345" r="28"/>
    <path d="M275 455 l70-70 48 48 42-54 90 76"/>
  </g>
</svg>`;
