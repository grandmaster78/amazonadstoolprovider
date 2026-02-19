// Edge middleware — protects /api/ads/* routes
// MUST use iron-session directly with request cookies (not next/headers cookies())
// Requirements: 6.1, 6.2, 6.3

import { NextRequest, NextResponse } from "next/server";
import { getIronSession } from "iron-session";
import type { SessionData } from "@/types";

const COOKIE_NAME = "ads-optimizer-session";

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;

  // Only protect /api/ads/* routes
  if (!path.startsWith("/api/ads/")) {
    return NextResponse.next();
  }

  try {
    const sessionSecret = process.env.SESSION_SECRET;
    if (!sessionSecret) {
      return NextResponse.json(
        { error: "Unauthorized — please log in with Amazon first" },
        { status: 401 }
      );
    }

    // Read session directly from request cookies (Edge-compatible)
    const session = await getIronSession<SessionData>(request, NextResponse.next(), {
      cookieName: COOKIE_NAME,
      password: sessionSecret,
      cookieOptions: {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax" as const,
        path: "/",
      },
    });

    if (!session.accessToken) {
      return NextResponse.json(
        { error: "Unauthorized — please log in with Amazon first" },
        { status: 401 }
      );
    }

    return NextResponse.next();
  } catch {
    return NextResponse.json(
      { error: "Unauthorized — please log in with Amazon first" },
      { status: 401 }
    );
  }
}

export const config = {
  matcher: "/api/ads/:path*",
};
