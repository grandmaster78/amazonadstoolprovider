// OAuth initiation endpoint — GET /api/auth/amazon
// Requirements: 1.2, 1.3, 1.4, 10.4

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getOAuthRedirectUri } from "@/lib/config";

export async function GET() {
  const clientId = process.env.AMAZON_ADS_CLIENT_ID;
  if (!clientId) {
    return NextResponse.redirect(
      new URL("/ads-optimizer?error=missing_config", process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000")
    );
  }

  // Generate random state for CSRF protection
  const state = crypto.randomUUID();

  // Store state in a short-lived httpOnly cookie
  const cookieStore = await cookies();
  cookieStore.set("oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600, // 10 minutes
    path: "/",
  });

  const redirectUri = getOAuthRedirectUri();

  const params = new URLSearchParams({
    client_id: clientId,
    scope: "advertising::campaign_management",
    response_type: "code",
    redirect_uri: redirectUri,
    state,
  });

  const lwaUrl = `https://www.amazon.com/ap/oa?${params.toString()}`;

  return NextResponse.redirect(lwaUrl);
}
