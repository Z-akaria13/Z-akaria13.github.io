// Where the moon and planets are, worked out locally. No network, no API.
// Moon phase: Meeus, Astronomical Algorithms, ch. 47-48 (main terms).
// Planets: JPL approximate Keplerian elements, valid 1800-2050.

const DAY = 86400000;
const SYNODIC = 29.530588853;
const RAD = Math.PI / 180;
const J2000 = Date.UTC(2000, 0, 1, 12);

const wrap = d => ((d % 360) + 360) % 360;
const sin = d => Math.sin(d * RAD);
const centuries = date => (date - J2000) / DAY / 36525;

// Degrees the moon is ahead of the sun: 0 new, 90 first quarter, 180 full.
export function elongation(date) {
  const T = centuries(date);
  const D = 297.8501921 + 445267.1114034 * T;  // mean elongation
  const M = 357.5291092 + 35999.0502909 * T;   // sun's anomaly
  const m = 134.9633964 + 477198.8675055 * T;  // moon's anomaly
  const F = 93.272095 + 483202.0175233 * T;    // moon's latitude argument
  const moon = 6.289 * sin(m) + 1.274 * sin(2 * D - m) + 0.658 * sin(2 * D) + 0.214 * sin(2 * m)
    - 0.186 * sin(M) - 0.114 * sin(2 * F) + 0.059 * sin(2 * D - 2 * m) + 0.057 * sin(2 * D - M - m)
    + 0.053 * sin(2 * D + m) + 0.046 * sin(2 * D - M) - 0.041 * sin(M - m) - 0.035 * sin(D) - 0.030 * sin(M + m);
  const sun = 1.915 * sin(M) + 0.020 * sin(2 * M);
  return wrap(D + moon - sun);
}

// Next moment the elongation reaches `target` degrees.
export function nextPhase(target, from) {
  let t = +from + (wrap(target - elongation(from)) / 360) * SYNODIC * DAY;
  for (let i = 0; i < 6; i++) {
    const off = wrap(target - elongation(t) + 180) - 180;
    t += (off / 360) * SYNODIC * DAY;
  }
  return new Date(t);
}

const PHASES = [
  "NEW MOON", "WAXING CRESCENT", "FIRST QUARTER", "WAXING GIBBOUS",
  "FULL MOON", "WANING GIBBOUS", "LAST QUARTER", "WANING CRESCENT"
];

export function moon(date) {
  const e = elongation(date);
  // Name the four principal phases only within about half a day of them.
  const quarter = Math.round(e / 90);
  const near = Math.abs(e - quarter * 90) < 6.5;
  const name = near ? PHASES[(quarter * 2) % 8] : PHASES[Math.floor(e / 90) * 2 + 1];
  return {
    elongation: e,
    lit: (1 - Math.cos(e * RAD)) / 2,
    age: (e / 360) * SYNODIC,
    name,
    nextFull: nextPhase(180, date),
    nextNew: nextPhase(0, date)
  };
}

// name, a (AU), e, mean longitude, its rate per century, longitude of perihelion, its rate
const PLANETS = [
  ["MERCURY", 0.38709927, 0.20563593, 252.2503235, 149472.67411175, 77.45779628, 0.16047689],
  ["VENUS", 0.72333566, 0.00677672, 181.9790995, 58517.81538729, 131.60246718, 0.00268329],
  ["EARTH", 1.00000261, 0.01671123, 100.46457166, 35999.37244981, 102.93768193, 0.32327364],
  ["MARS", 1.52371034, 0.0933941, -4.55343205, 19140.30268499, -23.94362959, 0.44441088],
  ["JUPITER", 5.202887, 0.04838624, 34.39644051, 3034.74612775, 14.72847983, 0.21252668],
  ["SATURN", 9.53667594, 0.05386179, 49.95424423, 1222.49362201, 92.59887831, -0.41897216],
  ["URANUS", 19.18916464, 0.04725744, 313.23810451, 428.48202785, 170.9542763, 0.40805281],
  ["NEPTUNE", 30.06992276, 0.00859048, -55.12002969, 218.45945325, 44.96476227, -0.32241464]
];

// Length of a year, and of one turn on its axis
export const ABOUT = {
  MERCURY: ["88 D", "59 D"], VENUS: ["225 D", "243 D"], EARTH: ["365 D", "24 H"], MARS: ["687 D", "25 H"],
  JUPITER: ["11.9 Y", "10 H"], SATURN: ["29.4 Y", "11 H"], URANUS: ["84 Y", "17 H"], NEPTUNE: ["165 Y", "16 H"]
};

// How long light takes to get here from each planet, in minutes. Treats the
// orbits as flat, which is good to about one percent.
export function lightMinutes(list) {
  const flat = p => [p.distance * Math.cos(p.longitude * RAD), p.distance * Math.sin(p.longitude * RAD)];
  const [ex, ey] = flat(list.find(p => p.name === "EARTH"));
  return list.map(p => { const [x, y] = flat(p); return Math.hypot(x - ex, y - ey) * 8.3167; });
}

// Heliocentric longitude (degrees) and distance (AU) of each planet.
export function planets(date) {
  const T = centuries(date);
  return PLANETS.map(([name, a, e, L, Lr, w, wr]) => {
    const peri = w + wr * T;
    const M = wrap(L + Lr * T - peri) * RAD;
    let E = M;
    for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    const x = Math.cos(E) - e;
    const y = Math.sqrt(1 - e * e) * Math.sin(E);
    return { name, a, longitude: wrap(Math.atan2(y, x) / RAD + peri), distance: a * Math.hypot(x, y) };
  });
}
