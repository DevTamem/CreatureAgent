import React from 'react';
import type { PersonalMoodId } from '../../world/PersonalOfficeProps.js';

export type WallpaperId =
  | 'auto'
  | 'mountain-sunset'
  | 'rainy-skyline'
  | 'aurora-mesh'
  | 'golden-lofi';

export type ConcreteWallpaperId = Exclude<WallpaperId, 'auto'>;

export interface WallpaperSpec {
  readonly id: WallpaperId;
  readonly label: string;
  readonly subtitle: string;
  readonly previewGradient: string;
}

export const WALLPAPER_STORAGE_KEY = 'creature-personal-os-wallpaper';

export const WALLPAPER_SPECS: readonly WallpaperSpec[] = [
  {
    id: 'auto',
    label: 'Auto (Room Mood)',
    subtitle: 'Syncs with your office lighting preset',
    previewGradient: 'linear-gradient(135deg, #f59e0b 0%, #ec4899 50%, #6366f1 100%)'
  },
  {
    id: 'mountain-sunset',
    label: 'Warm Alpine Sunset',
    subtitle: 'Amber peaks & twilight horizon',
    previewGradient: 'linear-gradient(180deg, #1e1b4b 0%, #9d174d 42%, #f59e0b 78%, #451a03 100%)'
  },
  {
    id: 'rainy-skyline',
    label: 'Midnight Rain City',
    subtitle: 'Cozy skyline under soft rainfall',
    previewGradient: 'linear-gradient(180deg, #090d1f 0%, #1e293b 52%, #312e81 82%, #0f172a 100%)'
  },
  {
    id: 'aurora-mesh',
    label: 'Neon Aurora Ridge',
    subtitle: 'Northern lights over starlit peaks',
    previewGradient: 'linear-gradient(155deg, #020617 0%, #0e7490 38%, #7c3aed 72%, #0f172a 100%)'
  },
  {
    id: 'golden-lofi',
    label: 'Sunset Lo-Fi Clouds',
    subtitle: 'Dreamy rose sky & pine silhouettes',
    previewGradient: 'linear-gradient(180deg, #311042 0%, #be185d 45%, #fb923c 80%, #1f1135 100%)'
  }
] as const;

export function resolveWallpaperId(
  selected: WallpaperId,
  moodId: PersonalMoodId
): ConcreteWallpaperId {
  if (selected !== 'auto') return selected;
  switch (moodId) {
    case 'neon-cyber':
      return 'aurora-mesh';
    case 'midnight-rain':
      return 'rainy-skyline';
    case 'sunset-lofi':
      return 'golden-lofi';
    case 'warm-study':
    default:
      return 'mountain-sunset';
  }
}

export function loadSavedWallpaper(): WallpaperId {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'auto';
    const raw = window.localStorage.getItem(WALLPAPER_STORAGE_KEY);
    if (
      raw === 'auto' ||
      raw === 'mountain-sunset' ||
      raw === 'rainy-skyline' ||
      raw === 'aurora-mesh' ||
      raw === 'golden-lofi'
    ) {
      return raw;
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  return 'auto';
}

export function saveWallpaper(id: WallpaperId): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(WALLPAPER_STORAGE_KEY, id);
    }
  } catch {
    // Ignore storage errors
  }
}

const STARS: readonly { cx: number; cy: number; r: number; o: number }[] = [
  { cx: 88, cy: 52, r: 1.5, o: 0.85 },
  { cx: 170, cy: 84, r: 1.1, o: 0.65 },
  { cx: 245, cy: 38, r: 1.8, o: 0.9 },
  { cx: 330, cy: 76, r: 1.2, o: 0.7 },
  { cx: 425, cy: 48, r: 1.6, o: 0.85 },
  { cx: 520, cy: 92, r: 1.1, o: 0.55 },
  { cx: 610, cy: 44, r: 1.7, o: 0.9 },
  { cx: 705, cy: 70, r: 1.2, o: 0.7 },
  { cx: 790, cy: 40, r: 1.5, o: 0.8 },
  { cx: 885, cy: 82, r: 1.4, o: 0.75 },
  { cx: 960, cy: 50, r: 1.9, o: 0.9 },
  { cx: 1050, cy: 86, r: 1.2, o: 0.65 },
  { cx: 1130, cy: 42, r: 1.6, o: 0.85 }
];

const SKYLINE_BUILDINGS: readonly { x: number; w: number; h: number; windows: number }[] = [
  { x: 20, w: 72, h: 210, windows: 4 },
  { x: 100, w: 58, h: 165, windows: 3 },
  { x: 168, w: 92, h: 260, windows: 5 },
  { x: 270, w: 66, h: 190, windows: 3 },
  { x: 348, w: 108, h: 295, windows: 6 },
  { x: 468, w: 78, h: 220, windows: 4 },
  { x: 558, w: 118, h: 320, windows: 6 },
  { x: 688, w: 74, h: 205, windows: 4 },
  { x: 774, w: 96, h: 270, windows: 5 },
  { x: 882, w: 82, h: 230, windows: 4 },
  { x: 976, w: 104, h: 280, windows: 5 },
  { x: 1090, w: 94, h: 215, windows: 4 }
];

