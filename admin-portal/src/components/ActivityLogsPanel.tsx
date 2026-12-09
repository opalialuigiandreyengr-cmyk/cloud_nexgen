"use client";

import { useMemo, useState } from "react";
import { Activity, Download, Search } from "lucide-react";
import { EmptyState, Panel, Table } from "@/components/PortalUi";
import { formatManilaTime } from "@/lib/format";
import { exportActivityLogsXlsx } from "@/lib/reportExports";
import type { Store, SyncedActivityLog } from "@/lib/types";

interface ActivityLogsPanelProps {
  logs: SyncedActivityLog[];
  storeById: Map<string, Store>;
  from: string;
  to: string;
}

export function ActivityLogsPanel({
  logs,
  storeById,
  from,
  to,
}: ActivityLogsPanelProps) {
  const [search, setSearch] = useState("");
  const [eventFilter, setEventFilter] = useState("");

  const eventTypes = useMemo(() => {
    const set = new Set<string>();
    for (const l of logs) {
      if (l.event_type) set.add(l.event_type);
    }
    return Array.from(set).sort();
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      const logDate = l.occurred_at.slice(0, 10);
      if (logDate < from || logDate > to) return false;
      if (eventFilter && l.event_type !== eventFilter) return false;
      if (!q) return true;
      return (
        l.description.toLowerCase().includes(q) ||
        l.event_type.toLowerCase().includes(q) ||
        l.actor_name.toLowerCase().includes(q) ||
        l.order_no.toLowerCase().includes(q) ||
        l.trxn_no.toLowerCase().includes(q)
      );
    });
  }, [logs, from, to, eventFilter, search]);

  return (
    <Panel
      title="Activity Logs"
      icon={Activity}
      description={
        filtered.length
          ? `${filtered.length} synced activity events for the selected date range`
          : "Track system activities, user actions, and transaction events."
      }
      action={
        <div className="mix-panel-actions">
          <select
            aria-label="Filter by event type"
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className="activity-event-select"
          >
            <option value="">All Event Types</option>
            {eventTypes.map((et) => (
              <option key={et} value={et}>
                {et}
              </option>
            ))}
          </select>
          <label className="mix-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search description, user, order..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="button primary"
            disabled={filtered.length === 0}
            onClick={() => exportActivityLogsXlsx(filtered, storeById, from, to)}
          >
            <Download size={15} aria-hidden="true" />
            Export Excel
          </button>
        </div>
      }
    >
      {filtered.length ? (
        <Table name="Activity logs">
          <thead>
            <tr>
              <th scope="col">Trxn No</th>
              <th scope="col">Timestamp</th>
              <th scope="col">Branch</th>
              <th scope="col">User</th>
              <th scope="col">Event</th>
              <th scope="col">Description</th>
              <th scope="col">Order #</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((log) => (
              <tr key={log.id}>
                <td className="nowrap">{log.trxn_no || `ACT-${log.local_log_id}`}</td>
                <td className="nowrap">
                  <time dateTime={log.occurred_at}>
                    {formatManilaTime(log.occurred_at)}
                  </time>
                </td>
                <td>{storeById.get(log.store_id)?.name || log.store_id}</td>
                <td>{log.actor_name || "System"}</td>
                <th scope="row" className="event-name">
                  {log.event_type.replace(/[_-]/g, " ")}
                </th>
                <td>{log.description || "–"}</td>
                <td>{log.order_no || "–"}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon={Activity} title="No activity logs">
          Activity events appear here after the selected branches sync.
        </EmptyState>
      )}
    </Panel>
  );
}
