"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Printer, X } from "lucide-react";
import type { DailySummary } from "@/lib/types";
import { formatBusinessDate, formatManilaTime } from "@/lib/format";

interface ZReadingModalProps {
  row: DailySummary | null;
  branchName: string;
  onClose: () => void;
}

function buildFallbackZText(row: DailySummary, branchName: string): string {
  const fmt = (n: number) =>
    Number(n || 0).toLocaleString("en-PH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const lines = [
    "",
    "Z-READING REPORT",
    `Branch: ${branchName}`,
    `Business Date: ${row.business_date}`,
    `Z Counter No. : ${row.latest_z_counter ?? "—"}`,
    `Last Z-Read: ${row.latest_z_timestamp ? formatManilaTime(row.latest_z_timestamp) : "—"}`,
    "---------------------------------------------------------",
    `Present Accumulated Sales (NGRT): ${row.latest_ngrt != null ? fmt(row.latest_ngrt) : "—"}`,
    `Sales for the Day (Gross): ${fmt(row.gross_sales)}`,
    "---------------------------------------------------------",
    "BREAKDOWN OF SALES",
    `VAT AMOUNT: ${fmt(row.vat_amount)}`,
    `Gross Amount: ${fmt(row.gross_sales)}`,
    `Less Discount: ${fmt(row.discount_amount)}`,
    `Less Void / Refund: ${fmt(row.void_amount)}`,
    `Net Amount: ${fmt(row.net_sales)}`,
    `Settled Orders: ${row.settled_orders}`,
    "---------------------------------------------------------",
    "PAYMENT BREAKDOWN",
    ...Object.entries(row.payment_breakdown || {}).map(
      ([pm, v]) => `${pm.toUpperCase()} (${v?.count ?? 0}): ${fmt(v?.amount ?? 0)}`,
    ),
    "---------------------------------------------------------",
    "(Synced summary preview — full receipt text populates after next POS Z-read sync)",
    "*** END OF Z-READING REPORT ***",
  ];
  return lines.join("\n");
}

export function ZReadingModal({ row, branchName, onClose }: ZReadingModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (row && !dialog.open) {
      dialog.showModal();
    } else if (!row && dialog.open) {
      dialog.close();
    }
  }, [row]);

  if (!row) return null;

  const textContent = row.latest_z_text?.trim()
    ? row.latest_z_text
    : buildFallbackZText(row, branchName);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(textContent);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard failures
    }
  }

  function handleDownloadTxt() {
    if (!row) return;
    const blob = new Blob([textContent], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `zreading_${row.business_date}_Z${row.latest_z_counter ?? "0"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handlePrint() {
    const win = window.open("", "_blank", "width=460,height=720");
    if (!win) return;
    const escaped = textContent
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    win.document.write(
      `<!doctype html><html><head><title>Z-Reading ${row?.business_date}</title><style>body{font-family:"Courier New",monospace;font-size:12px;line-height:1.45;padding:16px;white-space:pre-wrap;}</style></head><body>${escaped}</body></html>`,
    );
    win.document.close();
    win.focus();
    win.print();
  }

  return (
    <dialog
      ref={dialogRef}
      className="zreading-dialog"
      aria-labelledby="zreading-modal-title"
      onClose={onClose}
    >
      <div className="zreading-modal-head">
        <div>
          <h2 id="zreading-modal-title">Z-Reading Output</h2>
          <p>
            {branchName} · {formatBusinessDate(row.business_date, true)}
            {row.latest_z_counter != null ? ` · Z-Counter #${row.latest_z_counter}` : ""}
          </p>
        </div>
        <button
          type="button"
          className="zreading-close"
          onClick={onClose}
          aria-label="Close Z-Reading modal"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="zreading-modal-body">
        <pre className="zr-paper">{textContent}</pre>
      </div>

      <div className="zreading-modal-foot">
        <button type="button" className="button" onClick={() => void handleCopy()}>
          {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
          {copied ? "Copied" : "Copy text"}
        </button>
        <button type="button" className="button" onClick={handlePrint}>
          <Printer size={15} aria-hidden="true" />
          Print
        </button>
        <button type="button" className="button primary" onClick={handleDownloadTxt}>
          <Download size={15} aria-hidden="true" />
          Download .txt
        </button>
      </div>
    </dialog>
  );
}
