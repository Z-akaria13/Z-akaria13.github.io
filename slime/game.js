// The game itself: walking about, bumping into things, and drawing it all.
import { K, darker, threshold } from "../console/pixel-kit.js";
import { DIRS, dice, extend, hash, roman } from "./kit.js";
import { FAMILIES, METALS, SITES, THEMES, WILDS, BUILDINGS } from "./data.js";
import { DH, DW, HOME, W, canWalk, far, makeFloor, makeWorld, wayTo, wildLevel } from "./world.js";
import { bit, give, gradeOf, makeGear, metalFor, rollRarity, stats } from "./loot.js";
import * as v from "./village.js";
import { buddy, livingTick, roamer, stepTo, stride, thought } from "./minds.js";
import { battle, drawBattle, findGear } from "./battle.js";
import { DUNGEON, LAND, bubble, building, campfire, critter, entrance, icon, monster, person, siteWork } from "./sprites.js";
import { Menu, Say, bar, box, card, centre, right, wait, wrap, write } from "./ui.js";
import * as menus from "./menus.js";

export const VIEW = { w: 240, h: 176 };
const SAVE = "slime-save";
const WALKING = 1.6; // pixels a frame
const TRICKY = { grass: 0.045, forest: 0.075, stump: 0.04, hills: 0.07, sand: 0.05, swamp: 0.09, path: 0.012, bridge: 0 };
const TALKS = {
  cellar: "I'm the king of the cellar! I've got a pipe, I've got a bowl, and I've got YOU!",
  crypt: "Oh, it's you. Come to finish me off? Everyone always leaves. *sniff* Well, I'm not crying alone.",
  grotto: "I've been stuck in here with my own claws for company. You wouldn't understand. It's a shell thing.",
  library: "SHHH! That sword is three weeks overdue. The fine is your life.",
  forge: "You've finally hit me. Rock Bottom. The only way is up, and you're not going.",
  lair: "Ah, a hero. Sit down. This may take a while. It all began in the spring of my second century, when a goat..."
};

