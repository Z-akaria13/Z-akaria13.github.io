// Watercolour landscape painter, shared by the boid sim and the portfolio thumbnail.
//
// Nothing here paints an opaque colour. Each wash lays down a pigment *density*,
// and light is absorbed through it (Beer-Lambert), so overlapping washes darken
// each other the way real glazes do. The watercolour look comes from four things:
//   - pooled pigment along wet edges, broken up so edges get lost and found
//   - uneven density inside a wash
//   - granulation: pigment settling into the valleys of the paper grain
//   - washes that thin out to bare paper, which reads as mist
//
// Everything is seeded: the same seed and size always give the same picture.

const TAU = Math.PI * 2;
const TILE = 512;
const WRAP = TILE - 1;
const LUT_SIZE = 2048;
const LUT_SCALE = 384; // density steps per unit

const PAPER = [243, 241, 232];

// Colour of the light that survives one unit of pigment.
const PIGMENT = {
  sky:    pigment(0.80, 0.86, 0.93, 0.5),
  glow:   pigment(0.97, 0.86, 0.74, 0.3),
  sun:    pigment(0.79, 0.25, 0.22, 0.35),
  haze:   pigment(0.60, 0.69, 0.80, 0.7),
  indigo: pigment(0.39, 0.49, 0.63, 0.75),
  violet: pigment(0.47, 0.47, 0.60, 0.7),
  slate:  pigment(0.30, 0.36, 0.42, 0.6),
  dusk:   pigment(0.28, 0.36, 0.46, 0.6),
  ink:    pigment(0.31, 0.33, 0.36, 0.45),
  pine:   pigment(0.30, 0.40, 0.38, 0.4),
  pineWash: pigment(0.52, 0.64, 0.62, 0.8)
};

function pigment(r, g, b, grain) {
  const lut = new Float32Array(LUT_SIZE * 3);
  const k = [-Math.log(r), -Math.log(g), -Math.log(b)];
  for (let i = 0; i < LUT_SIZE; i++) {
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = Math.exp(-k[c] * i / LUT_SCALE);
  }
  return { lut, grain };
}

// ---------- maths ----------

export function mulberry32(a) {
  return () => {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mix = (a, b, t) => a + (b - a) * t;
function smoothstep(a, b, v) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// Seamless gradient-noise texture, normalised to roughly 0..1 around 0.5.
function noiseTile(rand, cells, octaves, gain) {
  const out = new Float32Array(TILE * TILE);
  let amp = 1;
  for (let o = 0; o < octaves; o++, amp *= gain) {
    const n = cells << o;
    const gx = new Float32Array(n * n);
    const gy = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const a = rand() * TAU;
      gx[i] = Math.cos(a);
      gy[i] = Math.sin(a);
    }
    for (let y = 0; y < TILE; y++) {
      const fy = (y * n) / TILE;
      const y0 = fy | 0;
      const ty = fy - y0;
      const sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
      const r0 = y0 * n;
      const r1 = ((y0 + 1) % n) * n;
      for (let x = 0; x < TILE; x++) {
        const fx = (x * n) / TILE;
        const x0 = fx | 0;
        const x1 = (x0 + 1) % n;
        const tx = fx - x0;
        const sx = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
        const a = gx[r0 + x0] * tx + gy[r0 + x0] * ty;
        const b = gx[r0 + x1] * (tx - 1) + gy[r0 + x1] * ty;
        const c = gx[r1 + x0] * tx + gy[r1 + x0] * (ty - 1);
        const d = gx[r1 + x1] * (tx - 1) + gy[r1 + x1] * (ty - 1);
        const top = a + (b - a) * sx;
        out[y * TILE + x] += (top + (c + (d - c) * sx - top) * sy) * amp;
      }
    }
  }
  let sq = 0;
  for (let i = 0; i < out.length; i++) sq += out[i] * out[i];
  const k = 0.21 / Math.sqrt(sq / out.length);
  for (let i = 0; i < out.length; i++) out[i] = clamp(0.5 + out[i] * k, 0, 1);
  return out;
}

function sample(tile, x, y) {
  const xf = Math.floor(x);
  const yf = Math.floor(y);
  const tx = x - xf;
  const ty = y - yf;
  const x0 = xf & WRAP;
  const x1 = (xf + 1) & WRAP;
  const r0 = (yf & WRAP) * TILE;
  const r1 = ((yf + 1) & WRAP) * TILE;
  const a = tile[r0 + x0];
  const b = tile[r1 + x0];
  const top = a + (tile[r0 + x1] - a) * tx;
  return top + (b + (tile[r1 + x1] - b) * tx - top) * ty;
}

// 1D noise. `angular` keeps the creases, which is what makes rock look like rock.
function noise1D(rand) {
  const v = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) v[i] = rand();
  return (x, angular) => {
    const i = Math.floor(x);
    const t = x - i;
    const a = v[i & 1023];
    return a + (v[(i + 1) & 1023] - a) * (angular ? t : t * t * (3 - 2 * t));
  };
}

