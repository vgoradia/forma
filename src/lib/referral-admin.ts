import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  normalizeReferralCode,
  readReferralCount,
  readReferredBy,
  readStoredReferralCode,
  referralCodeFromUserId,
  shouldAttributeReferral,
} from "@/lib/referral";

const USERS_PER_PAGE = 1000;
const MAX_USER_PAGES = 20;

type AdminUser = {
  id: string;
  app_metadata?: Record<string, unknown> | null;
};

async function listAllUsers(): Promise<AdminUser[] | null> {
  const admin = getSupabaseAdmin();
  if (!admin) return null;

  const users: AdminUser[] = [];
  for (let page = 1; page <= MAX_USER_PAGES; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: USERS_PER_PAGE,
    });
    if (error) {
      console.error("referral user list failed:", error.message);
      return null;
    }
    users.push(...(data.users ?? []));
    if (!data.users?.length || data.nextPage == null) break;
  }
  return users;
}

async function codeForUser(user: AdminUser): Promise<string> {
  return readStoredReferralCode(user.app_metadata) ?? (await referralCodeFromUserId(user.id));
}

/**
 * Persist app_metadata.referral_code when missing.
 * Returns the code even if the admin write fails, so sharing still works.
 */
export async function ensureReferralCode(
  userId: string,
  appMetadata: unknown
): Promise<string> {
  const existing = readStoredReferralCode(appMetadata);
  if (existing) return existing;

  const code = await referralCodeFromUserId(userId);
  try {
    const admin = getSupabaseAdmin();
    if (!admin) return code;

    const { error } = await admin.auth.admin.updateUserById(userId, {
      app_metadata: { referral_code: code },
    });
    if (error) {
      console.error("ensureReferralCode failed:", error.message);
    }
  } catch (error) {
    console.error("ensureReferralCode failed:", error);
  }
  return code;
}

export async function countReferredUsers(referralCode: string): Promise<number> {
  const code = normalizeReferralCode(referralCode);
  if (!code) return 0;

  try {
    const users = await listAllUsers();
    if (!users) return 0;
    let count = 0;
    for (const user of users) {
      if (readReferredBy(user.app_metadata) === code) count += 1;
    }
    return count;
  } catch (error) {
    console.error("countReferredUsers failed:", error);
    return 0;
  }
}

async function findReferrerId(referralCode: string, excludeUserId: string): Promise<string | null> {
  const users = await listAllUsers();
  if (!users) return null;

  for (const user of users) {
    if (user.id === excludeUserId) continue;
    if ((await codeForUser(user)) === referralCode) return user.id;
  }
  return null;
}

async function incrementReferrerCount(referrerId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!admin) return;

  const { data, error } = await admin.auth.admin.getUserById(referrerId);
  if (error || !data.user) {
    if (error) console.error("incrementReferrerCount lookup failed:", error.message);
    return;
  }

  const nextCount = readReferralCount(data.user.app_metadata) + 1;
  const { error: updateError } = await admin.auth.admin.updateUserById(referrerId, {
    app_metadata: { referral_count: nextCount },
  });
  if (updateError) {
    console.error("incrementReferrerCount failed:", updateError.message);
  }
}

export type AuthReferralResult = {
  referralCode: string | null;
  clearCookie: boolean;
};

/**
 * After OAuth sign-in: initialize the user's referral code and, when eligible,
 * record who referred them. Never throws — auth must succeed even if admin fails.
 */
export async function applyAuthReferral(input: {
  userId: string;
  appMetadata: unknown;
  cookieCode: unknown;
}): Promise<AuthReferralResult> {
  try {
    const referralCode = await ensureReferralCode(input.userId, input.appMetadata);
    const cookieCode = normalizeReferralCode(input.cookieCode);
    if (!cookieCode) {
      return { referralCode, clearCookie: false };
    }

    const existingReferredBy = readReferredBy(input.appMetadata);
    if (
      !shouldAttributeReferral({
        cookieCode,
        ownCode: referralCode,
        existingReferredBy,
      })
    ) {
      return { referralCode, clearCookie: true };
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return { referralCode, clearCookie: false };
    }

    const { error } = await admin.auth.admin.updateUserById(input.userId, {
      app_metadata: { referred_by: cookieCode },
    });
    if (error) {
      console.error("applyAuthReferral write failed:", error.message);
      return { referralCode, clearCookie: false };
    }

    try {
      const referrerId = await findReferrerId(cookieCode, input.userId);
      if (referrerId) await incrementReferrerCount(referrerId);
    } catch (error) {
      console.error("applyAuthReferral credit failed:", error);
    }

    return { referralCode, clearCookie: true };
  } catch (error) {
    console.error("applyAuthReferral failed:", error);
    return { referralCode: readStoredReferralCode(input.appMetadata), clearCookie: false };
  }
}

export async function referralStatsForUser(input: {
  userId: string;
  appMetadata: unknown;
}): Promise<{ referralCode: string; referralCount: number }> {
  const referralCode = await ensureReferralCode(input.userId, input.appMetadata);
  const listed = await countReferredUsers(referralCode);
  const stored = readReferralCount(input.appMetadata);
  return {
    referralCode,
    referralCount: Math.max(listed, stored),
  };
}
