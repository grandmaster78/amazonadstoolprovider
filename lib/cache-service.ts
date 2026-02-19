import { createHash } from "crypto";
import {
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
} from "@aws-sdk/client-dynamodb";

/**
 * Optional DynamoDB caching layer for accounts and campaigns.
 *
 * - If DYNAMO_TABLE_NAME is not set, all operations are no-ops.
 * - All DynamoDB errors are caught, logged, and swallowed so the
 *   caller can continue without cache (graceful degradation).
 *
 * Requirements: 3.9, 3.10, 4.10, 4.11, 9.4
 */

/** 24 hours in seconds */
export const ACCOUNTS_TTL_SECONDS = 24 * 60 * 60;
/** 1 hour in seconds */
export const CAMPAIGNS_TTL_SECONDS = 60 * 60;

export class CacheService {
  private client: DynamoDBClient | null = null;
  private tableName: string | null = null;

  constructor() {
    const tableName = process.env.DYNAMO_TABLE_NAME;
    if (tableName) {
      this.tableName = tableName;
      this.client = new DynamoDBClient({});
    }
  }

  // -----------------------------------------------------------
  // Public API
  // -----------------------------------------------------------

  /**
   * Retrieve a cached value. Returns `null` on miss or error.
   */
  async get<T>(pk: string, sk: string): Promise<T | null> {
    if (!this.client || !this.tableName) return null;

    try {
      const result = await this.client.send(
        new GetItemCommand({
          TableName: this.tableName,
          Key: {
            pk: { S: pk },
            sk: { S: sk },
          },
        })
      );

      if (!result.Item || !result.Item.data?.S) return null;

      // Check TTL client-side as well (DynamoDB TTL deletion is async)
      const ttl = Number(result.Item.ttl?.N ?? 0);
      if (ttl > 0 && ttl < Math.floor(Date.now() / 1000)) return null;

      return JSON.parse(result.Item.data.S) as T;
    } catch (error) {
      console.error("[CacheService] get error:", error);
      return null;
    }
  }

  /**
   * Store a value in the cache with a TTL (in seconds).
   */
  async set<T>(
    pk: string,
    sk: string,
    value: T,
    ttlSeconds: number
  ): Promise<void> {
    if (!this.client || !this.tableName) return;

    try {
      const ttl = Math.floor(Date.now() / 1000) + ttlSeconds;

      await this.client.send(
        new PutItemCommand({
          TableName: this.tableName,
          Item: {
            pk: { S: pk },
            sk: { S: sk },
            data: { S: JSON.stringify(value) },
            ttl: { N: String(ttl) },
          },
        })
      );
    } catch (error) {
      console.error("[CacheService] set error:", error);
    }
  }

  // -----------------------------------------------------------
  // Key helpers
  // -----------------------------------------------------------

  /**
   * Build the partition key from an access token.
   * Uses SHA-256 so the raw token is never stored in DynamoDB.
   */
  static hashToken(accessToken: string): string {
    return createHash("sha256").update(accessToken).digest("hex");
  }

  /**
   * Returns the PK for a given access token.
   * Format: `USER#<sha256hex>`
   */
  static getUserPk(accessToken: string): string {
    return `USER#${CacheService.hashToken(accessToken)}`;
  }

  /**
   * Returns the SK for accounts.
   */
  static getAccountsSk(): string {
    return "ACCOUNTS";
  }

  /**
   * Returns the SK for campaigns under a specific profile.
   */
  static getCampaignsSk(profileId: string): string {
    return `CAMPAIGNS#${profileId}`;
  }

  // Convenience wrappers ------------------------------------------------

  getAccountsKey(accessToken: string): { pk: string; sk: string } {
    return {
      pk: CacheService.getUserPk(accessToken),
      sk: CacheService.getAccountsSk(),
    };
  }

  getCampaignsKey(
    accessToken: string,
    profileId: string
  ): { pk: string; sk: string } {
    return {
      pk: CacheService.getUserPk(accessToken),
      sk: CacheService.getCampaignsSk(profileId),
    };
  }
}
