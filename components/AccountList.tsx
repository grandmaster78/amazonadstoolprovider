"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdsAccount } from "@/types";
import DataSourceBadge from "./DataSourceBadge";

interface AccountListProps {
  onSelectAccount: (account: AdsAccount) => void;
}

export default function AccountList({ onSelectAccount }: AccountListProps) {
  const [accounts, setAccounts] = useState<AdsAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<"mcp" | "demo" | "cache">("demo");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [sortField, setSortField] = useState<"name" | "accountId" | "campaignCount">("campaignCount");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    const stored = localStorage.getItem("ads-optimizer-fav-accounts");
    if (stored) setFavorites(new Set(JSON.parse(stored)));
  }, []);

  const toggleFavorite = (id: string) => {
    setFavorites(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      localStorage.setItem("ads-optimizer-fav-accounts", JSON.stringify([...next]));
      return next;
    });
  };

  const fetchAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ads/accounts?page=1&pageSize=100");
      if (!res.ok) throw new Error(`Failed to load accounts (${res.status})`);
      const data = await res.json();
      setAccounts(data.accounts);
      setSource(data.source);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load accounts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAccounts(); }, [fetchAccounts]);

  const types = [...new Set(accounts.map(a => a.type))];
  const countries = [...new Set(accounts.map(a => a.marketplace))];

  let filtered = accounts.filter(a => {
    if (search && !a.name.toLowerCase().includes(search.toLowerCase()) && !a.accountId.includes(search)) return false;
    if (typeFilter !== "all" && a.type !== typeFilter) return false;
    if (countryFilter !== "all" && a.marketplace !== countryFilter) return false;
    if (favoritesOnly && !favorites.has(a.accountId)) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (sortField === "campaignCount") {
      const diff = (a.campaignCount ?? 0) - (b.campaignCount ?? 0);
      return sortDir === "asc" ? diff : -diff;
    }
    const valA = sortField === "name" ? a.name.toLowerCase() : a.accountId;
    const valB = sortField === "name" ? b.name.toLowerCase() : b.accountId;
    return sortDir === "asc" ? valA.localeCompare(valB) : valB.localeCompare(valA);
  });

  const toggleSort = (field: "name" | "accountId" | "campaignCount") => {
    if (sortField === field) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortField(field); setSortDir("asc"); }
  };

  const sortIcon = (field: string) => sortField === field ? (sortDir === "asc" ? " ↑" : " ↓") : "";

  // Paginate filtered results
  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safeCurrentPage = Math.min(page, totalPages);
  const paginatedAccounts = filtered.slice((safeCurrentPage - 1) * pageSize, safeCurrentPage * pageSize);

  // Reset page when filters change
  useEffect(() => { setPage(1); }, [search, typeFilter, countryFilter, favoritesOnly]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#333] border-t-[#ff9900]" />
          <p className="text-sm text-[#888]">Loading accounts...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center gap-4 py-20">
        <p className="text-sm text-red-400">{error}</p>
        <button onClick={fetchAccounts} className="rounded-md border border-[#ff9900]/40 px-4 py-2 text-sm text-[#ff9900] hover:bg-[#ff9900]/10">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div>
      {/* Header row */}
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <h2 className="text-lg font-semibold text-[#e5e5e5]">Advertising Profiles</h2>
        <DataSourceBadge source={source} />
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <div className="relative">
            <svg className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#666]" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text" placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)}
              className="rounded-md border border-[#2a2a2a] bg-[#1a1a1a] py-1.5 pl-9 pr-3 text-sm text-[#e5e5e5] placeholder-[#666] focus:border-[#ff9900]/50 focus:outline-none"
              aria-label="Search accounts"
            />
          </div>
          <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
            className="rounded-md border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-1.5 text-sm text-[#e5e5e5] focus:border-[#ff9900]/50 focus:outline-none"
            aria-label="Filter by type">
            <option value="all">All types</option>
            {types.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={countryFilter} onChange={e => setCountryFilter(e.target.value)}
            className="rounded-md border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-1.5 text-sm text-[#e5e5e5] focus:border-[#ff9900]/50 focus:outline-none"
            aria-label="Filter by country">
            <option value="all">All countries</option>
            {countries.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className="flex items-center gap-1.5 text-xs text-[#888] cursor-pointer">
            <input type="checkbox" checked={favoritesOnly} onChange={e => setFavoritesOnly(e.target.checked)}
              className="accent-[#ff9900]" />
            Favorites only
          </label>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-[#2a2a2a]">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[#2a2a2a] bg-[#1a1a1a]">
              <th className="w-10 px-3 py-3"></th>
              <th className="cursor-pointer px-3 py-3 text-xs font-medium uppercase tracking-wider text-[#888] hover:text-[#e5e5e5]" onClick={() => toggleSort("name")}>
                Account Name{sortIcon("name")}
              </th>
              <th className="cursor-pointer px-3 py-3 text-xs font-medium uppercase tracking-wider text-[#888] hover:text-[#e5e5e5]" onClick={() => toggleSort("accountId")}>
                Profile ID{sortIcon("accountId")}
              </th>
              <th className="px-3 py-3 text-xs font-medium uppercase tracking-wider text-[#888]">Country</th>
              <th className="px-3 py-3 text-xs font-medium uppercase tracking-wider text-[#888]">Type</th>
              <th className="px-3 py-3 text-xs font-medium uppercase tracking-wider text-[#888]">Currency</th>
              <th className="cursor-pointer px-3 py-3 text-right text-xs font-medium uppercase tracking-wider text-[#888] hover:text-[#e5e5e5]" onClick={() => toggleSort("campaignCount")}>
                Campaigns{sortIcon("campaignCount")}
              </th>
              <th className="w-10 px-3 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {paginatedAccounts.map(account => (
              <tr key={account.accountId}
                onClick={() => onSelectAccount(account)}
                className="cursor-pointer border-b border-[#1a1a1a] transition-colors hover:bg-[#1a1a1a]">
                <td className="px-3 py-3">
                  <button onClick={e => { e.stopPropagation(); toggleFavorite(account.accountId); }}
                    className="text-[#666] hover:text-[#ff9900]" aria-label={`Toggle favorite for ${account.name}`}>
                    {favorites.has(account.accountId) ? "★" : "☆"}
                  </button>
                </td>
                <td className="px-3 py-3 font-medium text-[#e5e5e5]">{account.name}</td>
                <td className="px-3 py-3 font-mono text-xs text-[#888]">{account.accountId}</td>
                <td className="px-3 py-3">
                  <span className="text-xs text-[#888]">
                    <span className="mr-1.5 font-mono text-[#666]">{account.marketplace}</span>
                    {account.marketplace === "US" ? "United States" : account.marketplace === "UK" ? "United Kingdom" : account.marketplace === "DE" ? "Germany" : account.marketplace}
                  </span>
                </td>
                <td className="px-3 py-3">
                  <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${
                    account.type === "seller" 
                      ? "bg-green-900/40 text-green-400" 
                      : "bg-purple-900/40 text-purple-400"
                  }`}>
                    {account.type.toUpperCase()}
                  </span>
                </td>
                <td className="px-3 py-3 text-xs text-[#888]">{account.currency}</td>
                <td className="px-3 py-3 text-right">
                  <span className={`font-mono text-xs ${(account.campaignCount ?? 0) > 0 ? "text-green-400" : "text-[#555]"}`}>
                    {account.campaignCount ?? 0}
                  </span>
                </td>
                <td className="px-3 py-3 text-[#666]">›</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filtered.length === 0 && (
        <p className="py-12 text-center text-sm text-[#666]">No accounts match your filters.</p>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between px-1">
          <span className="text-xs text-[#666]">
            Showing {(safeCurrentPage - 1) * pageSize + 1}–{Math.min(safeCurrentPage * pageSize, totalFiltered)} of {totalFiltered}
          </span>
          <div className="flex items-center gap-1">
            <button onClick={() => setPage(1)} disabled={safeCurrentPage === 1}
              className="rounded px-2 py-1 text-xs text-[#888] hover:bg-[#1a1a1a] disabled:opacity-30">«</button>
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={safeCurrentPage === 1}
              className="rounded px-2 py-1 text-xs text-[#888] hover:bg-[#1a1a1a] disabled:opacity-30">‹</button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let pageNum: number;
              if (totalPages <= 5) pageNum = i + 1;
              else if (safeCurrentPage <= 3) pageNum = i + 1;
              else if (safeCurrentPage >= totalPages - 2) pageNum = totalPages - 4 + i;
              else pageNum = safeCurrentPage - 2 + i;
              return (
                <button key={pageNum} onClick={() => setPage(pageNum)}
                  className={`rounded px-2.5 py-1 text-xs ${pageNum === safeCurrentPage ? "bg-[#ff9900]/20 text-[#ff9900]" : "text-[#888] hover:bg-[#1a1a1a]"}`}>
                  {pageNum}
                </button>
              );
            })}
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={safeCurrentPage === totalPages}
              className="rounded px-2 py-1 text-xs text-[#888] hover:bg-[#1a1a1a] disabled:opacity-30">›</button>
            <button onClick={() => setPage(totalPages)} disabled={safeCurrentPage === totalPages}
              className="rounded px-2 py-1 text-xs text-[#888] hover:bg-[#1a1a1a] disabled:opacity-30">»</button>
          </div>
        </div>
      )}
    </div>
  );
}
