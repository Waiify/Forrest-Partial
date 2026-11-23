import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { userHasPermission } from "../../utils/permissionUtils.js";
import { clearLocalSession } from "../../utils/sessionSync.js";

const RAW_API = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");
const API_URL = RAW_API.endsWith("/api") ? RAW_API : `${RAW_API}/api`;

export default function StaffPermissionGate({
  resource,
  action,
  fallback,
  staffOnly = false,
  customerOnly = false,
  children,
}) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("checking");
  const [user, setUser] = useState(null);

  const verifySession = useCallback(async () => {
    const token = sessionStorage.getItem("token");
    if (!token) {
      setStatus("unauthorized");
      setUser(null);
      return;
    }

    setStatus("checking");
    try {
      const response = await fetch(`${API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.status === 401 || response.status === 403) {
        clearLocalSession();
        window.dispatchEvent(new CustomEvent("userUpdated", { detail: null }));
        setUser(null);
        setStatus("unauthorized");
        return;
      }
      if (!response.ok) throw new Error("Could not verify your account.");

      const verifiedUser = await response.json();
      if (!verifiedUser?.role) throw new Error("The server returned an invalid account.");
      sessionStorage.setItem("user", JSON.stringify(verifiedUser));
      window.dispatchEvent(new CustomEvent("userUpdated", { detail: verifiedUser }));
      setUser(verifiedUser);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void verifySession();
  }, [verifySession, attempt]);

  if (status === "checking") {
    return <div role="status" style={{ padding: 24, textAlign: "center" }}>Verifying access…</div>;
  }
  if (status === "error") {
    return (
      <div role="alert" style={{ padding: 24, textAlign: "center" }}>
        <p>We couldn’t verify your account. Check your connection and try again.</p>
        <button type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
      </div>
    );
  }
  if (status === "unauthorized") return <Navigate to="/login" replace />;

  const isAdmin = user.role === "admin";
  const isStaff = user.role === "staff";
  const isCustomer = user.role === "customer";

  if (customerOnly) {
    return isCustomer ? children : <Navigate to={isAdmin ? "/dashboard" : isStaff ? "/StaffDashboard" : "/login"} replace />;
  }
  if (staffOnly) {
    return isStaff ? children : <Navigate to={isAdmin ? "/dashboard" : isCustomer ? "/customer-dashboard" : "/login"} replace />;
  }
  if (resource === "adminOnly") {
    return isAdmin ? children : <Navigate to={isStaff ? (fallback || "/StaffDashboard") : isCustomer ? "/customer-dashboard" : "/login"} replace />;
  }
  if (isCustomer) return <Navigate to="/customer-dashboard" replace />;
  if (!isAdmin && !isStaff) return <Navigate to="/login" replace />;
  if (isStaff && resource && action && !userHasPermission(user, resource, action)) {
    return <Navigate to={fallback || "/"} replace />;
  }
  return children;
}