/** Renders a full-bleed scenic SVG wallpaper behind the Personal OS desktop. */
export function DesktopWallpaper({
  wallpaperId,
  moodId
}: {
  wallpaperId: WallpaperId;
  moodId: PersonalMoodId;
}): React.JSX.Element {
  const active = resolveWallpaperId(wallpaperId, moodId);

  return (
    <div
      className="pos-wallpaper"
      data-testid="personal-os-wallpaper"
      data-wallpaper={active}
      aria-hidden="true"
    >
      {active === 'mountain-sunset' && (
        <svg viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice" className="pos-wallpaper-svg">
          <defs>
            <linearGradient id="ms-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#141332" />
              <stop offset="34%" stopColor="#4c1d57" />
              <stop offset="66%" stopColor="#c2415c" />
              <stop offset="88%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#fde68a" />
            </linearGradient>
            <radialGradient id="ms-sun" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fff7d6" stopOpacity="1" />
              <stop offset="45%" stopColor="#fbbf24" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="ms-ridge-far" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6b2756" />
              <stop offset="100%" stopColor="#3b1640" />
            </linearGradient>
            <linearGradient id="ms-ridge-mid" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3c1a47" />
              <stop offset="100%" stopColor="#1f102e" />
            </linearGradient>
            <linearGradient id="ms-ridge-near" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1d1128" />
              <stop offset="100%" stopColor="#0f0a19" />
            </linearGradient>
          </defs>
          <rect width="1200" height="720" fill="url(#ms-sky)" />
          {STARS.map((s, i) => (
            <circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill="#fef3c7" opacity={s.o * 0.7} />
          ))}
          <circle cx="620" cy="405" r="175" fill="url(#ms-sun)" />
          <circle cx="620" cy="405" r="64" fill="#fffbeb" opacity="0.92" />
          {/* Soft sunset cloud bands */}
          <ellipse cx="290" cy="240" rx="185" ry="18" fill="#fda4af" opacity="0.2" />
          <ellipse cx="890" cy="215" rx="210" ry="20" fill="#fde68a" opacity="0.18" />
          {/* Layered alpine silhouettes */}
          <path
            d="M0 490 L140 375 L290 445 L465 335 L645 430 L820 325 L1010 420 L1200 355 L1200 720 L0 720 Z"
            fill="url(#ms-ridge-far)"
          />
          <path
            d="M0 545 L180 440 L370 520 L555 415 L760 515 L965 425 L1200 505 L1200 720 L0 720 Z"
            fill="url(#ms-ridge-mid)"
          />
          <path
            d="M0 615 L230 535 L460 600 L710 525 L940 595 L1200 540 L1200 720 L0 720 Z"
            fill="url(#ms-ridge-near)"
          />
        </svg>
      )}

      {active === 'rainy-skyline' && (
        <svg viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice" className="pos-wallpaper-svg">
          <defs>
            <linearGradient id="rs-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#070b18" />
              <stop offset="48%" stopColor="#131c3a" />
              <stop offset="82%" stopColor="#1e2b58" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <radialGradient id="rs-moon" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.95" />
              <stop offset="45%" stopColor="#93c5fd" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="1200" height="720" fill="url(#rs-sky)" />
          {STARS.map((s, i) => (
            <circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill="#bae6fd" opacity={s.o * 0.6} />
          ))}
          <circle cx="910" cy="145" r="110" fill="url(#rs-moon)" />
          <circle cx="910" cy="145" r="34" fill="#e0f2fe" opacity="0.92" />
          {/* Distant horizon glow */}
          <rect x="0" y="450" width="1200" height="140" fill="#38bdf8" opacity="0.06" />
          {/* City skyline */}
          {SKYLINE_BUILDINGS.map((b, idx) => {
            const topY = 720 - b.h;
            return (
              <g key={idx}>
                <rect
                  x={b.x}
                  y={topY}
                  width={b.w}
                  height={b.h}
                  rx="3"
                  fill={idx % 2 === 0 ? '#0d1428' : '#121b33'}
                />
                {Array.from({ length: b.windows }).map((_, row) =>
                  [0, 1, 2].map((col) => {
                    const lit = (idx * 7 + row * 3 + col * 5) % 4 !== 0;
                    if (!lit) return null;
                    const wx = b.x + 12 + col * Math.max(16, (b.w - 28) / 3);
                    const wy = topY + 18 + row * 28;
                    if (wy > 680 || wx + 8 > b.x + b.w - 6) return null;
                    return (
                      <rect
                        key={`${row}-${col}`}
                        x={wx}
                        y={wy}
                        width="8"
                        height="13"
                        rx="1.5"
                        fill={(row + idx) % 3 === 0 ? '#fbbf24' : '#7dd3fc'}
                        opacity="0.65"
                      />
                    );
                  })
                )}
              </g>
            );
          })}
          {/* Soft diagonal rain streaks */}
          <g className="pos-wallpaper-rain" stroke="#93c5fd" strokeWidth="1.2" opacity="0.22">
            {Array.from({ length: 28 }).map((_, i) => {
              const rx = (i * 47) % 1200;
              const ry = (i * 89) % 620;
              return <line key={i} x1={rx} y1={ry} x2={rx - 14} y2={ry + 48} />;
            })}
          </g>
        </svg>
      )}

      {active === 'aurora-mesh' && (
        <svg viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice" className="pos-wallpaper-svg">
          <defs>
            <linearGradient id="am-sky" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#030712" />
              <stop offset="50%" stopColor="#0b1530" />
              <stop offset="100%" stopColor="#160f2e" />
            </linearGradient>
            <linearGradient id="am-ribbon-1" x1="0" y1="0" x2="1" y2="0.4">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0" />
              <stop offset="30%" stopColor="#22d3ee" stopOpacity="0.62" />
              <stop offset="65%" stopColor="#a855f7" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#ec4899" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="am-ribbon-2" x1="0" y1="0" x2="1" y2="0.2">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0" />
              <stop offset="40%" stopColor="#34d399" stopOpacity="0.45" />
              <stop offset="75%" stopColor="#38bdf8" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
            </linearGradient>
            <filter id="am-blur">
              <feGaussianBlur stdDeviation="24" />
            </filter>
          </defs>
          <rect width="1200" height="720" fill="url(#am-sky)" />
          {STARS.map((s, i) => (
            <circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill="#e0f2fe" opacity={s.o} />
          ))}
          <g className="pos-wallpaper-aurora" filter="url(#am-blur)">
            <path
              d="M-60 280 C200 110, 440 370, 740 175 C940 60, 1080 220, 1260 150 L1260 330 C1040 390, 860 230, 620 350 C360 475, 160 270, -60 410 Z"
              fill="url(#am-ribbon-1)"
            />
            <path
              d="M-40 190 C260 310, 520 90, 840 245 C1010 325, 1120 180, 1240 230 L1240 365 C1020 420, 820 320, 580 245 C310 165, 140 365, -40 310 Z"
              fill="url(#am-ribbon-2)"
            />
          </g>
          <path
            d="M0 565 L190 455 L395 535 L615 430 L850 535 L1045 450 L1200 520 L1200 720 L0 720 Z"
            fill="#090f21"
          />
          <path
            d="M0 635 L270 555 L520 620 L800 550 L1060 625 L1200 580 L1200 720 L0 720 Z"
            fill="#040712"
          />
        </svg>
      )}

      {active === 'golden-lofi' && (
        <svg viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice" className="pos-wallpaper-svg">
          <defs>
            <linearGradient id="gl-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#26103c" />
              <stop offset="38%" stopColor="#831843" />
              <stop offset="70%" stopColor="#fb7185" />
              <stop offset="94%" stopColor="#fdba74" />
              <stop offset="100%" stopColor="#fef08a" />
            </linearGradient>
            <radialGradient id="gl-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fff7ed" stopOpacity="0.95" />
              <stop offset="50%" stopColor="#fdba74" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#fb7185" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="1200" height="720" fill="url(#gl-sky)" />
          {STARS.slice(0, 8).map((s, i) => (
            <circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill="#fdf2f8" opacity={s.o * 0.7} />
          ))}
          <circle cx="370" cy="360" r="165" fill="url(#gl-glow)" />
          <circle cx="370" cy="360" r="56" fill="#fff7ed" opacity="0.92" />
          {/* Dreamy lo-fi clouds */}
          <g fill="#fbcfe8" opacity="0.28">
            <ellipse cx="240" cy="210" rx="140" ry="26" />
            <ellipse cx="310" cy="195" rx="90" ry="22" />
            <ellipse cx="860" cy="260" rx="175" ry="28" />
            <ellipse cx="945" cy="242" rx="110" ry="24" />
            <ellipse cx="620" cy="340" rx="135" ry="18" />
          </g>
          {/* Rolling twilight hills */}
          <path
            d="M0 520 Q280 430 580 510 T1200 475 L1200 720 L0 720 Z"
            fill="#4c1d4b"
          />
          <path
            d="M0 590 Q340 520 690 595 T1200 555 L1200 720 L0 720 Z"
            fill="#241033"
          />
          <path
            d="M0 645 Q400 605 780 655 T1200 620 L1200 720 L0 720 Z"
            fill="#13081f"
          />
        </svg>
      )}

      {/* Subtle vignette so light/dark desktop labels & widgets always stay readable */}
      <div className="pos-wallpaper-vignette" />
    </div>
  );
}
