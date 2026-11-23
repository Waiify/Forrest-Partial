import { useCallback, useEffect, useRef, useState } from "react";
import { EDIT_LOCK_CONFLICT_CODE, getEditLockConflictMessage } from "../utils/editLockMessages.js";

export { EDIT_LOCK_CONFLICT_CODE, getEditLockConflictMessage } from "../utils/editLockMessages.js";

const RAW_API = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");
const API = RAW_API.endsWith("/api") ? RAW_API : `${RAW_API}/api`;
const HEARTBEAT_INTERVAL = 60_000;

function authHeaders() {
  const token = sessionStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function useRecordEditLock(resource) {
  const [lock, setLock] = useState({ status: "idle", id: "", error: "" });
  const lockRef = useRef(lock);
  const generationRef = useRef(0);
  const releaseSentRef = useRef(false);
  const acquisitionRef = useRef(null);
  const failedSaveAttemptsRef = useRef(0);

  const updateLock = useCallback((next) => {
    lockRef.current = next;
    setLock(next);
  }, []);

  const releaseRequest = useCallback(async (id, token) => {
    const url = `${API}/${resource}/${encodeURIComponent(id)}/lock/release`;
    const body = new URLSearchParams({ token });
    const response = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body,
    });
    if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
  }, [resource]);

  const acquire = useCallback((id) => {
    const pending = acquisitionRef.current;
    if (pending?.id === id) return pending.promise;
    if (lockRef.current.id === id && lockRef.current.status === "owned") {
      return Promise.resolve(true);
    }

    const generation = ++generationRef.current;
    releaseSentRef.current = false;
    updateLock({ status: "acquiring", id, error: "" });
    const promise = (async () => {
      try {
        const response = await fetch(`${API}/${resource}/${encodeURIComponent(id)}/lock`, {
          method: "POST",
          headers: authHeaders(),
        });
        const data = await response.json().catch(() => ({}));
        if (generation !== generationRef.current) {
          const current = lockRef.current;
          const sameLockStillActive = current.id === id
            && ["acquiring", "owned"].includes(current.status);
          if (response.ok && !sameLockStillActive) {
            const token = sessionStorage.getItem("token");
            if (token) {
              try {
                await releaseRequest(id, token);
              } catch (error) {
                console.error("Could not release a late-acquired edit lock:", error);
              }
            }
          }
          return false;
        }
        if (response.status === 423) {
          updateLock({ status: "blocked", id, error: "" });
          return false;
        }
        if (!response.ok) throw new Error(data.message || "Could not acquire edit lock.");
        updateLock({ status: "owned", id, error: "" });
        return true;
      } catch (error) {
        if (generation === generationRef.current) {
          updateLock({ status: "error", id, error: error.message });
        }
        return false;
      }
    })();
    const acquisition = { id, promise };
    acquisitionRef.current = acquisition;
    void promise.then(() => {
      if (acquisitionRef.current === acquisition) acquisitionRef.current = null;
    });
    return promise;
  }, [resource, releaseRequest, updateLock]);

  const release = useCallback(async () => {
    const current = lockRef.current;
    const generation = ++generationRef.current;
    acquisitionRef.current = null;
    failedSaveAttemptsRef.current = 0;
    if (current.status === "owned" && current.id && !releaseSentRef.current) {
      releaseSentRef.current = true;
      const token = sessionStorage.getItem("token");
      try {
        if (!token) throw new Error("Session token is missing.");
        await releaseRequest(current.id, token);
      } catch (error) {
        console.error("Could not release edit lock:", error);
      }
    }
    if (generation === generationRef.current) {
      updateLock({ status: "idle", id: "", error: "" });
    }
  }, [releaseRequest, updateLock]);

  const completeSave = useCallback(() => {
    generationRef.current += 1;
    acquisitionRef.current = null;
    failedSaveAttemptsRef.current = 0;
    releaseSentRef.current = true;
    updateLock({ status: "idle", id: "", error: "" });
  }, [updateLock]);

  const getSaveErrorMessage = useCallback((error) => {
    if (error?.code !== EDIT_LOCK_CONFLICT_CODE) {
      return error?.message || "Could not save your changes.";
    }
    failedSaveAttemptsRef.current += 1;
    return getEditLockConflictMessage(failedSaveAttemptsRef.current);
  }, []);

  const markLost = useCallback((message) => {
    updateLock({ ...lockRef.current, status: "lost", error: message });
  }, [updateLock]);

  const lockId = lock.id;
  const lockStatus = lock.status;

  useEffect(() => {
    if (lockStatus !== "owned") return undefined;
    const id = lockId;
    let heartbeatInFlight = false;
    const timer = window.setInterval(async () => {
      if (heartbeatInFlight) return;
      heartbeatInFlight = true;
      try {
        const response = await fetch(
          `${API}/${resource}/${encodeURIComponent(id)}/lock/heartbeat`,
          { method: "POST", headers: authHeaders() }
        );
        if (lockRef.current.id !== id || lockRef.current.status !== "owned") return;
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          markLost(data.message || "The edit lock was lost. Reload before saving.");
        }
      } catch (error) {
        if (lockRef.current.id !== id || lockRef.current.status !== "owned") return;
        console.error("Could not refresh edit lock:", error);
        markLost("Could not refresh the edit lock. Reload before saving.");
      } finally {
        heartbeatInFlight = false;
      }
    }, HEARTBEAT_INTERVAL);
    return () => window.clearInterval(timer);
  }, [lockId, lockStatus, markLost, resource]);

  useEffect(() => {
    if (lockStatus !== "owned") return undefined;
    const id = lockId;
    const sendRelease = () => {
      if (releaseSentRef.current) return;
      releaseSentRef.current = true;
      const token = sessionStorage.getItem("token");
      if (!token) {
        console.error("Could not release edit lock because the session token is missing.");
        return;
      }
      const url = `${API}/${resource}/${encodeURIComponent(id)}/lock/release`;
      const body = new URLSearchParams({ token });
      const sent = typeof navigator.sendBeacon === "function" && navigator.sendBeacon(url, body);
      if (!sent) {
        fetch(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body,
          keepalive: true,
        }).catch((error) => console.error("Could not send edit lock release:", error));
      }
    };
    window.addEventListener("pagehide", sendRelease);
    return () => {
      window.removeEventListener("pagehide", sendRelease);
      if (lockRef.current.id === id && lockRef.current.status === "owned") sendRelease();
    };
  }, [lockId, lockStatus, resource]);

  return { lock, acquire, release, completeSave, getSaveErrorMessage };
}
