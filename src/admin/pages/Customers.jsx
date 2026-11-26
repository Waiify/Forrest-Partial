import { useState, useEffect, useMemo, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import Header from "../components/AdminHeader.jsx";
import Sidebar from "../components/Adminsidebar.jsx";
import StaffHeader from "../../staff/components/StaffHeader.jsx";
import StaffSidebar from "../../staff/components/StaffSidebar.jsx";
import { readSessionUser } from "../../utils/permissionUtils.js";
import { apiUrl } from "../../services/apiUrl.js";

const PAGE_SIZE = 10;

const STATUS_CONFIG = {
  active: { label: "Active", dot: "bg-green-500", text: "text-green-700", bg: "bg-green-50" },
  disabled: { label: "Disabled", dot: "bg-red-500", text: "text-red-700", bg: "bg-red-50" },
  "checked-out": { label: "Checked out", dot: "bg-slate-400", text: "text-slate-600", bg: "bg-slate-100" },
  upcoming: { label: "Upcoming", dot: "bg-amber-500", text: "text-amber-700", bg: "bg-amber-50" },
};

const SORT_OPTIONS = {
  newest: { label: "Newest first", fn: (a, b) => b.joinedAt - a.joinedAt },
  oldest: { label: "Oldest first", fn: (a, b) => a.joinedAt - b.joinedAt },
  lastVisit: { label: "Last visit", fn: (a, b) => b.lastVisitAt - a.lastVisitAt },
  stays: { label: "Most stays", fn: (a, b) => b.totalStays - a.totalStays },
  name: { label: "Name (A–Z)", fn: (a, b) => a.name.localeCompare(b.name) },
};

function formatDate(ts) {
  if (!ts) return "—";
  return new Date(ts).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function initials(name) {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join("") || "?"
  );
}

function toCustomer(u) {
  const name = [u.firstName, u.lastName].filter(Boolean).join(" ") || "Unnamed customer";
  const joined = u.createdAt ? new Date(u.createdAt).getTime() : 0;
  const lv = new Date(u.lastVisit ?? u.createdAt).getTime();
  const lastVisit = Number.isNaN(lv) ? 0 : lv;
  return {
    id: u._id,
    name,
    email: u.email ?? "",
    phone: String(u.phone ?? u.phoneNumber ?? u.contactNumber ?? u.mobile ?? ""),
    address: typeof u.address === "string" ? u.address : "",
    joinedAt: Number.isNaN(joined) ? 0 : joined,
    totalStays: u.totalStays ?? 0, // no reservation data yet: placeholder
    lastVisitAt: lastVisit, // placeholder (account creation date) until real visit data exists
    status: u.status === "disabled" ? "disabled" : "active",
  };
}

async function fetchCustomers(signal) {
  const res = await fetch(apiUrl("admin/customers"), { signal });
  if (!res.ok) {
    const contentType = res.headers.get("content-type") || "";
    const details = contentType.includes("application/json")
      ? await res.json()
      : null;
    const message = typeof details?.message === "string" ? `: ${details.message}` : "";
    throw new Error(`Could not load customers (HTTP ${res.status})${message}.`);
  }
  const users = await res.json();
  if (!Array.isArray(users)) throw new Error("Customer API returned an unexpected response.");
  return users.map(toCustomer);
}

function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG["checked-out"];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${cfg.bg} ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

function CopyButton({ value, label }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable (e.g. non-HTTPS); ignore */
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${label}`}
      className="rounded px-1.5 py-0.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function DetailRow({ label, value, href, copyLabel }) {
  return (
    <div className="border-b border-slate-100 py-3 last:border-0">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 flex items-center justify-between gap-2 text-sm text-slate-800">
        {value ? (
          <>
            {href ? (
              <a href={href} className="min-w-0 break-all hover:underline">
                {value}
              </a>
            ) : (
              <span className="min-w-0 break-words">{value}</span>
            )}
            {copyLabel && <CopyButton value={value} label={copyLabel} />}
          </>
        ) : (
          <span className="text-slate-400">Not provided</span>
        )}
      </dd>
    </div>
  );
}

function DetailPanel({ customer, onClose }) {
  useEffect(() => {
    if (!customer) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [customer, onClose]);

  if (!customer) return null;
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Details for ${customer.name}`}
        className="relative flex w-full max-w-sm flex-col bg-white shadow-xl"
      >
        <div className="flex items-start justify-between border-b border-slate-200 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600">
              {initials(customer.name)}
            </div>
            <div>
              <h2 className="text-sm font-semibold">{customer.name}</h2>
              <div className="mt-1">
                <StatusBadge status={customer.status} />
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
          >
            Close
          </button>
        </div>
        <dl className="flex-1 overflow-y-auto px-4">
          <DetailRow label="Email" value={customer.email} href={`mailto:${customer.email}`} copyLabel="email" />
          <DetailRow label="Phone" value={customer.phone} href={`tel:${customer.phone}`} copyLabel="phone number" />
          <DetailRow label="Address" value={customer.address} />
          <DetailRow label="Total stays" value={String(customer.totalStays)} />
          <DetailRow label="Last visit" value={formatDate(customer.lastVisitAt)} />
          <DetailRow label="Account created" value={formatDate(customer.joinedAt)} />
          <DetailRow label="Customer ID" value={customer.id} copyLabel="customer ID" />
        </dl>
      </aside>
    </div>
  );
}

