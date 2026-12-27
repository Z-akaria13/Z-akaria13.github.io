import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/* =======================
   Data: constellations + nodes + edges
   ======================= */

const ALLOWED_COLORS = [
  "#a6c8ff", "#c7f9cc", "#fdffb6", "#ffd6a5", "#ffc6ff",
  "#bde0fe", "#caffbf", "#f1c0e8", "#ffadad", "#9bf6ff",
  "#bdb2ff", "#ffd1dc"
];

const CONSTELLATIONS = [
  { id: "c_concept", name: "Concepts" },
  { id: "c_interact", name: "Interaction" },
  { id: "c_system", name: "System" },
];

const NOTES = [
  { id: "n1", constellation: "c_concept", title: "Memory Constellations", body: "Constellations = membership.\nBridges = navigation only.", tags: ["concept"] },
  { id: "n2", constellation: "c_concept", title: "Meaning vs Association", body: "Strong: constellation cohesion.\nTentative: semantic bridge.", tags: ["concept"] },
  { id: "n3", constellation: "c_interact", title: "Hover Highlight", body: "Hover a star: light the whole constellation.", tags: ["interaction"] },
  { id: "n4", constellation: "c_interact", title: "Click Focus", body: "Click zooms into a star.\nOverlay shows neighbors to jump.", tags: ["interaction"] },
  { id: "n5", constellation: "c_interact", title: "No Capture Physics", body: "Motion is orbital:\n- constellations wander\n- stars orbit their center", tags: ["interaction"] },
  { id: "n6", constellation: "c_system", title: "Auto Frame", body: "Close overlay or click empty space to zoom out and frame the graph.", tags: ["system"] },
  { id: "n7", constellation: "c_system", title: "Scaling Path", body: "Points + minimal sim scales far.\nWorker later if needed.", tags: ["perf"] },
  { id: "n8", constellation: "c_concept", title: "Tiny Stars", body: "Use shader point-sprites for crisp tiny stars (no dark outlines).", tags: ["visual"] },
  { id: "n9", constellation: "c_system", title: "SQLite Later", body: "Serve nodes/edges from Python.\nCall frameGraph() after reload.", tags: ["backend"] },
  { id: "n10", constellation: "c_concept", title: "One Color per Constellation", body: "Constellation chooses one palette color.\nHover highlights all its stars.", tags: ["visual"] },
];

// strong edges: rendered filaments (optional but nice)
const STRONG_EDGES = [
  ["n1", "n2", 1.0],
  ["n1", "n8", 0.9],
  ["n2", "n10", 0.9],
  ["n3", "n4", 0.8],
  ["n3", "n5", 1.0],
  ["n4", "n5", 0.9],
  ["n6", "n7", 1.0],
  ["n6", "n9", 0.9],
  ["n7", "n9", 0.7],
];

// tentative edges: nav-only (NOT rendered)
const TENTATIVE_EDGES = [
  ["n2", "n3", 0.62],
  ["n5", "n8", 0.58],
  ["n4", "n6", 0.64],
  ["n8", "n6", 0.55],
  ["n1", "n6", 0.52],
  ["n10", "n9", 0.60],
];

/* =======================
   Helpers
   ======================= */

function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
function titleFor(id) { return nodeData.get(id)?.title ?? id; }

const nodeData = new Map(NOTES.map(n => [n.id, n]));
const constById = new Map(CONSTELLATIONS.map(c => [c.id, c]));
for (const c of CONSTELLATIONS) c.color = ALLOWED_COLORS[fnv1a(c.id) % ALLOWED_COLORS.length];

// adjacency for overlay bridges
const bridges = new Map(NOTES.map(n => [n.id, []]));
for (const [a, b, s] of TENTATIVE_EDGES) {
  bridges.get(a).push({ id: b, s });
  bridges.get(b).push({ id: a, s });
}
for (const [id, arr] of bridges) arr.sort((x, y) => y.s - x.s);

/* =======================
   Three.js setup
   ======================= */

const renderer = new THREE.WebGLRenderer({ antialias: true, premultipliedAlpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x060814, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x060814, 14, 110);

const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 700);
camera.position.set(0, 8, 22);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;

