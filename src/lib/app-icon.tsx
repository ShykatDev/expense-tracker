/**
 * The app mark, drawn for `ImageResponse` (Apple touch icon and PWA icons).
 *
 * It mirrors `app/icon.svg`: two flowing streams — a bright current over a
 * fainter one — on the hero's ember gradient.
 *
 * `fullBleed` drops the rounded corners for platforms that apply their own
 * mask (iOS home screen, Android maskable icons). `scale` shrinks the mark
 * around the centre — the maskable icon uses it to stay inside Android's
 * safe zone however the launcher crops it.
 */
const FLOW_PATH_TOP = "M12 27 C18 21 24 21 30 27 C36 33 42 33 48 27 L52 23";
const FLOW_PATH_BOTTOM = "M12 40 C18 34 24 34 30 40 C36 46 42 46 48 40 L52 36";

export function AppIconMark({
  fullBleed = false,
  scale = 1,
}: {
  fullBleed?: boolean;
  scale?: number;
}) {
  // Scale the drawing about the centre of the 64-unit grid.
  const offset = 32 * (1 - scale);

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        borderRadius: fullBleed ? 0 : "23%",
        overflow: "hidden",
        backgroundImage:
          "radial-gradient(circle at 72% 31%, rgba(232,96,42,0.55) 0%, rgba(232,96,42,0) 47%), linear-gradient(180deg, #a8361a 0%, #5a1a0a 55%, #0b0403 100%)",
      }}
    >
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 64 64"
        fill="none"
        style={{ position: "absolute", inset: 0 }}
      >
        <g transform={`translate(${offset} ${offset}) scale(${scale})`}>
          <path
            d={FLOW_PATH_TOP}
            stroke="#ffd6c2"
            strokeOpacity="0.9"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={FLOW_PATH_BOTTOM}
            stroke="#ffc2a3"
            strokeOpacity="0.4"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  );
}
