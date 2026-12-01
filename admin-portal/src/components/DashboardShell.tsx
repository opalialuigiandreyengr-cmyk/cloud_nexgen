"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  Calendar,
  Download,
  FileSpreadsheet,
  LogOut,
  Receipt,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Store as StoreIcon,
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

  const filteredSummaries = useMemo(() => {
    return summaries.filter(
      (s) =>
        (selectedStoreId === "all" || s.store_id === selectedStoreId) &&
        s.business_date >= dateFrom &&
        s.business_date <= dateTo
    );
  }, [summaries, selectedStoreId, dateFrom, dateTo]);

  const filteredAudits = useMemo(() => {
    return audits.filter(
      (a) => selectedStoreId === "all" || a.store_id === selectedStoreId
    );
  }, [audits, selectedStoreId]);

  const totals = useMemo(() => {
    let netSales = 0;
    let grossSales = 0;
    let settledOrders = 0;
    let voidCount = 0;
    let voidAmount = 0;
    let discountAmount = 0;
    const payments: Record<string, { count: number; amount: number }> = {};
    const topItemsMap = new Map<string, { name: string; qty: number; revenue: number }>();

    for (const row of filteredSummaries) {
      netSales += Number(row.net_sales || 0);
      grossSales += Number(row.gross_sales || 0);
      settledOrders += Number(row.settled_orders || 0);
      voidCount += Number(row.void_count || 0);
      voidAmount += Number(row.void_amount || 0);
      discountAmount += Number(row.discount_amount || 0);

      for (const [pm, val] of Object.entries(row.payment_breakdown || {})) {
        const cur = payments[pm] || { count: 0, amount: 0 };
        cur.count += Number(val?.count || 0);
        cur.amount += Number(val?.amount || 0);
        payments[pm] = cur;
      }

      for (const item of row.top_items || []) {
        const key = (item.name || "").trim().toLowerCase();
        if (!key) continue;
        const cur = topItemsMap.get(key) || { name: item.name, qty: 0, revenue: 0 };
        cur.qty += Number(item.qty || 0);
        cur.revenue += Number(item.revenue || 0);
        topItemsMap.set(key, cur);
      }
    }

    const avgTicket = settledOrders > 0 ? netSales / settledOrders : 0;
    const topItems = Array.from(topItemsMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    const paymentEntries = Object.entries(payments).sort(
      (a, b) => b[1].amount - a[1].amount
    );

    return {
      netSales,
      grossSales,
      settledOrders,
      avgTicket,
      voidCount,
      voidAmount,
      discountAmount,
      paymentEntries,
      topItems,
    };
  }, [filteredSummaries]);

  async function refreshData(fromOverride?: string, toOverride?: string) {
    setLoading(true);
    try {
      const fromVal = fromOverride ?? dateFrom;
      const toVal = toOverride ?? dateTo;
      const supabase = createClient();

      const [sumRes, hbRes, auditRes] = await Promise.all([
        supabase
          .from("daily_summaries")
          .select("*")
          .gte("business_date", fromVal)
          .lte("business_date", toVal)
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
    void refreshData(from, to);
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

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-white border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary text-white flex items-center justify-center">
              <Building2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-foreground">
                  {organization?.name || "Nexgen POS Cloud"}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground tabular-nums">
                  <Activity className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                  {onlineCount}/{stores.length} Online
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{userEmail}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isSuperAdmin && (
              <Link
                href="/super-admin"
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-200 hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Super-Admin
              </Link>
            )}
            <button
              type="button"
              onClick={() => void refreshData()}
              disabled={loading}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-medium text-foreground transition-colors duration-200 hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"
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
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-medium text-foreground transition-colors duration-200 hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors duration-200 hover:text-destructive hover:border-red-200 focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>

        {/* Filter & Tab Strip */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-3 flex flex-wrap items-center justify-between gap-3">
          <nav className="flex items-center gap-1" aria-label="Dashboard sections">
            {(
              [
                { key: "overview", label: "Overview", icon: BarChart3 },
                { key: "audits", label: "Voids & Audits", icon: ShieldAlert },
                { key: "zreadings", label: "Z-Readings", icon: FileSpreadsheet },
              ] as const
            ).map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-primary ${
                  activeTab === key
                    ? "bg-primary text-white"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </nav>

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

            <div className="flex items-center gap-1 rounded-lg border border-border bg-white p-0.5">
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
                      ? "bg-foreground text-white"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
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
              <span className="text-muted-foreground">to</span>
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
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {activeTab === "overview" && (
          <>
            {/* KPI Row */}
            <section
              aria-label="Key Performance Indicators"
              className="grid grid-cols-2 md:grid-cols-5 gap-3"
            >
              <KpiCard
                label="Net Sales"
                value={formatPHP(totals.netSales)}
                sub={`Gross: ${formatPHP(totals.grossSales)}`}
                accent="primary"
              />
              <KpiCard
                label="Settled Orders"
                value={totals.settledOrders.toLocaleString()}
                sub={`Avg ticket: ${formatPHP(totals.avgTicket)}`}
              />
              <KpiCard
                label="Discounts"
                value={formatPHP(totals.discountAmount)}
                sub="Senior / PWD / Promo"
              />
              <KpiCard
                label="Voids & Refunds"
                value={`${totals.voidCount}`}
                sub={formatPHP(totals.voidAmount)}
                accent={totals.voidCount > 0 ? "danger" : undefined}
              />
              <KpiCard
                label="Active Branches"
                value={`${onlineCount} / ${stores.length}`}
                sub="Last 5 min heartbeat"
              />
            </section>

            {/* Branch Cards */}
            <section aria-label="Branch Live Status">
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                  <StoreIcon className="w-4 h-4 text-primary" aria-hidden="true" />
                  Branch Performance
                </h2>
              </div>
              {stores.length === 0 ? (
                <div className="bg-white border border-border rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-muted text-muted-foreground flex items-center justify-center shrink-0">
                      <StoreIcon className="w-4 h-4" aria-hidden="true" />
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
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      Open Super-Admin
                    </Link>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
                        <div
                          key={store.id}
                          className="bg-white border border-border rounded-xl p-4 transition-shadow duration-200 hover:shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-2 mb-3">
                            <div>
                              <h3 className="text-sm font-bold text-foreground">
                                {store.name}
                              </h3>
                              <p className="text-xs font-mono text-muted-foreground">
                                {store.store_code}
                              </p>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${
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
                          </div>

                          <div className="grid grid-cols-3 gap-2 border-t border-border pt-3">
                            <div>
                              <div className="text-[11px] text-muted-foreground">
                                Net Sales
                              </div>
                              <div className="text-sm font-bold font-mono tabular-nums text-foreground">
                                {formatPHP(storeNet)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[11px] text-muted-foreground">
                                Orders
                              </div>
                              <div className="text-sm font-bold font-mono tabular-nums text-foreground">
                                {storeOrders}
                              </div>
                            </div>
                            <div>
                              <div className="text-[11px] text-muted-foreground">
                                Voids
                              </div>
                              <div
                                className={`text-sm font-bold font-mono tabular-nums ${
                                  storeVoids > 0 ? "text-destructive" : "text-foreground"
                                }`}
                              >
                                {storeVoids}
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                            <span>Synced {formatRelativeTime(hb?.last_seen_at)}</span>
                            <span className="font-mono">
                              {latestZ != null ? `Z#${latestZ}` : "No Z-Read"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </section>

            {/* Payment Breakdown & Top Items */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-border rounded-xl p-4">
                <h2 className="text-sm font-bold text-foreground mb-3 flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-primary" aria-hidden="true" />
                  Payment Breakdown
                </h2>
                {totals.paymentEntries.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4">
                    No settled transactions in this date range.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {totals.paymentEntries.map(([method, data]) => {
                      const pct =
                        totals.netSales > 0
                          ? Math.min(100, (data.amount / totals.netSales) * 100)
                          : 0;
                      return (
                        <div key={method}>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-medium uppercase text-foreground">
                              {method} ({data.count})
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
                <h2 className="text-sm font-bold text-foreground mb-3">
                  Top 10 Selling Items
                </h2>
                {totals.topItems.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4">
                    No item sales recorded in this date range.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border text-left text-muted-foreground">
                          <th className="py-1.5 font-medium">Item</th>
                          <th className="py-1.5 font-medium text-right">Qty</th>
                          <th className="py-1.5 font-medium text-right">Revenue</th>
                        </tr>
                      </thead>
                      <tbody>
                        {totals.topItems.map((item) => (
                          <tr
                            key={item.name}
                            className="border-b border-slate-100 last:border-0 hover:bg-muted/40"
                          >
                            <td className="py-1.5 font-medium text-foreground">
                              {item.name}
                            </td>
                            <td className="py-1.5 text-right font-mono tabular-nums">
                              {item.qty}
                            </td>
                            <td className="py-1.5 text-right font-mono font-semibold tabular-nums">
                              {formatPHP(item.revenue)}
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
            <h2 className="text-sm font-bold text-foreground mb-3 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-accent" aria-hidden="true" />
              Recent Voids, Refunds &amp; Audit Events
            </h2>
            {filteredAudits.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6">
                No synced audit events yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-left text-muted-foreground">
                      <th className="py-2 font-medium">Time</th>
                      <th className="py-2 font-medium">Branch</th>
                      <th className="py-2 font-medium">Event</th>
                      <th className="py-2 font-medium">Order #</th>
                      <th className="py-2 font-medium">Actor</th>
                      <th className="py-2 font-medium">Reason</th>
                      <th className="py-2 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAudits.map((log) => (
                      <tr
                        key={log.id}
                        className="border-b border-slate-100 last:border-0 hover:bg-muted/40"
                      >
                        <td className="py-2 font-mono whitespace-nowrap">
                          {new Date(log.occurred_at).toLocaleString()}
                        </td>
                        <td className="py-2 font-medium">
                          {storeById.get(log.store_id)?.name || log.store_id}
                        </td>
                        <td className="py-2 uppercase font-semibold text-destructive">
                          {log.event_type}
                        </td>
                        <td className="py-2 font-mono">{log.order_no || "-"}</td>
                        <td className="py-2">{log.actor_name || "-"}</td>
                        <td className="py-2 text-muted-foreground">{log.reason || "-"}</td>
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
            <h2 className="text-sm font-bold text-foreground mb-3">
              Z-Reading &amp; Daily Closing History
            </h2>
            {filteredSummaries.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6">
                No daily summaries found for the selected range.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-left text-muted-foreground">
                      <th className="py-2 font-medium">Business Date</th>
                      <th className="py-2 font-medium">Branch</th>
                      <th className="py-2 font-medium text-right">Z-Counter</th>
                      <th className="py-2 font-medium text-right">NGRT</th>
                      <th className="py-2 font-medium text-right">Net Sales</th>
                      <th className="py-2 font-medium text-right">VAT</th>
                      <th className="py-2 font-medium text-right">Last Z-Read</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSummaries.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-slate-100 last:border-0 hover:bg-muted/40"
                      >
                        <td className="py-2 font-mono">{row.business_date}</td>
                        <td className="py-2 font-medium">
                          {storeById.get(row.store_id)?.name || row.store_name}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {row.latest_z_counter ?? "-"}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {row.latest_ngrt != null ? formatPHP(row.latest_ngrt) : "-"}
                        </td>
                        <td className="py-2 text-right font-mono font-semibold tabular-nums">
                          {formatPHP(row.net_sales)}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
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
  );
}

function KpiCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub: string;
  accent?: "primary" | "danger";
}) {
  return (
    <div className="bg-white border border-border rounded-xl p-3.5">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div
        className={`mt-1 text-lg font-bold font-mono tabular-nums ${
          accent === "danger"
            ? "text-destructive"
            : accent === "primary"
            ? "text-primary"
            : "text-foreground"
        }`}
      >
        {value}
      </div>
      <div className="mt-0.5 text-[11px] text-muted-foreground truncate">{sub}</div>
    </div>
  );
}
