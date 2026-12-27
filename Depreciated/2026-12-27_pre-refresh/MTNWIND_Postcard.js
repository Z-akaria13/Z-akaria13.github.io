export function renderMtnWindThumb(targetCanvas, seed = Math.random() * 1e9) {
  const ctx = targetCanvas.getContext("2d");
  const width = targetCanvas.width;
  const height = targetCanvas.height;

  // ----- seeded RNG (so each render is coherent, but changes per load) -----
  function mulberry32(a) {
    return function () {
      let t = (a += 0x6D2B79F5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rand = mulberry32(seed >>> 0);

  // --- noise ---
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = (rand() * 255) | 0;

  function lerp(a, b, t) {
    return a + (b - a) * (1 - Math.cos(t * Math.PI)) / 2;
  }
  function noise(x, scale) {
    x = x * scale;
    const i = Math.floor(x);
    const f = x - i;
    const n0 = perm[i & 255] / 255;
    const n1 = perm[(i + 1) & 255] / 255;
    return lerp(n0, n1, f);
  }
  function fractalNoise(x, scale, octaves) {
    let v = 0, amp = 1, freq = 1, max = 0;
    for (let i = 0; i < octaves; i++) {
      v += noise(x, scale * freq) * amp;
      max += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return v / max;
  }

  // --- brush ---
  function brushLine(x1, y1, x2, y2, thickness, opacity) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = dist / 1.5;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      const pressure = 1 - Math.abs(t - 0.5) * 0.4;
      const r = (thickness * pressure * 0.5) * (0.8 + rand() * 0.4);
      if (rand() > 0.95) continue;
      ctx.beginPath();
      ctx.fillStyle = `rgba(30, 35, 40, ${opacity * (0.4 + rand() * 0.6)})`;
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSharpMountain(yBase, amplitude, colorStart, colorEnd, scale, jaggedness) {
    const points = [];
    for (let x = 0; x <= width; x += 4) {
      const n1 = fractalNoise(x, scale, 3);
      const n2 = Math.abs(fractalNoise(x, scale * 3, 4) - 0.5) * 2;
      const combined = n1 - (n2 * jaggedness);
      const y = yBase - (combined * amplitude);
      points.push({ x, y });
    }

    ctx.beginPath();
    ctx.moveTo(0, height);
    points.forEach(p => ctx.lineTo(p.x, p.y));
    ctx.lineTo(width, height);

    const grad = ctx.createLinearGradient(0, yBase - amplitude, 0, yBase + 150);
    grad.addColorStop(0, colorStart);
    grad.addColorStop(0.6, colorEnd);
    grad.addColorStop(1, "rgba(243, 241, 232, 0)");
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.globalCompositeOperation = "multiply";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      points.forEach((p, idx) => {
        const xJitter = (rand() - 0.5) * 4;
        const yJitter = (rand() - 0.5) * 6;
        const wave = Math.sin(idx * 0.1 + i) * 2;
        if (idx === 0) ctx.moveTo(p.x + xJitter, p.y + yJitter + wave);
        else ctx.lineTo(p.x + xJitter, p.y + yJitter + wave);
      });
      ctx.strokeStyle = colorStart.replace(/[\d.]+\)$/g, "0.15)");
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function drawOrganicForeground() {
    const edgePoints = [];
    const startX = width * 0.1;
    const endX = width + 50;

    for (let i = 0; i <= 200; i++) {
      const t = i / 200;
      const x = startX + (endX - startX) * t;
      const slopeY = height - (t * (height * 0.7));
      const n = fractalNoise(x, 0.015, 4) * 60;
      const y = slopeY + n;
      if (x < width) edgePoints.push({ x, y });
    }

    ctx.beginPath();
    ctx.moveTo(width, height);
    ctx.lineTo(startX, height);
    edgePoints.forEach(p => ctx.lineTo(p.x, p.y));
    ctx.lineTo(width, 0);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, "#1a1d21");
    grad.addColorStop(1, "#2F353B");
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = "rgba(20, 25, 30, 0.15)";
    ctx.lineWidth = 1;
    for (let l = 0; l < 8; l++) {
      ctx.beginPath();
      edgePoints.forEach((p, idx) => {
        const ox = (rand() - 0.5) * 8;
        const oy = (rand() - 0.5) * 12;
        const wave = Math.sin(idx * 0.05 + l) * 5;
        if (idx === 0) ctx.moveTo(p.x + ox, p.y + oy + wave);
        else ctx.lineTo(p.x + ox, p.y + oy + wave);
      });
      ctx.stroke();
    }

    // interior scratches
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 220; i++) {
      const rx = width * 0.1 + rand() * width;
      const ry = height * 0.2 + rand() * height;
      if (rand() > 0.5) brushLine(rx, ry, rx, ry + 12 + rand() * 18, 2, 0.09);
    }
    ctx.restore();

    return edgePoints;
  }

  function drawHybridTree(x, y, size, angle, widthArg) {
    function branch(x, y, len, angle, wid) {
      if (len < 5) return;

      const endX = x + Math.cos(angle) * len;
      const endY = y + Math.sin(angle) * len;

      const midX = (x + endX) / 2 + (rand() - 0.5) * len * 0.4;
      const midY = (y + endY) / 2 + (rand() - 0.5) * len * 0.4;

      brushLine(x, y, midX, midY, wid, 0.95);
      brushLine(midX, midY, endX, endY, wid, 0.95);

      if (rand() > 0.25) branch(endX, endY, len * 0.75, angle - 0.5 - rand() * 0.2 - 0.1, wid * 0.7);
      if (rand() > 0.25) branch(endX, endY, len * 0.75, angle + 0.5 + rand() * 0.2 - 0.1, wid * 0.7);

      if (len < 20) {
        for (let k = 0; k < 6; k++) {
          const lx = endX + (rand() - 0.5) * 30;
          const ly = endY + (rand() - 0.5) * 25;
          brushLine(lx, ly, lx + 4, ly + 3, 1.5, 0.6);
        }
      }
    }
    branch(x, y, size, angle, widthArg);
  }

  function addGrain() {
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const grain = (rand() - 0.5) * 12;
      data[i] += grain;
      data[i + 1] += grain;
      data[i + 2] += grain;
    }
    ctx.putImageData(imageData, 0, 0);
  }

  // ----- paint -----
  ctx.fillStyle = "#F3F1E8";
  ctx.fillRect(0, 0, width, height);

  // mist
  for (let i = 0; i < 12; i++) {
    const x = rand() * width;
    const y = rand() * (height / 2);
    const r = 60 + rand() * 140;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(200, 210, 230, 0.08)");
    g.addColorStop(1, "rgba(200, 210, 230, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  drawSharpMountain(height * 0.36, height * 0.20, "rgba(164, 178, 200, 0.7)", "rgba(164, 178, 200, 0.1)", 0.005, 0.9);
  drawSharpMountain(height * 0.55, height * 0.22, "rgba(110, 130, 160, 0.8)", "rgba(110, 130, 160, 0.15)", 0.007, 0.7);

  const cliffEdge = drawOrganicForeground();

  const p1 = cliffEdge[Math.floor(cliffEdge.length * 0.9)];
  if (p1) drawHybridTree(p1.x, p1.y, height * 0.12, -Math.PI / 2 + 0.2, 6);

  const p2 = cliffEdge[Math.floor(cliffEdge.length * 0.65)];
  if (p2) drawHybridTree(p2.x, p2.y, height * 0.11, -Math.PI / 2, 5);

  addGrain();
}