function SummaryBar({ total, active, disabled }) {
  const items = [
    { label: "Total customers", value: total },
    { label: "Active", value: active },
    { label: "Disabled", value: disabled },
  ];
  return (
    <dl className="grid grid-cols-3 divide-x divide-slate-200 rounded-lg border border-slate-200 bg-white">
      {items.map((i) => (
        <div key={i.label} className="px-4 py-3">
          <dt className="text-xs text-slate-500">{i.label}</dt>
          <dd className="mt-0.5 text-xl font-semibold tabular-nums">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Toolbar({ query, onQuery, status, onStatus, sort, onSort }) {
  const field =
    "rounded-md border border-slate-200 bg-white px-3 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200";
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <label className="relative flex-1">
        <span className="sr-only">Search customers</span>
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search by name, email or phone"
          className={`${field} w-full`}
        />
      </label>
      <label>
        <span className="sr-only">Filter by status</span>
        <select value={status} onChange={(e) => onStatus(e.target.value)} className={field}>
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
      </label>
      <label>
        <span className="sr-only">Sort customers</span>
        <select value={sort} onChange={(e) => onSort(e.target.value)} className={field}>
          {Object.entries(SORT_OPTIONS).map(([key, o]) => (
            <option key={key} value={key}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function MessageRow({ children }) {
  return (
    <tr>
      <td colSpan={5} className="px-4 py-12 text-center text-sm">
        {children}
      </td>
    </tr>
  );
}

function SkeletonRows() {
  return Array.from({ length: 5 }, (_, i) => (
    <tr key={i} className="border-b border-slate-100 last:border-0">
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 animate-pulse rounded-full bg-slate-200" />
          <div className="h-3 w-32 animate-pulse rounded bg-slate-200" />
        </div>
      </td>
      <td className="hidden px-4 py-3 md:table-cell">
        <div className="h-3 w-44 animate-pulse rounded bg-slate-200" />
      </td>
      <td className="px-4 py-3">
        <div className="h-3 w-8 animate-pulse rounded bg-slate-200" />
      </td>
      <td className="px-4 py-3">
        <div className="h-3 w-20 animate-pulse rounded bg-slate-200" />
      </td>
      <td className="px-4 py-3">
        <div className="ml-auto h-4 w-16 animate-pulse rounded-full bg-slate-200" />
      </td>
    </tr>
  ));
}

function CustomersTable({ customers, loading, error, onRetry, hasFilters, onClearFilters, onSelect }) {
  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-slate-100 text-xs text-slate-500">
          <th className="px-4 py-2 font-medium">Customer</th>
          <th className="hidden px-4 py-2 font-medium md:table-cell">Contact</th>
          <th className="px-4 py-2 font-medium">Total stays</th>
          <th className="px-4 py-2 font-medium">Last visit</th>
          <th className="px-4 py-2 text-right font-medium">Status</th>
        </tr>
      </thead>
      <tbody>
        {loading ? (
          <SkeletonRows />
        ) : error ? (
          <MessageRow>
            <p className="text-red-600">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
            >
              Try again
            </button>
          </MessageRow>
        ) : customers.length === 0 ? (
          <MessageRow>
            {hasFilters ? (
              <>
                <p className="text-slate-500">No customers match your search.</p>
                <button
                  type="button"
                  onClick={onClearFilters}
                  className="mt-3 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
                >
                  Clear filters
                </button>
              </>
            ) : (
              <p className="text-slate-500">No customers yet. They will appear here after they sign up.</p>
            )}
          </MessageRow>
        ) : (
          customers.map((c) => (
            <tr key={c.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <div
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600"
                  >
                    {initials(c.name)}
                  </div>
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelect(c)}
                      className="block max-w-full truncate text-left font-medium text-slate-800 hover:underline focus:outline-none focus-visible:underline"
                    >
                      {c.name}
                    </button>
                    <p className="truncate text-xs text-slate-500 md:hidden">{c.email}</p>
                  </div>
                </div>
              </td>
              <td className="hidden px-4 py-3 md:table-cell">
                {c.email ? (
                  <a href={`mailto:${c.email}`} className="block text-slate-600 hover:underline">
                    {c.email}
                  </a>
                ) : (
                  <span className="text-slate-400">No email</span>
                )}
                {c.phone ? (
                  <a href={`tel:${c.phone}`} className="block text-xs text-slate-500 hover:underline">
                    {c.phone}
                  </a>
                ) : (
                  <span className="block text-xs text-slate-400">No phone</span>
                )}
              </td>
              <td className="px-4 py-3 tabular-nums text-slate-600">{c.totalStays}</td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDate(c.lastVisitAt)}</td>
              <td className="px-4 py-3 text-right">
                <StatusBadge status={c.status} />
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

function Pagination({ page, pageCount, total, onPage }) {
  if (total === 0) return null;
  const from = (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const btn =
    "rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
      <p aria-live="polite">
        Showing {from}–{to} of {total}
      </p>
      <div className="flex items-center gap-2">
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </button>
        <span className="tabular-nums">
          {page} / {pageCount}
        </span>
        <button type="button" className={btn} disabled={page >= pageCount} onClick={() => onPage(page + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}

export default function Customers() {
  const navigate = useNavigate();
  const location = useLocation();
  const isStaff = readSessionUser()?.role === "staff";

  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const closePanel = useCallback(() => setSelected(null), []);

  const isManagementPage =
    location.pathname === "/api/admin/users" ||
    location.pathname === "/management" ||
    location.pathname === "/staff-management" ||
    location.pathname === "/file-management";

  const active =
    location.pathname === "/api/admin/customers" ||
    location.pathname === "/api/users" ||
    location.pathname === "/customers"
      ? "Customers"
      : isManagementPage
        ? "User Management"
        : "Dashboard";

  function handleNavigate(section) {
    const routes = {
      Customers: "/api/admin/customers",
      "User Management": "/api/admin/users",
      "Staff Management": "/api/admin/users",
      Management: "/api/admin/users",
      Capsule: "/api/admin/capsules",
      Reservation: "/api/admin/reservations",
      Settings: "/api/admin/settings",
      Reports: "/api/admin/reports",
      transactions: "/api/admin/reports",
    };
    navigate(routes[section] ?? "/api/admin/dashboard");
  }

  function handleStaffNavigate(section) {
    const routes = {
      Dashboard: "/api/staff/dashboard",
      StaffSpacesandServicesManagement: "/api/staff/service-management",
      StaffSpacesandServicesAvailability: "/api/staff/service-availability",
      StaffReservation: "/api/staff/reservations",
      StaffReservationHistory: "/api/staff/reservation-history",
      StaffQRScanner: "/api/staff/qr-scanner",
      StaffSystemLogs: "/api/staff/system-logs",
    };
    navigate(routes[section] ?? "/api/staff/dashboard");
  }

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        setCustomers(await fetchCustomers(controller.signal));
      } catch (err) {
        if (err.name === "AbortError") return;
        setError(err.message || "Could not load customers.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, []);

  const retryLoad = async () => {
    setLoading(true);
    setError("");
    try {
      setCustomers(await fetchCustomers());
    } catch (err) {
      setError(err.message || "Could not load customers.");
    } finally {
      setLoading(false);
    }
  };

  const counts = useMemo(() => {
    const disabled = customers.filter((c) => c.status === "disabled").length;
    return { total: customers.length, active: customers.length - disabled, disabled };
  }, [customers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers
      .filter((c) => status === "all" || c.status === status)
      .filter((c) => !q || c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q)
      )
      .sort(SORT_OPTIONS[sort].fn);
  }, [customers, query, status, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const hasFilters = query.trim() !== "" || status !== "all";

  // Any change to search, filter or sort returns to the first page.
  const withReset = (setter) => (value) => {
    setter(value);
    setPage(1);
  };

  function clearFilters() {
    setQuery("");
    setStatus("all");
    setPage(1);
  }

  return (
    <div className="flex min-h-dvh w-full bg-slate-50 text-slate-900">
      {isStaff ? (
        <StaffSidebar active="Customers" onNavigate={handleStaffNavigate} />
      ) : (
        <Sidebar active={active} onNavigate={handleNavigate} />
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {isStaff ? (
          <StaffHeader active="Customers" subtitle="Manage customer records and activity" />
        ) : (
          <Header active={active} />
        )}

        <main className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {!loading && !error && (
            <SummaryBar total={counts.total} active={counts.active} disabled={counts.disabled} />
          )}

          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold">Customer accounts</h2>
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                View all
              </button>
            </div>

            <div className="border-b border-slate-200 p-4">
              <Toolbar
                query={query}
                onQuery={withReset(setQuery)}
                status={status}
                onStatus={withReset(setStatus)}
                sort={sort}
                onSort={withReset(setSort)}
              />
            </div>

            <div className="overflow-x-auto">
              <CustomersTable
                customers={visible}
                loading={loading}
                error={error}
                onRetry={retryLoad}
                hasFilters={hasFilters}
                onClearFilters={clearFilters}
                onSelect={setSelected}
              />
            </div>

            {!loading && !error && (
              <Pagination
                page={currentPage}
                pageCount={pageCount}
                total={filtered.length}
                onPage={setPage}
              />
            )}
          </div>
        </main>

        <DetailPanel customer={selected} onClose={closePanel} />
      </div>
    </div>
  );
}