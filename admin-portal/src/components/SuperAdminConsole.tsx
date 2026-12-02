"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  Check,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Store as StoreIcon,
  UserPlus,
} from "lucide-react";
import {
  EmptyState,
  Panel,
  PortalFrame,
  Status,
  Table,
  useReportingClock,
} from "@/components/PortalUi";
import { createClient } from "@/lib/supabase/client";
import { formatRelativeTime, getStoreSyncStatus } from "@/lib/format";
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
  initialLoadError?: string;
  snapshotAt: number;
}

export default function SuperAdminConsole({
  adminEmail,
  initialOrgs,
  initialStores,
  initialHeartbeats,
  initialLoadError,
  snapshotAt,
}: SuperAdminConsoleProps) {
  const router = useRouter();
  const now = useReportingClock(snapshotAt);
  const [view, setView] = useState("stores");
  const [search, setSearch] = useState("");
  const [storeOrganization, setStoreOrganization] = useState("all");
  const [connectionFilter, setConnectionFilter] = useState("all");
  const [addStore, setAddStore] = useState(false);
  const [refreshError, setRefreshError] = useState(initialLoadError || "");
  const [orgs, setOrgs] = useState<Organization[]>(initialOrgs);
  const [stores, setStores] = useState<AdminStoreRow[]>(initialStores);
  const [heartbeats, setHeartbeats] =
    useState<StoreHeartbeat[]>(initialHeartbeats);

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
  const [message, setMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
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
    try {
      const res = await fetch("/api/super-admin/organizations");
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.error || "Unable to refresh the console.");
      setOrgs(data.organizations || []);
      setStores(data.stores || []);
      setHeartbeats(data.heartbeats || []);
      setRefreshError("");
    } catch (err) {
      setRefreshError(
        err instanceof Error ? err.message : "Unable to refresh the console.",
      );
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
      if (!res.ok)
        throw new Error(data.error || "Failed to create organization");

      setOrgName("");
      if (!storeOrgId) setStoreOrgId(data.organization.id);
      if (!userOrgId) setUserOrgId(data.organization.id);
      setMessage({
        type: "ok",
        text: `Created organization "${data.organization.name}".`,
      });
      await reloadAll();
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Error",
      });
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
      setAddStore(false);
      setMessage({
        type: "ok",
        text: `Created store "${data.store.name}". Copy its API key below.`,
      });
      await reloadAll();
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Error",
      });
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
      setMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Error",
      });
    } finally {
      setBusy(false);
    }
  }

  function toggleStoreActive(store: AdminStoreRow) {
    const run = async () => {
      setBusy(true);
      setMessage(null);
      try {
        const res = await fetch("/api/super-admin/stores", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            store_id: store.id,
            is_active: !store.is_active,
          }),
        });
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || "Unable to update store access.");
        }
        setMessage({
          type: "ok",
          text: store.is_active
            ? `Access revoked for ${store.name}.`
            : `Access enabled for ${store.name}.`,
        });
        await reloadAll();
      } catch (err) {
        setMessage({
          type: "err",
          text:
            err instanceof Error
              ? err.message
              : "Unable to update store access.",
        });
      } finally {
        setBusy(false);
      }
    };

    if (store.is_active) {
      setPendingConfirm({
        title: `Revoke "${store.name}"?`,
        description: `The store (${store.store_code}) will immediately stop syncing to the cloud until you re-enable it.`,
        confirmLabel: "Revoke access",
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
      confirmLabel: "Rotate key",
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
          setMessage({
            type: "ok",
            text: `Rotated API key for "${store.name}".`,
          });
          await reloadAll();
        } catch (err) {
          setMessage({
            type: "err",
            text: err instanceof Error ? err.message : "Error",
          });
        } finally {
          setBusy(false);
        }
      },
    });
  }

  async function copyKey() {
    if (!generatedKey) return;
    try {
      await navigator.clipboard.writeText(generatedKey.key);
      setCopied(true);
    } catch {
      setMessage({
        type: "err",
        text: "Clipboard access is unavailable. Select and copy the key manually.",
      });
    }
  }

  async function refreshConsole() {
    setBusy(true);
    await reloadAll();
    setBusy(false);
  }

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const sections = [
    {
      key: "stores",
      label: "Stores",
      icon: StoreIcon,
      title: "Store network",
      description: "Monitor connected stores and manage their sync access.",
    },
    {
      key: "organizations",
      label: "Organizations",
      icon: Building2,
      title: "Organizations",
      description: "Group stores and users under the businesses you manage.",
    },
    {
      key: "users",
      label: "User access",
      icon: UserPlus,
      title: "User access",
      description: "Create a portal login for a member of an organization.",
    },
  ];
  const page = sections.find(({ key }) => key === view)!;
  const online = stores.filter(
    (store) =>
      getStoreSyncStatus(store.is_active, hbMap.get(store.id), now).online,
  ).length;
  const disabled = stores.filter((store) => !store.is_active).length;
  const connectionFilters = [
    { key: "all", label: "All stores", count: stores.length },
    { key: "online", label: "Online", count: online },
    {
      key: "offline",
      label: "Offline",
      count: stores.length - online - disabled,
    },
    { key: "revoked", label: "Access revoked", count: disabled },
  ];
  const searchTerm = search.trim().toLowerCase();
  const visibleStores = stores.filter((store) => {
    const connection = !store.is_active
      ? "revoked"
      : getStoreSyncStatus(true, hbMap.get(store.id), now).online
        ? "online"
        : "offline";
    return (
      (connectionFilter === "all" || connectionFilter === connection) &&
      (storeOrganization === "all" || store.org_id === storeOrganization) &&
      [store.name, store.store_code, orgMap.get(store.org_id)?.name].some(
        (value) => value?.toLowerCase().includes(searchTerm),
      )
    );
  });
  const organizationOptions = (
    <>
      <option value="">Select an organization</option>
      {orgs.map((org) => (
        <option key={org.id} value={org.id}>
          {org.name}
        </option>
      ))}
    </>
  );

  return (
    <PortalFrame
      workspace="Platform administration"
      email={adminEmail}
      title={page.title}
      description={page.description}
      items={sections}
      active={view}
      onNavigate={setView}
      onSignOut={() => void signOut()}
      switchTo={{ href: "/?view=owner", label: "Owner dashboard" }}
      actions={
        <>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => void refreshConsole()}
          >
            <RefreshCw size={16} aria-hidden="true" />
            Refresh
          </button>
          {view === "stores" && (
            <button
              type="button"
              className="button primary"
              aria-expanded={addStore}
              aria-controls="add-store"
              onClick={() => setAddStore(!addStore)}
            >
              <Plus size={17} aria-hidden="true" />
              {addStore ? "Close form" : "Add store"}
            </button>
          )}
        </>
      }
    >
      {refreshError && (
        <div role="alert" className="notice error">
          <AlertCircle size={18} aria-hidden="true" />
          {refreshError}
        </div>
      )}
      {message && (
        <div
          role={message.type === "err" ? "alert" : "status"}
          className={`notice ${message.type === "err" ? "error" : "success"}`}
        >
          {message.type === "err" ? (
            <AlertCircle size={18} aria-hidden="true" />
          ) : (
            <Check size={18} aria-hidden="true" />
          )}
          {message.text}
        </div>
      )}
      {generatedKey && (
        <Panel
          title={`API key for ${generatedKey.storeName}`}
          description="Save this key now. It is shown only once. Add it to the store POS .env file as STORE_API_KEY."
          className="key-panel"
          action={
            <button
              type="button"
              className="text-button"
              onClick={() => setGeneratedKey(null)}
            >
              Dismiss
            </button>
          }
        >
          <div className="key-content">
            <pre>STORE_API_KEY={generatedKey.key}</pre>
            <button
              type="button"
              className="button primary"
              onClick={() => void copyKey()}
            >
              {copied ? (
                <Check size={16} aria-hidden="true" />
              ) : (
                <Copy size={16} aria-hidden="true" />
              )}
              {copied ? "Copied" : "Copy key"}
            </button>
            <span className="sr-only" role="status">
              {copied ? "API key copied to clipboard" : ""}
            </span>
          </div>
        </Panel>
      )}

      {view === "stores" && (
        <>
          <div id="add-store" hidden={!addStore}>
            <Panel
              title="Add a store"
              description={
                orgs.length
                  ? "Register a branch and generate its sync key."
                  : "Create an organization before adding a store."
              }
              action={
                !orgs.length && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setView("organizations")}
                  >
                    Go to organizations
                  </button>
                )
              }
            >
              <form
                onSubmit={handleCreateStore}
                className="admin-form wide-form"
              >
                <label className="field">
                  Organization
                  <select
                    required
                    value={storeOrgId}
                    onChange={(event) => setStoreOrgId(event.target.value)}
                  >
                    {organizationOptions}
                  </select>
                </label>
                <label className="field">
                  Branch name
                  <input
                    required
                    value={storeName}
                    onChange={(event) => setStoreName(event.target.value)}
                  />
                </label>
                <label className="field">
                  Store code
                  <input
                    required
                    value={storeCode}
                    placeholder="e.g. makati-central"
                    onChange={(event) => setStoreCode(event.target.value)}
                  />
                </label>
                <button
                  type="submit"
                  className="button primary"
                  disabled={busy || !storeOrgId}
                >
                  <KeyRound size={16} aria-hidden="true" />
                  Create store and key
                </button>
              </form>
            </Panel>
          </div>
          <Panel
            title="Store directory"
            description={`${visibleStores.length} of ${stores.length} stores`}
          >
            <div
              className="connection-filters"
              role="group"
              aria-label="Store connections"
            >
              {connectionFilters.map(({ key, label, count }) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={connectionFilter === key}
                  onClick={() => setConnectionFilter(key)}
                >
                  {label}
                  <span>{count.toLocaleString("en-PH")}</span>
                </button>
              ))}
            </div>
            <p role="status" className="sr-only">
              {visibleStores.length} matching stores
            </p>
            <div className="directory-filters">
              <label className="field">
                Search stores
                <span className="with-icon">
                  <Search size={17} aria-hidden="true" />
                  <input
                    type="search"
                    placeholder="Name, code or organization"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </span>
              </label>
              <label className="field">
                Organization
                <select
                  value={storeOrganization}
                  onChange={(event) => setStoreOrganization(event.target.value)}
                >
                  <option value="all">All organizations</option>
                  {orgs.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {visibleStores.length ? (
              <Table name="Connected stores and sync access">
                <thead>
                  <tr>
                    <th scope="col">Store</th>
                    <th scope="col">Organization</th>
                    <th scope="col">Sync status</th>
                    <th scope="col">Last seen</th>
                    <th scope="col">Version</th>
                    <th scope="col">Key prefix</th>
                    <th scope="col">Access actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleStores.map((store) => {
                    const hb = hbMap.get(store.id);
                    const sync = getStoreSyncStatus(store.is_active, hb, now);
                    return (
                      <tr key={store.id}>
                        <th scope="row">
                          {store.name}
                          <small>{store.store_code}</small>
                        </th>
                        <td>
                          {orgMap.get(store.org_id)?.name || store.org_id}
                        </td>
                        <td>
                          <Status tone={sync.tone}>{sync.label}</Status>
                        </td>
                        <td className="nowrap">
                          {hb ? formatRelativeTime(hb.last_seen_at, now) : "–"}
                        </td>
                        <td>{hb?.app_version || "–"}</td>
                        <td>
                          <code>{store.api_key_prefix}…</code>
                        </td>
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="button small"
                              disabled={busy}
                              aria-label={`Rotate key for ${store.name}`}
                              onClick={() => rotateStoreKey(store)}
                            >
                              Rotate key
                            </button>
                            <button
                              type="button"
                              className={`button small${store.is_active ? " danger-text" : ""}`}
                              disabled={busy}
                              aria-label={`${store.is_active ? "Revoke" : "Enable"} access for ${store.name}`}
                              onClick={() => toggleStoreActive(store)}
                            >
                              {store.is_active
                                ? "Revoke access"
                                : "Enable access"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            ) : (
              <EmptyState
                icon={StoreIcon}
                title={stores.length ? "No matching stores" : "No stores yet"}
              >
                {stores.length
                  ? "Try another search, organization, or connection filter."
                  : "Add a store to set up its sync access."}
              </EmptyState>
            )}
          </Panel>
        </>
      )}

      {view === "organizations" && (
        <>
          <Panel title="Add an organization">
            <form className="admin-form wide-form" onSubmit={handleCreateOrg}>
              <label className="field">
                Business or brand name
                <input
                  required
                  value={orgName}
                  onChange={(event) => setOrgName(event.target.value)}
                />
              </label>
              <button type="submit" className="button primary" disabled={busy}>
                <Plus size={17} aria-hidden="true" />
                Create organization
              </button>
            </form>
          </Panel>
          <Panel
            title="Organization directory"
            description={`${orgs.length} ${orgs.length === 1 ? "organization" : "organizations"}`}
          >
            {orgs.length ? (
              <Table name="Organization directory">
                <thead>
                  <tr>
                    <th scope="col">Organization</th>
                    <th scope="col">Slug</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="numeric">
                      Stores
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {orgs.map((org) => (
                    <tr key={org.id}>
                      <th scope="row">{org.name}</th>
                      <td>{org.slug}</td>
                      <td className="capitalize">{org.status}</td>
                      <td className="numeric">
                        {
                          stores.filter((store) => store.org_id === org.id)
                            .length
                        }
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState icon={Building2} title="No organizations yet">
                Create an organization to add stores and users.
              </EmptyState>
            )}
          </Panel>
        </>
      )}

      {view === "users" && (
        <Panel
          title="Create a login"
          description={
            orgs.length
              ? undefined
              : "Create an organization before adding a user."
          }
          className="user-form-panel"
        >
          <form className="admin-form user-form" onSubmit={handleCreateUser}>
            <label className="field">
              Organization
              <select
                required
                value={userOrgId}
                onChange={(event) => setUserOrgId(event.target.value)}
              >
                {organizationOptions}
              </select>
            </label>
            <label className="field">
              Role
              <select
                value={userRole}
                onChange={(event) => setUserRole(event.target.value)}
              >
                <option value="owner">Owner</option>
                <option value="area_manager">Area manager</option>
                <option value="accountant">Accountant</option>
                <option value="manager">Manager</option>
              </select>
            </label>
            <label className="field">
              Email address
              <input
                required
                type="email"
                autoComplete="off"
                value={userEmail}
                onChange={(event) => setUserEmail(event.target.value)}
              />
            </label>
            <div className="field">
              <label htmlFor="admin-password">Password</label>
              <input
                id="admin-password"
                required
                type="password"
                minLength={6}
                autoComplete="new-password"
                aria-describedby="admin-password-hint"
                value={userPassword}
                onChange={(event) => setUserPassword(event.target.value)}
              />
              <small id="admin-password-hint">At least 6 characters</small>
            </div>
            <button
              type="submit"
              className="button primary"
              disabled={busy || !userOrgId}
            >
              <UserPlus size={17} aria-hidden="true" />
              Create login
            </button>
          </form>
        </Panel>
      )}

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
    </PortalFrame>
  );
}
