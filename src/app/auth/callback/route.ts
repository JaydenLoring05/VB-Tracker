import { NextRequest, NextResponse } from "next/server";
import { EmailOtpType } from "@supabase/supabase-js";

import { needsSetup, saveNameFromAccount } from "@/lib/accountSetup";
import { oauthErrorMessage } from "@/lib/googleAuth";
import { createClient } from "@/lib/supabase/server";

const EXPIRED_LINK_MESSAGE =
  "That confirmation link has expired, was already used, or was opened in a different browser than the one you signed up in. Try signing in below, or request a new confirmation email.";

const EXPIRED_RESET_MESSAGE =
  "That password reset link has expired or was already used. Enter your email below and tap Forgot password to get a new one.";

function redirectWithError(origin: string, message: string) {
  return NextResponse.redirect(`${origin}/login?authError=${encodeURIComponent(message)}`);
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  // Google (or another OAuth provider) sent the user back with an error
  // instead of a code, for example after they cancelled.
  const providerError = oauthErrorMessage(searchParams);
  if (providerError) return redirectWithError(origin, providerError);

  const supabase = await createClient();

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("Failed to exchange confirmation code for a session", error);
      return redirectWithError(origin, EXPIRED_LINK_MESSAGE);
    }

    // The name typed at sign-up, or the one on their Google account.
    await saveNameFromAccount(supabase, data.user);
    // A new email account hasn't set up its plan or joined its team yet.
    if (needsSetup(data.user?.user_metadata)) return NextResponse.redirect(`${origin}/onboarding`);

    return NextResponse.redirect(`${origin}/`);
  }

  if (tokenHash && type) {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) {
      console.error("Failed to verify confirmation token", error);
      return redirectWithError(origin, type === "recovery" ? EXPIRED_RESET_MESSAGE : EXPIRED_LINK_MESSAGE);
    }
    if (type === "recovery") {
      return NextResponse.redirect(`${origin}/auth/reset-password`);
    }
    await saveNameFromAccount(supabase, data.user);
    if (needsSetup(data.user?.user_metadata)) return NextResponse.redirect(`${origin}/onboarding`);
    return NextResponse.redirect(`${origin}/`);
  }

  return redirectWithError(
    origin,
    "That confirmation link looks incomplete. Try signing in below, or request a new confirmation email."
  );
}
