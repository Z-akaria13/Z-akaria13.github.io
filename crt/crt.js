// CRT power-on. The whole boot is one function of time, render(t), driven by a
// single requestAnimationFrame loop, so skipping is just "jump to the end".
//
//   triad -> merge -> hold -> expand -> raster
//
// The raster phase works like the real thing. A beam scans down the screen and
// the page is only visible where its phosphor is still glowing. Slow sweeps light
// a band that dies away behind the beam; as they speed up the bands overlap until
// the whole picture holds. Near the refresh rate each sweep lands just short of
// the last one, so the beam stops racing down and appears to crawl up instead.

let instance = null;
const SEEN_KEY = "crt-booted";

// Must match .crt-drift's duration in crt.css, so the boot beam can hand over to
// the idle one without a jump.
const DRIFT_S = 26;

const REFRESH_HZ = 60;  // what the sweep rate settles at
const BLUR_HZ = 14;     // apparent speed at which down flips to up; the beam is a blur here

const clamp01 = v => Math.max(0, Math.min(1, v));
const mix = (a, b, t) => a + (b - a) * t;
const outExpo = t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// The beam's path through the raster, as a function of seconds in: total sweeps,
// apparent speed in sweeps per second, and the real sweep rate, which only rises.
// It speeds up on the way down for `downS` seconds; then, once it is a blur, it
// comes out the other side moving up and slows to `crawl` over `upS`.
export function beamPath({ startHz, downS, upS, crawl, blurHz = BLUR_HZ }) {
  const downRate = Math.log(blurHz / startHz) / downS;
  const upRate = Math.log(blurHz / crawl) / upS;
  const down = x => 0.5 + (startHz / downRate) * (Math.exp(downRate * x) - 1);
  return s => {
    if (s <= downS) {
      const speed = startHz * Math.exp(downRate * s);
      return { sweeps: down(s), speed, rate: speed };
    }
    const u = s - downS;
    const speed = blurHz * Math.exp(-upRate * u);
    return {
      sweeps: down(downS) - (blurHz - speed) / upRate,
      speed,
      rate: mix(blurHz, REFRESH_HZ, smooth(0, upS * 0.4, u))
    };
  };
}

