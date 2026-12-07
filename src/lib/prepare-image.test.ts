import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { compressImageForModel } from "./prepare-image";

describe("compressImageForModel", () => {
  it("shrinks a large upload to a jpeg under 1024px", async () => {
    const source = await sharp({
      create: { width: 2400, height: 1600, channels: 3, background: { r: 180, g: 40, b: 60 } },
    })
      .png()
      .toBuffer();

    const compressed = await compressImageForModel({
      type: "image",
      base64: source.toString("base64"),
      mimeType: "image/png",
    });

    expect(compressed.mimeType).toBe("image/jpeg");
    expect(compressed.base64.length).toBeLessThan(source.toString("base64").length);

    const meta = await sharp(Buffer.from(compressed.base64, "base64")).metadata();
    expect(meta.format).toBe("jpeg");
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBeLessThanOrEqual(1024);
  });

  it("keeps the original bytes when the image cannot be decoded", async () => {
    const original = {
      type: "image" as const,
      base64: Buffer.from("not-an-image").toString("base64"),
      mimeType: "image/jpeg",
    };
    await expect(compressImageForModel(original)).resolves.toEqual(original);
  });
});
