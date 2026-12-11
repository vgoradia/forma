import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, it } from "vitest";
import { SHARE_IMAGE } from "./seo";
import { imageDataUri, renderSiteOgImage, SITE_OG_COPY, SITE_OG_MARK } from "./site-og-card";

const root = process.cwd();

describe("site open graph card", () => {
  it("does not advertise the misnamed logo jpeg as a png", () => {
    const misnamed = readFileSync(path.join(root, "public/forma-logo.png"));
    const uri = imageDataUri(misnamed);
    assert.match(uri, /^data:image\/jpeg;base64,/);
    assert.equal(uri.includes("image/png"), false);

    const icon = readFileSync(path.join(root, "public/icons/icon-512.png"));
    assert.match(imageDataUri(icon), /^data:image\/png;base64,/);
  });

  it("keeps launch copy off the share card", () => {
    const text = Object.values(SITE_OG_COPY).join("\n");
    assert.match(text, /Buy it or skip it\?/);
    assert.match(text, /Know before you checkout\./);
    assert.equal(
      SITE_OG_COPY.support,
      "Snap any find. Get a verdict, estimated prices and secondhand options."
    );
    assert.equal(/real prices/i.test(text), false);
    assert.equal(/in seconds/i.test(text), false);
    assert.match(text, /Try it free at/);
    assert.match(text, /shopwithforma\.com/);
    assert.equal(/scan/i.test(text), false);
    assert.equal(text.includes("300"), false);
    assert.equal(text.includes("8"), false);
    assert.equal(SITE_OG_COPY.buyPrice, "$64");

    const route = readFileSync(path.join(root, "src/app/opengraph-image.tsx"), "utf8");
    assert.match(route, /renderSiteOgImage/);
    assert.match(route, /alt = SHARE_IMAGE\.alt/);
    assert.equal(route.includes("data:image/png"), false);
    assert.equal(route.includes("forma-logo.png"), false);
    assert.equal(SHARE_IMAGE.alt, "Forma — AI Shopping Copilot");
  });

  it("renders a 1200x630 png with the brand mark painted", async () => {
    const response = renderSiteOgImage();
    assert.equal(response.headers.get("content-type"), "image/png");
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");

    const meta = await sharp(bytes).metadata();
    assert.equal(meta.format, "png");
    assert.equal(meta.width, SHARE_IMAGE.width);
    assert.equal(meta.height, SHARE_IMAGE.height);

    const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { x, y, size } = SITE_OG_MARK;
    let white = 0;
    for (let py = y; py < y + size; py++) {
      for (let px = x; px < x + size; px++) {
        const i = (py * info.width + px) * 4;
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;
        if (r > 220 && g > 220 && b > 220) white++;
      }
    }
    assert.ok(white > 400, `brand mark did not paint in the logo tile (${white} white pixels)`);

    let buyGreen = 0;
    let skipRed = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      if (r < 30 && g > 110 && g < 180 && b > 70 && b < 140) buyGreen++;
      if (r > 180 && g < 70 && b < 70) skipRed++;
    }
    assert.ok(buyGreen > 80, `BUY chip missing (${buyGreen} green pixels)`);
    assert.ok(skipRed > 80, `SKIP chip missing (${skipRed} red pixels)`);
  });
});
