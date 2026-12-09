import { describe, expect, it } from "vitest";
import {
  displayScanQuota,
  FREE_SCANS_PER_MONTH,
  GUEST_SCANS_PER_MONTH,
  remainingScanLabel,
} from "./scan-quota";

describe("remainingScanLabel", () => {
  it("announces only the last three scans and never prints the signed-in cap", () => {
    expect(remainingScanLabel(1)).toBe("1 free scan left");
    expect(remainingScanLabel(2)).toBe("2 free scans left");
    expect(remainingScanLabel(3)).toBe("3 free scans left");
    expect(remainingScanLabel(0)).toBeNull();
    expect(remainingScanLabel(-1)).toBeNull();

    for (let count = 4; count <= FREE_SCANS_PER_MONTH; count += 1) {
      expect(remainingScanLabel(count)).toBeNull();
    }
    for (let count = 0; count <= 40; count += 1) {
      const label = remainingScanLabel(count);
      expect(label?.includes("8") ?? false).toBe(false);
    }
  });
});

describe("displayScanQuota", () => {
  it("uses server numbers only when the API says they are enforced", () => {
    expect(
      displayScanQuota(
        { enforced: true, used: 3, limit: GUEST_SCANS_PER_MONTH, remaining: 0 },
        FREE_SCANS_PER_MONTH
      )
    ).toEqual({
      used: 3,
      limit: GUEST_SCANS_PER_MONTH,
      remaining: 0,
      enforced: true,
    });
  });

  it("falls back to the local display when enforcement is off", () => {
    expect(
      displayScanQuota(
        { enforced: false, used: 3, limit: 3, remaining: 0 },
        GUEST_SCANS_PER_MONTH
      )
    ).toMatchObject({
      enforced: false,
      limit: GUEST_SCANS_PER_MONTH,
      used: 0,
      remaining: GUEST_SCANS_PER_MONTH,
    });
  });
});
