// Four little state machines: villagers, things in the dark, friends on the road,
// and everybody once a fight starts. See machine() in kit.js for how to read them.
import { DIRS, facing, machine } from "./kit.js";
import { HOME, canWalk, far } from "./world.js";
import { bit, give, spellsOf, stats, gradeOf } from "./loot.js";
import { BUILDINGS, SPELLS } from "./data.js";
import * as v from "./village.js";

// One step along whatever path they're on. False once there's nothing left to walk.
export function stride(me, speed, free) {
  if (me.ox || me.oy) {
    me.ox -= Math.sign(me.ox) * Math.min(speed, Math.abs(me.ox));
    me.oy -= Math.sign(me.oy) * Math.min(speed, Math.abs(me.oy));
    return true;
  }
  const next = me.path?.[0];
  if (!next) return false;
  if (!free(...next)) { me.path = null; me.lost = true; return false; }
  me.path.shift();
  stepTo(me, ...next);
  return true;
}
export function stepTo(me, x, y) {
  me.dir = facing(x - me.x, y - me.y);
  me.ox = (me.x - x) * 16;
  me.oy = (me.y - y) * 16;
  me.x = x;
  me.y = y;
}

// ==========================================
// VILLAGERS
// ==========================================

// Walk somewhere, then become something. `aim` returns a test for the right square.
const trip = (aim, then, { speed = 0.7, next = [], lost = "idle" } = {}) => ({
  enter(me, g) {
    const there = aim(me, g);
    me.path = there && v.route(g, me, there);
    me.lost = !me.path;
  },
  tick(me, g) {
    if (!me.path && !me.ox && !me.oy) return lost;
    if (!stride(me, speed, v.freeOutside(g))) return me.lost ? lost : then;
  },
  next
});
const beside = b => b && ((x, y) => v.isFront(b, x, y));
const byFire = (x, y) => { const d = Math.abs(x - HOME.x) + Math.abs(y - HOME.y); return d === 1 || (d === 2 && x !== HOME.x && y !== HOME.y); };
const atWork = (me, g) => v.workplace(g.s, me);
const site = g => g.s.built.find(b => b.done < 1);
const restless = (me, g) => !v.isNight(g.s) && me.needs.rest > 95;

// What pulls people away from what they're doing, most urgent first
const URGES = [
  ["flee", (me, g) => g.raiders.length && me.job !== "guard"],
  ["defend", (me, g) => g.raiders.length && me.job === "guard"],
  ["toBed", (me, g) => me.needs.rest < 12 || (v.isNight(g.s) && me.needs.rest < 85 && me.job !== "guard")],
  ["toEat", (me, g) => me.needs.food < 38 && g.s.food > 0],
  ["toFun", me => me.needs.fun < 25]
];

