"use client";

import * as React from "react";

/**
 * Publishes the on-screen keyboard's height as `--keyboard-inset` on <html>,
 * so bottom sheets can sit above it. iOS doesn't resize the page for the
 * keyboard (it ignores `interactive-widget`), it only shrinks the visual
 * viewport, so a sheet pinned to the bottom ends up underneath. The inset is
 * the gap between the bottom of the layout viewport and the bottom of the
 * visible area, which also accounts for iOS panning the page up.
 *
 * When the keyboard opens it also keeps the focused field in view inside
 * its (scrollable) sheet.
 */
export function KeyboardInset() {
  React.useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    let frame = 0;
    let last = 0;

    function update() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const vv = window.visualViewport!;
        // Ignore small differences (browser toolbars collapsing).
        const raw = window.innerHeight - vv.height - vv.offsetTop;
        const inset = raw > 80 ? Math.round(raw) : 0;
        if (inset === last) return;
        const opening = inset > last;
        last = inset;
        root.style.setProperty("--keyboard-inset", `${inset}px`);
        root.toggleAttribute("data-keyboard", inset > 0);
        if (opening) {
          const field = document.activeElement;
          if (field instanceof HTMLElement && field.closest("[data-slot='dialog-content']")) {
            // After the sheet has moved up, bring the field into its view.
            requestAnimationFrame(() => field.scrollIntoView({ block: "nearest" }));
          }
        }
      });
    }

    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    update();
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      root.style.removeProperty("--keyboard-inset");
      root.removeAttribute("data-keyboard");
    };
  }, []);
  return null;
}
