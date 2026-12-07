import { afterEach, describe, expect, it, vi } from "vitest";
import type { StoredScan } from "./storage";

const mocks = vi.hoisted(() => ({
  configured: true,
  getSession: vi.fn(),
}));

vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => mocks.configured,
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: mocks.getSession,
    },
  }),
}));

import { pushScanToCloud } from "./scans-cloud";

const scan = { id: "scan-1" } as StoredScan;

afterEach(() => {
  vi.unstubAllGlobals();
  mocks.getSession.mockReset();
  mocks.configured = true;
});

describe("pushScanToCloud", () => {
  it("skips POST /api/scans when nobody is signed in", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    mocks.getSession.mockResolvedValue({ data: { session: null } });

    await pushScanToCloud(scan);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("skips POST /api/scans when Supabase is not configured", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    mocks.configured = false;

    await pushScanToCloud(scan);

    expect(mocks.getSession).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("POSTs the scan when a session exists", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "user-1" } } } });

    await pushScanToCloud(scan);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/scans");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ scan }));
  });
});
