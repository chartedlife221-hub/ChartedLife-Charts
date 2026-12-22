/** v0.30.10 PWA: install prompt, update prompt, offline honesty. */

export const PWA_VERSION = "v0.30.10";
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
 * onUpdate fires when a new worker is waiting — the UI prompts;
 * nothing swaps silently under the user.
 */
export function registerServiceWorker(
  onUpdate: (apply: () => void) => void,
): void {
  if (!("serviceWorker" in navigator)) return;
  if (window.location.protocol !== "https:"
    && window.location.hostname !== "localhost") return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").then((reg) => {
      const watch = (worker: ServiceWorker | null) => {
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            onUpdate(() => {
              worker.postMessage({ type: "SKIP_WAITING" });
              navigator.serviceWorker.addEventListener(
                "controllerchange", () => window.location.reload(), { once: true },
              );
            });
          }
        });
      };
      watch(reg.installing);
      reg.addEventListener("updatefound", () => watch(reg.installing));
    }).catch(() => { /* PWA is progressive enhancement; app works without it */ });
  });
}
