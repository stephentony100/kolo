/**
 * The brand's one bold element: dawn over the Lagos lagoon. The sun rises behind the Lekki–Ikoyi Link Bridge,
 * and the circle's members sit on the sun's arc, one of them glowing gold: everyone takes their turn in the sun.
 * Pure SVG (no image download); `slice` keeps the sun, the pylon and the arc in view from phone to desktop.
 */
export function SunriseSky({
  variant = "dawn",
  members = 7,
  turn = 4,
  className = "",
}: {
  variant?: "dawn" | "dusk";
  /** dots on the sun's arc; 0 hides the arc */
  members?: number;
  /** which dot is gold (whose turn) */
  turn?: number;
  className?: string;
}) {
  const dusk = variant === "dusk";
  const cx = 720;
  // horizon at y=790: the scene sits low so headline and buttons above it never collide with the arc
  const cy = 790;
  const arcR = 200;
  // members spread over the upper arc, from 200° to 340° (SVG angles, 270° is straight up)
  const dots = Array.from({ length: members }, (_, i) => {
    const a = ((200 + (140 * i) / Math.max(members - 1, 1)) * Math.PI) / 180;
    return { x: cx + arcR * Math.cos(a), y: cy + arcR * Math.sin(a) };
  });

  return (
    <svg
      className={className}
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden
      focusable="false"
    >
      <defs>
        <linearGradient id={`sky-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#151a45" />
          <stop offset={dusk ? "0.38" : "0.34"} stopColor="#2e3a9e" />
          <stop offset={dusk ? "0.6" : "0.58"} stopColor={dusk ? "#8a5fa8" : "#7a63b0"} />
          <stop offset="0.76" stopColor={dusk ? "#ef9f86" : "#f3c9a6"} />
          <stop offset="0.8" stopColor={dusk ? "#f6c38f" : "#f8dcbd"} />
        </linearGradient>
        <radialGradient id={`sun-${variant}`} cx="0.5" cy="0.42" r="0.6">
          <stop offset="0" stopColor="#fff3d6" />
          <stop offset="0.55" stopColor="#f6c766" />
          <stop offset="1" stopColor="#eba53a" />
        </radialGradient>
        <radialGradient id={`glow-${variant}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffd98a" stopOpacity="0.75" />
          <stop offset="0.45" stopColor="#f3b768" stopOpacity="0.28" />
          <stop offset="1" stopColor="#f3c9a6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`water-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3f8c" />
          <stop offset="1" stopColor="#151a45" />
        </linearGradient>
      </defs>

      <rect width="1440" height="900" fill={`url(#sky-${variant})`} />

      {/* last stars of the night */}
      <g fill="#fff" opacity="0.5">
        {[
          [140, 90, 1.4], [310, 170, 1], [520, 70, 1.2], [930, 110, 1.3], [1120, 60, 1], [1290, 150, 1.5],
          [70, 230, 1], [1380, 260, 1], [640, 190, 0.9], [820, 40, 1.1],
        ].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} />
        ))}
      </g>

      {/* the sun rising (the page's one load moment) */}
      <g className="motion-safe:animate-sunrise" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
        <circle cx={cx} cy={cy} r="360" fill={`url(#glow-${variant})`} />
        <circle cx={cx} cy={cy} r="118" fill={`url(#sun-${variant})`} />
      </g>

      {/* members on the sun's arc: whose turn it is glows gold */}
      {members > 0 && (
        <g>
          <path
            d={`M ${cx - arcR} ${cy} A ${arcR} ${arcR} 0 0 1 ${cx + arcR} ${cy}`}
            fill="none"
            stroke="#fff"
            strokeOpacity="0.22"
            strokeWidth="1.5"
            strokeDasharray="2 9"
            strokeLinecap="round"
          />
          {dots.map((d, i) =>
            i === turn ? (
              <g key={i}>
                <circle cx={d.x} cy={d.y} r="20" fill="#ffd98a" opacity="0.35" className="motion-safe:animate-turn" />
                <circle cx={d.x} cy={d.y} r="9" fill="#eba53a" stroke="#fff3d6" strokeWidth="2.5" />
              </g>
            ) : (
              <circle key={i} cx={d.x} cy={d.y} r="6" fill="#fff" fillOpacity={i < turn ? 0.95 : 0.55} />
            ),
          )}
        </g>
      )}

      {/* far bank: Lagos Island skyline, low and softened by the haze */}
      <g fill="#4a4688" fillOpacity="0.42">
        {[
          [30, 10], [52, 16], [70, 9], [96, 22], [112, 12], [150, 14], [168, 30], [180, 18], [214, 11], [240, 20],
          [262, 13], [300, 9], [330, 24], [346, 15], [392, 12], [420, 18], [446, 10], [930, 12], [962, 26], [978, 14],
          [1010, 9], [1040, 20], [1062, 32], [1076, 16], [1110, 11], [1140, 22], [1166, 13], [1200, 18], [1236, 10],
          [1262, 28], [1278, 15], [1310, 12], [1350, 20], [1380, 9], [1408, 16],
        ].map(([x, h]) => (
          <rect key={x} x={x} y={790 - h} width={h > 24 ? 10 : 18} height={h} />
        ))}
      </g>

      {/* lagoon */}
      <rect y="790" width="1440" height="110" fill={`url(#water-${variant})`} />
      {/* the sun's path on the water */}
      <g fill="#f6c766">
        {[
          [804, 130, 0.7], [816, 100, 0.55], [829, 76, 0.42], [843, 56, 0.32], [858, 40, 0.24], [874, 26, 0.17],
        ].map(([y, w, o], i) => (
          <rect key={i} x={cx - w / 2} y={y} width={w} height="3" rx="1.5" opacity={o} />
        ))}
      </g>

      {/* Lekki–Ikoyi Link Bridge: one pylon, cables fanning to a long deck */}
      <g fill="#151a45" stroke="#151a45">
        <rect x="120" y="800" width="1200" height="6" rx="2" stroke="none" />
        {[200, 320, 440, 560, 1040, 1160, 1280].map((x) => (
          <rect key={x} x={x - 3} y="806" width="5" height="22" stroke="none" opacity="0.85" />
        ))}
        <path d="M881 800 L888 640 L895 800 Z" stroke="none" />
        <g strokeWidth="1.2" fill="none" opacity="0.85">
          {[640, 680, 720, 760, 800, 840].map((x) => (
            <line key={`l${x}`} x1="887" y1={650 + (x - 640) / 5} x2={x} y2="801" />
          ))}
          {[932, 972, 1012, 1052, 1092, 1132].map((x) => (
            <line key={`r${x}`} x1="889" y1={650 + (1132 - x) / 5} x2={x} y2="801" />
          ))}
        </g>
      </g>
    </svg>
  );
}

/** The wordmark: lowercase "kolo" in the display serif, with the sun's dot for the last o. */
export function Wordmark({ className = "", light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={`inline-flex items-baseline font-display text-[26px] leading-none ${light ? "text-white" : "text-night"} ${className}`}>
      kol
      <span className="relative inline-block">
        o
        <span aria-hidden className="absolute left-1/2 top-[54%] size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold" />
      </span>
    </span>
  );
}
