"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

/*
 * The moving backdrop behind every page's hero, in one of two looks: dark
 * ember silk drifting very gently (`silk`), or a slow refracted current with
 * caustics and glints (`water`). Both are lit by a warm glow from the top
 * right.
 *
 * Cost is kept low for iPhone, where heavier motion felt laggy before:
 *  - One WebGL context for the whole app renders a tiny frame (SRC_W wide)
 *    that each hero canvas copies, stretched. Soft silk loses nothing at
 *    that size, and the GPU shades ~50k pixels instead of millions.
 *  - Capped at 30fps, paused while the tab is hidden or no hero is on
 *    screen, and a single still frame with Reduce Motion.
 *  - No backdrop-filter anywhere over it: `FrostPanel` fakes frosted glass
 *    by copying the patch behind it at ~24px wide (stretched = blurred).
 *  - Without WebGL the canvases stay empty and the CSS gradient on the hero
 *    (`.hero-ground`) shows instead.
 */

const SRC_W = 200;
// Tall enough for the tallest hero (Home), so every hero can crop from the
// top instead of stretching: the water looks the same scale on every page.
const SRC_H = 320;
const FRAME_MS = 33;

const VERTEX = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

// highp + a sin-free hash: with mediump (real 16-bit floats on iPhone GPUs)
// the usual fract(sin(x)*43758.5) hash collapses to a near constant and the
// whole shader renders as one flat colour.
const FRAGMENT = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 r; uniform float t; uniform float m;
float h(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.55;for(int i=0;i<3;i++){v+=a*n(p);p=p*1.9+vec2(3.1,1.7);a*=.42;}return v;}
const vec2 W=vec2(-.868,-.497);
// Silk height: folds carried gently downwind (top right to bottom left),
// with slow, faint ripples running across them.
float HS(vec2 p,float tt){
  vec2 a=p-W*tt*.035;
  vec2 q=vec2(fbm(a+vec2(0.,tt*.015)),fbm(a+vec2(5.2,1.3)-tt*.015));
  float folds=fbm(a*.8+1.7*q);
  float ripple=.5+.5*sin(dot(p,W)*2.4-tt*.25+q.x*4.);
  return folds*.86+ripple*.12;
}
vec3 silk(vec2 uv,float asp){
  vec2 p=uv*vec2(asp,1.)*1.7;
  float e=.012;
  float h0=HS(p,t),hx=HS(p+vec2(e,0.),t),hy=HS(p+vec2(0.,e),t);
  // Light the surface: normal from the slope, light from the top right.
  vec3 nrm=normalize(vec3(vec2(h0-hx,h0-hy)/e*2.4,1.));
  vec3 L=normalize(vec3(.62,.72,.6)),Hv=normalize(L+vec3(0.,0.,1.));
  float diff=max(dot(nrm,L),0.);
  float spec=pow(max(dot(nrm,Hv),0.),26.);
  float rim=pow(1.-nrm.z,2.2);
  vec3 albedo=mix(vec3(.045,.012,.007),vec3(.30,.075,.028),smoothstep(.25,.85,h0));
  vec3 c=albedo*(.08+1.1*diff*diff)+vec3(1.,.58,.36)*spec*.5+vec3(.95,.3,.09)*rim*.32;
  return c*.7;
}
// Water: a slow current stretched along the diagonal, bent by a slower
// field. Used as the surface and, larger and slower, as the depth below.
const vec2 N=vec2(.497,-.868);
float stream(vec2 P,float tt){
  float s=tt*.018;
  P+=(vec2(fbm(P*.8+vec2(s,0.)),fbm(P*.8+vec2(3.7,-s)))-.5)*.7;
  vec2 q=vec2(dot(P,W)*.55-tt*.03,dot(P,N)*3.);
  return fbm(q+(fbm(q*.5+vec2(0.,s))-.5)*1.4);
}
vec3 water(vec2 uv,float asp){
  vec2 P=uv*vec2(asp,1.);
  float e=.012;
  float h0=stream(P,t),hx=stream(P+vec2(e,0.),t),hy=stream(P+vec2(0.,e),t);
  // Fine ripples on top of the current give the surface its texture.
  float rp=fbm(P*7.+vec2(t*.05,-t*.04))-.5;
  vec3 nrm=normalize(vec3(vec2(h0-hx,h0-hy)/e*.8+vec2(rp,-rp)*.35,1.));
  // The depth, refracted through the surface.
  vec2 D=P*.7+nrm.xy*.14;
  float d=stream(D+vec2(7.3,2.1),t*.6);
  vec3 c=mix(vec3(.014,.005,.003),vec3(.17,.046,.019),smoothstep(.25,.85,d));
  // Caustics: two crossing layers make the net of light on a pool floor.
  float c1=fbm(D*2.6+vec2(t*.02,-t*.015)+nrm.xy*.6);
  float c2=fbm(D*3.4+vec2(-t*.017,t*.012)+3.1);
  float caus=pow(1.-abs(sin(c1*9.)),7.)+pow(1.-abs(sin(c2*8.)),7.)*.6;
  c+=vec3(.78,.3,.1)*caus*.2*smoothstep(.15,.8,d);
  // The surface streams, half transparent over the depth.
  c=mix(c,vec3(.20,.058,.024),smoothstep(.45,.9,h0)*.35);
  // A warm reflection where the surface tilts, and sharp glints.
  c+=vec3(.55,.2,.07)*pow(1.-nrm.z,1.2)*.35;
  vec3 L=normalize(vec3(.6,.7,.8)),Hv=normalize(L+vec3(0.,0.,1.));
  c+=vec3(1.,.74,.52)*pow(max(dot(nrm,Hv),0.),48.)*.6;
  // A shade deeper overall, so the headline and cards sit on a dark ground.
  return c*.75;
}
void main(){
  vec2 uv=gl_FragCoord.xy/r;
  float asp=r.x/r.y;
  vec3 c=m<.5?silk(uv,asp):water(uv,asp);
  // The glow from the top right corner, breathing about every 12s.
  vec2 dv=(uv-vec2(1.,1.))*vec2(asp,1.);
  float d=length(dv);
  float breathe=.82+.18*sin(t*.5);
  c*=mix(.38,1.15,exp(-d*1.25));
  c+=vec3(.95,.36,.1)*exp(-d*3.2)*.28*breathe;
  c*=mix(.55,1.,smoothstep(0.,.6,uv.y));
  // Filmic tone curve and a gentle vignette.
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
  vec2 vg=uv-.5;c*=1.-dot(vg,vg)*.5;
  gl_FragColor=vec4(c,1.);
}`;

type Frost = { canvas: HTMLCanvasElement; source: HTMLCanvasElement };

/** Which look a hero's backdrop uses. One page is on screen at a time. */
export type BackdropVariant = "silk" | "water";

/** The single renderer every backdrop shares. Created on first use. */
const renderer = (() => {
  let gl: WebGLRenderingContext | null = null;
  let source: HTMLCanvasElement | null = null;
  let uT: WebGLUniformLocation | null = null;
  let uM: WebGLUniformLocation | null = null;
  let failed = false;
  let frame = 0;
  let last = 0;
  const startedAt = typeof performance === "undefined" ? 0 : performance.now() - 40_000;
  const targets = new Map<HTMLCanvasElement, BackdropVariant>();
  const visible = new Set<HTMLCanvasElement>();
  const frosts = new Set<Frost>();
  let observer: IntersectionObserver | null = null;

  function init() {
    if (gl || failed) return !failed;
    source = document.createElement("canvas");
    source.width = SRC_W;
    source.height = SRC_H;
    gl = source.getContext("webgl", { antialias: false, preserveDrawingBuffer: true });
    if (!gl) return !(failed = true);
    const compile = (type: number, src: string) => {
      const shader = gl!.createShader(type)!;
      gl!.shaderSource(shader, src);
      gl!.compileShader(shader);
      return shader;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl = null;
      return !(failed = true);
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, SRC_W, SRC_H);
    gl.uniform2f(gl.getUniformLocation(program, "r"), SRC_W, SRC_H);
    uT = gl.getUniformLocation(program, "t");
    uM = gl.getUniformLocation(program, "m");
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const canvas = entry.target as HTMLCanvasElement;
        if (entry.isIntersecting) visible.add(canvas);
        else visible.delete(canvas);
      }
      schedule();
    });
    document.addEventListener("visibilitychange", schedule);
    // Dialogs portal into <body>: resume once the last one is gone.
    new MutationObserver(schedule).observe(document.body, { childList: true });
    return true;
  }

  /** Backing size: SRC_W wide, and as tall as the hero's shape needs. */
  function fit(canvas: HTMLCanvasElement) {
    canvas.width = SRC_W;
    canvas.height = Math.round(SRC_W * (canvas.clientHeight / Math.max(1, canvas.clientWidth))) || SRC_H;
  }
  const resizer =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver((entries) => {
          for (const entry of entries) fit(entry.target as HTMLCanvasElement);
          draw(performance.now());
        });

  function draw(now: number) {
    if (!gl || !source) return;
    // The look of whichever hero is on screen (the first one otherwise).
    let variant: BackdropVariant | undefined;
    for (const canvas of visible) {
      variant = targets.get(canvas);
      if (variant) break;
    }
    variant ??= targets.values().next().value ?? "silk";
    gl.uniform1f(uT, (now - startedAt) / 1000);
    gl.uniform1f(uM, variant === "water" ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Each hero copies the top of the frame at its own height (cropping,
    // not stretching), so the glow sits in the same corner at the same size
    // on every page.
    for (const canvas of targets.keys()) {
      const h = Math.min(canvas.height, SRC_H);
      canvas.getContext("2d")?.drawImage(source, 0, 0, SRC_W, h, 0, 0, canvas.width, canvas.height);
    }
    for (const frost of frosts) paintFrost(frost);
  }

  function paintFrost({ canvas, source: hero }: Frost) {
    const heroRect = hero.getBoundingClientRect();
    const rect = canvas.getBoundingClientRect();
    if (!heroRect.width || !rect.width) return;
    const kx = hero.width / heroRect.width;
    const ky = hero.height / heroRect.height;
    const height = Math.max(8, Math.round((24 * rect.height) / rect.width));
    if (canvas.height !== height) canvas.height = height;
    canvas.getContext("2d")?.drawImage(
      hero,
      (rect.left - heroRect.left) * kx,
      (rect.top - heroRect.top) * ky,
      rect.width * kx,
      rect.height * ky,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  }

  function loop(now: number) {
    frame = 0;
    if (!shouldRun()) return;
    frame = requestAnimationFrame(loop);
    if (now - last < FRAME_MS) return;
    last = now;
    draw(now);
  }

  // Paused while a dialog is open: the form sheets blur the page behind
  // them, and blurring a moving frame every tick is what lagged on iPhone.
  function shouldRun() {
    return (
      !document.querySelector('[data-slot="dialog-content"]') &&
      !document.hidden &&
      visible.size > 0 &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function schedule() {
    if (!frame && shouldRun()) frame = requestAnimationFrame(loop);
  }

  return {
    add(canvas: HTMLCanvasElement, variant: BackdropVariant) {
      if (!init()) return false;
      fit(canvas);
      targets.set(canvas, variant);
      resizer?.observe(canvas);
      // Visible until the observer says otherwise, so the first frame shows.
      visible.add(canvas);
      observer?.observe(canvas);
      draw(performance.now());
      schedule();
      return true;
    },
    remove(canvas: HTMLCanvasElement) {
      targets.delete(canvas);
      resizer?.unobserve(canvas);
      visible.delete(canvas);
      observer?.unobserve(canvas);
    },
    addFrost(frost: Frost) {
      frosts.add(frost);
      paintFrost(frost);
      return () => {
        frosts.delete(frost);
      };
    },
  };
})();

/**
 * The hero's moving ground: the shader canvas plus a faint film grain.
 * Place it as the first child of a `relative isolate overflow-hidden` box.
 */
export function HeroBackdrop({
  className,
  variant = "silk",
}: {
  className?: string;
  /** "silk" (lit folds) or "water" (refracted current with caustics). */
  variant?: BackdropVariant;
}) {
  const ref = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !renderer.add(canvas, variant)) return;
    return () => renderer.remove(canvas);
  }, [variant]);

  return (
    <>
      <canvas
        ref={ref}
        data-hero-shader
        aria-hidden="true"
        className={cn("pointer-events-none absolute inset-0 -z-10 block size-full", className)}
      />
      {/* Water gets a heavier grain: it reads more like real footage. */}
      <div
        aria-hidden="true"
        className={cn(
          "film-grain pointer-events-none absolute inset-0 -z-10",
          variant === "water" && "film-grain-strong",
        )}
      />
    </>
  );
}

/**
 * Frosted glass for a card sitting on a hero: a copy of the backdrop patch
 * behind it, drawn ~24px wide and stretched, so it reads as a blur at
 * almost no cost. Place it as the first child of a `relative isolate
 * overflow-hidden` card inside the hero.
 */
export function FrostPanel() {
  const ref = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    const canvas = ref.current;
    const source = canvas
      ?.closest("[data-hero-root]")
      ?.querySelector<HTMLCanvasElement>("[data-hero-shader]");
    if (!canvas || !source) return;
    canvas.width = 24;
    return renderer.addFrost({ canvas, source });
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 block size-full"
    />
  );
}
