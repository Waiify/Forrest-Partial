// Keeps authentication in sync across tabs/windows of the same origin.
// sessionStorage is isolated per tab, so a logout in one tab cannot clear
// another tab directly. We use BroadcastChannel for instant delivery and a
// localStorage signal (storage events + focus checks) as a fallback.

const CHANNEL_NAME = "forrest-auth-session";
const SIGNAL_KEY = "forrest-logout-signal";

let channel = null;
let lastSignal = readSignal();

function readSignal() {
  try {
    return localStorage.getItem(SIGNAL_KEY);
  } catch {
    return null;
  }
}

function getChannel() {
  if (channel) return channel;
  if (typeof BroadcastChannel === "undefined") return null;
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
  } catch {
    return null;
  }
  return channel;
}

function hasSession() {
  return Boolean(
    sessionStorage.getItem("token") || sessionStorage.getItem("user")
  );
}

// Remove all auth-related keys from this tab's session.
export function clearLocalSession() {
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("user");
  sessionStorage.removeItem("pendingToken");
  sessionStorage.removeItem("settingsUnlockToken");
}

// Call from the logout button: clear this tab and tell every other tab to do
// the same. The localStorage signal also covers tabs that are suspended when
// the BroadcastChannel message is sent.
export function broadcastLogout() {
  clearLocalSession();
  try {
    localStorage.setItem(SIGNAL_KEY, String(Date.now()));
  } catch {
    // localStorage unavailable; BroadcastChannel still handles open tabs.
  }
  try {
    getChannel()?.postMessage({ type: "logout" });
  } catch {
    // Ignore channel errors; the localStorage signal is the fallback.
  }
}

// Subscribe to logout signals from other tabs.
// Returns an unsubscribe function. The handler is idempotent: it does nothing
// when this tab is already logged out.
export function onRemoteLogout(onLogout) {
  function handle() {
    if (!hasSession()) return;
    clearLocalSession();
    window.dispatchEvent(new CustomEvent("userUpdated", { detail: null }));
    onLogout();
  }

  const bc = getChannel();
  const onMessage = (event) => {
    if (event?.data?.type === "logout") handle();
  };
  bc?.addEventListener("message", onMessage);

  const onStorage = (event) => {
    if (event.key !== SIGNAL_KEY) return;
    lastSignal = event.newValue;
    handle();
  };
  window.addEventListener("storage", onStorage);

  const onFocus = () => {
    const current = readSignal();
    if (current === lastSignal) return;
    lastSignal = current;
    handle();
  };
  window.addEventListener("focus", onFocus);

  return () => {
    bc?.removeEventListener("message", onMessage);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("focus", onFocus);
  };
}
