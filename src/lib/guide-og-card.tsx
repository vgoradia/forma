import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { seoPageHeading, type SeoPageEntry, type SeoVerdict } from "@/lib/seo-pages";
import { imageDataUri } from "@/lib/site-og-card";
import { formatPrice } from "@/lib/utils";

export const GUIDE_OG = {
  width: 1200,
  height: 630,
  type: "image/png",
} as const;

export const GUIDE_OG_COPY = {
  wordmark: "Forma",
  domain: "shopwithforma.com",
  worthItKicker: "Worth it",
  dupesKicker: "Dupes",
} as const;

const BRAND_MARK_PATH = join(process.cwd(), "public/icons/icon-512.png");
const BOLD_FONT_PATH = join(process.cwd(), "assets/og/Geist-Bold.ttf");
const REGULAR_FONT_PATH = join(process.cwd(), "assets/og/Geist-Regular.ttf");

const [brandMarkBytes, geistBold, geistRegular] = await Promise.all([
  readFile(BRAND_MARK_PATH),
  readFile(BOLD_FONT_PATH),
  readFile(REGULAR_FONT_PATH),
]);

const brandMarkSrc = imageDataUri(brandMarkBytes);

function asArrayBuffer(buffer: Buffer): ArrayBuffer {
  const copy = new Uint8Array(buffer.byteLength);
  copy.set(buffer);
  return copy.buffer;
}

function clip(text: string, max: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1).trimEnd()}…`;
}

export function guideOgPriceRange(entry: Pick<SeoPageEntry, "priceEstimate">): string {
  const { low, high } = entry.priceEstimate;
  if (low === high) return `Est. ${formatPrice(low)}`;
  return `Est. ${formatPrice(low)}–${formatPrice(high)}`;
}

export function guideOgDupeLabel(count: number): string {
  return count === 1 ? "1 dupe" : `${count} dupes`;
}

export function guideOgAlt(entry: Pick<SeoPageEntry, "type" | "itemName" | "verdict" | "dupes">): string {
  if (entry.type === "worth-it") return `${entry.itemName} — ${entry.verdict} — Forma`;
  return `${entry.itemName} dupes — Forma`;
}

const VERDICT_PILL: Record<SeoVerdict, string> = {
  Buy: "#059669",
  Wait: "#D97706",
  Skip: "#DC2626",
};

function VerdictBadge({ verdict }: { verdict: SeoVerdict }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: VERDICT_PILL[verdict],
        color: "#FFFFFF",
        fontSize: 28,
        fontWeight: 700,
        letterSpacing: 0.8,
        borderRadius: 999,
        padding: "12px 22px",
        lineHeight: 1,
      }}
    >
      {verdict}
    </div>
  );
}

function InfoChip({ label }: { label: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        background: "#2C2F52",
        borderWidth: 2,
        borderStyle: "solid",
        borderColor: "#6366F1",
        borderRadius: 22,
        padding: "12px 18px",
        color: "#FFFFFF",
        fontSize: 24,
        fontWeight: 700,
        lineHeight: 1,
      }}
    >
      {label}
    </div>
  );
}

export function renderGuideOgImage(entry: SeoPageEntry): ImageResponse {
  const kicker = entry.type === "worth-it" ? GUIDE_OG_COPY.worthItKicker : GUIDE_OG_COPY.dupesKicker;
  const heading = clip(seoPageHeading(entry), 84);
  const headingSize = heading.length > 46 ? 46 : 56;
  const priceRange = guideOgPriceRange(entry);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#1A1B26",
          backgroundImage: "linear-gradient(155deg, #2C2A55 0%, #1A1B26 36%, #1A1B26 68%, #26244E 100%)",
          padding: "64px 72px",
          fontFamily: "Geist",
          color: "#FFFFFF",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            {/* next/og renders a plain img. next/image is not supported here. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={brandMarkSrc}
              alt=""
              width={96}
              height={96}
              style={{ width: 96, height: 96, borderRadius: 22 }}
            />
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 52, fontWeight: 700, letterSpacing: -1.6, lineHeight: 1 }}>
                {GUIDE_OG_COPY.wordmark}
              </span>
              <span style={{ fontSize: 22, fontWeight: 400, color: "#A5B4FC", lineHeight: 1 }}>{kicker}</span>
            </div>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              background: "#312E81",
              color: "#E0E7FF",
              fontSize: 22,
              fontWeight: 700,
              borderRadius: 999,
              padding: "12px 20px",
              lineHeight: 1,
            }}
          >
            {entry.category}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <span style={{ fontSize: headingSize, fontWeight: 700, letterSpacing: -1.6, lineHeight: 1.08 }}>{heading}</span>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {entry.type === "worth-it" ? <VerdictBadge verdict={entry.verdict} /> : null}
            {entry.type === "dupes" ? <InfoChip label={guideOgDupeLabel(entry.dupes.length)} /> : null}
            <InfoChip label={priceRange} />
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
          <span style={{ fontSize: 24, fontWeight: 700, color: "#A5B4FC" }}>{GUIDE_OG_COPY.domain}</span>
        </div>
      </div>
    ),
    {
      width: GUIDE_OG.width,
      height: GUIDE_OG.height,
      fonts: [
        { name: "Geist", data: asArrayBuffer(geistBold), weight: 700, style: "normal" },
        { name: "Geist", data: asArrayBuffer(geistRegular), weight: 400, style: "normal" },
      ],
    }
  );
}
