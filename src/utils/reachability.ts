// Captive-portal-proof connectivity detection.
// `navigator.onLine` is unreliable (often reports true on captive Wi-Fi).
// We treat onLine === false as authoritative, but when onLine === true
// we periodically HEAD a known small endpoint to confirm reachability.

type Listener = (reachable: boolean) => void;

const PING_URL = `${import.meta.env.VITE_SUPABASE_URL || ""}/auth/v1/health`;
const PING_INTERVAL_MS = 30_000;
const PING_TIMEOUT_MS = 4_000;

class Reachability {
  private reachable: boolean =
    typeof navigator === "undefined" ? true : navigator.onLine;
  private listeners = new Set<Listener>();
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    if (typeof window === "undefined") return;
    window.addEventListener("online", () => this.recheck(true));
    window.addEventListener("offline", () => this.set(false));
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) this.recheck(true);
    });
    this.recheck(true);
    this.timer = setInterval(() => this.recheck(false), PING_INTERVAL_MS);
  }

  isReachable() {
    return this.reachable;
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    fn(this.reachable);
    return () => this.listeners.delete(fn);
  }

  private set(v: boolean) {
    if (this.reachable === v) return;
    this.reachable = v;
    this.listeners.forEach((l) => l(v));
  }

  async recheck(force: boolean) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      this.set(false);
      return;
    }
    if (!PING_URL) {
      this.set(true);
      return;
    }
    try {
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), PING_TIMEOUT_MS);
      const res = await fetch(PING_URL, {
        method: "GET",
        cache: "no-store",
        signal: ctrl.signal,
      });
      clearTimeout(to);
      this.set(res.ok || res.status < 500);
    } catch {
      // Only flip to offline on hard failures, not on transient slowdowns
      // unless we were already offline.
      if (force || !this.reachable) this.set(false);
    }
  }
}

export const reachability = new Reachability();

export function useReachable() {
  // tiny hook helper without importing react here to keep this util pure
  // consumers import their own React; this file just exposes a subscribe API.
  return reachability;
}
