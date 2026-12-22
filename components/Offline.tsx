"use client";

// Registers the service worker once the page has settled, and says so when there is no connection.
import { useEffect, useState } from "react";
import type { Lang } from "../lib/kinds.ts";
import { T } from "../lib/words.ts";

export function Offline({ lang }: { lang: Lang }) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const look = (): void => setAway(!navigator.onLine);
    look();
    window.addEventListener("online", look);
    window.addEventListener("offline", look);
    let timer = 0;
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      const start = (): void => { timer = window.setTimeout(() => void navigator.serviceWorker.register("/sw.js").catch(() => undefined), 1500); };
      if (document.readyState === "complete") start(); else window.addEventListener("load", start, { once: true });
    }
    return () => { window.clearTimeout(timer); window.removeEventListener("online", look); window.removeEventListener("offline", look); };
  }, []);
  return away ? <p className="offline" role="status">{T[lang].offline}</p> : null;
}
