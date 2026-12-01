"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  Check,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  Store as StoreIcon,
  UserPlus,
} from "lucide-react";
import { formatRelativeTime, isStoreOnline } from "@/lib/format";
import ConfirmDialog from "@/components/ConfirmDialog";
import type { Organization, StoreHeartbeat } from "@/lib/types";

interface AdminStoreRow {
  id: string;
  org_id: string;
  store_code: string;
  name: string;
  timezone: string;
  api_key_prefix: string;
  is_active: boolean;
  created_at: string;
}

interface SuperAdminConsoleProps {
  adminEmail: string;
  initialOrgs: Organization[];
  initialStores: AdminStoreRow[];
  initialHeartbeats: StoreHeartbeat[];
}

export default function SuperAdminConsole({
  adminEmail,
  initialOrgs,
  initialStores,
  initialHeartbeats,
}: SuperAdminConsoleProps) {
  const [orgs, setOrgs] = useState<Organization[]>(initialOrgs);
  const [stores, setStores] = useState<AdminStoreRow[]>(initialStores);
  const [heartbeats, setHeartbeats] = useState<StoreHeartbeat[]>(initialHeartbeats);

  const [orgName, setOrgName] = useState("");
  const [storeOrgId, setStoreOrgId] = useState(initialOrgs[0]?.id || "");
  const [storeName, setStoreName] = useState("");
  const [storeCode, setStoreCode] = useState("");

  const [userOrgId, setUserOrgId] = useState(initialOrgs[0]?.id || "");
  const [userEmail, setUserEmail] = useState("");
  const [userPassword, setUserPassword] = useState("");
  const [userRole, setUserRole] = useState("owner");

  const [generatedKey, setGeneratedKey] = useState<{
    storeName: string;
    key: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    destructive: boolean;
    action: () => Promise<void>;
  } | null>(null);

  const hbMap = new Map(heartbeats.map((h) => [h.store_id, h]));
  const orgMap = new Map(orgs.map((o) => [o.id, o]));

  async function reloadAll() {
    const res = await fetch("/api/super-admin/organizations");
    const data = await res.json();
    if (res.ok) {
      setOrgs(data.organizations || []);
      setStores(data.stores || []);
      setHeartbeats(data.heartbeats || []);
    }
  }

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/super-admin/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: orgName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create organization");

      setOrgName("");
      if (!storeOrgId) setStoreOrgId(data.organization.id);
      if (!userOrgId) setUserOrgId(data.organization.id);
      setMessage({ type: "ok", text: `Created organization "${data.organization.name}".` });
      await reloadAll();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "Error" });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateStore(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/super-admin/stores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          org_id: storeOrgId,
          name: storeName,
          store_code: storeCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create store");

      setGeneratedKey({ storeName: data.store.name, key: data.raw_api_key });
      setCopied(false);
      setStoreName("");
      setStoreCode("");
      setMessage({ type: "ok", text: `Created store "${data.store.name}". Copy its API key below.` });
      await reloadAll();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "Error" });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/super-admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          org_id: userOrgId,
          email: userEmail,
          password: userPassword,
          role: userRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create user");

      setMessage({
        type: "ok",
        text: `Login ready for ${data.email} (${userRole}). They can sign in at /login immediately.`,
      });
      setUserEmail("");
      setUserPassword("");
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "Error" });
    } finally {
      setBusy(false);
    }
  }

  function toggleStoreActive(store: AdminStoreRow) {
    const run = async () => {
      setBusy(true);
      try {
        const res = await fetch("/api/super-admin/stores", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ store_id: store.id, is_active: !store.is_active }),
        });
        if (res.ok) await reloadAll();
      } finally {
        setBusy(false);
      }
    };

    if (store.is_active) {
      setPendingConfirm({
        title: `Revoke "${store.name}"?`,
        description: `The store (${store.store_code}) will immediately stop syncing to the cloud until you re-enable it.`,
        confirmLabel: "Revoke Key",
        destructive: true,
        action: run,
      });
      return;
    }
    void run();
  }

  function rotateStoreKey(store: AdminStoreRow) {
    setPendingConfirm({
      title: `Rotate API key for "${store.name}"?`,
      description:
        "A brand-new STORE_API_KEY will be generated and the old key will stop working immediately.",
      confirmLabel: "Rotate Key",
      destructive: false,
      action: async () => {
        setBusy(true);
        setMessage(null);
        try {
          const res = await fetch("/api/super-admin/stores", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ store_id: store.id, rotate_key: true }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Failed to rotate key");
          if (data.raw_api_key) {
            setGeneratedKey({ storeName: store.name, key: data.raw_api_key });
            setCopied(false);
          }
          setMessage({ type: "ok", text: `Rotated API key for "${store.name}".` });
          await reloadAll();
        } catch (err) {
          setMessage({ type: "err", text: err instanceof Error ? err.message : "Error" });
        } finally {
          setBusy(false);
        }
      },
    });
  }

  async function copyKey() {
    if (!generatedKey) return;
    await navigator.clipboard.writeText(generatedKey.key);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const onlineStores = stores.filter((s) =>
    isStoreOnline(hbMap.get(s.id)?.last_seen_at)
  ).length;

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-slate-950 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white">
                Nexgen POS — Super-Admin Console
              </h1>
              <p className="text-xs text-slate-400">
                Provision organizations, store API keys, and client logins ({adminEmail})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void reloadAll()}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Refresh
            </button>
            <Link
              href="/?view=owner"
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Owner View
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Fleet KPIs */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white border border-border rounded-xl p-3.5">
            <div className="text-xs text-muted-foreground">Organizations</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums">{orgs.length}</div>
          </div>
          <div className="bg-white border border-border rounded-xl p-3.5">
            <div className="text-xs text-muted-foreground">Total Stores</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums">{stores.length}</div>
          </div>
          <div className="bg-white border border-border rounded-xl p-3.5">
            <div className="text-xs text-muted-foreground">Online Now</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-600">
              {onlineStores}
            </div>
          </div>
          <div className="bg-white border border-border rounded-xl p-3.5">
            <div className="text-xs text-muted-foreground">Offline</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-muted-foreground">
              {stores.length - onlineStores}
            </div>
          </div>
        </section>

        {message && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
              message.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-destructive"
            }`}
          >
            {message.text}
          </div>
        )}

        {generatedKey && (
          <div className="rounded-xl border-2 border-accent bg-amber-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <KeyRound className="w-4 h-4 text-accent" aria-hidden="true" />
                One-Time Store API Key for {generatedKey.storeName}
              </div>
              <button
                type="button"
                onClick={() => void copyKey()}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "Copied!" : "Copy Key"}
              </button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Save this key now—only its SHA-256 hash is stored. Add it to the store POS{" "}
              <code className="font-mono">.env</code> as{" "}
              <code className="font-mono">STORE_API_KEY</code>:
            </p>
            <pre className="mt-2 rounded-lg bg-white border border-amber-200 p-2.5 text-xs font-mono text-foreground overflow-x-auto">
              STORE_API_KEY={generatedKey.key}
            </pre>
          </div>
        )}

        {/* 3 Provisioning Cards */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* 1. Create Organization */}
          <form
            onSubmit={handleCreateOrg}
            className="bg-white border border-border rounded-xl p-4 space-y-3"
          >
            <h2 className="text-sm font-bold text-foreground flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-primary" aria-hidden="true" />
              1. Create Organization
            </h2>
            <div>
              <label htmlFor="sa-org-name" className="block text-xs font-medium text-muted-foreground mb-1">
                Business / Brand Name
              </label>
              <input
                id="sa-org-name"
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="e.g. Savore Foods"
                className="w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Organization
            </button>
          </form>

          {/* 2. Create Store */}
          <form
            onSubmit={handleCreateStore}
            className="bg-white border border-border rounded-xl p-4 space-y-3"
          >
            <h2 className="text-sm font-bold text-foreground flex items-center gap-1.5">
              <StoreIcon className="w-4 h-4 text-primary" aria-hidden="true" />
              2. Add Store &amp; Generate Key
            </h2>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Organization
              </label>
              <select
                required
                value={storeOrgId}
                onChange={(e) => setStoreOrgId(e.target.value)}
                className="w-full rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Select organization...</option>
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Branch Name
                </label>
                <input
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Savore Makati"
                  className="w-full rounded-lg border border-border px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Store Code
                </label>
                <input
                  type="text"
                  required
                  value={storeCode}
                  onChange={(e) => setStoreCode(e.target.value)}
                  placeholder="savore-makati"
                  className="w-full rounded-lg border border-border px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy || !storeOrgId}
              className="w-full cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Create Store &amp; Key
            </button>
          </form>

          {/* 3. Create Client Login */}
          <form
            onSubmit={handleCreateUser}
            className="bg-white border border-border rounded-xl p-4 space-y-3"
          >
            <h2 className="text-sm font-bold text-foreground flex items-center gap-1.5">
              <UserPlus className="w-4 h-4 text-primary" aria-hidden="true" />
              3. Create Client Login
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Organization
                </label>
                <select
                  required
                  value={userOrgId}
                  onChange={(e) => setUserOrgId(e.target.value)}
                  className="w-full rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Select org...</option>
                  {orgs.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Role
                </label>
                <select
                  value={userRole}
                  onChange={(e) => setUserRole(e.target.value)}
                  className="w-full rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="owner">Owner</option>
                  <option value="area_manager">Area Manager</option>
                  <option value="accountant">Accountant</option>
                  <option value="manager">Manager</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={userEmail}
                  onChange={(e) => setUserEmail(e.target.value)}
                  placeholder="owner@client.com"
                  className="w-full rounded-lg border border-border px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Password (min 6)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={userPassword}
                  onChange={(e) => setUserPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-border px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy || !userOrgId}
              className="w-full cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Create Login Credentials
            </button>
          </form>
        </section>

        {/* Fleet Health Table */}
        <section className="bg-white border border-border rounded-xl p-4">
          <h2 className="text-sm font-bold text-foreground mb-3">
            All Client Stores &amp; Fleet Health
          </h2>
          <div
            tabIndex={0}
            role="region"
            aria-label="Client stores and fleet health"
            className="table-wrapper"
          >
            <table className="text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 font-medium">Organization</th>
                  <th className="py-2 font-medium">Store</th>
                  <th className="py-2 font-medium">Code</th>
                  <th className="py-2 font-medium">Key Prefix</th>
                  <th className="py-2 font-medium">Status</th>
                  <th className="py-2 font-medium">Last Synced</th>
                  <th className="py-2 font-medium">Version</th>
                  <th className="py-2 font-medium text-right">Access</th>
                </tr>
              </thead>
              <tbody>
                {stores.map((s) => {
                  const hb = hbMap.get(s.id);
                  const online = isStoreOnline(hb?.last_seen_at);
                  return (
                    <tr
                      key={s.id}
                      className="border-b border-slate-100 last:border-0 hover:bg-muted/40"
                    >
                      <td className="py-2 font-medium">
                        {orgMap.get(s.org_id)?.name || s.org_id}
                      </td>
                      <td className="py-2 font-semibold text-foreground">{s.name}</td>
                      <td className="py-2 font-mono">{s.store_code}</td>
                      <td className="py-2 font-mono text-muted-foreground">
                        {s.api_key_prefix}…
                      </td>
                      <td className="py-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            online
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {online ? "Online" : "Offline"}
                        </span>
                      </td>
                      <td className="py-2 text-muted-foreground">
                        {formatRelativeTime(hb?.last_seen_at)}
                      </td>
                      <td className="py-2 font-mono">{hb?.app_version || "-"}</td>
                      <td className="py-2 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void rotateStoreKey(s)}
                          className="cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium border border-border bg-white text-foreground hover:bg-muted disabled:opacity-50"
                        >
                          Rotate Key
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void toggleStoreActive(s)}
                          className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-semibold border disabled:opacity-50 ${
                            s.is_active
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "border-red-200 bg-red-50 text-destructive hover:bg-red-100"
                          }`}
                        >
                          {s.is_active ? "Active" : "Revoked"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {stores.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-xs text-muted-foreground">
                      No stores created yet. Use cards 1–3 above to provision your first client branch.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={pendingConfirm?.title || ""}
        description={pendingConfirm?.description || ""}
        confirmLabel={pendingConfirm?.confirmLabel || "Confirm"}
        destructive={pendingConfirm?.destructive}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          const action = pendingConfirm?.action;
          setPendingConfirm(null);
          if (action) void action();
        }}
      />
    </div>
  );
}
