import Link from "next/link";
import {
  ArrowUpRight,
  ChevronDown,
  LogOut,
  Moon,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

export function useReportingClock(snapshotAt: number) {
  const [now, setNow] = useState(snapshotAt);
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(interval);
  }, []);
  return now;
}

export function Brand() {
  return (
    <div className="portal-brand">
      <span className="brand-mark brand-mark-logo">
        <img
          src="/nexgen-box-logo.png"
          alt="NexGen POS"
          width={28}
          height={28}
          className="brand-logo-img"
        />
      </span>
      <span>
        Nexgen<span className="brand-product">POS Cloud</span>
      </span>
    </div>
  );
}

interface PortalFrameProps {
  workspace: string;
  email: string;
  title: string;
  description: string;
  items: readonly {
    key: string;
    label: string;
    icon: LucideIcon;
    group?: "reports";
  }[];
  active: string;
  onNavigate: (key: string) => void;
  onSignOut: () => void;
  switchTo?: { href: string; label: string };
  actions?: ReactNode;
  sidebar?: boolean;
  children: ReactNode;
}

export function PortalFrame({
  workspace,
  email,
  title,
  description,
  items,
  active,
  onNavigate,
  onSignOut,
  switchTo,
  actions,
  sidebar = false,
  children,
}: PortalFrameProps) {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("nexgen-cloud-theme");
      if (saved === "light" || saved === "dark") {
        setTheme(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      window.localStorage.setItem("nexgen-cloud-theme", next);
    } catch {
      // ignore storage errors
    }
  }

  const renderItems = (links: PortalFrameProps["items"]) =>
    links.map(({ key, label, icon: Icon }) => (
      <li key={key}>
        <button
          type="button"
          aria-current={key === active ? "page" : undefined}
          onClick={() => onNavigate(key)}
        >
          <Icon size={19} aria-hidden="true" />
          <span>{label}</span>
        </button>
      </li>
    ));
  return (
    <div
      className={`portal-frame${sidebar ? " owner-dashboard" : ""}`}
      data-theme={sidebar ? theme : undefined}
    >
      <a className="skip-link" href="#portal-title">
        Skip to main content
      </a>
      {sidebar ? (
        <aside className="owner-sidebar">
          <div className="owner-identity">
            <span className="owner-mark">
              <img
                src="/nexgen-box-logo.png"
                alt="NexGen POS"
                width={26}
                height={26}
                className="owner-logo-img"
              />
            </span>
            <div>
              <strong>{workspace}</strong>
              <span>Nexgen POS Cloud</span>
            </div>
          </div>
          <nav className="owner-navigation" aria-label="Workspace">
            <ul>
              {renderItems(items.filter((item) => item.group !== "reports"))}
            </ul>
            <div className="owner-reports">
              <p>Reports</p>
              <ul>
                {renderItems(items.filter((item) => item.group === "reports"))}
              </ul>
            </div>
          </nav>
          <div className="owner-account">
            {switchTo && (
              <Link className="owner-admin" href={switchTo.href}>
                {switchTo.label}
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            )}
            <div className="owner-account-id">
              <span aria-hidden="true">
                {email.slice(0, 1).toUpperCase() || "N"}
              </span>
              <div>
                <strong>Signed in</strong>
                <small title={email}>{email}</small>
              </div>
            </div>
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? (
                <Sun size={17} aria-hidden="true" />
              ) : (
                <Moon size={17} aria-hidden="true" />
              )}
              <span>{theme === "dark" ? "Light mode" : "Night mode"}</span>
            </button>
            <button type="button" onClick={onSignOut}>
              <LogOut size={18} aria-hidden="true" /> Sign out
            </button>
          </div>
        </aside>
      ) : (
        <header className="portal-header">
          <div className="masthead">
            <Brand />
            <span className="workspace-name">{workspace}</span>
            <details className="portal-account">
              <summary aria-label="Account">
                <span className="account-avatar" aria-hidden="true">
                  {email.slice(0, 1).toUpperCase() || "N"}
                </span>
                <span className="account-label">Account</span>
                <ChevronDown size={14} aria-hidden="true" />
              </summary>
              <div className="account-menu">
                <strong>{email}</strong>
                <button type="button" className="button" onClick={onSignOut}>
                  <LogOut size={16} aria-hidden="true" /> Sign out
                </button>
              </div>
            </details>
          </div>
          <nav className="workspace-navigation" aria-label="Workspace">
            <ul className="portal-nav">
              {items.map(({ key, label, icon: Icon }) => (
                <li key={key}>
                  <button
                    type="button"
                    aria-current={key === active ? "page" : undefined}
                    onClick={() => onNavigate(key)}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                </li>
              ))}
            </ul>
            {switchTo && (
              <Link className="workspace-switch" href={switchTo.href}>
                {switchTo.label} <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            )}
          </nav>
        </header>
      )}
      <main className="portal-main">
        <div className="page-heading">
          <div>
            <h1 id="portal-title" tabIndex={-1}>
              {title}
            </h1>
            <p>{description}</p>
          </div>
          {!sidebar && actions && <div className="page-actions">{actions}</div>}
        </div>
        {sidebar && actions && <div className="page-actions">{actions}</div>}
        {children}
      </main>
    </div>
  );
}

export function Panel({
  title,
  icon: Icon,
  headingId,
  description,
  action,
  children,
  className = "",
}: {
  title: string;
  icon?: LucideIcon;
  headingId?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <header className="panel-heading">
        <div>
          <h2 id={headingId} tabIndex={headingId ? -1 : undefined}>
            {Icon && <Icon size={21} aria-hidden="true" />}
            {title}
          </h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span>
        <Icon size={22} aria-hidden="true" />
      </span>
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Status({
  tone,
  children,
}: {
  tone: "good" | "warning" | "neutral" | "bad";
  children: ReactNode;
}) {
  return (
    <span className="status" data-tone={tone}>
      <span aria-hidden="true" />
      {children}
    </span>
  );
}

export function Table({
  name,
  children,
  compact = false,
}: {
  name: string;
  children: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={`table-wrapper${compact ? " compact-table" : ""}`}
      tabIndex={0}
      role="region"
      aria-label={name}
    >
      <table>
        <caption className="sr-only">{name}</caption>
        {children}
      </table>
    </div>
  );
}
