"use client";

import { useCallback, useSyncExternalStore } from "react";
import { THEME_COOKIE, THEME_EVENT, parseThemePref, resolveTheme, type Theme, type ThemePref } from "./theme";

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

/**
 * If React has to throw away the server HTML (an error while hydrating), it re-creates <html> and drops the
 * data-theme the <head> boot script set, so the page falls back to light. Call before paint to set it again.
 */
export function restoreTheme() {
  const root = document.documentElement;
  if (!root.dataset.theme) root.dataset.theme = resolveTheme(readPref(), systemDark());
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
