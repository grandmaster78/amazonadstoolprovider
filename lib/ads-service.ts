import type {
  AdsAccount,
  Campaign,
  AccountsResponse,
  CampaignsResponse,
} from "@/types";
import { getConfig } from "@/lib/config";
import {
  CacheService,
  ACCOUNTS_TTL_SECONDS,
  CAMPAIGNS_TTL_SECONDS,
} from "@/lib/cache-service";
import { getDemoAccounts, getDemoCampaigns } from "@/lib/demo-data";

/**
 * Amazon Ads API client with MCP → REST → demo fallback chain.
 *
 * - getAccounts: profiles API → demo
 * - getCampaigns: MCP → REST API → demo
 * - All external calls use the authenticated user's access token (Req 9.5)
 * - Cache is checked before any external call and populated on success
 *
 * Requirements: 3.3, 3.4, 3.5, 3.8, 4.3, 4.4, 4.5, 4.6, 4.9, 9.5
 */

const PROFILES_API_URL = "https://advertising-api.amazon.com/v2/profiles";
const CAMPAIGNS_API_URL =
  "https://advertising-api.amazon.com/sp/campaigns/list";

export class AdsService {
  private cache: CacheService;

  constructor(cache?: CacheService) {
    this.cache = cache ?? new CacheService();
  }

  // -----------------------------------------------------------
  // Public API
  // -----------------------------------------------------------

  /**
   * Fetch advertising accounts (profiles).
   * Flow: cache → Amazon Ads profiles API → demo data
   */
  async getAccounts(
    accessToken: string,
    page: number = 1,
    pageSize: number = 20
  ): Promise<AccountsResponse> {
    // 1. Check cache
    const { pk, sk } = this.cache.getAccountsKey(accessToken);
    const cached = await this.cache.get<{
      accounts: AdsAccount[];
      source: string;
    }>(pk, sk);

    if (cached) {
      return this.paginate(cached.accounts, page, pageSize, "cache");
    }

    // 2. Try Amazon Ads profiles API
    try {
      const accounts = await this.fetchAccountsFromAPI(accessToken);
      if (accounts.length > 0) {
        await this.cache.set(
          pk,
          sk,
          { accounts, source: "mcp" },
          ACCOUNTS_TTL_SECONDS
        );
        return this.paginate(accounts, page, pageSize, "mcp");
      }
    } catch (error) {
      console.error("[AdsService] Profiles API error:", error);
    }

    // 3. Fallback to demo data
    const demoAccounts = this.getDemoAccounts();
    return this.paginate(demoAccounts, page, pageSize, "demo");
  }

  /**
   * Fetch campaigns for a specific account.
   * Flow: cache → MCP → REST API → demo data
   */
  async getCampaigns(
    accessToken: string,
    accountId: string,
    page: number = 1,
    pageSize: number = 20
  ): Promise<CampaignsResponse> {
    // 1. Check cache
    const { pk, sk } = this.cache.getCampaignsKey(accessToken, accountId);
    const cached = await this.cache.get<{
      campaigns: Campaign[];
      source: string;
    }>(pk, sk);

    if (cached) {
      return this.paginateCampaigns(
        cached.campaigns,
        accountId,
        page,
        pageSize,
        "cache"
      );
    }

    // 2. Try MCP
    try {
      const campaigns = await this.fetchFromMCP(accessToken, accountId);
      if (campaigns.length > 0) {
        await this.cache.set(
          pk,
          sk,
          { campaigns, source: "mcp" },
          CAMPAIGNS_TTL_SECONDS
        );
        return this.paginateCampaigns(
          campaigns,
          accountId,
          page,
          pageSize,
          "mcp"
        );
      }
    } catch (error) {
      console.error("[AdsService] MCP error:", error);
    }

    // 3. Try REST API
    try {
      const campaigns = await this.fetchFromAPI(accessToken, accountId);
      if (campaigns.length > 0) {
        await this.cache.set(
          pk,
          sk,
          { campaigns, source: "mcp" },
          CAMPAIGNS_TTL_SECONDS
        );
        return this.paginateCampaigns(
          campaigns,
          accountId,
          page,
          pageSize,
          "mcp"
        );
      }
    } catch (error) {
      console.error("[AdsService] REST API error:", error);
    }

    // 4. Fallback to demo data
    const demoCampaigns = this.getDemoCampaigns(accountId);
    return this.paginateCampaigns(
      demoCampaigns,
      accountId,
      page,
      pageSize,
      "demo"
    );
  }

  // -----------------------------------------------------------
  // Private: External API calls
  // -----------------------------------------------------------

  /**
   * Fetch accounts from Amazon Ads profiles API.
   * GET https://advertising-api.amazon.com/v2/profiles
   */
  private async fetchAccountsFromAPI(
    accessToken: string
  ): Promise<AdsAccount[]> {
    const config = getConfig();

    const response = await fetch(PROFILES_API_URL, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Amazon-Advertising-API-ClientId": config.AMAZON_ADS_CLIENT_ID,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      throw new Error(
        `Profiles API returned ${response.status}: ${response.statusText}`
      );
    }

    const profiles: Array<{
      profileId: number;
      countryCode: string;
      currencyCode: string;
      accountInfo?: {
        marketplaceStringId?: string;
        id?: string;
        type?: string;
        name?: string;
      };
    }> = await response.json();

