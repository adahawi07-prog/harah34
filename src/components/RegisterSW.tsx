"use client";

import { useEffect } from "react";

/** يسجّل عامل الخدمة لتثبيت الموقع كتطبيق على الجوال (الإنتاج فقط) */
export default function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" && !localStorageFlag()) return;
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

function localStorageFlag() {
  try {
    return localStorage.getItem("h34-sw-dev") === "1";
  } catch {
    return false;
  }
}
