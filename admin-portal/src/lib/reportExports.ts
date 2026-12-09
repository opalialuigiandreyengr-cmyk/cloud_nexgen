import * as XLSX from "xlsx";
import type {
  DailySummary,
  Store,
  SyncedActivityLog,
  SyncedAuditLog,
  SyncedOrder,
} from "@/lib/types";
import { formatManilaTime } from "@/lib/format";

export interface ProductMixRow {
  name: string;
  category: string;
  qty: number;
  revenue: number;
  qtyPct: number;
  pesoPct: number;
}

export interface CategoryMixRow {
  category: string;
  qty: number;
  revenue: number;
  qtyPct: number;
  pesoPct: number;
}

function dateSuffix(from: string, to: string): string {
  return from === to ? from : `${from}_to_${to}`;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function writeWorkbook(
  sheets: Array<{ name: string; rows: Array<Record<string, unknown>> }>,
  filename: string,
) {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws = XLSX.utils.json_to_sheet(
      sheet.rows.length > 0 ? sheet.rows : [{ Info: "No records for selected range" }],
    );
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }
  const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  downloadBlob(
    new Blob([out], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    filename,
  );
}

export function exportDailySalesReportXlsx(
  summaries: DailySummary[],
  orders: SyncedOrder[],
  storeById: Map<string, Store>,
  from: string,
  to: string,
) {
  const summaryRows = summaries.map((s) => ({
    "Business Date": s.business_date,
    Branch: storeById.get(s.store_id)?.name || s.store_name || s.store_id,
    "Gross Sales": Number(s.gross_sales || 0),
    "Net Sales": Number(s.net_sales || 0),
    "VAT Amount": Number(s.vat_amount || 0),
    Discounts: Number(s.discount_amount || 0),
    "Settled Orders": Number(s.settled_orders || 0),
    "Void Count": Number(s.void_count || 0),
    "Void Amount": Number(s.void_amount || 0),
    "Latest Z-Counter": s.latest_z_counter ?? "",
  }));

  const paymentTotals: Record<string, { count: number; amount: number }> = {};
  for (const s of summaries) {
    for (const [pm, val] of Object.entries(s.payment_breakdown || {})) {
      const cur = paymentTotals[pm] || { count: 0, amount: 0 };
      cur.count += Number(val?.count || 0);
      cur.amount += Number(val?.amount || 0);
      paymentTotals[pm] = cur;
    }
  }
  const paymentRows = Object.entries(paymentTotals).map(([method, val]) => ({
    "Payment Method": method.toUpperCase(),
    Transactions: val.count,
    Amount: Number(val.amount.toFixed(2)),
  }));

  const settledOrders = orders
    .filter((o) => ["settled", "completed"].includes((o.status || "").toLowerCase()))
    .map((o) => ({
      "Business Date": o.business_date,
      Branch: storeById.get(o.store_id)?.name || o.store_id,
      "Order No": o.order_no,
      "Invoice No": o.invoice_no || "",
      "Order Type": o.order_type,
      "Payment Method": o.payment_method || "",
      "Gross Total": Number(o.gross_total || 0),
      Discounts: Number(o.discount_amount || 0),
      "VAT Amount": Number(o.vat_amount || 0),
      "Net Total": Number(o.net_total || 0),
      Cashier: o.cashier_name || "",
      "Ordered At": formatManilaTime(o.ordered_at),
    }));

  writeWorkbook(
    [
      { name: "Daily Sales Summary", rows: summaryRows },
      { name: "Tender Breakdown", rows: paymentRows },
      { name: "Transactions", rows: settledOrders },
    ],
    `daily_sales_report_${dateSuffix(from, to)}.xlsx`,
  );
}

export function exportItemSalesReportXlsx(
  productMix: ProductMixRow[],
  categoryMix: CategoryMixRow[],
  from: string,
  to: string,
) {
  const itemRows = productMix.map((item, idx) => ({
    Rank: idx + 1,
    "Product Name": item.name,
    Category: item.category,
    "Sold Qty": item.qty,
    "Qty Mix %": Number(item.qtyPct.toFixed(2)),
    "Peso Value": Number(item.revenue.toFixed(2)),
    "Sales Mix %": Number(item.pesoPct.toFixed(2)),
  }));

  const catRows = categoryMix.map((c, idx) => ({
    Rank: idx + 1,
    Category: c.category,
    "Sold Qty": c.qty,
    "Qty Mix %": Number(c.qtyPct.toFixed(2)),
    "Peso Value": Number(c.revenue.toFixed(2)),
    "Sales Mix %": Number(c.pesoPct.toFixed(2)),
  }));

  writeWorkbook(
    [
      { name: "Item Sales (PMIX)", rows: itemRows },
      { name: "Category Mix", rows: catRows },
    ],
    `item_sales_report_${dateSuffix(from, to)}.xlsx`,
  );
}

export function exportVoidRefundReportXlsx(
  audits: SyncedAuditLog[],
  orders: SyncedOrder[],
  storeById: Map<string, Store>,
  from: string,
  to: string,
) {
  const auditRows = audits
    .filter((a) => {
      const d = a.occurred_at.slice(0, 10);
      return d >= from && d <= to;
    })
    .map((a) => ({
      "Date & Time": formatManilaTime(a.occurred_at),
      Branch: storeById.get(a.store_id)?.name || a.store_id,
      "Event Type": a.event_type,
      "Order No": a.order_no || "",
      Actor: a.actor_name || "",
      Reason: a.reason || "",
      Amount: Number(a.amount || 0),
    }));

  const voidedOrderRows = orders
    .filter((o) =>
      ["voided", "refunded"].includes((o.status || "").toLowerCase()),
    )
    .map((o) => ({
      "Business Date": o.business_date,
      Branch: storeById.get(o.store_id)?.name || o.store_id,
      "Order No": o.order_no,
      "Invoice No": o.invoice_no || "",
      Status: o.status,
      "Gross Total": Number(o.gross_total || 0),
      "Net Total": Number(o.net_total || 0),
      Cashier: o.cashier_name || "",
      "Ordered At": formatManilaTime(o.ordered_at),
    }));

  writeWorkbook(
    [
      { name: "Void & Refund Audit", rows: auditRows },
      { name: "Voided & Refunded Orders", rows: voidedOrderRows },
    ],
    `cancelled_void_refund_report_${dateSuffix(from, to)}.xlsx`,
  );
}

export function exportCancelledOrdersReportXlsx(
  orders: SyncedOrder[],
  storeById: Map<string, Store>,
  from: string,
  to: string,
) {
  const rows = orders
    .filter((o) => (o.status || "").toLowerCase() === "cancelled")
    .map((o) => ({
      "Business Date": o.business_date,
      Branch: storeById.get(o.store_id)?.name || o.store_id,
      "Order No": o.order_no,
      "Order Type": o.order_type,
      "Gross Total": Number(o.gross_total || 0),
      Cashier: o.cashier_name || "",
      "Ordered At": formatManilaTime(o.ordered_at),
    }));

  writeWorkbook(
    [{ name: "Cancelled Orders", rows }],
    `cancelled_orders_report_${dateSuffix(from, to)}.xlsx`,
  );
}

export function exportBirSalesSummaryXlsx(
  summaries: DailySummary[],
  orders: SyncedOrder[],
  storeById: Map<string, Store>,
  from: string,
  to: string,
) {
  const rows = summaries.map((s) => {
    const dayOrders = orders.filter(
      (o) =>
        o.store_id === s.store_id &&
        o.business_date === s.business_date &&
        ["settled", "completed"].includes((o.status || "").toLowerCase()),
    );
    const vatableSales = dayOrders.reduce((acc, o) => {
      const vat = Number(o.vat_amount || 0);
      return acc + (vat > 0 ? Number(o.net_total || 0) - vat : 0);
    }, 0);
    const vatExempt = dayOrders.reduce((acc, o) => {
      const vat = Number(o.vat_amount || 0);
      return acc + (vat === 0 ? Number(o.net_total || 0) : 0);
    }, 0);

    return {
      "Business Date": s.business_date,
      Branch: storeById.get(s.store_id)?.name || s.store_name || s.store_id,
      "Z-Counter": s.latest_z_counter ?? "",
      "Present NGRT": s.latest_ngrt ?? "",
      "Gross Sales": Number(s.gross_sales || 0),
      Discounts: Number(s.discount_amount || 0),
      "Voids / Returns": Number(s.void_amount || 0),
      "Net Sales": Number(s.net_sales || 0),
      "VATable Sales": Number(vatableSales.toFixed(2)),
      "VAT Amount (12%)": Number(s.vat_amount || 0),
      "VAT Exempt Sales": Number(vatExempt.toFixed(2)),
      "Zero-Rated Sales": 0,
    };
  });

  writeWorkbook(
    [{ name: "BIR Sales Summary", rows }],
    `bir_sales_summary_${dateSuffix(from, to)}.xlsx`,
  );
}

export type SalesBookKey =
  | "senior"
  | "pwd"
  | "mov"
  | "athlete"
  | "solo_parent"
  | "regular"
  | "oth";

const SALES_BOOK_META: Record<
  SalesBookKey,
  { title: string; matchTerms: string[]; prefix: string }
> = {
  senior: {
    title: "Senior Citizen Sales Book",
    matchTerms: ["senior", "sc"],
    prefix: "senior_citizen_sales_book",
  },
  pwd: {
    title: "PWD Sales Book",
    matchTerms: ["pwd"],
    prefix: "pwd_sales_book",
  },
  mov: {
    title: "Medal of Valor (MOV) Sales Book",
    matchTerms: ["mov", "medal"],
    prefix: "mov_sales_book",
  },
  athlete: {
    title: "NAAC / Athletes & Coaches Sales Book",
    matchTerms: ["athlete", "naac", "coach"],
    prefix: "athlete_coaches_sales_book",
  },
  solo_parent: {
    title: "Solo Parent Sales Book",
    matchTerms: ["solo"],
    prefix: "solo_parent_sales_book",
  },
  regular: {
    title: "Regular Discount Sales Book",
    matchTerms: ["regular"],
    prefix: "regular_discount_sales_book",
  },
  oth: {
    title: "OTH (On The House) Sales Book",
    matchTerms: ["oth", "house"],
    prefix: "oth_discount_sales_book",
  },
};

export function exportSalesBookXlsx(
  bookKey: SalesBookKey,
  orders: SyncedOrder[],
  storeById: Map<string, Store>,
  from: string,
  to: string,
) {
  const meta = SALES_BOOK_META[bookKey];
  const matched = orders.filter((o) => {
    const dt = (o.discount_type || "").toLowerCase();
    if (!dt || Number(o.discount_amount || 0) <= 0) return false;
    return meta.matchTerms.some((term) => dt.includes(term));
  });

  const rows = matched.map((o) => ({
    Date: o.business_date,
    Branch: storeById.get(o.store_id)?.name || o.store_id,
    "SI / Invoice No": o.invoice_no || o.order_no,
    "Order No": o.order_no,
    "Discount Type": o.discount_type || "",
    "Gross Sales": Number(o.gross_total || 0),
    "Discount Amount": Number(o.discount_amount || 0),
    "VAT Amount": Number(o.vat_amount || 0),
    "Net Sales": Number(o.net_total || 0),
    "Payment Method": o.payment_method || "",
    Cashier: o.cashier_name || "",
  }));

  writeWorkbook(
    [{ name: meta.title, rows }],
    `${meta.prefix}_${dateSuffix(from, to)}.xlsx`,
  );
}

export function exportEJournalTxt(
  orders: SyncedOrder[],
  audits: SyncedAuditLog[],
  summaries: DailySummary[],
  storeById: Map<string, Store>,
  from: string,
  to: string,
) {
  const lines: string[] = [];
  lines.push("=========================================================");
  lines.push("NEXGEN POS CLOUD — ELECTRONIC JOURNAL (E-JOURNAL)");
  lines.push(`Date Range: ${from} to ${to}`);
  lines.push("=========================================================\n");

  const sortedOrders = [...orders].sort((a, b) =>
    a.ordered_at.localeCompare(b.ordered_at),
  );
  for (const o of sortedOrders) {
    const branch = storeById.get(o.store_id)?.name || o.store_id;
    lines.push(`--- ORDER ${o.order_no} (${o.status.toUpperCase()}) ---`);
    lines.push(`Branch:   ${branch}`);
    lines.push(`Date:     ${formatManilaTime(o.ordered_at)}`);
    if (o.invoice_no) lines.push(`SI #:     ${o.invoice_no}`);
    lines.push(`Type:     ${o.order_type} | Cashier: ${o.cashier_name || "N/A"}`);
    for (const item of o.items || []) {
      const qty = Number(item.quantity || 0);
      const price = Number(item.price || 0);
      lines.push(
        `  ${qty}x ${item.product_name} @ ${price.toFixed(2)} = ${(qty * price).toFixed(2)}`,
      );
    }
    lines.push(
      `Gross: ${Number(o.gross_total || 0).toFixed(2)} | Disc: ${Number(o.discount_amount || 0).toFixed(2)} | VAT: ${Number(o.vat_amount || 0).toFixed(2)} | Net: ${Number(o.net_total || 0).toFixed(2)}`,
    );
    if (o.payment_method) lines.push(`Tender:   ${o.payment_method.toUpperCase()}`);
    lines.push("");
  }

  const scopedAudits = audits.filter((a) => {
    const d = a.occurred_at.slice(0, 10);
    return d >= from && d <= to;
  });
  if (scopedAudits.length > 0) {
    lines.push("=========================================================");
    lines.push("VOID / REFUND / AUDIT EVENTS");
    lines.push("=========================================================");
    for (const a of scopedAudits) {
      const branch = storeById.get(a.store_id)?.name || a.store_id;
      lines.push(
        `[${formatManilaTime(a.occurred_at)}] ${branch} | ${a.event_type} | Order: ${a.order_no || "-"} | Actor: ${a.actor_name || "-"} | Amt: ${Number(a.amount || 0).toFixed(2)} | Reason: ${a.reason || "-"}`,
      );
    }
    lines.push("");
  }

  for (const s of summaries) {
    if (s.latest_z_text) {
      lines.push("=========================================================");
      lines.push(
        `Z-READING — ${storeById.get(s.store_id)?.name || s.store_name} (${s.business_date})`,
      );
      lines.push("=========================================================");
      lines.push(s.latest_z_text);
      lines.push("");
    }
  }

  const f = from.replace(/-/g, "");
  const t = to.replace(/-/g, "");
  const filename = from === to ? `EJ_${f}.txt` : `EJ_${f}_to_${t}.txt`;
  downloadBlob(
    new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }),
    filename,
  );
}

export function exportActivityLogsXlsx(
  logs: SyncedActivityLog[],
  storeById: Map<string, Store>,
  from: string,
  to: string,
) {
  const rows = logs.map((l) => ({
    "Trxn No": l.trxn_no || `ACT-${l.local_log_id}`,
    Timestamp: formatManilaTime(l.occurred_at),
    Branch: storeById.get(l.store_id)?.name || l.store_id,
    User: l.actor_name || "System",
    "Event Type": l.event_type,
    Description: l.description,
    "Order #": l.order_no || "",
    "Reference #": l.reference_no || "",
    "Date Range": l.date_range || "",
  }));

  writeWorkbook(
    [{ name: "Activity Logs", rows }],
    `activity_logs_${dateSuffix(from, to)}.xlsx`,
  );
}
