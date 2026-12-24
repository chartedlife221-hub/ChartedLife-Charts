/** v0.36.17 PWA: install prompt, auto-activating updates, offline honesty. */

export const PWA_VERSION = "v0.36.17";
export const PWA_CACHE_NAME = `chartedlife-shell-${PWA_VERSION}`;

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function isStandaloneDisplay(
  matchMediaFn: (q: string) => { matches: boolean },
  navigatorStandalone?: boolean,
): boolean {
  return matchMediaFn("(display-mode: standalone)").matches
    || navigatorStandalone === true;
}

export function isIosDevice(userAgent: string, maxTouchPoints = 0): boolean {
  return /iphone|ipad|ipod/i.test(userAgent)
    || (/macintosh/i.test(userAgent) && maxTouchPoints > 1);
}

/** Install entry shows only when installable and not already installed. */
export function installEntryState(args: {
  standalone: boolean;
  hasPrompt: boolean;
  ios: boolean;
}): "installed" | "prompt" | "ios-instructions" | "unavailable" {
  if (args.standalone) return "installed";
  if (args.hasPrompt) return "prompt";
  if (args.ios) return "ios-instructions";
  return "unavailable";
}

/** Cross-origin / API / feed requests are network-only, never cached. */
export function isNetworkOnlyUrl(url: URL, ownOrigin: string): boolean {
  if (url.origin !== ownOrigin) return true;
  return /\/(api|feed|rest|auth)\//.test(url.pathname);
}

/**
 * Register the service worker (production same-origin only).
 * v0.36.8 stale-bundle fix: register with updateViaCache "none" so
 * sw.js is never served from HTTP cache, check for updates on load
 * and whenever the app returns to the foreground, and reload once
 * when a new worker takes control (auto-activate in sw.js). First
 * install (no prior controller) never reloads. onUpdate is kept for
 * API compatibility; updates no longer wait for a tap.
 */
export function registerServiceWorker(
  onUpdate: (apply: () => void) => void,
): void {
  if (!("serviceWorker" in navigator)) return;
  if (window.location.protocol !== "https:"
    && window.location.hostname !== "localhost") return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    reloading = true;
    window.location.reload();
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js", { updateViaCache: "none" })
      .then((reg) => {
        const check = () => { void reg.update().catch(() => {}); };
        check();
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") check();
        });
        const watch = (worker: ServiceWorker | null) => {
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              onUpdate(() => worker.postMessage({ type: "SKIP_WAITING" }));
            }
          });
        };
        watch(reg.installing);
        watch(reg.waiting);
        reg.addEventListener("updatefound", () => watch(reg.installing));
      }).catch(() => { /* PWA is progressive enhancement; app works without it */ });
  });
}
