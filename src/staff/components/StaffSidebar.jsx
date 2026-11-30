import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Briefcase,
  Clock,
  FileText,
  History,
  ClipboardList,
  Menu,
  X,
  QrCode,
} from "lucide-react";
import logo from "../../assets/logo.jpg";
import { canAccessPage, useLiveSessionUser } from "../../utils/permissionUtils.js";

const NAV_SECTIONS = [
  {
    title: "Overview",
    items: [{ id: "Dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    title: "Spaces & Services",
    items: [
      {
        id: "StaffSpacesandServicesManagement",
        label: "Service Management",
        icon: Briefcase,
      },
      {
        id: "StaffSpacesandServicesAvailability",
        label: "Service Availability",
        icon: Clock,
      },
    ],
  },
  {
    title: "Reservations",
    items: [
      { id: "StaffReservation", label: "Reservations", icon: FileText },
      { id: "StaffQRScanner", label: "QR Scanner", icon: QrCode },
      { id: "StaffReservationHistory", label: "History", icon: History },
    ],
  },
  {
    title: "System",
    items: [{ id: "StaffSystemLogs", label: "System Logs", icon: ClipboardList }],
  },
];

const ACCENT = "#7BE0B0";
const rowBase =
  "group relative flex w-full min-w-0 items-center gap-3 rounded-lg text-sm font-medium outline-none transition-colors duration-150 motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-[#7BE0B0]/70";
const rowActive = "bg-white/[0.12] text-white";
const rowIdle = "text-white/75 hover:bg-white/[0.06] hover:text-white";

function getFullName(user) {
  if (!user) return "";
  const direct = user.name || user.fullName || user.displayName;
  if (direct) return String(direct).trim();

  const names = [user.firstName, user.lastName].filter(Boolean);
  return names.join(" ").trim();
}

function getInitials(user) {
  const name = getFullName(user);
  if (name) {
    const parts = name.trim().split(/\s+/);
    const first = parts[0]?.[0] || "";
    const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
    return (first + last).toUpperCase() || "?";
  }

  const email = (user?.email || "").trim();
  return email ? email[0].toUpperCase() : "?";
}

export default function StaffSidebar({ active, onNavigate }) {
  const user = useLiveSessionUser();
  const [mobileOpen, setMobileOpen] = useState(
    () => window.innerWidth < 1024 && sessionStorage.getItem("forrest.mobileNavOpen") === "true"
  );

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => event.key === "Escape" && setMobileOpen(false);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (mobileOpen) sessionStorage.setItem("forrest.mobileNavOpen", "true");
    else sessionStorage.removeItem("forrest.mobileNavOpen");
  }, [mobileOpen]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setMobileOpen(false);
    };
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  const displayName = getFullName(user) || "Staff";
  const role = user?.role || "Staff";

  return (
    <>
    <button
      type="button"
      aria-label="Open navigation menu"
      aria-expanded={mobileOpen}
      aria-controls="staff-sidebar-navigation"
      onClick={() => setMobileOpen(true)}
      className="fixed left-3 top-3 z-40 flex h-11 w-11 items-center justify-center rounded-lg border border-[#CFE3D9] bg-white text-[#0B4A2E] shadow-md lg:hidden"
    >
      <Menu className="h-5 w-5" aria-hidden="true" />
    </button>
    {mobileOpen && (
      <button
        type="button"
        aria-label="Close navigation menu"
        onClick={() => setMobileOpen(false)}
        className="fixed inset-0 z-40 bg-black/50 lg:hidden"
      />
    )}
    <aside id="staff-sidebar-navigation" className={`${mobileOpen ? "fixed inset-y-0 left-0 z-50 flex" : "hidden"} w-[min(85vw,260px)] shrink-0 flex-col bg-[#033D22] text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[260px]`}>
      <button
        type="button"
        aria-label="Close navigation menu"
        onClick={() => setMobileOpen(false)}
        className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 lg:hidden"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
      <div className="mx-4 flex items-center gap-3 border-b border-white/10 px-1 pb-5 pt-6">
        <img
          src={logo}
          alt="Forrest Co-Working Space logo"
          className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-white/25 ring-offset-2 ring-offset-[#033D22]"
        />
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold tracking-tight">Forrest</p>
          <p className="truncate text-xs text-white/70">Co-Working Space</p>
          <p className="mt-1 inline-block rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/80">
            Staff panel
          </p>
        </div>
      </div>

      <nav
        aria-label="Main navigation"
        className="flex-1 space-y-6 overflow-y-auto px-6 pb-4 pt-5 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.2)_transparent]"
      >
        {NAV_SECTIONS.map(({ title, items }) => (
          <div key={title}>
            <p className="whitespace-nowrap px-3 pb-2 text-xs font-medium text-white/50">
              {title}
            </p>

            <div className="space-y-0.5">
              {items.map(({ id, label, icon: Icon }) => {
                const allowed = canAccessPage(user, id);
                const isActive = allowed && active === id;

                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => { if (allowed) onNavigate(id); }}
                    disabled={!allowed}
                    aria-disabled={!allowed || undefined}
                    title={allowed ? undefined : "You don't have permission to open this page."}
                    aria-current={isActive ? "page" : undefined}
                    className={`${rowBase} px-3 py-2.5 ${
                      !allowed ? "cursor-not-allowed text-white/30" : isActive ? rowActive : rowIdle
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute -left-3 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full"
                        style={{ backgroundColor: ACCENT }}
                      />
                    )}
                    <Icon
                      className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                        !allowed ? "text-white/25" : isActive ? "text-[#7BE0B0]" : "text-white/60 group-hover:text-white"
                      }`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate whitespace-nowrap text-left">
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="m-4 flex items-center gap-3 rounded-xl bg-black/20 p-3 ring-1 ring-white/10">
        {user?.avatarUrl || user?.photoURL ? (
          <img
            src={user.avatarUrl || user.photoURL}
            alt={displayName}
            className="h-9 w-9 shrink-0 rounded-full object-cover"
          />
        ) : (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2F9E7A] text-xs font-bold">
            {getInitials(user)}
          </div>
        )}

        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold" title={displayName}>
            {displayName}
          </p>
          <p className="mt-0.5 text-xs text-white/70">
            {role}
          </p>
          {user?.email && (
            <p className="mt-0.5 truncate text-[11px] text-white/50" title={user.email}>
              {user.email}
            </p>
          )}
        </div>
      </div>
    </aside>
    </>
  );
}
