"use client";
/**
 * Marketing → Facebook → Dashboard.
 *
 * Meta's own numbers for our ads (spend, ROAS, purchases, CTR, CPC), the ads that
 * spent the most with their thumbnails, campaigns, and how Ad Studio is doing.
 * Read from GET /admin/fb-ads/performance, which reads the stored
 * ad_performance_daily rows (channel = meta) rather than calling Meta per view.
 *
 * "Use as example" on a top ad opens Ad Studio with that ad's thumbnail already
 * attached: the agency's research loop usually starts from what is working.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DollarSign, TrendingUp, ShoppingBag, Target, MousePointerClick, Coins,
  RefreshCw, ImagePlus, Images,
} from "lucide-react";
import { MetricCard, Panel, EmptyState, TH, TD, LABEL, CARD } from "@/components/MarketingShared";
import {
  api, fmtMoney, fmtMult, fmtNum, fmtPct, Segmented, BTN, FB_BLUE,
  type FbPeriod, type Performance, type DailyRow, type AdRow,
} from "./shared";

const PERIOD_OPTIONS: { key: FbPeriod; label: string }[] = [
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
];

export default function FacebookDashboard() {
  const router = useRouter();
  const [period, setPeriod] = useState<FbPeriod>("30d");
  const [data, setData] = useState<Performance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (p: FbPeriod) => {
    setLoading(true);
    setError(null);
    try {
      setData(await api<Performance>(`/performance?period=${p}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(period); }, [period, load]);

  const t = data?.totals ?? null;
  const useAsExample = (url: string) =>
    router.push(`/marketing/facebook/studio/new?example=${encodeURIComponent(url)}`);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", marginBottom: "1.25rem" }}>
        <Segmented<FbPeriod> options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "0.6rem" }}>
          {data?.lastDay && <span style={{ fontSize: 11, color: "#64748b" }}>Data through {data.lastDay}</span>}
          <button style={BTN} onClick={() => load(period)} disabled={loading}>
            <RefreshCw size={12} className={loading ? "spin" : undefined} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div style={{ marginBottom: "1.25rem" }}>
          <EmptyState reason={`Could not load performance: ${error}`} />
        </div>
      )}

      {data && !data.configured && (
        <div style={{ marginBottom: "1.25rem" }}>
          <EmptyState reason="The Meta Ads account is not connected yet, so there are no numbers to show. Ad Studio still works." />
        </div>
      )}

      {/* KPI row */}
      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginBottom: "0.5rem" }}>
        <MetricCard label="Spend" value={fmtMoney(t?.spend)} icon={DollarSign} color={FB_BLUE} />
        <MetricCard label="ROAS" value={fmtMult(t?.roas)} icon={TrendingUp} color="#22c55e" sub="Meta's own attribution" />
        <MetricCard label="Purchases" value={fmtNum(t?.conversions)} icon={ShoppingBag} color="#e98d20" />
        <MetricCard label="Cost per purchase" value={fmtMoney(t?.cpa, 2)} icon={Target} color="#f43f5e" />
        <MetricCard label="CTR" value={fmtPct(t?.ctr)} icon={MousePointerClick} color="#a78bfa" />
        <MetricCard label="CPC" value={fmtMoney(t?.cpc, 2)} icon={Coins} color="#38bdf8" />
      </div>
      <p style={{ fontSize: 11, color: "#475569", marginBottom: "1.25rem", lineHeight: 1.5 }}>
        Revenue, purchases and ROAS are Meta&apos;s own attribution. Use them to compare ads with each other, not as store revenue.
      </p>

      <Panel title="Daily spend and revenue" note={data ? data.period.label : undefined}>
        {data && data.daily.length > 0
          ? <SpendRevenueChart rows={data.daily} />
          : <p style={{ fontSize: 12, color: "#64748b" }}>{loading ? "Loading..." : "No daily data for this window."}</p>}
      </Panel>

      <Panel
        title="Top ads by spend"
        note="Click Use as example to start an Ad Studio batch from an ad that is already working."
      >
        {data && data.topAds.length > 0 ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "0.75rem" }}>
            {data.topAds.map((ad) => <TopAdCard key={ad.entityId} ad={ad} onUse={useAsExample} />)}
          </div>
        ) : (
          <p style={{ fontSize: 12, color: "#64748b" }}>{loading ? "Loading..." : "No ad-level data for this window."}</p>
        )}
      </Panel>

      <Panel title="Campaigns">
        {data && data.campaigns.length > 0 ? <CampaignTable rows={data.campaigns} /> : (
          <p style={{ fontSize: 12, color: "#64748b" }}>{loading ? "Loading..." : "No campaign data for this window."}</p>
        )}
      </Panel>

      <StudioRow studio={data?.studio ?? null} />
    </div>
  );
}

// ── Chart ────────────────────────────────────────────────────────────────────

