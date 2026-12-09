import type { ReactNode } from "react";

/**
 * The in-app sky (the light version of the landing hero): sunrise over the Lagos lagoon in light mode, blue hour in
 * dark mode. Switching theme sets the sun and lights the skyline. Pure CSS, so it costs nothing on cheap phones.
 */
export function SkyCard({ children, className = "", city = true }: { children: ReactNode; className?: string; city?: boolean }) {
  return (
    <section className={`k-sky rounded-2xl ${className}`}>
      <div className="k-sky-layer k-sky-day" />
      <div className="k-sky-layer k-sky-night" />
      <div className="k-sky-stars" />
      <div className="k-sky-sun" />
      {city && <Skyline />}
      <div className="k-sky-grain" />
      {children}
    </section>
  );
}

const TOWERS: [number, number, number][] = [
  [10, 20, 22], [36, 10, 14], [54, 24, 30], [90, 16, 16], [110, 28, 40],
  [600, 18, 20], [624, 6, 14], [642, 22, 34], [682, 12, 18], [706, 26, 44], [756, 16, 22],
];
const WINDOWS: [number, number][] = [
  [39, 14], [44, 20], [39, 28], [93, 22], [99, 30], [18, 26], [627, 10], [632, 18], [627, 26], [686, 18], [692, 26], [760, 22],
];

function Skyline() {
  return (
    <svg aria-hidden viewBox="0 0 800 46" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 -z-[1] h-[46px] w-full">
      <g fill="#1a1d44" opacity="0.8">
        {TOWERS.map(([x, y, w]) => (
          <rect key={x} x={x} y={y} width={w} height={46 - y} />
        ))}
        <path d="M200 32H800V35H200Z" />
        <path d="M520 35 523 0 526 35Z" />
      </g>
      <g className="k-sky-win">
        <g fill="#ffd27a">
          {WINDOWS.map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="2" height="2" />
          ))}
        </g>
        <g fill="#ffe2a8">
          {[230, 270, 310, 350, 390, 430, 470, 560, 600].map((x) => (
            <circle key={x} cx={x} cy="31" r="1" />
          ))}
        </g>
        <circle cx="523" cy="1.5" r="1.6" fill="#ff4a3a" />
      </g>
      <rect y="40" width="800" height="6" fill="#191c4a" opacity="0.6" />
    </svg>
  );
}
