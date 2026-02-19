// Session management with iron-session v8
// Requirements: 1.8, 1.10, 1.11, 2.3, 2.6, 9.1

import { getIronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import { getConfig } from "./config";
import type { SessionData } from "@/types";

const COOKIE_NAME = "ads-optimizer-session";
const MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days
const REFRESH_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes
const LWA_TOKEN_ENDPOINT = "https://api.amazon.com/auth/o2/token";

function getSessionOptions(): SessionOptions {
  const config = getConfig();
  return {
    cookieName: COOKIE_NAME,
    password: config.SESSION_SECRET,
    ttl: MAX_AGE_SECONDS,
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax" as const,
      maxAge: MAX_AGE_SECONDS,
      path: "/",
    },
  };
}

export class SessionService {
  /**
   * Retrieve the current session from the request cookies.
   * Returns null if no session exists or the cookie is invalid/missing.
   */
  async getSession(): Promise<SessionData | null> {
    try {
      const cookieStore = await cookies();
      const session = await getIronSession<SessionData>(
        cookieStore,
        getSessionOptions()
      );

      // iron-session returns an empty object if no session exists
      if (!session.accessToken) {
        return null;
      }

      return {
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        expiresAt: session.expiresAt,
        profileId: session.profileId,
        profileName: session.profileName,
      };
    } catch {
      return null;
    }
  }

  /**
   * Create or update the session with the provided data.
   * Encrypts and stores in an httpOnly cookie.
   */
  async setSession(data: SessionData): Promise<void> {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      getSessionOptions()
    );

    session.accessToken = data.accessToken;
    session.refreshToken = data.refreshToken;
    session.expiresAt = data.expiresAt;
    session.profileId = data.profileId;
    session.profileName = data.profileName;

    await session.save();
  }

  /**
   * Destroy the session by clearing the cookie.
   */
  async destroySession(): Promise<void> {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      getSessionOptions()
    );
    session.destroy();
  }

  /**
   * Check if the access token is within 5 minutes of expiry.
   * If so, refresh it using the LWA token refresh endpoint.
   * Returns the original session if no refresh is needed, or a new session with updated tokens.
   */
  async refreshTokenIfNeeded(session: SessionData): Promise<SessionData> {
    const now = Date.now();
    const timeUntilExpiry = session.expiresAt - now;

    if (timeUntilExpiry > REFRESH_THRESHOLD_MS) {
      return session;
    }

    return this.refreshToken(session);
  }

  /**
   * Refresh the access token using the LWA token endpoint.
   */
  private async refreshToken(session: SessionData): Promise<SessionData> {
    const config = getConfig();

    const response = await fetch(LWA_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: session.refreshToken,
        client_id: config.AMAZON_ADS_CLIENT_ID,
        client_secret: config.AMAZON_ADS_CLIENT_SECRET,
      }),
    });

    if (!response.ok) {
      throw new Error(`Token refresh failed: ${response.status}`);
    }

    const data = await response.json();

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || session.refreshToken,
      expiresAt: Date.now() + data.expires_in * 1000,
      profileId: session.profileId,
      profileName: session.profileName,
    };
  }
}

// Export constants for testing
export { COOKIE_NAME, MAX_AGE_SECONDS, REFRESH_THRESHOLD_MS, LWA_TOKEN_ENDPOINT };

// Singleton instance
export const sessionService = new SessionService();
