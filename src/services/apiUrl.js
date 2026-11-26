const configuredApiRoot = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");

export const API_ROOT = configuredApiRoot.endsWith("/api/v1")
  ? configuredApiRoot
  : configuredApiRoot.endsWith("/api")
    ? `${configuredApiRoot}/v1`
    : `${configuredApiRoot}/api/v1`;

export function apiUrl(endpoint = "") {
  const path = String(endpoint).replace(/^\/+/, "");
  return path ? `${API_ROOT}/${path}` : API_ROOT;
}