// By default the whole window is the tube. Pass `container` to run it inside one
// element instead; you can have any number of those.
export function initCRT(options = {}) {
  const host = options.container ?? null;
  if (instance && !host) return instance;
  const seenKey = host ? `${SEEN_KEY}-${host.id}` : SEEN_KEY;
  const height = () => Math.max(1, host ? host.clientHeight : window.innerHeight);
  const BEAM_PX = host ? 60 : 140;

  // Coming back from another page in the same tab: the tube is already warm, so
  // skip the dots. A reload always gets the full power-on.
  const warm = (options.remember ?? true) && hasBooted(seenKey) && !isReload();

  const opts = {
    target:
      options.target ??
      document.querySelector("[data-crt-target]") ??
      document.querySelector(".portfolio-content") ??
      document.querySelector("main"),

    // Any click or key skips, so the button is opt-in.
    showSkip: options.showSkip ?? false,
    skipText: options.skipText ?? "SKIP",

    // 1 is as designed, 2 is twice as fast, 0.5 is half speed
    speed: options.speed ?? 1,

    // ms
    timing: {
      triad: warm ? 0 : 1400,   // dots warm up and linger
      merge: warm ? 0 : 900,    // dots drift together
      hold: warm ? 0 : 300,     // white dot
      expand: warm ? 240 : 380, // dot stretches into a line
      raster: warm ? 3000 : 7000,
      ...options.timing
    },

    // How fast the first sweep goes, in sweeps per second
    startHz: options.startHz ?? (warm ? 0.8 : 0.45)
  };

  const target = resolveTarget(opts.target);
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const originalOpacity = target?.style.opacity ?? "";

  const el = createCRTDOM(opts);
  el.root.classList.toggle("contained", !!host);
  el.root.style.setProperty("--crt-beam-h", BEAM_PX + "px");
  if (host) el.root.style.setProperty("--crt-h", height() + "px");
  (host ?? document.body).appendChild(el.root);

  const T = opts.timing;
  const tMerge = T.triad;
  const tHold = tMerge + T.merge;
  const tExpand = tHold + T.hold;
  const tRaster = tExpand + T.expand;
  const tEnd = tRaster + T.raster;

  const downS = (T.raster / 1000) * 0.55;
  const upS = (T.raster / 1000) * 0.45;
  // it ends at the idle beam's speed, which depends on the height of the tube
  const beamAt = (s, H) => beamPath({ startHz: opts.startHz, downS, upS, crawl: (H + BEAM_PX) / DRIFT_S / H })(s);

  const shade = el.shade.getContext("2d");
  let rows = null;

  // Darken every row of the page by how long ago the beam last lit it.
  function shadeRows(H, { sweeps, rate }, gain, settle) {
    if (rows?.height !== H) {
      el.shade.width = 1;
      el.shade.height = H;
      rows = shade.createImageData(1, H);
      for (let i = 0; i < rows.data.length; i += 4) {
        rows.data[i] = rows.data[i + 1] = 10; // --crt-black
        rows.data[i + 2] = 8;
      }
    }
    // Seconds of glow. Grows with speed, the way the eye smooths fast flicker,
    // which also keeps the fast sweeps from strobing.
    const glow = mix(0.24, 0.65, smooth(3, 12, rate));
    for (let r = 0; r < H; r++) {
      const at = r / H;
      const passes = Math.floor(sweeps - at);
      const lit = passes + at > 0.5; // the first sweep starts mid-screen
      const age = (sweeps - at - passes) / rate;
      const light = lit ? gain * Math.exp(-age / glow) : 0;
      rows.data[r * 4 + 3] = 255 * (1 - mix(light, 1, settle));
    }
    shade.putImageData(rows, 0, 0);
  }

  let raf = 0;
  let start = null;
  let done = false;

  let beamY = 0;

  function render(t) {
    const merge = T.merge ? clamp01((t - tMerge) / T.merge) : 1;
    const expand = clamp01((t - tExpand) / T.expand);
    const raster = clamp01((t - tRaster) / T.raster);

    // The guns come up one after another and never sit perfectly still...
    [el.red, el.green, el.blue].forEach((gun, i) => {
      const on = T.triad ? smooth(0.04 + i * 0.13, 0.34 + i * 0.13, t / T.triad) : 0;
      const n = Math.sin((Math.floor(t / 45) * 3 + i) * 127.1) * 43758.5453;
      gun.style.opacity = expand > 0 ? 0 : on * (0.82 + 0.18 * (n - Math.floor(n)));
    });
    // ...then drift together until red, green and blue add up to white.
    const gap = 11 * (1 - smooth(0, 1, merge));
    el.red.style.transform = `translate3d(${-gap}px,0,0)`;
    el.blue.style.transform = `translate3d(${gap}px,0,0)`;
    el.dot.style.opacity = smooth(0.78, 1, merge) * (1 - smooth(0, 0.35, expand));
    el.dot.style.transform = `scale(${1 + smooth(0.78, 1, merge) * 0.8})`;

    const H = height();
    const beam = beamAt((raster * T.raster) / 1000, H);
    beamY = Math.round((beam.sweeps - Math.floor(beam.sweeps)) * H);

    // The faster it seems to move, the less of a line there is to see.
    const visible = 1 / (1 + (beam.speed / 5) ** 2);
    el.beam.style.opacity = expand > 0 ? visible * mix(1, 0.55, smooth(0.5, 1, raster)) : 0;
    el.beam.style.transform = `translate3d(0,${beamY}px,0) translateY(-100%) scaleX(${outExpo(expand)})`;

    // The picture itself warms up slowly across the whole raster.
    shadeRows(H, beam, mix(0.2, 1, Math.pow(raster, 1.4)), smooth(0.85, 1, raster));
  }

  function frame(now) {
    start ??= now;
    const t = (now - start) * opts.speed;
    if (t >= tEnd) {
      render(tEnd);
      // start the idle beam exactly where this one stopped
      const H = height();
      el.drift.style.animationDelay = `${-DRIFT_S * (H - beamY + BEAM_PX) / (H + BEAM_PX)}s`;
      return finish();
    }
    render(t);
    raf = requestAnimationFrame(frame);
  }

  function finish() {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    stopListening();
    if (target) target.style.opacity = "1";
    el.boot.remove();
    el.skip?.remove();
    el.root.classList.add("on"); // steady-state effects are pure CSS
    rememberBoot(seenKey);
  }

  const onKey = e => {
    if (!e.ctrlKey && !e.metaKey && !e.altKey) finish();
  };
  function stopListening() {
    window.removeEventListener("keydown", onKey);
    el.root.removeEventListener("click", finish);
  }

  const crt = {
    skip: finish,
    destroy() {
      done = true;
      cancelAnimationFrame(raf);
      stopListening();
      if (target) target.style.opacity = originalOpacity;
      el.root.remove();
      if (instance === crt) instance = null;
    }
  };

  if (!host) {
    instance = crt;
    window.addEventListener("keydown", onKey);
    el.root.addEventListener("click", finish);
  }

  // The page stays hidden by its own CSS until the curtains are styled.
  stylesheetReady().then(() => {
    if (done) return;
    if (reduceMotion) return finish();
    render(0);
    if (target) target.style.opacity = "1";
    raf = requestAnimationFrame(frame);
  });

  return crt;
}

