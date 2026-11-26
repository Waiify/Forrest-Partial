import { useEffect, useState } from "react";
import { API_ROOT as API } from "../services/apiUrl.js";

// Everything counts as ON until the server says otherwise. If the request fails,
// the options stay visible, and the server still blocks anything the admin turned off.
const DEFAULTS = {
  googleAuthEnabled: true,
  googleMapsEnabled: true,
  pdfExportEnabled: true,
  recaptchaEnabled: true,
  emailEnabled: true,
  googleDriveEnabled: true,
  qrCodeEnabled: true,
  settingsLoaded: false,
};

// Reads the admin's on/off settings from the server.
export default function useSettings() {
  const [settings, setSettings] = useState(DEFAULTS);

  useEffect(() => {
    let current = true;
    fetch(`${API}/public/settings`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Request failed"))))
      .then((data) => current && setSettings({ ...DEFAULTS, ...data, settingsLoaded: true }))
      .catch(() => {
        if (current) setSettings({ ...DEFAULTS, settingsLoaded: true });
      });
    return () => {
      current = false;
    };
  }, []);

  return settings;
}