export function create({ sound, store, seed = Math.floor(Math.random() * 2 ** 31), random = Math.random }) {
  const g = {
    s: null, r: extend(random), sound, world: null, floor: null, input: null, battle: null, raiders: [], roamers: [], toasts: [], windows: [], t: 0, grace: 0, idle: 0,
    show(...w) { g.windows.push(...w); return w[0]; },
    hide(...w) { g.windows = g.windows.filter(o => !w.includes(o)); },
    toast(text, pic, ink) { if (g.quiet) return; g.toasts.push({ lines: wrap(text, pic ? 34 : 36), pic, ink, t: 0 }); if (g.toasts.length > 4) g.toasts.shift(); },
    save() { if (g.s) store(SAVE, JSON.stringify(g.s)); },
    run(flow) { g.flow = flow; g.task = null; advance(); }
  };

  // ---------- flows ----------

  // A flow is a generator that yields things to wait for (see ui.js). While one is
  // running, the world holds still; except in a fight, when the village carries on.
  function advance(value) {
    const next = g.flow.next(value);
    if (next.done) { g.flow = g.task = null; g.windows = []; g.idle = 0; } else g.task = next.value;
  }

  g.update = input => {
    g.input = input;
    g.t++;
    if (g.flow) {
      const out = g.task.update(input, g);
      if (out) advance(out.value);
      if (g.battle && g.s) worldTick();
    } else if (g.s) field(input);
    if (g.toasts.length && !g.flow) g.toasts[0].t += g.toasts.length > 1 ? 1.6 : 1;
    g.toasts = g.toasts.filter(t => t.t < 70 + t.lines.join("").length * 2.4);
    g.sound.tick?.();
  };

  function worldTick() {
    v.tickVillage(g);
    for (const f of [...g.s.folk]) livingTick(f, g);
    for (const q of g.raiders) roamer.step(q, raidEnv);
    const before = g.raiders.length;
    g.raiders = g.raiders.filter(q => !q.gone);
    if (before && !g.raiders.length) g.s.scare = Math.min(5, (g.s.scare ?? 0) + 1);
    if (g.s.torch > 0) g.s.torch--;
  }
  // Outdoors, as raiders see it
  const raidEnv = {
    r: g.r, get hero() { return g.s.at.where ? { x: -99, y: -99 } : g.s.at; }, get strength() { return 0; }, free: (x, y) => v.freeOutside(g)(x, y),
    way: (from, to) => v.route(g, from, (x, y) => Math.abs(x - to.x) + Math.abs(y - to.y) === 1),
    out: from => v.route(g, from, (x, y) => far(x, y) > 13),
    steal(q) {
      const { s, r } = g;
      const what = s.food >= s.wood ? "food" : "wood";
      const n = Math.min(s[what], r.int(3, 6));
      s[what] -= n;
      if (!n) return;
      v.news(g, "raided", { n, what });
      g.toast(`The ${v.kindOf(q.family, q.level).name} made off with ${n} ${what}`, "alarm");
    }
  };
  // Sleep through it. Stops early if there's shouting.
  g.fastForward = frames => {
    const loud = g.sound;
    g.quiet = true;
    g.sound = new Proxy({}, { get: () => () => {} });
    let n = 0;
    while (n < frames && !g.raiders.length) { worldTick(); n++; }
    g.quiet = false;
    g.sound = loud;
    return n;
  };

  // ---------- getting about ----------

  const inside = () => g.s.at.where;
  g.siteNow = n => {
    const plan = g.world.sites[n];
    const mine = g.s.sites[n];
    return { ...plan, ...mine, n, level: plan.level + mine.clears * 7, name: mine.name };
  };
  g.landHere = () => (inside() ? "floor" : g.world.get(g.s.at.x, g.s.at.y));
  g.levelHere = () => (inside() ? g.floor.level : Math.max(1, wildLevel(g.s.at.x, g.s.at.y)));
  g.familiesHere = () => (inside() ? g.floor.families : v.isNight(g.s) ? [...(WILDS[g.landHere()] ?? WILDS.grass), ...WILDS.night] : WILDS[g.landHere()] ?? WILDS.grass);
  const folkAt = (x, y) => g.s.folk.find(f => f.x === x && f.y === y && f.state !== "party" && !f.inside);
  const roamerAt = (x, y) => g.roamers.find(q => q.x === x && q.y === y);

  function freeStep(x, y) {
    if (inside()) return g.floor.is(x, y) && !g.floor.thingAt(x, y)?.solid;
    if (!canWalk(g.world.get(x, y))) return false;
    const b = v.buildingAt(g.s, x, y);
    return !(b && (v.solid(b) || b.done < 1));
  }

  function field(input) {
    const { at } = g.s;
    if (g.grace > 0) g.grace--;
    worldTick();
    if (inside()) dungeonTick();
    const met = !inside() && g.raiders.find(q => q.x === at.x && q.y === at.y);
    if (met && g.grace <= 0) return g.run(fightRaider(met));

    if (stride(at, WALKING, () => true)) { g.idle = 0; if (!at.ox && !at.oy) arrive(); if (g.flow || at.ox || at.oy) return; }
    if (input.pressed.b) { g.sound.pick(); return g.run(menus.main(g)); }
    if (input.pressed.a) return act();
    const dir = Object.keys(DIRS).filter(d => input.held[d]).sort((a, b) => input.held[a] - input.held[b])[0]; // latest key wins
    if (!dir) { g.idle++; g.bump = 0; return; }
    g.idle = 0;
    at.dir = dir;
    const [x, y] = [at.x + DIRS[dir][0], at.y + DIRS[dir][1]];
    if (!freeStep(x, y)) { bumpInto(x, y); return; }
    const someone = !inside() && folkAt(x, y);
    if (someone && (g.bump = (g.bump ?? 0) + 1) < 16) return; // lean on people and they let you by
    g.bump = 0;
    g.trail.unshift({ x: at.x, y: at.y, dir });
    g.trail.length = Math.min(g.trail.length, 4);
    stepTo(at, x, y);
    stride(at, WALKING, () => true);
  }
  function bumpInto(x, y) { if (inside() && g.floor.thingAt(x, y)?.kind === "boss" && g.t % 20 === 0) act(); }

  function arrive() { // stood on a new square
    const { s, r } = g;
    const { at } = s;
    s.steps++;
    for (const p of v.party(s)) if (p.id) buddy.step(p, g);
    if (inside()) {
      look();
      const thing = g.floor.thingAt(at.x, at.y);
      const q = roamerAt(at.x, at.y);
      if (q && g.grace <= 0) return g.run(fightRoamer(q));
      if (thing?.kind === "down") return g.run(changeFloor(1));
      if (thing?.kind === "up") return g.run(changeFloor(-1));
      return;
    }
    const door = g.world.sites.find(t => t.x === at.x && t.y === at.y);
    if (door) return g.run(enter(door.n));
    if (v.inVillage(at.x, at.y)) return;
    s.since = (s.since ?? 0) + 1;
    if (s.since > 6 && r.chance(TRICKY[g.landHere()] ?? 0.05)) { s.since = 0; g.run(ambush()); }
  }

  // ---------- fights ----------

  const crowd = () => {
    const n = g.s.party.length;
    return g.r.weighted(n === 1 ? [[1, 72], [2, 28]] : n === 2 ? [[1, 20], [2, 50], [3, 30]] : [[1, 10], [2, 30], [3, 38], [4, 22]]);
  };
  const gang = (level, families, lead) => {
    const n = level < 3 && g.s.party.length < 2 ? Math.min(2, crowd()) : crowd();
    const first = lead ?? { family: g.r.pick(families), level: Math.max(1, level - g.r.int(0, 1)) };
    const rest = Array.from({ length: n - 1 }, () => ({ family: g.r.chance(0.55) ? first.family : g.r.pick(families), level: Math.max(1, level - g.r.int(0, 2)) }));
    return [first, ...rest];
  };
  g.sceneHere = () => (inside() ? g.s.sites && g.siteNow(inside().site).theme : ({ path: "grass", stump: "grass", bridge: "sand" }[g.landHere()] ?? g.landHere()) + (v.isNight(g.s) ? "-night" : ""));

  function* swirl() { // the old square spiral
    g.sound.swirl();
    const w = g.show({ n: 0, draw(L) { this.n += 9; let k = 0; for (let ring = 0; ring < 6; ring++) for (const [x, y, dx, dy, len] of [[ring, ring, 1, 0, 15 - ring * 2], [14 - ring, ring, 0, 1, 11 - ring * 2], [14 - ring, 10 - ring, -1, 0, 15 - ring * 2], [ring, 10 - ring, 0, -1, 11 - ring * 2]]) for (let i = 0; i < len; i++) if (k++ < this.n) L.rect((x + dx * i) * 16, (y + dy * i) * 16, 16, 16, K.C0); } });
    yield wait(24);
    g.hide(w);
  }
  g.fight = function* fight(foes, opts = {}) {
    yield* swirl();
    const out = yield* battle(g, foes, { scene: g.sceneHere(), ...opts });
    g.grace = 70;
    g.s.since = 0;
    music();
    if (!out.won && !out.fled) yield* lose(out.killer);
    return out;
  };
  function* ambush() {
    const level = g.levelHere() + (v.isNight(g.s) ? 1 : 0);
    const elite = g.r.chance(0.04) ? g.r.pick(["Burly", "Gilded", "Caffeinated", "Armoured", "Overqualified"]) : null;
    const foes = gang(level, g.familiesHere());
    foes[0].elite = elite;
    yield* g.fight(foes);
  }
  function* fightRoamer(q) {
    const behind = q.state === "doze" || (["roam", "search"].includes(q.state) && g.r.chance(0.6));
    const jumped = q.state === "hunt" && DIRS[g.s.at.dir] && g.r.chance(0.2);
    const out = yield* g.fight(gang(g.floor.level, g.floor.families, { family: q.family, level: q.level, elite: q.elite }), { first: behind ? "us" : jumped ? "them" : null });
    if (out.won) g.roamers = g.roamers.filter(o => o !== q);
    else roamer.go(q, "roam", {});
  }
  function* fightRaider(q) {
    const out = yield* g.fight([{ family: q.family, level: q.level }, { family: q.family, level: Math.max(1, q.level - 1) }]);
    if (!out.won) { if (out.fled) g.grace = 120; return; }
    g.raiders = g.raiders.filter(o => o !== q);
    if (g.raiders.length) return;
    v.news(g, "routed");
    g.s.scare = 0;
    for (const f of v.villagers(g.s)) { f.like = Math.min(100, f.like + 4); f.needs.safe = Math.min(100, f.needs.safe + 20); }
    g.toast("The village is safe. For now.", "heart");
  }
  function* lose(killer) {
    const { s } = g;
    const lost = Math.floor(s.gold / 2);
    s.gold -= lost;
    v.news(g, "fell", { name: killer ?? "something" });
    leaveDungeon(true);
    for (const p of v.party(s)) { const t = stats(p); p.hp = t.hp; p.mp = t.mp; }
    s.falls = (s.falls ?? 0) + 1;
    yield wait(30);
    const friend = v.villagers(s)[0];
    yield new Say(`You wake up by the fire, ${lost} gold lighter. ${s.party.length > 1 ? `${v.party(s)[1].name} says you were very brave and quite flat.` : "Someone has drawn a moustache on you."}`, { who: friend?.name });
    g.save();
  }

  // ---------- underground ----------

  g.light = () => (g.s.torch > 0 ? 5.6 : 3.7);
  function look() { // remember what's been lit
    const { at } = g.s;
    const R = Math.ceil(g.light());
    for (let y = at.y - R; y <= at.y + R; y++) for (let x = at.x - R; x <= at.x + R; x++) if (x >= 0 && y >= 0 && x < DW && y < DH && Math.hypot(x - at.x, y - at.y) <= g.light() + 0.3) g.seen[y * DW + x] = 1;
  }
  function loadFloor(site, floor, arriveAt = "up") {
    const { s } = g;
    const place = g.siteNow(site);
    g.floor = makeFloor(place, floor);
    const gone = s.sites[site].opened[floor] ?? [];
    for (const t of g.floor.things) if (gone.includes(t.id)) spend(t);
    const spot = arriveAt === "down" ? g.floor.things.find(t => t.kind === "down") ?? g.floor.up : g.floor.up;
    Object.assign(s.at, { x: spot.x, y: spot.y, ox: 0, oy: 0, dir: "down", where: { site, floor } });
    g.trail = [];
    g.seen = (g.seenBy[`${site}:${floor}`] ??= new Uint8Array(DW * DH));
    g.roamers = [];
    for (let i = 0; i < 5; i++) spawn();
    const rich = g.floor.things.find(t => t.rich && !t.open);
    if (rich) { // the good chest has a minder
      const near = Object.values(DIRS).map(([a, b]) => [rich.x + a, rich.y + b]).find(([x, y]) => roamFree(x, y) && (x !== s.at.x || y !== s.at.y));
      if (near) g.roamers.push(v.newRoamer(g.r, { family: g.r.pick(g.floor.families), level: g.floor.level + 1, x: near[0], y: near[1], state: "doze", elite: g.r.pick(["Burly", "Armoured", "Overqualified"]) }));
    }
    s.sites[site].deepest = Math.max(s.sites[site].deepest ?? 1, floor);
    g.grace = 60;
    look();
  }
  function spend(t) { // used up things stay used up
    if (t.kind === "chest") t.open = true;
    if (t.kind === "vein" || t.kind === "boss") { t.kind = "gone"; t.solid = false; }
    if (t.kind === "fountain") t.dry = true;
  }
  function used(t) {
    const { site, floor } = inside();
    (g.s.sites[site].opened[floor] ??= []).push(t.id);
    spend(t);
  }
  const roamFree = (x, y, looking) => g.floor.is(x, y) && !(g.floor.thingAt(x, y)?.solid) && (looking || (!["up", "down"].includes(g.floor.thingAt(x, y)?.kind) && !roamerAt(x, y)));
  function spawn() {
    const { r, floor, s } = g;
    for (let t = 0; t < 40; t++) {
      const room = r.pick(floor.rooms);
      const [x, y] = [r.int(room.x, room.x + room.w - 1), r.int(room.y, room.y + room.h - 1)];
      if (!roamFree(x, y) || Math.abs(x - s.at.x) + Math.abs(y - s.at.y) < 8) continue;
      g.roamers.push(v.newRoamer(r, { family: r.pick(floor.families), level: Math.max(1, floor.level - r.int(0, 1)), x, y, state: r.chance(0.35) ? "doze" : "roam" }));
      return;
    }
  }
  const denEnv = {
    r: g.r, get hero() { return g.s.at; }, get strength() { return g.s.hero.level; }, free: roamFree,
    way: (from, to) => wayTo(g.floor, from, to, (x, y) => (x !== to.x || y !== to.y) && !!roamerAt(x, y))
  };
  function dungeonTick() {
    if (g.t % 900 === 0 && g.roamers.length < 6) spawn(); // they never run out. That's the job.
    for (const q of g.roamers) {
      if (g.grace > 0 && q.state === "hunt") continue;
      const was = q.state;
      roamer.step(q, denEnv);
      if (q.state === "hunt" && was !== "hunt" && was !== "search") g.sound.spotted();
    }
    if (g.grace > 0 || g.flow) return;
    const q = g.roamers.find(o => (o.x === g.s.at.x && o.y === g.s.at.y && Math.abs(o.ox) + Math.abs(o.oy) < 7));
    if (q) g.run(fightRoamer(q));
  }

  function* enter(n) {
    const { s } = g;
    const mine = s.sites[n];
    const today = v.dayOf(s);
    if (mine.day !== today) { mine.day = today; mine.seed = hash(s.seed, n, today, mine.clears); mine.opened = {}; g.seenBy = {}; } // it rearranges itself every night
    const place = g.siteNow(n);
    let from = 1;
    s.back = { x: place.x, y: place.y + 1 };
    if ((mine.deepest ?? 1) > 1) {
      const menu = new Menu([{ text: "Walk in", value: 1 }, { text: `Climb down your rope to floor ${mine.deepest}`, value: mine.deepest }], { x: 8, y: 60, title: place.name.slice(0, 34) });
      const pick = yield menu;
      if (!pick) { leaveDungeon(); return; }
      from = pick;
    }
    yield* fade(() => loadFloor(n, from));
    music();
    yield* plaque(place.name, `Floor ${from} of ${place.floors}   Level ${g.floor.level}`);
  }
  function* changeFloor(by) {
    const { site, floor } = inside();
    g.sound.stairs();
    if (floor + by < 1) { yield* fade(() => leaveDungeon()); music(); return; }
    yield* fade(() => loadFloor(site, floor + by, by < 0 ? "down" : "up"));
    if (by < 0) return;
    if (floor + by === g.siteNow(site).floors || floor + by > (g.s.sites[site].told ?? 1)) { g.s.sites[site].told = floor + by; if (g.r.chance(0.6)) v.news(g, "deep", { floor: floor + by, place: g.siteNow(site).name }); }
    yield* plaque(`Floor ${floor + by}`, g.floor.last ? "Something large is breathing" : `Level ${g.floor.level}`);
  }
  function leaveDungeon(home) {
    const { s } = g;
    const spot = home ? { x: HOME.x, y: HOME.y + 1 } : s.back ?? { x: HOME.x, y: HOME.y + 1 };
    const was = inside();
    Object.assign(s.at, { x: spot.x, y: spot.y, ox: 0, oy: 0, dir: "down", where: null });
    if (was && s.sites[was.site].beaten) { // somebody else moves in
      const m = s.sites[was.site];
      Object.assign(m, { beaten: false, clears: m.clears + 1, day: 0, opened: {}, tips: [], deepest: 1, told: 1 });
      m.name = THEMES[SITES[was.site].theme].names[m.clears % THEMES[SITES[was.site].theme].names.length] + (m.clears >= THEMES[SITES[was.site].theme].names.length ? roman(m.clears + 1) : "");
    }
    g.floor = null;
    g.roamers = [];
    g.trail = [];
    g.grace = 40;
  }
  g.leave = function* leave(home) { yield* fade(() => leaveDungeon(home)); music(); g.save(); };
  function* fade(then) {
    const w = g.show({ n: 0, by: 1, draw(L) { this.n = Math.max(0, Math.min(12, this.n + this.by)); for (let i = 0; i < L.px.length; i++) if (threshold(i % L.w, (i / L.w) | 0) < this.n / 12) L.px[i] = K.C0; } });
    yield wait(13);
    then();
    w.by = -1;
    yield wait(12);
    g.hide(w);
  }
  g.fade = fade;
  function* plaque(title, below) {
    const w = g.show({ draw(L) { const n = Math.max(title.length, below.length) * 6 + 22; box(L, (240 - n) >> 1, 26, n, 32); centre(L, 120, 34, title, K.Y2); centre(L, 120, 45, below, K.C6); } });
    yield wait(75);
    g.hide(w);
  }

  // ---------- the A button ----------

  function act() {
    const { s } = g;
    const { at } = s;
    const [dx, dy] = DIRS[at.dir];
    const [x, y] = [at.x + dx, at.y + dy];
    if (inside()) {
      const t = g.floor.thingAt(x, y);
      if (t && t.kind !== "gone") {
        if (t.kind === "chest" && !t.open) return g.run(openChest(t));
        if (t.kind === "vein") return g.run(mine(t));
        if (t.kind === "fountain") return g.run(drink(t));
        if (t.kind === "boss") return g.run(meetBoss(t));
      }
      return g.run(menus.askParty(g));
    }
    const f = folkAt(x, y) ?? folkAt(at.x, at.y);
    if (f) { f.dir = { up: "down", down: "up", left: "right", right: "left" }[at.dir]; return g.run(menus.talk(g, f)); }
    const b = v.buildingAt(s, x, y);
    if (b) return g.run(menus.building(g, b));
    const land = g.world.get(x, y);
    if (land === "forest") return chop(x, y);
    if (land === "rock" || land === "hills") return dig(x, y);
    g.run(menus.askParty(g));
  }
  function chop(x, y) {
    const key = y * W + x;
    g.sound.chop();
    g.jolt = { x, y, t: 8 };
    g.hits = g.hits?.key === key ? { key, n: g.hits.n + 1 } : { key, n: 1 };
    if (g.hits.n < 3) return;
    g.hits = null;
    const n = g.r.int(2, 4);
    g.s.wood += n;
    setLand(x, y, "stump");
    g.toast(`+${n} wood`, "wood");
  }
  function dig(x, y) {
    const key = y * W + x;
    if (g.s.dug[key]) { g.toast("Nothing left here till tomorrow", "stone"); return; }
    g.sound.dig();
    g.jolt = { x, y, t: 8 };
    g.hits = g.hits?.key === key ? { key, n: g.hits.n + 1 } : { key, n: 1 };
    if (g.hits.n < 3) return;
    g.hits = null;
    g.s.dug[key] = 1;
    const n = g.r.int(1, 3);
    g.s.stone += n;
    g.toast(`+${n} stone`, "stone");
    if (g.r.chance(0.2)) { const m = metalFor(g.levelHere()); give(g.s.ore, m); g.toast(`Found ${METALS[m].ore}`, "ore", METALS[m].ink); }
  }
  function setLand(x, y, land) { g.world.set(x, y, land); g.s.edits[y * W + x] = land; }
  g.setLand = setLand;

  const plain = function* (text) { yield new Say(text); };
  function* openChest(t) {
    const { s, r, floor } = g;
    g.sound.chest();
    if (t.mimic) {
      yield* plain("The chest opens. It has teeth!");
      used(t);
      const out = yield* g.fight([{ family: "mimic", level: floor.level + 1 }]);
      if (!out.won) return;
      yield* findGear(g, makeGear(r, floor.level + 1, { rarity: rollRarity(r, 40, 1) }), plain);
      return;
    }
    used(t);
    if (t.rich) {
      const gold = Math.round(r.near(20 + floor.level * 14, 0.3));
      s.gold += gold;
      yield* plain(`${gold} gold, and something wrapped in cloth.`);
      return yield* findGear(g, makeGear(r, floor.level + 1, { rarity: rollRarity(r, 60, 2) }), plain);
    }
    const what = r.weighted([["gear", 36], ["gold", 26], ["bits", 16], ["goods", 14], ["ore", 14]]);
    if (what === "gear") return yield* findGear(g, makeGear(r, floor.level, { rarity: rollRarity(r, 10) }), plain);
    if (what === "gold") { const n = Math.round(r.near(10 + floor.level * 7, 0.4)); s.gold += n; return yield* plain(`${n} gold! Finders keepers.`); }
    if (what === "bits") { const key = `${r.pick(floor.families)}:${gradeOf(floor.level)}`; const n = r.int(2, 3); give(s.bits, key, n); return yield* plain(`${n} ${bit(key).name}. Someone was collecting these.`); }
    if (what === "ore") { const m = metalFor(floor.level); const n = r.int(2, 3); give(s.ore, m, n); return yield* plain(`${n} ${METALS[m].ore}. Heavy.`); }
    const k = r.weighted([["herb", 5], ["salts", 2], ["scone", 3], ["torch", 3]]);
    const n = k === "herb" ? 2 : 1;
    give(s.goods, k, n);
    yield* plain({ herb: "Two bunches of Medicinal Kale, still crisp.", salts: "Smelling Salts. They work through the bottle.", scone: "A Homeward Scone. Slightly stale, still magic.", torch: "A torch. Your eyebrows are nervous." }[k]);
  }
  function* mine(t) {
    for (let i = 0; i < 3; i++) { g.sound.dig(); g.jolt = { x: t.x, y: t.y, t: 6 }; yield wait(12); }
    used(t);
    const m = metalFor(g.floor.level);
    const n = g.r.int(1, 3);
    give(g.s.ore, m, n);
    g.s.stone += g.r.int(1, 2);
    g.toast(`+${n} ${METALS[m].ore}`, "ore", METALS[m].ink);
  }
  function* drink(t) {
    if (t.dry) return yield* plain("The fountain has been drunk dry. By you.");
    used(t);
    g.sound.heal();
    for (const p of v.party(g.s)) { const q = stats(p); p.hp = q.hp; p.mp = q.mp; }
    yield* plain("It tastes of coins and wishes. Everyone is as good as new!");
  }
  function* meetBoss(t) {
    const { s } = g;
    const { site } = inside();
    const place = g.siteNow(site);
    const [name, family] = THEMES[place.theme].boss;
    const called = name + roman(place.clears + 1).replace(/^ I$/, "");
    yield new Say(place.clears ? "You again? Well. Not YOU again, you beat my predecessor. But I've read about you." : TALKS[place.theme], { who: called });
    const out = yield* g.fight([{ family, level: g.floor.level + 1, boss: true, name: called }]);
    if (!out.won) return;
    used(t);
    s.sites[site].beaten = true;
    s.beaten = (s.beaten ?? 0) + 1;
    v.news(g, "boss", { name: called });
    v.news(g, "boss", { name: called });
    for (const f of s.folk) f.like = Math.min(100, f.like + 6);
    if (place.theme === "lair" && !s.ended) { s.ended = true; yield* ending(called); }
    const go = yield* menus.ask(g, `${called} is no more. A draught blows from somewhere, and it smells of soup. Head home?`, ["Home", "Stay a bit"]);
    if (go === 0) yield* g.leave(true);
  }
  function* ending(name) {
    const { s } = g;
    g.sound.music("title");
    yield* fade(() => {});
    yield card((L, t) => {
      L.rect(0, 0, 240, 176, K.C0);
      centre(L, 120, 16, "THE END", K.Y2);
      centre(L, 120, 28, "(of the story. You can keep the shovel.)", K.C5);
      wrap(`${name} fell mid-anecdote on day ${v.dayOf(s)}, after ${s.wins} fights, ${s.falls ?? 0} naps in the dirt, and a village of ${s.folk.length}. Nobody ever found out about the goat.`, 36).forEach((l, i) => centre(L, 120, 48 + i * 11, l, K.P6));
      v.party(s).forEach((p, i) => L.blit(person(p.look, "down", (t >> 4) % 2), 112 + (i - (s.party.length - 1) / 2) * 24, 118));
      if (t > 60) centre(L, 120, 154, "Harder things are moving in.", K.C6);
    });
    music();
  }

  // ---------- starting up ----------

  function music() {
    const { s } = g;
    if (!s) return;
    if (inside()) g.sound.music(g.siteNow(inside().site).theme === "lair" ? "lair" : "dungeon");
    else g.sound.music(v.isNight(s) ? "night" : v.inVillage(s.at.x, s.at.y) ? "village" : "wild");
  }
  g.music = music;

  g.begin = (look, name) => {
    const s = g.s = {
      v: 1, seed, serial: 100, clock: v.HOUR * 8, steps: 0, wins: 0, gold: 40, wood: 14, stone: 4, food: 10,
      hero: { id: 0, name, calling: "hero", trait: "cheerful", look, level: 1, exp: 0, gear: { hand: null, body: null, off: null, head: null, charm: null }, pals: {}, needs: { food: 100, rest: 100, fun: 100, safe: 100 }, state: "party" },
      party: [0], folk: [], built: [], edits: {}, dug: {}, bits: {}, ore: { 0: 3 }, goods: { herb: 3, scone: 1, torch: 1 }, soups: [], gear: [], buffs: {}, kills: {}, news: [], torch: 0,
      sites: SITES.map(p => ({ clears: 0, opened: {}, tips: [], deepest: 1, name: THEMES[p.theme].names[0] })), at: { x: HOME.x, y: HOME.y + 2, ox: 0, oy: 0, dir: "up", where: null }, tactic: "steady", nextRaid: 3, speed: 0
    };
    const fresh = dice(hash(seed, 9));
    seed = Math.floor(random() * 2 ** 31); // so the next new game is somewhere else
    s.hero.gear.hand = makeGear(fresh, 1, { type: "sword", rarity: 0 });
    s.gear.push(makeGear(fresh, 1, { type: "robe" }));
    const t = stats(s.hero);
    s.hero.hp = t.hp;
    s.hero.mp = t.mp;
    wake();
    s.built.push({ id: 1, type: "camp", x: HOME.x, y: HOME.y, level: 1, done: 1 });
    for (const [dx, dy] of [[-4, -3], [3, -4], [-4, 1], [3, 2], [-5, -5]]) { // the first hut goes wherever it fits
      for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) if (g.world.get(HOME.x + dx + i, HOME.y + dy + j) === "forest") setLand(HOME.x + dx + i, HOME.y + dy + j, "grass");
      if (v.canPlace(g, "hut", HOME.x + dx, HOME.y + dy)) { v.place(g, "hut", HOME.x + dx, HOME.y + dy).done = 1; break; }
    }
    v.newFolk(g, { calling: "medic", trait: "nervous", x: HOME.x - 1, y: HOME.y + 1 }).like = 45;
    v.newFolk(g, { calling: "bruiser", trait: "cheerful", x: HOME.x + 2, y: HOME.y });
    v.settle(s);
    g.save();
  };
  function wake() { // everything that's worked out rather than saved
    const { s } = g;
    g.world = makeWorld(s.seed);
    for (const [k, land] of Object.entries(s.edits)) g.world.set(+k % W, Math.floor(+k / W), land);
    g.seenBy = {};
    g.trail = [];
    g.raiders = [];
    g.roamers = [];
    g.toasts = [];
    for (const f of s.folk) if (f.state !== "party") { f.state = "idle"; f.path = null; f.ox = f.oy = 0; f.inside = false; }
    if (s.at.where) { const { x, y } = s.at; loadFloor(s.at.where.site, s.at.where.floor); if (g.floor.is(x, y) && !g.floor.thingAt(x, y)?.solid) Object.assign(s.at, { x, y }); look(); }
  }
  g.load = () => {
    try {
      const s = JSON.parse(store(SAVE));
      if (s?.v !== 1) return false;
      g.s = s;
      wake();
      return true;
    } catch { return false; }
  };
  g.hasSave = () => { try { return JSON.parse(store(SAVE))?.v === 1; } catch { return false; } };
  g.home = () => g.run(menus.title(g, music));

  g.draw = L => {
    if (g.battle) drawBattle(L, g, g.task);
    else if (g.s && !g.onTitle) drawField(L, g);
    else L.rect(0, 0, L.w, L.h, K.C0);
    for (const w of g.windows) w.draw(L, w === g.task);
    if (g.task?.draw && !g.windows.includes(g.task) && !(g.battle && (g.battle.menu === g.task || g.battle.menus?.includes(g.task)))) g.task.draw(L, true);
  };
  return g;
}

