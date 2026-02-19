"use client";

import { useCallback, useEffect, useState } from "react";
import type { Campaign } from "@/types";
import DataSourceBadge from "./DataSourceBadge";

interface CampaignListProps {
  accountId: string | null;
  highlightedCampaigns: string[];
}

const STATE_COLORS: Record<string, string> = {
  enabled: "bg-green-900/40 text-green-400",
  paused: "bg-yellow-900/40 text-yellow-400",
  archived: "bg-[#2a2a2a] text-[#888]",
};

function fmt(value: number, prefix = "", suffix = ""): string {
  return `${prefix}${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${suffix}`;
}

export default function CampaignList({ accountId, highlightedCampaigns }: CampaignListProps) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<"mcp" | "demo" | "cache">("demo");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const fetchCampaigns = useCallback(async () => {
    if (!accountId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/ads/campaigns?accountId=${encodeURIComponent(accountId)}&page=1&pageSize=50`);
      if (!res.ok) throw new Error(`Failed to load campaigns (${res.status})`);
      const data = await res.json();
      setCampaigns(data.campaigns);
      setSource(data.source);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load campaigns");
    } finally {
      setLoading(false);
    }
  }, [accountId]);

  useEffect(() => { fetchCampaigns(); }, [fetchCampaigns]);

  if (!accountId) return null;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#333] border-t-[#ff9900]" />
          <p className="text-sm text-[#888]">Loading campaigns...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center gap-4 py-20">
        <p className="text-sm text-red-400">{error}</p>
        <button onClick={fetchCampaigns} className="rounded-md border border-[#ff9900]/40 px-4 py-2 text-sm text-[#ff9900] hover:bg-[#ff9900]/10">Retry</button>
      </div>
    );
  }

  const isHighlighted = (name: string) => highlightedCampaigns.some(h => name.toLowerCase().includes(h.toLowerCase()));

  const totalPages = Math.max(1, Math.ceil(campaigns.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedCampaigns = campaigns.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div>
      <div className="mb-6 flex items-center gap-4">
        <h2 className="text-lg font-semibold text-[#e5e5e5]">Campaigns</h2>
        <DataSourceBadge source={source} />
        <span className="text-xs text-[#666]">{campaigns.length} campaigns</span>
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-lg border border-[#2a2a2a] md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[#2a2a2a] bg-[#1a1a1a]">
              <th className="px-3 py-3 text-xs font-medium uppercase tracking-wider text-[#888]">Campaign</th>
              <th className="px-3 py-3 text-xs font-medium uppercase tracking-wider text-[#888]">State</th>
              <th className="px-3 py-3 text-right text-xs font-medium uppercase tracking-wider text-[#888]">Budget</th>
              <th className="px-3 py-3 text-right text-xs font-medium uppercase tracking-wider text-[#888]">Spend</th>
              <th className="px-3 py-3 text-right text-xs font-medium uppercase tracking-wider text-[#888]">Impr.</th>
              <th className="px-3 py-3 text-right text-xs font-medium uppercase tracking-wider text-[#888]">Clicks</th>
              <th className="px-3 py-3 text-right text-xs font-medium uppercase tracking-wider text-[#888]">ACOS</th>
              <th className="px-3 py-3 text-right text-xs font-medium uppercase tracking-wider text-[#888]">ROAS</th>
              <th className="px-3 py-3 text-right text-xs font-medium uppercase tracking-wider text-[#888]">CTR</th>
              <th className="px-3 py-3 text-right text-xs font-medium uppercase tracking-wider text-[#888]">CPC</th>
            </tr>
          </thead>
          <tbody>
            {paginatedCampaigns.map(c => (
              <tr key={c.campaignId} className={`border-b border-[#1a1a1a] transition-colors ${
                isHighlighted(c.name) ? "bg-[#ff9900]/10" : "hover:bg-[#1a1a1a]"
              }`}>
                <td className="px-3 py-2.5 font-medium text-[#e5e5e5]">{c.name}</td>
                <td className="px-3 py-2.5">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATE_COLORS[c.state] || STATE_COLORS.enabled}`}>
                    {c.state}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-xs text-[#ccc]">{fmt(c.budget, "$")}</td>
                <td className="px-3 py-2.5 text-right font-mono text-xs text-[#ccc]">{fmt(c.spend, "$")}</td>
                <td className="px-3 py-2.5 text-right font-mono text-xs text-[#888]">{c.impressions.toLocaleString()}</td>
                <td className="px-3 py-2.5 text-right font-mono text-xs text-[#888]">{c.clicks.toLocaleString()}</td>
                <td className={`px-3 py-2.5 text-right font-mono text-xs ${c.acos > 30 ? "text-red-400" : c.acos < 20 ? "text-green-400" : "text-[#ccc]"}`}>
                  {fmt(c.acos, "", "%")}
                </td>
                <td className={`px-3 py-2.5 text-right font-mono text-xs ${c.roas > 5 ? "text-green-400" : c.roas < 3 ? "text-red-400" : "text-[#ccc]"}`}>
                  {fmt(c.roas)}
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-xs text-[#888]">{fmt(c.ctr, "", "%")}</td>
                <td className="px-3 py-2.5 text-right font-mono text-xs text-[#888]">{fmt(c.cpc, "$")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="flex flex-col gap-3 md:hidden">
        {paginatedCampaigns.map(c => (
          <div key={c.campaignId} className={`rounded-lg border p-4 ${
            isHighlighted(c.name) ? "border-[#ff9900]/40 bg-[#ff9900]/10" : "border-[#2a2a2a] bg-[#1a1a1a]"
          }`}>
            <div className="mb-2 flex items-center justify-between">
              <span className="font-medium text-[#e5e5e5]">{c.name}</span>
              <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATE_COLORS[c.state] || STATE_COLORS.enabled}`}>{c.state}</span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-[#888]">
              <span>Budget: {fmt(c.budget, "$")}</span>
              <span>Spend: {fmt(c.spend, "$")}</span>
              <span>ACOS: {fmt(c.acos, "", "%")}</span>
              <span>ROAS: {fmt(c.roas)}</span>
              <span>CTR: {fmt(c.ctr, "", "%")}</span>
              <span>CPC: {fmt(c.cpc, "$")}</span>
            </div>
          </div>
        ))}
      </div>

      {campaigns.length === 0 && <p className="py-12 text-center text-sm text-[#666]">No campaigns found.</p>}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between px-1">
          <span className="text-xs text-[#666]">
            Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, campaigns.length)} of {campaigns.length}
          </span>
          <div className="flex items-center gap-1">
            <button onClick={() => setPage(1)} disabled={safePage === 1}
              className="rounded px-2 py-1 text-xs text-[#888] hover:bg-[#1a1a1a] disabled:opacity-30">«</button>
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={safePage === 1}
              className="rounded px-2 py-1 text-xs text-[#888] hover:bg-[#1a1a1a] disabled:opacity-30">‹</button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let pageNum: number;
              if (totalPages <= 5) pageNum = i + 1;
              else if (safePage <= 3) pageNum = i + 1;
              else if (safePage >= totalPages - 2) pageNum = totalPages - 4 + i;
              else pageNum = safePage - 2 + i;
              return (
                <button key={pageNum} onClick={() => setPage(pageNum)}
                  className={`rounded px-2.5 py-1 text-xs ${pageNum === safePage ? "bg-[#ff9900]/20 text-[#ff9900]" : "text-[#888] hover:bg-[#1a1a1a]"}`}>
                  {pageNum}
                </button>
              );
            })}
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={safePage === totalPages}
              className="rounded px-2 py-1 text-xs text-[#888] hover:bg-[#1a1a1a] disabled:opacity-30">›</button>
            <button onClick={() => setPage(totalPages)} disabled={safePage === totalPages}
              className="rounded px-2 py-1 text-xs text-[#888] hover:bg-[#1a1a1a] disabled:opacity-30">»</button>
          </div>
        </div>
      )}
    </div>
  );
}
