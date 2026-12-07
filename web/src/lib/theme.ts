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