// ==========================================
// THE PICTURE
// ==========================================

function drawField(L, g) {
  const { s } = g;
  const { at } = s;
  const eye = g.eye ?? at; // the building cursor borrows the camera
  const camX = Math.round(eye.x * 16 + eye.ox) - 112;
  const camY = Math.round(eye.y * 16 + eye.oy) - 80;
  const under = !!at.where;
  const theme = under && THEMES[g.siteNow(at.where.site).theme];
  const beat = (g.t >> 4) & 1;
  const on = (x, y) => [x * 16 - camX, y * 16 - camY];
  const x0 = Math.floor(camX / 16);
  const y0 = Math.floor(camY / 16);
  const props = []; // things with a front and a back, painted from the top of the screen down

  L.rect(0, 0, L.w, L.h, K.C0);
  for (let y = y0; y <= y0 + 11; y++) for (let x = x0; x <= x0 + 15; x++) {
    let [px, py] = on(x, y);
    const v4 = hash(x, y * 31) % 4;
    if (g.jolt?.x === x && g.jolt?.y === y && g.jolt.t > 0) px += g.jolt.t-- % 2 ? 1 : -1;
    if (under) {
      const { floor } = g;
      if (x < 0 || y < 0 || x >= DW || y >= DH || !g.seen[y * DW + x]) continue;
      if (floor.is(x, y)) L.blit(DUNGEON.floor(theme.floor, v4), px, py);
      else L.blit(floor.is(x, y + 1) ? DUNGEON.wall(theme.wall, v4 === 1 && (x & 3) === 1 ? 1 : 0) : DUNGEON.roof(theme.wall), px, py);
      const t = floor.thingAt(x, y);
      if (!t || t.kind === "gone") continue;
      if (t.kind === "down" || t.kind === "up") L.blit(DUNGEON[t.kind](theme.floor), px, py);
      if (t.kind === "chest") L.blit(DUNGEON.chest(t.rich ? "violet" : "brown", t.open ? 1 : 0), px, py);
      if (t.kind === "vein") L.blit(DUNGEON.vein(METALS[metalFor(floor.level)].ink), px, py);
      if (t.kind === "fountain") L.blit(DUNGEON.fountain(t.dry ? 0 : beat), px, py);
      if (t.kind === "boss") { const [, family] = theme.boss; const pic = monster(family, FAMILIES[family].tiers[Math.floor(floor.level / 5) % 6][1], undefined, false); props.push([y, () => L.blit(pic, px - 16, py - 32 + beat)]); }
    } else {
      const land = g.world.get(x, y);
      const b = v.buildingAt(s, x, y);
      const look = land === "sea" ? LAND.sea((g.t >> 5) & 3) : land === "forest" || land === "rock" ? LAND[land](v4 & 1) : land === "grass" ? LAND.grass(hash(x * 5, y) % 13 === 0 ? 3 : v4 % 3) : LAND[land](v4);
      L.blit(look, px, py);
      if (b && b.x === x && b.y === y) sketch(b, px, py);
      if (g.world.sites.length) { const t = g.world.sites.find(q => q.x === x && q.y === y); if (t) L.blit(entrance(t.theme, THEMES[t.theme].wall, s.sites[t.n].clears > 0), px, py); }
    }
  }
  // buildings that start off the left or top edge
  if (!under) for (const b of s.built) if (b.x === x0 - 1 || b.y === y0 - 1) if (b.x >= x0 - 1 && b.x <= x0 + 15 && b.y >= y0 - 1 && b.y <= y0 + 11) sketch(b, ...on(b.x, b.y));

  function sketch(b, px, py) {
    const flat = b.type === "patch" || b.type === "flowers";
    const n = v.sizeOf(b.type);
    const paint = () => {
      if (b.done < 1) { L.blit(siteWork(n === 1), px, py); L.rect(px + 2, py + n * 16 - 5, n * 16 - 4, 3, K.C0); L.rect(px + 2, py + n * 16 - 5, Math.round((n * 16 - 4) * b.done), 3, K.G3); return; }
      if (b.type === "camp") return L.blit(campfire(beat), px, py);
      L.blit(building(b.type, BUILDINGS[b.type].roof, b.level), px, py);
      if (b.type === "smithy" && s.folk.some(f => f.post === b.id && f.state === "work")) for (let i = 0; i < 3; i++) { const k = (g.t / 3 + i * 12) % 36; L.disc(px + 26 + Math.round(Math.sin(k / 6) * 2), Math.round(py - k / 2), 1 + k / 14, threshold(i, g.t >> 3) < 0.5 ? K.C5 : K.C4); }
      if (s.folk.some(f => f.inside && f.home === b.id)) L.blit(icon("zzz"), px + 20, py - 4 - ((g.t >> 4) & 3));
    };
    if (flat && b.done >= 1) paint();
    else props.push([b.y + n - 1, paint]);
  }

  const stand = (pic, x, y, ox, oy, head) => {
    const px = Math.round(x * 16 + ox) - camX;
    const py = Math.round(y * 16 + oy) - camY - 3;
    if (px < -16 || py < -20 || px > L.w || py > L.h) return;
    props.push([y + oy / 16 + 0.01, () => {
      L.each(px + 3, py + 14, 10, 3, (i, j, now) => (threshold(i, j) < 0.6 && now !== K.C0 ? darker[now] : undefined));
      L.blit(pic, px, py);
      if (head) props.late.push(() => L.blit(head, px, py - 16));
    }]);
  };
  props.late = [];
  const step = f => (f.ox || f.oy ? (g.t >> 3) & 1 : 0);
  if (!under) {
    for (const f of s.folk) if (f.state !== "party" && !f.inside) { const idea = thought(f, g); stand(person(f.look, f.dir, f.state === "work" || f.state === "build" ? beat : step(f)), f.x, f.y, f.ox, f.oy, idea && bubble(idea)); }
    for (const q of g.raiders) { const k = v.kindOf(q.family, q.level); stand(critter(q.family, k.ink), q.x, q.y, q.ox, q.oy - beat, null); }
  } else {
    for (const q of g.roamers) {
      if (Math.hypot(q.x - at.x, q.y - at.y) > g.light() + 0.6) continue;
      const k = v.kindOf(q.family, q.level);
      stand(critter(q.family, k.ink, q.elite ? "yellow" : undefined), q.x, q.y, q.ox, q.oy - (q.state === "doze" ? 0 : beat), q.state === "doze" ? bubble("zzz") : q.state === "hunt" && q.alert > 0 ? bubble("alarm") : q.state === "search" ? bubble("what") : null);
    }
  }
  // the party, in a line behind you
  const part = Math.max(Math.abs(at.ox), Math.abs(at.oy)) / 16;
  v.party(s).forEach((p, i) => {
    if (i === 0) return stand(person(p.look, at.dir, at.ox || at.oy ? (g.t >> 3) & 1 : 0), at.x, at.y, at.ox, at.oy);
    const here = g.trail[i - 1] ?? g.trail.at(-1);
    if (!here) return;
    const from = g.trail[i] ?? here;
    stand(person(p.look, here.dir, part ? (g.t >> 3) & 1 : 0), here.x, here.y, (from.x - here.x) * 16 * part, (from.y - here.y) * 16 * part);
  });
  props.sort((a, b) => a[0] - b[0]).forEach(p => p[1]());
  props.late.forEach(p => p());

  if (under) torchlight(L, g);
  else dusk(L, s, camX, camY, g);
  hud(L, g);
}

