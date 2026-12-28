// The things on the panel that draw themselves: tubes, dot-matrix display, meters.

const RAD = Math.PI / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export const PHOSPHOR = { green: [96, 255, 150], amber: [255, 176, 56], white: [214, 232, 255] };

function fit(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

// ---------- moon ----------

// The real dark seas: latitude, longitude, radius (degrees), depth
const MARIA = [
  [33, -16, 19, 0.5], [28, 17, 11, 0.5], [8, 31, 14, 0.52], [17, 59, 8, 0.55], [-8, 51, 12, 0.42],
  [-15, 35, 6, 0.42], [-21, -16, 12, 0.4], [-24, -39, 7, 0.5], [20, -56, 17, 0.42], [2, -46, 15, 0.42],
  [-10, -28, 9, 0.38], [13, 4, 5, 0.38], [56, -18, 7, 0.32], [57, 8, 7, 0.32], [51, -9, 2.5, 0.4]
];
// Bright rayed craters: Tycho, Copernicus, Kepler, Aristarchus
const CRATERS = [[-43, -11, 5, 0.5], [10, -20, 4, 0.4], [8, -38, 2.5, 0.35], [24, -47, 2.5, 0.5]];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const spot = ([lat, lon, r, k]) => ({
  x: Math.cos(lat * RAD) * Math.sin(lon * RAD), y: Math.sin(lat * RAD), z: Math.cos(lat * RAD) * Math.cos(lon * RAD), r, k
});
const seas = MARIA.map(spot);
const rays = CRATERS.map(spot);

// Brightness 0..1 of every pixel of an N x N moon; -1 outside the disc.
export function moonLight(N, elongation) {
  const out = new Float32Array(N * N).fill(-1);
  const sx = Math.sin(elongation * RAD);
  const sz = -Math.cos(elongation * RAD);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = (i + 0.5 - N / 2) / (N / 2 - 1);
      const y = -(j + 0.5 - N / 2) / (N / 2 - 1);
      const rr = x * x + y * y;
      if (rr > 1) continue;
      const z = Math.sqrt(1 - rr);
      let ground = 0.92;
      for (const s of seas) {
        const d = Math.acos(clamp(x * s.x + y * s.y + z * s.z, -1, 1)) / RAD;
        ground -= s.k * (1 - smooth(s.r * 0.7, s.r * 1.25, d + 1.6 * Math.sin(i * 0.9) * Math.cos(j * 0.7)));
      }
      ground = Math.max(0.36, ground);
      for (const c of rays) {
        const d = Math.acos(clamp(x * c.x + y * c.y + z * c.z, -1, 1)) / RAD;
        ground += c.k * (1 - smooth(0, c.r * 1.8, d));
      }
      const sun = smooth(-0.02, 0.35, x * sx + z * sz);
      out[j * N + i] = clamp(ground * sun * 0.95 + 0.07, 0, 1); // the 0.07 is earthshine
    }
  }
  return out;
}

export function drawMoon(canvas, elongation, rgb) {
  const N = 112; // chunky on purpose; CSS scales it up with hard pixels
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(N, N);
  const light = moonLight(N, elongation);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const v = light[j * N + i];
      if (v < 0) continue;
      const step = Math.floor(v * 5 + BAYER[(j % 4) * 4 + (i % 4)] / 16) / 5;
      const k = (j * N + i) * 4;
      img.data[k] = rgb[0];
      img.data[k + 1] = rgb[1];
      img.data[k + 2] = rgb[2];
      img.data[k + 3] = 255 * clamp(step, 0.05, 1);
    }
  }
  ctx.putImageData(img, 0, 0);
}

// ---------- planets ----------

