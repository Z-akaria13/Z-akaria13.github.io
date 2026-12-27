(() => {
  let perpetualStarted = false;

  function startPerpetualRaster() {
    if (perpetualStarted) return;
    perpetualStarted = true;

    const rasterBeam = document.querySelector('.raster-beam');
    if (!rasterBeam) return;

    rasterBeam.classList.add('active');

    const driftDuration = 26000; // ms for one full cycle

    let H = window.innerHeight;
    let trailH =
      parseFloat(getComputedStyle(rasterBeam).getPropertyValue('--trail-h')) || 160;

    let period = H * 1.1 + trailH;

    // position of the bright leading edge (bottom of the beam slab)
    let yEdge = H * 0.5;
    let last = performance.now();

    window.addEventListener('resize', () => {
      H = window.innerHeight;
      trailH =
        parseFloat(getComputedStyle(rasterBeam).getPropertyValue('--trail-h')) || 160;
      period = H + trailH;
      yEdge = ((yEdge % period) + period) % period;
    }, { passive: true });

    function frame(now) {
      const dt = now - last;
      last = now;

      if (document.hidden) return requestAnimationFrame(frame);

      const speed = period / driftDuration; // px per ms

      yEdge -= speed * dt;
      yEdge = ((yEdge % period) + period) % period;

      const yTop = yEdge - trailH;

      const lensY = Math.sin(now * 0.0007) * 10;
      const wobbleX = Math.sin(now * 0.0011) * 1.2;
      const shimmer = Math.sin(now * 0.028) * 0.25;

      rasterBeam.style.transform =
        `translate3d(${wobbleX}px, ${Math.round(yTop) + lensY + shimmer}px, 0)`;

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }

  // expose for boot.js
  window.startPerpetualRaster = startPerpetualRaster;
})();
