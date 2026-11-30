import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import pageBackground from "../../assets/page_background.jpeg";
import { BedSingle, ChevronLeft, ChevronRight } from "lucide-react";

import StaffHeader from "../components/StaffHeader.jsx";
import StaffSidebar from "../components/StaffSidebar.jsx";
import { canAccessPage, useLiveSessionUser } from "../../utils/permissionUtils.js";
import { CAPSULES as STATIC_CAPSULES } from "../../customer/data/customerDashboardData.js";
import { getServicePhotos } from "../../customer/data/servicePhotos.js";
import { API_ROOT as API } from "../../services/apiUrl.js";

function apiHeaders() {
  const token = sessionStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const ROUTES = {
  Dashboard: "/api/staff/dashboard",
  StaffSpacesandServicesManagement: "/api/staff/service-management",
  StaffSpacesandServicesAvailability: "/api/staff/service-availability",
  StaffReservation: "/api/staff/reservations",
  StaffReservationHistory: "/api/staff/reservation-history",
  StaffQRScanner: "/api/staff/qr-scanner",
  StaffSystemLogs: "/api/staff/system-logs",
};
const PAGE_TITLES = {
  Dashboard: "Dashboard",
  StaffSpacesandServicesManagement: "Spaces and Services Management",
  StaffSpacesandServicesAvailability: "Spaces and Services Availability",
  StaffReservation: "Reservation",
  StaffReservationHistory: "Reservation History",
  StaffQRScanner: "QR Scanner",
  StaffSystemLogs: "System Logs",
};

// These rooms always show a card, in this order, even when empty.
// Any other room found in the database appears after them (A-Z).
const DEFAULT_ROOMS = [
  "Study Room",
  "Capsule Pods",
  "VIP Room",
  "Conference Room",
  "Life Room",
  "Board Room",
];

// Legend (the 4 statuses shown in the design)
const LEGEND = [
  { status: "Available", label: "Available", dot: "bg-[#3aae8c]" },
  { status: "Occupied", label: "Occupied", dot: "bg-[#a66be3]" },
  { status: "Reserved", label: "Reserved", dot: "bg-[#f2b64f]" },
  { status: "Under Maintenance", label: "Maintenance", dot: "bg-[#df6267]" },
];

// Keys are the exact status strings stored in the database
const STATUS_CONFIG = {
  "Available": { label: "Available", tile: "bg-[#86D0BB]", text: "text-[#0B3B2A]" },
  "Reserved": { label: "Reserved", tile: "bg-[#F0B65A]", text: "text-[#4A3208]" },
  "Occupied": { label: "Occupied", tile: "bg-[#B27DEB]", text: "text-[#2C1250]" },
  "Coming Soon": { label: "Coming Soon", tile: "bg-[#EAD86D]", text: "text-[#4A430F]" },
  "Under Maintenance": {
    label: "Maintenance",
    tile: "bg-[#E06666]",
    text: "text-[#4A1010]",
  },
};

const MAX_TILES = 3;

// Converts a database document into the shape this page uses.
// The server tags every document with the room (collection) it came from.
function mapRecord(c) {
  return {
    id: `${c.room}-${c.capsuleId}`,
    capsuleId: c.capsuleId,
    name: c.capsuleName,
    status: c.status,
    category: c.room,
    image: c.image,
    images: c.images,
  };
}

// Status tile shown over the room photo.
function SpaceTile({ room, onClick, canView }) {
  const config = STATUS_CONFIG[room.status] ?? STATUS_CONFIG["Available"];

  return (
    <button
      type="button"
      onClick={() => canView && onClick(room.category)}
      disabled={!canView}
      title={canView ? `${room.name} · ${config.label}` : "You don't have permission to open this page."}
      className={`flex h-[104px] w-[112px] shrink-0 flex-col items-center justify-center rounded-[14px] shadow-sm transition ${config.tile} ${config.text} ${canView ? "hover:-translate-y-0.5 hover:shadow-md" : "cursor-not-allowed opacity-60"} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B3B2A]`}
    >
      <span className="px-1 text-center text-[19px] font-medium leading-none">{room.name}</span>
      <span className="mt-1 px-1 text-center text-[9px] font-medium leading-tight">{config.label}</span>
    </button>
  );
}

function CategoryCard({ title, rooms, onView, canView = true }) {
  const shown = rooms.slice(0, MAX_TILES);
  const showAll = rooms.length > 1;
  const uploadedRoomImages = rooms.flatMap((item) => {
    if (!Array.isArray(item.images) || item.images.length === 0) return [];
    return getServicePhotos({
      room: title,
      capsuleId: item.capsuleId || item.id,
      capsuleName: item.capsuleName || item.name,
      images: item.images,
    });
  });
  const fallbackRoomImages = getServicePhotos({
    room: title,
    capsuleId: rooms[0]?.capsuleId,
    capsuleName: rooms[0]?.name,
  });
  const images = uploadedRoomImages.length
    ? uploadedRoomImages
    : fallbackRoomImages.length
      ? fallbackRoomImages
      : title === "Capsule Pods" && STATIC_CAPSULES[0]?.image
        ? [STATIC_CAPSULES[0].image]
        : [];
  const imageKey = images.join("|");
  const [galleryState, setGalleryState] = useState({ imageKey, index: 0 });
  const imageIndex = galleryState.imageKey === imageKey ? galleryState.index : 0;
  const touchStartX = useRef(null);

  const movePhoto = (direction) => {
    if (images.length < 2) return;
    setGalleryState((current) => {
      const currentIndex = current.imageKey === imageKey ? current.index : 0;
      return {
        imageKey,
        index: (currentIndex + direction + images.length) % images.length,
      };
    });
  };
  const isCompactRoom = title === "Study Room" || title === "Capsule Pods";

  return (
    <div className={`relative isolate overflow-hidden rounded-[20px] bg-[#b3b3b3] px-4 pb-5 pt-4 ${isCompactRoom ? "h-[180px]" : "min-h-[170px]"}`}>
      <div
        className="absolute inset-0 overflow-hidden rounded-[20px] bg-gradient-to-br from-[#DCEDE4] to-[#BFDCCB]"
        onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }}
        onTouchEnd={(event) => {
          const startX = touchStartX.current;
          const endX = event.changedTouches[0]?.clientX;
          touchStartX.current = null;
          if (startX == null || endX == null || Math.abs(startX - endX) < 40) return;
          movePhoto(endX < startX ? 1 : -1);
        }}
      >
        {images.length ? (
          <img src={images[imageIndex]} alt={`${title} room`} className="h-full w-full scale-105 select-none object-cover blur-[2px]" draggable="false" />
        ) : (
          <div className="flex h-full items-center justify-center text-[#4D8067]"><BedSingle className="h-12 w-12" /></div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/30 to-black/20" />
        {images.length > 1 && (
          <>
            <button type="button" aria-label={`Previous ${title} photo`} onClick={() => movePhoto(-1)} className="absolute left-2 top-1/2 z-30 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/65 text-white shadow-lg transition hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><ChevronLeft className="h-5 w-5" /></button>
            <button type="button" aria-label={`Next ${title} photo`} onClick={() => movePhoto(1)} className="absolute right-2 top-1/2 z-30 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/65 text-white shadow-lg transition hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><ChevronRight className="h-5 w-5" /></button>
            <span className="absolute bottom-2 right-2 rounded-full bg-black/55 px-2 py-1 text-[10px] font-medium text-white">{imageIndex + 1} / {images.length}</span>
          </>
        )}
      </div>
      <div className="relative z-10 mb-3 flex min-h-7 items-center justify-between gap-3">
        <h3 className="text-[17px] font-bold leading-tight text-white drop-shadow-md">
          {title}{" "}<span className="text-[12px] font-semibold text-white/90">({rooms.length})</span>
        </h3>
        <button
          type="button"
          onClick={() => { if (canView) onView(title); }}
          disabled={!canView}
          title={canView ? undefined : "You don't have permission to open this page."}
          className={`shrink-0 text-[12px] font-bold text-white drop-shadow-md ${canView ? "hover:underline" : "cursor-not-allowed opacity-40"}`}
        >
          {showAll ? "View All" : "View"}
        </button>
      </div>

      {shown.length === 0 ? (
        <div className="relative z-10 py-6 text-center text-[12px] text-white drop-shadow-md">
          No services to show
        </div>
      ) : (
        <div className={`relative z-10 flex flex-wrap justify-center gap-3 ${isCompactRoom ? "max-h-[108px] overflow-y-auto" : ""}`}>
          {shown.map((room) => (
            <SpaceTile key={room.id} room={room} onClick={onView} canView={canView} />
          ))}
        </div>
      )}
    </div>
  );
}

// Display only: no editing happens here
function SpaceStatus({ rooms, categories, loading, loadError, onView, canView = true }) {
  const [filter, setFilter] = useState("all");

  const visibleRooms =
    filter === "all" ? rooms : rooms.filter((r) => r.status === filter);

  return (
    <div className="w-full rounded-[20px] bg-white px-6 pb-8 pt-5 shadow-md">
      <h2 className="text-[19px] font-bold text-[#0b4d2c]">
        Real-Time Forrest Spaces and Services Availability
      </h2>
      <p className="text-[12px] text-slate-400">
        Updates automatically as reservations change
      </p>
      {loadError && (
        <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError.includes("429")
            ? "The service list was refreshed too often. Wait a minute for it to refresh again."
            : `${loadError} Check that the backend is running and VITE_API_URL points to it.`}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-5">
        {LEGEND.map(({ status, label, dot }) => {
          const isActive = filter === status;
          return (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(isActive ? "all" : status)}
              className={`flex items-center gap-1.5 text-[11px] ${
                isActive
                  ? "font-bold text-slate-900"
                  : "font-medium text-slate-500"
              }`}
            >
              <span className={`h-[11px] w-[11px] rounded-full ${dot}`} />
              {label}
            </button>
          );
        })}
      </div>

      <div className="mt-5">
        {loading && categories.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            Loading...
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-2">
            {categories.map((category) => (
              <CategoryCard
                key={category}
                title={category}
                rooms={visibleRooms.filter((r) => r.category === category)}
                onView={onView}
                canView={canView}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function StaffSpacesandServicesAvailability() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useLiveSessionUser();

  const [spaces, setSpaces] = useState([]);
  // Start with the default rooms so cards show right away
  const [categories, setCategories] = useState(DEFAULT_ROOMS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const active =
    Object.entries(ROUTES).find(
      ([, path]) => path === location.pathname
    )?.[0] ?? "StaffSpacesandServicesAvailability";

  const canManageSpaces = canAccessPage(user, "StaffSpacesandServicesManagement");

  function handleNavigate(section) {
    const path = ROUTES[section] ?? ROUTES.StaffSpacesandServicesAvailability;
    if (!canAccessPage(user, path)) return;
    navigate(path);
  }

  // "View" / "View All" -> go to the management page for that room
  function handleView(category) {
    if (!canManageSpaces) return;
    navigate(ROUTES.StaffSpacesandServicesManagement, {
      state: { category },
    });
  }

  // Refresh frequently enough for new services to appear while staying under the shared API limit.
  useEffect(() => {
    let active = true;
    const loadSpaces = async () => {
      try {
        const [spacesRes, roomsRes] = await Promise.all([
          fetch(`${API}/capsules?archived=false&scope=all`, { headers: apiHeaders(), cache: "no-store" }),
          fetch(`${API}/capsules/rooms`, { headers: apiHeaders(), cache: "no-store" }).catch(() => null),
        ]);

        if (!spacesRes.ok) throw new Error(`Could not load services (${spacesRes.status}).`);
        const data = await spacesRes.json();
        if (!Array.isArray(data)) throw new Error("capsules did not return a list");

        const rows = data.map(mapRecord);

        let serverRooms = [];
        if (roomsRes && roomsRes.ok) {
          const list = await roomsRes.json();
          if (Array.isArray(list)) serverRooms = list;
        }

        const extras = [
          ...new Set([...serverRooms, ...rows.map((r) => r.category)]),
        ]
          .filter((r) => r && String(r).trim().toLowerCase() !== "try room" && !DEFAULT_ROOMS.includes(r))
          .sort((a, b) => a.localeCompare(b));

        if (!active) return;
        setSpaces(rows);
        setCategories([...DEFAULT_ROOMS, ...extras]);
        setLoadError("");
      } catch (err) {
        if (!active) return;
        console.warn("Could not load spaces from the configured API:", err);
        setLoadError(err.message || "Could not load services from the backend.");
      } finally {
        if (active) setLoading(false);
      }
    };
    const refreshSpaces = () => { void loadSpaces(); };
    void loadSpaces();
    const timer = setInterval(refreshSpaces, 15000);
    window.addEventListener("focus", refreshSpaces);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refreshSpaces);
    };
  }, []);

  return (
    <div className="flex min-h-dvh w-full text-slate-900">
      <StaffSidebar active={active} onNavigate={handleNavigate} />

      <div
        className="flex min-w-0 flex-1 flex-col overflow-hidden"
        style={{
          backgroundImage: `
            linear-gradient(
              rgba(190, 210, 207, 0.68),
              rgba(190, 210, 207, 0.68)
            ),
            url(${pageBackground})
          `,
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        }}
      >
        <StaffHeader active={PAGE_TITLES[active]} />

        <main className="flex-1 overflow-y-auto p-6">
          <div className="mx-auto w-full">
            <SpaceStatus
              rooms={spaces}
              categories={categories}
              loading={loading}
              loadError={loadError}
              onView={handleView}
              canView={canManageSpaces}
            />
          </div>
        </main>
      </div>
    </div>
  );
}
