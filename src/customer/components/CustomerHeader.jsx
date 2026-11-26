import { Bell, Search, User, LogOut, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { recordLogout } from "../../utils/auditLogout.js";
import { broadcastLogout } from "../../utils/sessionSync.js";
import confirmLogout from "../../shared/components/confirmLogout.js";

const CUSTOMER_PAGE_DESCRIPTIONS = {
  Dashboard: "Overview of your reservations, notifications, and recent activity",
  "Book Services": "Browse rooms and capsules, then submit a reservation request",
  "My Reservation": "View and manage your current reservations",
  "Capsule Availability": "Check capsule availability before selecting a booking time",
  History: "Review your completed and past reservations",
  "Reservation History": "Review your completed and past reservations",
  Notification: "View updates about your reservations and account",
  Profile: "Manage your account information and contact details",
  "Activity Log": "Review recent activity on your account",
  "Help & Support": "Get assistance with your account and reservations",
};

export default function Header({
  active,
  query = "",
  setQuery = () => {},
  onNavigate = () => {},
  notifications = [],
}) {
  const [customerName, setCustomerName] = useState("Customer");
  const [customerInitials, setCustomerInitials] = useState("C");
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [mobileSearchExpanded, setMobileSearchExpanded] = useState(false);

  const unreadNotifications = notifications.filter(
  (notification) => !notification.read
).length;

  const profileMenuRef = useRef(null);
  const searchRef = useRef(null);

  useEffect(() => {
    if (mobileSearchExpanded) searchRef.current?.focus();
  }, [mobileSearchExpanded]);

  // Load logged-in customer
  useEffect(() => {
  const loadUser = () => {
    const storedUser = sessionStorage.getItem("user");

    if (!storedUser) {
      setCustomerName("Customer");
      setCustomerInitials("C");
      return;
    }

    try {
      const user = JSON.parse(storedUser);

      const firstName = user.firstName || "";
      const lastName = user.lastName || "";

      const fullName =
        firstName || lastName
          ? `${firstName} ${lastName}`.trim()
          : user.name || user.username || "Customer";

      setCustomerName(fullName);

      const initials =
        firstName && lastName
          ? `${firstName[0]}${lastName[0]}`
          : fullName
              .split(" ")
              .filter(Boolean)
              .slice(0, 2)
              .map((name) => name[0])
              .join("")
              .toUpperCase();

      setCustomerInitials(initials || "C");

    } catch (error) {
      console.error(
        "Error loading customer information:",
        error
      );
    }
  };

  loadUser();

  // para ma hindle ang pag update sa user data kung mag update sa profile
  const handleUserUpdated = (event) => {
    const user = event.detail;

    const firstName = user.firstName || "";
    const lastName = user.lastName || "";

    const fullName =
      firstName || lastName
        ? `${firstName} ${lastName}`.trim()
        : user.name || user.username || "Customer";

    setCustomerName(fullName);

    const initials =
      firstName && lastName
        ? `${firstName[0]}${lastName[0]}`
        : fullName
            .split(" ")
            .filter(Boolean)
            .slice(0, 2)
            .map((name) => name[0])
            .join("")
            .toUpperCase();

    setCustomerInitials(initials || "C");
  };

  window.addEventListener(
    "userUpdated",
    handleUserUpdated
  );

  return () => {
    window.removeEventListener(
      "userUpdated",
      handleUserUpdated
    );
  };
}, []);

  
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target)
      ) {
        setShowProfileMenu(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Logout
  const handleLogout = async () => {
    if (!(await confirmLogout())) return;

    await recordLogout();
    broadcastLogout();

    setShowProfileMenu(false);

    window.location.href = "/api/auth/login";
  };

  // Navigate to profile
  const handleProfile = () => {
    setShowProfileMenu(false);
    onNavigate("Profile");
  };

  // Navigate to notifications
  const handleNotifications = () => {
    onNavigate("Notification");
  };

  const subtitle =
    CUSTOMER_PAGE_DESCRIPTIONS[active] ?? "Manage your reservations and workspace visits";

  return (
    <header className="grid w-full grid-cols-1 items-center gap-x-4 gap-y-3 border-b border-[#CFE3D9] bg-[#E8F3ED]/90 py-3 pl-16 pr-4 backdrop-blur sm:grid-cols-[minmax(0,1fr)_auto] sm:pl-16 sm:pr-6 lg:px-8 lg:py-4">

      {/* Page Title */}
      <div className="min-w-0">
        <h1 className="break-words text-xl font-bold leading-tight tracking-tight text-[#0B4A2E] sm:text-2xl lg:text-3xl">
          {active}
        </h1>

        <p className="mt-1 line-clamp-2 text-xs text-[#6F8E7F] sm:text-sm">
          {subtitle}
        </p>
      </div>

      {/* Right Side */}
      <div className="flex w-full min-w-0 items-center justify-end gap-2 sm:w-auto sm:max-w-full sm:gap-3">

        {/* Search */}
        {!mobileSearchExpanded && (
          <button
            type="button"
            aria-label="Open search"
            aria-expanded="false"
            onClick={() => setMobileSearchExpanded(true)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#2F9E7A]/60 text-[#0B4A2E] lg:hidden"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        <div className={`relative min-w-0 ${mobileSearchExpanded ? "flex-1 sm:w-48 sm:flex-none md:w-56" : "hidden lg:block"} lg:w-72 lg:flex-none`}>
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6F8E7F]" />

          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setMobileSearchExpanded(false);
            }}
            placeholder="Search capsules, dates..."
            aria-label="Search"
            className="h-10 w-full rounded-full border border-[#2F9E7A]/60 bg-transparent pl-10 pr-10 text-sm outline-none placeholder:text-[#6F8E7F] focus:ring-2 focus:ring-[#2F9E7A]/30"
          />
          <button
            type="button"
            aria-label="Close search"
            onClick={() => setMobileSearchExpanded(false)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6F8E7F] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Notifications */}
       <button
  type="button"
  aria-label="Notifications"
  title="Notifications"
  onClick={handleNotifications}
  className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#CFE3D9] bg-white/70 transition hover:bg-white"
>
  <Bell className="h-4 w-4" />

  {unreadNotifications > 0 && (
    <span className="absolute right-[-6px] top-[-6px] z-10 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white">
      {unreadNotifications > 9
        ? "9+"
        : unreadNotifications}
    </span>
  )}
</button>
        {/* Profile ug Logout Dropdown */}
        <div
          ref={profileMenuRef}
          className="relative shrink-0"
        >

          {/* Profile Avatar */}
          <button
            type="button"
            onClick={() => setShowProfileMenu((prev) => !prev)}
            aria-label="Open profile menu"
            aria-expanded={showProfileMenu}
            title={customerName}
            className={`flex h-11 w-11 items-center justify-center rounded-full bg-[#2F9E7A] text-sm font-bold text-white transition hover:scale-105 hover:bg-[#258866] focus:outline-none focus:ring-2 focus:ring-[#2F9E7A]/40 ${
              active === "Profile"
                ? "ring-2 ring-[#0B4A2E] ring-offset-2"
                : ""
            }`}
          >
            {customerInitials}
          </button>

          {/* Dropdown */}
          {showProfileMenu && (
            <div className="absolute right-0 top-14 z-50 w-56 overflow-hidden rounded-xl border border-[#CFE3D9] bg-white shadow-lg">

              {/* Customer Information */}
              <div className="border-b border-[#E2EEE8] px-4 py-3">
                <p className="truncate text-sm font-semibold text-[#0B4A2E]">
                  {customerName}
                </p>

                <p className="text-xs text-[#6F8E7F]">
                  Customer
                </p>
              </div>

              {/* Profile */}
              <button
                type="button"
                onClick={handleProfile}
                className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-[#365447] transition hover:bg-[#E8F3ED]"
              >
                <User className="h-4 w-4" />

                <span>Profile</span>
              </button>

              {/* Logout */}
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 border-t border-[#E2EEE8] px-4 py-3 text-left text-sm text-red-600 transition hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" />

                <span>Logout</span>
              </button>

            </div>
          )}

        </div>

      </div>
    </header>
  );
}
