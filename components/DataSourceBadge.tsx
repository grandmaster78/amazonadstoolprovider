"use client";

interface DataSourceBadgeProps {
  source: "mcp" | "demo" | "cache";
}

const BADGE_CONFIG = {
  mcp: { label: "LIVE", className: "bg-green-900/40 text-green-400 border-green-800/50" },
  cache: { label: "CACHED", className: "bg-blue-900/40 text-blue-400 border-blue-800/50" },
  demo: { label: "DEMO DATA", className: "bg-amber-900/40 text-amber-400 border-amber-800/50" },
};

export default function DataSourceBadge({ source }: DataSourceBadgeProps) {
  const config = BADGE_CONFIG[source];
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${config.className}`}>
      {config.label}
    </span>
  );
}
