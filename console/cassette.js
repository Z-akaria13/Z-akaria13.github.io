// Cassettes, drawn as SVG so they stay sharp at rack size and deck size,
// plus the small pictures the monitor shows for tapes without artwork.

const ART = {
  mountain: {
    shell: ["#4a4843", "#2c2a27"], paper: "#efe7d3", ink: "#23303f",
    art: `<circle cx="160" cy="27" r="9" fill="#c23a28"/>
      <path d="M10 86V74l22-16 16 11 24-22 21 19 18-13 26 20 20-14 33 19v8z" fill="#8fa3b8"/>
      <path d="M10 86v-5l30-13 26 11 34-17 30 14 24-10 36 16v4z" fill="#3f5570"/>`
  },
  interface: {
    shell: ["#ded6c2", "#b9b09a"], paper: "#f2ead6", ink: "#4b2a1a",
    art: `<path d="M10 62h180v8H10z" fill="#d9541e"/><path d="M10 70h180v8H10z" fill="#d6a12b"/><path d="M10 78h180v8H10z" fill="#5a3a26"/>`
  },
  data: {
    shell: ["#3a3936", "#1f1e1c"], paper: "#2f6f6d", ink: "#f0e9d6",
    art: `<g fill="#f0e9d6" opacity=".55">${Array.from({ length: 60 }, (_, i) => `<circle cx="${18 + (i % 20) * 8.6}" cy="${66 + Math.floor(i / 20) * 7}" r="${0.7 + ((i * 7) % 5) * 0.42}"/>`).join("")}</g>`
  },
  sound: {
    shell: ["#d9541e", "#a63c12"], paper: "#1f1d1b", ink: "#e8bd48",
    art: `<g fill="#e8bd48">${Array.from({ length: 34 }, (_, i) => {
      const h = 3 + 15 * Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.21));
      return `<rect x="${15 + i * 5.1}" y="${74 - h / 2}" width="2.6" height="${h.toFixed(1)}"/>`;
    }).join("")}</g>`
  }
};

const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

let uid = 0;
export function cassetteSVG({ title, number, art }) {
  const a = ART[art] ?? ART.interface;
  const id = `k${uid++}`;
  const hub = x => `<g class="hub"><circle cx="${x}" cy="62" r="9.5" fill="#efe9da"/><circle cx="${x}" cy="62" r="6.4" fill="#17150f"/>${[0, 60, 120, 180, 240, 300]
    .map(d => `<rect x="${x - 1}" y="55.4" width="2" height="3" fill="#efe9da" transform="rotate(${d} ${x} 62)"/>`).join("")}</g>`;
  const screw = (x, y) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#8b867a" stroke="#0006" stroke-width=".7"/><path d="M${x - 1.6} ${y - 0.7}l3.2 1.4M${x - 0.7} ${y + 1.6}l1.4 -3.2" stroke="#0009" stroke-width=".7"/>`;
  return `<svg class="cassette" viewBox="0 0 200 127" aria-hidden="true">
    <defs>
      <linearGradient id="${id}s" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="${a.shell[0]}"/><stop offset="1" stop-color="${a.shell[1]}"/></linearGradient>
      <clipPath id="${id}l"><rect x="10" y="9" width="180" height="77" rx="4"/></clipPath>
      <clipPath id="${id}w"><rect x="76" y="50" width="48" height="24" rx="2"/></clipPath>
    </defs>
    <rect x="1" y="1" width="198" height="125" rx="7" fill="url(#${id}s)" stroke="#0009"/>
    <path d="M3 8a5 5 0 0 1 5-5h184a5 5 0 0 1 5 5" fill="none" stroke="#fff" stroke-opacity=".35"/>
    <g clip-path="url(#${id}l)">
      <rect x="10" y="9" width="180" height="77" fill="${a.paper}"/>${a.art}
      <path d="M17 33h134" stroke="${a.ink}" stroke-opacity=".35" stroke-width=".8"/>
    </g>
    <rect x="10" y="9" width="180" height="77" rx="4" fill="none" stroke="#0005" stroke-width=".8"/>
    <text x="18" y="30" fill="${a.ink}" font-family="Covered By Your Grace, cursive" font-size="21">${esc(title)}</text>
    <text x="182" y="${art === "mountain" ? 50 : 26}" text-anchor="end" fill="${a.ink}" font-family="Barlow Semi Condensed, sans-serif" font-weight="700" font-size="10">${number}</text>
    <rect x="42" y="45" width="116" height="34" rx="17" fill="#201e1a" stroke="#000" stroke-opacity=".6"/>
    <g clip-path="url(#${id}w)"><rect x="76" y="50" width="48" height="24" fill="#4d483f"/><circle cx="58" cy="62" r="35" fill="#3a2115"/><circle cx="142" cy="62" r="23" fill="#3a2115"/></g>
    <rect x="76" y="50" width="48" height="24" rx="2" fill="none" stroke="#fff" stroke-opacity=".18"/>
    ${hub(58)}${hub(142)}
    <path d="M40 126l7-27h106l7 27" fill="#0002" stroke="#0007" stroke-width="1"/><path d="M47.6 100h104.800" stroke="#fff" stroke-opacity=".22"/>
    <g fill="#14120f"><circle cx="66" cy="115" r="4"/><circle cx="134" cy="115" r="4"/><rect x="82" y="112" width="6" height="6" rx="1"/><rect x="112" y="112" width="6" height="6" rx="1"/></g>
    ${screw(8, 119)}${screw(192, 119)}${screw(100, 106)}
  </svg>`;
}