function hasBooted(key) {
  try { return sessionStorage.getItem(key) === "1"; } catch { return false; }
}
function isReload() {
  return performance.getEntriesByType("navigation")[0]?.type === "reload";
}
function rememberBoot(key) {
  try { sessionStorage.setItem(key, "1"); } catch { /* storage blocked: full boot next time */ }
}

function resolveTarget(target) {
  if (typeof target === "string") return document.querySelector(target);
  return target instanceof Element ? target : null;
}

// Uses <link id="crt-css-link"> if the page has one, otherwise adds it.
function stylesheetReady() {
  let link = document.getElementById("crt-css-link");
  if (!link) {
    link = document.createElement("link");
    link.id = "crt-css-link";
    link.rel = "stylesheet";
    link.href = new URL("./crt.css", import.meta.url).toString();
    document.head.appendChild(link);
  }
  if (link.sheet) return Promise.resolve();
  return new Promise(resolve => {
    link.addEventListener("load", resolve, { once: true });
    link.addEventListener("error", resolve, { once: true });
  });
}

function createCRTDOM({ showSkip, skipText }) {
  const root = div("crt-root");

  const boot = div("crt-boot", root);
  const shade = document.createElement("canvas"); // one pixel wide, stretched across
  shade.className = "crt-shade";
  boot.appendChild(shade);
  const beam = div("crt-beam", boot);
  const gun = div("crt-gun", boot);
  const red = div("crt-phosphor red", gun);
  const green = div("crt-phosphor green", gun);
  const blue = div("crt-phosphor blue", gun);
  const dot = div("crt-dot", gun);

  div("crt-scanlines", root);
  div("crt-phosphor-texture", root);
  div("crt-vignette", root);
  const drift = div("crt-beam crt-drift", root);

  let skip = null;
  if (showSkip) {
    skip = document.createElement("button");
    skip.className = "crt-skip";
    skip.type = "button";
    skip.textContent = skipText;
    skip.setAttribute("aria-label", "Skip CRT intro");
    root.appendChild(skip);
  }

  return { root, boot, shade, beam, red, green, blue, dot, drift, skip };
}

function div(className, parent) {
  const d = document.createElement("div");
  d.className = className;
  parent?.appendChild(d);
  return d;
}
