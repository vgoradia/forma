import { expect, test, type Page } from "@playwright/test";

const MIN = 44;

const pages = [
  "/",
  "/?ref=producthunt",
  "/scan",
  "/scan?mode=link",
  "/scan?mode=search",
  "/scan?mode=return",
  "/keep-or-return",
  "/scan?quotaPreview=guest-0",
  "/scan?quotaPreview=free-0",
  "/scan?quotaPreview=free-1",
  "/pricing",
  "/login",
  "/about",
  "/privacy",
  "/terms",
  "/affiliate-disclosure",
  "/analysis/demo",
  "/worth-it",
  "/worth-it/black-satin-slip-dress",
  "/worth-it/white-leather-sneaker",
  "/worth-it/hoka-clifton-11",
  "/dupes",
  "/dupes/cream-wool-coat",
  "/dupes/hoka-clifton-11-dupes",
  "/this-page-does-not-exist",
];

type Offender = {
  name: string;
  tag: string;
  width: number;
  height: number;
};

async function undersizedTargets(page: Page): Promise<Offender[]> {
  return page.evaluate((min) => {
    const selectors = [
      "a[href]",
      "button",
      "input:not([type='hidden']):not([type='file'])",
      "textarea",
      "select",
      "label:has(input)",
      "[role='button']",
      "[role='switch']",
      "[role='link']",
    ].join(", ");

    const round = (value: number) => Math.round(value * 10) / 10;

    const owns = (el: Element, x: number, y: number) => {
      if (x < 1 || y < 1 || x > window.innerWidth - 1 || y > window.innerHeight - 1) return false;
      const hit = document
        .elementsFromPoint(x, y)
        .find((node) => node.localName !== "nextjs-portal" && !node.closest("nextjs-portal"));
      return hit === el || Boolean(hit && el.contains(hit));
    };

    const extent = (el: Element, rect: DOMRect) => {
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      if (!owns(el, cx, cy)) return { width: 0, height: 0 };
      let left = 0;
      let right = 0;
      let up = 0;
      let down = 0;
      for (let distance = 1; distance <= 48 && cx - distance >= 1; distance += 1) {
        if (!owns(el, cx - distance, cy)) break;
        left = distance;
      }
      for (let distance = 1; distance <= 48 && cx + distance <= window.innerWidth - 1; distance += 1) {
        if (!owns(el, cx + distance, cy)) break;
        right = distance;
      }
      for (let distance = 1; distance <= 48 && cy - distance >= 1; distance += 1) {
        if (!owns(el, cx, cy - distance)) break;
        up = distance;
      }
      for (let distance = 1; distance <= 48 && cy + distance <= window.innerHeight - 1; distance += 1) {
        if (!owns(el, cx, cy + distance)) break;
        down = distance;
      }
      return { width: left + right + 1, height: up + down + 1 };
    };

    const offenders: Offender[] = [];
    const seen = new Set<Element>();

    for (const el of document.querySelectorAll(selectors)) {
      if (seen.has(el)) continue;
      seen.add(el);
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) continue;
      if (style.pointerEvents === "none") continue;
      el.scrollIntoView({ block: "center", inline: "center" });
      const rects = Array.from(el.getClientRects()).filter((rect) => rect.width >= 1 && rect.height >= 1);
      if (rects.length === 0) continue;

      let width = Infinity;
      let height = Infinity;
      for (const rect of rects) {
        const size = extent(el, rect);
        width = Math.min(width, size.width);
        height = Math.min(height, size.height);
      }
      if (width >= min && height >= min) continue;

      const name = (el.getAttribute("aria-label") || el.textContent || (el as HTMLInputElement).placeholder || el.tagName)
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80);
      offenders.push({
        name,
        tag: el.tagName.toLowerCase(),
        width: round(width),
        height: round(height),
      });
    }

    return offenders;
  }, MIN);
}

for (const path of pages) {
  test(`${path} targets are at least 44px`, async ({ page }) => {
    await page.goto(path, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    if (path.startsWith("/analysis/demo")) {
      await page.getByRole("link", { name: "View product" }).waitFor();
    }
    const offenders = await undersizedTargets(page);
    expect(offenders).toEqual([]);
  });
}

test("scan remove and dismiss targets are at least 44px", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/scan", { waitUntil: "load" });
  await page.getByRole("button", { name: "Upload" }).waitFor();
  await page.locator('input[type="file"]').setInputFiles({
    name: "sample.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64"
    ),
  });
  await page.getByRole("button", { name: "Remove image" }).waitFor();
  expect(await undersizedTargets(page)).toEqual([]);

  await page.route("**/api/analyze", (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: "{}" })
  );
  await page.goto("/scan?mode=search", { waitUntil: "load" });
  await page.getByLabel("Describe the item").fill("linen blazer");
  await page.getByRole("button", { name: "Get my verdict" }).click();
  await page.getByRole("button", { name: "Try again" }).waitFor();
  await expect(page.getByLabel("Describe the item")).toHaveValue("linen blazer");
  expect(await undersizedTargets(page)).toEqual([]);
});
