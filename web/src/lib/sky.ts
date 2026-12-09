/**
 * Which landing sky a device gets: the live three.js scene, or the still image of it. The still is the first paint
 * for everyone, and stays for reduced motion, Save-Data, low memory or few cores, and no WebGL. A software WebGL
 * renderer is caught later, when the scene fails to create its context.
 */
export type SkyEnv = {
  reducedMotion: boolean;
  saveData?: boolean;
  /** navigator.deviceMemory in GB (Chromium only; undefined elsewhere). */
  deviceMemory?: number;
  /** navigator.hardwareConcurrency (0/undefined when unknown). */
  cores?: number;
  webgl: boolean;
  /** `?sky=live` / `?sky=still` overrides, for capturing the stills and testing. */
  override?: string | null;
};

export function skyTier(env: SkyEnv): "live" | "still" {
  if (env.override === "still") return "still";
  if (env.override === "live") return env.webgl ? "live" : "still";
  if (env.reducedMotion || env.saveData || !env.webgl) return "still";
  if (env.deviceMemory !== undefined && env.deviceMemory < 4) return "still";
  if (env.cores && env.cores < 4) return "still";
  return "live";
}

/** Reads the browser environment. Call only on the client. */
export function readSkyEnv(): SkyEnv {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  return {
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    saveData: nav.connection?.saveData,
    deviceMemory: nav.deviceMemory,
    cores: nav.hardwareConcurrency,
    webgl: typeof WebGLRenderingContext !== "undefined",
    override: new URLSearchParams(window.location.search).get("sky"),
  };
}
