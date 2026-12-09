"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  CreditCard,
  Eye,
  House,
  Layers3,
  Minus,
  CalendarDays,
  Download,
  FileSpreadsheet,
  FolderDown,
  RefreshCw,
  ShoppingBag,
  Star,
  Store as StoreIcon,
  Tag,
  TrendingUp,
  Users,
  Wifi,
  type LucideIcon,
} from "lucide-react";
import {
  EmptyState,
  Panel,
  PortalFrame,
  Status,
  Table,
  useReportingClock,
} from "@/components/PortalUi";
import { SalesChart, Breakdown, Rankings } from "@/components/DashboardPanels";
import { BranchRegister } from "@/components/BranchRegister";
import { ZReadingModal } from "@/components/ZReadingModal";
import { CategoryMixPanel, ProductMixPanel } from "@/components/MixPanels";
import { MiscReportsPanel } from "@/components/MiscReportsPanel";
import { ActivityLogsPanel } from "@/components/ActivityLogsPanel";
import { createClient } from "@/lib/supabase/client";
import {
  formatPHP,
  formatBusinessDate,
  formatManilaTime,
  formatRelativeTime,
  getManilaDateString,
  getStoreSyncStatus,
} from "@/lib/format";
import type { CategoryMixRow, ProductMixRow } from "@/lib/reportExports";
import type {
  DailySummary,
  Organization,
  Store,
  StoreHeartbeat,
  SyncedActivityLog,
  SyncedAuditLog,
  SyncedOrder,
} from "@/lib/types";

interface DashboardShellProps {
  userEmail: string;
  isSuperAdmin?: boolean;
  organization: Organization | null;
  stores: Store[];
  heartbeats: StoreHeartbeat[];
  initialSummaries: DailySummary[];
  initialAudits: SyncedAuditLog[];
  initialOrders: SyncedOrder[];
  initialActivityLogs: SyncedActivityLog[];
  initialFrom: string;
  initialTo: string;
  initialHistoryStart: string;
  initialLoadError?: string;
  snapshotAt: number;
}

type TabKey =
  | "overview"
  | "branches"
  | "zreadings"
  | "sales"
  | "items"
  | "crew"
  | "payments"
  | "reports"
  | "activity";
type PresetKey = "today" | "yesterday" | "7d" | "30d" | "custom";