export function drawOrbits(canvas, planets, rgb) {
  const { ctx, w, h } = fit(canvas);
  const c = a => `rgba(${rgb}, ${a})`;
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const tilt = Math.min(0.62, (h - 26) / (w - 40));
  const gap = (w / 2 - 14) / planets.length; // evenly spaced rings; true angles
  const ring = i => gap * (i + 1);
  const at = (p, i) => {
    const r = ring(i) * (p.distance / p.a);
    const a = p.longitude * RAD;
    return [cx + r * Math.cos(a), cy - r * Math.sin(a) * tilt];
  };

  ctx.lineWidth = 1;
  planets.forEach((p, i) => {
    ctx.strokeStyle = c(p.name === "EARTH" ? 0.6 : 0.24);
    ctx.beginPath();
    ctx.ellipse(cx, cy, ring(i), ring(i) * tilt, 0, 0, 7);
    ctx.stroke();
  });
  ctx.shadowColor = c(0.9);
  ctx.shadowBlur = 10;
  ctx.fillStyle = c(1);
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, 7);
  ctx.fill();

  ctx.shadowBlur = 5;
  ctx.font = "15px VT323, monospace";
  ctx.textBaseline = "middle";
  const short = { MERCURY: "ME", VENUS: "VE", EARTH: "EARTH", MARS: "MA", JUPITER: "JU", SATURN: "SA", URANUS: "UR", NEPTUNE: "NE" };
  const taken = [[cx - 8, cy - 8, 16, 16], ...planets.map((p, i) => at(p, i)).map(([x, y]) => [x - 4, y - 4, 8, 8])];
  planets.forEach((p, i) => {
    const [x, y] = at(p, i);
    ctx.fillStyle = c(1);
    ctx.beginPath();
    ctx.arc(x, y, /JUPITER|SATURN/.test(p.name) ? 3.2 : 2.2, 0, 7);
    ctx.fill();
    if (p.name === "SATURN") {
      ctx.strokeStyle = c(0.9);
      ctx.beginPath();
      ctx.ellipse(x, y, 6, 2, -0.3, 0, 7);
      ctx.stroke();
    }
    // first free spot around the planet; go without a label rather than overlap
    const tw = ctx.measureText(short[p.name]).width;
    const spots = [[x + 8, y], [x - 8 - tw, y], [x - tw / 2, y - 12], [x - tw / 2, y + 12]];
    const free = spots.find(([a, b]) => a > 6 && a + tw < w - 6 && b > 8 && b < h - 8
      && !taken.some(([l, t, bw, bh]) => a < l + bw && a + tw > l && b - 6 < t + bh && b + 6 > t));
    if (!free) return;
    taken.push([free[0], free[1] - 6, tw, 12]);
    ctx.fillStyle = c(0.85);
    ctx.fillText(short[p.name], ...free);
  });
}

// ---------- vacuum fluorescent dot matrix, 5x7 ----------

export const FONT = {
  " ": "0000000000", "-": "0808080808", ".": "0060600000", ":": "0036360000", "/": "2010080402", "+": "08083E0808",
  "%": "2313086462", "=": "1414141414", ",": "0050300000", "'": "0005030000", ">": "0008142241", "&": "3649552250",
  0: "3E5149453E", 1: "00427F4000", 2: "4261514946", 3: "2141454B31", 4: "1814127F10", 5: "2745454539", 6: "3C4A494930",
  7: "0171090503", 8: "3649494936", 9: "064949291E",
  A: "7E1111117E", B: "7F49494936", C: "3E41414122", D: "7F4141221C", E: "7F49494941", F: "7F09090901", G: "3E4149497A",
  H: "7F0808087F", I: "00417F4100", J: "2040413F01", K: "7F08142241", L: "7F40404040", M: "7F020C027F", N: "7F0408107F",
  O: "3E4141413E", P: "7F09090906", Q: "3E4151215E", R: "7F09192946", S: "4649494931", T: "01017F0101", U: "3F4040403F",
  V: "1F2040201F", W: "3F4038403F", X: "6314081463", Y: "0708700807", Z: "6151494543", b: "7F48444438"
};