    return profiles.map((profile) => ({
      accountId: String(profile.profileId),
      name: profile.accountInfo?.name ?? `Account ${profile.profileId}`,
      marketplace: profile.countryCode ?? "US",
      type: profile.accountInfo?.type ?? "seller",
      currency: profile.currencyCode ?? "USD",
      entityId: profile.accountInfo?.id,
    }));
  }

  /**
   * Fetch campaigns via Amazon Ads MCP server.
   * POST to MCP endpoint with tool call for campaign_management-query_campaign.
   */
  private async fetchFromMCP(
    accessToken: string,
    accountId: string
  ): Promise<Campaign[]> {
    const config = getConfig();
    const mcpEndpoint = config.AMAZON_ADS_MCP_ENDPOINT;

    const response = await fetch(mcpEndpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tool: "campaign_management-query_campaign",
        arguments: {
          profileId: accountId,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(
        `MCP returned ${response.status}: ${response.statusText}`
      );
    }

    const data = await response.json();
    const campaigns: unknown[] = data?.campaigns ?? data?.result ?? [];

    return this.mapCampaigns(campaigns);
  }

  /**
   * Fetch campaigns via Amazon Ads SP REST API.
   * POST https://advertising-api.amazon.com/sp/campaigns/list
   */
  private async fetchFromAPI(
    accessToken: string,
    accountId: string
  ): Promise<Campaign[]> {
    const config = getConfig();

    const response = await fetch(CAMPAIGNS_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Amazon-Advertising-API-ClientId": config.AMAZON_ADS_CLIENT_ID,
        "Amazon-Advertising-API-Scope": accountId,
        "Content-Type": "application/vnd.spCampaign.v3+json",
        "Accept": "application/vnd.spCampaign.v3+json",
      },
      body: JSON.stringify({ maxResults: 100 }),
    });

    if (!response.ok) {
      throw new Error(
        `Campaigns API returned ${response.status}: ${response.statusText}`
      );
    }

    const data = await response.json();
    const campaigns: unknown[] = data?.campaigns ?? data?.campaignList ?? [];

    return this.mapCampaigns(campaigns);
  }

  // -----------------------------------------------------------
  // Private: Demo data wrappers
  // -----------------------------------------------------------

  private getDemoAccounts(): AdsAccount[] {
    return getDemoAccounts();
  }

  private getDemoCampaigns(accountId: string): Campaign[] {
    return getDemoCampaigns(accountId);
  }

  // -----------------------------------------------------------
  // Private: Helpers
  // -----------------------------------------------------------

  /**
   * Map raw campaign objects from MCP/API to the Campaign interface.
   * Defaults numeric metrics to 0 when unavailable (Req 11.5).
   */
  private mapCampaigns(raw: unknown[]): Campaign[] {
    return raw.map((item: unknown) => {
      const c = item as Record<string, unknown>;
      // Handle v3 API shape where budget is nested: { budget: { budget: N, budgetType: "DAILY" } }
      const budgetObj = c.budget as Record<string, unknown> | undefined;
      const budgetValue = typeof budgetObj === "object" && budgetObj !== null
        ? Number(budgetObj.budget ?? 0)
        : Number(c.budget ?? c.dailyBudget ?? 0);
      const budgetType = typeof budgetObj === "object" && budgetObj !== null
        ? String(budgetObj.budgetType ?? "daily").toLowerCase()
        : String(c.budgetType ?? c.budget_type ?? "daily").toLowerCase();

      return {
        campaignId: String(c.campaignId ?? c.campaign_id ?? ""),
        name: String(c.name ?? ""),
        state: String(c.state ?? c.status ?? "enabled").toLowerCase(),
        budget: budgetValue,
        budgetType,
        // Metrics come from reporting API, not campaign list — default to 0
        spend: Number(c.spend ?? c.cost ?? 0),
        impressions: Number(c.impressions ?? 0),
        clicks: Number(c.clicks ?? 0),
        acos: Number(c.acos ?? 0),
        roas: Number(c.roas ?? 0),
        ctr: Number(c.ctr ?? 0),
        cpc: Number(c.cpc ?? 0),
      };
    });
  }

  /**
   * Paginate accounts and build the response envelope.
   */
  private paginate(
    accounts: AdsAccount[],
    page: number,
    pageSize: number,
    source: AccountsResponse["source"]
  ): AccountsResponse {
    const start = (page - 1) * pageSize;
    const sliced = accounts.slice(start, start + pageSize);

    return {
      accounts: sliced,
      totalCount: accounts.length,
      page,
      pageSize,
      source,
    };
  }

  /**
   * Paginate campaigns and build the response envelope.
   */
  private paginateCampaigns(
    campaigns: Campaign[],
    accountId: string,
    page: number,
    pageSize: number,
    source: CampaignsResponse["source"]
  ): CampaignsResponse {
    const start = (page - 1) * pageSize;
    const sliced = campaigns.slice(start, start + pageSize);

    return {
      campaigns: sliced,
      totalCount: campaigns.length,
      page,
      pageSize,
      accountId,
      source,
    };
  }
}

// Singleton instance
export const adsService = new AdsService();