/** Paired daily bars, spend and revenue on one scale. No chart library in this app. */
function SpendRevenueChart({ rows }: { rows: DailyRow[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = useMemo(() => Math.max(1, ...rows.map((r) => Math.max(r.spend, r.revenue))), [rows]);
  const H = 160;
  const h = hover != null ? rows[hover] : null;

  return (
    <div>
      <div style={{ display: "flex", gap: "1rem", fontSize: 11, color: "#94a3b8", marginBottom: "0.6rem", flexWrap: "wrap" }}>
        <Legend color={FB_BLUE} label="Spend" />
        <Legend color="#22c55e" label="Revenue (Meta attributed)" />
        <span style={{ marginLeft: "auto", color: "#64748b" }}>
          {h ? `${h.day}: spend ${fmtMoney(h.spend)}, revenue ${fmtMoney(h.revenue)}, ${fmtNum(h.conversions)} purchases` : "Hover a day for details"}
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: H, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
        {rows.map((r, i) => (
          <div
            key={r.day}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            title={`${r.day}`}
            style={{
              flex: 1, display: "flex", alignItems: "flex-end", gap: 1, height: "100%",
              background: hover === i ? "rgba(255,255,255,0.04)" : "transparent", cursor: "default",
            }}
          >
            <div style={{ flex: 1, height: `${(r.spend / max) * 100}%`, background: FB_BLUE, borderRadius: "2px 2px 0 0", minHeight: r.spend > 0 ? 1 : 0 }} />
            <div style={{ flex: 1, height: `${(r.revenue / max) * 100}%`, background: "#22c55e", borderRadius: "2px 2px 0 0", minHeight: r.revenue > 0 ? 1 : 0, opacity: 0.85 }} />
          </div>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "#475569", marginTop: 4 }}>
        <span>{rows[0]?.day}</span>
        <span>{rows[rows.length - 1]?.day}</span>
      </div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <span style={{ width: 10, height: 10, borderRadius: 2, background: color }} />
      {label}
    </span>
  );
}

// ── Top ads ──────────────────────────────────────────────────────────────────

function TopAdCard({ ad, onUse }: { ad: AdRow; onUse: (url: string) => void }) {
  return (
    <div style={{ ...CARD, padding: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
      <div style={{ aspectRatio: "1 / 1", background: "rgba(0,0,0,0.3)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {ad.thumbnailUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={ad.thumbnailUrl} alt={ad.entityName} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <Images size={28} color="#334155" />
        )}
      </div>
      <div style={{ padding: "0.7rem", display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "#e2e8f0", lineHeight: 1.35, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={ad.entityName}>
          {ad.entityName}
        </div>
        {ad.campaignName && (
          <div style={{ fontSize: 10.5, color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={ad.campaignName}>
            {ad.campaignName}
          </div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px 8px", fontSize: 11, color: "#94a3b8" }}>
          <span>Spend <b style={{ color: "#e2e8f0" }}>{fmtMoney(ad.spend)}</b></span>
          <span>ROAS <b style={{ color: "#e2e8f0" }}>{fmtMult(ad.roas)}</b></span>
          <span>CTR <b style={{ color: "#e2e8f0" }}>{fmtPct(ad.ctr)}</b></span>
          <span>Purch. <b style={{ color: "#e2e8f0" }}>{fmtNum(ad.conversions)}</b></span>
        </div>
        <div style={{ marginTop: "auto", paddingTop: 4 }}>
          <button
            style={{ ...BTN, width: "100%", justifyContent: "center", opacity: ad.thumbnailUrl ? 1 : 0.4 }}
            disabled={!ad.thumbnailUrl}
            onClick={() => ad.thumbnailUrl && onUse(ad.thumbnailUrl)}
            title={ad.thumbnailUrl ? "Open Ad Studio with this ad as an example" : "No image for this ad"}
          >
            <ImagePlus size={12} /> Use as example
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Campaigns ────────────────────────────────────────────────────────────────

function CampaignTable({ rows }: { rows: AdRow[] }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th style={{ ...TH, textAlign: "left" }}>Campaign</th>
            <th style={TH}>Spend</th>
            <th style={TH}>Impr.</th>
            <th style={TH}>CTR</th>
            <th style={TH}>CPC</th>
            <th style={TH}>Purchases</th>
            <th style={TH}>ROAS</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.entityId} style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
              <td style={{ ...TD, textAlign: "left", maxWidth: 320, overflow: "hidden", textOverflow: "ellipsis" }} title={c.entityName}>{c.entityName}</td>
              <td style={TD}>{fmtMoney(c.spend)}</td>
              <td style={TD}>{fmtNum(c.impressions)}</td>
              <td style={TD}>{fmtPct(c.ctr)}</td>
              <td style={TD}>{fmtMoney(c.cpc, 2)}</td>
              <td style={TD}>{fmtNum(c.conversions)}</td>
              <td style={TD}>{fmtMult(c.roas)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Studio summary ───────────────────────────────────────────────────────────

function StudioRow({ studio }: { studio: Performance["studio"] }) {
  if (!studio) return null;
  const items: { label: string; value: string }[] = [
    { label: "Batches", value: fmtNum(studio.batches) },
    { label: "Images made", value: fmtNum(studio.images) },
    { label: "Approved", value: fmtNum(studio.approved) },
    { label: "Rejected", value: fmtNum(studio.rejected) },
    { label: "Reviewer pass rate", value: studio.agentPassRate == null ? "n/a" : `${Math.round(studio.agentPassRate * (studio.agentPassRate <= 1 ? 100 : 1))}%` },
  ];
  return (
    <Panel
      title="Ad Studio"
      right={<Link href="/marketing/facebook/studio" style={{ fontSize: 11, color: "#e98d20", fontWeight: 700 }}>Open Ad Studio</Link>}
    >
      <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap" }}>
        {items.map((i) => (
          <div key={i.label}>
            <div style={LABEL as React.CSSProperties}>{i.label}</div>
            <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "#e2e8f0" }}>{i.value}</div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