function boxBlur1D(src, radius) {
  const n = src.length;
  const out = new Float32Array(n);
  const r = Math.max(1, Math.round(radius));
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += src[clamp(i, 0, n - 1)];
  for (let i = 0; i < n; i++) {
    out[i] = sum / (2 * r + 1);
    sum += src[Math.min(n - 1, i + r + 1)] - src[Math.max(0, i - r)];
  }
  return out;
}

function newCanvas(w, h) {
  if (typeof document === "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

// ---------- the painter ----------

// A generator, so that without worker support the page can still breathe between
// washes.
function* paint({ width, height, seed, pixelRatio }) {
  const rand = mulberry32(seed >>> 0);
  const S = pixelRatio;
  const w = Math.round(width * S);
  const h = Math.round(height * S);
  const U = Math.min(height, width * 0.9); // composition unit, keeps portrait screens sane

  const cloud = noiseTile(rand, 4, 5, 0.5);   // soft, large variation
  const rock = noiseTile(rand, 8, 5, 0.55);   // facets and rough edges
  const grain = noiseTile(rand, 112, 2, 0.8); // cold-press paper surface
  const n1 = noise1D(rand);
  yield;

  const rgb = new Float32Array(w * h * 3);
  const paper = new Float32Array(w * h); // brightness of the bare sheet
  const cover = new Uint8Array(w * h); // foreground terrain, hides birds behind it

  // -- paper --
  for (let y = 0, i = 0; y < h; y++) {
    const gy = ((y / S) & WRAP) * TILE;
    const gy2 = (((y / S) + 1) & WRAP) * TILE;
    for (let x = 0; x < w; x++, i += 3) {
      const gx = (x / S) & WRAP;
      // light raking across the grain from the upper left
      const relief = grain[gy + gx] - grain[gy2 + ((gx + 1) & WRAP)];
      const tone = 0.985 + relief * 0.05;
      paper[y * w + x] = tone;
      rgb[i] = PAPER[0] * tone;
      rgb[i + 1] = PAPER[1] * tone;
      rgb[i + 2] = PAPER[2] * tone;
    }
  }

  function deposit(p, x, y, density) {
    if (density <= 0.002) return;
    const g = grain[((y / S) & WRAP) * TILE + ((x / S) & WRAP)];
    const q = clamp((density * (1 + p.grain * (0.5 - g) * 0.8) * LUT_SCALE) | 0, 0, LUT_SIZE - 1) * 3;
    const i = (y * w + x) * 3;
    rgb[i] *= p.lut[q];
    rgb[i + 1] *= p.lut[q + 1];
    rgb[i + 2] *= p.lut[q + 2];
  }

  // -- sky: a barely-there wet wash, warmer around the sun --
  const sun = { x: width * 0.75, y: height * 0.2, r: Math.min(width, height) * 0.05 };
  const blooms = Array.from({ length: 5 }, () => ({
    x: rand() * width,
    y: height * (0.05 + rand() * 0.45),
    r: U * (0.07 + rand() * 0.13),
    k: 0.10 + rand() * 0.14
  }));
  for (let y = 0; y < h; y++) {
    const cy = y / S;
    const top = 1 - cy / (height * 0.72);
    for (let x = 0; x < w; x++) {
      const cx = x / S;
      const c = sample(cloud, cx * 0.42, cy * 0.85);
      const sx = (cx - sun.x) / (U * 0.42);
      const sy = (cy - sun.y) / (U * 0.30);
      const warm = Math.exp(-(sx * sx + sy * sy));
      let d = Math.max(0, top) * smoothstep(0.38, 0.9, c) * 0.62 * (1 - warm * 0.85) + 0.04;
      for (const b of blooms) {
        const dx = cx - b.x;
        const dy = (cy - b.y) * 1.5;
        if (Math.abs(dx) > b.r * 1.7 || Math.abs(dy) > b.r * 1.7) continue;
        // a backrun: water pushes pigment out until it dries as a crinkled rim
        const e = Math.sqrt(dx * dx + dy * dy) / b.r - 1 + (sample(rock, cx * 1.1, cy * 1.1) - 0.5) * 0.7;
        d += b.k * (e < 0 ? Math.exp(e * 9) - 0.35 * smoothstep(0, -0.6, e) : Math.exp(-e * 38));
      }
      deposit(PIGMENT.sky, x, y, d);
      deposit(PIGMENT.glow, x, y, warm * (0.25 + c * 0.6));
    }
  }
  yield;

  // -- sun --
  {
    const R = sun.r * 1.25;
    for (let y = Math.max(0, ((sun.y - R) * S) | 0); y < Math.min(h, (sun.y + R) * S); y++) {
      for (let x = Math.max(0, ((sun.x - R) * S) | 0); x < Math.min(w, (sun.x + R) * S); x++) {
        const cx = x / S;
        const cy = y / S;
        const wob = (sample(rock, cx * 1.3, cy * 1.3) - 0.5) * sun.r * 0.06;
        const d = sun.r - Math.hypot(cx - sun.x, cy - sun.y) + wob;
        const m = smoothstep(-0.6, 0.9, d);
        if (m <= 0) continue;
        const v = sample(cloud, cx * 2.2 + 90, cy * 2.2);
        deposit(PIGMENT.sun, x, y, m * (0.62 + v * 0.62 + 0.35 / (1 + (d / 2.2) ** 2)));
      }
    }
  }

  // Mountain silhouette: a few asymmetric peaks, then angular detail that gets
  // rougher with altitude. Returns the edge plus a smoothed slope for the spurs.
  function silhouette({ base, tall, count, spread, rough, foot = 0.12 }) {
    const peaks = Array.from({ length: count }, (_, i) => ({
      x: ((i + 0.5 + (rand() - 0.5) * 0.85) / count) * width * 1.1 - width * 0.05,
      h: tall * (0.42 + 0.58 * rand()),
      l: 0.65 + rand() * 0.8,
      r: 0.65 + rand() * 0.8
    }));
    const off = rand() * 500;
    const soft = new Float32Array(w);
    const edge = new Float32Array(w);
    for (let x = 0; x < w; x++) {
      const cx = x / S;
      const bend = (n1(off + cx / (tall * 0.55)) - 0.5) * tall * 0.35;
      let sum = 0;
      for (const p of peaks) {
        const dx = cx + bend - p.x;
        const t = Math.abs(dx) / (p.h * spread * (dx < 0 ? p.l : p.r));
        if (t < 1) sum += (p.h * Math.pow(1 - t, 1.45)) ** 4;
      }
      const body = Math.sqrt(Math.sqrt(sum));
      const roll = n1(off + 40 + cx / (tall * 1.3)) * tall * foot;
      let crag = 0;
      let amp = 0.5;
      let len = tall * 0.30;
      for (let o = 0; o < 5; o++, amp *= 0.52, len *= 0.47) {
        crag += (n1(off + 80 + o * 31 + cx / len, true) - 0.5) * amp;
      }
      soft[x] = base - body - roll;
      edge[x] = soft[x] - crag * tall * rough * (0.25 + 0.75 * body / tall);
    }
    return { edge, slope: slopeOf(soft, tall * 0.18) };
  }

  function slopeOf(line, radius) {
    const s = boxBlur1D(line, radius * S);
    const d = new Float32Array(w);
    for (let x = 0; x < w; x++) {
      d[x] = clamp((s[Math.min(w - 1, x + 1)] - s[Math.max(0, x - 1)]) * S * 0.5, -1.4, 1.4);
    }
    return boxBlur1D(d, radius * S);
  }

  // One wash of terrain below a silhouette.
  function* terrain({ edge, slope }, o) {
    const { pigments: [pa, pb], density, floor = 0, mist, facet, scale, rim, wobble, soft, solid } = o;
    const ox = rand() * TILE;
    const oy = rand() * TILE;
    let y0 = h;
    for (let x = 0; x < w; x++) y0 = Math.min(y0, edge[x] * S);
    y0 = Math.max(0, Math.floor(y0 - (wobble + soft + 2) * S));
    const f = 1 / scale;

    for (let y = y0; y < h; y++) {
      const cy = y / S;
      if ((y - y0) % 400 === 399) yield;
      for (let x = 0; x < w; x++) {
        const raw = cy - edge[x];
        if (raw < -wobble - soft) continue;
        const cx = x / S;
        const rough = sample(rock, cx * 0.9 + ox, cy * 0.9 + oy);
        const d = raw + (rough - 0.5) * wobble * 2;
        const m = smoothstep(-soft, soft, d);
        if (m <= 0) continue;
        // Reserve the paper first, or hills behind would ghost through. Distant
        // washes keep a little of what is under them.
        const i = y * w + x;
        const reserve = solid ? m : m * 0.88;
        for (let c = 0; c < 3; c++) rgb[i * 3 + c] = mix(rgb[i * 3 + c], PAPER[c] * paper[i], reserve);
        if (solid) cover[i] = Math.max(cover[i], m * 255);

        const v = sample(cloud, cx * 0.55 + oy, cy * 0.8 + ox);
        const lost = sample(cloud, cx * 0.9 + ox, oy);
        const drift = d + (v - 0.5) * mist * 1.1;
        const fade = floor + (1 - floor) * (1 - smoothstep(mist * 0.12, mist, drift));
        if (fade <= 0.003) continue;

        // Spurs run downhill away from each peak. Comparing the noise on either
        // side gives the shadowed face, laid in as a crisp second glaze.
        const u = (cx - (slope[x] * d) / (1 + Math.abs(d) * f * 0.5)) * f;
        const q = d * f * 0.55;
        const face = sample(rock, u * 48 + 5 + ox, q * 48 + oy) - sample(rock, u * 48 - 5 + ox, q * 48 + oy);
        const glaze = smoothstep(0.01, 0.05, face) * (0.5 + v * 0.7)
                    + smoothstep(0.13, 0.17, face) * 0.6;

        const pool = rim / (1 + (d / 2.4) ** 2) * smoothstep(0.32, 0.62, lost);
        const body = density * fade * (0.55 + v * 0.85);
        const total = m * (body + density * facet * glaze * fade * smoothstep(0, scale * 0.12, d + 2) + pool * density);
        const tint = smoothstep(0.35, 0.7, sample(cloud, cx * 0.31 + 200, cy * 0.5 + oy));
        deposit(pa, x, y, total * (1 - tint));
        deposit(pb, x, y, total * tint);
      }
    }
  }

  yield* terrain(silhouette({ base: height * 0.60, tall: U * 0.25, count: 5, spread: 1.5, rough: 0.34 }), {
    pigments: [PIGMENT.haze, PIGMENT.sky], density: 0.72, mist: U * 0.27, facet: 0.30, scale: U * 0.13, rim: 0.35, wobble: 2.2, soft: 1.6
  });
  yield;
  yield* terrain(silhouette({ base: height * 0.71, tall: U * 0.27, count: 6, spread: 1.2, rough: 0.42 }), {
    pigments: [PIGMENT.indigo, PIGMENT.haze], density: 0.82, mist: U * 0.30, facet: 0.42, scale: U * 0.12, rim: 0.55, wobble: 1.8, soft: 0.9
  });
  yield;
  const near = silhouette({ base: height * 0.79, tall: U * 0.14, count: 5, spread: 2.1, rough: 0.30, foot: 0.4 });
  yield* terrain(near, {
    pigments: [PIGMENT.violet, PIGMENT.indigo], density: 1.0, mist: U * 0.20, facet: 0.38, scale: U * 0.10, rim: 0.5, wobble: 1.6, soft: 0.8
  });
  yield;

  // ---------- trees ----------

  const makeLayer = () => {
    const ctx = newCanvas(w, h).getContext("2d", { willReadFrequently: true });
    ctx.scale(S, S);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    return ctx;
  };
  // Drawn as alpha = pigment density, then soaked into the paper by soak().
  const layers = { limbs: makeLayer(), needles: makeLayer(), wash: makeLayer() };
  let bounds = null;
  const touch = (x, y, r) => {
    bounds ??= { x0: x, y0: y, x1: x, y1: y };
    bounds.x0 = Math.min(bounds.x0, x - r);
    bounds.y0 = Math.min(bounds.y0, y - r);
    bounds.x1 = Math.max(bounds.x1, x + r);
    bounds.y1 = Math.max(bounds.y1, y + r);
  };

  // A tapered limb. pts: [{ x, y, w }]
  function limb(pts, alpha) {
    const ctx = layers.limbs;
    const L = [];
    const R = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = -(b.y - a.y) / len;
      const ny = (b.x - a.x) / len;
      const l = p.w * 0.5 * (0.86 + rand() * 0.28);
      const r = p.w * 0.5 * (0.86 + rand() * 0.28);
      L.push([p.x + nx * l, p.y + ny * l]);
      R.push([p.x - nx * r, p.y - ny * r]);
      touch(p.x, p.y, p.w + 4);
    });
    const line = [...L, ...R.reverse()];
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    line.forEach((p, i) => {
      const q = line[(i + 1) % line.length];
      const mx = (p[0] + q[0]) / 2;
      const my = (p[1] + q[1]) / 2;
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.quadraticCurveTo(p[0], p[1], mx, my);
    });
    ctx.closePath();
    ctx.fill();
  }

  // Dry-brush bark: lift paint off the sunlit (right) side in broken strokes.
  function bark(pts, strength) {
    const ctx = layers.limbs;
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    for (let i = 1; i < pts.length - 2; i++) {
      const p = pts[i];
      if (p.w < 3) break;
      const q = pts[i + 1];
      const n = Math.round(p.w * 0.9);
      for (let k = 0; k < n; k++) {
        if (rand() < 0.3) continue;
        const s = (rand() * 0.95 - 0.35) * p.w * 0.5;
        ctx.globalAlpha = strength * (0.25 + 0.75 * smoothstep(-0.2, 0.5, s / p.w)) * (0.4 + rand() * 0.6);
        ctx.lineWidth = 0.5 + rand() * p.w * 0.055;
        ctx.beginPath();
        ctx.moveTo(p.x + s, p.y + (rand() - 0.5) * 4);
        ctx.quadraticCurveTo((p.x + q.x) / 2 + s + (rand() - 0.5) * 3, (p.y + q.y) / 2, q.x + s * 0.92, q.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // One cloud-shaped shelf of needles: fans of strokes over a pale wash.
  function foliage(cx, cy, rx, ry, needle, wind, alpha) {
    const { needles, wash } = layers;
    touch(cx, cy, rx + needle * 3);

    wash.globalAlpha = 0.42 * alpha;
    for (let i = 0; i < 4; i++) {
      wash.beginPath();
      wash.ellipse(
        cx + (rand() - 0.5) * rx * 1.1 + needle * 0.2, cy - ry * (0.1 + rand() * 0.45),
        rx * (0.45 + rand() * 0.3), ry * (0.6 + rand() * 0.45), (rand() - 0.5) * 0.25, 0, TAU
      );
      wash.fill();
    }

    const fans = Math.max(4, Math.round((rx * ry) / (needle * needle) * 1.5));
    for (let i = 0; i < fans; i++) {
      const u = (rand() + rand()) - 1;
      const up = rand();
      const x = cx + u * rx;
      const y = cy - up * ry * Math.sqrt(1 - u * u) + ry * 0.2;
      const aim = -Math.PI / 2 + u * 0.85 + wind * 0.35;
      const count = 6 + Math.floor(rand() * 5);
      needles.globalAlpha = alpha * (0.85 - up * 0.45) * (0.7 + rand() * 0.3);
      needles.lineWidth = Math.max(0.45, needle * 0.095);
      needles.beginPath();
      for (let k = 0; k < count; k++) {
        const a = aim + ((k + 0.5) / count - 0.5) * 2.5 + (rand() - 0.5) * 0.25;
        const l = needle * (0.65 + rand() * 0.5);
        needles.moveTo(x, y);
        needles.quadraticCurveTo(
          x + Math.cos(a) * l * 0.55, y + Math.sin(a) * l * 0.55,
          x + Math.cos(a) * l + wind * l * 0.18, y + Math.sin(a) * l + l * 0.06
        );
      }
      needles.stroke();
    }
  }

  // A wind-shaped pine: crooked S trunk, limbs reaching level, needles in shelves.
  function pine(x, y, size, { ground, lean = 0, wind = 0.5, alpha = 1, bend = 0.4 }) {
    const steps = 24;
    const step = size / steps;
    const thick = size * 0.085;
    const needle = clamp(size * 0.036, 2.6, 13);
    const phase = rand() * 1.2 - 0.6;
    const crook = Array.from({ length: 4 }, () => ({ at: 3 + rand() * (steps - 6), by: (rand() - 0.5) * 0.75 }));

    const trunk = [];
    let tx = x;
    let ty = y + size * 0.03;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      trunk.push({ x: tx, y: ty, w: thick * (Math.pow(1 - t, 0.85) * 0.92 + 0.08 + 0.75 * Math.exp(-t * 15)) });
      let a = -Math.PI / 2 + lean * (1 - t * 0.9) + bend * Math.sin(t * TAU * 0.85 + phase) + wind * 0.45 * t * t;
      for (const c of crook) a += c.by * Math.exp(-(((i - c.at) / 1.3) ** 2));
      tx += Math.cos(a) * step;
      ty += Math.sin(a) * step;
    }

    // roots gripping the rock
    for (const s of [-1, -0.45, 0.5, 1]) {
      const len = thick * (1.3 + rand() * 1.1);
      const pts = [];
      for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        const rx = x + s * len * t;
        pts.push({ x: rx, y: mix(y, lineAt(ground, rx) + thick * 0.25, Math.min(1, t * 1.6)), w: thick * 0.55 * (1 - t) + 0.5 });
      }
      limb(pts, 0.85 * alpha);
    }

    const pads = [];
    const arms = 7 + Math.floor(rand() * 3);
    let side = rand() < 0.5 ? 1 : -1;
    for (let b = 0; b < arms; b++, side = -side) {
      const t = mix(0.34, 0.95, b / (arms - 1)) + (rand() - 0.5) * 0.05;
      const from = trunk[clamp(Math.round(t * steps), 0, steps)];
      const lee = side * Math.sign(wind || 1) > 0 ? 1.15 : 0.72; // longer downwind
      const len = size * mix(0.50, 0.15, Math.pow(t, 1.4)) * lee * (0.8 + rand() * 0.4);
      const pts = [];
      let px = from.x;
      let py = from.y;
      const n = 11;
      const rise = 0.55 + rand() * 0.35;
      for (let i = 0; i <= n; i++) {
        const s = i / n;
        pts.push({ x: px, y: py, w: Math.max(0.6, from.w * 0.52 * Math.pow(1 - s, 0.8) + 0.4) });
        const a = -rise * (1 - s) ** 2 + 0.22 * Math.sin(s * Math.PI) - 0.28 * s * s + (rand() - 0.5) * 0.55;
        px += side * Math.cos(a) * (len / n);
        py += Math.sin(a) * (len / n);
      }
      limb(pts, 0.9 * alpha);

      const shelves = Math.max(2, Math.round(len / (size * 0.11)));
      for (let k = 0; k < shelves; k++) {
        const at = pts[clamp(Math.round(mix(0.42, 1, k / Math.max(1, shelves - 1)) * n), 0, n)];
        const rx = size * (0.075 + rand() * 0.05) * mix(1, 0.75, t);
        const hx = at.x + side * (rand() - 0.3) * rx * 0.5;
        const hy = at.y - size * (0.012 + rand() * 0.035);
        limb([{ x: at.x - side * 3, y: at.y, w: at.w }, { x: (at.x + hx) / 2, y: (at.y + hy) / 2 + 1, w: at.w * 0.7 }, { x: hx, y: hy, w: 0.7 }], 0.85 * alpha);
        pads.push([hx, hy, rx, rx * (0.30 + rand() * 0.10)]);
      }
    }
    const tip = trunk[steps];
    pads.push([tip.x, tip.y, size * 0.10, size * 0.042], [tip.x + size * 0.03, tip.y - size * 0.035, size * 0.065, size * 0.034]);

    limb(trunk, 0.95 * alpha);
    bark(trunk, 0.75);
    for (const [px, py, rx, ry] of pads) foliage(px, py, rx, ry, needle, wind, alpha);
  }

  // Soak a drawn layer into the paper with feathered, slightly bled edges.
  function soak(ctx, p, gain, bleed, pool) {
    const x0 = Math.max(0, Math.floor(bounds.x0 * S) - 4);
    const y0 = Math.max(0, Math.floor(bounds.y0 * S) - 4);
    const bw = Math.min(w, Math.ceil(bounds.x1 * S) + 4) - x0;
    const bh = Math.min(h, Math.ceil(bounds.y1 * S) + 4) - y0;
    if (bw <= 0 || bh <= 0) return;
    const px = ctx.getImageData(x0, y0, bw, bh).data;
    const amt = bleed * S * 2;
    const reach = Math.max(1, Math.round(2.5 * S));
    const at = (x, y) => (x < 0 || y < 0 || x >= bw || y >= bh ? 0 : px[(y * bw + x) * 4 + 3]);
    for (let y = 0; y < bh; y++) {
      const cy = (y + y0) / S;
      for (let x = 0; x < bw; x++) {
        const cx = (x + x0) / S;
        const r = sample(rock, cx * 2.6, cy * 2.6);
        const r2 = sample(rock, cy * 2.6 + 77, cx * 2.6);
        const sx = Math.round(x + (r - 0.5) * amt);
        const sy = Math.round(y + (r2 - 0.5) * amt);
        const m = at(sx, sy) / 255;
        if (m === 0) continue;
        let d = m * gain * (0.7 + sample(cloud, cx * 1.7, cy * 1.7) * 0.6);
        if (pool) {
          const around = (at(sx - reach, sy) + at(sx + reach, sy) + at(sx, sy - reach) + at(sx, sy + reach)) / 1020;
          d += Math.max(0, m - around) * pool;
        }
        deposit(p, x + x0, y + y0, d);
      }
    }
  }

  function soakTrees(strength) {
    if (!bounds) return;
    soak(layers.wash, PIGMENT.pineWash, 1.5 * strength, 3, 1.1);
    soak(layers.limbs, PIGMENT.ink, 2.0 * strength, 0.8, 0);
    soak(layers.needles, PIGMENT.pine, 2.1 * strength, 0.5, 0);
    for (const ctx of Object.values(layers)) ctx.clearRect(0, 0, width, height);
    bounds = null;
  }

  const lineAt = (line, cx) => line[clamp(Math.round(cx * S), 0, w - 1)];

  // Far-off pines on the nearest hills, little more than dabs of a loaded brush.
  for (let g = 0; g < 4; g++) {
    const gx = width * (0.36 + 0.18 * g + (rand() - 0.5) * 0.12);
    const n = 3 + Math.floor(rand() * 5);
    for (let i = 0; i < n; i++) {
      const x = gx + (rand() - 0.5) * U * 0.10;
      const s = U * (0.014 + rand() * 0.018);
      const y = lineAt(near.edge, x) + s * 0.22;
      const ctx = layers.needles;
      touch(x, y - s / 2, s);
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = Math.max(1, s * 0.09);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + s * 0.08, y - s);
      ctx.stroke();
      for (let k = 0; k < 5; k++) {
        const t = k / 5;
        const half = s * 0.30 * (1 - t * 0.8) * (0.7 + rand() * 0.6);
        ctx.lineWidth = s * 0.13;
        ctx.beginPath();
        ctx.moveTo(x - half, y - s * (0.28 + t * 0.7) + 1);
        ctx.quadraticCurveTo(x, y - s * (0.36 + t * 0.7), x + half * 1.15, y - s * (0.27 + t * 0.7) + 1);
        ctx.stroke();
      }
    }
  }
  soakTrees(0.62);
  yield;

  const behind = rgb.slice(); // everything from here on sits in front of the birds

  // -- foreground ridge --
  const ridgeEdge = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const cx = x / S;
    let n = 0;
    let amp = 0.52;
    let len = U * 0.25;
    for (let o = 0; o < 6; o++, amp *= 0.5, len *= 0.5) n += n1(700 + o * 53 + cx / len, o > 2) * amp;
    ridgeEdge[x] = height * 0.85 - (cx / width) * height * 0.10 + n * U * 0.075;
  }
  yield* terrain({ edge: ridgeEdge, slope: slopeOf(ridgeEdge, U * 0.05) }, {
    pigments: [PIGMENT.slate, PIGMENT.dusk], density: 1.6, floor: 0.45, mist: U * 0.34, facet: 0.22, scale: U * 0.20, rim: 0.25, wobble: 1.8, soft: 0.8, solid: true
  });
  yield;

  const stand = [[0.80, 0.215, -0.10], [0.745, 0.13, 0.08], [0.865, 0.155, 0.12], [0.905, 0.10, 0]];
  for (const [fx, size, lean] of stand) {
    const x = width * (fx + (rand() - 0.5) * 0.025);
    pine(x, lineAt(ridgeEdge, x), U * size * (0.88 + rand() * 0.24), { ground: ridgeEdge, lean, wind: 0.45, alpha: 0.9, bend: 0.28 });
  }
  soakTrees(0.92);
  yield;

  // -- foreground cliff: stepped rock falling away to the right --
  const cliffEnd = width * 0.45;
  const cliffTop = height * 0.5;
  const cliffEdge = new Float32Array(w).fill(height + 200);
  for (let x = 0; x < w; x++) {
    const cx = x / S;
    const t = cx / cliffEnd;
    if (t > 1.05) break;
    const eased = (1 - Math.cos(Math.min(1, t) * Math.PI)) / 2;
    let y = mix(cliffTop, height + 100, mix(t, eased, 0.55));
    // ledges: hold level for a while, then drop
    const ledge = U * 0.075;
    const k = y / ledge + n1(900 + cx / (U * 0.12)) * 0.5;
    const fr = k - Math.floor(k);
    y += (smoothstep(0.35, 0.95, fr) - fr) * ledge * 0.75;
    let amp = 0.5;
    let len = U * 0.08;
    for (let o = 0; o < 5; o++, amp *= 0.5, len *= 0.45) y += (n1(960 + o * 17 + cx / len, true) - 0.5) * amp * U * 0.05;
    cliffEdge[x] = y;
  }
  yield* terrain({ edge: cliffEdge, slope: slopeOf(cliffEdge, U * 0.04) }, {
    pigments: [PIGMENT.ink, PIGMENT.slate], density: 1.9, floor: 0.75, mist: U * 0.42, facet: 0.60, scale: U * 0.15, rim: 0.4, wobble: 2.4, soft: 0.7, solid: true
  });
  yield;

  // moss dots and grass along the rock edge
  {
    const ctx = layers.needles;
    for (let cx = 0; cx < cliffEnd; cx += U * 0.006) {
      const y = lineAt(cliffEdge, cx);
      if (y > height || n1(1500 + cx / (U * 0.05)) < 0.45) continue;
      touch(cx, y, U * 0.03);
      ctx.globalAlpha = 0.55 + rand() * 0.4;
      if (rand() < 0.55) {
        ctx.beginPath();
        ctx.ellipse(cx, y + (rand() - 0.35) * U * 0.010, U * (0.0022 + rand() * 0.003), U * 0.002, rand() * 3, 0, TAU);
        ctx.fill();
      } else {
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const l = U * (0.008 + rand() * 0.014);
          const a = -Math.PI / 2 + (rand() - 0.35) * 1.1;
          ctx.moveTo(cx, y + 2);
          ctx.quadraticCurveTo(cx + Math.cos(a) * l * 0.5, y - l * 0.7, cx + Math.cos(a) * l + l * 0.25, y + Math.sin(a) * l);
        }
        ctx.stroke();
      }
    }
    const tx = width * 0.155;
    pine(tx, lineAt(cliffEdge, tx) + 2, U * 0.43, { ground: cliffEdge, lean: 0.5, wind: 0.6, bend: 0.42 });
    const tx2 = width * 0.055;
    pine(tx2, lineAt(cliffEdge, tx2) + 2, U * 0.20, { ground: cliffEdge, lean: 0.15, wind: 0.6, bend: 0.3 });
  }
  soakTrees(1);
  yield;

  // ---------- split into back and front plates ----------

  const back = newCanvas(w, h);
  const front = newCanvas(w, h);
  const backCtx = back.getContext("2d", { alpha: false });
  const frontCtx = front.getContext("2d");
  const bp = backCtx.createImageData(w, h);
  const fp = frontCtx.createImageData(w, h);
  for (let i = 0, j = 0, k = 0; i < w * h; i++, j += 3, k += 4) {
    const r0 = behind[j];
    const g0 = behind[j + 1];
    const b0 = behind[j + 2];
    bp.data[k] = r0;
    bp.data[k + 1] = g0;
    bp.data[k + 2] = b0;
    bp.data[k + 3] = 255;
    // Least alpha that still reproduces the painted colour exactly over the back
    // plate, so tree edges stay soft; solid ground is raised to its coverage.
    const least = 1 - Math.min(rgb[j] / r0, rgb[j + 1] / g0, rgb[j + 2] / b0);
    const a = Math.max(least, cover[i] / 255);
    if (a < 0.004) continue;
    fp.data[k] = (rgb[j] - r0 * (1 - a)) / a;
    fp.data[k + 1] = (rgb[j + 1] - g0 * (1 - a)) / a;
    fp.data[k + 2] = (rgb[j + 2] - b0 * (1 - a)) / a;
    fp.data[k + 3] = a * 255;
  }
  backCtx.putImageData(bp, 0, 0);
  frontCtx.putImageData(fp, 0, 0);

  // Ground height per CSS pixel, for anything that needs to stay above it.
  const ground = new Float32Array(Math.ceil(width) + 1);
  for (let x = 0; x < ground.length; x++) {
    ground[x] = Math.min(height, lineAt(ridgeEdge, x), lineAt(cliffEdge, x));
  }
  return { back, front, ground };
}

