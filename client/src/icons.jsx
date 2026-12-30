// Lightweight inline SVG icon helpers (zero external dependencies)

const base = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

export const IconBrand = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9Zm0 5a4 4 0 1 1-4 4 4 4 0 0 1 4-4Z" fill="currentColor" opacity="0.95" />
    <circle cx="12" cy="12" r="2.2" fill="#282ee2" />
  </svg>
);

export const IconSearch = ({ size = 16 }) => (
  <svg {...base} width={size} height={size}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

export const IconPin = ({ size = 16 }) => (
  <svg {...base} width={size} height={size}>
    <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" />
    <circle cx="12" cy="10" r="2.5" />
  </svg>
);

export const IconBriefcase = ({ size = 16 }) => (
  <svg {...base} width={size} height={size}>
    <rect x="2" y="7" width="20" height="14" rx="2" />
    <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
  </svg>
);

export const IconSparkle = ({ size = 16 }) => (
  <svg {...base} width={size} height={size}>
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" />
  </svg>
);

export const IconUser = ({ size = 16 }) => (
  <svg {...base} width={size} height={size}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20a8 8 0 0 1 16 0" />
  </svg>
);

export const IconBolt = ({ size = 16 }) => (
  <svg {...base} width={size} height={size}>
    <path d="M13 2 3 14h8l-1 8 10-12h-8l1-8Z" />
  </svg>
);

export const IconUpload = ({ size = 18 }) => (
  <svg {...base} width={size} height={size}>
    <path d="M12 16V4" />
    <path d="m7 9 5-5 5 5" />
    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </svg>
);

export const IconCheck = ({ size = 16 }) => (
  <svg {...base} width={size} height={size}>
    <path d="m5 12 5 5L20 7" />
  </svg>
);

export const IconBookmark = ({ size = 15, filled = false }) => (
  <svg {...base} width={size} height={size} fill={filled ? "currentColor" : "none"}>
    <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z" />
  </svg>
);

export const IconExternal = ({ size = 14 }) => (
  <svg {...base} width={size} height={size}>
    <path d="M15 3h6v6" />
    <path d="M10 14 21 3" />
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
  </svg>
);

export const IconFile = ({ size = 14 }) => (
  <svg {...base} width={size} height={size}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
    <path d="M14 2v6h6" />
  </svg>
);

export const IconGrid = ({ size = 15 }) => (
  <svg {...base} width={size} height={size}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </svg>
);

export const IconList = ({ size = 15 }) => (
  <svg {...base} width={size} height={size}>
    <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
  </svg>
);

export const IconChat = ({ size = 16 }) => (
  <svg {...base} width={size} height={size}>
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
  </svg>
);

export const IconLink = ({ size = 13 }) => (
  <svg {...base} width={size} height={size}>
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </svg>
);

export const IconFilter = ({ size = 15 }) => (
  <svg {...base} width={size} height={size}>
    <path d="M3 5h18l-7 8v6l-4-2v-4L3 5Z" />
  </svg>
);

export const IconTrash = ({ size = 14 }) => (
  <svg {...base} width={size} height={size}>
    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
  </svg>
);

export const IconGlobe = ({ size = 15 }) => (
  <svg {...base} width={size} height={size}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
  </svg>
);

export function getInitials(label = "") {
  const clean = String(label || "?").replace(/[^a-zA-Z0-9 ]/g, " ").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function getTintIndex(seed = "") {
  let h = 0;
  const s = String(seed || "");
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 6;
}
