import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  after: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: mocks.after };
});

import { captureServerEvent, enqueueServerEvent } from "./analytics-server";

function jsonResponse() {
  return new Response(null, { status: 200 });
}

beforeEach(() => {
  mocks.after.mockReset();
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://us.i.posthog.com");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("captureServerEvent", () => {
  it("disables GeoIP and swallows fetch failures", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(captureServerEvent("scan_completed", "user-1", { plan: "free" })).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.properties).toMatchObject({
      plan: "free",
      $lib: "forma-server",
      $geoip_disable: true,
    });
  });
});

describe("enqueueServerEvent", () => {
  it("returns a promise from after() that resolves only after the fetch completes", async () => {
    let resolveFetch: ((value: Response) => void) | undefined;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        })
    );
    vi.stubGlobal("fetch", fetchMock);

    enqueueServerEvent("scan_completed", "user-1", { plan: "free" });

    expect(mocks.after).toHaveBeenCalledTimes(1);
    const callback = mocks.after.mock.calls[0]?.[0] as () => unknown;
    const result = callback();
    expect(result).toBeInstanceOf(Promise);

    let settled = false;
    void Promise.resolve(result).then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(settled).toBe(false);

    resolveFetch?.(jsonResponse());
    await result;
    expect(settled).toBe(true);
  });
});
