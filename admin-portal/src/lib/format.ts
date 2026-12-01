export function formatPHP(amount: number): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "Never synced";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function isStoreOnline(lastSeenIso: string | null | undefined): boolean {
  if (!lastSeenIso) return false;
  const diffMs = Date.now() - new Date(lastSeenIso).getTime();
  return diffMs <= 5 * 60 * 1000;
}

export function getManilaDateString(offsetDays = 0): string {
  const now = new Date();
  const manila = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  manila.setUTCDate(manila.getUTCDate() + offsetDays);
  return manila.toISOString().slice(0, 10);
}