scene.add(new THREE.AmbientLight(0xffffff, 0.55));

/* Decorative background stars */
{
  const geo = new THREE.BufferGeometry();
  const count = 1600;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 140 * Math.random();
    const t = Math.random() * Math.PI * 2;
    const y = (Math.random() - 0.5) * 70;
    pos[i * 3 + 0] = Math.cos(t) * r;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = Math.sin(t) * r;
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({
    size: 0.03, opacity: 0.7, transparent: true, depthWrite: false
  })));
}

/* =======================
   Constellation center motion (wander/orbit)
   ======================= */

const centers = new Map();
for (const c of CONSTELLATIONS) {
  centers.set(c.id, {
    baseAngle: Math.random() * Math.PI * 2,
    omega: 0.03 + Math.random() * 0.03,
    radius: 7 + Math.random() * 6,
    wobX: 0.7 + Math.random() * 0.7,
    wobZ: 0.7 + Math.random() * 0.7,
    wobY: 0.8 + Math.random() * 0.7,
    amp: 1.0 + Math.random() * 1.2,
    pos: new THREE.Vector3()
  });
}
function updateCenters(t) {
  for (const [cid, c] of centers) {
    const ang = c.baseAngle + c.omega * t;
    const x = Math.cos(ang) * c.radius + Math.sin(t * c.wobX) * c.amp;
    const z = Math.sin(ang) * c.radius + Math.cos(t * c.wobZ) * c.amp;
    const y = Math.sin(t * c.wobY) * (0.8 + 0.4 * c.amp);
    c.pos.set(x, y, z);
  }
}

/* =======================
   Node motion (orbit around constellation center)
   ======================= */

const N = NOTES.length;
const nodes = [];
const indexToId = [];
const idToIndex = new Map();

for (let i = 0; i < N; i++) {
  const note = NOTES[i];
  const baseSizePx = 5 + Math.random() * 5;  // tiny like background, a bit bigger
  nodes.push({
    id: note.id,
    constellation: note.constellation,
    pos: new THREE.Vector3(),
    r: 1.2 + Math.random() * 1.8,
    theta0: Math.random() * Math.PI * 2,
    omega: 0.35 + Math.random() * 0.35,
    yAmp: 0.25 + Math.random() * 0.35,
    yFreq: 0.7 + Math.random() * 0.7,
    baseSizePx,
    phase: Math.random() * Math.PI * 2
  });
  indexToId[i] = note.id;
  idToIndex.set(note.id, i);
}

function updateNodePositions(t) {
  for (const n of nodes) {
    const c = centers.get(n.constellation);
    const theta = n.theta0 + n.omega * t;
    const rr = n.r * (1.0 + 0.08 * Math.sin(t * 0.9 + n.phase));
    n.pos.set(
      c.pos.x + Math.cos(theta) * rr,
      c.pos.y + Math.sin(t * n.yFreq + n.phase) * n.yAmp,
      c.pos.z + Math.sin(theta) * rr
    );
  }
}

/* =======================
   GPU point-stars (shader) – crisp tiny glows
   ======================= */

const geom = new THREE.BufferGeometry();
const aPos = new Float32Array(N * 3);
const aColor = new Float32Array(N * 3);
const aSize = new Float32Array(N);
const aPhase = new Float32Array(N);
const aBoost = new Float32Array(N);

for (let i = 0; i < N; i++) {
  const n = nodes[i];
  const col = constById.get(n.constellation)?.color ?? "#ffffff";
  const c = new THREE.Color(col);
  aColor[i * 3 + 0] = c.r; aColor[i * 3 + 1] = c.g; aColor[i * 3 + 2] = c.b;
  aSize[i] = n.baseSizePx;
  aPhase[i] = n.phase;
  aBoost[i] = 0.0;
}
geom.setAttribute("position", new THREE.BufferAttribute(aPos, 3));
geom.setAttribute("aColor", new THREE.BufferAttribute(aColor, 3));
geom.setAttribute("aSize", new THREE.BufferAttribute(aSize, 1));
geom.setAttribute("aPhase", new THREE.BufferAttribute(aPhase, 1));
geom.setAttribute("aBoost", new THREE.BufferAttribute(aBoost, 1));

