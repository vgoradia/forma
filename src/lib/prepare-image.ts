import type { AnalyzeInput } from "./types";

const MAX_EDGE = 1024;
const JPEG_QUALITY = 72;
/** Already-small JPEGs are not worth a second encode. */
const PASSTHROUGH_BYTES = 180_000;

type ImageInput = Extract<AnalyzeInput, { type: "image" }>;

/**
 * Shrink an uploaded image before the vision call. A smaller JPEG costs fewer
 * image tokens and uploads faster. The original is kept when encoding fails
 * or would not be smaller.
 */
export async function compressImageForModel(input: ImageInput): Promise<ImageInput> {
  const before = Buffer.from(input.base64, "base64");
  try {
    const sharp = (await import("sharp")).default;
    const pipeline = sharp(before, { failOn: "none" }).rotate();
    const meta = await pipeline.metadata();
    const edge = Math.max(meta.width ?? 0, meta.height ?? 0);
    const alreadySmall =
      edge > 0 &&
      edge <= MAX_EDGE &&
      input.mimeType === "image/jpeg" &&
      before.byteLength <= PASSTHROUGH_BYTES;
    if (alreadySmall) return input;

    const encoded = await pipeline
      .resize({
        width: MAX_EDGE,
        height: MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: JPEG_QUALITY })
      .toBuffer();

    if (encoded.byteLength === 0) return input;
    if (encoded.byteLength >= before.byteLength && input.mimeType === "image/jpeg" && edge <= MAX_EDGE) {
      return input;
    }

    return {
      type: "image",
      base64: encoded.toString("base64"),
      mimeType: "image/jpeg",
    };
  } catch (error) {
    console.warn(
      "Image preprocess skipped:",
      error instanceof Error ? error.message : "encode failed"
    );
    return input;
  }
}