const VILLAGER = {
  idle: {
    next: URGES,
    tick(me, g) {
      if (me.since < 30) return;
      const spare = !me.job || !v.villagers(g.s).some(f => !f.job);
      if (site(g) && spare) return "toSite";
      if (me.job === "guard" && atWork(me, g)) return "patrol";
      if (v.isEvening(g.s)) return me.needs.fun < 92 ? "toFun" : "wander"; // tools down
      return me.job && atWork(me, g) ? "toWork" : "wander";
    }
  },
  wander: {
    ...trip((me, g) => { const [tx, ty] = [HOME.x + g.r.int(-6, 6), HOME.y + g.r.int(-5, 6)]; return (x, y) => x === tx && y === ty && v.freeOutside(g)(x, y); }, "loiter", { speed: 0.5, lost: "loiter" }),
    next: [...URGES, ["chat", (me, g) => me.since % 40 === 0 && findChat(me, g)]]
  },
  loiter: { next: [...URGES, ["chat", (me, g) => me.since % 40 === 0 && findChat(me, g)], ["idle", me => me.since > 150]] },

  toWork: trip((me, g) => {
    const b = atWork(me, g);
    if (me.job !== "lumberer") return beside(b);
    const tree = (x, y) => g.world.get(x, y) !== "forest" && Object.values(DIRS).some(([a, c]) => g.world.get(x + a, y + c) === "forest");
    return b && ((x, y) => tree(x, y) && far(x, y) < 15 && !v.buildingAt(g.s, x, y));
  }, "work", { next: URGES.slice(0, 4) }),
  work: {
    next: [...URGES, ["idle", (me, g) => v.isEvening(g.s) && me.job !== "barkeep"]],
    tick(me, g) {
      if (!atWork(me, g)) return "idle";
      if (me.since < 420) return;
      if (me.job === "lumberer") return "haul";
      v.produce(g, me, atWork(me, g));
      me.since = 0;
      if (g.r.chance(0.25)) return "idle";
    }
  },
  haul: trip((me, g) => beside(atWork(me, g)), "drop", { speed: 0.55, next: URGES.slice(0, 2) }),
  drop: { tick(me, g) { if (me.since < 30) return; if (atWork(me, g)) v.produce(g, me, atWork(me, g)); return "idle"; } },

  toSite: trip((me, g) => { const b = site(g); return b && ((x, y) => !v.covers(b, x, y) && x >= b.x - 1 && y >= b.y - 1 && x <= b.x + v.sizeOf(b.type) && y <= b.y + v.sizeOf(b.type)); }, "build", { next: URGES.slice(0, 4), lost: "wander" }),
  build: {
    next: URGES,
    tick(me, g) {
      const b = site(g);
      if (!b) return "idle";
      if (me.since % 60 === 0) v.hammer(g, b, me.knack === "smith" ? 1 : 0.6);
      if (me.since > 600) return "idle";
    }
  },

  toEat: trip((me, g) => beside(g.r.pick(v.standing(g.s, "pub").concat([]))) ?? byFire, "eat", { next: URGES.slice(0, 2) }),
  eat: {
    next: URGES.slice(0, 2),
    enter(me, g) { if (g.s.food > 0) { g.s.food--; me.ate = true; } else me.ate = false; },
    tick(me) { if (!me.ate) return "wander"; me.needs.food = Math.min(100, me.needs.food + 0.4); if (me.since > 170) return "idle"; }
  },

  toFun: trip((me, g) => { const fun = [...v.standing(g.s, "pub"), ...v.standing(g.s, "flowers")]; return fun.length ? beside(g.r.pick(fun)) : byFire; }, "fun", { next: URGES.slice(0, 4) }),
  fun: {
    next: [...URGES.slice(0, 4), ["chat", (me, g) => me.since % 60 === 0 && findChat(me, g)]],
    tick(me, g) {
      const near = [...v.standing(g.s, "pub"), ...v.standing(g.s, "flowers")].some(b => v.isFront(b, me.x, me.y));
      me.needs.fun = Math.min(100, me.needs.fun + (near ? 0.2 : 0.09));
      if (me.needs.fun > 88 || me.since > 700) return "idle";
    }
  },
  chat: {
    next: URGES.slice(0, 2),
    enter(me, g) { const o = v.folkById(g.s, me.with); if (o) me.dir = facing(o.x - me.x, o.y - me.y); },
    tick(me, g) {
      const o = v.folkById(g.s, me.with);
      if (!o || o.with !== me.id) return "idle";
      if (me.since < 170) return;
      me.pals[o.id] = (me.pals[o.id] ?? 0) + 1;
      me.needs.fun = Math.min(100, me.needs.fun + 22);
      v.gossip(g, o, me);
      me.quiet = g.s.clock + 500;
      return "idle";
    }
  },

  toBed: trip((me, g) => beside(g.s.built.find(b => b.id === me.home)) ?? byFire, "sleep", { next: URGES.slice(0, 2) }),
  sleep: {
    next: [["flee", (me, g) => g.raiders.some(q => Math.hypot(q.x - me.x, q.y - me.y) < 4)], ["idle", restless]],
    enter(me) { me.inside = !!me.home; me.rough = !me.home; },
    leave(me) { me.inside = false; },
    tick(me) { me.needs.rest = Math.min(100, me.needs.rest + (me.rough ? 0.018 : 0.034)); if (me.needs.food < 5 && me.needs.rest > 50) return "idle"; }
  },

  flee: {
    ...trip((me, g) => beside(g.s.built.find(b => b.id === me.home)) ?? byFire, "hide", { speed: 1.2, lost: "hide" }),
    next: [["idle", (me, g) => !g.raiders.length]]
  },
  hide: { next: [["idle", (me, g) => !g.raiders.length]], enter(me) { me.inside = !!me.home; }, leave(me) { me.inside = false; }, tick(me) { me.needs.safe = Math.max(0, me.needs.safe - 0.01); } },
  patrol: {
    ...trip((me, g) => { const a = g.r() * 6.3; const [tx, ty] = [Math.round(HOME.x + Math.cos(a) * 7), Math.round(HOME.y + Math.sin(a) * 6)]; return (x, y) => x === tx && y === ty; }, "idle", { speed: 0.6, lost: "loiter" }),
    next: URGES
  },
  defend: {
    enter(me) { me.path = null; },
    tick(me, g) {
      const q = g.raiders.map(o => [Math.abs(o.x - me.x) + Math.abs(o.y - me.y), o]).sort((a, b) => a[0] - b[0])[0]?.[1];
      if (!q) return "idle";
      if (Math.abs(q.x - me.x) + Math.abs(q.y - me.y) <= 1) {
        if (me.since % 50 === 0 && g.r.chance(0.55) && --q.hp <= 0) { g.raiders.splice(g.raiders.indexOf(q), 1); me.like = Math.min(100, me.like + 2); v.news(g, "guarded", { who: me.name }); }
        return;
      }
      if (!stride(me, 1.1, v.freeOutside(g))) me.path = v.route(g, me, (x, y) => Math.abs(q.x - x) + Math.abs(q.y - y) === 1);
      else if (me.path?.length > 3 && me.since % 60 === 0) me.path.length = 1; // look again, they move
    }
  },

  arrive: trip(() => byFire, "loiter", { speed: 0.8 }),
  leave: {
    enter() {},
    tick(me, g) {
      if (!me.path && !me.ox && !me.oy) me.path = v.route(g, me, (x, y) => far(x, y) > 12);
      if (!me.path || (!stride(me, 0.7, v.freeOutside(g)) && !me.lost)) v.dismiss(g, me);
    }
  },
  party: {}
};
function findChat(me, g) {
  if ((me.quiet ?? 0) > g.s.clock) return false;
  const o = g.s.folk.find(f => f !== me && ["wander", "loiter", "fun", "idle"].includes(f.state) && Math.abs(f.x - me.x) + Math.abs(f.y - me.y) <= 2 && (f.quiet ?? 0) < g.s.clock);
  if (!o) return false;
  me.with = o.id;
  o.with = me.id;
  villager.go(o, "chat", g);
  return true;
}
export const villager = machine(VILLAGER);

