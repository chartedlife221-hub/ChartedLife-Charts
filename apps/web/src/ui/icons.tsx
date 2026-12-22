// One SVG icon language (v0.13.0): 20px glyph, 1.8 stroke, rounded
// caps/joins, currentColor. Replaces the mixed emoji/glyph rail so
// every device renders the same optical weight.
import type { ReactNode } from "react";

export type IconName =
  | "cursor" | "trendline" | "fib" | "hline" | "vline" | "arrow" | "channel"
  | "rectangle" | "ellipse" | "triangle" | "text" | "replay"
  | "share" | "bell" | "search" | "star" | "starFilled" | "close"
  | "trash" | "clone" | "lock" | "unlock" | "eye" | "extend"
  | "play" | "pause" | "stepBack" | "stepForward" | "reset"
  | "tools" | "plus" | "minus" | "chevron" | "user" | "check" | "settings"
  | "longposition" | "shortposition" | "layouts"
  | "ray" | "extended" | "fibext" | "measure" | "objects" | "arc" | "magnet" | "pitchfork" | "fibchannel";

const PATHS: Record<IconName, ReactNode> = {
  cursor: <path d="M5 3l14 7-6.5 1.5L9 18z" />,
  trendline: <><path d="M4 20L20 4" /><circle cx="4" cy="20" r="1.6" /><circle cx="20" cy="4" r="1.6" /></>,
  fib: <><path d="M5 19L19 5" /><path d="M3 8h7M3 12h10M3 16h13" /><circle cx="5" cy="19" r="1.6" /><circle cx="19" cy="5" r="1.6" /></>,
  tools: <><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" /><path d="M14.5 6.5l3 3" /></>,
  hline: <><path d="M3 12h18" /><circle cx="12" cy="12" r="1.8" /></>,
  vline: <><path d="M12 3v18" /><circle cx="12" cy="12" r="1.8" /></>,
  arrow: <><path d="M4 20L19 5" /><path d="M10 5h9v9" /></>,
  channel: <><path d="M3 18L17 4M7 21L21 7" /><path d="M3 18l4 3M17 4l4 3" strokeDasharray="2 3" /></>,
  rectangle: <rect x="4" y="6" width="16" height="12" rx="1" />,
  ellipse: <ellipse cx="12" cy="12" rx="9" ry="6.5" />,
  triangle: <path d="M12 4l9 16H3z" />,
  text: <path d="M5 6V4h14v2M12 4v16M9 20h6" />,
  replay: <><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /><path d="M10 9l5 3-5 3z" /></>,
  share: <><path d="M12 15V3M7 8l5-5 5 5" /><path d="M5 13v7h14v-7" /></>,
  bell: <><path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15z" /><path d="M10 21a2.2 2.2 0 0 0 4 0" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.8-3.8" /></>,
  star: <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" />,
  starFilled: <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" fill="currentColor" stroke="none" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></>,
  clone: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  unlock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 7.8-1.3" /></>,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>,
  extend: <path d="M4 12h13M13 6l6 6-6 6" />,
  play: <path d="M8 5l11 7-11 7z" fill="currentColor" stroke="none" />,
  pause: <><path d="M8 5v14M16 5v14" strokeWidth="2.6" /></>,
  stepBack: <><path d="M6 5v14" /><path d="M19 6l-9 6 9 6z" fill="currentColor" stroke="none" /></>,
  stepForward: <><path d="M18 5v14" /><path d="M5 6l9 6-9 6z" fill="currentColor" stroke="none" /></>,
  reset: <><path d="M4 10a8 8 0 1 1 2 6" /><path d="M4 16v-6h6" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  chevron: <path d="M6 9l6 6 6-6" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  longposition: <><path d="M4 12h16" /><path d="M4 5h16M4 19h16" strokeDasharray="3 3" /><path d="M12 12V6M9 9l3-3 3 3" /></>,
  shortposition: <><path d="M4 12h16" /><path d="M4 5h16M4 19h16" strokeDasharray="3 3" /><path d="M12 12v6M9 15l3 3 3-3" /></>,
  layouts: <><rect x="3" y="5" width="8" height="14" rx="1.5" /><rect x="13" y="5" width="8" height="14" rx="1.5" /></>,
  ray: <><path d="M3 21L21 3" /><circle cx="6" cy="18" r="1.6" /><circle cx="12" cy="12" r="1.6" /></>,
  extended: <><path d="M2 22L22 2" /><circle cx="9" cy="15" r="1.6" /><circle cx="15" cy="9" r="1.6" /></>,
  fibext: <><path d="M4 20L12 8l4 5 4-7" /><path d="M3 6h8M3 12h6M13 18h8" strokeDasharray="2 2" /></>,
  measure: <><path d="M4 18L18 4" /><path d="M4 18h6M4 18v-6M18 4h-6M18 4v6" /></>,
  objects: <><path d="M5 6h14M5 12h14M5 18h14" /><circle cx="5" cy="6" r="1.4" /><circle cx="5" cy="12" r="1.4" /><circle cx="5" cy="18" r="1.4" /></>,
  arc: <><path d="M3 19Q12 2 21 19" /><circle cx="3" cy="19" r="1.6" /><circle cx="21" cy="19" r="1.6" /><circle cx="12" cy="8" r="1.6" /></>,
  pitchfork: <><path d="M12 21L12 8M4 21L12 8l8 13M4 21L8 10M20 21l-4-11" /><circle cx="12" cy="8" r="1.6" /></>,
  fibchannel: <><path d="M3 18L17 4M7 21L21 7M5 14l8-8M9 18l8-8" strokeDasharray="3 2" /></>,
  magnet: <><path d="M6 3v8a6 6 0 0 0 12 0V3" /><path d="M6 3h4v5H6zM14 3h4v5h-4z" /></>,
  settings: <><path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="17" r="2" /></>,
};

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false" style={{ display: "block", flex: "none" }}
    >
      {PATHS[name]}
    </svg>
  );
}
