/**
 * Remembers where the last tap landed, so a dialog can grow out of the
 * button that opened it instead of appearing from nowhere.
 *
 * Also registers an empty touchstart listener on the document: iOS Safari
 * only applies `:active` (our press feedback) when the page listens for
 * touches somewhere.
 */

type Tap = { x: number; y: number; time: number };

let lastTap: Tap | null = null;
let installed = false;

function install() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener(
    "pointerdown",
    (event) => {
      lastTap = { x: event.clientX, y: event.clientY, time: performance.now() };
    },
    { capture: true, passive: true },
  );
  document.addEventListener("touchstart", () => {}, { passive: true });
}

install();

/** The last tap, if it happened recently enough to have opened something. */
export function recentTap(maxAgeMs = 1000): Tap | null {
  if (!lastTap || performance.now() - lastTap.time > maxAgeMs) return null;
  return lastTap;
}

/**
 * Points `node`'s transform-origin at the last tap, so its scale animation
 * grows from (and shrinks back into) what was tapped. `node` must be
 * horizontally centred in the viewport; `anchor` says where it sits
 * vertically. Layout sizes are used rather than getBoundingClientRect,
 * which would include the opening animation's transform.
 */
export function originFromTap(node: HTMLElement, anchor: "bottom" | "center") {
  const tap = recentTap();
  if (!tap) return;
  const left = (window.innerWidth - node.offsetWidth) / 2;
  const top =
    anchor === "bottom"
      ? window.innerHeight - node.offsetHeight
      : (window.innerHeight - node.offsetHeight) / 2;
  node.style.transformOrigin = `${Math.round(tap.x - left)}px ${Math.round(tap.y - top)}px`;
}