// Needs run down on their own; the machine is what does something about it
export function livingTick(me, g) {
  const n = me.needs;
  const towers = v.standing(g.s, "tower").length;
  const onRoad = me.state === "party";
  n.food = Math.max(0, n.food - (onRoad ? 0.004 : 0.0075));
  if (me.state !== "sleep") n.rest = Math.max(0, n.rest - (onRoad ? 0.003 : 0.0062));
  n.fun = Math.max(0, n.fun - (onRoad ? 0.001 : 0.005));
  const calm = Math.min(100, 45 + towers * 25 + (me.home ? 10 : 0) - (g.s.scare ?? 0) * 6);
  n.safe += Math.sign(calm - n.safe) * 0.004;
  if (!onRoad) villager.step(me, g);
}
// The little picture over their head
export function thought(me, g) {
  if (me.state === "party") return null;
  if (me.state === "sleep") return "zzz";
  if (["flee", "hide", "defend"].includes(me.state)) return "alarm";
  if (me.wish && wishReady(me, g)) return "heart";
  const beat = (g.s.clock + me.id * 97) % 420;
  if (me.state === "chat") return beat % 120 < 70 ? "talk" : null;
  if (beat > 130) return null;
  if (me.needs.food < 25) return "food";
  if (me.needs.rest < 20) return "bed";
  if (me.needs.fun < 25) return "note";
  if (me.state === "build") return "hammer";
  if (me.state === "eat") return "food";
  if (me.state === "fun") return "note";
  if (me.state === "work") return { farmer: "food", lumberer: "axe", digger: "stone", smith: "hammer", trader: "gold", barkeep: "soup", vicar: "heart" }[me.job];
  if (me.state === "haul") return "wood";
  if (me.wish && !me.wish.told) return "what";
  return null;
}
const wishReady = (me, g) => { const [a, b] = v.wishState(g.s, me); return me.wish.told && a >= b; };

