import { NextResponse } from "next/server";
import { referralCodeFromUserId } from "@/lib/referral";
import { referralStatsForUser } from "@/lib/referral-admin";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    }

    try {
      const stats = await referralStatsForUser({
        userId: user.id,
        appMetadata: user.app_metadata,
      });
      return NextResponse.json(stats);
    } catch (error) {
      console.error("GET /api/referral failed:", error);
      const referralCode = await referralCodeFromUserId(user.id);
      return NextResponse.json({ referralCode, referralCount: 0 });
    }
  } catch (error) {
    console.error("GET /api/referral auth failed:", error);
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }
}
