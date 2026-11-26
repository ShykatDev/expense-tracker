"use client";

/**
 * Small taps of physical feedback for gestures and outcomes.
 *
 * Android (and other browsers with the Vibration API) get a real vibration
 * pattern. iPhone Safari has no Vibration API, but since iOS 18 toggling a
 * `<input type="checkbox" switch>` plays the system "selection" haptic, so a
 * hidden switch is clicked instead. iOS only allows that inside a user
 * gesture (a tap or a drag), which is where every call here comes from.
 *
 * People can turn it off in Settings; the choice is kept per device.
 */

export type HapticKind =
  /** A detent: a swipe crossing its threshold, a calendar day picked. */
  | "tick"
  /** Something was saved or completed. */
  | "success"
  /** A budget crossed 80% / 100%. */
  | "warning"
  /** A destructive action went through (delete). */
  | "heavy";

const PATTERNS: Record<HapticKind, number | number[]> = {
  tick: 8,
  success: [12, 60, 18],
  warning: [24, 80, 24],
  heavy: 30,
};

/** How many iOS switch taps each kind gets (iOS has no intensity control). */
const IOS_PULSES: Record<HapticKind, number> = {
  tick: 1,
  success: 2,
  warning: 2,
  heavy: 1,
};

export const HAPTICS_STORAGE_KEY = "expense-tracker:haptics";

export function hapticsEnabled() {
  try {
    return window.localStorage.getItem(HAPTICS_STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean) {
  try {
    window.localStorage.setItem(HAPTICS_STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    // Storage blocked: the setting just won't stick.
  }
  // `storage` only fires in other tabs, so tell this one too.
  window.dispatchEvent(new Event("storage"));
}

/** For `useSyncExternalStore`: re-read the setting when storage changes. */
export function subscribeHapticsSetting(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

let iosSwitch: HTMLLabelElement | null = null;

/** The hidden iOS switch, created on first use and kept for the session. */
function getIosSwitch() {
  if (iosSwitch?.isConnected) return iosSwitch;
  const label = document.createElement("label");
  label.setAttribute("aria-hidden", "true");
  label.style.cssText =
    "position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.tabIndex = -1;
  label.appendChild(input);
  document.body.appendChild(label);
  iosSwitch = label;
  return label;
}

function canVibrate() {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

export function haptic(kind: HapticKind = "tick") {
  if (typeof window === "undefined" || !hapticsEnabled()) return;

  if (canVibrate()) {
    navigator.vibrate(PATTERNS[kind]);
    return;
  }

  // iOS: no Vibration API. Clicking the label toggles the switch, which is
  // what plays the haptic. Pulses after the first are spaced out a little;
  // iOS may drop them once the gesture's activation has expired, which just
  // leaves a single tap.
  try {
    const label = getIosSwitch();
    label.click();
    for (let i = 1; i < IOS_PULSES[kind]; i++) {
      window.setTimeout(() => label.click(), i * 90);
    }
  } catch {
    // Feedback is a nicety; never let it break the action.
  }
}
