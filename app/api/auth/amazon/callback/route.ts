// OAuth callback endpoint — GET /api/auth/amazon/callback
// Requirements: 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.12

import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { sessionService } from "@/lib/session";

const LWA_TOKEN_ENDPOINT = "https://api.amazon.com/auth/o2/token";

export async function GET(request: NextRequest) {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  const cookieStore = await cookies();
  const storedState = cookieStore.get("oauth_state")?.value;

  // Always clear the oauth_state cookie
  cookieStore.delete("oauth_state");

  // Validate state parameter
  if (!state || !storedState || state !== storedState) {
    return NextResponse.redirect(
      new URL("/ads-optimizer?error=invalid_state", baseUrl)
    );
  }

  // Check for authorization code
  if (!code) {
    return NextResponse.redirect(
      new URL("/ads-optimizer?error=missing_code", baseUrl)
    );
  }

  // Exchange code for tokens
  try {
    const clientId = process.env.AMAZON_ADS_CLIENT_ID!;
    const clientSecret = process.env.AMAZON_ADS_CLIENT_SECRET!;
    const redirectUri = `${baseUrl}/api/auth/amazon/callback`;

    const tokenResponse = await fetch(LWA_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });

    if (!tokenResponse.ok) {
      console.error(
        "[OAuth Callback] Token exchange failed:",
        tokenResponse.status
      );
      return NextResponse.redirect(
        new URL("/ads-optimizer?error=token_exchange_failed", baseUrl)
      );
    }

    const tokenData = await tokenResponse.json();

    // Create session with tokens
    await sessionService.setSession({
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      expiresAt: Date.now() + tokenData.expires_in * 1000,
    });

    return NextResponse.redirect(new URL("/ads-optimizer", baseUrl));
  } catch (error) {
    console.error("[OAuth Callback] Error:", error);
    return NextResponse.redirect(
      new URL("/ads-optimizer?error=token_exchange_failed", baseUrl)
    );
  }
}
