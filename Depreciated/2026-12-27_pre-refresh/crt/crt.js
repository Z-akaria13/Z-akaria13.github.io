let instance = null;

export function initCRT(options = {}) {
  if (instance) return instance;

  const opts = {
    target:
      options.target ??
      document.querySelector("[data-crt-target]") ??
      document.querySelector(".portfolio-content") ??
      document.querySelector("main") ??
      null,

    showSkip: options.showSkip ?? true,
    skipText: options.skipText ?? "SKIP",

    // keep your old timings by default
    timing: {
      gunWarmup: 400,
      triadVisible: 1000,
      whiteDotHold: 300,
      horizontalExpand: 200,
      handoffDown: 1200,
      bootSweeps: 75,
      bootSweepStart: 800,
      bootSweepEnd: 60,
      ...(options.timing ?? {})
    },

    fade: {
      hold: 0.10,
      gamma: 2.8,
      ...(options.fade ?? {})
    },

    beam: { trailH: 140, ...(options.beam ?? {}) },

    thickness: {
      handoffEndSY: 0.7,
      slowSY: 1.0,
      fastSY: 0.55,
      edgeSlow: 2.2,
      edgeFast: 1.1,
      handoffEdgeEnd: 1.6,
      ...(options.thickness ?? {})
    }
  };

  // Reduced motion = skip boot, keep subtle effects + raster (optional)
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  ensureCRTStylesheet();

  const dom = createCRTDOM({ showSkip: opts.showSkip, skipText: opts.skipText });
  document.body.appendChild(dom.root);

  // cache elements
  const el = {
    root: dom.root,
    bootOverlay: dom.bootOverlay,
    bootCurtain: dom.bootCurtain,
    phosphorTriad: dom.phosphorTriad,
    whiteDot: dom.whiteDot,
    horizontalScanline: dom.horizontalScanline,
    rasterMask: dom.rasterMask,
    crtEffects: dom.crtEffects,
    scanlinesOverlay: dom.scanlinesOverlay,
    phosphorTexture: dom.phosphorTexture,
    rasterBeam: dom.rasterBeam,
    skipButton: dom.skipButton,
    target: resolveTarget(opts.target)
  };

  // keep original inline styles so we can restore on destroy()
  const restore = {
    targetOpacity: el.target?.style.opacity ?? "",
    targetWillChange: el.target?.style.willChange ?? "",
  };

  // make sure content isn’t permanently hidden without CRT
  if (el.target) el.target.style.opacity = "1";

  let isSkipped = false;
  let bootComplete = false;

  const ease = {
    outExpo: t => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    outQuad: t => t * (2 - t)
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function setWillChange(active) {
    el.bootOverlay.style.willChange = active ? "opacity" : "auto";
    el.bootCurtain.style.willChange = active ? "opacity" : "auto";
    if (el.target) el.target.style.willChange = active ? "opacity" : "auto";
    el.horizontalScanline.style.willChange = active ? "transform, opacity" : "auto";
  }

  function setFade(progress01) {
    let t = Math.max(0, Math.min(1, progress01));
    const HOLD = opts.fade.hold;
    t = (t <= HOLD) ? 0 : (t - HOLD) / (1 - HOLD);
    const g = Math.pow(t, opts.fade.gamma);

    if (el.target) el.target.style.opacity = String(g);
    el.bootCurtain.style.opacity = String(1 - g);
  }

  async function phase1_PhosphorWarmup() {
    if (isSkipped) return;

    el.phosphorTriad.style.display = "flex";
    for (let i = 0; i < 6 && !isSkipped; i++) {
      const intensity = (i / 6) * 0.4 + Math.random() * 0.15;
      el.phosphorTriad.style.opacity = String(intensity);
      await sleep(opts.timing.gunWarmup / 6);
    }

    el.phosphorTriad.style.opacity = "1";
    const flickerEnd = Date.now() + opts.timing.triadVisible;
    while (Date.now() < flickerEnd && !isSkipped) {
      el.phosphorTriad.style.opacity = String(0.85 + Math.random() * 0.15);
      await sleep(40);
    }
  }

  async function phase2_AdditiveMerge() {
    if (isSkipped) return;

    el.phosphorTriad.style.transition = "gap 0.25s ease-out, opacity 0.15s";
    el.phosphorTriad.style.gap = "0px";

    await sleep(250);

    el.phosphorTriad.style.opacity = "0";
    el.whiteDot.style.opacity = "1";

    await sleep(opts.timing.whiteDotHold);
  }

  async function phase3_HorizontalExpand() {
    if (isSkipped) return;

    el.whiteDot.style.opacity = "0";
    el.horizontalScanline.style.opacity = "1";

    const H = window.innerHeight;

    el.horizontalScanline.style.setProperty("--scan-y", Math.round(H / 2 - 1) + "px");
    el.horizontalScanline.style.setProperty("--scan-sx", "0.002");
    el.horizontalScanline.style.setProperty("--scan-sy", "1");

    el.horizontalScanline.style.setProperty("--boot-trail-h", opts.beam.trailH + "px");
    el.horizontalScanline.style.setProperty("--scan-edge-h", opts.thickness.edgeSlow + "px");

    const steps = 30;
    for (let i = 0; i <= steps && !isSkipped; i++) {
      const progress = ease.outExpo(i / steps);
      el.horizontalScanline.style.setProperty("--scan-sx", String(progress));
      await sleep(opts.timing.horizontalExpand / steps);
    }

    el.horizontalScanline.style.setProperty("--scan-sx", "1");
    await sleep(80);
  }

  async function phase4_InitialRaster() {
    if (isSkipped) return;

    el.rasterMask.style.display = "none";

    el.scanlinesOverlay.classList.add("active");
    el.phosphorTexture.classList.add("active");

    if (el.target) el.target.style.opacity = "0";
    el.bootCurtain.style.opacity = "1";

    const H = window.innerHeight;
    const TOTAL_PASSES = opts.timing.bootSweeps + 1;

    el.horizontalScanline.style.setProperty("--scan-sx", "1");

    // A) handoff down
    await new Promise(resolve => {
      const start = performance.now();

      const scanYStr = el.horizontalScanline.style.getPropertyValue("--scan-y");
      const parsed = parseFloat(scanYStr);
      const startY = Number.isFinite(parsed) ? parsed : (H / 2 - 1);

      const endY = H + 12;

      function frame(now) {
        if (isSkipped) return resolve();

        const p = Math.min((now - start) / opts.timing.handoffDown, 1);
        const eased = ease.outQuad(p);

        const y = startY + (endY - startY) * eased;
        el.horizontalScanline.style.setProperty("--scan-y", y + "px");

        const sy = lerp(1.0, opts.thickness.handoffEndSY, eased);
        el.horizontalScanline.style.setProperty("--scan-sy", String(sy));

        const edgeH = lerp(opts.thickness.edgeSlow, opts.thickness.handoffEdgeEnd, eased);
        el.horizontalScanline.style.setProperty("--scan-edge-h", edgeH + "px");

        el.horizontalScanline.style.opacity = String(0.86 + 0.14 * Math.sin(now * 0.06));
        setFade((0 + p) / TOTAL_PASSES);

        if (p < 1) requestAnimationFrame(frame);
        else resolve();
      }

      requestAnimationFrame(frame);
    });

    el.horizontalScanline.style.opacity = "1";
    el.horizontalScanline.style.setProperty("--scan-y", "0px");

    // B) repeated sweeps
    for (let sweep = 0; sweep < opts.timing.bootSweeps && !isSkipped; sweep++) {
      const t = opts.timing.bootSweeps <= 1 ? 1 : sweep / (opts.timing.bootSweeps - 1);
      const RAMP = 5;
      const accel = 1 - Math.pow(1 - t, RAMP);

      const duration = lerp(opts.timing.bootSweepStart, opts.timing.bootSweepEnd, accel);

      const sySweep = lerp(opts.thickness.slowSY, opts.thickness.fastSY, accel);
      el.horizontalScanline.style.setProperty("--scan-sy", String(sySweep));

      const edgeHSweep = lerp(opts.thickness.edgeSlow, opts.thickness.edgeFast, accel);
      el.horizontalScanline.style.setProperty("--scan-edge-h", edgeHSweep + "px");

      await new Promise(resolve => {
        const start = performance.now();

        function frame(now) {
          if (isSkipped) return resolve();

          const p = Math.min((now - start) / duration, 1);
          const y = p * H;

          el.horizontalScanline.style.setProperty("--scan-y", y + "px");
          setFade((1 + sweep + p) / TOTAL_PASSES);

          if (sweep < opts.timing.bootSweeps - 2) {
            el.horizontalScanline.style.opacity = String(0.80 + 0.20 * Math.sin(now * 0.09));
          } else {
            el.horizontalScanline.style.opacity = "1";
          }

          if (p < 1) requestAnimationFrame(frame);
          else resolve();
        }

        requestAnimationFrame(frame);
      });
    }

    el.bootCurtain.style.opacity = "0";
    el.bootOverlay.classList.add("complete");
    el.horizontalScanline.style.opacity = "0";
    el.skipButton?.classList.add("hidden");

    if (el.target) el.target.style.opacity = "1";
    bootComplete = true;
  }

  // perpetual raster beam (site-agnostic)
  function startPerpetualRaster() {
    el.rasterBeam.classList.add("active");

    const driftDuration = 26000;

    let H = window.innerHeight;
    let trailH = parseFloat(getComputedStyle(el.rasterBeam).getPropertyValue("--trail-h")) || 160;
    let period = H * 1.1 + trailH;

    let yEdge = H * 0.5;
    let last = performance.now();

    const onResize = () => {
      H = window.innerHeight;
      trailH = parseFloat(getComputedStyle(el.rasterBeam).getPropertyValue("--trail-h")) || 160;
      period = H + trailH;
      yEdge = ((yEdge % period) + period) % period;
    };

    window.addEventListener("resize", onResize, { passive: true });

    function frame(now) {
      const dt = now - last;
      last = now;

      if (document.hidden) return requestAnimationFrame(frame);

      const speed = period / driftDuration;

      yEdge -= speed * dt;
      yEdge = ((yEdge % period) + period) % period;

      const yTop = yEdge - trailH;

      const lensY = Math.sin(now * 0.0007) * 10;
      const wobbleX = Math.sin(now * 0.0011) * 1.2;
      const shimmer = Math.sin(now * 0.028) * 0.25;

      el.rasterBeam.style.transform =
        `translate3d(${wobbleX}px, ${Math.round(yTop) + lensY + shimmer}px, 0)`;

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
    instance._cleanup.push(() => window.removeEventListener("resize", onResize));
  }

  function skipIntro() {
    isSkipped = true;

    el.rasterMask.style.display = "none";
    el.scanlinesOverlay.classList.add("active");
    el.phosphorTexture.classList.add("active");

    if (el.target) el.target.style.opacity = "1";
    el.bootCurtain.style.opacity = "0";
    el.bootOverlay.classList.add("complete");

    el.horizontalScanline.style.opacity = "0";
    el.skipButton?.classList.add("hidden");

    if (!bootComplete) bootComplete = true;

    setWillChange(false);
    startPerpetualRaster();
  }

  async function bootSequence() {
    setWillChange(true);

    // ensure target starts hidden right before boot (min flash)
    if (el.target) el.target.style.opacity = "0";

    await sleep(400);

    await phase1_PhosphorWarmup();
    await phase2_AdditiveMerge();
    await phase3_HorizontalExpand();

    if (!reduceMotion) {
      await phase4_InitialRaster();
    } else {
      // reduced motion: no sweeping boot, just enable effects and show content
      el.rasterMask.style.display = "none";
      el.scanlinesOverlay.classList.add("active");
      el.phosphorTexture.classList.add("active");
      el.bootCurtain.style.opacity = "0";
      el.bootOverlay.classList.add("complete");
      el.horizontalScanline.style.opacity = "0";
      el.skipButton?.classList.add("hidden");
      if (el.target) el.target.style.opacity = "1";
    }

    setWillChange(false);
    startPerpetualRaster();
  }

  const cleanup = [];
  instance = {
    _cleanup: cleanup,
    skip: skipIntro,
    destroy() {
      cleanup.forEach(fn => {
        try { fn(); } catch {}
      });

      // restore inline styles
      if (el.target) {
        el.target.style.opacity = restore.targetOpacity;
        el.target.style.willChange = restore.targetWillChange;
      }

      el.root.remove();
      instance = null;
    }
  };

  if (el.skipButton) {
    const onClick = () => skipIntro();
    el.skipButton.addEventListener("click", onClick);
    cleanup.push(() => el.skipButton.removeEventListener("click", onClick));
  }

  window.addEventListener("load", bootSequence, { passive: true });
  cleanup.push(() => window.removeEventListener("load", bootSequence));

  return instance;
}

function resolveTarget(target) {
  if (!target) return null;
  if (typeof target === "string") return document.querySelector(target);
  if (target instanceof Element) return target;
  return null;
}

function ensureCRTStylesheet() {
  const id = "crt-css-link";
  if (document.getElementById(id)) return;

  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = new URL("./crt.css", import.meta.url).toString();
  document.head.appendChild(link);
}

function createCRTDOM({ showSkip, skipText }) {
  const root = document.createElement("div");
  root.className = "crt-root";

  // Boot overlay
  const bootOverlay = div("crt-boot-overlay");
  const bootCurtain = div("crt-boot-curtain");

  const phosphorTriad = div("crt-phosphor-triad");
  phosphorTriad.appendChild(div("crt-phosphor-dot red"));
  phosphorTriad.appendChild(div("crt-phosphor-dot green"));
  phosphorTriad.appendChild(div("crt-phosphor-dot blue"));

  const whiteDot = div("crt-white-dot");
  const horizontalScanline = div("crt-horizontal-scanline");

  bootOverlay.appendChild(bootCurtain);
  bootOverlay.appendChild(phosphorTriad);
  bootOverlay.appendChild(whiteDot);
  bootOverlay.appendChild(horizontalScanline);

  // Raster mask (hidden during boot)
  const rasterMask = div("crt-raster-mask");

  // CRT effects
  const crtEffects = div("crt-effects");
  const scanlinesOverlay = div("crt-scanlines-overlay");
  const phosphorTexture = div("crt-phosphor-texture");
  const vignette = div("crt-vignette");
  crtEffects.appendChild(scanlinesOverlay);
  crtEffects.appendChild(phosphorTexture);
  crtEffects.appendChild(vignette);

  // Perpetual raster beam
  const rasterBeam = div("crt-raster-beam");

  // Skip button
  let skipButton = null;
  if (showSkip) {
    skipButton = document.createElement("button");
    skipButton.className = "crt-skip";
    skipButton.type = "button";
    skipButton.textContent = skipText;
    skipButton.setAttribute("aria-label", "Skip CRT intro");
  }

  root.appendChild(bootOverlay);
  root.appendChild(rasterMask);
  root.appendChild(crtEffects);
  root.appendChild(rasterBeam);
  if (skipButton) root.appendChild(skipButton);

  return {
    root,
    bootOverlay,
    bootCurtain,
    phosphorTriad,
    whiteDot,
    horizontalScanline,
    rasterMask,
    crtEffects,
    scanlinesOverlay,
    phosphorTexture,
    rasterBeam,
    skipButton
  };
}

function div(className) {
  const d = document.createElement("div");
  d.className = className;
  return d;
}
