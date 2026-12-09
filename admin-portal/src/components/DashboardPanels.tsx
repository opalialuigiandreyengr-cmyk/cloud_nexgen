import {
  ArrowRight,
  BarChart3,
  ListFilter,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { EmptyState, Panel, Table } from "@/components/PortalUi";
import { formatBusinessDate, formatPHP } from "@/lib/format";

const axisFormatter = new Intl.NumberFormat("en-PH", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const CHART_PALETTE = [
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

export function SalesChart({
  values,
  from,
  to,
  inspectedDay,
  onInspect,
}: {
  values: [string, number][];
  from: string;
  to: string;
  inspectedDay: string | null;
  onInspect: (date: string) => void;
}) {
  const [focusedDate, setFocusedDate] = useState<string | null>(null);
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<"area" | "bars">("area");
  const gradientId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    let lastMax = scroll.scrollWidth - scroll.clientWidth;
    scroll.scrollLeft = lastMax;
    const observer = new ResizeObserver(() => {
      const max = scroll.scrollWidth - scroll.clientWidth;
      if (scroll.scrollLeft >= lastMax - 1) scroll.scrollLeft = max;
      lastMax = max;
    });
    observer.observe(scroll);
    return () => observer.disconnect();
  }, [from, to, values.length]);
  if (!values.length)
    return (
      <EmptyState icon={BarChart3} title="No sales summaries yet">
        Choose another date range or check branch sync.
      </EmptyState>
    );

  const span = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const byDate = new Map(values);
  const series =
    span > 31
      ? values
      : Array.from({ length: span }, (_, index) => {
          const date = new Date(Date.parse(from) + index * 86400000)
            .toISOString()
            .slice(0, 10);
          return [date, byDate.get(date)] as const;
        });
  const highest = Math.max(0, ...values.map(([, value]) => value));
  const lowest = Math.min(0, ...values.map(([, value]) => value));
  const targetStep = (highest - lowest) / 4 || 250;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const step =
    ([1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= targetStep) ??
      10) * magnitude;
  const ceiling =
    Math.ceil(highest / step) * step || (lowest === 0 ? 4 * step : 0);
  const floor = Math.floor(lowest / step) * step;
  const ticks = Array.from(
    { length: Math.round((ceiling - floor) / step) + 1 },
    (_, index) => ceiling - index * step,
  );
  const percent = (value: number) =>
    ((value - floor) / (ceiling - floor)) * 100;
  const tabDate = series.some(([date]) => date === focusedDate)
    ? focusedDate
    : series[series.length - 1][0];
  const columnWidth = series.length > 10 ? 24 : 30;
  const segments: { x: number; y: number }[][] = [];
  for (let index = 0; index < series.length; index++) {
    const value = series[index][1];
    if (value === undefined) continue;
    if (index === 0 || series[index - 1][1] === undefined) segments.push([]);
    segments.at(-1)?.push({
      x: ((index + 0.5) / series.length) * 1000,
      y: 200 - percent(value) * 2,
    });
  }
  const inspectedIndex = series.findIndex(
    ([date]) => date === (hoveredDate || inspectedDay || focusedDate),
  );
  const activeIndex =
    inspectedIndex < 0
      ? series.findLastIndex(([, value]) => value !== undefined)
      : inspectedIndex;
  const activePoint = series[activeIndex];
  const labelStep = Math.ceil(series.length / 9);

  return (
    <div className="sales-chart">
      <div className="chart-toolbar">
        {activePoint && (
          <div className="chart-readout" aria-hidden="true">
            <time dateTime={activePoint[0]}>
              {formatBusinessDate(activePoint[0], true)}
            </time>
            <strong>
              {activePoint[1] === undefined
                ? "No sales summary"
                : formatPHP(activePoint[1])}
            </strong>
          </div>
        )}
        <div className="mix-sort-switch" role="group" aria-label="Chart style">
          <button
            type="button"
            aria-pressed={chartMode === "area"}
            onClick={() => setChartMode("area")}
          >
            Trend
          </button>
          <button
            type="button"
            aria-pressed={chartMode === "bars"}
            onClick={() => setChartMode("bars")}
          >
            Bars
          </button>
        </div>
      </div>
      <div
        className="chart-scroll"
        ref={scrollRef}
        role="region"
        aria-label="Net sales chart"
      >
        <div
          className="chart-visual"
          style={{
            minWidth: `max(100%, calc(${series.length * columnWidth}px + 3.25rem))`,
          }}
        >
          <div className="chart-scale" aria-hidden="true">
            {ticks.map((tick) => (
              <span key={tick} style={{ bottom: `${percent(tick)}%` }}>
                {tick < 0 ? "−" : ""}₱{axisFormatter.format(Math.abs(tick))}
              </span>
            ))}
          </div>
          <div className="chart-plot">
            {ticks.map((tick) => (
              <div
                key={tick}
                className="chart-gridline"
                aria-hidden="true"
                data-zero={tick === 0}
                style={{ bottom: `${percent(tick)}%` }}
              />
            ))}
            <svg
              className="owner-area"
              viewBox="0 0 1000 200"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id={gradientId}
                  x2="0"
                  y2="1"
                  gradientUnits="objectBoundingBox"
                >
                  <stop offset="0%" stopColor="#10B981" stopOpacity=".46" />
                  <stop offset="55%" stopColor="#06B6D4" stopOpacity=".18" />
                  <stop offset="100%" stopColor="#3B82F6" stopOpacity=".02" />
                </linearGradient>
              </defs>
              {chartMode === "area"
                ? segments.map((points) => {
                    const [first, ...rest] = points;
                    const line = rest.reduce((path, point, index) => {
                      const previous = points[index];
                      const middleX = (previous.x + point.x) / 2;
                      return `${path} C${middleX},${previous.y} ${middleX},${point.y} ${point.x},${point.y}`;
                    }, `M${first.x},${first.y}`);
                    const baseline = 200 - percent(0) * 2;
                    const end = points[points.length - 1].x;
                    return (
                      <g key={first.x}>
                        <path
                          d={`${line} L${end},${baseline} L${first.x},${baseline} Z`}
                          fill={`url(#${gradientId})`}
                        />
                        <path
                          d={line}
                          fill="none"
                          stroke="#10B981"
                          strokeWidth="2.6"
                          vectorEffect="non-scaling-stroke"
                        />
                      </g>
                    );
                  })
                : series.map(([, value], idx) => {
                    if (value === undefined) return null;
                    const barW = Math.max(8, (1000 / series.length) * 0.56);
                    const cx = ((idx + 0.5) / series.length) * 1000;
                    const topY = 200 - percent(value) * 2;
                    const zeroY = 200 - percent(0) * 2;
                    const h = Math.max(2, Math.abs(zeroY - topY));
                    const y = Math.min(topY, zeroY);
                    const isActive = idx === activeIndex;
                    return (
                      <rect
                        key={idx}
                        x={cx - barW / 2}
                        y={y}
                        width={barW}
                        height={h}
                        rx={4}
                        fill={isActive ? "#10B981" : "#3B82F6"}
                        fillOpacity={isActive ? 0.95 : 0.72}
                      />
                    );
                  })}
            </svg>
            <div
              className="chart-series"
              role="group"
              aria-label="Business dates. Use the left and right arrow keys to move between dates."
            >
              {series.map(([date, value], index) => (
                <button
                  type="button"
                  className="chart-column"
                  key={date}
                  tabIndex={tabDate === date ? 0 : -1}
                  aria-label={`${formatBusinessDate(date, true)}, ${value === undefined ? "no summary" : formatPHP(value)}`}
                  aria-pressed={inspectedDay === date}
                  onFocus={() => setFocusedDate(date)}
                  onPointerEnter={() => setHoveredDate(date)}
                  onPointerLeave={() => setHoveredDate(null)}
                  onClick={() => onInspect(date)}
                  onKeyDown={(event) => {
                    const destinations = {
                      ArrowLeft: index - 1,
                      ArrowRight: index + 1,
                      Home: 0,
                      End: series.length - 1,
                    };
                    const next =
                      destinations[event.key as keyof typeof destinations];
                    if (next === undefined) return;
                    event.preventDefault();
                    event.currentTarget.parentElement
                      ?.querySelectorAll("button")
                      [next]?.focus();
                  }}
                >
                  <span className="chart-column-highlight" aria-hidden="true" />
                  {value !== undefined &&
                    (activeIndex === index ||
                      (series[index - 1]?.[1] === undefined &&
                        series[index + 1]?.[1] === undefined)) && (
                      <span
                        className="area-point"
                        aria-hidden="true"
                        style={{
                          bottom: `${percent(value)}%`,
                        }}
                      />
                    )}
                  {(series.length <= 7 ||
                    index === series.length - 1 ||
                    (index % labelStep === 0 &&
                      series.length - 1 - index >=
                        Math.ceil(labelStep / 2))) && (
                    <span className="chart-date" aria-hidden="true">
                      {formatBusinessDate(date)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      <details className="chart-values">
        <summary>View sales values</summary>
        <Table name="Daily net sales values" compact>
          <thead>
            <tr>
              <th scope="col">Business date</th>
              <th scope="col" className="numeric">
                Net sales
              </th>
            </tr>
          </thead>
          <tbody>
            {series.map(([date, value]) => (
              <tr key={date}>
                <th scope="row">
                  <time dateTime={date}>{formatBusinessDate(date, true)}</time>
                </th>
                <td className="numeric">
                  {value === undefined ? "No summary" : formatPHP(value)}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </details>
    </div>
  );
}

export function Breakdown({
  title,
  entries,
  icon,
}: {
  title: string;
  entries: [string, { count: number; amount: number }][];
  icon?: LucideIcon;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const total = entries.reduce(
    (sum, [, entry]) => sum + Math.max(0, entry.amount),
    0,
  );

  let cursorAngle = 0;
  const segments = entries.map(([name, entry], idx) => {
    const val = Math.max(0, entry.amount);
    const sweep = total > 0 ? (val / total) * 360 : 0;
    const start = cursorAngle;
    const end = cursorAngle + Math.max(0, sweep - (entries.length > 1 ? 2 : 0));
    cursorAngle += sweep;
    return {
      name,
      count: entry.count,
      amount: entry.amount,
      share: total > 0 ? (val / total) * 100 : 0,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
      start,
      end,
    };
  });

  const activeSeg = segments.find((s) => s.name === hovered);

  return (
    <Panel title={title} icon={icon} className="owner-breakdown">
      {entries.length ? (
        <div className="breakdown-donut-layout">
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
              {segments.map((seg) =>
                seg.end > seg.start ? (
                  <path
                    key={seg.name}
                    d={describeArc(70, 70, 52, seg.start, seg.end)}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={hovered === seg.name ? 18 : 15}
                    strokeLinecap="round"
                    style={{
                      opacity: hovered && hovered !== seg.name ? 0.38 : 1,
                      transition: "all 180ms ease",
                    }}
                    onMouseEnter={() => setHovered(seg.name)}
                    onMouseLeave={() => setHovered(null)}
                  />
                ) : null,
              )}
            </svg>
            <div className="donut-center">
              <small>
                {activeSeg
                  ? activeSeg.name.replace(/[_-]/g, " ")
                  : "Total"}
              </small>
              <strong>
                {axisFormatter.format(activeSeg ? activeSeg.amount : total)}
              </strong>
            </div>
          </div>
          <ul className="breakdown-list">
            {segments.map((seg) => (
              <li
                key={seg.name}
                onMouseEnter={() => setHovered(seg.name)}
                onMouseLeave={() => setHovered(null)}
              >
                <div>
                  <span className="breakdown-name">
                    <span
                      className="legend-dot"
                      style={{ background: seg.color }}
                      aria-hidden="true"
                    />
                    {seg.name.toLowerCase().replace(/[\s_-]/g, "") === "dinein"
                      ? "Dine-in"
                      : seg.name.replace(/[_-]/g, " ")}{" "}
                    <small>({seg.count.toLocaleString("en-PH")})</small>
                  </span>
                  <strong>{formatPHP(seg.amount)}</strong>
                  {total > 0 && (
                    <span className="breakdown-share">
                      {seg.share.toFixed(1)}%
                    </span>
                  )}
                </div>
                <span className="breakdown-track" aria-hidden="true">
                  <span
                    style={{
                      width: `${seg.share}%`,
                      background: seg.color,
                    }}
                  />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <EmptyState icon={ListFilter} title="No breakdown available">
          Synced totals appear here for the selected period.
        </EmptyState>
      )}
    </Panel>
  );
}

export function Rankings({
  title,
  nameLabel,
  countLabel,
  amountLabel,
  entries,
  icon,
  onViewAll,
}: {
  title: string;
  nameLabel: string;
  countLabel: string;
  amountLabel: string;
  entries: [string, number, number][];
  icon?: LucideIcon;
  onViewAll?: () => void;
}) {
  return (
    <Panel
      title={title}
      icon={icon}
      className="owner-rankings"
      action={
        onViewAll && (
          <button
            type="button"
            className="text-button ranking-more"
            onClick={onViewAll}
            aria-label={`View all ${title.toLowerCase()}`}
          >
            View All <ArrowRight size={13} aria-hidden="true" />
          </button>
        )
      }
    >
      {entries.length ? (
        <Table name={title} compact>
          <thead>
            <tr>
              <th scope="col">{nameLabel}</th>
              <th scope="col" className="numeric">
                {countLabel}
              </th>
              <th scope="col" className="numeric">
                {amountLabel}
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map(([name, count, amount]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td className="numeric">{count.toLocaleString("en-PH")}</td>
                <td className="numeric">{formatPHP(amount)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon={Trophy} title="No rankings available">
          Synced results appear here for the selected period.
        </EmptyState>
      )}
    </Panel>
  );
}
