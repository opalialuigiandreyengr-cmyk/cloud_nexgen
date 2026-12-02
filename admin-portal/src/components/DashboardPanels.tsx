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
                  <stop stopColor="#67c777" stopOpacity=".48" />
                  <stop offset="1" stopColor="#67c777" stopOpacity=".09" />
                </linearGradient>
              </defs>
              {segments.map((points) => {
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
                      stroke="#13842c"
                      strokeWidth="2.4"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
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
  const total = entries.reduce(
    (sum, [, entry]) => sum + Math.max(0, entry.amount),
    0,
  );
  return (
    <Panel title={title} icon={icon} className="owner-breakdown">
      {entries.length ? (
        <ul className="breakdown-list">
          {entries.map(([name, { count, amount }]) => (
            <li key={name}>
              <div>
                <span className="breakdown-name">
                  {name.toLowerCase().replace(/[\s_-]/g, "") === "dinein"
                    ? "Dine-in"
                    : name.replace(/[_-]/g, " ")}{" "}
                  <small>({count.toLocaleString("en-PH")})</small>
                </span>
                <strong>{formatPHP(amount)}</strong>
                {total > 0 && (
                  <span className="breakdown-share">
                    {((Math.max(0, amount) / total) * 100).toFixed(1)}%
                  </span>
                )}
              </div>
              <span className="breakdown-track" aria-hidden="true">
                <span
                  style={{
                    width: `${total > 0 ? (Math.max(0, amount) / total) * 100 : 0}%`,
                  }}
                />
              </span>
            </li>
          ))}
        </ul>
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
