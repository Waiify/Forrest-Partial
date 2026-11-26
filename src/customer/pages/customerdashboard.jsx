import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Plus, CalendarDays, BedSingle } from "lucide-react";

import Header from "../components/CustomerHeader.jsx";
import Sidebar from "../components/CustomerSidebar.jsx";

import StatCard from "./statusCard.jsx";
import UpcomingReservation from "./upcomingReservation.jsx";
import QuickBook from "./quickBook.jsx";
import AvailableSpaces from "./availableSpaces.jsx";

import ReservationHistory from "./reservationHistory.jsx";
import MyReservations from "./myReservations.jsx";
import ReservationDetails from "./reservationDetails.jsx";
import Profile from "./profile.jsx";
import Notification from "./notification.jsx";

import BookServices from "./BookServices.jsx";
import CapsuleAvailability from "./capsuleAvailability.jsx";

import ActivityLog from "../../shared/components/ActivityLog.jsx";
import { API_ROOT as API } from "../../services/apiUrl.js";
import { apiUrl } from "../../services/apiUrl.js";

import { CAPSULES, RESERVATIONS, getUser } from "../data/customerDashboardData.js";
import { getServicePhotos } from "../data/servicePhotos.js";
import { canAccessPage, useLiveSessionUser } from "../../utils/permissionUtils.js";
import {
  CUSTOMER_SECTION_PATHS,
  getCustomerSectionFromPath,
} from "../customerRoutes.js";

