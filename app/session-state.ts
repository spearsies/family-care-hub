// A display-invalidation signal only; never authentication or authorization.
export const SESSION_COOKIE = "__Host-fch-session-state";
export const SESSION_INVALIDATED = "fch-session-invalidated";
export function sessionMarker(cookie: string): string {
  return cookie.split(";").map(part => part.trim()).find(part => part.startsWith(SESSION_COOKIE + "="))?.slice(SESSION_COOKIE.length + 1) || "";
}
export function invalidateSessionView() {
  window.dispatchEvent(new Event(SESSION_INVALIDATED));
}

// Lifecycle supplied explicitly so background/resume and cleanup can be tested
// without credentials, a browser session, or live provider calls.
export function watchSessionView(
  target: EventTarget,
  visibility: EventTarget,
  readMarker: () => string,
  invalidate: () => void,
  schedule: (check: () => void) => () => void,
) {
  const initial = readMarker();
  let invalid = false;
  const clear = () => { if (!invalid) { invalid = true; invalidate(); } };
  const check = () => { if (readMarker() !== initial) clear(); };
  const restored = (event: Event) => { if ((event as PageTransitionEvent).persisted) clear(); else check(); };
  target.addEventListener(SESSION_INVALIDATED, clear);
  target.addEventListener("focus", check);
  target.addEventListener("pageshow", restored);
  target.addEventListener("pagehide", clear);
  visibility.addEventListener("visibilitychange", check);
  const stop = schedule(check);
  check();
  return () => {
    stop();
    target.removeEventListener(SESSION_INVALIDATED, clear);
    target.removeEventListener("focus", check);
    target.removeEventListener("pageshow", restored);
    target.removeEventListener("pagehide", clear);
    visibility.removeEventListener("visibilitychange", check);
  };
}
