import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { KEEP_OR_RETURN_OG } from "@/lib/keep-or-return";
import { imageDataUri } from "@/lib/site-og-card";

export const KEEP_OR_RETURN_OG_COPY = {
  wordmark: "Forma",
  kicker: "Keep or return",
  badge: "Holiday returns",
  headlineLead: "Keep it, return it,",
  headlineTail: "or exchange it?",
  support: "Scan a gift or a recent buy. Get prices, dupes, and a clear call.",
  ctaLead: "Try it free at",
  ctaDomain: "shopwithforma.com/keep-or-return",
  keepLabel: "KEEP",
  keepDetail: "Worth holding onto",
  returnLabel: "RETURN",
  returnDetail: "Send it back",
  exchangeLabel: "EXCHANGE",
  exchangeDetail: "Better size or dupe",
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

function VerdictChip({
  label,
  detail,
  pill,
}: {
  label: string;
  detail: string;
  pill: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        background: "#2C2F52",
        borderWidth: 2,
        borderStyle: "solid",
        borderColor: "#6366F1",
        borderRadius: 22,
        padding: "12px 16px 12px 12px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: pill,
          color: "#FFFFFF",
          fontSize: 18,
          fontWeight: 700,
          letterSpacing: 0.6,
          borderRadius: 999,
          padding: "8px 12px",
          lineHeight: 1,
        }}
      >
        {label}
      </div>
      <span style={{ fontSize: 18, fontWeight: 400, color: "#E4E4E7", lineHeight: 1.2 }}>{detail}</span>
    </div>
  );
}

export function renderKeepOrReturnOgImage(): ImageResponse {
  const copy = KEEP_OR_RETURN_OG_COPY;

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
            <span style={{ fontSize: 64, fontWeight: 700, letterSpacing: -2, lineHeight: 1.05 }}>{copy.headlineLead}</span>
            <span
              style={{
                fontSize: 64,
                fontWeight: 700,
                letterSpacing: -2,
                lineHeight: 1.05,
                color: "#A5B4FC",
              }}
            >
              {copy.headlineTail}
            </span>
          </div>
          <span style={{ fontSize: 28, fontWeight: 400, color: "#E4E4E7", lineHeight: 1.35 }}>{copy.support}</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <VerdictChip label={copy.keepLabel} detail={copy.keepDetail} pill="#059669" />
            <VerdictChip label={copy.returnLabel} detail={copy.returnDetail} pill="#DC2626" />
            <VerdictChip label={copy.exchangeLabel} detail={copy.exchangeDetail} pill="#EA580C" />
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
          <span style={{ fontSize: 22, fontWeight: 700, color: "#FFFFFF" }}>{copy.ctaLead}</span>
          <span style={{ fontSize: 22, fontWeight: 700, color: "#A5B4FC" }}>{copy.ctaDomain}</span>
        </div>
      </div>
    ),
    {
      width: KEEP_OR_RETURN_OG.width,
      height: KEEP_OR_RETURN_OG.height,
      fonts: [
        { name: "Geist", data: asArrayBuffer(geistBold), weight: 700, style: "normal" },
        { name: "Geist", data: asArrayBuffer(geistRegular), weight: 400, style: "normal" },
      ],
    }
  );
}
