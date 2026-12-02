import type { StoreHeartbeat } from "@/lib/types";

export function formatPHP(amount: number): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));
}

export function formatRelativeTime(
  iso: string | null | undefined,
  now = Date.now(),
): string {
  if (!iso) return "Never synced";
  const diffSec = Math.max(
    0,
    Math.floor((now - new Date(iso).getTime()) / 1000),
  );
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function isStoreOnline(
  lastSeenIso: string | null | undefined,
  now = Date.now(),
): boolean {
  if (!lastSeenIso) return false;
  const diffMs = now - new Date(lastSeenIso).getTime();
  return diffMs <= 5 * 60 * 1000;
}

export function getStoreSyncStatus(
  active: boolean,
  heartbeat: StoreHeartbeat | undefined,
  now: number,
) {
  const pending = heartbeat?.pending_sync_count ?? 0;
  const online = active && isStoreOnline(heartbeat?.last_seen_at, now);
  const state = { pending, online };

  if (!active)
    return { ...state, label: "Access revoked", tone: "neutral" } as const;
  if (!heartbeat)
    return { ...state, label: "Never synced", tone: "warning" } as const;
  if (!online) return { ...state, label: "Offline", tone: "warning" } as const;
  if (heartbeat.last_error)
    return { ...state, label: "Sync error", tone: "bad" } as const;
  if (pending > 0)
    return { ...state, label: "Sync pending", tone: "warning" } as const;
  return { ...state, label: "Online", tone: "good" } as const;
}

export function getManilaDateString(offsetDays = 0): string {
  const now = new Date();
  const manila = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  manila.setUTCDate(manila.getUTCDate() + offsetDays);
  return manila.toISOString().slice(0, 10);
}

const businessDate = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const fullBusinessDate = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const manilaTime = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

export function formatBusinessDate(date: string, includeYear = false): string {
  return (includeYear ? fullBusinessDate : businessDate).format(
    new Date(`${date}T00:00:00Z`),
  );
}

export function formatManilaTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : manilaTime.format(date);
}