// Only what's near the flame is bright. Places you've been stay, dimly.
function torchlight(L, g) {
  const R = g.light() * 16 + (Math.sin(g.t / 7) + Math.sin(g.t / 3.1)) * 1.4;
  const near = (R - 17) ** 2;
  const edge = R ** 2;
  for (let y = 0, n = 0; y < L.h; y++) for (let x = 0; x < L.w; x++, n++) {
    const d = (x - 120) ** 2 + ((y - 87) * 1.06) ** 2;
    if (d < near) continue;
    const t = threshold(x, y);
    if (d < edge) { if (t < (d - near) / (edge - near)) L.px[n] = darker[L.px[n]]; } else { const p = darker[darker[L.px[n]]]; L.px[n] = t < 0.45 ? K.C0 : p; }
  }
}
function dusk(L, s, camX, camY, g) {
  const h = v.hourOf(s);
  const dark = h < 5 || h >= 21.5 ? 1 : h < 7 ? (7 - h) / 2 : h > 19.5 ? (h - 19.5) / 2 : 0;
  if (dark <= 0) return;
  const lamps = [[HOME.x * 16 + 8 - camX, HOME.y * 16 + 8 - camY, 62], ...s.built.filter(b => b.done >= 1 && v.sizeOf(b.type) === 2 && b.type !== "patch" && b.type !== "quarry").map(b => [b.x * 16 + 16 - camX, b.y * 16 + 26 - camY, 26])].filter(([x, y, r]) => x > -r && y > -r && x < L.w + r && y < L.h + r);
  if (!v.inVillage(s.at.x, s.at.y)) lamps.push([120, 87, 44]);
  const flick = Math.sin(g.t / 9) * 2;
  for (let by = 0; by < L.h; by += 4) for (let bx = 0; bx < L.w; bx += 4) { // light is worked out per 4 x 4 block, the dither per pixel
    let near = 0;
    for (const [lx, ly, r] of lamps) { const d = 1.25 - Math.hypot(bx + 2 - lx, by + 2 - ly) / (r + flick); if (d > near) near = d; }
    const gloom = dark - near;
    if (gloom <= 0) continue;
    for (let y = by; y < by + 4; y++) for (let x = bx; x < bx + 4; x++) {
      const t = threshold(x, y);
      const n = y * L.w + x;
      if (t < gloom) L.px[n] = darker[L.px[n]];
      if (t < gloom - 0.62) L.px[n] = darker[L.px[n]];
    }
  }
}