const mat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: { value: 0.0 },
    uPixelRatio: { value: renderer.getPixelRatio() },
  },
  vertexShader: `
    attribute vec3 aColor;
    attribute float aSize;
    attribute float aPhase;
    attribute float aBoost;
    varying vec3 vColor;
    varying float vTw;
    varying float vBoost;
    uniform float uTime;
    uniform float uPixelRatio;

    void main() {
      vColor = aColor;
      vBoost = aBoost;
      vTw = 0.92 + 0.08 * sin(uTime * 0.8 + aPhase);

      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      float dist = max(1.0, -mv.z);
      float size = aSize * uPixelRatio * (120.0 / dist);
      size *= (1.0 + 0.35 * vBoost);
      gl_PointSize = clamp(size, 2.0, 22.0);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: `
    varying vec3 vColor;
    varying float vTw;
    varying float vBoost;

    void main() {
      vec2 p = gl_PointCoord - vec2(0.5);
      float r = length(p);

      float core = smoothstep(0.12, 0.00, r);
      float halo = smoothstep(0.55, 0.12, r);
      float a = clamp(core + 0.55 * halo, 0.0, 1.0);

      float bright = (0.78 + 0.22 * vTw) * (1.0 + 1.8 * vBoost);
      vec3 col = mix(vColor, vec3(1.0), 0.35 * core) * bright;

      gl_FragColor = vec4(col * a, a);
    }
  `,
});
mat.fog = false;

const points = new THREE.Points(geom, mat);
points.frustumCulled = false;
scene.add(points);

/* =======================
   Strong links (rendered)
   ======================= */

const strongLines = [];
for (const [a, b, w] of STRONG_EDGES) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));

  const ca = nodeData.get(a)?.constellation;
  const cb = nodeData.get(b)?.constellation;
  const col = (ca && cb && ca === cb) ? (constById.get(ca)?.color ?? "#ffffff") : "#ffffff";

  const lm = new THREE.LineBasicMaterial({
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    color: new THREE.Color(col),
  });
  lm.fog = false;

  const line = new THREE.Line(geo, lm);
  scene.add(line);
  strongLines.push({ a, b, w, line, baseOpacity: 0.18 });
}

/* =======================
   Overlay UI
   ======================= */

const overlay = document.getElementById("overlay");
const backdrop = document.getElementById("backdrop");
const closeBtn = document.getElementById("closeBtn");
const ovTitle = document.getElementById("ovTitle");
const ovMeta = document.getElementById("ovMeta");
const ovBody = document.getElementById("ovBody");
const chips = document.getElementById("chips");

let overlayOpen = false;
let hoveredNodeId = null;
let selectedNodeId = null;

function openOverlay() {
  overlayOpen = true;
  overlay.style.display = "block";
  overlay.setAttribute("aria-hidden", "false");
  controls.enabled = false;
}
function closeOverlay() {
  overlayOpen = false;
  overlay.style.display = "none";
  overlay.setAttribute("aria-hidden", "true");
  controls.enabled = true;
  selectedNodeId = null;
  updateHighlight();
  frameGraph(true);
}

backdrop?.addEventListener("click", closeOverlay);
closeBtn?.addEventListener("click", closeOverlay);

window.addEventListener("keydown", (e) => {
  if (!overlayOpen) return;
  if (e.key === "Escape") { e.preventDefault(); closeOverlay(); }
});

function renderOverlayFor(id) {
  const n = nodeData.get(id);
  if (!n) return;

  const c = constById.get(n.constellation);
  ovTitle.textContent = n.title;
  ovMeta.textContent = `Constellation: ${c?.name ?? n.constellation}${n.tags?.length ? ` • Tags: ${n.tags.join(", ")}` : ""}`;
  ovBody.textContent = n.body;

  chips.innerHTML = "";

  const heading = (t) => {
    const d = document.createElement("div");
    d.style.width = "100%";
    d.style.marginTop = "10px";
    d.style.marginBottom = "6px";
    d.style.fontSize = "12px";
    d.style.opacity = "0.82";
    d.style.fontWeight = "700";
    d.textContent = t;
    return d;
  };

  const chip = (toId, label, tint, hint) => {
    const b = document.createElement("button");
    b.className = "chip";
    b.type = "button";
    b.textContent = label;
    b.title = hint ?? "";
    if (tint) { b.style.borderColor = tint; b.style.boxShadow = `0 0 0 1px ${tint} inset`; }
    b.addEventListener("click", () => setSelected(toId, true));
    return b;
  };

  // mates
  chips.appendChild(heading("Constellation mates"));
  const mates = NOTES.filter(x => x.constellation === n.constellation && x.id !== id).map(x => x.id);
  mates.sort((a, b) => titleFor(a).localeCompare(titleFor(b)));

  if (!mates.length) {
    const d = document.createElement("div");
    d.style.opacity = "0.7"; d.style.fontSize = "13px";
    d.textContent = "No other nodes in this constellation yet.";
    chips.appendChild(d);
  } else {
    const tint = c?.color ?? "#ffffff";
    for (const m of mates) chips.appendChild(chip(m, titleFor(m), tint, "same constellation"));
  }

  // bridges (nav-only)
  chips.appendChild(heading("Semantic bridges"));
  const bs = bridges.get(id) || [];
  if (!bs.length) {
    const d = document.createElement("div");
    d.style.opacity = "0.7"; d.style.fontSize = "13px";
    d.textContent = "No bridges yet.";
    chips.appendChild(d);
  } else {
    for (const b of bs) {
      const tn = nodeData.get(b.id);
      const tint = tn ? (constById.get(tn.constellation)?.color ?? "#ffffff") : "#ffffff";
      chips.appendChild(chip(b.id, titleFor(b.id), tint, `bridge score: ${b.s.toFixed(2)}`));
    }
  }
}

/* =======================
   Highlighting (hover/selection -> constellation)
   ======================= */

function constellationOf(id) { return nodeData.get(id)?.constellation ?? null; }

function updateHighlight() {
  const activeId = selectedNodeId ?? hoveredNodeId;
  const activeC = activeId ? constellationOf(activeId) : null;

  for (let i = 0; i < N; i++) {
    const id = indexToId[i];
    const n = nodes[i];
    const baseHex = constById.get(n.constellation)?.color ?? "#ffffff";
    const base = new THREE.Color(baseHex);

    const inActive = activeC && n.constellation === activeC;
    const isSel = selectedNodeId === id;
    const isHover = hoveredNodeId === id;

    const dimFactor = (activeC && !inActive) ? 0.55 : 1.0;
    const boost = isSel ? 1.0 : isHover ? 0.75 : inActive ? 0.30 : 0.0;

    aBoost[i] = boost * (activeC && !inActive ? 0.45 : 1.0);
    base.multiplyScalar(dimFactor);

    aColor[i * 3 + 0] = base.r;
    aColor[i * 3 + 1] = base.g;
    aColor[i * 3 + 2] = base.b;
  }

  geom.attributes.aBoost.needsUpdate = true;
  geom.attributes.aColor.needsUpdate = true;

  for (const L of strongLines) {
    const ca = nodeData.get(L.a)?.constellation;
    const cb = nodeData.get(L.b)?.constellation;
    const inActive = activeC && ca === activeC && cb === activeC;
    const dim = (activeC && !inActive) ? 0.10 : 1.0;
    const boost = inActive ? 2.2 : 1.0;
    L.line.material.opacity = THREE.MathUtils.clamp(L.baseOpacity * boost * dim, 0.03, 0.75);
  }
}

/* =======================
   Picking + click
   ======================= */

const raycaster = new THREE.Raycaster();
raycaster.params.Points.threshold = 0.85;
const pointer = new THREE.Vector2(999, 999);
const tmpV = new THREE.Vector3();

renderer.domElement.addEventListener("pointermove", (ev) => {
  if (overlayOpen) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 - 1;
});

renderer.domElement.addEventListener("pointerleave", () => {
  pointer.set(999, 999);
  setHover(null);
});

renderer.domElement.addEventListener("click", () => {
  if (overlayOpen) return;

  if (hoveredNodeId) {
    setSelected(hoveredNodeId, false);
  } else {
    frameGraph(true);
  }
});

function nearestScreen(maxPx = 100) {
  const w = innerWidth, h = innerHeight;
  const px = (pointer.x * 0.5 + 0.5) * w;
  const py = (-pointer.y * 0.5 + 0.5) * h;

  let best = null, bestD = maxPx;
  for (let i = 0; i < N; i++) {
    tmpV.copy(nodes[i].pos).project(camera);
    const sx = (tmpV.x * 0.5 + 0.5) * w;
    const sy = (-tmpV.y * 0.5 + 0.5) * h;
    const d = Math.hypot(sx - px, sy - py);
    if (d < bestD) { bestD = d; best = indexToId[i]; }
  }
  return best;
}

function setHover(id) {
  if (hoveredNodeId === id) return;
  hoveredNodeId = id;
  updateHighlight();
}

function updateHover() {
  if (overlayOpen || pointer.x > 10) { setHover(null); return; }

  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObject(points, false);
  if (hits.length && hits[0].index != null) setHover(indexToId[hits[0].index]);
  else setHover(nearestScreen(110));
}

/* =======================
   Camera framing / focusing
   ======================= */

function computeBounds() {
  const min = new THREE.Vector3(+Infinity, +Infinity, +Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (const n of nodes) { min.min(n.pos); max.max(n.pos); }
  const center = min.clone().add(max).multiplyScalar(0.5);
  const radius = Math.max(1.0, center.distanceTo(max));
  return { center, radius };
}

function animateCamera(target, camPos, duration) {
  const t0 = performance.now();
  const startTarget = controls.target.clone();
  const startCam = camera.position.clone();

  (function step() {
    const t = (performance.now() - t0) / duration;
    const k = t >= 1 ? 1 : easeOutCubic(t);
    controls.target.lerpVectors(startTarget, target, k);
    camera.position.lerpVectors(startCam, camPos, k);
    if (t < 1) requestAnimationFrame(step);
  })();
}

function frameGraph(animate = true) {
  const { center, radius } = computeBounds();
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const fitDist = (radius / Math.sin(fov / 2)) * 1.18;
  const dist = THREE.MathUtils.clamp(fitDist, 10, 90);
  const dir = camera.position.clone().sub(controls.target).normalize();
  const camPos = center.clone().add(dir.multiplyScalar(dist));
  animate ? animateCamera(center, camPos, 560) : (controls.target.copy(center), camera.position.copy(camPos));
}

function focusNode(id) {
  const idx = idToIndex.get(id);
  if (idx == null) return;
  const target = nodes[idx].pos.clone();
  const dist = 2.9;
  const dir = camera.position.clone().sub(controls.target).normalize();
  const camPos = target.clone().add(dir.multiplyScalar(dist));
  animateCamera(target, camPos, 400);
}

/* =======================
   Selection
   ======================= */

function setSelected(id, keepOverlay) {
  selectedNodeId = id;
  updateHighlight();
  if (!keepOverlay) openOverlay();
  renderOverlayFor(id);
  focusNode(id);
}

/* =======================
   Render loop
   ======================= */

let last = performance.now();
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const t = now / 1000;
  const dt = (now - last) / 1000;
  last = now;

  updateHover();

  // motion: wandering constellation centers + star orbits
  updateCenters(t);
  updateNodePositions(t);

  // push positions to GPU buffer
  for (let i = 0; i < N; i++) {
    const p = nodes[i].pos;
    aPos[i * 3 + 0] = p.x;
    aPos[i * 3 + 1] = p.y;
    aPos[i * 3 + 2] = p.z;
  }
  geom.attributes.position.needsUpdate = true;

  // update strong lines
  for (const L of strongLines) {
    const ia = idToIndex.get(L.a), ib = idToIndex.get(L.b);
    const a = nodes[ia].pos, b = nodes[ib].pos;
    const arr = L.line.geometry.attributes.position.array;
    arr[0] = a.x; arr[1] = a.y; arr[2] = a.z;
    arr[3] = b.x; arr[4] = b.y; arr[5] = b.z;
    L.line.geometry.attributes.position.needsUpdate = true;
  }

  mat.uniforms.uTime.value = t;

  controls.update();
  renderer.render(scene, camera);
}
animate();

/* Resize */
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* Initial */
updateCenters(0);
updateNodePositions(0);
updateHighlight();
frameGraph(false);
