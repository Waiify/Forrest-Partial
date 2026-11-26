import { useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { authApiUrl } from "../../services/authApi.js";
import { readSessionUser, userHasPermission } from "../../utils/permissionUtils.js";
import { clearLocalSession } from "../../utils/sessionSync.js";

export default function StaffPermissionGate({
  resource,
  action,
  fallback,
  staffOnly = false,
  customerOnly = false,
  children,
}) {
  const cachedUser = readSessionUser();
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState(() => {
    if (!sessionStorage.getItem("token")) return "unauthorized";
    return cachedUser?.role ? "ready" : "checking";
  });
  const [user, setUser] = useState(cachedUser);
  const hasCachedUser = useRef(Boolean(cachedUser?.role));

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const verifySession = async () => {
      const token = sessionStorage.getItem("token");
      if (!token) return;

      try {
        const response = await fetch(authApiUrl("me"), {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!active) return;
        if (response.status === 401 || response.status === 403) {
          clearLocalSession();
          window.dispatchEvent(new CustomEvent("userUpdated", { detail: null }));
          hasCachedUser.current = false;
          setUser(null);
          setStatus("unauthorized");
          return;
        }
        if (!response.ok) throw new Error("Could not verify your account.");

        const verifiedUser = await response.json();
        if (!active) return;
        if (!verifiedUser?.role) throw new Error("The server returned an invalid account.");
        sessionStorage.setItem("user", JSON.stringify(verifiedUser));
        window.dispatchEvent(new CustomEvent("userUpdated", { detail: verifiedUser }));
        hasCachedUser.current = true;
        setUser(verifiedUser);
        setStatus("ready");
      } catch (error) {
        if (!active || error.name === "AbortError") return;
        console.error("Could not verify the current session.", error);
        if (!hasCachedUser.current) setStatus("error");
      }
    };
    void verifySession();
    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt]);

  if (status === "checking") {
    return <div role="status" style={{ padding: 24, textAlign: "center" }}>Verifying access…</div>;
  }
  if (status === "error") {
    return (
      <div role="alert" style={{ padding: 24, textAlign: "center" }}>
        <p>We couldn’t verify your account. Check your connection and try again.</p>
        <button
          type="button"
          onClick={() => {
            if (!sessionStorage.getItem("token")) {
              hasCachedUser.current = false;
              setUser(null);
              setStatus("unauthorized");
              return;
            }
            setStatus("checking");
            setAttempt((value) => value + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  if (status === "unauthorized") return <Navigate to="/api/auth/login" replace />;

  const isAdmin = user.role === "admin";
  const isStaff = user.role === "staff";
  const isCustomer = user.role === "customer";

  if (customerOnly) {
    return isCustomer ? children : <Navigate to={isAdmin ? "/api/admin/dashboard" : isStaff ? "/api/staff/dashboard" : "/api/auth/login"} replace />;
  }
  if (staffOnly) {
    return isStaff ? children : <Navigate to={isAdmin ? "/api/admin/dashboard" : isCustomer ? "/api/customer/dashboard" : "/api/auth/login"} replace />;
  }
  if (resource === "adminOnly") {
    return isAdmin ? children : <Navigate to={isStaff ? (fallback || "/api/staff/dashboard") : isCustomer ? "/api/customer/dashboard" : "/api/auth/login"} replace />;
  }
  if (isCustomer) return <Navigate to="/customer-dashboard" replace />;
  if (!isAdmin && !isStaff) return <Navigate to="/api/auth/login" replace />;
  if (isStaff && resource && action && !userHasPermission(user, resource, action)) {
    return <Navigate to={fallback || "/"} replace />;
  }
  return children;
}