function plan({ width, height, seed, pixelRatio = 1, maxPixels = 3.2e6 }) {
  const cap = Math.sqrt(maxPixels / (width * height));
  return { width, height, seed, pixelRatio: Math.min(pixelRatio, cap) };
}

function drain(job) {
  let s = job.next();
  while (!s.done) s = job.next();
  return s.value;
}

/**
 * Paint a scene off the main thread, falling back to short main-thread slices.
 * Resolves to { back, front, ground }, or null if `signal` aborts first.
 * back/front are drawable images; ground is terrain height per CSS pixel.
 */
export async function paintLandscape(options, signal) {
  const o = plan(options);
  let scene;
  try {
    scene = await paintInWorker(o, signal);
  } catch {
    const job = paint(o);
    let s = job.next();
    while (!s.done && !signal?.aborted) {
      await new Promise(r => setTimeout(r));
      s = job.next();
    }
    scene = s.value;
  }
  return signal?.aborted ? null : scene;
}

function paintInWorker(o, signal) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(import.meta.url, { type: "module" });
    const finish = (settle, value) => {
      worker.terminate();
      settle(value);
    };
    worker.onmessage = e => finish(resolve, e.data);
    worker.onerror = e => {
      e.preventDefault();
      finish(reject, new Error("landscape worker unavailable"));
    };
    signal?.addEventListener("abort", () => finish(resolve, null), { once: true });
    worker.postMessage(o);
  });
}

// This same file is the worker.
if (typeof document === "undefined" && typeof self !== "undefined") {
  self.onmessage = e => {
    const { back, front, ground } = drain(paint(e.data));
    const scene = { back: back.transferToImageBitmap(), front: front.transferToImageBitmap(), ground };
    self.postMessage(scene, [scene.back, scene.front, ground.buffer]);
  };
}
