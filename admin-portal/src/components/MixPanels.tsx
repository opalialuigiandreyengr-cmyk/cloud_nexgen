"use client";

import { useMemo, useState } from "react";
import { Boxes, PieChart, Search } from "lucide-react";
import { EmptyState, Panel, Table } from "@/components/PortalUi";
import { formatPHP } from "@/lib/format";
import type { CategoryMixRow, ProductMixRow } from "@/lib/reportExports";

export function CategoryMixPanel({
  rows,
  compact = false,
}: {
  rows: CategoryMixRow[];
  compact?: boolean;
}) {
  const [sortBy, setSortBy] = useState<"peso" | "qty">("peso");

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) =>
      sortBy === "qty" ? b.qty - a.qty : b.revenue - a.revenue,
    );
    return compact ? copy.slice(0, 8) : copy;
  }, [rows, sortBy, compact]);

  return (
    <Panel
      title="Category Mix (Qty vs Peso)"
      icon={PieChart}
      description="Quantity share vs peso sales contribution across categories."
      action={
        rows.length > 0 && (
          <div
            className="mix-sort-switch"
            role="group"
            aria-label="Sort category mix"
          >
            <button
              type="button"
              aria-pressed={sortBy === "peso"}
              onClick={() => setSortBy("peso")}
            >
              By Peso
            </button>
            <button
              type="button"
              aria-pressed={sortBy === "qty"}
              onClick={() => setSortBy("qty")}
            >
              By Qty
            </button>
          </div>
        )
      }
    >
      {sorted.length ? (
        <ul className="mix-compare-list">
          {sorted.map((cat) => (
            <li key={cat.category} className="mix-compare-item">
              <div className="mix-compare-head">
                <strong>{cat.category}</strong>
                <div className="mix-compare-values">
                  <span>
                    {cat.qty.toLocaleString("en-PH")} qty (
                    {cat.qtyPct.toFixed(1)}%)
                  </span>
                  <strong>
                    {formatPHP(cat.revenue)} ({cat.pesoPct.toFixed(1)}%)
                  </strong>
                </div>
              </div>
              <div className="mix-dual-bars" aria-hidden="true">
                <div className="mix-bar-row">
                  <span className="mix-bar-label">Peso</span>
                  <span className="mix-bar-track">
                    <span
                      className="mix-bar-fill peso"
                      style={{ width: `${Math.min(100, cat.pesoPct)}%` }}
                    />
                  </span>
                </div>
                <div className="mix-bar-row">
                  <span className="mix-bar-label">Qty</span>
                  <span className="mix-bar-track">
                    <span
                      className="mix-bar-fill qty"
                      style={{ width: `${Math.min(100, cat.qtyPct)}%` }}
                    />
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={PieChart} title="No category mix data">
          Category breakdown appears after POS summaries sync.
        </EmptyState>
      )}
    </Panel>
  );
}

export function ProductMixPanel({
  rows,
  compact = false,
  onViewAll,
}: {
  rows: ProductMixRow[];
  compact?: boolean;
  onViewAll?: () => void;
}) {
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"peso" | "qty">("peso");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = q
      ? rows.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            r.category.toLowerCase().includes(q),
        )
      : rows;
    const sorted = [...matched].sort((a, b) =>
      sortBy === "qty" ? b.qty - a.qty : b.revenue - a.revenue,
    );
    return compact ? sorted.slice(0, 10) : sorted;
  }, [rows, search, sortBy, compact]);

  return (
    <Panel
      title="Product Mix (PMIX — Qty vs Peso)"
      icon={Boxes}
      description="Item quantities and peso sales share ranked for the selected period."
      action={
        <div className="mix-panel-actions">
          <div
            className="mix-sort-switch"
            role="group"
            aria-label="Sort product mix"
          >
            <button
              type="button"
              aria-pressed={sortBy === "peso"}
              onClick={() => setSortBy("peso")}
            >
              By Peso
            </button>
            <button
              type="button"
              aria-pressed={sortBy === "qty"}
              onClick={() => setSortBy("qty")}
            >
              By Qty
            </button>
          </div>
          {!compact && (
            <label className="mix-search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                placeholder="Search product or category..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          )}
          {onViewAll && (
            <button
              type="button"
              className="text-button ranking-more"
              onClick={onViewAll}
            >
              View All
            </button>
          )}
        </div>
      }
    >
      {filtered.length ? (
        <Table name="Product Mix Qty vs Peso" compact={compact}>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Product</th>
              <th scope="col">Category</th>
              <th scope="col" className="numeric">
                Sold Qty
              </th>
              <th scope="col" className="numeric">
                Qty Mix %
              </th>
              <th scope="col" className="numeric">
                Peso Value
              </th>
              <th scope="col" className="numeric">
                Sales Mix %
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item, idx) => (
              <tr key={`${item.name}-${item.category}`}>
                <td className="numeric">{idx + 1}</td>
                <th scope="row">{item.name}</th>
                <td>
                  <span className="category-pill">{item.category}</span>
                </td>
                <td className="numeric">
                  {item.qty.toLocaleString("en-PH")}
                </td>
                <td className="numeric">{item.qtyPct.toFixed(1)}%</td>
                <td className="numeric">{formatPHP(item.revenue)}</td>
                <td className="numeric">{item.pesoPct.toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon={Boxes} title="No product mix data">
          {search
            ? "No products match your search."
            : "Synced product sales appear here for the selected period."}
        </EmptyState>
      )}
    </Panel>
  );
}
