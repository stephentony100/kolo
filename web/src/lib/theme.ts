import { useCallback, useSyncExternalStore } from "react";

/**
 * Light, dark, or follow the device. The choice lives in a cookie (so the server renders the right theme with no
 * flash) and in localStorage. Switching fires a `kolo:theme` event: the skies listen and play a sunset or sunrise.
 */
export type ThemePref = "light" | "dark" | "system";
export type Theme = "light" | "dark";

export const THEME_COOKIE = "kolo-theme";
export const THEME_EVENT = "kolo:theme";

export function parseThemePref(v: string | null | undefined): ThemePref {
  return v === "light" || v === "dark" ? v : "system";
}

export function resolveTheme(pref: ThemePref, systemDark: boolean): Theme {
  return pref === "system" ? (systemDark ? "dark" : "light") : pref;
}

/** Inline script for <head>: sets data-theme before first paint. Kept tiny and dependency-free. */
export const THEME_BOOT_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)/);var p=m?m[1]:null;var d=p?p==="dark":matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.dataset.theme=d?"dark":"light";}catch(e){}})();`;

const DARK_QUERY = "(prefers-color-scheme: dark)";

function readPref(): ThemePref {
  if (typeof document === "undefined") return "system";
  const m = document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=(light|dark)`));
  return parseThemePref(m?.[1]);
}

function systemDark(): boolean {
  return typeof window !== "undefined" && window.matchMedia(DARK_QUERY).matches;
}

function apply(pref: ThemePref) {
  const theme = resolveTheme(pref, systemDark());
  const root = document.documentElement;
  if (root.dataset.theme === theme) return;
  root.dataset.theme = theme;
  window.dispatchEvent(new CustomEvent<Theme>(THEME_EVENT, { detail: theme }));
}

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(DARK_QUERY);
  const onSystem = () => {
    if (readPref() === "system") apply("system");
    onChange();
  };
  mq.addEventListener("change", onSystem);
  window.addEventListener(THEME_EVENT, onChange);
  return () => {
    mq.removeEventListener("change", onSystem);
    window.removeEventListener(THEME_EVENT, onChange);
  };
}

const snapshot = () => `${readPref()}|${document.documentElement.dataset.theme ?? "light"}`;
const serverSnapshot = () => "system|light";

export function useTheme(): { pref: ThemePref; resolved: Theme; setPref: (p: ThemePref) => void } {
  const snap = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const [pref, resolved] = snap.split("|") as [ThemePref, Theme];
  const setPref = useCallback((p: ThemePref) => {
    const maxAge = p === "system" ? 0 : 60 * 60 * 24 * 365;
    document.cookie = `${THEME_COOKIE}=${p}; path=/; max-age=${maxAge}; samesite=lax`;
    try {
      localStorage.setItem(THEME_COOKIE, p);
    } catch {}
    apply(p);
    // re-render subscribers even when the resolved theme didn't change (e.g. dark → system while the OS is dark)
    window.dispatchEvent(new CustomEvent<Theme>(THEME_EVENT, { detail: resolveTheme(p, systemDark()) }));
  }, []);
  return { pref, resolved, setPref };
}
