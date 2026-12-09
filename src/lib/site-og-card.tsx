import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SHARE_IMAGE } from "@/lib/seo";

/** Copy rendered on the public share card. No scan counts. */
export const SITE_OG_COPY = {
  wordmark: "Forma",
  kicker: "Buy or skip",
  badge: "Before you checkout",
  headlineLead: "Buy it or skip it?",
  headlineTail: "Know before you checkout.",
  support: "Snap any find. Get a verdict, real prices and secondhand options in seconds.",
  ctaLead: "Try it free at",
  ctaDomain: "shopwithforma.com",
  buyLabel: "BUY",
  buyPrice: "$64",
  buyDetail: "Cowl neck dress",
  skipLabel: "SKIP",
  skipPrice: "$210",
  skipDetail: "Higher price",
} as const;

/** Logo tile origin. Tests use this to confirm the mark actually painted. */
export const SITE_OG_MARK = { x: 72, y: 64, size: 96 } as const;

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

/**
 * `public/forma-logo.png` is a JPEG with a .png name. Advertising those bytes
 * as image/png makes Satori paint an empty box, which is the blank top half
 * of the old card. Sniff the signature and label the data URI correctly.
 */
export function imageDataUri(bytes: Uint8Array): string {
  const png =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  const jpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const mime = png ? "image/png" : jpeg ? "image/jpeg" : null;
  if (!mime) {
    throw new Error("Brand mark must be a PNG or JPEG");
  }
  const base64 = Buffer.from(bytes).toString("base64");
  return `data:${mime};base64,${base64}`;
}

type ChipProps = {
  label: string;
  price: string;
  detail: string;
  pill: string;
  ink: string;
};

function VerdictChip({ label, price, detail, pill, ink }: ChipProps) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 16,
        background: "#2C2F52",
        borderWidth: 2,
        borderStyle: "solid",
        borderColor: "#6366F1",
        borderRadius: 22,
        padding: "14px 22px 14px 14px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: pill,
          color: ink,
          fontSize: 22,
          fontWeight: 700,
          letterSpacing: 0.8,
          borderRadius: 999,
          padding: "10px 16px",
          lineHeight: 1,
        }}
      >
        {label}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ fontSize: 32, fontWeight: 700, color: "#FFFFFF", lineHeight: 1.05 }}>{price}</span>
        <span style={{ fontSize: 18, fontWeight: 400, color: "#C4C4CC", lineHeight: 1.2 }}>{detail}</span>
      </div>
    </div>
  );
}

export function renderSiteOgImage(): ImageResponse {
  const copy = SITE_OG_COPY;
  const mark = SITE_OG_MARK;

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
          padding: `${mark.y}px 72px 64px`,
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
              width={mark.size}
              height={mark.size}
              style={{ width: mark.size, height: mark.size, borderRadius: 22 }}
            />
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 52, fontWeight: 700, letterSpacing: -1.6, lineHeight: 1 }}>{copy.wordmark}</span>
              <span style={{ fontSize: 22, fontWeight: 400, color: "#A5B4FC", lineHeight: 1 }}>{copy.kicker}</span>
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
            {copy.badge}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 72, fontWeight: 700, letterSpacing: -2.2, lineHeight: 1.05 }}>{copy.headlineLead}</span>
            <span
              style={{
                fontSize: 72,
                fontWeight: 700,
                letterSpacing: -2.2,
                lineHeight: 1.05,
                color: "#A5B4FC",
              }}
            >
              {copy.headlineTail}
            </span>
          </div>
          <span style={{ fontSize: 28, fontWeight: 400, color: "#E4E4E7", lineHeight: 1.35 }}>{copy.support}</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <VerdictChip
              label={copy.buyLabel}
              price={copy.buyPrice}
              detail={copy.buyDetail}
              pill="#059669"
              ink="#FFFFFF"
            />
            <VerdictChip
              label={copy.skipLabel}
              price={copy.skipPrice}
              detail={copy.skipDetail}
              pill="#DC2626"
              ink="#FFFFFF"
            />
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={{ fontSize: 24, fontWeight: 700, color: "#FFFFFF" }}>{copy.ctaLead}</span>
            <span style={{ fontSize: 24, fontWeight: 700, color: "#A5B4FC" }}>{copy.ctaDomain}</span>
          </div>
        </div>
      </div>
    ),
    {
      width: SHARE_IMAGE.width,
      height: SHARE_IMAGE.height,
      fonts: [
        { name: "Geist", data: asArrayBuffer(geistBold), weight: 700, style: "normal" },
        { name: "Geist", data: asArrayBuffer(geistRegular), weight: 400, style: "normal" },
      ],
    }
  );
}
