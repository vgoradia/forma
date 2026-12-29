import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test("a missing page offers Scan a find and Home", async ({ page }) => {
  await page.goto("/this-page-does-not-exist");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  const scan = page.getByRole("link", { name: "Scan a find" });
  await expect(scan).toHaveAttribute("href", "/scan");
  const box = await scan.boundingBox();
  expect(box && box.height >= 44 && box.width >= 44).toBe(true);
  await expect(page.getByRole("link", { name: "Home", exact: true })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "Pricing" }).first()).toBeVisible();
});

test("scan failures keep the description and offer a retry", async ({ page }) => {
  await page.goto("/scan?mode=search");
  await page.getByLabel("Describe the item").fill("camel blazer");

  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify({
        error: "sk-ant-api03-should-not-render",
        code: "provider_rate_limited",
      }),
    })
  );
  await page.getByRole("button", { name: "Get my verdict" }).click();
  await expect(page.getByText("Forma is busy right now")).toBeVisible();
  await expect(page.getByText("sk-ant-api03-should-not-render")).toHaveCount(0);
  await expect(page.getByLabel("Describe the item")).toHaveValue("camel blazer");

  await page.unroute("**/api/analyze");
  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: "upstream",
        code: "provider_unavailable",
      }),
    })
  );
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("The scan service hit a snag")).toBeVisible();
  await expect(page.getByLabel("Describe the item")).toHaveValue("camel blazer");

  await page.unroute("**/api/analyze");
  await page.route("**/api/analyze", (route) => route.abort("internetdisconnected"));
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("You look offline")).toBeVisible();
  await expect(page.getByLabel("Describe the item")).toHaveValue("camel blazer");

  await page.unroute("**/api/analyze");
  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      status: 500,
      contentType: "text/html",
      body: "<html><body>Error sk-ant-api03-htmlsecret at analyze</body></html>",
    })
  );
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Something went wrong. Please try again.")).toBeVisible();
  await expect(page.getByText("sk-ant-api03-htmlsecret")).toHaveCount(0);
  await expect(page.getByLabel("Describe the item")).toHaveValue("camel blazer");
});

test("a HEIC photo the browser cannot decode is still submitted", async ({ page }) => {
  await page.goto("/scan");
  let sent = false;
  await page.route("**/api/analyze", async (route) => {
    sent = true;
    const body = route.request().postDataBuffer();
    expect(body && body.length).toBeGreaterThan(20);
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ error: "stop", code: "invalid_input" }),
    });
  });
  await page.locator('input[type="file"]').setInputFiles({
    name: "coat.heic",
    mimeType: "image/heic",
    buffer: Buffer.from("ftypheic-not-a-decodable-photo"),
  });
  await expect(page.getByText("coat.heic")).toBeVisible();
  await expect(page.getByText("doesn't look like a photo")).toHaveCount(0);
  await page.getByRole("button", { name: "Get my verdict" }).click();
  await expect.poll(() => sent).toBe(true);
});

test("a bad upload explains the problem and leaves the form usable", async ({ page }) => {
  await page.goto("/scan");
  await page.locator('input[type="file"]').setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not a photo"),
  });
  await expect(page.getByText("isn't supported")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.getByRole("button", { name: "Describe" }).click();
  await expect(page.getByLabel("Describe the item")).toBeVisible();
});

test("the guest scan limit keeps the description and asks them to sign in", async ({ page }) => {
  await page.goto("/scan?mode=search");
  await page.getByLabel("Describe the item").fill("linen shirt");
  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      status: 402,
      contentType: "application/json",
      body: JSON.stringify({
        error: "You've used your guest scans this month. Sign in with Google or email for more free scans.",
        code: "guest_limit_reached",
        used: 3,
        limit: 3,
      }),
    })
  );
  await page.getByRole("button", { name: "Get my verdict" }).click();
  await expect(page.getByRole("heading", { name: /guest scans/i })).toBeVisible();
  await expect(page.getByText("A screenshot, link, or description you add below stays on this page.")).toBeVisible();
  await expect(page.getByText("More free scans this month")).toBeVisible();
  await expect(page.getByText("Verdicts saved to your account")).toBeVisible();
  await expect(page.getByLabel("Describe the item")).toHaveValue("linen shirt");
});