function hud(L, g) {
  const { s } = g;
  if (g.idle > 26 && !g.flow) {
    const team = v.party(s);
    const h = 13 + team.length * 21;
    box(L, 6, 6, 88, h);
    team.forEach((p, i) => {
      const t = stats(p);
      const y = 12 + i * 21;
      const low = p.hp < t.hp * 0.3;
      write(L, 13, y, p.name.slice(0, 8), p.hp <= 0 ? K.C5 : K.P6);
      right(L, 88, y, `L${p.level}`, K.C6);
      bar(L, 13, y + 9, 40, p.hp / t.hp, low ? [K.O0, K.O2, K.O3] : [K.G1, K.G2, K.G3]);
      bar(L, 13, y + 13, 40, t.mp ? p.mp / t.mp : 0, [K.B0, K.B1, K.B2]);
      right(L, 88, y + 9, p.hp, low ? K.O3 : K.C6);
    });
    const hour = Math.floor(v.hourOf(s));
    const clock = `Day ${v.dayOf(s)} ${String(hour).padStart(2, "0")}:00`;
    const near = !s.at.where && v.inVillage(s.at.x, s.at.y);
    const rows = [["gold", s.gold], ...(near ? [["wood", s.wood], ["stone", s.stone], ["food", s.food], ["heart", `${s.folk.length}/${v.beds(s)}`]] : [])];
    box(L, 150, 6, 84, 20 + rows.length * 11);
    write(L, 157, 12, clock.slice(0, 12), K.C6);
    rows.forEach(([k, n], i) => { L.blit(icon(k), 157, 21 + i * 11); right(L, 228, 23 + i * 11, n); });
    if (near && !s.tipped && !g.toasts.length) { box(L, 30, 150, 180, 20); centre(L, 120, 157, g.desktop ? "Z: talk, use   X: menu" : "A: talk, use   B: menu", K.Y2); }
  }
  let y = 170;
  const t = g.toasts[0];
  if (t && !g.flow) {
    const n = Math.max(...t.lines.map(l => l.length)) * 6 + 14 + (t.pic ? 13 : 0);
    const h = t.lines.length * 10 + 11;
    const rise = t.t < 6 ? 6 - t.t : 0;
    y -= h - rise;
    box(L, (L.w - n) >> 1, y, n, h);
    if (t.pic) L.blit(icon(t.pic, t.ink), ((L.w - n) >> 1) + 6, y + 5);
    t.lines.forEach((l, i) => write(L, ((L.w - n) >> 1) + (t.pic ? 20 : 8), y + 6 + i * 10, l));
  }
}
