// Campaigns endpoint — GET /api/ads/campaigns
// Protected by middleware (no auth check needed here)
// Requirements: 4.1, 4.3, 4.7, 4.8

import { NextRequest, NextResponse } from "next/server";
import { sessionService } from "@/lib/session";
import { adsService } from "@/lib/ads-service";

export async function GET(request: NextRequest) {
  const session = await sessionService.getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized — please log in with Amazon first" },
      { status: 401 }
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const accountId = searchParams.get("accountId");

  if (!accountId) {
    return NextResponse.json(
      { error: "Missing required parameter: accountId" },
      { status: 400 }
    );
  }

  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const pageSize = Math.min(
    100,
    Math.max(1, parseInt(searchParams.get("pageSize") || "20", 10))
  );

  try {
    const result = await adsService.getCampaigns(
      session.accessToken,
      accountId,
      page,
      pageSize
    );
    return NextResponse.json(result);
  } catch (error) {
    console.error("[Campaigns API] Error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
