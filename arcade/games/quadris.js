// Falling blocks. Rotation and scoring follow the usual conventions: seven-piece
// bag, simple wall kicks, a short lock delay, more points for more lines at once.
import { K, ramp } from "../../console/pixel-kit.js";

export const COLS = 10;
export const ROWS = 20;
const CELL = 6;
const OX = 50;
const OY = 4;

const SHAPES = {
  I: [[0, 1], [1, 1], [2, 1], [3, 1]], O: [[1, 0], [2, 0], [1, 1], [2, 1]], T: [[1, 0], [0, 1], [1, 1], [2, 1]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]], Z: [[0, 0], [1, 0], [1, 1], [2, 1]], J: [[0, 0], [0, 1], [1, 1], [2, 1]], L: [[2, 0], [0, 1], [1, 1], [2, 1]]
};
const SIZE = { I: 4, O: 4, T: 3, S: 3, Z: 3, J: 3, L: 3 };
const INK = {
  I: [K.T1, K.T3, K.P6], O: [K.Y0, K.Y1, K.Y2], T: ramp.U, S: [K.G1, K.G2, K.G3],
  Z: [K.O0, K.O1, K.O3], J: ramp.B, L: [K.O1, K.O2, K.O4]
};
const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1]];

function block(L, x, y, c) {
  L.rect(x, y, CELL, CELL, c[1]);
  L.rect(x, y, CELL, 1, c[2]);
  L.rect(x, y, 1, CELL, c[2]);
  L.rect(x + 1, y + CELL - 1, CELL - 1, 1, c[0]);
  L.rect(x + CELL - 1, y + 1, 1, CELL - 1, c[0]);
}

