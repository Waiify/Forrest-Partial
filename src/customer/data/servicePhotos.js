import { CAPSULES as STATIC_CAPSULES } from "./customerDashboardData.js";

const RAW_API = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");
const API = RAW_API.endsWith("/api") ? RAW_API : `${RAW_API}/api`;

function sortPhotoModules(modules) {
  return Object.entries(modules)
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([, image]) => image);
}

const ROOM_PHOTOS = {
  "board room": sortPhotoModules(import.meta.glob("../../assets/Board room/*.jpg", { eager: true, import: "default" })),
  "conference room": sortPhotoModules(import.meta.glob("../../assets/Conference room/*.jpg", { eager: true, import: "default" })),
  "life room": sortPhotoModules(import.meta.glob("../../assets/LifeRoom/*.jpg", { eager: true, import: "default" })),
  "study room": sortPhotoModules(import.meta.glob("../../assets/Study room/*.jpg", { eager: true, import: "default" })),
  "vip room": sortPhotoModules(import.meta.glob("../../assets/VIP room/*.jpg", { eager: true, import: "default" })),
};

const CAPSULE_PHOTOS = new Map();
for (const capsule of STATIC_CAPSULES) {
  for (const alias of [capsule.capsuleId, capsule.id, capsule.name]) {
    CAPSULE_PHOTOS.set(String(alias).trim().toLowerCase(), capsule.image);
  }
}

const ROOM_CAPSULE_PHOTOS = new Map([
  ["r-06", STATIC_CAPSULES.find((capsule) => capsule.id === "A1")?.image],
  ["r-67", STATIC_CAPSULES.find((capsule) => capsule.id === "A2")?.image],
  ["r-2", STATIC_CAPSULES.find((capsule) => capsule.id === "A3")?.image],
  ["r-23", STATIC_CAPSULES.find((capsule) => capsule.id === "A4")?.image],
  ["r-24", STATIC_CAPSULES.find((capsule) => capsule.id === "A5")?.image],
]);

export function getServicePhotos(space = {}) {
  const capsuleIdentifier = space.capsuleId || space.id;
  if (Array.isArray(space.images) && space.images.length) {
    const uploadedPhotos = space.images
      .map((image) => {
        const fileId = image?.fileId || (typeof image === "string" ? image.match(/[?&]id=([a-zA-Z0-9_-]+)/)?.[1] : null);
        if (fileId && capsuleIdentifier) {
          return `${API}/capsules/${encodeURIComponent(capsuleIdentifier)}/images/${encodeURIComponent(fileId)}`;
        }
        if (typeof image === "string") return image;
        return image?.url;
      })
      .filter((url) => typeof url === "string" && url);
    if (uploadedPhotos.length) return uploadedPhotos;
  }
  const roomName = String(space.room || "").trim().toLowerCase();
  if (ROOM_PHOTOS[roomName]?.length) return ROOM_PHOTOS[roomName];

  const aliases = [space.capsuleId, space.capsuleName, space.name, space.id]
    .filter(Boolean)
    .map((value) => String(value).trim().toLowerCase());
  const capsulePhoto = aliases
    .map((alias) => CAPSULE_PHOTOS.get(alias) || ROOM_CAPSULE_PHOTOS.get(alias))
    .find(Boolean);
  return capsulePhoto ? [capsulePhoto] : [];
}
