export const CUSTOMER_SECTION_PATHS = {
  Dashboard: "/api/customer/dashboard",
  "Book Services": "/api/customer/book-services",
  "My Reservation": "/api/customer/reservations",
  "Capsule Availability": "/api/customer/capsule-availability",
  "Reservation History": "/api/customer/history",
  Notification: "/api/customer/notifications",
  Profile: "/api/customer/profile",
  "Activity Log": "/api/customer/activity-log",
};

const CUSTOMER_PATH_SECTIONS = Object.fromEntries(
  Object.entries(CUSTOMER_SECTION_PATHS).map(([section, path]) => [path, section])
);

export function getCustomerSectionFromPath(pathname) {
  return CUSTOMER_PATH_SECTIONS[pathname] ?? "Dashboard";
}