// Line drawings for the monitor. Illustrations of the subject, not screenshots.
const DRAW = {
  interface(ctx, s) {
    for (let i = 0; i < 4; i++) {
      const x = s * (0.3 + (i % 2) * 0.4);
      const y = s * (0.27 + Math.floor(i / 2) * 0.34);
      const turn = -2.2 + i * 1.3;
      ctx.beginPath(); ctx.arc(x, y, s * 0.1, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, s * 0.135, 2.4, 2.4 + (turn + 2.6) * 0.9); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(turn - 1.57) * s * 0.09, y + Math.sin(turn - 1.57) * s * 0.09); ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const x = s * (0.2 + i * 0.12);
      ctx.strokeRect(x - 2, s * 0.8, 4, s * 0.12);
      ctx.fillRect(x - 7, s * (0.81 + 0.08 * Math.abs(Math.sin(i * 1.7))), 14, 5);
    }
  },
  data(ctx, s) {
    const f = (x, y) => Math.sin(x * 5) * 0.5 + Math.cos(y * 6 + x * 2) * 0.5;
    for (let r = 0; r < 26; r++) { // a surface, drawn as stacked profiles
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const u = i / 60;
        const v = r / 26;
        const x = s * (0.1 + u * 0.8);
        const y = s * (0.3 + v * 0.58) - s * 0.15 * (f(u, v) + 0.5) * Math.exp(-(((u - 0.5) * 2.6) ** 2));
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.save(); ctx.fillStyle = "#07100e"; ctx.fill(); ctx.restore();
      ctx.stroke();
    }
  },
  sound(ctx, s) {
    for (let k = 0; k < 3; k++) {
      ctx.globalAlpha = 1 - k * 0.3;
      ctx.beginPath();
      for (let i = 0; i <= 720; i++) {
        const a = (i / 720) * Math.PI * 2;
        const x = s / 2 + s * (0.38 - k * 0.04) * Math.sin(a * 3 + k * 0.25);
        const y = s / 2 + s * (0.38 - k * 0.04) * Math.sin(a * 4);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  }
};

export function drawPicture(canvas, art) {
  const s = canvas.width = canvas.height = 400;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#07100e";
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = ctx.fillStyle = "#7fe6c8";
  ctx.shadowColor = "#3fd9b0";
  ctx.shadowBlur = 8;
  ctx.lineWidth = 2.2;
  (DRAW[art] ?? DRAW.sound)(ctx, s);
}
