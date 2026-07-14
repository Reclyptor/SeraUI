"use client";

import { useEffect } from "react";

const API_BASE = "/api/v1/agent";
const PRESENCE_INTERVAL_MS = 15_000;

/**
 * Pings the backend presence endpoint for `chatID` while the user is actively
 * viewing the thread — tab visible AND window focused. The backend uses this
 * to track presence + read-state (the key expires after 45s), so we ping
 * immediately and then every 15s, pausing on blur / tab-hide and resuming on
 * refocus. Passing `null` (no open thread) keeps the pinger idle.
 */
export function useThreadPresence(chatID: string | null) {
  useEffect(() => {
    if (!chatID) return;

    let intervalID: ReturnType<typeof setInterval> | null = null;

    const ping = () => {
      fetch(`${API_BASE}/presence/${encodeURIComponent(chatID)}`, {
        method: "POST",
        keepalive: true,
      }).catch(() => {});
    };

    const isActive = () =>
      document.visibilityState === "visible" && document.hasFocus();

    const start = () => {
      if (intervalID !== null) return;
      ping();
      intervalID = setInterval(ping, PRESENCE_INTERVAL_MS);
    };

    const stop = () => {
      if (intervalID === null) return;
      clearInterval(intervalID);
      intervalID = null;
    };

    const sync = () => {
      if (isActive()) start();
      else stop();
    };

    sync();

    window.addEventListener("focus", sync);
    window.addEventListener("blur", sync);
    document.addEventListener("visibilitychange", sync);

    return () => {
      window.removeEventListener("focus", sync);
      window.removeEventListener("blur", sync);
      document.removeEventListener("visibilitychange", sync);
      stop();
    };
  }, [chatID]);
}
