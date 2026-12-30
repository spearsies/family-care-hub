"use client";
import { useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { sessionMarker, watchSessionView } from "./session-state";

export default function SessionBoundary({ children }: { children: ReactNode }) {
  const [invalid, setInvalid] = useState(false);
  useEffect(() => watchSessionView(window, document, () => sessionMarker(document.cookie), () => {
    // Unmount records, member lists and draft dialogs together. Any in-flight
    // callbacks now belong to an unmounted tree and cannot repopulate the UI.
    flushSync(() => setInvalid(true));
    try { localStorage.removeItem("care-household"); } catch { /* Storage may be blocked. */ }
  }, check => {
    const timer = window.setInterval(check, 500);
    return () => window.clearInterval(timer);
  }), []);
  if (invalid) return <main className="panel empty" role="status"><h1>Reload your workspace</h1><p>Your session or access changed. Reload to continue with your current account.</p><button className="primary" onClick={() => window.location.reload()}>Reload workspace</button></main>;
  return children;
}
