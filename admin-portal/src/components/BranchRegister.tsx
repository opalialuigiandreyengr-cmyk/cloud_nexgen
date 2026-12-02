import { useState } from "react";
import { ArrowUpRight, Store } from "lucide-react";
import { EmptyState, Panel, Status, Table } from "@/components/PortalUi";
import {
  formatBusinessDate,
  formatPHP,
  getStoreSyncStatus,
} from "@/lib/format";
import type { Store as Branch } from "@/lib/types";

type RegisterRow = Pick<
  ReturnType<typeof getStoreSyncStatus>,
  "label" | "tone"
> & {
  store: Branch;
  net: number | null;
  orders: number | null;
};

const attentionOrder = { bad: 0, warning: 1, good: 2, neutral: 3 };

export function BranchRegister({
  rows,
  inspectedDay,
  period,
  onClearDay,
  onOpenBranch,
}: {
  rows: RegisterRow[];
  inspectedDay: string | null;
  period: string;
  onClearDay: () => void;
  onOpenBranch: (id: string) => void;
}) {
  const [sortBy, setSortBy] = useState("sales");
  const sorted = [...rows].sort((a, b) => {
    if (sortBy === "sync")
      return (
        attentionOrder[a.tone] - attentionOrder[b.tone] ||
        a.store.name.localeCompare(b.store.name)
      );
    if (sortBy === "name") return a.store.name.localeCompare(b.store.name);
    return (
      (b.net ?? -Infinity) - (a.net ?? -Infinity) ||
      a.store.name.localeCompare(b.store.name)
    );
  });
  const maxSales = Math.max(1, ...rows.map(({ net }) => net ?? 0));
  const posted = rows.filter(({ net }) => net !== null).length;

  return (
    <Panel
      title="Branch register"
      headingId="branch-register-title"
      className="branch-register"
      description={
        inspectedDay
          ? `${formatBusinessDate(inspectedDay, true)} · ${posted} of ${rows.length} branches with a summary`
          : period
      }
      action={
        rows.length > 0 && (
          <div className="register-controls">
            {inspectedDay && (
              <button
                type="button"
                className="text-button"
                onClick={onClearDay}
              >
                Clear day selection
              </button>
            )}
            <label className="register-sort">
              Sort by
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
              >
                <option value="sales">Net sales</option>
                <option value="sync">Sync status</option>
                <option value="name">Branch name</option>
              </select>
            </label>
          </div>
        )
      }
    >
      <p className="sr-only" role="status">
        {inspectedDay
          ? `Showing branch sales for ${formatBusinessDate(inspectedDay, true)}.`
          : `Showing branch sales for ${period}.`}
      </p>
      {rows.length ? (
        <Table name="Branch sales and current sync status">
          <thead>
            <tr>
              <th scope="col">Branch</th>
              <th scope="col" className="numeric">
                Net sales
              </th>
              <th scope="col" className="numeric register-desktop">
                Orders
              </th>
              <th scope="col" className="register-desktop">
                Current sync status
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map(({ store, label, tone, net, orders }) => (
              <tr key={store.id}>
                <th scope="row">
                  <button
                    type="button"
                    className="branch-link"
                    onClick={() => onOpenBranch(store.id)}
                  >
                    {store.name}
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                  <small>{store.store_code}</small>
                  <span className="register-mobile">
                    <Status tone={tone}>{label}</Status>
                  </span>
                </th>
                <td className="numeric register-sales">
                  <strong>{net === null ? "—" : formatPHP(net)}</strong>
                  {net !== null && net > 0 && (
                    <span className="register-bar" aria-hidden="true">
                      <span style={{ width: `${(net / maxSales) * 100}%` }} />
                    </span>
                  )}
                  {orders !== null && (
                    <small className="register-mobile">
                      {orders.toLocaleString("en-PH")}{" "}
                      {orders === 1 ? "order" : "orders"}
                    </small>
                  )}
                </td>
                <td className="numeric register-desktop">
                  {orders === null ? "—" : orders.toLocaleString("en-PH")}
                </td>
                <td className="register-desktop">
                  <Status tone={tone}>{label}</Status>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon={Store} title="No branches connected">
          Branches appear here after they are added to your organization.
        </EmptyState>
      )}
    </Panel>
  );
}
