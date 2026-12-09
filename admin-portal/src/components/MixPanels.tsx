"use client";

import { useMemo, useState } from "react";
import { Boxes, PieChart, Search } from "lucide-react";
import { EmptyState, Panel, Table } from "@/components/PortalUi";
import { formatPHP } from "@/lib/format";
import type { CategoryMixRow, ProductMixRow } from "@/lib/reportExports";

const MIX_PALETTE = [
  "#10B981", // POS Emerald
  "#3B82F6", // POS Blue
  "#8B5CF6", // POS Purple
  "#F59E0B", // POS Amber
  "#06B6D4", // POS Cyan
  "#14B8A6", // POS Teal
  "#EF4444", // POS Red
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`;
}

export function CategoryMixPanel({
  rows,
  compact = false,
}: {
  rows: CategoryMixRow[];
  compact?: boolean;
}) {
  const [sortBy, setSortBy] = useState<"peso" | "qty">("peso");
  const [hoveredCat, setHoveredCat] = useState<string | null>(null);

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) =>
      sortBy === "qty" ? b.qty - a.qty : b.revenue - a.revenue,
    );
    return compact ? copy.slice(0, 8) : copy;
  }, [rows, sortBy, compact]);

  const totalMetric = sorted.reduce(
    (sum, c) => sum + (sortBy === "qty" ? c.qty : c.revenue),
    0,
  );

  let angleCursor = 0;
  const ringSegments = sorted.map((cat, idx) => {
    const val = sortBy === "qty" ? cat.qty : cat.revenue;
    const sweep = totalMetric > 0 ? (val / totalMetric) * 360 : 0;
    const start = angleCursor;
    const end = angleCursor + Math.max(0, sweep - (sorted.length > 1 ? 2 : 0));
    angleCursor += sweep;
    return {
      ...cat,
      color: MIX_PALETTE[idx % MIX_PALETTE.length],
      start,
      end,
    };
  });

  const activeCat = ringSegments.find((c) => c.category === hoveredCat);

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
        <div className="mix-donut-grid">
          <div className="donut-wrap" aria-hidden="true">
            <svg viewBox="0 0 140 140" className="donut-svg">
              <circle
                cx="70"
                cy="70"
                r="52"
                fill="none"
                stroke="rgba(148, 163, 184, 0.12)"
                strokeWidth="15"
              />
              {ringSegments.map((seg) =>
                seg.end > seg.start ? (
                  <path
                    key={seg.category}
                    d={describeArc(70, 70, 52, seg.start, seg.end)}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={hoveredCat === seg.category ? 18 : 15}
                    strokeLinecap="round"
                    style={{
                      opacity: hoveredCat && hoveredCat !== seg.category ? 0.35 : 1,
                      transition: "all 180ms ease",
                    }}
                    onMouseEnter={() => setHoveredCat(seg.category)}
                    onMouseLeave={() => setHoveredCat(null)}
                  />
                ) : null,
              )}
            </svg>
            <div className="donut-center">
              <small>
                {activeCat
                  ? activeCat.category
                  : sortBy === "qty"
                    ? "Total Qty"
                    : "Total Peso"}
              </small>
              <strong>
                {activeCat
                  ? sortBy === "qty"
                    ? `${activeCat.qtyPct.toFixed(1)}%`
                    : `${activeCat.pesoPct.toFixed(1)}%`
                  : sortBy === "qty"
                    ? totalMetric.toLocaleString("en-PH")
                    : `₱${Math.round(totalMetric).toLocaleString("en-PH")}`}
              </strong>
            </div>
          </div>

          <ul className="mix-compare-list">
            {ringSegments.map((cat) => (
              <li
                key={cat.category}
                className="mix-compare-item"
                onMouseEnter={() => setHoveredCat(cat.category)}
                onMouseLeave={() => setHoveredCat(null)}
              >
                <div className="mix-compare-head">
                  <strong className="mix-cat-name">
                    <span
                      className="legend-dot"
                      style={{ background: cat.color }}
                      aria-hidden="true"
                    />
                    {cat.category}
                  </strong>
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
        </div>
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
                <td className="numeric">
                  <span
                    className={`pmix-rank ${idx < 3 ? `rank-${idx + 1}` : ""}`}
                  >
                    {idx + 1}
                  </span>
                </td>
                <th scope="row">{item.name}</th>
                <td>
                  <span className="category-pill">{item.category}</span>
                </td>
                <td className="numeric">
                  {item.qty.toLocaleString("en-PH")}
                </td>
                <td className="numeric">
                  <div className="pmix-bar-cell">
                    <span>{item.qtyPct.toFixed(1)}%</span>
                    <span className="pmix-mini-track" aria-hidden="true">
                      <span
                        className="pmix-mini-fill qty"
                        style={{ width: `${Math.min(100, item.qtyPct * 2.5)}%` }}
                      />
                    </span>
                  </div>
                </td>
                <td className="numeric">{formatPHP(item.revenue)}</td>
                <td className="numeric">
                  <div className="pmix-bar-cell">
                    <span>{item.pesoPct.toFixed(1)}%</span>
                    <span className="pmix-mini-track" aria-hidden="true">
                      <span
                        className="pmix-mini-fill peso"
                        style={{ width: `${Math.min(100, item.pesoPct * 2.5)}%` }}
                      />
                    </span>
                  </div>
                </td>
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
