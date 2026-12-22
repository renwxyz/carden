"use client";

import { useEffect } from "react";

export function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Service Worker requires HTTPS or localhost (or unsafely-treat-insecure-origin-as-secure flag)
    });
  }, []);

  return null;
}
