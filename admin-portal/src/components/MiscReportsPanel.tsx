"use client";

import { useState } from "react";
import {
  Ban,
  BookOpen,
  Box,
  Download,
  FileSpreadsheet,
  FileText,
  LineChart,
  ReceiptText,
  Search,
  Undo2,
} from "lucide-react";
import { Panel } from "@/components/PortalUi";
import {
  exportBirSalesSummaryXlsx,
  exportCancelledOrdersReportXlsx,
  exportDailySalesReportXlsx,
  exportEJournalTxt,
  exportItemSalesReportXlsx,
  exportSalesBookXlsx,
  exportVoidRefundReportXlsx,
  type CategoryMixRow,
  type ProductMixRow,
  type SalesBookKey,
} from "@/lib/reportExports";
import type {
  DailySummary,
  Store,
  SyncedAuditLog,
  SyncedOrder,
} from "@/lib/types";

interface MiscReportsPanelProps {
  summaries: DailySummary[];
  orders: SyncedOrder[];
  audits: SyncedAuditLog[];
  productMix: ProductMixRow[];
  categoryMix: CategoryMixRow[];
  storeById: Map<string, Store>;
  from: string;
  to: string;
  period: string;
  branchLabel: string;
}

const SALES_BOOKS: Array<{
  key: SalesBookKey;
  title: string;
  sub: string;
  group: "BIR Statutory" | "Regular" | "OTH";
}> = [
  {
    key: "senior",
    title: "Senior Citizen Sales Book",
    sub: "SC BIR discount sales book",
    group: "BIR Statutory",
  },
  {
    key: "pwd",
    title: "PWD Sales Book",
    sub: "Persons with Disability sales book",
    group: "BIR Statutory",
  },
  {
    key: "mov",
    title: "Medal of Valor (MOV) Sales Book",
    sub: "MOV BIR discount sales book",
    group: "BIR Statutory",
  },
  {
    key: "athlete",
    title: "NAAC / Athletes & Coaches",
    sub: "National athletes & coaches sales book",
    group: "BIR Statutory",
  },
  {
    key: "solo_parent",
    title: "Solo Parent Sales Book",
    sub: "Solo parent BIR discount sales book",
    group: "BIR Statutory",
  },
  {
    key: "regular",
    title: "Regular Discount Sales Book",
    sub: "Regular & promo discount sales book",
    group: "Regular",
  },
  {
    key: "oth",
    title: "OTH Discount Sales Book",
    sub: "On The House discount sales book",
    group: "OTH",
  },
];