function dateInputValue(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function timeInputValue(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part) => String(part).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function CustomerDashboard() {
  const location = useLocation();
  const navigate = useNavigate();

  /* =====================================================
      BASIC STATES
  ====================================================== */

  const active = getCustomerSectionFromPath(location.pathname);
  const [query, setQuery] = useState("");
  const [selectedReservation, setSelectedReservation] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [bookingSelection, setBookingSelection] = useState(null);
  const [detailSource, setDetailSource] = useState("My Reservation");

  /*
    Keep reservations in state para ang newly submitted
    nga reservations kay mo appear dayon sa dashboard.
  */
  const [reservationList, setReservationList] = useState(RESERVATIONS);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [historyRefreshing, setHistoryRefreshing] = useState(false);
  const [historyRefreshError, setHistoryRefreshError] = useState("");
  const [reservationActivities, setReservationActivities] = useState({});
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleStartTime, setRescheduleStartTime] = useState("");
  const [rescheduleEndTime, setRescheduleEndTime] = useState("");

  /* =====================================================
      LOGGED-IN USER
  ====================================================== */

  const user = useLiveSessionUser() || getUser();
  const q = query.trim().toLowerCase();

  // Single entry point for all section changes so forbidden pages cannot be opened.
  function changeSection(section) {
    const normalizedSection =
      section === "History" ? "Reservation History" : section;
    if (!canAccessPage(user, normalizedSection)) return;

    const path = CUSTOMER_SECTION_PATHS[normalizedSection];
    if (!path) {
      console.error(`Unknown customer section: ${normalizedSection}`);
      return;
    }

    if (location.pathname !== path) navigate(path);
  }

  /* =====================================================
      LOAD SAVED NOTIFICATIONS FROM LOCAL STORAGE
  ====================================================== */

  useEffect(() => {
    const savedNotifications = localStorage.getItem("customerNotifications");
    if (!savedNotifications) return;

    try {
      const parsedNotifications = JSON.parse(savedNotifications);
      if (Array.isArray(parsedNotifications)) {
        setNotifications(parsedNotifications);
      }
    } catch (error) {
      console.error("Failed to load saved notifications:", error);
    }
  }, []);

  /* =====================================================
      SAVE NOTIFICATIONS TO LOCAL STORAGE
  ====================================================== */

  const saveNotifications = (updatedNotifications) => {
    try {
      localStorage.setItem(
        "customerNotifications",
        JSON.stringify(updatedNotifications)
      );
    } catch (error) {
      console.error("Failed to save notifications:", error);
    }
  };

  /* =====================================================
      LOAD SAVED RESERVATION ACTIVITIES FROM LOCAL STORAGE
  ====================================================== */

  useEffect(() => {
    const savedActivities = localStorage.getItem("reservationActivities");
    if (!savedActivities) return;

    try {
      const parsedActivities = JSON.parse(savedActivities);
      if (
        parsedActivities &&
        typeof parsedActivities === "object" &&
        !Array.isArray(parsedActivities)
      ) {
        setReservationActivities(parsedActivities);
      }
    } catch (error) {
      console.error("Failed to load saved reservation activities:", error);
    }
  }, []);

  /* =====================================================
      SAVE RESERVATION ACTIVITIES TO LOCAL STORAGE
  ====================================================== */

  const saveReservationActivities = (updatedActivities) => {
    try {
      localStorage.setItem(
        "reservationActivities",
        JSON.stringify(updatedActivities)
      );
    } catch (error) {
      console.error("Failed to save reservation activities:", error);
    }
  };

  /* =====================================================
      APPEND RESERVATION ACTIVITY SAFELY
      Always reads the latest localStorage value first so
      activities cannot be lost because of stale React state.
  ====================================================== */
  const appendReservationActivity = (reservationId, activity) => {
    if (!reservationId) {
      console.error("Cannot save reservation activity: missing reservation ID.");
      return;
    }

    const key = String(reservationId);
    let savedActivities = {};

    try {
      const stored = localStorage.getItem("reservationActivities");

      if (stored) {
        const parsed = JSON.parse(stored);

        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          savedActivities = parsed;
        }
      }
    } catch (error) {
      console.error("Failed to read saved reservation activities:", error);
    }

    const existingActivities = Array.isArray(savedActivities[key])
      ? savedActivities[key]
      : [];

    const duplicate = existingActivities.some(
      (item) =>
        item.action === activity.action && item.details === activity.details
    );

    if (duplicate) {
      setReservationActivities(savedActivities);
      return;
    }

    const updatedActivities = {
      ...savedActivities,
      [key]: [...existingActivities, activity],
    };

    saveReservationActivities(updatedActivities);
    setReservationActivities(updatedActivities);

    console.log("Reservation activity saved locally:", key, activity);
  };

  /* =====================================================
      LOAD RESERVATIONS FROM MONGODB
      AND DETECT STATUS CHANGES
  ====================================================== */

  useEffect(() => {
    let intervalId;

    const loadReservations = async () => {
      try {
        const customerId = user?.id || user?._id;

        if (!customerId) {
          console.warn("No customer ID found. Cannot load reservations.");
          return;
        }

        const token = sessionStorage.getItem("token");
        const response = await fetch(apiUrl("reservations"), {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await response.json();

        if (!response.ok) {
          console.error("Load reservations error:", data);
          if (historyRefreshKey > 0) {
            setHistoryRefreshError(data.message || "Could not refresh reservations.");
          }
          return;
        }
        setHistoryRefreshError("");

        /* =================================================
            ONLY LOAD THIS CUSTOMER'S RESERVATIONS
        ================================================== */

        const customerReservations = data.filter(
          (reservation) =>
            String(reservation.customerId) === String(customerId)
        );

        /* =================================================
            CONVERT MONGODB DATA TO DASHBOARD FORMAT
        ================================================== */

        const formattedReservations = customerReservations.map(
          (reservation) => {
            const start = new Date(reservation.startAt);
            const end = new Date(reservation.endAt);

            const date = start.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            });

            const day = start.toLocaleDateString("en-US", {
              weekday: "short",
            });

            const checkIn = start.toLocaleTimeString("en-US", {
              hour: "2-digit",
              minute: "2-digit",
            });

            const checkOut = end.toLocaleTimeString("en-US", {
              hour: "2-digit",
              minute: "2-digit",
            });

            /*
              Find the frontend capsule
              using the actual MongoDB capsuleId.
            */
            const frontendCapsule = CAPSULES.find(
              (capsule) => capsule.capsuleId === reservation.capsuleId
            );

            return {
              id: String(reservation._id || reservation.id),
              date: `${date} (${day})`,
              capsule: frontendCapsule?.id || reservation.capsuleId,
              capsuleId: reservation.capsuleId,
              capsuleName:
                frontendCapsule?.name || reservation.capsuleName || `Service ${reservation.capsuleId}`,
              room: reservation.room || "",
              checkIn,
              checkOut,
              status: reservation.status,
              guestName: reservation.guestName,
              guestEmail: reservation.guestEmail,
              startAt: reservation.startAt,
              endAt: reservation.endAt,
              durationHours: reservation.durationHours,
              pricePerHour: reservation.pricePerHour,
              totalPrice: reservation.totalPrice,
            };
          }
        );

        /* =================================================
            DETECT PENDING -> CONFIRMED
            MongoDB remains the source of truth for status.
            localStorage only remembers the previous status
            so the customer can receive a local notification.
        ================================================== */

        const statusHistoryKey = `reservationStatusHistory_${customerId}`;

        let previousStatuses = {};

        try {
          const savedStatusHistory = localStorage.getItem(statusHistoryKey);

          if (savedStatusHistory) {
            previousStatuses = JSON.parse(savedStatusHistory) || {};
          }
        } catch (error) {
          console.error("Failed to load reservation status history:", error);
        }

        const updatedStatuses = { ...previousStatuses };

        const newlyConfirmedReservations = formattedReservations.filter(
          (reservation) =>
            previousStatuses[reservation.id] === "Pending" &&
            reservation.status === "Confirmed"
        );

        if (newlyConfirmedReservations.length > 0) {
          newlyConfirmedReservations.forEach((reservation) => {
            const confirmationActivity = {
              action: "Reservation Confirmed",
              details: `Reservation for Capsule ${reservation.capsule} has been confirmed by the staff.`,
              timestamp: new Date().toLocaleString(),
            };

            /* =========================================
                SAVE CONFIRMATION ACTIVITY LOCALLY
            ========================================== */

            appendReservationActivity(reservation.id, confirmationActivity);

            /* =========================================
                SAVE CONFIRMATION NOTIFICATION LOCALLY
            ========================================== */

            setNotifications((prev) => {
              const notificationId = `confirmed-${reservation.id}`;

              const alreadyNotified = prev.some(
                (notification) => notification.id === notificationId
              );

              if (alreadyNotified) {
                return prev;
              }

              const confirmationNotification = {
                id: notificationId,
                title: "Reservation Confirmed",
                message: `Your reservation for Capsule ${reservation.capsule} has been confirmed by the staff.`,
                status: "Confirmed",
                type: "confirmed",
                timestamp: new Date().toLocaleString(),
                read: false,
              };

              const updatedNotifications = [confirmationNotification, ...prev];

              saveNotifications(updatedNotifications);

              return updatedNotifications;
            });
          });
        }

        /* =================================================
            REMEMBER THE CURRENT STATUS OF EACH RESERVATION
        ================================================== */

        formattedReservations.forEach((reservation) => {
          updatedStatuses[reservation.id] = reservation.status;
        });

        try {
          localStorage.setItem(
            statusHistoryKey,
            JSON.stringify(updatedStatuses)
          );
        } catch (error) {
          console.error("Failed to save reservation status history:", error);
        }

        setReservationList(formattedReservations);

        console.log("Reservations loaded from MongoDB:", formattedReservations);
      } catch (error) {
        console.error("Failed to load reservations:", error);
        if (historyRefreshKey > 0) {
          setHistoryRefreshError(error.message || "Could not refresh reservations.");
        }
      } finally {
        setHistoryRefreshing(false);
      }
    };

    loadReservations();

    /*
      Poll MongoDB every 5 seconds so a staff approval
      can be detected even while the customer dashboard
      is already open.
    */
    intervalId = setInterval(loadReservations, 5000);

    return () => {
      clearInterval(intervalId);
    };
  }, [user?.id, user?._id, historyRefreshKey]);

  /* =====================================================
      SEARCH BAR
  ====================================================== */

  const filteredReservations = reservationList.filter((r) =>
    `${r.date} ${r.capsule} ${r.status}`.toLowerCase().includes(q)
  );

  /* =====================================================
      CURRENT RESERVATIONS
  ====================================================== */

  const reservations = filteredReservations.filter((r) =>
    ["Pending", "Confirmed", "Checked in", "Active"].includes(r.status)
  );

  /* =====================================================
      RESERVATION HISTORY
  ====================================================== */

  const historyReservations = filteredReservations.filter((r) =>
    ["Completed", "Cancelled", "Rejected"].includes(r.status)
  );

  /* =====================================================
      CAPSULE SEARCH
  ====================================================== */

  const capsules = CAPSULES.filter((c) =>
    `${c.id} ${c.status}`.toLowerCase().includes(q)
  );

  /* =====================================================
      DASHBOARD COUNTS
  ====================================================== */

  const upcomingCount = reservationList.filter((r) =>
    ["Pending", "Confirmed"].includes(r.status)
  ).length;

  const activeCount = reservationList.filter(
    (r) => ["Active", "Checked in"].includes(r.status)
  ).length;

  const completedCount = reservationList.filter(
    (r) => r.status === "Completed"
  ).length;

  const availableCapsuleCount = CAPSULES.filter(
    (c) => c.status === "Available"
  ).length;

  /* =====================================================
      UPCOMING RESERVATION
  ====================================================== */

  const upcomingReservation = (() => {
    const reservation = reservationList.find(
      (r) => r.status === "Pending" || r.status === "Confirmed"
    );

    if (!reservation) {
      return null;
    }

    const capsule = CAPSULES.find((c) =>
      c.id === reservation.capsule ||
      c.capsuleId === reservation.capsuleId ||
      c.capsuleId === reservation.capsule
    );

    const date = new Date(`${reservation.date}T00:00:00`);

    const day = date.toLocaleDateString("en-US", {
      weekday: "long",
    });

    return {
      ...reservation,
      day,
      image: getServicePhotos(reservation)[0] || capsule?.image || null,
    };
  })();

  /* =====================================================
      DASHBOARD STAT CARDS
  ====================================================== */

  const dashboardStats = [
    {
      label: "Upcoming Reservations",
      value: upcomingCount,
      note:
        upcomingCount > 0
          ? "Reservations waiting or confirmed"
          : "No upcoming reservations",
      icon: CalendarDays,
      tint: "bg-[#CFE9DC]",
      go: "My Reservation",
    },
    {
      label: "Active Reservation",
      value: activeCount,
      note: activeCount > 0 ? "Currently active booking" : "No active bookings",
      icon: BedSingle,
      tint: "bg-[#E4D3F7]",
      go: "My Reservation",
    },
    {
      label: "Completed Visits",
      value: completedCount,
      note: "Total completed visits",
      icon: CalendarDays,
      tint: "bg-[#CFE9DC]",
      go: "Reservation History",
    },
    {
      label: "Available Capsules",
      value: availableCapsuleCount,
      note: "Ready for booking",
      icon: BedSingle,
      tint: "bg-[#CFE9DC]",
      go: "Capsule Availability",
    },
  ];

  /* =====================================================
      NAVIGATION
  ====================================================== */

  const handleNavigate = (section) => {
    const normalizedSection =
      section === "History" ? "Reservation History" : section;

    if (!canAccessPage(user, normalizedSection)) return;
    changeSection(normalizedSection);

    if (
      normalizedSection !== "My Reservation" &&
      normalizedSection !== "Reservation History"
    ) {
      setSelectedReservation(null);
    }
  };

  /* =====================================================
      VIEW CURRENT RESERVATION
  ====================================================== */

  const handleViewReservation = (reservation) => {
    setSelectedReservation(reservation);
    setDetailSource("My Reservation");
    changeSection("My Reservation");
  };

  const handleViewUpcomingReservation = () => {
    setSelectedReservation(null);
    changeSection("My Reservation");
  };

  /* =====================================================
      VIEW HISTORY RESERVATION
  ====================================================== */

  const handleViewHistoryReservation = (reservation) => {
    setSelectedReservation(reservation);
    setDetailSource("Reservation History");
    changeSection("Reservation History");
  };

  /* =====================================================
      CANCEL RESERVATION
  ====================================================== */

  const handleCancelReservation = async (reservation) => {
    if (!reservation?.id) {
      console.error("Cannot cancel reservation: missing reservation ID");
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to cancel this reservation?"
    );

    if (!confirmed) {
      return;
    }

    try {
      console.log("Cancelling reservation:", reservation);

      /* =================================================
          UPDATE MONGODB
      ================================================== */

      const response = await fetch(
        apiUrl(`reservations/${encodeURIComponent(reservation.id)}`),
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            status: "Cancelled",
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        console.error("Cancel reservation API error:", data);
        alert(data.message || "Could not cancel reservation.");
        return;
      }

      console.log("Reservation cancelled in MongoDB:", data);

      /* =================================================
          UPDATED RESERVATION
      ================================================== */

      const updatedReservation = {
        ...reservation,
        status: data.status || "Cancelled",
      };

      /* =================================================
          UPDATE FRONTEND RESERVATION LIST
      ================================================== */

      setReservationList((prev) =>
        prev.map((item) =>
          item.id === reservation.id ? updatedReservation : item
        )
      );

      /* =================================================
          RECORD ACTIVITY
      ================================================== */

      const activity = {
        action: "Reservation Cancelled",
        details: `Reservation for Capsule ${reservation.capsule} was cancelled.`,
        timestamp: new Date().toLocaleString(),
      };

      appendReservationActivity(reservation.id, activity);

      /* =================================================
          UPDATE SELECTED RESERVATION
      ================================================== */

      setSelectedReservation(updatedReservation);

      /* =================================================
          KEEP THE CORRECT DETAIL SOURCE
      ================================================== */

      setDetailSource(
        active === "Reservation History"
          ? "Reservation History"
          : "My Reservation"
      );

      console.log("Reservation cancellation completed.");
    } catch (error) {
      console.error("Cancel reservation error:", error);

      alert(
        "Unable to connect to the server. Please make sure your backend server is running."
      );
    }
  };

  /* =====================================================
      RESCHEDULE RESERVATION
  ====================================================== */

  const handleRescheduleReservation = (reservation) => {
    console.log("Reschedule reservation:", reservation);

    setSelectedReservation(reservation);
    setRescheduleDate(dateInputValue(reservation.startAt));
    setRescheduleStartTime(timeInputValue(reservation.startAt));
    setRescheduleEndTime(timeInputValue(reservation.endAt));
    setIsRescheduling(true);
    setDetailSource("My Reservation");
    changeSection("My Reservation");
  };

  /* =====================================================
      SAVE RESCHEDULE
  ====================================================== */

  const handleSaveReschedule = async () => {
    if (!selectedReservation) return;

    const start = new Date(`${rescheduleDate}T${rescheduleStartTime}:00`);
    const end = new Date(`${rescheduleDate}T${rescheduleEndTime}:00`);
    const durationHours = (end.getTime() - start.getTime()) / (60 * 60 * 1000);
    if (
      Number.isNaN(start.getTime())
      || !Number.isFinite(durationHours)
      || durationHours < 0.5
      || durationHours > 24
    ) {
      alert("Enter a valid reservation time from 30 minutes to 24 hours.");
      return;
    }

    let response;
    let data;
    try {
      response = await fetch(
        apiUrl(`reservations/${encodeURIComponent(selectedReservation.id)}`),
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            startAt: start.toISOString(),
            durationHours,
          }),
        },
      );
      data = await response.json();
    } catch (error) {
      console.error("Reschedule reservation error:", error);
      alert("Unable to connect to the server. Please try again.");
      return;
    }
    if (!response.ok) {
      alert(data.message || "Could not reschedule reservation.");
      return;
    }

    const oldDate = selectedReservation.date;
    const oldStartTime = selectedReservation.checkIn;
    const oldEndTime = selectedReservation.checkOut;

    const updatedReservation = {
      ...selectedReservation,
      date: new Date(data.startAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }) + ` (${new Date(data.startAt).toLocaleDateString("en-US", { weekday: "short" })})`,
      checkIn: new Date(data.startAt).toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      checkOut: new Date(data.endAt).toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      startAt: data.startAt,
      endAt: data.endAt,
      durationHours: data.durationHours,
      totalPrice: data.totalPrice,
    };

    setReservationList((prev) =>
      prev.map((item) =>
        item.id === selectedReservation.id ? updatedReservation : item
      )
    );

    const activity = {
      action: "Reservation Rescheduled",
      details: `Schedule changed from ${oldDate}, ${oldStartTime} - ${oldEndTime} to ${updatedReservation.date}, ${updatedReservation.checkIn} - ${updatedReservation.checkOut}.`,
      timestamp: new Date().toLocaleString(),
    };

    appendReservationActivity(selectedReservation.id, activity);

    setSelectedReservation(updatedReservation);
    setIsRescheduling(false);
    setRescheduleDate("");
    setRescheduleStartTime("");
    setRescheduleEndTime("");
  };

  /* =====================================================
      RETURN
  ====================================================== */

  return (
    <div className="flex min-h-dvh w-full bg-[#F5FAF7] text-[#16352A]">
      {/* =====================================================
          SIDEBAR
      ====================================================== */}

      <Sidebar active={active} onNavigate={handleNavigate} />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* =====================================================
            HEADER
        ====================================================== */}

        <Header
          active={active}
          query={query}
          setQuery={setQuery}
          onNavigate={handleNavigate}
          notifications={notifications}
        />

        <main className="flex-1 overflow-y-auto p-6 md:p-8">
          {/* =====================================================
              DASHBOARD
          ====================================================== */}

          {active === "Dashboard" && (
            <>
              {/* Welcome Header */}

              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-bold text-[#0B4A2E]">
                    Welcome back, {user?.firstName || "Customer"}!
                  </h2>

                  <p className="mt-1 text-sm text-[#6F8E7F]">
                    Manage your reservations and workspace visits.
                  </p>
                </div>

                {/* Book Capsule */}

                <button
                  type="button"
                  onClick={() => changeSection("Book Services")}
                  disabled={!canAccessPage(user, "Book Services")}
                  title={canAccessPage(user, "Book Services") ? undefined : "You don't have permission to open this page."}
                  className={`inline-flex items-center gap-2 rounded-full bg-[#0B4A2E] px-5 py-2.5 text-sm font-medium text-white transition ${
                    canAccessPage(user, "Book Services") ? "hover:bg-[#09391F]" : "cursor-not-allowed opacity-50"
                  }`}
                >
                  <Plus className="h-4 w-4" />
                  Book Services
                </button>
              </div>

              {/* =================================================
                  STAT CARDS
              ================================================== */}

              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {dashboardStats.map((s) => (
                  <StatCard
                    key={s.label}
                    {...s}
                    onClick={() => changeSection(s.go)}
                    disabled={!canAccessPage(user, s.go)}
                  />
                ))}
              </div>

              {/* =================================================
                  UPCOMING + QUICK BOOK
              ================================================== */}

              <div className="mt-4 grid gap-4 lg:grid-cols-5">
                {/* UPCOMING RESERVATION */}

                <div className="lg:col-span-2">
                  {upcomingReservation ? (
                    <UpcomingReservation
                      reservation={upcomingReservation}
                      onView={handleViewUpcomingReservation}
                      onCancel={handleCancelReservation}
                      onViewAll={() => {
                        setSelectedReservation(null);
                        changeSection("My Reservation");
                      }}
                    />
                  ) : (
                    <div className="rounded-2xl bg-white p-6 shadow-sm">
                      <div className="flex items-center gap-2">
                        <CalendarDays className="h-5 w-5 text-[#0B4A2E]" />

                        <h3 className="font-semibold text-[#0B3B2A]">
                          Upcoming Reservation
                        </h3>
                      </div>

                      <div className="py-10 text-center">
                        <CalendarDays className="mx-auto h-10 w-10 text-[#9AAAA2]" />

                        <p className="mt-3 font-semibold text-[#0B3B2A]">
                          No upcoming reservations
                        </p>

                        <p className="mt-1 text-sm text-[#6F8E7F]">
                          Book a service to get started.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* QUICK BOOK */}

                <div className="lg:col-span-3">
                  <QuickBook
                    capsules={capsules}
                    onReserve={(capsuleId) => {
                      console.log("Reserve capsule:", capsuleId);
                      changeSection("Book Services");
                    }}
                    onViewAll={() => changeSection("Book Services")}
                  />
                </div>
              </div>

              {/* AVAILABLE SPACES */}

              <div className="mt-6">
                <AvailableSpaces
                  onViewAvailability={() => changeSection("Capsule Availability")}
                />
              </div>
            </>
          )}

          {/* =====================================================
              MY RESERVATION
          ====================================================== */}

          {active === "My Reservation" && (
            <>
              {selectedReservation && detailSource === "My Reservation" ? (
                <>
                  {isRescheduling ? (
                    <div className="rounded-2xl bg-white p-6 shadow-sm">
                      <div className="border-b border-[#E4EFE9] pb-4">
                        <h2 className="text-xl font-bold text-[#0B3B2A]">
                          Reschedule Reservation
                        </h2>

                        <p className="mt-1 text-sm text-[#6F8E7F]">
                          Update your reservation date and time.
                        </p>
                      </div>

                      <div className="mt-6 grid gap-5 sm:grid-cols-3">
                        {/* DATE */}

                        <div>
                          <label className="mb-2 block text-sm font-medium text-[#0B3B2A]">
                            Date
                          </label>

                          <input
                            type="date"
                            value={rescheduleDate}
                            onChange={(e) => setRescheduleDate(e.target.value)}
                            className="w-full rounded-lg border border-[#CFE3D9] px-3 py-2.5 text-sm outline-none focus:border-[#0B4A2E]"
                          />
                        </div>

                        {/* CHECK-IN */}

                        <div>
                          <label className="mb-2 block text-sm font-medium text-[#0B3B2A]">
                            Check-in
                          </label>

                          <input
                            type="time"
                            value={rescheduleStartTime}
                            onChange={(e) =>
                              setRescheduleStartTime(e.target.value)
                            }
                            className="w-full rounded-lg border border-[#CFE3D9] px-3 py-2.5 text-sm outline-none focus:border-[#0B4A2E]"
                          />
                        </div>

                        {/* CHECK-OUT */}

                        <div>
                          <label className="mb-2 block text-sm font-medium text-[#0B3B2A]">
                            Check-out
                          </label>

                          <input
                            type="time"
                            value={rescheduleEndTime}
                            onChange={(e) =>
                              setRescheduleEndTime(e.target.value)
                            }
                            className="w-full rounded-lg border border-[#CFE3D9] px-3 py-2.5 text-sm outline-none focus:border-[#0B4A2E]"
                          />
                        </div>
                      </div>

                      <div className="mt-6 flex gap-3 border-t border-[#E4EFE9] pt-5">
                        <button
                          type="button"
                          onClick={() => setIsRescheduling(false)}
                          className="rounded-lg border border-[#CFE3D9] px-4 py-2.5 text-sm font-medium text-[#0B4A2E] hover:bg-[#EEF7F2]"
                        >
                          Back
                        </button>

                        <button
                          type="button"
                          onClick={handleSaveReschedule}
                          className="rounded-lg bg-[#0B4A2E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#09391F]"
                        >
                          Save Changes
                        </button>
                      </div>
                    </div>
                  ) : (
                    <ReservationDetails
                      reservation={selectedReservation}
                      activities={
                        reservationActivities[selectedReservation?.id] || []
                      }
                      onBack={() => {
                        setSelectedReservation(null);
                        changeSection("My Reservation");
                      }}
                      onCancel={handleCancelReservation}
                      onReschedule={handleRescheduleReservation}
                    />
                  )}
                </>
              ) : (
                <MyReservations
                  reservations={reservations}
                  onView={handleViewReservation}
                  onCancel={handleCancelReservation}
                  onReschedule={handleRescheduleReservation}
                  onViewHistory={() => {
                    setSelectedReservation(null);
                    setDetailSource("Reservation History");
                    changeSection("Reservation History");
                  }}
                />
              )}
            </>
          )}

          {/* =====================================================
              CAPSULE AVAILABILITY
          ====================================================== */}

          {active === "Capsule Availability" && (
            <CapsuleAvailability
              onBook={(selection) => {
                setBookingSelection(selection);
                changeSection("Book Services");
              }}
            />
          )}

          {/* =====================================================
              BOOK SERVICES
          ====================================================== */}

          {active === "Book Services" && (
            <BookServices
              bookingSelection={bookingSelection}
              onBack={() => changeSection("Dashboard")}
              /* =================================================
                  SUBMIT RESERVATION
              ================================================== */
              onSubmit={async (reservation) => {
                try {
                  console.log("Reservation submitted:", reservation);

                  /* =================================================
                      GET LOGGED-IN CUSTOMER ID
                  ================================================== */

                  const customerId = user?.id || user?._id;

                  if (!customerId) {
                    alert(
                      "Customer account information is missing. Please log in again."
                    );
                    return;
                  }

                  /* =================================================
                      FIND ACTUAL MONGODB CAPSULE
                  ================================================== */

                  const selectedCapsule = {
                    id: reservation.capsuleId,
                    capsuleId: reservation.capsuleId,
                    name: reservation.capsuleName,
                    databaseName: reservation.room,
                    pricePerHour: reservation.pricePerHour,
                  };

                  if (!selectedCapsule || !selectedCapsule.capsuleId) {
                    alert(
                      "Selected capsule could not be found. Please select another capsule."
                    );

                    console.error("Capsule mapping error:", reservation.capsule);
                    return;
                  }

                  console.log("Selected frontend capsule:", selectedCapsule.id);
                  console.log(
                    "Actual MongoDB capsule ID:",
                    selectedCapsule.capsuleId
                  );

                  /* =================================================
                      CALCULATE RESERVATION TIME
                  ================================================== */

                  const start = new Date(
                    `${reservation.date}T${reservation.checkIn}:00`
                  );

                  const end = new Date(
                    `${reservation.endDate || reservation.date}T${reservation.checkOut}:00`
                  );

                  const durationHours =
                    (end.getTime() - start.getTime()) / (1000 * 60 * 60);

                  if (!Number.isFinite(durationHours) || durationHours <= 0) {
                    alert(
                      "Invalid reservation time. Please check your check-in and check-out time."
                    );
                    return;
                  }

                  /* =================================================
                      SEND RESERVATION TO BACKEND
                  ================================================== */

                  const response = await fetch(
                    `${API}/reservations`,
                    {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${sessionStorage.getItem("token") || ""}`,
                      },
                      body: JSON.stringify({
                        customerId: customerId,
                        capsuleId: selectedCapsule.capsuleId,
                        startAt: start.toISOString(),
                        durationHours: durationHours,
                        status: "Pending",
                      }),
                    }
                  );

                  const data = await response.json();

                  /* =================================================
                      HANDLE BACKEND ERROR
                  ================================================== */

                  if (!response.ok) {
                    console.error("Reservation API error:", data);
                    alert(data.message || "Could not submit reservation.");
                    return;
                  }

                  console.log("Reservation saved to MongoDB:", data);

                  /* =================================================
                      CREATE FRONTEND RESERVATION
                  ================================================== */

                  const newReservation = {
                    ...reservation,

                    id: String(
                      data._id ||
                        data.id ||
                        data.reservation?._id ||
                        data.reservation?.id ||
                        data.data?._id ||
                        data.data?.id ||
                        Date.now()
                    ),

                    status: data.status || "Pending",
                    capsule: reservation.capsule,
                    capsuleId: data.capsuleId || selectedCapsule.capsuleId,
                    capsuleName:
                      reservation.capsuleName || selectedCapsule.name,
                    databaseName: selectedCapsule.databaseName,
                    pricePerHour: selectedCapsule.pricePerHour,
                    date: reservation.date,
                    checkIn: reservation.checkIn,
                    checkOut: reservation.checkOut,
                  };

                  /* =================================================
                      REMEMBER INITIAL PENDING STATUS LOCALLY
                      This is only for detecting Pending -> Confirmed.
                      MongoDB remains the source of truth for status.
                  ================================================== */

                  try {
                    const statusHistoryKey = `reservationStatusHistory_${customerId}`;

                    const savedStatusHistory =
                      localStorage.getItem(statusHistoryKey);

                    const statusHistory = savedStatusHistory
                      ? JSON.parse(savedStatusHistory) || {}
                      : {};

                    statusHistory[newReservation.id] = newReservation.status;

                    localStorage.setItem(
                      statusHistoryKey,
                      JSON.stringify(statusHistory)
                    );
                  } catch (error) {
                    console.error(
                      "Failed to save initial reservation status:",
                      error
                    );
                  }

                  /* =================================================
                      CREATE NOTIFICATION
                  ================================================== */

                  const notification = {
                    id: Date.now(),
                    title: "Reservation Request Submitted",
                    message: `Your reservation request for ${newReservation.capsuleName || `service ${newReservation.capsule}`} has been submitted. Please wait for the admin to review and confirm your reservation.`,
                    status: "Pending",
                    type: "pending",
                    timestamp: new Date().toLocaleString(),
                    read: false,
                  };

                  /* =================================================
                      SAVE NOTIFICATION LOCALLY
                  ================================================== */

                  setNotifications((prev) => {
                    const updatedNotifications = [notification, ...prev];

                    saveNotifications(updatedNotifications);

                    return updatedNotifications;
                  });

                  /* =================================================
                      UPDATE FRONTEND RESERVATION LIST
                  ================================================== */

                  setReservationList((prev) => [newReservation, ...prev]);

                  /* =================================================
                      RECORD ACTIVITY
                  ================================================== */

                  const activity = {
                    action: "Reservation Submitted",
                    details: `Reservation for Capsule ${newReservation.capsule} was submitted.`,
                    timestamp: new Date().toLocaleString(),
                  };

                  appendReservationActivity(newReservation.id, activity);

                  /* =================================================
                      SHOW RESERVATION DETAILS
                  ================================================== */

                  setSelectedReservation(newReservation);
                  setDetailSource("My Reservation");
                  changeSection("My Reservation");
                } catch (error) {
                  console.error("Submit reservation error:", error);

                  alert(
                    "Unable to connect to the server. Please make sure your backend server is running."
                  );
                }
              }}
            />
          )}

          {/* =====================================================
              RESERVATION HISTORY
          ====================================================== */}

          {active === "Reservation History" && (
            <>
              {selectedReservation && detailSource === "Reservation History" ? (
                <ReservationDetails
                  reservation={selectedReservation}
                  activities={
                    reservationActivities[selectedReservation?.id] || []
                  }
                  onBack={() => {
                    setSelectedReservation(null);
                    changeSection("Reservation History");
                  }}
                  onCancel={handleCancelReservation}
                  onReschedule={handleRescheduleReservation}
                />
              ) : (
                <ReservationHistory
                  reservations={historyReservations}
                  refreshing={historyRefreshing}
                  refreshError={historyRefreshError}
                  onRefresh={() => {
                    setHistoryRefreshError("");
                    setHistoryRefreshing(true);
                    setHistoryRefreshKey((key) => key + 1);
                  }}
                  onView={(reservation) => {
                    setSelectedReservation(reservation);
                    setDetailSource("Reservation History");
                  }}
                />
              )}
            </>
          )}

          {/* =====================================================
              NOTIFICATION
          ====================================================== */}

          {active === "Notification" && (
            <Notification notifications={notifications} />
          )}

          {/* =====================================================
              PROFILE
          ====================================================== */}

          {active === "Profile" && <Profile user={user} />}

          {/* =====================================================
              ACTIVITY LOG (the customer's own audit log)
          ====================================================== */}

          {active === "Activity Log" && (
            <ActivityLog userId={user?.id || user?._id} />
          )}

          {/* =====================================================
              HELP & SUPPORT
          ====================================================== */}

          {active === "Help & Support" && (
            <div className="rounded-2xl bg-white p-8 shadow-sm">
              <h2 className="text-2xl font-bold text-[#0B4A2E]">
                Help & Support
              </h2>

              <p className="mt-2 text-sm text-[#6F8E7F]">
                Need help? Contact the Forrest co-working space team.
              </p>

              <div className="mt-6 rounded-xl bg-[#F5FAF7] p-5">
                <p className="text-sm text-[#6F8E7F]">
                  Help and support information will be added here.
                </p>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
