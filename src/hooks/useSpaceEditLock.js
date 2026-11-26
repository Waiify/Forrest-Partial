import { useCallback, useEffect, useRef, useState } from "react";
import { EDIT_LOCK_CONFLICT_CODE, getEditLockConflictMessage } from "../utils/editLockMessages.js";
import { apiUrl } from "../services/apiUrl.js";

const API = apiUrl("capsules");
const HEARTBEAT_INTERVAL = 60_000;

export default function useSpaceEditLock() {
  const [lock, setLock] = useState({ status: "idle", id: "", ownerName: "", error: "" });
  const lockRef = useRef(lock);
  const releaseSentRef = useRef(false);
  const generationRef = useRef(0);
  const failedSaveAttemptsRef = useRef(0);

  const updateLock = useCallback((next) => {
    lockRef.current = next;
    setLock(next);
  }, []);

  const acquire = useCallback(async (id) => {
    if (lockRef.current.id !== id) failedSaveAttemptsRef.current = 0;
    const generation = ++generationRef.current;
    releaseSentRef.current = false;
    updateLock({ status: "acquiring", id, ownerName: "", error: "" });
    try {
      const response = await fetch(`${API}/${encodeURIComponent(id)}/lock`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (generation !== generationRef.current) {
        if (response.ok) {
          fetch(`${API}/${encodeURIComponent(id)}/lock/release`, { method: "POST" }).catch((error) => {
            console.error("Could not release a late-acquired space lock:", error);
          });
        }
        return false;
      }
      if (response.status === 423) {
        updateLock({
          status: "blocked",
          id,
          ownerName: data.locked_by_name || "another user",
          error: "",
        });
        return false;
      }
      if (!response.ok) throw new Error(data.message || "Could not acquire edit lock.");
      updateLock({ status: "owned", id, ownerName: "", error: "" });
      return true;
    } catch (error) {
      if (generation !== generationRef.current) return false;
      updateLock({ status: "error", id, ownerName: "", error: error.message });
      return false;
    }
  }, [updateLock]);

  const release = useCallback(async () => {
    const current = lockRef.current;
    const generation = ++generationRef.current;
    failedSaveAttemptsRef.current = 0;
    if (current.status !== "owned" || !current.id || releaseSentRef.current) {
      updateLock({ status: "idle", id: "", ownerName: "", error: "" });
      return;
    }
    releaseSentRef.current = true;
    try {
      const response = await fetch(`${API}/${encodeURIComponent(current.id)}/lock/release`, {
        method: "POST",
      });
      if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
    } catch (error) {
      console.error("Could not release space edit lock:", error);
    }
    if (generation === generationRef.current) {
      updateLock({ status: "idle", id: "", ownerName: "", error: "" });
    }
  }, [updateLock]);

  const completeSave = useCallback(() => {
    generationRef.current += 1;
    failedSaveAttemptsRef.current = 0;
    releaseSentRef.current = true;
    updateLock({ status: "idle", id: "", ownerName: "", error: "" });
  }, [updateLock]);

  const getSaveErrorMessage = useCallback((error) => {
    if (error?.code !== EDIT_LOCK_CONFLICT_CODE) {
      return error?.message || "Could not save your changes.";
    }
    failedSaveAttemptsRef.current += 1;
    return getEditLockConflictMessage(failedSaveAttemptsRef.current);
  }, []);

  const markLost = useCallback((message = "The edit lock was lost. Reload before saving.") => {
    updateLock({ ...lockRef.current, status: "lost", error: message });
  }, [updateLock]);

  useEffect(() => {
    if (lock.status !== "owned") return undefined;
    const id = lock.id;
    let heartbeatInFlight = false;
    const timer = window.setInterval(async () => {
      if (heartbeatInFlight) return;
      heartbeatInFlight = true;
      try {
        const response = await fetch(`${API}/${encodeURIComponent(id)}/lock/heartbeat`, {
          method: "POST",
        });
        if (lockRef.current.id !== id || lockRef.current.status !== "owned") return;
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          markLost(data.message || "The edit lock was lost. Reload before saving.");
        }
      } catch (error) {
        if (lockRef.current.id !== id || lockRef.current.status !== "owned") return;
        console.error("Could not refresh space edit lock:", error);
        markLost("Could not refresh the edit lock. Reload before saving.");
      } finally {
        heartbeatInFlight = false;
      }
    }, HEARTBEAT_INTERVAL);
    return () => window.clearInterval(timer);
  }, [lock.id, lock.status, markLost]);

  useEffect(() => {
    if (lock.status !== "owned") return undefined;
    const id = lock.id;
    const releaseWithBeacon = () => {
      if (releaseSentRef.current) return;
      releaseSentRef.current = true;
      const token = sessionStorage.getItem("token");
      if (!token) {
        console.error("Could not release space edit lock because the session token is missing.");
        return;
      }
      const url = `${API}/${encodeURIComponent(id)}/lock/release`;
      const body = new URLSearchParams({ token });
      if (!navigator.sendBeacon || !navigator.sendBeacon(url, body)) {
        fetch(url, { method: "POST", body, keepalive: true }).catch((error) => {
          console.error("Could not send space edit lock release:", error);
        });
      }
    };
    window.addEventListener("pagehide", releaseWithBeacon);
    return () => {
      window.removeEventListener("pagehide", releaseWithBeacon);
      if (lockRef.current.id === id && lockRef.current.status === "owned") releaseWithBeacon();
    };
  }, [lock.id, lock.status]);

  return { lock, acquire, release, completeSave, markLost, getSaveErrorMessage };
}