// ==========================================
// THINGS IN THE DARK (and raiders)
// ==========================================

// env here is { r, hero, free(x, y), way(from, to), strength, steal(me) }
const gap = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
function sees(me, env) {
  const { hero } = env;
  if (gap(me, hero) > 6) return false;
  let [x, y] = [me.x, me.y];
  while (x !== hero.x || y !== hero.y) { // walk the line; anything solid blocks it
    if (Math.abs(hero.x - x) >= Math.abs(hero.y - y)) x += Math.sign(hero.x - x);
    else y += Math.sign(hero.y - y);
    if ((x !== hero.x || y !== hero.y) && !env.free(x, y, true)) return false;
  }
  return true;
}
const outclassed = (me, env) => env.strength > me.level + 4 && !me.elite && !me.boss;
const amble = (me, env) => {
  const [dx, dy] = env.r.pick(Object.values(DIRS));
  if (env.free(me.x + dx, me.y + dy)) me.path = [[me.x + dx, me.y + dy]];
};
const ROAMER = {
  doze: { next: [["hunt", (me, env) => me.since % 30 === 0 && gap(me, env.hero) < 3 && env.r.chance(0.12)]] },
  roam: {
    next: [["flee", (me, env) => outclassed(me, env) && sees(me, env)], ["hunt", sees], ["doze", (me, env) => me.nerve < 0.35 && me.since > 900 && env.r.chance(0.002)]],
    tick(me, env) { if (!stride(me, 0.6, env.free) && env.r.chance(0.02)) amble(me, env); }
  },
  hunt: {
    enter(me) { me.path = null; me.alert = 40; },
    next: [["flee", outclassed]],
    tick(me, env) {
      if (me.alert > 0) { me.alert--; return; } // the "!" moment
      if (sees(me, env)) me.last = { x: env.hero.x, y: env.hero.y };
      if (!me.ox && !me.oy) me.path = env.way(me, me.last ?? env.hero)?.slice(0, 1) ?? null;
      if (!stride(me, 1.02 + me.nerve * 0.24, env.free) && (!me.last || gap(me, me.last) === 0)) return "search";
      if (me.since > 900) return "search";
    }
  },
  search: { next: [["hunt", sees], ["roam", me => me.since > 260]], tick(me, env) { if (!stride(me, 0.8, env.free) && env.r.chance(0.08)) amble(me, env); } },
  flee: {
    next: [["roam", (me, env) => gap(me, env.hero) > 8]],
    tick(me, env) {
      if (stride(me, 1.15, env.free)) return;
      const away = Object.values(DIRS).map(([dx, dy]) => ({ x: me.x + dx, y: me.y + dy })).filter(p => env.free(p.x, p.y)).sort((a, b) => gap(b, env.hero) - gap(a, env.hero));
      if (away.length) me.path = [[away[0].x, away[0].y]];
    }
  },
  // a raider's evening: find the larder, empty it, go home
  raid: {
    tick(me, env) {
      if (stride(me, 0.42, env.free)) return;
      if (me.path && !me.path.length) { env.steal(me); return "off"; }
      me.path = env.way(me, { x: HOME.x, y: HOME.y });
      if (!me.path) return "off";
    }
  },
  off: {
    enter(me) { me.path = null; },
    tick(me, env) {
      if (stride(me, 0.9, env.free)) return;
      if (me.path && !me.path.length) { me.gone = true; return; }
      me.path = env.out(me);
      if (!me.path) me.gone = true;
    }
  }
};
export const roamer = machine(ROAMER);

// ==========================================
// FRIENDS ON THE ROAD: stepped once per tile you walk
// ==========================================

