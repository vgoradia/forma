import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { isEmailOtpType } from "@/lib/email-auth";
import { safeSameOriginPath } from "@/lib/plus-checkout";
import {
  REFERRAL_COOKIE_NAME,
  clearReferralCookie,
  normalizeReferralCode,
} from "@/lib/referral";
import { applyAuthReferral } from "@/lib/referral-admin";
import { getSupabaseAnonKey, getSupabaseUrl, isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const otpType = searchParams.get("type");
  const origin = request.nextUrl.origin;
  const safeNext = safeSameOriginPath(searchParams.get("next"), "/home", origin);

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/profile?auth=unconfigured`);
  }

  if (searchParams.get("error")) {
    return NextResponse.redirect(`${origin}/profile?auth=error`);
  }

  if (!code && !(tokenHash && isEmailOtpType(otpType))) {
    return NextResponse.redirect(`${origin}/profile?auth=error`);
  }

  const redirectUrl = `${origin}${safeNext}`;
  let response = NextResponse.redirect(redirectUrl);

  const supabase = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.redirect(redirectUrl);
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({
        token_hash: tokenHash!,
        type: otpType as EmailOtpType,
      });
  if (error) {
    console.error("Auth callback exchange failed:", error.message);
    return NextResponse.redirect(`${origin}/profile?auth=error`);
  }

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const cookieCode = normalizeReferralCode(request.cookies.get(REFERRAL_COOKIE_NAME)?.value);
      const result = await applyAuthReferral({
        userId: user.id,
        appMetadata: user.app_metadata,
        cookieCode,
      });
      if (result.clearCookie) {
        clearReferralCookie(response, request.nextUrl.protocol === "https:");
      }
    }
  } catch (referralError) {
    console.error("Auth callback referral attribution failed:", referralError);
  }

  return response;
}
