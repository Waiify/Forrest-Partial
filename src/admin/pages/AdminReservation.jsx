import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CalendarClock,
  CalendarDays,
  BarChart3,
  Check,
  ChevronDown,
  Clock3,
  CreditCard,
  Eye,
  AlertTriangle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  UserRound,
  X,
} from "lucide-react";

import Header from "../components/AdminHeader.jsx";
import Sidebar from "../components/Adminsidebar.jsx";
import useRecordEditLock from "../../hooks/useRecordEditLock.js";
import Swal from "sweetalert2";
import { API_ROOT as API } from "../../services/apiUrl.js";

const STATUSES = ["Pending", "Confirmed", "Checked in", "Completed", "Cancelled"];
const BOOKABLE_CAPSULE_STATUSES = ["Available", "Reserved"];
const OVERDUE_STATUSES = ["Checked in", "Completed"];
const RESCHEDULABLE_STATUSES = ["Pending", "Confirmed"];

const STATUS_STYLES = {
  Pending: "bg-amber-50 text-amber-700",
  Confirmed: "bg-emerald-50 text-emerald-700", 
  "Checked in": "bg-blue-50 text-blue-700",
  Completed: "bg-slate-100 text-slate-600",
  Cancelled: "bg-red-50 text-red-700",
};

const PAYMENT_STATUS_STYLES = {
  Unpaid: "bg-red-50 text-red-700",
  Paid: "bg-emerald-50 text-emerald-700",
  Refunded: "bg-purple-50 text-purple-700",
};

const PAYMENT_STATUSES = ["Unpaid", "Paid", "Refunded"];

const inputClass =
  "h-10 w-full rounded-lg border border-[#CFE3D9] bg-white px-3 text-sm text-[#0B3B2A] outline-none focus:border-[#2F9E7A] focus:ring-2 focus:ring-[#2F9E7A]/25";

function showReservationNotice(icon, title, text) {
  return Swal.fire({
    icon,
    title,
    text,
    width: 340,
    padding: "0.75rem",
    customClass: {
      popup: "!rounded-xl !text-sm",
      title: "!text-base",
      htmlContainer: "!text-sm",
    },
    confirmButtonColor: "#2F9E7A",
  });
}

// Handles API responses and reports request errors.
async function readResponse(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || "The request failed.");
    error.status = response.status;
    error.code = data.code;
    throw error;
  }
  return data;
}

