import { useEffect, useState } from "react";
import { authApiUrl } from "../services/authApi.js";

export const LEGACY_STAFF_PERMISSIONS = {
  dashboard: ["view"],
  reservations: ["view", "create", "update"],
  spaces: ["view", "create", "update", "delete"],
  customers: ["view"],
};

// Existing customer accounts (no saved permissions) keep access to all their own areas.
export const LEGACY_CUSTOMER_PERMISSIONS = {
  dashboard: ["view"],
  reservations: ["view", "create"],
  spaces: ["view"],
};

const ME_URL = authApiUrl("me");

export function readSessionUser() {
  try {
    const user = JSON.parse(sessionStorage.getItem("user") || "null");
    return user && typeof user === "object" ? user : null;
  } catch {
    return null;
  }
}

export function userHasPermission(user, resource, action) {
  if (user?.role === "admin") return true;
  const isStaff = user?.role === "staff";
  const isCustomer = user?.role === "customer";
  if (!isStaff && !isCustomer) return false;
  const hasCustomPermissions = user.permissions && Object.keys(user.permissions).length > 0;
  const permissions = hasCustomPermissions
    ? user.permissions
    : isStaff ? LEGACY_STAFF_PERMISSIONS : LEGACY_CUSTOMER_PERMISSIONS;
  const allowedActions = permissions[resource];
  if (!Array.isArray(allowedActions) || !allowedActions.includes(action)) return false;
  // These cross-area rules only apply to staff; customers use their own saved areas.
  if (isStaff) {
    if (resource === "dashboard" && action === "view") {
      return Boolean(permissions.reservations?.includes("view") && permissions.spaces?.includes("view"));
    }
    if (resource === "reservations" && action === "create") {
      return Boolean(permissions.customers?.includes("view") && permissions.spaces?.includes("view"));
    }
  }
  return action === "view" || allowedActions.includes("view");
}

export function hasCurrentPermission(resource, action) {
  return userHasPermission(readSessionUser(), resource, action);
}

// Staff and customer pages and the permission required to open them.
// Keep the staff entries in sync with the StaffPermissionGate routes in main.jsx.
// Keys are both the nav ids used by the pages and the paths used by the header search.
const PAGE_PERMISSIONS = {
  Dashboard: { resource: "dashboard", action: "view" },
  StaffDashboard: { resource: "dashboard", action: "view" },
  "/StaffDashboard": { resource: "dashboard", action: "view" },
  "/staff-dashboard": { resource: "dashboard", action: "view" },
  "/api/staff/dashboard": { resource: "dashboard", action: "view" },

  StaffSpacesandServicesManagement: { resource: "spaces", action: "view" },
  "/StaffSpacesandServicesManagement": { resource: "spaces", action: "view" },
  "/api/staff/service-management": { resource: "spaces", action: "view" },
  StaffSpacesandServicesAvailability: { resource: "spaces", action: "view" },
  "/StaffSpacesandServicesAvailability": { resource: "spaces", action: "view" },
  "/api/staff/service-availability": { resource: "spaces", action: "view" },

  StaffReservation: { resource: "reservations", action: "view" },
  "/StaffReservation": { resource: "reservations", action: "view" },
  "/api/staff/reservations": { resource: "reservations", action: "view" },
  StaffReservationHistory: { resource: "reservations", action: "view" },
  "/StaffReservationHistory": { resource: "reservations", action: "view" },
  "/api/staff/reservation-history": { resource: "reservations", action: "view" },
  StaffQRScanner: { resource: "reservations", action: "update" },
  "/StaffQRScanner": { resource: "reservations", action: "update" },
  "/api/staff/qr-scanner": { resource: "reservations", action: "update" },

  Customers: { resource: "customers", action: "view" },
  "/customers": { resource: "customers", action: "view" },
  "/api/users": { resource: "customers", action: "view" },
  "/api/admin/customers": { resource: "customers", action: "view" },

  // Customer panel sections (single-page dashboard).
  "Book Services": { resource: "reservations", action: "create" },
  "My Reservation": { resource: "reservations", action: "view" },
  History: { resource: "reservations", action: "view" },
  "Reservation History": { resource: "reservations", action: "view" },
  "Capsule Availability": { resource: "spaces", action: "view" },
};

// True when the user may open the given page (nav id or path).
// Pages with no entry are unrestricted, so existing navigation keeps working.
export function canAccessPage(user, page) {
  if (!page || user?.role === "admin") return true;
  const requirement = PAGE_PERMISSIONS[page];
  if (!requirement) return true;
  return userHasPermission(user, requirement.resource, requirement.action);
}

export function canCurrentUserAccessPage(page) {
  return canAccessPage(readSessionUser(), page);
}

// Keeps the signed-in user (especially role/permissions) in sync with the server.
// Fetches on mount and whenever the window regains focus, then updates the cached
// session user and notifies Header/Sidebar components through "userUpdated".
export function useLiveSessionUser() {
  const [user, setUser] = useState(readSessionUser);

  useEffect(() => {
    let active = true;

    function applyUser(next) {
      setUser((previous) =>
        JSON.stringify(previous) === JSON.stringify(next) ? previous : next
      );
    }

    function syncFromSession() {
      applyUser(readSessionUser());
    }

    async function refresh() {
      const token = sessionStorage.getItem("token");
      if (!token) return;
      try {
        const response = await fetch(ME_URL, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) return;
        const fresh = await response.json();
        if (!active) return;
        const merged = { ...(readSessionUser() || {}), ...fresh };
        sessionStorage.setItem("user", JSON.stringify(merged));
        applyUser(merged);
        window.dispatchEvent(new CustomEvent("userUpdated", { detail: merged }));
      } catch {
        // Offline or server error: keep the last known permissions.
      }
    }

    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("userUpdated", syncFromSession);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("userUpdated", syncFromSession);
    };
  }, []);

  return user;
}