export class Vfd {
  constructor(canvas) {
    this.canvas = canvas;
    this.last = null;
    this.measure();
  }
  // As many characters as fit at full height, but always enough for a message
  measure() {
    this.chars = Math.max(24, Math.floor(this.canvas.clientWidth / (this.canvas.clientHeight / 7) / 6));
  }
  // left-hand text, right-hand text
  show(left, right = "", { lampTest = false, force = false } = {}) {
    const line = (left + right.padStart(this.chars - left.length)).slice(0, this.chars);
    const key = line + lampTest;
    if (key === this.last && !force) return;
    this.last = key;
    const { ctx, w, h } = fit(this.canvas);
    ctx.clearRect(0, 0, w, h);
    const pitch = Math.min(w / (this.chars * 6 - 1), h / 7);
    const x0 = (w - pitch * (this.chars * 6 - 1)) / 2;
    const y0 = (h - pitch * 7) / 2;
    const dot = pitch * 0.78;
    for (const lit of [false, true]) {
      ctx.fillStyle = lit ? "#8ffbe4" : "rgba(143, 251, 228, 0.055)";
      ctx.shadowColor = "#35e0c0";
      ctx.shadowBlur = lit ? pitch * 2.4 : 0;
      ctx.beginPath();
      for (let n = 0; n < this.chars; n++) {
        const bits = FONT[line[n]] ?? FONT[line[n].toUpperCase()] ?? FONT[" "];
        for (let col = 0; col < 5; col++) {
          const v = parseInt(bits.slice(col * 2, col * 2 + 2), 16);
          for (let row = 0; row < 7; row++) {
            if ((lampTest || ((v >> row) & 1) === 1) !== lit) continue;
            ctx.rect(x0 + (n * 6 + col) * pitch, y0 + row * pitch, dot, dot);
          }
        }
      }
      ctx.fill();
    }
  }
}

// ---------- moving-coil meters ----------

export function makeGauge(el, { min, max, step, label, unit, warn }) {
  const SWEEP = 47;
  const angle = v => -SWEEP + ((clamp(v, min, max) - min) / (max - min)) * SWEEP * 2;
  const P = (deg, r) => [80 + r * Math.sin(deg * RAD), 96 - r * Math.cos(deg * RAD)].map(n => n.toFixed(1)).join(" ");
  let ticks = "";
  const minor = step / 2;
  for (let v = min; v <= max + 1e-6; v += minor) {
    const major = Math.abs((v - min) / step - Math.round((v - min) / step)) < 1e-6;
    const a = angle(v);
    const color = v >= warn ? "#b3311a" : "#2b2620";
    ticks += `<path d="M${P(a, 70)}L${P(a, major ? 61 : 65)}" stroke="${color}" stroke-width="${major ? 1.6 : 0.9}"/>`;
    if (major) {
      const [x, y] = P(a, 51).split(" ");
      ticks += `<text x="${x}" y="${+y + 4}" fill="${color}">${v}</text>`;
    }
  }
  el.innerHTML = `<svg viewBox="0 0 160 104" role="img" aria-label="${label}">
    <g font-family="Barlow Semi Condensed, sans-serif" font-weight="700" font-size="12" text-anchor="middle">
      <path d="M${P(angle(min), 70)}A70 70 0 0 1 ${P(angle(max), 70)}" fill="none" stroke="#2b2620" stroke-width="1"/>
      <path d="M${P(angle(warn), 67.5)}A67.5 67.5 0 0 1 ${P(angle(max), 67.5)}" fill="none" stroke="#c9391d" stroke-width="5" opacity=".85"/>
      ${ticks}
      <text x="80" y="72" font-size="9.5" fill="#2b2620">${unit}</text>
    </g>
    <g class="needle"><path d="M80 96L80 28" stroke="#1c1916" stroke-width="1.6"/><path d="M80 44L80 28" stroke="#d9541e" stroke-width="1.8"/></g>
    <path d="M46 104a34 20 0 0 1 68 0z" fill="#23211e"/><circle cx="80" cy="96" r="4.5" fill="#3b3833" stroke="#111" stroke-width=".8"/>
  </svg>`;
  const needle = el.querySelector(".needle");
  const svg = el.querySelector("svg");
  const set = v => {
    // null parks the needle on its stop, just below the bottom of the scale
    needle.style.transform = `rotate(${v == null ? -SWEEP - 4 : angle(v)}deg)`;
    svg.setAttribute("aria-label", v == null ? `${label}: no data` : `${label}: ${v} ${unit}`);
  };
  set(null);
  return { set };
}
