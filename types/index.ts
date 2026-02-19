// ============================================================
// Core Data Models
// ============================================================

export interface SessionData {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // Unix timestamp (milliseconds)
  profileId?: string;
  profileName?: string;
}

export interface AdsAccount {
  accountId: string;
  name: string;
  marketplace: string;
  type: string;
  currency: string;
  entityId?: string;
  campaignCount?: number;
}

export interface Campaign {
  campaignId: string;
  name: string;
  state: string;
  budget: number;
  budgetType: string;
  spend: number;
  impressions: number;
  clicks: number;
  acos: number;
  roas: number;
  ctr: number;
  cpc: number;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

// ============================================================
// API Response Types
// ============================================================

export interface AccountsResponse {
  accounts: AdsAccount[];
  totalCount: number;
  page: number;
  pageSize: number;
  source: "mcp" | "demo" | "cache";
}

export interface CampaignsResponse {
  campaigns: Campaign[];
  totalCount: number;
  page: number;
  pageSize: number;
  accountId: string;
  source: "mcp" | "demo" | "cache";
}

export interface ChatRequest {
  message: string;
  history?: ChatMessage[];
  accountId?: string;
  accountName?: string;
}

export type ChatStreamEvent = { text: string } | { error: string };

// ============================================================
// Session API Response
// ============================================================

export interface SessionResponse {
  authenticated: boolean;
  profileId?: string;
  profileName?: string;
}

// ============================================================
// Error Types
// ============================================================

export interface ApiError {
  error: string;
  code?: string;
  details?: unknown;
}

// ============================================================
// Cache Entry
// ============================================================

export interface CacheEntry {
  pk: string;
  sk: string;
  data: string;
  ttl: number;
  source: "mcp" | "demo";
}

// ============================================================
// Constants
// ============================================================

export const OAUTH_ERRORS = {
  INVALID_STATE: "invalid_state",
  MISSING_CODE: "missing_code",
  TOKEN_EXCHANGE_FAILED: "token_exchange_failed",
} as const;

export const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_state: "Authentication failed: invalid state parameter. Please try again.",
  missing_code: "Authentication failed: authorization code was not provided.",
  token_exchange_failed: "Authentication failed: could not exchange authorization code for tokens.",
};

export const DATA_SOURCES = {
  MCP: "mcp",
  DEMO: "demo",
  CACHE: "cache",
} as const;