const health = me => me.hp / stats(me).hp;
const BUDDY = {
  follow: { next: [["fret", me => me.hp > 0 && health(me) < 0.35], ["peckish", me => me.needs.food < 25], ["natter", (me, g) => me.pace > 60 && g.r.chance(0.012)], ["forage", (me, g) => me.pace > 25 && (g.s.at.where || g.landHere() === "forest") && g.r.chance(me.calling === "sneak" ? 0.022 : 0.012)]] },
  forage: {
    tick(me, g) {
      if (me.pace < 4) return;
      const level = g.levelHere();
      const family = g.r.pick(g.familiesHere());
      const key = `${family}:${gradeOf(level)}`;
      give(g.s.bits, key);
      g.toast(`${me.name} found ${bit(key).name}`, "bit", bit(key).ink);
      return "follow";
    }
  },
  fret: {
    enter(me, g) { g.toast(`${me.name}: ${g.r.pick(["I can see my own insides.", "Is it meant to bleed this much?", "Kale. Please. Now.", "Tell my turnips I love them."])}`, "alarm"); },
    next: [["follow", me => me.hp <= 0 || health(me) > 0.5]],
    tick(me, g) { // helps itself to the medicine, if there's plenty
      if (me.pace !== 3 || (g.s.goods.herb ?? 0) < 3) return;
      give(g.s.goods, "herb", -1);
      me.hp = Math.min(stats(me).hp, me.hp + Math.round(stats(me).hp * 0.35));
      g.toast(`${me.name} ate some kale`, "herb", "green");
    }
  },
  peckish: {
    enter(me, g) { g.toast(`${me.name}: ${g.r.pick(["My stomach just growled louder than that rat.", "Is that mushroom edible? Any mushroom.", "We passed a bush. I miss the bush."])}`, "food"); },
    next: [["follow", me => me.needs.food > 25 || me.pace > 150]],
    tick(me, g) { if (me.pace === 2 && g.s.food > 5) { g.s.food--; me.needs.food = 90; g.toast(`${me.name} had a packed lunch`, "food"); } }
  },
  natter: {
    enter(me, g) {
      const other = v.party(g.s).find(p => p !== me && p.id !== 0);
      const line = other && g.r.chance(0.6)
        ? g.r.pick([`${other.name}, you hum when you walk.`, `So, ${other.name}, read any good runes?`, `${other.name} trod on my cape. Again.`, `I spy with my little eye, ${other.name}.`])
        : g.r.pick(me.calling === "bruiser" ? ["Can I hit the next one? I called it.", "My arms are getting bored.", "I named my fists. Both Kevin."] : me.calling === "medic" ? ["Remember to stretch, everyone.", "Nobody lick anything down here.", "I'm a doctor. Well. I have a hood."] : me.calling === "hexer" ? ["I've been revising. Mostly fire.", "Something here smells of verbs.", "My familiar left me for a warlock."] : ["I've checked. Nobody's following us.", "This purse? Found it. Just now.", "I walk quietly so you don't have to."]);
      if (other) { me.pals[other.id] = (me.pals[other.id] ?? 0) + 1; other.pals[me.id] = (other.pals[me.id] ?? 0) + 1; me.needs.fun = Math.min(100, me.needs.fun + 10); }
      g.toast(`${me.name}: ${line}`, "talk");
    },
    next: [["follow", me => me.pace > 5]]
  }
};
export const buddy = machine(BUDDY, "road", "pace");

// ==========================================
// IN A FIGHT
// ==========================================

// Each turn the machine settles on a mood, and the mood picks the move.
const frac = u => u.hp / u.max;
const palDown = (u, b) => b.us.some(o => o !== u && o.hp <= 0 && (u.ref.pals?.[o.ref.id] ?? 0) >= 3);
const anyHurt = (b, at = 0.45) => b.us.some(o => o.hp > 0 && frac(o) < at);
const canCast = (u, kind) => u.spells.some(k => SPELLS[k].kind === kind && SPELLS[k].mp <= u.mp);
const FIGHTER = {
  steady: { next: [["furious", palDown], ["shaky", u => frac(u) < 0.28], ["caring", (u, b) => canCast(u, "heal") && anyHurt(b)], ["cocky", (u, b) => b.them.filter(o => o.hp > 0).every(o => o.level < u.ref.level - 2)]] },
  cocky: { next: [["furious", palDown], ["shaky", u => frac(u) < 0.28], ["caring", (u, b) => canCast(u, "heal") && anyHurt(b)], ["steady", u => frac(u) < 0.6]] },
  caring: { next: [["furious", (u, b) => palDown(u, b) && !canCast(u, "heal")], ["steady", (u, b) => !anyHurt(b, 0.6) || !canCast(u, "heal")]] },
  shaky: { next: [["furious", palDown], ["steady", u => frac(u) > 0.5]] },
  furious: { next: [["steady", (u, b) => !palDown(u, b)]] }
};
export const fighter = machine(FIGHTER);

