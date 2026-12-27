// A canvas that shows a pixel layer. Every one on the page uses the same pixel
// size, and only the ones on screen do any work.
import { Layer, NONE, K, palette } from "../console/pixel-kit.js";

export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const FULL = 186; // art pixels across the widest figure

const stages = new Map();
const watcher = new IntersectionObserver(list => {
  for (const { target, isIntersecting } of list) {
    const s = stages.get(target);
    s.seen = isIntersecting;
    if (isIntersecting) s.dirty = true;
  }
}, { rootMargin: "80px" });

function scale() {
  const dpr = window.devicePixelRatio || 1;
  const room = document.documentElement.clientWidth - 24;
  return Math.max(1, Math.min(Math.round(3 * dpr), Math.floor((room * dpr) / FULL))) / dpr;
}

export class Stage {
  // paint(layer, seconds). fps 0 draws only when redraw() is called.
  constructor(canvas, w, h, paint, fps = 0) {
    Object.assign(this, { canvas, w, h, paint, fps, palette, t: 0, seen: false, dirty: true });
    canvas.width = w;
    canvas.height = h;
    this.ctx = canvas.getContext("2d");
    this.image = this.ctx.createImageData(w, h);
    this.out = new Uint32Array(this.image.data.buffer);
    this.layer = new Layer(w, h);
    this.size();
    stages.set(canvas, this);
    watcher.observe(canvas);
  }
  size() {
    const k = scale();
    this.canvas.style.width = `${this.w * k}px`;
    this.canvas.style.height = `${this.h * k}px`;
  }
  redraw() { this.dirty = true; }
  show() {
    this.dirty = false;
    this.layer.px.fill(NONE);
    this.paint(this.layer, this.t);
    const { px } = this.layer;
    for (let n = 0; n < px.length; n++) this.out[n] = px[n] === NONE ? 0 : this.palette[px[n]];
    this.ctx.putImageData(this.image, 0, 0);
  }
  // pointer position in art pixels
  at(e) {
    const r = this.canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * this.w, ((e.clientY - r.top) / r.height) * this.h];
  }
}

let beat = 0;
setInterval(() => {
  beat++;
  for (const s of stages.values()) {
    if (!s.seen) continue;
    s.t += 1 / 24;
    if (s.dirty || (!calm && s.fps && beat % Math.max(1, Math.round(24 / s.fps)) === 0)) s.show();
  }
}, 1000 / 24);
addEventListener("resize", () => stages.forEach(s => s.size()));

// Pixel lettering in place of a heading's own text, which stays for screen readers
export function letter(el, times = 1) {
  const string = el.textContent.toUpperCase();
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const k = 2 ** times;
  const words = string.split(" ");
  const lines = [""];
  const room = Math.floor(FULL / (6 * k));
  for (const w of words) {
    if ((lines.at(-1) + " " + w).trim().length > room) lines.push(w);
    else lines[lines.length - 1] = (lines.at(-1) + " " + w).trim();
  }
  const wide = Math.max(...lines.map(l => l.length)) * 6 * k;
  el.innerHTML = `<span class="quiet">${el.textContent}</span>`;
  el.appendChild(canvas);
  new Stage(canvas, wide + 1, lines.length * 9 * k + 1, L => lines.forEach((line, i) => {
    L.big(1, i * 9 * k + 1, line, K.O1, times);
    L.big(0, i * 9 * k, line, (x, y) => (y > 4 * k ? K.P5 : K.P6), times);
  }));
}