export function MiscReportsPanel({
  summaries,
  orders,
  audits,
  productMix,
  categoryMix,
  storeById,
  from,
  to,
  period,
  branchLabel,
}: MiscReportsPanelProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"all" | "operations" | "compliance">(
    "all",
  );

  const q = search.trim().toLowerCase();

  const reportCards = [
    {
      key: "daily_sales",
      category: "operations" as const,
      title: "Daily Sales Report",
      sub: "Sales, tender breakdown & transactions",
      format: ".xlsx",
      icon: LineChart,
      onDownload: () =>
        exportDailySalesReportXlsx(summaries, orders, storeById, from, to),
    },
    {
      key: "item_sales",
      category: "operations" as const,
      title: "Item Sales Report",
      sub: "Product mix (Qty vs Peso) & category mix",
      format: ".xlsx",
      icon: Box,
      onDownload: () =>
        exportItemSalesReportXlsx(productMix, categoryMix, from, to),
    },
    {
      key: "void_refund",
      category: "operations" as const,
      title: "Void / Refund Report",
      sub: "Void & refund audit and order records",
      format: ".xlsx",
      icon: Undo2,
      onDownload: () =>
        exportVoidRefundReportXlsx(audits, orders, storeById, from, to),
    },
    {
      key: "cancelled_orders",
      category: "operations" as const,
      title: "Cancelled Orders",
      sub: "Cancelled order records",
      format: ".xlsx",
      icon: Ban,
      onDownload: () =>
        exportCancelledOrdersReportXlsx(orders, storeById, from, to),
    },
    {
      key: "ejournal",
      category: "compliance" as const,
      title: "E-Journal",
      sub: "Receipt digital log & Z-reading text",
      format: ".txt",
      icon: FileText,
      onDownload: () =>
        exportEJournalTxt(orders, audits, summaries, storeById, from, to),
    },
    {
      key: "bir_summary",
      category: "compliance" as const,
      title: "BIR Sales Summary",
      sub: "Tax, VAT, exempt & NGRT summary",
      format: ".xlsx",
      icon: ReceiptText,
      onDownload: () =>
        exportBirSalesSummaryXlsx(summaries, orders, storeById, from, to),
    },
  ].filter(
    (c) =>
      (category === "all" || c.category === category) &&
      (!q ||
        c.title.toLowerCase().includes(q) ||
        c.sub.toLowerCase().includes(q)),
  );

  const visibleBooks = SALES_BOOKS.filter(
    (b) =>
      (category === "all" || category === "compliance") &&
      (!q ||
        b.title.toLowerCase().includes(q) ||
        b.sub.toLowerCase().includes(q) ||
        b.group.toLowerCase().includes(q)),
  );

  return (
    <div className="misc-reports-stack">
      <Panel
        title="Downloadable Reports"
        icon={FileSpreadsheet}
        description={`Export POS & BIR reports for ${branchLabel} · ${period} (Daily Cash Report excluded)`}
        action={
          <div className="mix-panel-actions">
            <div
              className="mix-sort-switch"
              role="group"
              aria-label="Filter report categories"
            >
              <button
                type="button"
                aria-pressed={category === "all"}
                onClick={() => setCategory("all")}
              >
                All
              </button>
              <button
                type="button"
                aria-pressed={category === "operations"}
                onClick={() => setCategory("operations")}
              >
                Sales & Ops
              </button>
              <button
                type="button"
                aria-pressed={category === "compliance"}
                onClick={() => setCategory("compliance")}
              >
                Compliance & BIR
              </button>
            </div>
            <label className="mix-search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                placeholder="Filter reports..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          </div>
        }
      >
        <div className="misc-cloud-grid">
          {reportCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.key}
                className={`misc-cloud-card misc-cat-${card.category}`}
              >
                <div className="misc-cloud-card-head">
                  <span className="misc-cloud-icon">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div className="misc-cloud-copy">
                    <h3>{card.title}</h3>
                    <p>{card.sub}</p>
                  </div>
                </div>
                <div className="misc-cloud-card-foot">
                  <span className="misc-format-badge">{card.format}</span>
                  <button
                    type="button"
                    className="button primary misc-dl-btn"
                    onClick={card.onDownload}
                  >
                    <Download size={14} aria-hidden="true" />
                    Download
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {visibleBooks.length > 0 && (
        <Panel
          title="BIR Sales Book Reports"
          icon={BookOpen}
          description={`Official BIR discount sales books (.xlsx) for ${branchLabel} · ${period}`}
        >
          <div className="misc-cloud-grid">
            {visibleBooks.map((book) => (
              <div key={book.key} className="misc-cloud-card misc-cat-book">
                <div className="misc-cloud-card-head">
                  <span className="misc-cloud-icon">
                    <BookOpen size={18} aria-hidden="true" />
                  </span>
                  <div className="misc-cloud-copy">
                    <h3>{book.title}</h3>
                    <p>{book.sub}</p>
                  </div>
                </div>
                <div className="misc-cloud-card-foot">
                  <span className="misc-format-badge">{book.group} · .xlsx</span>
                  <button
                    type="button"
                    className="button misc-dl-btn"
                    onClick={() =>
                      exportSalesBookXlsx(
                        book.key,
                        orders,
                        storeById,
                        from,
                        to,
                      )
                    }
                  >
                    <Download size={14} aria-hidden="true" />
                    Export
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
