// Accounts endpoint — GET /api/ads/accounts
// Protected by middleware (no auth check needed here)
// Requirements: 3.2, 3.6, 3.7

import { NextRequest, NextResponse } from "next/server";
import { sessionService } from "@/lib/session";
import { adsService } from "@/lib/ads-service";
import { getConfig } from "@/lib/config";

async function fetchCampaignCount(accessToken: string, profileId: string, clientId: string): Promise<number> {
  try {
    const res = await fetch("https://advertising-api.amazon.com/sp/campaigns/list", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Amazon-Advertising-API-ClientId": clientId,
        "Amazon-Advertising-API-Scope": profileId,
        "Content-Type": "application/vnd.spCampaign.v3+json",
        "Accept": "application/vnd.spCampaign.v3+json",
      },
      body: JSON.stringify({ maxResults: 1 }),
    });
    if (!res.ok) return 0;
    const data = await res.json();
    // v3 API returns totalResults for the total count
    return data?.totalResults ?? (data?.campaigns?.length ?? 0);
  } catch {
    return 0;
  }
}

export async function GET(request: NextRequest) {
  const session = await sessionService.getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized — please log in with Amazon first" },
      { status: 401 }
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const pageSize = Math.min(
    100,
    Math.max(1, parseInt(searchParams.get("pageSize") || "20", 10))
  );

  try {
    const result = await adsService.getAccounts(
      session.accessToken,
      page,
      pageSize
    );

    // Enrich accounts with campaign counts in parallel
    const config = getConfig();
    const enriched = await Promise.all(
      result.accounts.map(async (account) => {
        const campaignCount = await fetchCampaignCount(
          session.accessToken,
          account.accountId,
          config.AMAZON_ADS_CLIENT_ID
        );
        return { ...account, campaignCount };
      })
    );

    return NextResponse.json({ ...result, accounts: enriched });
  } catch (error) {
    console.error("[Accounts API] Error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
