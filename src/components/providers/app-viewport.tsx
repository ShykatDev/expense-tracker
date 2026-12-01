"use client";

import * as React from "react";

/** A shortfall bigger than this isn't the bug (e.g. a split-screen window). */
const MAX_GAP = 120;

/**
 * Works around an iOS standalone (home-screen app) bug: with a translucent
 * status bar, iOS can report the viewport shorter than the screen by about
 * the status bar's height. `100dvh` and `bottom: 0` then stop short and an
 * empty band shows under the app. Changing units doesn't help, so this
 * measures the shortfall and publishes it as `--app-gap` on <html>; the app
 * frame grows by it and bottom-pinned bars move down by it (see globals.css
 * `.h-app` and friends). In a browser tab, or once iOS reports the full
 * height, it stays 0.
 */
export function AppViewport() {
  React.useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!standalone) return;
    const root = document.documentElement;

    function update() {
      const portrait = window.innerHeight >= window.innerWidth;
      const screenHeight = portrait
        ? Math.max(screen.width, screen.height)
        : Math.min(screen.width, screen.height);
      const raw = screenHeight - window.innerHeight;
      const gap = raw > 0 && raw <= MAX_GAP ? Math.round(raw) : 0;
      root.style.setProperty("--app-gap", `${gap}px`);
      root.toggleAttribute("data-app-gap", gap > 0);
    }

    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      root.style.removeProperty("--app-gap");
      root.removeAttribute("data-app-gap");
    };
  }, []);
  return null;
}