export default {
  id: "blocks", // names the saved best score, so leave it be
  name: "QUADRIS",
  hint: "UP TURNS - B DROPS",
  keysHint: "UP TURNS - SPACE DROPS",
  icon(L, x, y) {
    [[0, 6, "L"], [6, 6, "L"], [12, 6, "L"], [12, 0, "L"], [18, 6, "I"], [18, 0, "I"]].forEach(([a, b, s]) => block(L, x + a, y + b, INK[s]));
  },
  create({ rand, sound }) {
    const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    let bag = [];
    const draw7 = () => {
      if (!bag.length) {
        bag = Object.keys(SHAPES);
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(rand() * (i + 1));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
      }
      return bag.pop();
    };
    let next = draw7();
    let piece = null;
    let fall = 0;
    let lock = 0;
    let nudges = 0;
    let held = 0;
    let clearing = null; // { rows, t }

    const fits = (cells, x, y) => cells.every(([a, b]) => {
      const cx = a + x;
      const cy = b + y;
      return cx >= 0 && cx < COLS && cy < ROWS && (cy < 0 || !grid[cy][cx]);
    });
    const game = {
      score: 0,
      lines: 0,
      over: false,
      grid,
      get piece() { return piece; },
      get level() { return Math.floor(this.lines / 10); },
      update({ held: h, pressed }) {
        if (this.over) return;
        if (clearing) {
          if (++clearing.t < 18) return;
          for (const r of clearing.rows) { grid.splice(r, 1); grid.unshift(Array(COLS).fill(null)); }
          clearing = null;
          spawn();
          return;
        }
        // sideways: once on the tap, then repeating after a pause
        const side = (h.right ? 1 : 0) - (h.left ? 1 : 0);
        if (pressed.left || pressed.right) { shift(pressed.left ? -1 : 1); held = 0; }
        else if (side && ++held >= 10 && held % 2 === 0) shift(side);
        else if (!side) held = 0;

        if (pressed.up || pressed.a) turn();
        if (pressed.b) {
          let n = 0;
          while (fits(piece.cells, piece.x, piece.y + 1)) { piece.y++; n++; }
          this.score += n * 2;
          settle();
          return;
        }

        const pace = Math.max(2, 46 - this.level * 5);
        fall += h.down ? Math.max(1, pace / 3) : 1;
        if (fits(piece.cells, piece.x, piece.y + 1)) {
          lock = 0;
          if (fall >= pace) {
            fall = 0;
            piece.y++;
            if (h.down) this.score++;
          }
        } else if (++lock > 30) settle();
      },
      draw(L) {
        L.rect(0, 0, L.w, L.h, K.C0);
        L.rect(OX - 2, OY - 2, COLS * CELL + 4, ROWS * CELL + 4, K.C4);
        L.each(OX, OY, COLS * CELL, ROWS * CELL, (x, y) => ((x - OX) % CELL === 0 && (y - OY) % CELL === 0 ? K.C3 : K.C1));
        grid.forEach((row, y) => row.forEach((c, x) => { if (c) block(L, OX + x * CELL, OY + y * CELL, INK[c]); }));
        if (clearing) {
          const w = Math.min(COLS * CELL, clearing.t * 5);
          for (const r of clearing.rows) L.rect(OX + (COLS * CELL - w) / 2 | 0, OY + r * CELL, w, CELL, clearing.t % 6 < 3 ? K.P6 : K.Y2);
        } else if (piece) {
          let g = piece.y;
          while (fits(piece.cells, piece.x, g + 1)) g++;
          const c = this.over ? [K.C2, K.C4, K.C5] : INK[piece.type];
          for (const [a, b] of piece.cells) {
            if (g + b >= 0 && g !== piece.y) L.frame(OX + (piece.x + a) * CELL, OY + (g + b) * CELL, CELL, CELL, K.C4);
          }
          for (const [a, b] of piece.cells) if (piece.y + b >= 0) block(L, OX + (piece.x + a) * CELL, OY + (piece.y + b) * CELL, c);
        }
        const stat = (label, value, y) => { L.label(5, y, label, K.C5); L.text(5, y + 8, String(value), K.P6); };
        stat("SCORE", this.score, 8);
        stat("LINES", this.lines, 36);
        stat("LEVEL", this.level + 1, 64);
        L.label(120, 8, "NEXT", K.C5);
        for (const [a, b] of SHAPES[next]) block(L, 120 + a * CELL, 18 + b * CELL, INK[next]);
      }
    };

    function spawn() {
      piece = { type: next, cells: SHAPES[next].map(c => [...c]), x: 3, y: next === "I" ? -1 : 0 };
      next = draw7();
      fall = lock = nudges = 0;
      if (!fits(piece.cells, piece.x, piece.y)) game.over = true;
    }
    const nudge = () => { if (lock && nudges++ < 12) lock = 0; }; // a moved piece gets a little longer
    function shift(d) {
      if (!fits(piece.cells, piece.x + d, piece.y)) return;
      piece.x += d;
      nudge();
      sound.beep(180, 0.02, 180, 0.03);
    }
    function turn() {
      if (piece.type === "O") return;
      const n = SIZE[piece.type] - 1;
      const cells = piece.cells.map(([a, b]) => [n - b, a]);
      const kick = KICKS.find(([x, y]) => fits(cells, piece.x + x, piece.y + y));
      if (!kick) return;
      piece.cells = cells;
      piece.x += kick[0];
      piece.y += kick[1];
      nudge();
      sound.beep(300, 0.03, 360, 0.04);
    }
    function settle() {
      for (const [a, b] of piece.cells) {
        if (piece.y + b < 0) { game.over = true; return; }
        grid[piece.y + b][piece.x + a] = piece.type;
      }
      const rows = grid.flatMap((row, y) => (row.every(Boolean) ? [y] : []));
      if (!rows.length) {
        sound.beep(110, 0.05, 70);
        spawn();
        return;
      }
      game.score += [0, 100, 300, 500, 800][rows.length] * (game.level + 1);
      game.lines += rows.length;
      clearing = { rows, t: 0 };
      rows.forEach((_, i) => sound.beep(420 + i * 140, 0.09, 520 + i * 140, 0.06, i * 0.06));
    }
    spawn();
    return game;
  }
};
