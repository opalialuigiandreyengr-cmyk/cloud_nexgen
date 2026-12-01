"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  Calendar,
  Download,
  FileSpreadsheet,
  Layers,
  LogOut,
  Receipt,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Store as StoreIcon,
  TrendingUp,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  formatPHP,
  formatRelativeTime,
  getManilaDateString,
  isStoreOnline,
} from "@/lib/format";
import type {
  DailySummary,
  Organization,
  Store,
  StoreHeartbeat,
  SyncedAuditLog,
} from "@/lib/types";

interface DashboardShellProps {
  userEmail: string;
  isSuperAdmin?: boolean;
  organization: Organization | null;
  stores: Store[];
  heartbeats: StoreHeartbeat[];
  initialSummaries: DailySummary[];
  initialAudits: SyncedAuditLog[];
  initialFrom: string;
  initialTo: string;
}

type TabKey = "overview" | "audits" | "zreadings";
type PresetKey = "today" | "yesterday" | "7d" | "30d" | "custom";

function shiftDate(dateStr: string, deltaDays: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function calcTrendPct(current: number, previous: number): number | null {
  if (previous <= 0) return current > 0 ? 100 : null;
  return ((current - previous) / previous) * 100;
}

export default function DashboardShell({
  userEmail,
  isSuperAdmin = false,
  organization,
  stores,
  heartbeats: initialHeartbeats,
  initialSummaries,
  initialAudits,
  initialFrom,
  initialTo,
}: DashboardShellProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [activePreset, setActivePreset] = useState<PresetKey>("today");
  const [selectedStoreId, setSelectedStoreId] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState<string>(initialFrom);
  const [dateTo, setDateTo] = useState<string>(initialTo);
  const [summaries, setSummaries] = useState<DailySummary[]>(initialSummaries);
  const [heartbeats, setHeartbeats] = useState<StoreHeartbeat[]>(initialHeartbeats);
  const [audits, setAudits] = useState<SyncedAuditLog[]>(initialAudits);
  const [loading, setLoading] = useState(false);

  const heartbeatByStore = useMemo(() => {
    const map = new Map<string, StoreHeartbeat>();
    for (const hb of heartbeats) map.set(hb.store_id, hb);
    return map;
  }, [heartbeats]);

  const storeById = useMemo(() => {
    const map = new Map<string, Store>();
    for (const s of stores) map.set(s.id, s);
    return map;
  }, [stores]);

  const storeFilteredSummaries = useMemo(() => {
    return summaries.filter(
      (s) => selectedStoreId === "all" || s.store_id === selectedStoreId
    );
  }, [summaries, selectedStoreId]);

  const filteredSummaries = useMemo(() => {
    return storeFilteredSummaries.filter(
      (s) => s.business_date >= dateFrom && s.business_date <= dateTo
    );
  }, [storeFilteredSummaries, dateFrom, dateTo]);

  const previousPeriodSummaries = useMemo(() => {
    const startMs = new Date(`${dateFrom}T00:00:00Z`).getTime();
    const endMs = new Date(`${dateTo}T00:00:00Z`).getTime();
    const spanDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
    const prevTo = shiftDate(dateFrom, -1);
    const prevFrom = shiftDate(prevTo, -(spanDays - 1));
    return storeFilteredSummaries.filter(
      (s) => s.business_date >= prevFrom && s.business_date <= prevTo
    );
  }, [storeFilteredSummaries, dateFrom, dateTo]);

  const mtdYtd = useMemo(() => {
    const today = getManilaDateString(0);
    const monthPrefix = today.slice(0, 7);
    const yearPrefix = today.slice(0, 4);

    const mtd = { gross: 0, net: 0, orders: 0, discounts: 0 };
    const ytd = { gross: 0, net: 0, orders: 0, discounts: 0 };

    for (const s of storeFilteredSummaries) {
      if (s.business_date.startsWith(yearPrefix) && s.business_date <= today) {
        ytd.gross += Number(s.gross_sales || 0);
        ytd.net += Number(s.net_sales || 0);
        ytd.orders += Number(s.settled_orders || 0);
        ytd.discounts += Number(s.discount_amount || 0);
      }
      if (s.business_date.startsWith(monthPrefix) && s.business_date <= today) {
        mtd.gross += Number(s.gross_sales || 0);
        mtd.net += Number(s.net_sales || 0);
        mtd.orders += Number(s.settled_orders || 0);
        mtd.discounts += Number(s.discount_amount || 0);
      }
    }
    return { mtd, ytd };
  }, [storeFilteredSummaries]);

  const filteredAudits = useMemo(() => {
    return audits.filter(
      (a) => selectedStoreId === "all" || a.store_id === selectedStoreId
    );
  }, [audits, selectedStoreId]);

  const totals = useMemo(() => {
    let netSales = 0;
    let grossSales = 0;
    let vatAmount = 0;
    let settledOrders = 0;
    let voidCount = 0;
    let voidAmount = 0;
    let discountAmount = 0;
    const payments: Record<string, { count: number; amount: number }> = {};
    const orderTypes: Record<string, { count: number; amount: number }> = {};
    const topItemsMap = new Map<string, { name: string; qty: number; revenue: number }>();
    const crewMap = new Map<string, { name: string; orders: number; net_sales: number }>();
    const dailyMap = new Map<string, { date: string; net: number; gross: number; orders: number }>();

    for (const row of filteredSummaries) {
      const rowNet = Number(row.net_sales || 0);
      const rowGross = Number(row.gross_sales || 0);
      const rowOrders = Number(row.settled_orders || 0);

      netSales += rowNet;
      grossSales += rowGross;
      vatAmount += Number(row.vat_amount || 0);
      settledOrders += rowOrders;
      voidCount += Number(row.void_count || 0);
      voidAmount += Number(row.void_amount || 0);
      discountAmount += Number(row.discount_amount || 0);

      const dEntry = dailyMap.get(row.business_date) || {
        date: row.business_date,
        net: 0,
        gross: 0,
        orders: 0,
      };
      dEntry.net += rowNet;
      dEntry.gross += rowGross;
      dEntry.orders += rowOrders;
      dailyMap.set(row.business_date, dEntry);

      for (const [pm, val] of Object.entries(row.payment_breakdown || {})) {
        const cur = payments[pm] || { count: 0, amount: 0 };
        cur.count += Number(val?.count || 0);
        cur.amount += Number(val?.amount || 0);
        payments[pm] = cur;
      }

      for (const [ot, val] of Object.entries(row.order_types || {})) {
        const cur = orderTypes[ot] || { count: 0, amount: 0 };
        cur.count += Number(val?.count || 0);
        cur.amount += Number(val?.amount || 0);
        orderTypes[ot] = cur;
      }

      for (const item of row.top_items || []) {
        const key = (item.name || "").trim().toLowerCase();
        if (!key) continue;
        const cur = topItemsMap.get(key) || { name: item.name, qty: 0, revenue: 0 };
        cur.qty += Number(item.qty || 0);
        cur.revenue += Number(item.revenue || 0);
        topItemsMap.set(key, cur);
      }

      for (const crew of row.crew_performance || []) {
        const key = (crew.name || "").trim().toLowerCase();
        if (!key) continue;
        const cur = crewMap.get(key) || { name: crew.name, orders: 0, net_sales: 0 };
        cur.orders += Number(crew.orders || 0);
        cur.net_sales += Number(crew.net_sales || 0);
        crewMap.set(key, cur);
      }
    }

    let prevGross = 0;
    let prevNet = 0;
    let prevOrders = 0;
    let prevDiscounts = 0;
    for (const row of previousPeriodSummaries) {
      prevGross += Number(row.gross_sales || 0);
      prevNet += Number(row.net_sales || 0);
      prevOrders += Number(row.settled_orders || 0);
      prevDiscounts += Number(row.discount_amount || 0);
    }

    const avgTicket = settledOrders > 0 ? netSales / settledOrders : 0;
    const topItems = Array.from(topItemsMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);
    const topCrew = Array.from(crewMap.values())
      .sort((a, b) => b.net_sales - a.net_sales)
      .slice(0, 10);

    const paymentEntries = Object.entries(payments).sort(
      (a, b) => b[1].amount - a[1].amount
    );
    const orderTypeEntries = Object.entries(orderTypes).sort(
      (a, b) => b[1].amount - a[1].amount
    );
    const timeline = Array.from(dailyMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    return {
      netSales,
      grossSales,
      vatAmount,
      settledOrders,
      avgTicket,
      voidCount,
      voidAmount,
      discountAmount,
      grossTrend: calcTrendPct(grossSales, prevGross),
      netTrend: calcTrendPct(netSales, prevNet),
      ordersTrend: calcTrendPct(settledOrders, prevOrders),
      discountTrend: calcTrendPct(discountAmount, prevDiscounts),
      paymentEntries,
      orderTypeEntries,
      topItems,
      topCrew,
      timeline,
    };
  }, [filteredSummaries, previousPeriodSummaries]);

  async function refreshData(fromOverride?: string, toOverride?: string) {
    setLoading(true);
    try {
      const fromVal = fromOverride ?? dateFrom;
      const toVal = toOverride ?? dateTo;
      const today = getManilaDateString(0);
      const ytdStart = `${today.slice(0, 4)}-01-01`;
      const queryStart = fromVal < ytdStart ? fromVal : ytdStart;

      const supabase = createClient();
      const [sumRes, hbRes, auditRes] = await Promise.all([
        supabase
          .from("daily_summaries")
          .select("*")
          .gte("business_date", queryStart)
          .lte("business_date", toVal > today ? toVal : today)
          .order("business_date", { ascending: false }),
        supabase.from("store_heartbeats").select("*"),
        supabase
          .from("synced_audit_logs")
          .select("*")
          .order("occurred_at", { ascending: false })
          .limit(100),
      ]);

      if (sumRes.data) setSummaries(sumRes.data as DailySummary[]);
      if (hbRes.data) setHeartbeats(hbRes.data as StoreHeartbeat[]);
      if (auditRes.data) setAudits(auditRes.data as SyncedAuditLog[]);
    } finally {
      setLoading(false);
    }
  }

  function applyPreset(preset: PresetKey, daysBack: number, singleDay = false) {
    const to = singleDay ? getManilaDateString(-daysBack) : getManilaDateString(0);
    const from = getManilaDateString(-daysBack);
    setActivePreset(preset);
    setDateFrom(from);
    setDateTo(to);
  }

  function exportCsv() {
    const headers = [
      "Business Date",
      "Store",
      "Gross Sales",
      "Net Sales",
      "VAT",
      "Discounts",
      "Settled Orders",
      "Voids",
      "Void Amount",
      "Latest Z-Counter",
    ];
    const lines = [headers.join(",")];
    for (const s of filteredSummaries) {
      const storeName = storeById.get(s.store_id)?.name || s.store_name || s.store_id;
      lines.push(
        [
          s.business_date,
          `"${storeName.replace(/"/g, '""')}"`,
          s.gross_sales,
          s.net_sales,
          s.vat_amount,
          s.discount_amount,
          s.settled_orders,
          s.void_count,
          s.void_amount,
          s.latest_z_counter ?? "",
        ].join(",")
      );
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nexgen-pos-sales-${dateFrom}-to-${dateTo}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const onlineCount = stores.filter((s) =>
    isStoreOnline(heartbeatByStore.get(s.id)?.last_seen_at)
  ).length;

  const navItems = [
    { key: "overview", label: "POS Dashboard", icon: BarChart3 },
    { key: "audits", label: "Voids & Audits", icon: ShieldAlert },
    { key: "zreadings", label: "Z-Readings", icon: FileSpreadsheet },
  ] as const;

  const maxTimelineNet = Math.max(1, ...totals.timeline.map((d) => d.net));

  return (
    <div className="min-h-screen bg-background lg:flex">
      {/* Dark Command Rail (Desktop) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-950 text-slate-100 border-r border-slate-800">
        <div className="px-5 py-5 border-b border-slate-800/80 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary text-white flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-white truncate">
              {organization?.name || "Nexgen POS Cloud"}
            </div>
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span className="tabular-nums">
                {onlineCount}/{stores.length} branches online
              </span>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Primary navigation">
          {navItems.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`w-full cursor-pointer flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-blue-400 ${
                  active
                    ? "bg-primary text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-900 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}

          {isSuperAdmin && (
            <div className="pt-3 mt-3 border-t border-slate-800/80">
              <Link
                href="/super-admin"
                className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-amber-300 hover:bg-slate-900 hover:text-amber-200 transition-colors duration-150"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Super-Admin Console</span>
              </Link>
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-2.5">
          <div className="text-[11px] text-slate-400 truncate" title={userEmail}>
            Signed in as <span className="text-slate-200 font-medium">{userEmail}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors duration-150 hover:bg-slate-800 hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-400"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Command Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-border">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 lg:hidden">
              <div className="w-8 h-8 rounded-lg bg-slate-950 text-white flex items-center justify-center">
                <Building2 className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-foreground">
                  {organization?.name || "Nexgen POS Cloud"}
                </h1>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {onlineCount}/{stores.length} Online
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by branch"
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                className="cursor-pointer rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="all">All Branches ({stores.length})</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-0.5 rounded-lg border border-border bg-muted/60 p-0.5">
                {(
                  [
                    { key: "today", label: "Today", days: 0, single: true },
                    { key: "yesterday", label: "Yesterday", days: 1, single: true },
                    { key: "7d", label: "7D", days: 6, single: false },
                    { key: "30d", label: "30D", days: 29, single: false },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => applyPreset(p.key, p.days, p.single)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                      activePreset === p.key
                        ? "bg-foreground text-white shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <Calendar className="w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
                <input
                  type="date"
                  aria-label="Start date"
                  value={dateFrom}
                  onChange={(e) => {
                    setActivePreset("custom");
                    setDateFrom(e.target.value);
                    void refreshData(e.target.value, dateTo);
                  }}
                  className="rounded-lg border border-border bg-white px-2 py-1 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <span className="text-muted-foreground">–</span>
                <input
                  type="date"
                  aria-label="End date"
                  value={dateTo}
                  onChange={(e) => {
                    setActivePreset("custom");
                    setDateTo(e.target.value);
                    void refreshData(dateFrom, e.target.value);
                  }}
                  className="rounded-lg border border-border bg-white px-2 py-1 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void refreshData()}
                disabled={loading}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                Refresh
              </button>
              <button
                type="button"
                onClick={exportCsv}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="lg:hidden cursor-pointer inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-destructive"
                aria-label="Sign out"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="lg:hidden border-t border-border px-4 flex items-center gap-4 overflow-x-auto">
            {navItems.map(({ key, label, icon: Icon }) => {
              const selected = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-current={selected ? "page" : undefined}
                  onClick={() => setActiveTab(key)}
                  className={`relative shrink-0 cursor-pointer inline-flex items-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
                    selected ? "text-primary" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{label}</span>
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-primary"
                    />
                  )}
                </button>
              );
            })}
            {isSuperAdmin && (
              <Link
                href="/super-admin"
                className="shrink-0 inline-flex items-center gap-1 py-2.5 text-xs font-semibold text-accent"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Super-Admin
              </Link>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
          {activeTab === "overview" && (
            <>
              {/* 4 POS Dashboard KPI Cards with Trend % */}
              <section
                aria-label="Key Performance Indicators"
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5"
              >
                <KpiCard
                  label="Gross Sales"
                  value={formatPHP(totals.grossSales)}
                  sub={`VAT: ${formatPHP(totals.vatAmount)}`}
                  trendPct={totals.grossTrend}
                  barColor="bg-blue-600"
                />
                <KpiCard
                  label="Net Sales"
                  value={formatPHP(totals.netSales)}
                  sub={`Avg ticket: ${formatPHP(totals.avgTicket)}`}
                  trendPct={totals.netTrend}
                  barColor="bg-emerald-600"
                />
                <KpiCard
                  label="Total Orders"
                  value={totals.settledOrders.toLocaleString()}
                  sub={`${onlineCount}/${stores.length} branches online`}
                  trendPct={totals.ordersTrend}
                  barColor="bg-indigo-600"
                />
                <KpiCard
                  label="Discounts & Voids"
                  value={formatPHP(totals.discountAmount)}
                  sub={`Voids: ${totals.voidCount} (${formatPHP(totals.voidAmount)})`}
                  trendPct={totals.discountTrend}
                  barColor="bg-amber-600"
                />
              </section>

              {/* MTD & YTD Summary Strip */}
              <section
                aria-label="Month-to-Date and Year-to-Date Totals"
                className="grid grid-cols-1 md:grid-cols-2 gap-3.5"
              >
                <div className="bg-white border border-border rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Month-to-Date (MTD)
                    </div>
                    <div className="mt-1 text-xl font-bold font-mono tabular-nums text-foreground">
                      {formatPHP(mtdYtd.mtd.net)}
                    </div>
                    <div className="text-[11px] text-muted-foreground font-mono">
                      Gross: {formatPHP(mtdYtd.mtd.gross)}
                    </div>
                  </div>
                  <div className="flex items-center gap-5 text-right font-mono tabular-nums">
                    <div>
                      <div className="text-[11px] text-muted-foreground">Orders</div>
                      <div className="text-sm font-bold text-foreground">
                        {mtdYtd.mtd.orders.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">Discounts</div>
                      <div className="text-sm font-bold text-foreground">
                        {formatPHP(mtdYtd.mtd.discounts)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-border rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Year-to-Date (YTD)
                    </div>
                    <div className="mt-1 text-xl font-bold font-mono tabular-nums text-foreground">
                      {formatPHP(mtdYtd.ytd.net)}
                    </div>
                    <div className="text-[11px] text-muted-foreground font-mono">
                      Gross: {formatPHP(mtdYtd.ytd.gross)}
                    </div>
                  </div>
                  <div className="flex items-center gap-5 text-right font-mono tabular-nums">
                    <div>
                      <div className="text-[11px] text-muted-foreground">Orders</div>
                      <div className="text-sm font-bold text-foreground">
                        {mtdYtd.ytd.orders.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">Discounts</div>
                      <div className="text-sm font-bold text-foreground">
                        {formatPHP(mtdYtd.ytd.discounts)}
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Sales Trend Chart + Channel Mix */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 bg-white border border-border rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-primary" aria-hidden="true" />
                      Daily Net Sales Trend
                    </h2>
                    <span className="text-[11px] font-mono text-muted-foreground">
                      {totals.timeline.length} day(s)
                    </span>
                  </div>
                  {totals.timeline.length === 0 ? (
                    <div className="h-44 flex items-center justify-center text-xs text-muted-foreground">
                      No daily sales data in this date range.
                    </div>
                  ) : (
                    <div className="h-48 flex items-end gap-1.5 pt-4 pb-1 overflow-x-auto">
                      {totals.timeline.map((pt) => {
                        const heightPct = Math.max(6, Math.round((pt.net / maxTimelineNet) * 100));
                        return (
                          <div
                            key={pt.date}
                            className="flex-1 min-w-[28px] flex flex-col items-center gap-1.5 group"
                            title={`${pt.date}: ${formatPHP(pt.net)} (${pt.orders} orders)`}
                          >
                            <div className="text-[10px] font-mono tabular-nums text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity truncate max-w-full">
                              {formatPHP(pt.net)}
                            </div>
                            <div className="w-full flex-1 flex items-end">
                              <div
                                className="w-full rounded-t-md bg-primary/85 group-hover:bg-primary transition-colors duration-150"
                                style={{ height: `${heightPct}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-mono text-muted-foreground">
                              {pt.date.slice(5)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Order Types Mix */}
                <div className="lg:col-span-4 bg-white border border-border rounded-xl p-4">
                  <h2 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
                    <Layers className="w-4 h-4 text-primary" aria-hidden="true" />
                    Order Channels
                  </h2>
                  {totals.orderTypeEntries.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-8 text-center">
                      No channel breakdown yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {totals.orderTypeEntries.map(([otype, data]) => {
                        const pct =
                          totals.netSales > 0
                            ? Math.min(100, (data.amount / totals.netSales) * 100)
                            : 0;
                        return (
                          <div key={otype}>
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="font-semibold capitalize text-foreground">
                                {otype.replace(/_/g, " ")}{" "}
                                <span className="text-muted-foreground font-normal">
                                  ({data.count})
                                </span>
                              </span>
                              <span className="font-mono font-semibold tabular-nums text-foreground">
                                {formatPHP(data.amount)}
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-muted overflow-hidden">
                              <div
                                className="h-full bg-emerald-600 rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              {/* Branch Cards */}
              <section aria-label="Branch Live Status">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <StoreIcon className="w-4 h-4 text-primary" aria-hidden="true" />
                    Branch Performance
                  </h2>
                  <span className="text-xs text-muted-foreground font-mono">
                    {dateFrom === dateTo ? dateFrom : `${dateFrom} → ${dateTo}`}
                  </span>
                </div>

                {stores.length === 0 ? (
                  <div className="bg-white border border-border rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-muted text-muted-foreground flex items-center justify-center shrink-0">
                        <StoreIcon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          No branches linked to this account yet
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {isSuperAdmin
                            ? "Use the Super-Admin Console to create an organization, add branches, and generate Store API Keys."
                            : "Ask your Nexgen POS administrator to assign your store branches."}
                        </p>
                      </div>
                    </div>
                    {isSuperAdmin && (
                      <Link
                        href="/super-admin"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                      >
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        Open Super-Admin
                      </Link>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                    {stores
                      .filter((s) => selectedStoreId === "all" || s.id === selectedStoreId)
                      .map((store) => {
                        const hb = heartbeatByStore.get(store.id);
                        const online = isStoreOnline(hb?.last_seen_at);
                        const storeSums = filteredSummaries.filter(
                          (x) => x.store_id === store.id
                        );
                        const storeNet = storeSums.reduce(
                          (acc, r) => acc + Number(r.net_sales || 0),
                          0
                        );
                        const storeOrders = storeSums.reduce(
                          (acc, r) => acc + Number(r.settled_orders || 0),
                          0
                        );
                        const storeVoids = storeSums.reduce(
                          (acc, r) => acc + Number(r.void_count || 0),
                          0
                        );
                        const latestZ = storeSums.find(
                          (r) => r.latest_z_counter != null
                        )?.latest_z_counter;

                        return (
                          <article
                            key={store.id}
                            className="branch-card bg-white border border-border rounded-xl p-4 transition-shadow duration-200 hover:shadow-md"
                          >
                            <header className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="text-sm font-bold text-foreground truncate">
                                  {store.name}
                                </h3>
                                <p className="text-[11px] font-mono text-muted-foreground">
                                  {store.store_code}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  online
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-slate-100 text-slate-600 border border-slate-200"
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    online ? "bg-emerald-500" : "bg-slate-400"
                                  }`}
                                />
                                {online ? "Online" : "Offline"}
                              </span>
                            </header>

                            <div className="mt-3">
                              <div className="text-[11px] text-muted-foreground">
                                Net Sales
                              </div>
                              <div className="text-xl font-bold font-mono tabular-nums text-foreground">
                                {formatPHP(storeNet)}
                              </div>
                            </div>

                            <footer className="mt-3 pt-2.5 border-t border-border flex items-center justify-between text-[11px] text-muted-foreground">
                              <div className="flex items-center gap-3 font-mono tabular-nums">
                                <span>
                                  <strong className="text-foreground">{storeOrders}</strong>{" "}
                                  orders
                                </span>
                                <span
                                  className={
                                    storeVoids > 0 ? "text-destructive font-semibold" : ""
                                  }
                                >
                                  <strong>{storeVoids}</strong> voids
                                </span>
                              </div>
                              <div className="flex items-center gap-2 font-mono">
                                <span>{latestZ != null ? `Z#${latestZ}` : "No Z"}</span>
                                <span>·</span>
                                <span>{formatRelativeTime(hb?.last_seen_at)}</span>
                              </div>
                            </footer>
                          </article>
                        );
                      })}
                  </div>
                )}
              </section>

              {/* Payment Breakdown, Top Items & Top Performing Crew */}
              <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="bg-white border border-border rounded-xl p-4">
                  <h2 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-primary" aria-hidden="true" />
                    Payment Breakdown
                  </h2>
                  {totals.paymentEntries.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-6 text-center">
                      No settled transactions in this date range.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {totals.paymentEntries.map(([method, data]) => {
                        const pct =
                          totals.netSales > 0
                            ? Math.min(100, (data.amount / totals.netSales) * 100)
                            : 0;
                        return (
                          <div key={method}>
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="font-semibold uppercase text-foreground">
                                {method}{" "}
                                <span className="text-muted-foreground font-normal">
                                  ({data.count})
                                </span>
                              </span>
                              <span className="font-mono font-semibold tabular-nums text-foreground">
                                {formatPHP(data.amount)} ({pct.toFixed(1)}%)
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-muted overflow-hidden">
                              <div
                                className="h-full bg-primary rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-border rounded-xl p-4">
                  <h2 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-primary" aria-hidden="true" />
                    Top 10 Selling Items
                  </h2>
                  {totals.topItems.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-6 text-center">
                      No item sales recorded in this date range.
                    </p>
                  ) : (
                    <div
                      tabIndex={0}
                      role="region"
                      aria-label="Top 10 selling items"
                      className="table-wrapper"
                    >
                      <table className="text-xs">
                        <thead>
                          <tr className="border-b border-border text-left text-muted-foreground">
                            <th className="py-2 font-semibold">Item</th>
                            <th className="py-2 font-semibold text-right">Qty</th>
                            <th className="py-2 font-semibold text-right">Revenue</th>
                          </tr>
                        </thead>
                        <tbody>
                          {totals.topItems.map((item) => (
                            <tr
                              key={item.name}
                              className="border-b border-slate-100 last:border-0 hover:bg-muted/50"
                            >
                              <td className="py-2 font-medium text-foreground">
                                {item.name}
                              </td>
                              <td className="py-2 text-right font-mono tabular-nums">
                                {item.qty}
                              </td>
                              <td className="py-2 text-right font-mono font-semibold tabular-nums">
                                {formatPHP(item.revenue)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                <div className="bg-white border border-border rounded-xl p-4">
                  <h2 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
                    <Users className="w-4 h-4 text-primary" aria-hidden="true" />
                    Top Performing Crew
                  </h2>
                  {totals.topCrew.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-6 text-center">
                      No crew sales synced in this date range.
                    </p>
                  ) : (
                    <div
                      tabIndex={0}
                      role="region"
                      aria-label="Top performing crew"
                      className="table-wrapper"
                    >
                      <table className="text-xs">
                        <thead>
                          <tr className="border-b border-border text-left text-muted-foreground">
                            <th className="py-2 font-semibold">Crew</th>
                            <th className="py-2 font-semibold text-right">Orders</th>
                            <th className="py-2 font-semibold text-right">Net Sales</th>
                          </tr>
                        </thead>
                        <tbody>
                          {totals.topCrew.map((member) => (
                            <tr
                              key={member.name}
                              className="border-b border-slate-100 last:border-0 hover:bg-muted/50"
                            >
                              <td className="py-2 font-medium text-foreground">
                                {member.name}
                              </td>
                              <td className="py-2 text-right font-mono tabular-nums">
                                {member.orders}
                              </td>
                              <td className="py-2 text-right font-mono font-semibold tabular-nums">
                                {formatPHP(member.net_sales)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            </>
          )}

          {activeTab === "audits" && (
            <section className="bg-white border border-border rounded-xl p-4">
              <h2 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-accent" aria-hidden="true" />
                Recent Voids, Refunds &amp; Audit Events
              </h2>
              {filteredAudits.length === 0 ? (
                <p className="text-xs text-muted-foreground py-8 text-center">
                  No synced audit events yet.
                </p>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Voids and audit events"
                  className="table-wrapper"
                >
                  <table className="text-xs">
                    <thead>
                      <tr className="border-b border-border text-left text-muted-foreground">
                        <th className="py-2 pr-3 font-semibold">Time</th>
                        <th className="py-2 pr-3 font-semibold">Branch</th>
                        <th className="py-2 pr-3 font-semibold">Event</th>
                        <th className="py-2 pr-3 font-semibold">Order #</th>
                        <th className="py-2 pr-3 font-semibold">Actor</th>
                        <th className="py-2 pr-3 font-semibold">Reason</th>
                        <th className="py-2 font-semibold text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAudits.map((log) => (
                        <tr
                          key={log.id}
                          className="border-b border-slate-100 last:border-0 hover:bg-muted/50"
                        >
                          <td className="py-2 pr-3 font-mono whitespace-nowrap">
                            {new Date(log.occurred_at).toLocaleString()}
                          </td>
                          <td className="py-2 pr-3 font-medium">
                            {storeById.get(log.store_id)?.name || log.store_id}
                          </td>
                          <td className="py-2 pr-3 uppercase font-semibold text-destructive">
                            {log.event_type}
                          </td>
                          <td className="py-2 pr-3 font-mono">{log.order_no || "-"}</td>
                          <td className="py-2 pr-3">{log.actor_name || "-"}</td>
                          <td className="py-2 pr-3 text-muted-foreground">
                            {log.reason || "-"}
                          </td>
                          <td className="py-2 text-right font-mono font-semibold tabular-nums">
                            {formatPHP(log.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeTab === "zreadings" && (
            <section className="bg-white border border-border rounded-xl p-4">
              <h2 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-primary" aria-hidden="true" />
                Z-Reading &amp; Daily Closing History
              </h2>
              {filteredSummaries.length === 0 ? (
                <p className="text-xs text-muted-foreground py-8 text-center">
                  No daily summaries found for the selected range.
                </p>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Z-Reading history"
                  className="table-wrapper"
                >
                  <table className="text-xs">
                    <thead>
                      <tr className="border-b border-border text-left text-muted-foreground">
                        <th className="py-2 pr-3 font-semibold">Business Date</th>
                        <th className="py-2 pr-3 font-semibold">Branch</th>
                        <th className="py-2 pr-3 font-semibold text-right">Z-Counter</th>
                        <th className="py-2 pr-3 font-semibold text-right">NGRT</th>
                        <th className="py-2 pr-3 font-semibold text-right">Net Sales</th>
                        <th className="py-2 pr-3 font-semibold text-right">VAT</th>
                        <th className="py-2 font-semibold text-right">Last Z-Read</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSummaries.map((row) => (
                        <tr
                          key={row.id}
                          className="border-b border-slate-100 last:border-0 hover:bg-muted/50"
                        >
                          <td className="py-2 pr-3 font-mono">{row.business_date}</td>
                          <td className="py-2 pr-3 font-medium">
                            {storeById.get(row.store_id)?.name || row.store_name}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums">
                            {row.latest_z_counter ?? "-"}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums">
                            {row.latest_ngrt != null ? formatPHP(row.latest_ngrt) : "-"}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono font-semibold tabular-nums">
                            {formatPHP(row.net_sales)}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums">
                            {formatPHP(row.vat_amount)}
                          </td>
                          <td className="py-2 text-right text-muted-foreground">
                            {row.latest_z_timestamp || "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  trendPct,
  barColor,
}: {
  label: string;
  value: string;
  sub: string;
  trendPct: number | null;
  barColor: string;
}) {
  const positive = trendPct !== null && trendPct >= 0;
  return (
    <div className="bg-white border border-border rounded-xl overflow-hidden flex flex-col justify-between">
      <div className={`h-1 w-full ${barColor}`} />
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          {trendPct !== null && (
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-mono font-semibold ${
                positive
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-red-50 text-destructive"
              }`}
            >
              {positive ? (
                <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
              ) : (
                <ArrowDownRight className="w-3 h-3" aria-hidden="true" />
              )}
              {Math.abs(trendPct).toFixed(1)}%
            </span>
          )}
        </div>
        <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-foreground">
          {value}
        </div>
        <div className="mt-1 text-[11px] text-muted-foreground truncate">{sub}</div>
      </div>
    </div>
  );
}
