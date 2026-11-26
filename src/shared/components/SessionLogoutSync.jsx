import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

import { onRemoteLogout } from "../../utils/sessionSync.js";

// Logs out any tab that did not initiate the logout, then sends it to login.
export default function SessionLogoutSync() {
  const navigate = useNavigate();

  useEffect(
    () => onRemoteLogout(() => navigate("/api/auth/login", { replace: true })),
    [navigate]
  );

  return null;
}