function shiftDate(dateStr: string, deltaDays: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function calcTrendPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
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
  initialOrders,
  initialActivityLogs,
  initialFrom,
  initialTo,
  initialHistoryStart,
  initialLoadError,
  snapshotAt,
}: DashboardShellProps) {
  const router = useRouter();
  const now = useReportingClock(snapshotAt);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [activePreset, setActivePreset] = useState<PresetKey>(
    initialFrom === initialTo ? "today" : "30d",
  );
  const [selectedStoreId, setSelectedStoreId] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState<string>(initialFrom);
  const [dateTo, setDateTo] = useState<string>(initialTo);
  const [summaries, setSummaries] = useState<DailySummary[]>(initialSummaries);
  const [heartbeats, setHeartbeats] =
    useState<StoreHeartbeat[]>(initialHeartbeats);
  const [audits, setAudits] = useState<SyncedAuditLog[]>(initialAudits);
  const [orders, setOrders] = useState<SyncedOrder[]>(initialOrders);
  const [activityLogs, setActivityLogs] =
    useState<SyncedActivityLog[]>(initialActivityLogs);
  const [selectedZRow, setSelectedZRow] = useState<DailySummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(initialLoadError || "");
  const [historyStart, setHistoryStart] = useState(initialHistoryStart);
  const [historyEnd, setHistoryEnd] = useState(initialTo);
  const [draftFrom, setDraftFrom] = useState(initialFrom);
  const [draftTo, setDraftTo] = useState(initialTo);
  const [dateError, setDateError] = useState("");
  const [inspectedDay, setInspectedDay] = useState<string | null>(null);
  const [shortTrend, setShortTrend] = useState(false);
  const [issuesOnly, setIssuesOnly] = useState(false);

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
      (s) => selectedStoreId === "all" || s.store_id === selectedStoreId,
    );
  }, [summaries, selectedStoreId]);

  const filteredSummaries = useMemo(() => {
    return storeFilteredSummaries.filter(
      (s) => s.business_date >= dateFrom && s.business_date <= dateTo,
    );
  }, [storeFilteredSummaries, dateFrom, dateTo]);

  const previousPeriodSummaries = useMemo(() => {
    const startMs = new Date(`${dateFrom}T00:00:00Z`).getTime();
    const endMs = new Date(`${dateTo}T00:00:00Z`).getTime();
    const spanDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
    const prevTo = shiftDate(dateFrom, -1);
    const prevFrom = shiftDate(prevTo, -(spanDays - 1));
    return storeFilteredSummaries.filter(
      (s) => s.business_date >= prevFrom && s.business_date <= prevTo,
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
      (a) => selectedStoreId === "all" || a.store_id === selectedStoreId,
    );
  }, [audits, selectedStoreId]);

  const filteredOrders = useMemo(() => {
    return orders.filter(
      (o) =>
        (selectedStoreId === "all" || o.store_id === selectedStoreId) &&
        o.business_date >= dateFrom &&
        o.business_date <= dateTo,
    );
  }, [orders, selectedStoreId, dateFrom, dateTo]);

  const filteredActivityLogs = useMemo(() => {
    return activityLogs.filter(
      (l) => selectedStoreId === "all" || l.store_id === selectedStoreId,
    );
  }, [activityLogs, selectedStoreId]);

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
    const topItemsMap = new Map<
      string,
      { name: string; qty: number; revenue: number }
    >();
    const productMixMap = new Map<
      string,
      { name: string; category: string; qty: number; revenue: number }
    >();
    const categoryMixMap = new Map<
      string,
      { category: string; qty: number; revenue: number }
    >();
    const crewMap = new Map<
      string,
      { name: string; orders: number; net_sales: number }
    >();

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
        const cur = topItemsMap.get(key) || {
          name: item.name,
          qty: 0,
          revenue: 0,
        };
        cur.qty += Number(item.qty || 0);
        cur.revenue += Number(item.revenue || 0);
        topItemsMap.set(key, cur);
      }

      const pmSource =
        row.product_mix && row.product_mix.length > 0
          ? row.product_mix
          : (row.top_items || []).map((t) => ({
              name: t.name,
              category: "General",
              qty: t.qty,
              revenue: t.revenue,
            }));
      for (const item of pmSource) {
        const cat = (item.category || "General").trim() || "General";
        const key = `${(item.name || "").trim().toLowerCase()}::${cat.toLowerCase()}`;
        if (!item.name) continue;
        const cur = productMixMap.get(key) || {
          name: item.name,
          category: cat,
          qty: 0,
          revenue: 0,
        };
        cur.qty += Number(item.qty || 0);
        cur.revenue += Number(item.revenue || 0);
        productMixMap.set(key, cur);

        if (!row.category_mix || row.category_mix.length === 0) {
          const catKey = cat.toLowerCase();
          const cCur = categoryMixMap.get(catKey) || {
            category: cat,
            qty: 0,
            revenue: 0,
          };
          cCur.qty += Number(item.qty || 0);
          cCur.revenue += Number(item.revenue || 0);
          categoryMixMap.set(catKey, cCur);
        }
      }

      for (const catRow of row.category_mix || []) {
        const cat = (catRow.category || "General").trim() || "General";
        const catKey = cat.toLowerCase();
        const cCur = categoryMixMap.get(catKey) || {
          category: cat,
          qty: 0,
          revenue: 0,
        };
        cCur.qty += Number(catRow.qty || 0);
        cCur.revenue += Number(catRow.revenue || 0);
        categoryMixMap.set(catKey, cCur);
      }

      for (const crew of row.crew_performance || []) {
        const key = (crew.name || "").trim().toLowerCase();
        if (!key) continue;
        const cur = crewMap.get(key) || {
          name: crew.name,
          orders: 0,
          net_sales: 0,
        };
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

    const pmRaw = Array.from(productMixMap.values()).sort(
      (a, b) => b.revenue - a.revenue,
    );
    const totalPmQty = pmRaw.reduce((s, r) => s + r.qty, 0);
    const totalPmRev = pmRaw.reduce((s, r) => s + r.revenue, 0);
    const productMix: ProductMixRow[] = pmRaw.map((r) => ({
      ...r,
      qtyPct: totalPmQty > 0 ? (r.qty / totalPmQty) * 100 : 0,
      pesoPct: totalPmRev > 0 ? (r.revenue / totalPmRev) * 100 : 0,
    }));

    const cmRaw = Array.from(categoryMixMap.values()).sort(
      (a, b) => b.revenue - a.revenue,
    );
    const totalCmQty = cmRaw.reduce((s, r) => s + r.qty, 0);
    const totalCmRev = cmRaw.reduce((s, r) => s + r.revenue, 0);
    const categoryMix: CategoryMixRow[] = cmRaw.map((r) => ({
      ...r,
      qtyPct: totalCmQty > 0 ? (r.qty / totalCmQty) * 100 : 0,
      pesoPct: totalCmRev > 0 ? (r.revenue / totalCmRev) * 100 : 0,
    }));

    const topCrew = Array.from(crewMap.values())
      .sort((a, b) => b.net_sales - a.net_sales)
      .slice(0, 10);

    const paymentEntries = Object.entries(payments).sort(
      (a, b) => b[1].amount - a[1].amount,
    );
    const orderTypeEntries = Object.entries(orderTypes).sort(
      (a, b) => b[1].amount - a[1].amount,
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
      productMix,
      categoryMix,
      topCrew,
    };
  }, [filteredSummaries, previousPeriodSummaries]);

  async function refreshData(fromVal = dateFrom, toVal = dateTo) {
    setLoading(true);
    try {
      const today = getManilaDateString(0);
      const span =
        Math.round((Date.parse(toVal) - Date.parse(fromVal)) / 86400000) + 1;
      const queryStart = [
        initialHistoryStart,
        shiftDate(fromVal, -Math.max(span, 6)),
      ].sort()[0];
      const queryEnd = toVal > today ? toVal : today;

      const supabase = createClient();
      const [sumRes, hbRes, auditRes, ordersRes, activityRes] = await Promise.all([
        supabase
          .from("daily_summaries")
          .select("*")
          .gte("business_date", queryStart)
          .lte("business_date", queryEnd)
          .order("business_date", { ascending: false }),
        supabase.from("store_heartbeats").select("*"),
        supabase
          .from("synced_audit_logs")
          .select("*")
          .order("occurred_at", { ascending: false })
          .limit(500),
        supabase
          .from("synced_orders")
          .select("*")
          .gte("business_date", queryStart)
          .lte("business_date", queryEnd)
          .order("ordered_at", { ascending: false })
          .limit(2000),
        supabase
          .from("synced_activity_logs")
          .select("*")
          .order("occurred_at", { ascending: false })
          .limit(500),
      ]);

      if (sumRes.data) {
        setSummaries(sumRes.data as DailySummary[]);
        setHistoryStart(queryStart);
        setHistoryEnd(queryEnd);
      }
      if (hbRes.data) setHeartbeats(hbRes.data as StoreHeartbeat[]);
      if (auditRes.data) setAudits(auditRes.data as SyncedAuditLog[]);
      if (ordersRes.data) setOrders(ordersRes.data as SyncedOrder[]);
      if (activityRes.data)
        setActivityLogs(activityRes.data as SyncedActivityLog[]);
      setLoadError(
        sumRes.error || hbRes.error || auditRes.error
          ? "Some data could not be refreshed. Try refreshing again."
          : "",
      );
      return !sumRes.error;
    } catch {
      setLoadError(
        "Could not refresh the dashboard. Check your connection and try again.",
      );
      return false;
    } finally {
      setLoading(false);
    }
  }

  async function applyRange(preset: PresetKey, from: string, to: string) {
    if (!from || !to || from > to) {
      setDateError("Choose a start date on or before the end date.");
      return false;
    }
    setDateError("");
    const span = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
    if (shiftDate(from, -Math.max(span, 6)) < historyStart || to > historyEnd) {
      if (!(await refreshData(from, to))) return false;
    }
    setActivePreset(preset);
    setDateFrom(from);
    setDateTo(to);
    setDraftFrom(from);
    setDraftTo(to);
    setInspectedDay(null);
    setShortTrend(false);
    return true;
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
      const storeName =
        storeById.get(s.store_id)?.name || s.store_name || s.store_id;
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
        ].join(","),
      );
    }
    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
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

  const navItems = [
    {
      key: "overview",
      label: "POS Dashboard",
      icon: House,
      title: "POS Dashboard",
      description: `Sales performance and operations overview${organization?.name ? ` for ${organization.name}` : ""}`,
    },
    {
      key: "branches",
      label: "Branches",
      icon: StoreIcon,
      title: "Branches",
      description:
        "Review branch performance and see which stores need attention.",
    },
    {
      key: "zreadings",
      label: "Z-Readings",
      icon: FileSpreadsheet,
      title: "Z-readings",
      description: "Review daily closing totals, Z-counters, and Z-reading output by branch.",
    },
    {
      key: "sales",
      label: "Sales Reports",
      icon: BarChart3,
      title: "Sales Reports",
      description: "Review sales trends and order channels.",
      group: "reports",
    },
    {
      key: "items",
      label: "Items & Mix",
      icon: Boxes,
      title: "Category & Product Mix",
      description: "Review category mix and product mix (Qty vs Peso).",
      group: "reports",
    },
    {
      key: "crew",
      label: "Crew Performance",
      icon: Users,
      title: "Crew Performance",
      description: "Review settled orders and net sales by crew member.",
      group: "reports",
    },
    {
      key: "payments",
      label: "Payments",
      icon: CreditCard,
      title: "Payments",
      description: "Review totals by payment method.",
      group: "reports",
    },
    {
      key: "reports",
      label: "Misc Reports",
      icon: FolderDown,
      title: "Downloadable Reports",
      description: "Export POS and BIR compliance reports (Excel & E-Journal).",
      group: "reports",
    },
    {
      key: "activity",
      label: "Activity Logs",
      icon: Activity,
      title: "Activity Logs",
      description: "Track synced system activities, user actions, and export to Excel.",
      group: "reports",
    },
  ] as const;
  const page = navItems.find(({ key }) => key === activeTab)!;
  const scopedStores = stores.filter(
    (store) => selectedStoreId === "all" || store.id === selectedStoreId,
  );
  const salesByStore = new Map<
    string,
    { net: number; orders: number; voids: number; z: number | null }
  >();
  for (const row of filteredSummaries) {
    const sales = salesByStore.get(row.store_id) ?? {
      net: 0,
      orders: 0,
      voids: 0,
      z: null,
    };
    sales.net += Number(row.net_sales || 0);
    sales.orders += Number(row.settled_orders || 0);
    sales.voids += Number(row.void_count || 0);
    sales.z ??= row.latest_z_counter;
    salesByStore.set(row.store_id, sales);
  }
  const syncPriority = { bad: 0, warning: 1, good: 2, neutral: 3 };
  const branches = scopedStores
    .map((store) => {
      const heartbeat = heartbeatByStore.get(store.id);
      return {
        store,
        heartbeat,
        ...getStoreSyncStatus(store.is_active, heartbeat, now),
      };
    })
    .sort((a, b) => syncPriority[a.tone] - syncPriority[b.tone]);
  const onlineCount = branches.filter(({ online }) => online).length;
  const exceptions = branches.filter(
    ({ tone }) => tone === "warning" || tone === "bad",
  );
  const needsAttention = exceptions.length;
  const branchList = issuesOnly ? exceptions : branches;
  const showDates = true;
  const datePresets = [
    { key: "today", label: "Today", days: 0 },
    { key: "yesterday", label: "Yesterday", days: 1 },
    { key: "7d", label: "7D", days: 6 },
    { key: "30d", label: "30D", days: 29 },
  ] as const;
  const chartBase = dateFrom === dateTo ? shiftDate(dateFrom, -6) : dateFrom;
  const recentStart = shiftDate(dateTo, -6);
  const chartStart =
    shortTrend && recentStart > chartBase ? recentStart : chartBase;
  const dailyNet = new Map<string, number>();
  for (const row of storeFilteredSummaries) {
    if (row.business_date >= chartStart && row.business_date <= dateTo) {
      dailyNet.set(
        row.business_date,
        (dailyNet.get(row.business_date) ?? 0) + Number(row.net_sales || 0),
      );
    }
  }
  const chartValues = [...dailyNet].sort(([a], [b]) => a.localeCompare(b));
  const registerSales = new Map<string, { net: number; orders: number }>();
  if (inspectedDay) {
    for (const row of storeFilteredSummaries) {
      if (row.business_date !== inspectedDay) continue;
      const sales = registerSales.get(row.store_id) ?? { net: 0, orders: 0 };
      sales.net += Number(row.net_sales || 0);
      sales.orders += Number(row.settled_orders || 0);
      registerSales.set(row.store_id, sales);
    }
  }
  const period =
    dateFrom === dateTo
      ? formatBusinessDate(dateTo, true)
      : `${formatBusinessDate(dateFrom, dateFrom.slice(0, 4) !== dateTo.slice(0, 4))} – ${formatBusinessDate(dateTo, true)}`;

  function selectBranch(id: string) {
    setSelectedStoreId(id);
    setIssuesOnly(false);
    goToBranches();
  }

  function goToBranches() {
    openTab("branches");
  }

  function openTab(key: TabKey) {
    setActiveTab(key);
    requestAnimationFrame(() =>
      document.getElementById("portal-title")?.focus(),
    );
  }

  return (
    <PortalFrame
      workspace={organization?.name || "Owner workspace"}
      email={userEmail}
      title={page.title}
      description={page.description}
      items={navItems}
      active={activeTab}
      onNavigate={(key) => openTab(key as TabKey)}
      onSignOut={() => void handleSignOut()}
      switchTo={
        isSuperAdmin
          ? { href: "/super-admin", label: "Admin console" }
          : undefined
      }
      sidebar
      actions={
        <>
          <div className="filter-bar">
            <label className="branch-picker">
              <span>Branch</span>
              <select
                value={selectedStoreId}
                onChange={(event) => setSelectedStoreId(event.target.value)}
              >
                <option value="all">All Branches ({stores.length})</option>
                {stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name}
                  </option>
                ))}
              </select>
            </label>
            {showDates && (
              <>
                <div
                  className="date-presets"
                  role="group"
                  aria-label="Sales date range"
                >
                  {datePresets.map(({ key, label, days }) => (
                    <button
                      key={key}
                      type="button"
                      disabled={loading}
                      aria-pressed={activePreset === key}
                      onClick={() =>
                        void applyRange(
                          key,
                          getManilaDateString(-days),
                          getManilaDateString(key === "yesterday" ? -1 : 0),
                        )
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <details className="date-disclosure">
                  <summary aria-label={`Custom reporting dates, ${period}`}>
                    <CalendarDays size={17} aria-hidden="true" />
                    {period}
                  </summary>
                  <form
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const details = event.currentTarget.closest("details");
                      if (
                        details &&
                        (await applyRange("custom", draftFrom, draftTo))
                      ) {
                        details.open = false;
                        details.querySelector("summary")?.focus();
                      }
                    }}
                  >
                    <label className="field">
                      Start date
                      <input
                        type="date"
                        required
                        value={draftFrom}
                        onChange={(event) => setDraftFrom(event.target.value)}
                      />
                    </label>
                    <label className="field">
                      End date
                      <input
                        type="date"
                        required
                        min={draftFrom || undefined}
                        value={draftTo}
                        onChange={(event) => setDraftTo(event.target.value)}
                      />
                    </label>
                    {dateError && (
                      <p role="alert" className="form-error">
                        {dateError}
                      </p>
                    )}
                    <button
                      type="submit"
                      className="button primary"
                      disabled={loading}
                    >
                      Apply dates
                    </button>
                  </form>
                </details>
              </>
            )}
          </div>
          <button
            type="button"
            className="button"
            disabled={loading}
            onClick={() => void refreshData()}
          >
            <RefreshCw
              size={16}
              className={loading ? "spinning" : ""}
              aria-hidden="true"
            />
            {loading ? "Refreshing…" : "Refresh"}
          </button>
          {showDates && (
            <button
              type="button"
              className="button primary"
              disabled={loading || filteredSummaries.length === 0}
              onClick={exportCsv}
            >
              <Download size={16} aria-hidden="true" />
              Export CSV
            </button>
          )}
        </>
      }
    >
      {loadError && (
        <div role="alert" className="notice error">
          <AlertCircle size={18} aria-hidden="true" />
          {loadError}
        </div>
      )}

      {(activeTab === "overview" || activeTab === "sales") && (
        <>
          <section className="owner-metrics" aria-label="Sales totals">
            <Metric
              label="Gross sales"
              icon={BarChart3}
              value={formatPHP(totals.grossSales)}
              detail={`VAT: ${formatPHP(totals.vatAmount)}`}
              trend={totals.grossTrend}
            />
            <Metric
              label="Net sales"
              icon={Layers3}
              value={formatPHP(totals.netSales)}
              detail={`Avg ticket: ${formatPHP(totals.avgTicket)}`}
              trend={totals.netTrend}
              featured
            />
            <Metric
              label="Orders"
              icon={ShoppingBag}
              value={totals.settledOrders.toLocaleString("en-PH")}
              detail={`${onlineCount}/${branches.length} branches online`}
              trend={totals.ordersTrend}
            />
            <Metric
              label="Discounts & voids"
              icon={Tag}
              value={formatPHP(totals.discountAmount)}
              detail={`Voids: ${totals.voidCount} (${formatPHP(totals.voidAmount)})`}
              trend={totals.discountTrend}
              neutralTrend
            />
          </section>

          <section className="owner-periods" aria-label="Calendar totals">
            {[
              { label: "Month to date", data: mtdYtd.mtd },
              { label: "Year to date", data: mtdYtd.ytd },
            ].map(({ label, data }) => (
              <div className="owner-period" key={label}>
                <h2>
                  <CalendarDays size={16} aria-hidden="true" />
                  {label}
                </h2>
                <div className="owner-period-body">
                  <div>
                    <ReportValue
                      label="Net sales"
                      value={formatPHP(data.net)}
                    />
                    <p>Gross sales {formatPHP(data.gross)}</p>
                  </div>
                  <dl>
                    <div>
                      <dt>Orders</dt>
                      <dd>
                        <ReportValue
                          value={data.orders.toLocaleString("en-PH")}
                        />
                      </dd>
                    </div>
                    <div>
                      <dt>Discounts</dt>
                      <dd>
                        <ReportValue value={formatPHP(data.discounts)} />
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            ))}
          </section>

          <div className="owner-chart-row">
            <Panel
              title="Daily net sales"
              icon={TrendingUp}
              className="owner-trend"
              action={
                <select
                  aria-label="Sales trend range"
                  disabled={chartBase >= recentStart}
                  value={shortTrend ? "recent" : "range"}
                  onChange={(event) => {
                    setShortTrend(event.target.value === "recent");
                    setInspectedDay(null);
                  }}
                >
                  <option value="range">
                    {dateFrom === dateTo || chartBase === recentStart
                      ? "Last 7 days"
                      : activePreset === "30d"
                        ? "Last 30 days"
                        : "Selected range"}
                  </option>
                  <option value="recent">Last 7 days of range</option>
                </select>
              }
            >
              <SalesChart
                values={chartValues}
                from={chartStart}
                to={dateTo}
                inspectedDay={inspectedDay}
                onInspect={(date) =>
                  setInspectedDay(date === inspectedDay ? null : date)
                }
              />
              {inspectedDay && (
                <a
                  href="#branch-register-title"
                  className="chart-register-link"
                >
                  View {formatBusinessDate(inspectedDay)} branch sales{" "}
                  <ArrowRight size={14} aria-hidden="true" />
                </a>
              )}
            </Panel>
            <Breakdown
              title="Order Channels"
              icon={Layers3}
              entries={totals.orderTypeEntries}
            />
          </div>
        </>
      )}

      {activeTab === "overview" && (
        <>
          <div className="owner-insights">
            <Breakdown
              title="Payment Breakdown"
              icon={CreditCard}
              entries={totals.paymentEntries}
            />
            <Rankings
              title="Top Selling Items"
              icon={Star}
              nameLabel="Item"
              countLabel="Qty"
              amountLabel="Revenue"
              entries={totals.topItems
                .slice(0, 5)
                .map((item) => [item.name, item.qty, item.revenue])}
              onViewAll={() => openTab("items")}
            />
            <Rankings
              title="Top Performing Crew"
              icon={Users}
              nameLabel="Crew"
              countLabel="Orders"
              amountLabel="Net Sales"
              entries={totals.topCrew
                .slice(0, 5)
                .map((crew) => [crew.name, crew.orders, crew.net_sales])}
              onViewAll={() => openTab("crew")}
            />
          </div>
          <div className="owner-mix-row">
            <CategoryMixPanel rows={totals.categoryMix} compact />
            <ProductMixPanel
              rows={totals.productMix}
              compact
              onViewAll={() => openTab("items")}
            />
          </div>
        </>
      )}

      {activeTab === "items" && (
        <div className="owner-mix-stack">
          <CategoryMixPanel rows={totals.categoryMix} />
          <ProductMixPanel rows={totals.productMix} />
        </div>
      )}
      {activeTab === "crew" && (
        <Rankings
          title="Top Performing Crew"
          icon={Users}
          nameLabel="Crew"
          countLabel="Orders"
          amountLabel="Net Sales"
          entries={totals.topCrew.map((crew) => [
            crew.name,
            crew.orders,
            crew.net_sales,
          ])}
        />
      )}
      {activeTab === "payments" && (
        <Breakdown
          title="Payment Breakdown"
          icon={CreditCard}
          entries={totals.paymentEntries}
        />
      )}

      {(activeTab === "overview" || activeTab === "sales") && (
        <div className="owner-branch-row">
          <BranchRegister
            rows={branches.map(({ store, tone, label }) => {
              const sales = (inspectedDay ? registerSales : salesByStore).get(
                store.id,
              );
              return {
                store,
                tone,
                label,
                net: sales?.net ?? null,
                orders: sales?.orders ?? null,
              };
            })}
            inspectedDay={inspectedDay}
            period={period}
            onOpenBranch={selectBranch}
            onClearDay={() => {
              document
                .querySelector<HTMLButtonElement>(
                  ".chart-column[aria-pressed='true']",
                )
                ?.focus();
              setInspectedDay(null);
            }}
          />

          <section className="sync-desk" aria-labelledby="sync-desk-title">
            <header className="sync-desk-heading">
              <div>
                <h2 id="sync-desk-title">Sync exceptions</h2>
                <p>
                  {onlineCount} of {scopedStores.length} branches online
                </p>
              </div>
              <strong
                className="exception-count"
                data-attention={needsAttention > 0}
              >
                {needsAttention}
                <span className="sr-only"> branches need attention</span>
              </strong>
            </header>
            {exceptions.length > 0 ? (
              <ul className="sync-list">
                {exceptions
                  .slice(0, 4)
                  .map(({ store, heartbeat, pending, label, tone }) => (
                    <li key={store.id}>
                      <button
                        type="button"
                        onClick={() => selectBranch(store.id)}
                      >
                        <span className="sync-row">
                          <strong>{store.name}</strong>
                          <Status tone={tone}>{label}</Status>
                        </span>
                        <small>
                          {label === "Sync pending"
                            ? `${pending.toLocaleString("en-PH")} queued`
                            : label === "Never synced"
                              ? store.store_code
                              : formatRelativeTime(
                                  heartbeat?.last_seen_at,
                                  now,
                                )}
                        </small>
                      </button>
                    </li>
                  ))}
              </ul>
            ) : (
              <EmptyState
                icon={branches.length ? Wifi : StoreIcon}
                title={
                  branches.length
                    ? "No sync exceptions"
                    : "No branches connected"
                }
              >
                {branches.length ? (
                  "No active branches currently need attention."
                ) : isSuperAdmin ? (
                  <Link className="text-button" href="/super-admin">
                    Open admin console{" "}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                ) : (
                  "Branches appear here after your administrator adds them."
                )}
              </EmptyState>
            )}
            {branches.length > 0 && (
              <div className="sync-footer">
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setIssuesOnly(needsAttention > 0);
                    goToBranches();
                  }}
                >
                  {needsAttention > 0
                    ? "View sync issues"
                    : "View branch status"}{" "}
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === "branches" && (
        <Panel
          title="Branch performance"
          description={`${onlineCount} of ${scopedStores.length} online${needsAttention ? ` · ${needsAttention} need attention` : ""}`}
        >
          <div
            className="branch-view-switch"
            role="group"
            aria-label="Filter branch sync status"
          >
            <button
              type="button"
              aria-pressed={!issuesOnly}
              onClick={() => setIssuesOnly(false)}
            >
              All branches
            </button>
            <button
              type="button"
              aria-pressed={issuesOnly}
              onClick={() => setIssuesOnly(true)}
            >
              Needs attention ({needsAttention})
            </button>
          </div>
          {branchList.length ? (
            <Table name="Branch performance and sync health">
              <thead>
                <tr>
                  <th scope="col">Branch</th>
                  <th scope="col">Sync status</th>
                  <th scope="col">Last seen</th>
                  <th scope="col" className="numeric">
                    Queued
                  </th>
                  <th scope="col" className="numeric">
                    Net sales
                  </th>
                  <th scope="col" className="numeric">
                    Orders
                  </th>
                  <th scope="col" className="numeric">
                    Voids
                  </th>
                  <th scope="col" className="numeric">
                    Z-counter
                  </th>
                </tr>
              </thead>
              <tbody>
                {branchList.map(
                  ({ store, heartbeat, pending, label, tone }) => {
                    const sales = salesByStore.get(store.id);
                    return (
                      <tr key={store.id}>
                        <th scope="row">
                          {store.name}
                          <small>{store.store_code}</small>
                        </th>
                        <td>
                          <Status tone={tone}>{label}</Status>
                        </td>
                        <td>
                          {formatRelativeTime(heartbeat?.last_seen_at, now)}
                        </td>
                        <td className="numeric">
                          {heartbeat ? pending.toLocaleString("en-PH") : "–"}
                        </td>
                        <td className="numeric">
                          {formatPHP(sales?.net ?? 0)}
                        </td>
                        <td className="numeric">{sales?.orders ?? 0}</td>
                        <td className="numeric">{sales?.voids ?? 0}</td>
                        <td className="numeric">{sales?.z ?? "–"}</td>
                      </tr>
                    );
                  },
                )}
              </tbody>
            </Table>
          ) : (
            <EmptyState
              icon={issuesOnly ? Wifi : StoreIcon}
              title={
                issuesOnly
                  ? "No branches need attention"
                  : "No branches connected"
              }
            >
              {issuesOnly
                ? "Choose All branches to see the rest of your stores."
                : "Branches appear after they are added to your organization."}
            </EmptyState>
          )}
        </Panel>
      )}

      {activeTab === "reports" && (
        <MiscReportsPanel
          summaries={filteredSummaries}
          orders={filteredOrders}
          audits={filteredAudits}
          productMix={totals.productMix}
          categoryMix={totals.categoryMix}
          storeById={storeById}
          from={dateFrom}
          to={dateTo}
          period={period}
          branchLabel={
            selectedStoreId === "all"
              ? `All Branches (${stores.length})`
              : storeById.get(selectedStoreId)?.name || "Branch"
          }
        />
      )}

      {activeTab === "activity" && (
        <ActivityLogsPanel
          logs={filteredActivityLogs}
          storeById={storeById}
          from={dateFrom}
          to={dateTo}
        />
      )}

      {activeTab === "zreadings" && (
        <Panel
          title="Daily closing history"
          description={
            filteredSummaries.length
              ? `${filteredSummaries.length} daily summaries`
              : undefined
          }
        >
          {filteredSummaries.length ? (
            <Table name="Daily closing history">
              <thead>
                <tr>
                  <th scope="col">Business date</th>
                  <th scope="col">Branch</th>
                  <th scope="col" className="numeric">
                    Z-counter
                  </th>
                  <th scope="col" className="numeric">
                    NGRT
                  </th>
                  <th scope="col" className="numeric">
                    Net sales
                  </th>
                  <th scope="col" className="numeric">
                    VAT
                  </th>
                  <th scope="col">Last Z-read</th>
                  <th scope="col">Output</th>
                </tr>
              </thead>
              <tbody>
                {filteredSummaries.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className="nowrap">
                      <time dateTime={row.business_date}>
                        {formatBusinessDate(row.business_date, true)}
                      </time>
                    </th>
                    <td>
                      {storeById.get(row.store_id)?.name || row.store_name}
                    </td>
                    <td className="numeric">{row.latest_z_counter ?? "–"}</td>
                    <td className="numeric">
                      {row.latest_ngrt == null
                        ? "–"
                        : formatPHP(row.latest_ngrt)}
                    </td>
                    <td className="numeric">{formatPHP(row.net_sales)}</td>
                    <td className="numeric">{formatPHP(row.vat_amount)}</td>
                    <td className="nowrap">
                      {row.latest_z_timestamp
                        ? formatManilaTime(row.latest_z_timestamp)
                        : "–"}
                    </td>
                    <td className="nowrap">
                      <button
                        type="button"
                        className="button zreading-view-btn"
                        onClick={() => setSelectedZRow(row)}
                      >
                        <Eye size={14} aria-hidden="true" />
                        View Z-Reading
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState
              icon={FileSpreadsheet}
              title="No daily summaries for these dates"
            >
              Choose a different date range or branch.
            </EmptyState>
          )}
        </Panel>
      )}
      <ZReadingModal
        row={selectedZRow}
        branchName={
          selectedZRow
            ? storeById.get(selectedZRow.store_id)?.name ||
              selectedZRow.store_name ||
              selectedZRow.store_id
            : ""
        }
        onClose={() => setSelectedZRow(null)}
      />
    </PortalFrame>
  );
}

function Metric({
  label,
  icon: LabelIcon,
  value,
  detail,
  trend,
  featured = false,
  neutralTrend = false,
}: {
  label: string;
  icon: LucideIcon;
  value: string;
  detail?: string;
  trend: number | null;
  featured?: boolean;
  neutralTrend?: boolean;
}) {
  const direction = !trend ? "flat" : trend < 0 ? "down" : "up";
  const Icon =
    direction === "flat"
      ? Minus
      : direction === "down"
        ? ArrowDownRight
        : ArrowUpRight;
  return (
    <div className="owner-metric" data-featured={featured}>
      <h2>
        <LabelIcon size={17} aria-hidden="true" />
        {label}
      </h2>
      <ReportValue value={value} />
      <div className="owner-metric-foot">
        {detail && <p>{detail}</p>}
        {trend !== null && (
          <span
            className="metric-trend"
            data-direction={neutralTrend ? "flat" : direction}
            title="Compared with the previous period"
          >
            <Icon size={14} aria-hidden="true" />
            {trend === 0 ? "0%" : `${trend > 0 ? "+" : ""}${trend.toFixed(1)}%`}
            <span className="sr-only"> vs prior period</span>
          </span>
        )}
      </div>
    </div>
  );
}

function ReportValue({ value, label }: { value: string; label?: string }) {
  return (
    <span className="report-value">
      {label && <span className="sr-only">{label} </span>}
      <strong style={{ "--value-length": value.length } as CSSProperties}>
        {value}
      </strong>
    </span>
  );
}