const best = (list, by) => list.reduce((a, b) => (a === undefined || by(b) > by(a) ? b : a), undefined);
const hitters = u => u.spells.filter(k => SPELLS[k].kind === "hit" && SPELLS[k].mp <= u.mp);
// Returns { do: "hit" | "cast" | "guard" | "herb", spell, on }
export function chooseMove(u, b) {
  const { r } = b;
  const foes = b.them.filter(o => o.hp > 0);
  const hurt = best(b.us.filter(o => o.hp > 0), o => 1 - frac(o));
  const weakest = best(foes, o => -o.hp);
  const thrifty = b.tactic === "thrifty";
  const boldly = b.tactic === "bold";
  const heal = () => {
    const wounded = b.us.filter(o => o.hp > 0 && frac(o) < 0.6).length;
    const spell = wounded > 1 && u.spells.includes("mendall") && u.mp >= SPELLS.mendall.mp ? "mendall" : "mend";
    return u.spells.includes(spell) && u.mp >= SPELLS[spell].mp ? { do: "cast", spell, on: hurt } : null;
  };
  const blast = () => {
    const spells = hitters(u);
    if (!spells.length) return null;
    const worth = k => SPELLS[k].power * (SPELLS[k].all ? foes.length * 0.8 : 1) * (foes.some(o => o.weak === SPELLS[k].element) ? 1.4 : 1) - SPELLS[k].mp * 0.03;
    const spell = best(spells, worth);
    return { do: "cast", spell, on: foes.find(o => o.weak === SPELLS[spell].element) ?? weakest };
  };
  const caster = u.ref?.calling === "hexer";
  if (u.state === "caring") return heal() ?? { do: "hit", on: weakest };
  if (u.state === "furious") return (caster && blast()) || { do: "hit", on: best(foes, o => o.atk), rage: true };
  if (u.state === "shaky") {
    const h = heal();
    if (h) return { ...h, on: u };
    if (b.herbs() > 0) return { do: "herb", on: u };
    if (u.ref?.trait === "nervous" && r.chance(0.3)) return { do: "cower" };
    return r.chance(0.5) ? { do: "guard" } : { do: "hit", on: weakest };
  }
  if (u.state === "cocky") return r.chance(0.12) ? { do: "pose" } : { do: "hit", on: weakest };
  if (caster && !thrifty && (boldly || u.mp > u.maxmp * 0.25)) return blast() ?? { do: "hit", on: weakest };
  if (!thrifty && hitters(u).length && r.chance(boldly ? 0.6 : 0.2)) return blast();
  if (canCast(u, "sleep") && r.chance(0.15)) { const t = foes.find(o => !o.asleep && !o.boss); if (t && foes.length > 1) return { do: "cast", spell: "snooze", on: t }; }
  return { do: "hit", on: weakest };
}

// Monsters: simpler, but they do have feelings
const FOE = {
  keen: { next: [["scared", (u, b) => !u.boss && !u.elite && frac(u) < 0.3 && b.strength > u.level + 1 && u.nerve < 0.45], ["cross", u => frac(u) < 0.4 && u.nerve > 0.7], ["lonely", (u, b) => !u.boss && u.packed && b.them.filter(o => o.hp > 0).length === 1 && u.nerve < 0.3]] },
  cross: { next: [] },
  scared: { next: [["keen", u => frac(u) > 0.5]] },
  lonely: { next: [["scared", u => frac(u) < 0.3]] }
};
export const foeMind = machine(FOE);
export function foeMove(u, b) {
  const { r } = b;
  const alive = b.us.filter(o => o.hp > 0);
  const soft = best(alive, o => -frac(o));
  const on = r.chance(0.3) ? soft : r.pick(alive);
  if (u.state === "scared") return r.chance(0.45) ? { do: "run" } : { do: "hit", on };
  if (u.state === "lonely" && r.chance(0.35) && b.them.length < 6) return { do: "call" };
  if (u.state === "cross") return r.chance(0.35) ? { do: "trick", on } : { do: "hit", on, rage: true };
  return r.chance(u.boss ? 0.42 : 0.26) ? { do: "trick", on } : { do: "hit", on };
}
