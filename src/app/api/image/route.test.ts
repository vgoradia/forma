import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  fetchPublicHttp: vi.fn(),
  checkRateLimit: vi.fn(),
}));

vi.mock("@/lib/safe-public-fetch", () => ({
  fetchPublicHttp: mocks.fetchPublicHttp,
  UnsafeUrlError: class UnsafeUrlError extends Error {
    constructor(message?: string) {
      super(message);
      this.name = "UnsafeUrlError";
    }
  },
  ResponseTooLargeError: class ResponseTooLargeError extends Error {},
}));

vi.mock("@/lib/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/rate-limit")>();
  return {
    ...actual,
    checkRateLimit: mocks.checkRateLimit,
    getClientIp: () => "203.0.113.10",
  };
});

import { ipRateLimitKey } from "@/lib/rate-limit";
import { GET } from "./route";

const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);

function imageRequest(url: string) {
  return new NextRequest(`https://www.shopwithforma.com/api/image?url=${encodeURIComponent(url)}`);
}

beforeEach(() => {
  mocks.fetchPublicHttp.mockReset();
  mocks.checkRateLimit.mockReset();
  mocks.checkRateLimit.mockResolvedValue({ ok: true });
});

describe("image proxy", () => {
  it("retries a hotlink 403 with another referer and returns the image", async () => {
    mocks.fetchPublicHttp
      .mockResolvedValueOnce(new Response("blocked", { status: 403, headers: { "content-type": "text/html" } }))
      .mockResolvedValueOnce(new Response(jpeg, { status: 200, headers: { "content-type": "image/jpeg" } }));

    const response = await GET(imageRequest("https://images.example.com/poncho.jpg"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("image/jpeg");
    expect(mocks.checkRateLimit).toHaveBeenCalledWith(ipRateLimitKey("image-proxy", "203.0.113.10"), 120);
    expect(ipRateLimitKey("image-proxy", "203.0.113.10")).not.toContain("203.0.113.10");
    expect(mocks.fetchPublicHttp).toHaveBeenCalledTimes(2);
    const firstHeaders = mocks.fetchPublicHttp.mock.calls[0]?.[1].headers as Record<string, string>;
    const secondHeaders = mocks.fetchPublicHttp.mock.calls[1]?.[1].headers as Record<string, string>;
    expect(firstHeaders.Referer).toBe("https://images.example.com/");
    expect(secondHeaders.Referer).toBe("https://www.google.com/");
    expect(mocks.fetchPublicHttp.mock.calls[0]?.[1].allowHttp).toBe(true);
  });

  it("returns a placeholder image instead of a rate-limit error", async () => {
    mocks.checkRateLimit.mockResolvedValue({ ok: false, retryAfter: 30 });
    const response = await GET(imageRequest("https://images.example.com/poncho.jpg"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("image/svg+xml");
    expect(response.headers.get("x-forma-image")).toBe("placeholder");
    expect(mocks.fetchPublicHttp).not.toHaveBeenCalled();
    await expect(response.text()).resolves.toContain("<svg");
  });

  it("fetches the original http URL on the server when https cannot connect", async () => {
    mocks.fetchPublicHttp
      .mockRejectedValueOnce(new Error("tls"))
      .mockResolvedValueOnce(
        new Response(jpeg, { status: 200, headers: { "content-type": "application/octet-stream" } })
      );

    const response = await GET(imageRequest("http://cdn.example.com/a.jpg"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(mocks.fetchPublicHttp.mock.calls[0]?.[0]).toBe("https://cdn.example.com/a.jpg");
    expect(mocks.fetchPublicHttp.mock.calls[1]?.[0]).toBe("http://cdn.example.com/a.jpg");
    const body = new Uint8Array(await response.arrayBuffer());
    expect(Array.from(body)).toEqual(Array.from(jpeg));
  });

  it("unwraps a Google imgurl before fetching, including an http image", async () => {
    mocks.fetchPublicHttp.mockResolvedValueOnce(
      new Response(jpeg, { status: 200, headers: { "content-type": "image/jpeg" } })
    );
    const wrapped =
      "https://www.google.com/imgres?imgurl=http%3A%2F%2Fcdn.example.com%2Fa.jpg&imgrefurl=https%3A%2F%2Fshop.example.com";
    const response = await GET(imageRequest(wrapped));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("image/jpeg");
    expect(mocks.fetchPublicHttp.mock.calls[0]?.[0]).toBe("https://cdn.example.com/a.jpg");
  });
});
