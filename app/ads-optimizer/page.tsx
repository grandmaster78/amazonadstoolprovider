"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAccountUrlState } from "@/lib/hooks";
import type { AdsAccount, SessionResponse } from "@/types";
import { OAUTH_ERROR_MESSAGES } from "@/types";
import AccountList from "@/components/AccountList";
import CampaignList from "@/components/CampaignList";
import ChatPanel from "@/components/ChatPanel";

function AdsOptimizerContent() {
  const [authChecking, setAuthChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [highlightedCampaigns, setHighlightedCampaigns] = useState<string[]>([]);
  const searchParams = useSearchParams();
  const { selectedAccount, selectAccount, clearAccount } = useAccountUrlState();
  const errorParam = searchParams.get("error");

  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch("/api/auth/session");
        const data: SessionResponse = await res.json();
        setAuthenticated(data.authenticated);
      } catch {
        setAuthenticated(false);
      } finally {
        setAuthChecking(false);
      }
    }
    checkAuth();
  }, []);

  const handleSelectAccount = useCallback((account: AdsAccount) => {
    selectAccount(account);
    setHighlightedCampaigns([]);
  }, [selectAccount]);

  const handleBack = useCallback(() => {
    clearAccount();
    setHighlightedCampaigns([]);
  }, [clearAccount]);

  const handleCampaignMentions = useCallback((names: string[]) => {
    setHighlightedCampaigns(names);
  }, []);

  const handleSignOut = useCallback(async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setAuthenticated(false);
    clearAccount();
  }, [clearAccount]);

  // Loading
  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0d0d0d]">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#333] border-t-[#ff9900]" />
          <p className="text-sm text-[#888]">Checking authentication...</p>
        </div>
      </div>
    );
  }

  // Unauthenticated — login page
  if (!authenticated) {
    return (
      <div className="flex min-h-screen flex-col bg-[#0d0d0d]">
        {/* Top bar */}
        <header className="flex items-center gap-2 border-b border-[#2a2a2a] px-6 py-3">
          <span className="text-[#ff9900]">⚡</span>
          <span className="text-sm font-semibold text-[#e5e5e5]">Ads Optimizer</span>
        </header>

        <div className="flex flex-1 flex-col items-center justify-center gap-8 px-4">
          {/* Amazon icon */}
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#1a1a1a] border border-[#2a2a2a]">
            <svg className="h-10 w-10 text-[#ff9900]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M13.958 10.09c0 1.232.029 2.256-.591 3.351-.502.891-1.301 1.438-2.186 1.438-1.214 0-1.922-.924-1.922-2.292 0-2.692 2.415-3.182 4.7-3.182v.685zm3.186 7.705c-.209.189-.512.201-.748.074-1.051-.872-1.238-1.276-1.814-2.106-1.736 1.77-2.964 2.3-5.209 2.3-2.66 0-4.731-1.641-4.731-4.923 0-2.565 1.391-4.309 3.37-5.164 1.715-.754 4.11-.891 5.942-1.095v-.41c0-.753.058-1.642-.383-2.294-.385-.579-1.124-.82-1.775-.82-1.205 0-2.277.618-2.54 1.897-.054.285-.261.567-.549.582l-3.061-.333c-.259-.056-.548-.266-.472-.66C6.057 1.926 9.311.5 12.258.5c1.476 0 3.406.392 4.573 1.507 1.476 1.392 1.336 3.249 1.336 5.27v4.776c0 1.438.596 2.068 1.157 2.844.197.279.24.612-.01.819-.626.522-1.74 1.495-2.353 2.039l-.817.04z"/>
              <path d="M21.894 19.342C19.314 21.404 15.506 22.5 12.218 22.5c-4.652 0-8.84-1.72-12.009-4.584-.249-.225-.026-.532.273-.357 3.42 1.99 7.651 3.188 12.022 3.188 2.947 0 6.187-.611 9.17-1.876.45-.192.827.295.22.471z"/>
            </svg>
          </div>

          <div className="text-center">
            <h1 className="mb-2 text-2xl font-bold text-[#e5e5e5]">Amazon Ads Optimizer</h1>
            <p className="max-w-md text-sm text-[#888]">
              Connect your Amazon Advertising account to get AI-powered campaign recommendations. 
              Analyze performance, optimize bids, and maximize ROAS with intelligent budget allocation.
            </p>
          </div>

          {errorParam && OAUTH_ERROR_MESSAGES[errorParam] && (
            <div className="max-w-md rounded-lg border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-400" role="alert">
              {OAUTH_ERROR_MESSAGES[errorParam]}
            </div>
          )}

          <button
            onClick={() => { window.location.href = "/api/auth/amazon"; }}
            className="flex items-center gap-3 rounded-lg border border-[#ff9900]/40 bg-[#ff9900]/10 px-8 py-3 text-base font-semibold text-[#ff9900] transition-all hover:bg-[#ff9900]/20 hover:border-[#ff9900]/60"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M13.958 10.09c0 1.232.029 2.256-.591 3.351-.502.891-1.301 1.438-2.186 1.438-1.214 0-1.922-.924-1.922-2.292 0-2.692 2.415-3.182 4.7-3.182v.685zm3.186 7.705c-.209.189-.512.201-.748.074-1.051-.872-1.238-1.276-1.814-2.106-1.736 1.77-2.964 2.3-5.209 2.3-2.66 0-4.731-1.641-4.731-4.923 0-2.565 1.391-4.309 3.37-5.164 1.715-.754 4.11-.891 5.942-1.095v-.41c0-.753.058-1.642-.383-2.294-.385-.579-1.124-.82-1.775-.82-1.205 0-2.277.618-2.54 1.897-.054.285-.261.567-.549.582l-3.061-.333c-.259-.056-.548-.266-.472-.66C6.057 1.926 9.311.5 12.258.5c1.476 0 3.406.392 4.573 1.507 1.476 1.392 1.336 3.249 1.336 5.27v4.776c0 1.438.596 2.068 1.157 2.844.197.279.24.612-.01.819-.626.522-1.74 1.495-2.353 2.039l-.817.04z"/>
            </svg>
            Login with Amazon
          </button>
        </div>
      </div>
    );
  }

  // Authenticated
  return (
    <div className="flex min-h-screen flex-col bg-[#0d0d0d] lg:flex-row">
      <div className="flex flex-1 flex-col overflow-y-auto pb-16 lg:pb-0">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#2a2a2a] bg-[#0d0d0d]/95 px-6 py-3 backdrop-blur">
          <div className="flex items-center gap-3">
            {selectedAccount && (
              <button
                onClick={handleBack}
                className="flex items-center gap-1 text-sm text-[#888] transition-colors hover:text-[#e5e5e5]"
                aria-label="Back to accounts"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                Back
              </button>
            )}
            <div className="flex items-center gap-2">
              <span className="text-[#ff9900]">⚡</span>
              <span className="text-sm font-semibold text-[#e5e5e5]">Ads Optimizer</span>
            </div>
          </div>
          <button
            onClick={handleSignOut}
            className="flex items-center gap-1.5 rounded-md border border-[#2a2a2a] px-3 py-1.5 text-xs text-[#888] transition-colors hover:border-[#444] hover:text-[#e5e5e5]"
          >
            ↗ Sign Out
          </button>
        </header>

        <main className="flex-1 p-6">
          {selectedAccount ? (
            <CampaignList accountId={selectedAccount.accountId} highlightedCampaigns={highlightedCampaigns} />
          ) : (
            <AccountList onSelectAccount={handleSelectAccount} />
          )}
        </main>
      </div>

      {selectedAccount && (
        <ChatPanel
          accountId={selectedAccount.accountId}
          accountName={selectedAccount.name}
          onCampaignMentions={handleCampaignMentions}
        />
      )}
    </div>
  );
}

export default function AdsOptimizerPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center bg-[#0d0d0d]">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#333] border-t-[#ff9900]" />
      </div>
    }>
      <AdsOptimizerContent />
    </Suspense>
  );
}
