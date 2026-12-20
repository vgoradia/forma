export type ReferralStats = {
  referralCode: string;
  referralCount: number;
};

export async function fetchReferralStats(): Promise<ReferralStats | null> {
  try {
    const res = await fetch("/api/referral", { credentials: "same-origin" });
    if (!res.ok) return null;
    const data = (await res.json()) as { referralCode?: unknown; referralCount?: unknown };
    if (typeof data.referralCode !== "string" || data.referralCode.length === 0) return null;
    const count = typeof data.referralCount === "number" ? data.referralCount : Number(data.referralCount);
    return {
      referralCode: data.referralCode,
      referralCount: Number.isFinite(count) && count > 0 ? Math.floor(count) : 0,
    };
  } catch {
    return null;
  }
}