function apiFetch(url, options = {}) {
  const token = sessionStorage.getItem("token");
  return fetch(url, {
    ...options,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
}

async function fetchCapsules() {
  return apiFetch(`${API}/admin/capsules?archived=false&scope=all`).then(readResponse);
}

async function fetchReservationData() {
  const [reservations, customers, allCapsules] = await Promise.all([
    apiFetch(`${API}/admin/reservations`).then(readResponse),
    apiFetch(`${API}/admin/customers`).then(readResponse),
    fetchCapsules(),
  ]);
  return {
    reservations,
    customers,
    allCapsules,
    bookableCapsules: allCapsules.filter((capsule) =>
      BOOKABLE_CAPSULE_STATUSES.includes(capsule.status)
    ),
  };
}

// Functions for consistent date, time, and currency formatting.
function localDateTimeValue(value) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

function formatTime(value) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatCurrency(value) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function sumPrice(list) {
  return list.reduce((total, item) => total + (Number(item.totalPrice) || 0), 0);
}

function isHistoricalReservation(reservation, now = Date.now()) {
  return (
    ["Completed", "Cancelled", "Declined", "Rejected"].includes(reservation.status) ||
    new Date(reservation.endAt).getTime() <= now
  );
}

function findReservationConflicts(reservations, now) {
  const reservationsByCapsule = new Map();

  reservations.forEach((reservation) => {
    if (["Completed", "Cancelled"].includes(reservation.status)) return;

    const start = new Date(reservation.startAt).getTime();
    const end = new Date(reservation.endAt).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end || end <= now) return;

    const capsuleReservations = reservationsByCapsule.get(reservation.capsuleId) || [];
    capsuleReservations.push({ reservation, start, end });
    reservationsByCapsule.set(reservation.capsuleId, capsuleReservations);
  });

  const conflicts = new Map();
  reservationsByCapsule.forEach((capsuleReservations) => {
    capsuleReservations.sort((a, b) => a.start - b.start);

    capsuleReservations.forEach((current, index) => {
      for (let nextIndex = index + 1; nextIndex < capsuleReservations.length; nextIndex += 1) {
        const next = capsuleReservations[nextIndex];
        if (next.start >= current.end) break;
        if (next.end <= current.start) continue;

        const currentConflicts = conflicts.get(current.reservation._id) || [];
        currentConflicts.push(next.reservation);
        conflicts.set(current.reservation._id, currentConflicts);

        const nextConflicts = conflicts.get(next.reservation._id) || [];
        nextConflicts.push(current.reservation);
        conflicts.set(next.reservation._id, nextConflicts);
      }
    });
  });

  return conflicts;
}

// Component for displaying reservation summary statistics.
function StatCard({ label, value, detail, tint }) {
  return (
    <section className="rounded-2xl border border-[#DCEBE3] bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-[#6F8E7F]">{label}</p>
      <p className="mt-2 text-3xl font-bold text-[#0B3B2A]">{value}</p>
      <p className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tint}`}>
        {detail}
      </p>
    </section>
  );
}

function MetricBar({ label, value, maxValue, tint = "bg-[#2F9E7A]" }) {
  const width = maxValue > 0 ? (value / maxValue) * 100 : 0;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
        <span className="truncate text-[#315D49]">{label}</span>
        <span className="shrink-0 font-semibold text-[#0B3B2A]">{value}</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-[#EAF4EE]"
        role="meter"
        aria-label={`${label}: ${value}`}
        aria-valuemin={0}
        aria-valuemax={maxValue || 1}
        aria-valuenow={value}
      >
        <div className={`h-full rounded-full ${tint}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function ReservationAnalytics({ reservations, capsuleNames }) {
  const monthlyBookings = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
      return {
        key: `${date.getFullYear()}-${date.getMonth()}`,
        label: new Intl.DateTimeFormat(undefined, { month: "short" }).format(date),
        count: 0,
      };
    });
    const countsByMonth = new Map(months.map((month) => [month.key, month]));

    reservations.forEach((reservation) => {
      const createdAt = new Date(reservation.createdAt || reservation.startAt);
      if (Number.isNaN(createdAt.getTime())) return;
      const month = countsByMonth.get(`${createdAt.getFullYear()}-${createdAt.getMonth()}`);
      if (month) month.count += 1;
    });

    return months;
  }, [reservations]);

  const statusCounts = useMemo(
    () =>
      STATUSES.map((status) => ({
        label: status,
        count: reservations.filter((reservation) => reservation.status === status).length,
      })),
    [reservations]
  );

  const paymentCounts = useMemo(
    () =>
      PAYMENT_STATUSES.map((status) => ({
        label: status,
        count: reservations.filter(
          (reservation) => (reservation.paymentStatus || "Unpaid") === status
        ).length,
      })),
    [reservations]
  );

  const capsuleCounts = useMemo(() => {
    const counts = new Map();
    reservations.forEach((reservation) => {
      const id = reservation.capsuleId || "unknown";
      counts.set(id, (counts.get(id) || 0) + 1);
    });
    return [...counts.entries()]
      .map(([id, count]) => ({
        label: capsuleNames[id] || id,
        count,
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .slice(0, 5);
  }, [reservations, capsuleNames]);

  const maxMonthlyBookings = Math.max(...monthlyBookings.map((month) => month.count), 1);
  const maxStatusCount = Math.max(...statusCounts.map((status) => status.count), 1);
  const maxPaymentCount = Math.max(...paymentCounts.map((payment) => payment.count), 1);
  const maxCapsuleCount = Math.max(...capsuleCounts.map((capsule) => capsule.count), 1);

  return (
    <section aria-labelledby="reservation-analytics-title" className="space-y-4">
      <div>
        <h3 id="reservation-analytics-title" className="text-lg font-bold text-[#0B3B2A]">
          Reservation analytics
        </h3>
        <p className="mt-1 text-sm text-[#6F8E7F]">
          Booking trends and current status breakdowns across all reservations.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-[#DCEBE3] bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-5 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#2F8060]" />
            <div>
              <h4 className="font-semibold text-[#0B3B2A]">Monthly bookings</h4>
              <p className="text-xs text-[#6F8E7F]">Created in the last six months</p>
            </div>
          </div>
          <div
            className="grid min-h-40 grid-cols-6 items-end gap-3"
            role="img"
            aria-label="Monthly reservation counts for the last six months"
          >
            {monthlyBookings.map((month) => (
              <div key={month.key} className="flex h-full flex-col items-center justify-end gap-2">
                <span className="text-xs font-semibold text-[#315D49]">{month.count}</span>
                <div className="flex h-24 w-full items-end rounded-t-md bg-[#F3F9F5]">
                  <div
                    className="w-full rounded-t-md bg-[#2F9E7A] transition-all"
                    style={{
                      height: `${month.count ? Math.max((month.count / maxMonthlyBookings) * 100, 5) : 0}%`,
                    }}
                  />
                </div>
                <span className="text-xs text-[#6F8E7F]">{month.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[#DCEBE3] bg-white p-5 shadow-sm">
          <h4 className="font-semibold text-[#0B3B2A]">Booking status</h4>
          <p className="mb-5 mt-1 text-xs text-[#6F8E7F]">Current reservations by status</p>
          <div className="space-y-4">
            {statusCounts.map((status) => (
              <MetricBar
                key={status.label}
                label={status.label}
                value={status.count}
                maxValue={maxStatusCount}
                tint={
                  status.label === "Cancelled"
                    ? "bg-red-400"
                    : status.label === "Pending"
                    ? "bg-amber-400"
                    : status.label === "Completed"
                    ? "bg-slate-400"
                    : "bg-[#2F9E7A]"
                }
              />
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[#DCEBE3] bg-white p-5 shadow-sm">
          <h4 className="font-semibold text-[#0B3B2A]">Payment status</h4>
          <p className="mb-5 mt-1 text-xs text-[#6F8E7F]">Current payment breakdown</p>
          <div className="space-y-4">
            {paymentCounts.map((payment) => (
              <MetricBar
                key={payment.label}
                label={payment.label}
                value={payment.count}
                maxValue={maxPaymentCount}
                tint={
                  payment.label === "Paid"
                    ? "bg-[#2F9E7A]"
                    : payment.label === "Refunded"
                    ? "bg-purple-400"
                    : "bg-red-400"
                }
              />
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[#DCEBE3] bg-white p-5 shadow-sm lg:col-span-2">
          <h4 className="font-semibold text-[#0B3B2A]">Most booked services</h4>
          <p className="mb-5 mt-1 text-xs text-[#6F8E7F]">Top five by reservation count</p>
          {capsuleCounts.length === 0 ? (
            <p className="rounded-lg bg-[#F5FAF7] px-4 py-6 text-center text-sm text-[#6F8E7F]">
              Service analytics will appear when reservations are available.
            </p>
          ) : (
            <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {capsuleCounts.map((capsule) => (
                <MetricBar
                  key={capsule.label}
                  label={capsule.label}
                  value={capsule.count}
                  maxValue={maxCapsuleCount}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

function ReservationDetailsModal({ reservation, capsuleName, onClose }) {
  if (!reservation) return null;

  const paymentStatus = reservation.paymentStatus || "Unpaid";
  const bookingStatusStyle =
    STATUS_STYLES[reservation.status] || "bg-slate-100 text-slate-600";
  const paymentStatusStyle =
    PAYMENT_STATUS_STYLES[paymentStatus] || "bg-slate-100 text-slate-600";
  const details = [
    ["Reservation ID", reservation._id, CreditCard],
    ["Customer", reservation.guestName, UserRound],
    ["Email", reservation.guestEmail, UserRound],
    ["Service", capsuleName, CalendarDays],
    ["Date", formatDate(reservation.startAt), CalendarDays],
    ["Time", `${formatTime(reservation.startAt)} – ${formatTime(reservation.endAt)}`, Clock3],
    [
      "Duration",
      `${reservation.durationHours} ${reservation.durationHours === 1 ? "hour" : "hours"}`,
      Clock3,
    ],
    ["Rate", `${formatCurrency(reservation.pricePerHour)} per hour`, CreditCard],
    ["Total", formatCurrency(reservation.totalPrice), CreditCard],
    [
      "Created",
      reservation.createdAt ? formatDate(reservation.createdAt) : "Unavailable",
      CalendarClock,
    ],
    [
      "Last updated",
      reservation.updatedAt ? formatDate(reservation.updatedAt) : "Unavailable",
      CalendarClock,
    ],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04281A]/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="reservation-details-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-[#DCEBE3] px-6 py-5">
          <div>
            <h2 id="reservation-details-title" className="text-lg font-semibold text-[#0B3B2A]">
              Reservation details
            </h2>
            <p className="mt-1 text-sm text-[#5F7F70]">
              Review the customer and booking record.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reservation details"
            className="rounded-lg p-1.5 text-[#5F7F70] hover:bg-[#EAF4EE]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 px-6 pt-5">
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${bookingStatusStyle}`}>
            {reservation.status}
          </span>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${paymentStatusStyle}`}>
            {paymentStatus}
          </span>
        </div>

        <dl className="grid gap-3 px-6 py-5 sm:grid-cols-2">
          {details.map(([label, value, Icon], index) => {
            return (
              <div
                key={label}
                className={`rounded-xl bg-[#F5FAF7] p-4 ${index === 0 ? "sm:col-span-2" : ""}`}
              >
                <dt className="flex items-center gap-2 text-xs font-medium text-[#6F8E7F]">
                  <Icon className="h-4 w-4 text-[#2F8060]" />
                  {label}
                </dt>
                <dd className="mt-2 break-words text-sm font-semibold text-[#0B3B2A]">
                  {value || "Unavailable"}
                </dd>
              </div>
            );
          })}
        </dl>

        <div className="flex justify-end border-t border-[#DCEBE3] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#2F9E7A] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#2a8f6f]"
          >
            Close
          </button>
        </div>
      </section>
    </div>
  );
}

// Form component for creating or editing a reservation.
function ReservationModal({ reservation, customers, capsules, onClose, onSave, saving }) {
  const isEdit = Boolean(reservation);
  const { lock, acquire, release, completeSave, getSaveErrorMessage } = useRecordEditLock("reservations");
  const initialStart = isEdit ? localDateTimeValue(reservation.startAt) : "";
  const [form, setForm] = useState(() => isEdit
    ? {
        customerId: String(reservation.customerId || ""),
        capsuleId: reservation.capsuleId || "",
        startAt: initialStart,
        durationHours: String(reservation.durationHours ?? 1),
        status: reservation.status,
      }
    : {
        customerId: "",
        capsuleId: "",
        startAt: "",
        durationHours: "1",
        status: "Pending",
      });

  // Customer search state (for new reservations only)
  const [customerSearch, setCustomerSearch] = useState("");
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const customerSearchRef = useRef(null);
  const [serviceMenuOpen, setServiceMenuOpen] = useState(false);
  const serviceMenuRef = useRef(null);

  const filteredCustomers = useMemo(() => {
    const trimmed = customerSearch.trim();
    if (!trimmed) return [];
    const terms = trimmed.toLowerCase().split(/\s+/);
    return customers.filter((customer) => {
      const fullName = `${customer.firstName} ${customer.lastName}`.toLowerCase();
      const email = (customer.email || "").toLowerCase();
      return terms.every(
        (term) => fullName.includes(term) || email.includes(term)
      );
    });
  }, [customers, customerSearch]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => String(c._id) === form.customerId),
    [customers, form.customerId]
  );

  const selectedService = useMemo(
    () => capsules.find((c) => c.capsuleId === form.capsuleId),
    [capsules, form.capsuleId]
  );

  useEffect(() => {
    if (isEdit) void acquire(reservation._id);
  }, [acquire, isEdit, reservation?._id]);

  const closeModal = useCallback(() => {
    void release();
    onClose();
  }, [release, onClose]);

  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && closeModal();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeModal]);

  useEffect(() => {
    if (lock.error) void showReservationNotice("error", "Reservation locked", lock.error);
  }, [lock.error]);

  // Close dropdowns when clicking outside
  useEffect(() => {
    if (!showCustomerDropdown && !serviceMenuOpen) return;
    const onClickOutside = (event) => {
      if (customerSearchRef.current && !customerSearchRef.current.contains(event.target)) {
        setShowCustomerDropdown(false);
      }
      if (serviceMenuRef.current && !serviceMenuRef.current.contains(event.target)) {
        setServiceMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [showCustomerDropdown, serviceMenuOpen]);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function selectCustomer(customer) {
    update("customerId", String(customer._id));
    setCustomerSearch(`${customer.firstName} ${customer.lastName}`);
    setShowCustomerDropdown(false);
  }

  function clearCustomer() {
    update("customerId", "");
    setCustomerSearch("");
  }

  async function submit(event) {
    event.preventDefault();
    const hours = Number(form.durationHours);
    if ((!isEdit && !form.customerId) || !form.capsuleId || !form.startAt) {
      void showReservationNotice("warning", "Missing information", "Choose a customer, service, and start time.");
      return;
    }
    if (!Number.isFinite(hours) || hours < 0.5 || hours > 24) {
      void showReservationNotice("warning", "Invalid duration", "Duration must be between 0.5 and 24 hours.");
      return;
    }
    if (Number.isNaN(new Date(form.startAt).getTime())) {
      void showReservationNotice("warning", "Invalid date", "Enter a valid start date and time.");
      return;
    }
    const startChanged = !isEdit || form.startAt !== initialStart;
    if (startChanged && form.startAt < localDateTimeValue(new Date())) {
      void showReservationNotice("warning", "Choose a future time", "Past dates and times can't be selected. Choose a time from now onward.");
      return;
    }

    try {
      await onSave(isEdit ? {
        capsuleId: form.capsuleId,
        startAt: new Date(form.startAt).toISOString(),
        durationHours: hours,
      } : {
          customerId: form.customerId,
          capsuleId: form.capsuleId,
          startAt: new Date(form.startAt).toISOString(),
          durationHours: hours,
          status: form.status,
        });
      if (isEdit) {
          completeSave();
        onClose();
      }
    } catch (err) {
      void showReservationNotice("error", "Could not save reservation", getSaveErrorMessage(err));
    }
  }

 return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04281A]/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => event.target === event.currentTarget && closeModal()}
    >
      <form
        onSubmit={submit}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-labelledby="reservation-form-title"
        className="w-full max-w-xl rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-[#DCEBE3] px-6 py-5">
          <div>
            <h2 id="reservation-form-title" className="text-lg font-semibold text-[#0B3B2A]">
              {isEdit ? "Edit reservation" : "New reservation"}
            </h2>
            <p className="mt-1 text-sm text-[#5F7F70]">
              {isEdit
                ? "Update the service, date, time, or duration."
                : "Type the customer\u2019s name, or pick an existing customer from the list."}
            </p>
          </div>
          <button
            type="button"
            onClick={closeModal}
            aria-label="Close"
            className="rounded-lg p-1.5 text-[#5F7F70] hover:bg-[#EAF4EE]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
 
        <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
          {isEdit ? (
            <div className="block sm:col-span-2">
              <span className="mb-1.5 block text-sm font-medium text-[#0B3B2A]">Customer</span>
              <div className={`${inputClass} flex items-center truncate`} aria-readonly="true">
                {reservation.guestName} · {reservation.guestEmail}
              </div>
            </div>
          ) : (
            <div className="relative block sm:col-span-2" ref={customerSearchRef}>
              <span className="mb-1.5 block text-sm font-medium text-[#0B3B2A]">Customer name</span>
              {form.customerId && selectedCustomer ? (
                <div className={`${inputClass} flex items-center justify-between gap-2`}>
                  <span className="truncate">
                    {selectedCustomer.firstName} {selectedCustomer.lastName} · {selectedCustomer.email}
                  </span>
                  <button
                    type="button"
                    onClick={clearCustomer}
                    className="shrink-0 rounded p-0.5 text-[#6F8E7F] hover:bg-[#EAF4EE] hover:text-[#0B3B2A]"
                    aria-label="Clear selected customer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <>
                  <input
                    className={inputClass}
                    type="text"
                    placeholder="Type a name or search existing customers"
                    value={customerSearch}
                    onChange={(event) => {
                      setCustomerSearch(event.target.value);
                      setShowCustomerDropdown(true);
                      if (form.customerId) update("customerId", "");
                    }}
                    onFocus={() => {
                      if (customerSearch.trim()) setShowCustomerDropdown(true);
                    }}
                    autoComplete="off"
                  />
                  {showCustomerDropdown && customerSearch.trim().length > 0 && (
                    <ul className="absolute left-0 right-0 z-10 mt-1 max-h-48 overflow-y-auto rounded-lg border border-[#CFE3D9] bg-white shadow-lg">
                      {filteredCustomers.length === 0 ? (
                        <li className="px-3 py-3 text-sm text-[#6F8E7F]">
                          No customers found.
                        </li>
                      ) : (
                        filteredCustomers.map((customer) => (
                          <li key={customer._id}>
                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-[#EAF4EE]"
                              onMouseDown={(event) => {
                                event.preventDefault();
                                selectCustomer(customer);
                              }}
                            >
                              <UserRound className="h-4 w-4 shrink-0 text-[#6F8E7F]" />
                              <span className="truncate">
                                <span className="font-medium text-[#0B3B2A]">
                                  {customer.firstName} {customer.lastName}
                                </span>
                                <span className="ml-1 text-[#6F8E7F]">· {customer.email}</span>
                              </span>
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  )}
                </>
              )}
            </div>
          )}
          <div className="relative block" ref={serviceMenuRef}>
            <span className="mb-1.5 block text-sm font-medium text-[#0B3B2A]">Service</span>
            <button
              type="button"
              onClick={() => setServiceMenuOpen((open) => !open)}
              aria-expanded={serviceMenuOpen}
              aria-haspopup="listbox"
              className={`${inputClass} flex items-center justify-between gap-2 text-left`}
            >
              <span className={`truncate ${selectedService ? "text-[#0B3B2A]" : "text-[#6F8E7F]"}`}>
                {selectedService
                  ? `${selectedService.capsuleName} · ${formatCurrency(selectedService.pricePerHour)}/hr`
                  : "Select a service"}
              </span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-[#5F7F70] transition-transform ${serviceMenuOpen ? "rotate-180" : ""}`} />
            </button>
            {serviceMenuOpen && (
              <ul
                role="listbox"
                aria-label="Service"
                className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-lg border border-[#CFE3D9] bg-white py-1 text-sm shadow-lg"
              >
                {capsules.length === 0 ? (
                  <li className="px-3 py-2 text-[#6F8E7F]">No services available.</li>
                ) : (
                  capsules.map((capsule) => {
                    const selected = capsule.capsuleId === form.capsuleId;
                    return (
                      <li key={capsule.capsuleId}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            update("capsuleId", capsule.capsuleId);
                            setServiceMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between px-3 py-2 text-left hover:bg-[#EAF4EE] ${
                            selected ? "bg-[#EAF4EE] font-semibold text-[#0B3B2A]" : "text-[#0B3B2A]"
                          }`}
                        >
                          <span className="truncate">{capsule.capsuleName}</span>
                          <span className="ml-2 shrink-0 text-xs text-[#5F7F70]">
                            {formatCurrency(capsule.pricePerHour)}/hr
                          </span>
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            )}
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-[#0B3B2A]">Start date and time</span>
            <input
              className={inputClass}
              type="datetime-local"
              min={!isEdit ? localDateTimeValue(new Date()) : undefined}
              value={form.startAt}
              onChange={(event) => update("startAt", event.target.value)}
              required
            />
            {!isEdit && (
              <span className="mt-1 block text-xs text-[#6F8E7F]">
                Past dates and times can't be selected.
              </span>
            )}
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-[#0B3B2A]">Duration (hours)</span>
            <input
              className={inputClass}
              type="number"
              min="0.5"
              max="24"
              step="0.5"
              value={form.durationHours}
              onChange={(event) => update("durationHours", event.target.value)}
              required
            />
          </label>
          {!isEdit && (
            <label className="block sm:col-span-2">
              <span className="mb-1.5 block text-sm font-medium text-[#0B3B2A]">Initial status</span>
              <select
                className={inputClass}
                value={form.status}
                onChange={(event) => update("status", event.target.value)}
              >
                <option>Pending</option>
                <option>Confirmed</option>
              </select>
            </label>
          )}
        </div>
 
        <div className="flex justify-end gap-2 border-t border-[#DCEBE3] px-6 py-4">
          <button
            type="button"
            onClick={closeModal}
            className="rounded-lg px-4 py-2 text-sm font-medium text-[#5F7F70] hover:bg-[#F3F9F5]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={
              saving ||
              (!isEdit && !form.customerId) ||
              capsules.length === 0 ||
              (isEdit && ["acquiring", "error", "lost"].includes(lock.status))
            }
            className="rounded-lg bg-[#2F9E7A] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#2a8f6f] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving..." : isEdit ? "Save changes" : "Create reservation"}
          </button>
        </div>
      </form>
    </div>
  );
}
 
// Form component for moving an existing reservation to a new date, time, or duration.
function RescheduleModal({ reservation, capsuleName, onClose, onSave, saving }) {
  const { lock, acquire, release, completeSave, getSaveErrorMessage } = useRecordEditLock("reservations");
  // If the current booking is already in the past, start the field empty
  // so the admin has to pick a valid (current or future) time.
  const initialStart = localDateTimeValue(reservation.startAt);
  const nowValue = localDateTimeValue(new Date());

  const [form, setForm] = useState({
    startAt: initialStart < nowValue ? "" : initialStart,
    durationHours: String(reservation.durationHours ?? 1),
  });
  useEffect(() => {
    void acquire(reservation._id);
  }, [acquire, reservation._id]);

  const closeModal = useCallback(() => {
    void release();
    onClose();
  }, [release, onClose]);

  // Earliest selectable value: the current minute. Recomputed on every render.
  const minStart = localDateTimeValue(new Date());

  // Close with Escape.
  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && closeModal();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeModal]);

  useEffect(() => {
    if (lock.error) void showReservationNotice("error", "Reservation locked", lock.error);
  }, [lock.error]);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    const hours = Number(form.durationHours);
    if (!form.startAt) {
      void showReservationNotice("warning", "Missing start time", "Choose a new start date and time.");
      return;
    }
    if (Number.isNaN(new Date(form.startAt).getTime())) {
      void showReservationNotice("warning", "Invalid date", "Enter a valid start date and time.");
      return;
    }
    if (!Number.isFinite(hours) || hours < 0.5 || hours > 24) {
      void showReservationNotice("warning", "Invalid duration", "Duration must be between 0.5 and 24 hours.");
      return;
    }
    if (form.startAt < localDateTimeValue(new Date())) {
      void showReservationNotice("warning", "Choose a future time", "Past dates and times can't be selected. Choose a time from now onward.");
      return;
    }

    const unchanged =
      new Date(form.startAt).getTime() === new Date(reservation.startAt).getTime() &&
      hours === Number(reservation.durationHours);
    if (unchanged) {
      void showReservationNotice("warning", "No changes made", "Pick a different date, time, or duration to reschedule.");
      return;
    }

    try {
      await onSave({
        startAt: new Date(form.startAt).toISOString(),
        durationHours: hours,
      });
      completeSave();
      onClose();
    } catch (err) {
      void showReservationNotice("error", "Could not reschedule reservation", getSaveErrorMessage(err));
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04281A]/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => event.target === event.currentTarget && closeModal()}
    >
      <form
        onSubmit={submit}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-labelledby="reschedule-form-title"
        className="w-full max-w-lg rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-[#DCEBE3] px-6 py-5">
          <div>
            <h2 id="reschedule-form-title" className="text-lg font-semibold text-[#0B3B2A]">
              Reschedule reservation
            </h2>
            <p className="mt-1 text-sm text-[#5F7F70]">
              {reservation.guestName} · {capsuleName}
            </p>
          </div>
          <button
            type="button"
            onClick={closeModal}
            aria-label="Close"
            className="rounded-lg p-1.5 text-[#5F7F70] hover:bg-[#EAF4EE]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
          <div className="rounded-lg bg-[#F3F9F5] px-3 py-2.5 text-sm text-[#315D49] sm:col-span-2">
            <span className="font-semibold">Current booking: </span>
            {formatDate(reservation.startAt)}, {formatTime(reservation.startAt)} –{" "}
            {formatTime(reservation.endAt)}
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-[#0B3B2A]">New start date and time</span>
            {/* min = now, so past dates and times can't be picked in the calendar */}
            <input
              className={inputClass}
              type="datetime-local"
              min={minStart}
              value={form.startAt}
              onChange={(event) => update("startAt", event.target.value)}
              required
            />
            <span className="mt-1 block text-xs text-[#6F8E7F]">
              Past dates and times can't be selected.
            </span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-[#0B3B2A]">Duration (hours)</span>
            <input
              className={inputClass}
              type="number"
              min="0.5"
              max="24"
              step="0.5"
              value={form.durationHours}
              onChange={(event) => update("durationHours", event.target.value)}
              required
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#DCEBE3] px-6 py-4">
          <button
            type="button"
            onClick={closeModal}
            className="rounded-lg px-4 py-2 text-sm font-medium text-[#5F7F70] hover:bg-[#F3F9F5]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || ["acquiring", "error", "lost"].includes(lock.status)}
            className="rounded-lg bg-[#2F9E7A] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#2a8f6f] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save new schedule"}
          </button>
        </div>
      </form>
    </div>
  );
}

// Main admin page for viewing, creating, filtering, and updating reservations.
export default function AdminReservation() {
  const navigate = useNavigate();
  const [reservations, setReservations] = useState([]);
  const [filteredRows, setFilteredRows] = useState([]);
  const [listError, setListError] = useState("");
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [customers, setCustomers] = useState([]);
  const [allCapsules, setAllCapsules] = useState([]);
  const [bookableCapsules, setBookableCapsules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const setActionError = (message) => {
    if (message) void showReservationNotice("error", "Reservation action failed", message);
  };
  const setActionSuccess = (message) => {
    if (message) void showReservationNotice("success", "Reservation updated", message);
  };
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingReservation, setEditingReservation] = useState(null);
  const [rescheduling, setRescheduling] = useState(null);
  const [viewingReservation, setViewingReservation] = useState(null);
  const [reservationView, setReservationView] = useState("all");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [capsuleFilter, setCapsuleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [conflictsOnly, setConflictsOnly] = useState(false);

  function applyData(data) {
    setReservations(data.reservations);
    setCustomers(data.customers);
    setAllCapsules(data.allCapsules);
    setBookableCapsules(data.bookableCapsules);
  }

  // Retrieves the latest reservation, customer, and capsule data.
  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      applyData(await fetchReservationData());
    } catch (err) {
      const message = err.message || "Could not load reservation data.";
      setError(message);
      if (err.status !== 429) {
        void showReservationNotice("error", "Could not load reservations", message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let current = true;
    fetchReservationData()
      .then((data) => {
        if (current) applyData(data);
      })
      .catch((err) => {
        if (current) {
          const message = err.message || "Could not load reservation data.";
          setError(message);
          if (err.status !== 429) {
            void showReservationNotice("error", "Could not load reservations", message);
          }
        }
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const params = new URLSearchParams({ sort: "-created_at" });
      if (search.trim()) params.set("search", search.trim());
      if (capsuleFilter !== "all") params.set("capsule_id", capsuleFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (paymentFilter !== "all") params.set("payment_status", paymentFilter);
      if (dateFilter) {
        const start = new Date(`${dateFilter}T00:00:00`);
        const end = new Date(start);
        end.setDate(end.getDate() + 1);
        params.set("start_after", start.toISOString());
        params.set("start_before", end.toISOString());
      }

      try {
        const rows = await readResponse(
          await apiFetch(`${API}/admin/reservations?${params}`, { signal: controller.signal })
        );
        if (!Array.isArray(rows)) throw new Error("Invalid reservation list response.");
        if (!controller.signal.aborted) {
          setFilteredRows(rows);
          setListError("");
        }
      } catch (err) {
        if (!controller.signal.aborted) setListError(err.message || "Could not filter reservations.");
      }
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [reservations, search, dateFilter, capsuleFilter, statusFilter, paymentFilter]);

  useEffect(() => {
    const nextEndAt = reservations.reduce((next, reservation) => {
      if (["Completed", "Cancelled"].includes(reservation.status)) return next;
      const endAt = new Date(reservation.endAt).getTime();
      return endAt > currentTime ? Math.min(next, endAt) : next;
    }, Infinity);

    if (!Number.isFinite(nextEndAt)) return undefined;

    const timeout = window.setTimeout(
      () => setCurrentTime(Date.now()),
      Math.min(nextEndAt - currentTime, 2_147_000_000)
    );
    return () => window.clearTimeout(timeout);
  }, [reservations, currentTime]);

  async function refreshCapsules() {
    try {
      const capsules = await fetchCapsules();
      setAllCapsules(capsules);
      setBookableCapsules(
        capsules.filter((capsule) => BOOKABLE_CAPSULE_STATUSES.includes(capsule.status))
      );
    } catch (err) {
      setActionError(err.message || "Could not refresh capsules.");
    }
  }

  function handleNavigate(section) {
    if (section === "Customers") return navigate("/api/admin/customers");
    if (section === "Settings") return navigate("/api/admin/settings");
    if (section === "Capsule") return navigate("/api/admin/capsules");
    if (section === "Reservation") return navigate("/api/admin/reservations");
    if (section === "User Management" || section === "Staff Management" || section === "Management") return navigate("/api/admin/users");
    if (section === "Reports" || section === "transactions") return navigate("/api/admin/reports");
    return navigate("/api/admin/dashboard");
  }

  const capsuleNames = useMemo(
    () => Object.fromEntries(allCapsules.map((capsule) => [capsule.capsuleId, capsule.capsuleName])),
    [allCapsules]
  );
  const editableCapsules = useMemo(
    () => editingReservation
      ? allCapsules.filter((capsule) =>
          BOOKABLE_CAPSULE_STATUSES.includes(capsule.status) ||
          capsule.capsuleId === editingReservation.capsuleId
        )
      : bookableCapsules,
    [allCapsules, bookableCapsules, editingReservation]
  );

  const reservationConflicts = useMemo(
    () => findReservationConflicts(reservations, currentTime),
    [reservations, currentTime]
  );

  const filteredReservations = useMemo(
    () => filteredRows.filter(
      (reservation) => !conflictsOnly || reservationConflicts.has(reservation._id)
    ),
    [filteredRows, conflictsOnly, reservationConflicts]
  );

  const activeReservations = useMemo(
    () => reservations.filter((reservation) => !isHistoricalReservation(reservation, currentTime)),
    [reservations, currentTime]
  );
  const historyReservations = useMemo(
    () => reservations.filter((reservation) => isHistoricalReservation(reservation, currentTime)),
    [reservations, currentTime]
  );
  const visibleReservations = useMemo(() => {
    const list =
      reservationView === "history"
        ? filteredReservations.filter((reservation) =>
            isHistoricalReservation(reservation, currentTime)
          )
        : filteredReservations.filter(
            (reservation) => !isHistoricalReservation(reservation, currentTime)
          );
    return list;
  }, [filteredReservations, reservationView, currentTime]);

  const pendingCount = reservations.filter((item) => item.status === "Pending").length;
  const billable = reservations.filter((item) => item.status !== "Cancelled");
  const paidCount = billable.filter((item) => item.paymentStatus === "Paid").length;
  const collected = sumPrice(reservations.filter((item) => item.paymentStatus === "Paid"));
  const refunded = sumPrice(reservations.filter((item) => item.paymentStatus === "Refunded"));
  const netRevenue = collected - refunded;
  const outstanding = sumPrice(
    billable.filter((item) => (item.paymentStatus || "Unpaid") === "Unpaid")
  );

 // Saves a new reservation and refreshes the displayed data.
  async function createReservation(data) {
    setSaving(true);
    try {
      await readResponse(await apiFetch(`${API}/admin/reservations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }));
      setShowForm(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  }
 
  // Sends a PATCH to a reservation and merges the response into the table row.
  // Merging keeps fields the server omits (e.g. guestName).
  async function patchReservation(reservation, body) {
    const updated = await readResponse(await apiFetch(`${API}/admin/reservations/${reservation._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }));
    setReservations((current) =>
      current.map((item) => (item._id === updated._id ? { ...item, ...updated } : item))
    );
    refreshCapsules();
    return updated;
  }

  async function updateReservation(reservation, patch) {
    setSaving(true);
    setActionError("");
    setActionSuccess("");
    try {
      await patchReservation(reservation, patch);
      setActionSuccess(`Updated ${reservation.guestName}'s reservation.`);
    } catch (err) {
      setActionError(err.message || "Could not update reservation.");
      throw err;
    } finally {
      setSaving(false);
    }
  }
 
  // Updates a reservation booking status.
  async function updateStatus(reservation, status) {
    if (status === "Cancelled" && (reservation.paymentStatus || "Unpaid") === "Paid") {
      const confirmation = await Swal.fire({
        title: "Cancel paid reservation?",
        text: "This reservation is already paid. Cancel it anyway? Remember to mark the payment as Refunded.",
        icon: "warning",
        width: 340,
        padding: "0.75rem",
        customClass: {
          popup: "!rounded-xl !text-sm",
          title: "!text-base",
          htmlContainer: "!text-sm",
        },
        showCancelButton: true,
        confirmButtonText: "Cancel reservation",
        cancelButtonText: "Keep reservation",
        confirmButtonColor: "#dc2626",
      });
      if (!confirmation.isConfirmed) return;
    }
 
    setActionError("");
    setActionSuccess("");
    setUpdatingId(reservation._id);
    try {
      await patchReservation(reservation, { status });
      setActionSuccess(`${reservation.guestName}'s reservation status is now ${status}.`);
    } catch (err) {
      setActionError(err.message || "Could not update reservation.");
    } finally {
      setUpdatingId("");
    }
  }
 
  // Approves a pending reservation request by confirming it.
  async function approveReservation(reservation) {
    const confirmation = await Swal.fire({
      title: "Approve reservation?",
      text: `Approve ${reservation.guestName}'s reservation request?`,
      icon: "question",
      width: 340,
      padding: "0.75rem",
      customClass: {
        popup: "!rounded-xl !text-sm",
        title: "!text-base",
        htmlContainer: "!text-sm",
      },
      showCancelButton: true,
      confirmButtonText: "Approve",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#2F9E7A",
    });
    if (!confirmation.isConfirmed) return;

    setActionError("");
    setActionSuccess("");
    setUpdatingId(reservation._id);
    try {
      await patchReservation(reservation, { status: "Confirmed" });
      setActionSuccess(`Approved ${reservation.guestName}'s reservation.`);
    } catch (err) {
      setActionError(err.message || "Could not approve reservation.");
    } finally {
      setUpdatingId("");
    }
  }
 
  // Declines a pending reservation request. Declined requests are stored as "Cancelled".
  async function declineReservation(reservation) {
    const isPaid = (reservation.paymentStatus || "Unpaid") === "Paid";
    const message = isPaid
      ? `Decline ${reservation.guestName}'s request? It is already paid, so remember to mark the payment as Refunded.`
      : `Decline ${reservation.guestName}'s reservation request?`;
    const confirmation = await Swal.fire({
      title: "Decline reservation?",
      text: message,
      icon: "warning",
      width: 340,
      padding: "0.75rem",
      customClass: {
        popup: "!rounded-xl !text-sm",
        title: "!text-base",
        htmlContainer: "!text-sm",
      },
      showCancelButton: true,
      confirmButtonText: "Decline",
      cancelButtonText: "Keep reservation",
      confirmButtonColor: "#dc2626",
    });
    if (!confirmation.isConfirmed) return;
 
    setActionError("");
    setActionSuccess("");
    setUpdatingId(reservation._id);
    try {
      await patchReservation(reservation, { status: "Cancelled" });
      setActionSuccess(`Declined ${reservation.guestName}'s reservation.`);
    } catch (err) {
      setActionError(err.message || "Could not decline reservation.");
    } finally {
      setUpdatingId("");
    }
  }

  async function restoreReservation(reservation) {
    if (new Date(reservation.startAt).getTime() <= Date.now()) {
      void showReservationNotice(
        "warning",
        "Reservation is in the past",
        "Past reservations cannot be restored. Create a new reservation instead."
      );
      return;
    }
    const capsule = allCapsules.find((item) => item.capsuleId === reservation.capsuleId);
    if (!capsule || !BOOKABLE_CAPSULE_STATUSES.includes(capsule.status)) {
      void showReservationNotice(
        "warning",
        "Service unavailable",
        "This service is currently unavailable, so the reservation cannot be restored."
      );
      return;
    }

    const confirmation = await Swal.fire({
      title: "Restore reservation?",
      text: `Restore ${reservation.guestName}'s reservation as Pending? The original date and time will be kept.`,
      icon: "question",
      width: 340,
      padding: "0.75rem",
      customClass: {
        popup: "!rounded-xl !text-sm",
        title: "!text-base",
        htmlContainer: "!text-sm",
      },
      showCancelButton: true,
      confirmButtonText: "Restore reservation",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#2F9E7A",
    });
    if (!confirmation.isConfirmed) return;

    setUpdatingId(reservation._id);
    try {
      await patchReservation(reservation, { status: "Pending" });
      setActionSuccess(`${reservation.guestName}'s reservation was restored as Pending.`);
    } catch (err) {
      setActionError(err.message || "Could not restore reservation.");
    } finally {
      setUpdatingId("");
    }
  }
 
  async function rescheduleReservation(patch) {
    setSaving(true);
    setActionError("");
    setActionSuccess("");
    try {
      await patchReservation(rescheduling, patch);
      setActionSuccess(`Rescheduled ${rescheduling.guestName}'s reservation.`);
    } finally {
      setSaving(false);
    }
  }
 
  // Updates the payment status for a reservation.
  async function updatePayment(reservation, patch) {
    setActionError("");
    setActionSuccess("");
    setUpdatingId(reservation._id + "-pay");
    try {
      const updated = await readResponse(
        await apiFetch(`${API}/admin/reservations/${reservation._id}/payment`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        })
      );
      setReservations((current) =>
        current.map((item) => (item._id === updated._id ? { ...item, ...updated } : item))
      );
      setActionSuccess(`${reservation.guestName}'s payment status is now ${updated.paymentStatus || patch.paymentStatus}.`);
    } catch (err) {
      setActionError(err.message || "Could not update payment.");
    } finally {
      setUpdatingId("");
    }
  }
 
  const hasFilters =
    search ||
    dateFilter ||
    capsuleFilter !== "all" ||
    statusFilter !== "all" ||
    paymentFilter !== "all" ||
    conflictsOnly;
  const isHistoryView = reservationView === "history";
  const isAnalyticsView = reservationView === "analytics";
  const tableHeadings = [
    "Customer",
    "Service",
    "Date & time",
    "Duration",
    "Amount",
    "Booking status",
    "Payment",
    "Actions",
  ];
 
  return (
    <div className="flex min-h-dvh w-full bg-[#F4F8F5] text-[#0B3B2A]">
      <Sidebar active="Reservation" onNavigate={handleNavigate} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header active="Reservation" />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-[#0B3B2A]">Reservation schedule</h2>
                <p className="mt-1 text-sm text-[#6F8E7F]">
                  Approve or decline requests, reschedule bookings, track payments, and update reservations.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2F9E7A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#2a8f6f] focus-visible:ring-2 focus-visible:ring-[#0B3B2A] focus-visible:ring-offset-2"
              >
                <Plus className="h-4 w-4" />
                New reservation
              </button>
            </div>
 
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Reservation views">
              {[
                { id: "all", label: "All reservations", count: activeReservations.length },
                { id: "history", label: "History", count: historyReservations.length },
                { id: "analytics", label: "Analytics" },
              ].map((view) => (
                <button
                  key={view.id}
                  type="button"
                  role="tab"
                  aria-selected={reservationView === view.id}
                  onClick={() => {
                    setReservationView(view.id);
                    if (view.id === "history") setStatusFilter("all");
                    if (view.id !== "all") setConflictsOnly(false);
                  }}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                    reservationView === view.id
                      ? "bg-[#0B4A2E] text-white"
                      : "border border-[#CFE3D9] bg-white text-[#315D49] hover:bg-[#F3F9F5]"
                  }`}
                >
                  {view.label}
                  {view.count !== undefined && (
                    <span className="ml-2 text-xs opacity-80">{view.count}</span>
                  )}
                </button>
              ))}
            </div>

            {isAnalyticsView ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard
                    label="All reservations"
                    value={reservations.length}
                    detail="Saved bookings"
                    tint="bg-[#EAF4EE] text-[#0B4A2E]"
                  />
                  <StatCard
                    label="Needs confirmation"
                    value={pendingCount}
                    detail="Pending"
                    tint="bg-amber-50 text-amber-700"
                  />
                  <StatCard
                    label="Payments confirmed"
                    value={paidCount}
                    detail={`of ${billable.length} non-cancelled`}
                    tint="bg-blue-50 text-blue-700"
                  />
                  <StatCard
                    label="Gross collected"
                    value={formatCurrency(collected)}
                    detail="Payments marked paid"
                    tint="bg-emerald-50 text-emerald-700"
                  />
                  <StatCard
                    label="Refunded"
                    value={formatCurrency(refunded)}
                    detail="Payments marked refunded"
                    tint="bg-purple-50 text-purple-700"
                  />
                  <StatCard
                    label="Net revenue"
                    value={formatCurrency(netRevenue)}
                    detail="Collected less refunded"
                    tint="bg-[#EAF4EE] text-[#0B4A2E]"
                  />
                  <StatCard
                    label="Outstanding"
                    value={formatCurrency(outstanding)}
                    detail="Unpaid, not cancelled"
                    tint="bg-red-50 text-red-700"
                  />
                </div>
                <ReservationAnalytics
                  reservations={reservations}
                  capsuleNames={capsuleNames}
                />
              </>
            ) : (
              <section className="overflow-hidden rounded-2xl border border-[#DCEBE3] bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCEBE3] px-5 py-4 sm:px-6">
                <div>
                  <h3 className="font-semibold text-[#0B3B2A]">
                    {reservationView === "history" ? "Reservation history" : "All bookings"}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6F8E7F]">
                    {visibleReservations.length}{" "}
                    {visibleReservations.length === 1 ? "reservation" : "reservations"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadData}
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#CFE3D9] px-3 py-2 text-sm font-medium text-[#315D49] hover:bg-[#F3F9F5] disabled:opacity-60"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              </div>

              {reservationConflicts.size > 0 && !isHistoryView && (
                <div
                  className="flex items-center gap-2 border-b border-red-100 bg-red-50 px-5 py-3 text-sm text-red-800 sm:px-6"
                  role="status"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <p>
                    <span className="font-semibold">
                      {reservationConflicts.size} {reservationConflicts.size === 1 ? "reservation has" : "reservations have"} a scheduling conflict.
                    </span>{" "}
                    These active bookings overlap for the same service.
                  </p>
                </div>
              )}

              {listError && (
                <div className="border-b border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700 sm:px-6" role="alert">
                  {listError}
                </div>
              )}
 
                      <div className="flex flex-wrap items-end gap-3 border-b border-[#DCEBE3] bg-[#FAFCFA] px-5 py-4 sm:px-6">
                <label className="block min-w-48 flex-1 sm:max-w-64">
                  <span className="mb-1.5 block text-xs font-semibold text-[#5F7F70]">Search customer</span>
                  <span className="relative block">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9BB6A8]" />
                    <input
                      className={`${inputClass} pl-9`}
                      type="search"
                      placeholder="Name or email"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </span>
                </label>
                <label className="block min-w-36 flex-1 sm:max-w-48">
                  <span className="mb-1.5 block text-xs font-semibold text-[#5F7F70]">Date</span>
                  <input
                    className={inputClass}
                    type="date"
                    value={dateFilter}
                    onChange={(event) => setDateFilter(event.target.value)}
                    aria-label="Filter by date"
                  />
                </label>
                <label className="block min-w-36 flex-1 sm:max-w-48">
                  <span className="mb-1.5 block text-xs font-semibold text-[#5F7F70]">Service</span>
                  <select
                    className={inputClass}
                    value={capsuleFilter}
                    onChange={(event) => setCapsuleFilter(event.target.value)}
                  >
                    <option value="all">All services</option>
                    {allCapsules.map((capsule) => (
                      <option key={capsule.capsuleId} value={capsule.capsuleId}>
                        {capsule.capsuleName}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block min-w-36 flex-1 sm:max-w-48">
                  <span className="mb-1.5 block text-xs font-semibold text-[#5F7F70]">Booking status</span>
                  <select
                    className={inputClass}
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                  >
                    <option value="all">All statuses</option>
                    {STATUSES.map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                </label>
                <label className="block min-w-36 flex-1 sm:max-w-48">
                  <span className="mb-1.5 block text-xs font-semibold text-[#5F7F70]">Payment</span>
                  <select
                    className={inputClass}
                    value={paymentFilter}
                    onChange={(event) => setPaymentFilter(event.target.value)}
                  >
                    <option value="all">All payments</option>
                    {PAYMENT_STATUSES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                {!isHistoryView && (
                  <button
                    type="button"
                    aria-pressed={conflictsOnly}
                    onClick={() => setConflictsOnly((current) => !current)}
                    className={`h-10 rounded-lg border px-3 text-sm font-semibold transition ${
                      conflictsOnly
                        ? "border-red-300 bg-red-100 text-red-800"
                        : "border-[#CFE3D9] bg-white text-[#315D49] hover:bg-[#F3F9F5]"
                    }`}
                  >
                    Conflicts only ({reservationConflicts.size})
                  </button>
                )}
                {hasFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setDateFilter("");
                      setCapsuleFilter("all");
                      setStatusFilter("all");
                      setPaymentFilter("all");
                      setConflictsOnly(false);
                    }}
                    className="h-10 px-2 text-sm font-medium text-[#2F8060] hover:underline"
                  >
                    Clear filters
                  </button>
                )}
              </div>
 
              <div className="overflow-x-auto">
                <table
                  className={`w-full ${isHistoryView ? "min-w-[900px]" : "min-w-[1200px]"} border-collapse text-left`}
                >
                  <thead>
                    <tr className="bg-[#F7FAF8]">
                      {tableHeadings.map((heading) => (
                        <th
                          key={heading}
                          className="border-b border-[#E6EFE9] px-4 py-3 text-xs font-semibold text-[#6F8E7F] whitespace-nowrap"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={tableHeadings.length} className="px-5 py-14 text-center text-sm text-[#6F8E7F]">
                          Loading reservations...
                        </td>
                      </tr>
                    ) : error ? (
                      <tr>
                        <td colSpan={tableHeadings.length} className="px-5 py-14 text-center text-sm text-[#6F8E7F]">
                          <button type="button" onClick={loadData} className="font-semibold text-[#2F8060] hover:underline">
                            Try loading reservations again
                          </button>
                        </td>
                      </tr>
                    ) : visibleReservations.length === 0 ? (
                      <tr>
                        <td colSpan={tableHeadings.length} className="px-5 py-14 text-center">
                          <CalendarDays className="mx-auto h-8 w-8 text-[#9BB6A8]" />
                          <p className="mt-3 font-semibold text-[#0B3B2A]">
                            {reservationView === "history"
                              ? "No reservation history yet"
                              : "No reservations found"}
                          </p>
                          <p className="mt-1 text-sm text-[#6F8E7F]">
                            {reservationView === "history"
                              ? "Completed, cancelled, and past bookings will appear here."
                              : reservations.length === 0
                              ? "Create a reservation to get started."
                              : "Try changing or clearing the selected filters."}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      visibleReservations.map((reservation) => {
                        const isBusy =
                          updatingId === reservation._id ||
                          updatingId === reservation._id + "-pay";
                        const payStatus = reservation.paymentStatus || "Unpaid";
                        const needsAttention =
                          payStatus === "Unpaid" && OVERDUE_STATUSES.includes(reservation.status);
                        const conflictingReservations =
                          reservationConflicts.get(reservation._id) || [];
                        const conflictGuestNames = conflictingReservations.map(
                          (conflict) =>
                            conflict.guestName || conflict.guestEmail || "another reservation"
                        );
                        const conflictLabel =
                          conflictGuestNames.length === 1
                            ? `Conflict with ${conflictGuestNames[0]}`
                            : `Conflict with ${conflictGuestNames[0]} + ${conflictGuestNames.length - 1} more`;
                        const isPending = reservation.status === "Pending";
                        const canReschedule = RESCHEDULABLE_STATUSES.includes(reservation.status);
                        return (
                          <tr
                            key={reservation._id}
                            className={`border-b border-[#EEF3F0] last:border-0 hover:bg-[#FAFCFA] ${
                              conflictingReservations.length > 0
                                ? "bg-red-50/60"
                                : needsAttention
                                ? "bg-red-50/60"
                                : ""
                            }`}
                          >
                            {/* Customer */}
                            <td className="px-4 py-4">
                              <p className="whitespace-nowrap text-sm font-semibold text-[#0B3B2A]">
                                {reservation.guestName}
                              </p>
                              <p className="mt-0.5 whitespace-nowrap text-xs text-[#6F8E7F]">
                                {reservation.guestEmail}
                              </p>
                            </td>
                            {/* Service */}
                            <td className="px-4 py-4 text-sm font-medium text-[#315D49] whitespace-nowrap">
                              {capsuleNames[reservation.capsuleId] || reservation.capsuleId}
                            </td>
                            {/* Date & time */}
                            <td className="whitespace-nowrap px-4 py-4">
                              <p className="text-sm font-medium text-[#315D49]">
                                {formatDate(reservation.startAt)}
                              </p>
                              <p className="mt-0.5 text-xs text-[#6F8E7F]">
                                {formatTime(reservation.startAt)} – {formatTime(reservation.endAt)}
                              </p>
                              {conflictingReservations.length > 0 && (
                                <p
                                  className="mt-1 inline-flex max-w-64 items-center gap-1 rounded-md bg-red-100 px-2 py-1 text-xs font-semibold text-red-800"
                                  aria-label={`Scheduling conflict. Overlaps with ${conflictGuestNames.join(", ")}`}
                                  title={`Overlaps with ${conflictGuestNames.join(", ")}`}
                                >
                                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate">{conflictLabel}</span>
                                </p>
                              )}
                            </td>
                            {/* Duration */}
                            <td className="whitespace-nowrap px-4 py-4 text-sm text-[#315D49]">
                              {reservation.durationHours}{" "}
                              {reservation.durationHours === 1 ? "hr" : "hrs"}
                            </td>
                            {/* Amount */}
                            <td className="whitespace-nowrap px-4 py-4">
                              <p className="text-sm font-medium text-[#315D49]">
                                {formatCurrency(reservation.totalPrice)}
                              </p>
                              {!isHistoryView && needsAttention && (
                                <p className="mt-0.5 text-xs font-semibold text-red-600">
                                  Payment overdue
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              {isHistoryView ? (
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-1.5 text-xs font-semibold ${
                                    STATUS_STYLES[reservation.status] || "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {reservation.status}
                                </span>
                              ) : (
                                <select
                                  aria-label={`Booking status for ${reservation.guestName}`}
                                  className={`rounded-full border-0 px-2.5 py-1.5 text-xs font-semibold outline-none focus:ring-2 focus:ring-[#2F9E7A]/30 ${
                                    STATUS_STYLES[reservation.status] || "bg-slate-100 text-slate-600"
                                  }`}
                                  value={reservation.status}
                                  disabled={isBusy}
                                  onChange={(event) =>
                                    updateStatus(reservation, event.target.value)
                                  }
                                >
                                  {STATUSES.map((status) => (
                                    <option key={status}>{status}</option>
                                  ))}
                                </select>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              {isHistoryView ? (
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-1.5 text-xs font-semibold ${
                                    PAYMENT_STATUS_STYLES[payStatus] || "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {payStatus}
                                </span>
                              ) : (
                                <select
                                  aria-label={`Payment status for ${reservation.guestName}`}
                                  className={`rounded-full border-0 px-2.5 py-1.5 text-xs font-semibold outline-none focus:ring-2 focus:ring-[#2F9E7A]/30 ${
                                    PAYMENT_STATUS_STYLES[payStatus] || "bg-slate-100 text-slate-600"
                                  }`}
                                  value={payStatus}
                                  disabled={isBusy}
                                  onChange={(event) =>
                                    updatePayment(reservation, { paymentStatus: event.target.value })
                                  }
                                >
                                  {PAYMENT_STATUSES.map((s) => (
                                    <option key={s}>{s}</option>
                                  ))}
                                </select>
                              )}
                            </td>
                            {/* Reservation actions */}
                            <td className="px-4 py-4">
                              {isHistoryView ? (
                                reservation.status === "Cancelled" ? (
                                  <button
                                    type="button"
                                    onClick={() => restoreReservation(reservation)}
                                    disabled={isBusy}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#CFE3D9] px-2.5 py-1.5 text-xs font-semibold text-[#315D49] transition hover:bg-[#F3F9F5] disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    Restore
                                  </button>
                                ) : (
                                  <span className="text-xs text-[#9BB6A8]">—</span>
                                )
                              ) : (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setViewingReservation(reservation)}
                                  aria-label={`View details for ${reservation.guestName}'s reservation`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#CFE3D9] px-2.5 py-1.5 text-xs font-semibold text-[#315D49] transition hover:bg-[#F3F9F5]"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  Details
                                </button>
                                {isPending && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => approveReservation(reservation)}
                                      disabled={isBusy}
                                      className="inline-flex items-center gap-1 rounded-lg bg-[#2F9E7A] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#2a8f6f] disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => declineReservation(reservation)}
                                      disabled={isBusy}
                                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                      Decline
                                    </button>
                                  </>
                                )}
                                {canReschedule && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => setEditingReservation(reservation)}
                                      disabled={isBusy}
                                      className="inline-flex items-center gap-1 rounded-lg border border-[#CFE3D9] px-2.5 py-1.5 text-xs font-semibold text-[#315D49] transition hover:bg-[#F3F9F5] disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setRescheduling(reservation)}
                                      disabled={isBusy}
                                      className="inline-flex items-center gap-1 rounded-lg border border-[#CFE3D9] px-2.5 py-1.5 text-xs font-semibold text-[#315D49] transition hover:bg-[#F3F9F5] disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                      <CalendarClock className="h-3.5 w-3.5" />
                                      Reschedule
                                    </button>
                                  </>
                                )}
                                {!isPending && !canReschedule && (
                                  <span className="text-xs text-[#9BB6A8]">—</span>
                                )}
                              </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
            )}
          </div>
        </main>
      </div>
 
      {showForm && (
        <ReservationModal
          customers={customers}
          capsules={bookableCapsules}
          saving={saving}
          onClose={() => setShowForm(false)}
          onSave={createReservation}
        />
      )}

      {editingReservation && (
        <ReservationModal
          key={editingReservation._id}
          reservation={editingReservation}
          customers={customers}
          capsules={editableCapsules}
          saving={saving}
          onClose={() => setEditingReservation(null)}
          onSave={(patch) => updateReservation(editingReservation, patch)}
        />
      )}
 
      {rescheduling && (
        <RescheduleModal
          reservation={rescheduling}
          capsuleName={capsuleNames[rescheduling.capsuleId] || rescheduling.capsuleId}
          saving={saving}
          onClose={() => setRescheduling(null)}
          onSave={rescheduleReservation}
        />
      )}
      {viewingReservation && (
        <ReservationDetailsModal
          reservation={reservations.find((item) => item._id === viewingReservation._id) || viewingReservation}
          capsuleName={
            capsuleNames[viewingReservation.capsuleId] || viewingReservation.capsuleId
          }
          onClose={() => setViewingReservation(null)}
        />
      )}
    </div>
  );
}
