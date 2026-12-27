import { K, threshold } from "../../console/pixel-kit.js";

const CELL = 6;
const COLS = 26;
const ROWS = 18;
const OX = 2;
const OY = 16;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export default {
  id: "snake",
  name: "SNAKE",
  hint: "EAT AND GROW",
  icon(L, x, y) {
    L.rect(x, y + 9, 13, 3, K.G3);
    L.rect(x + 10, y + 3, 3, 7, K.G3);
    L.rect(x + 10, y + 3, 7, 3, K.G3);
    L.rect(x, y + 11, 13, 1, K.G2);
    L.set(x + 15, y + 4, K.C0);
    L.rect(x + 20, y + 3, 3, 3, K.O2);
    L.set(x + 21, y + 2, K.G3);
  },
  create({ rand, sound }) {
    let body = [[8, 9], [7, 9], [6, 9], [5, 9]];
    let dir = "right";
    let queue = []; // turns waiting, so two quick taps both count
    let wait = 0;
    let food = null;
    let grow = 0;
    const taken = (x, y) => body.some(([a, b]) => a === x && b === y);
    const feed = () => {
      const free = [];
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!taken(x, y)) free.push([x, y]);
      food = free.length ? free[Math.floor(rand() * free.length)] : null;
    };
    feed();

    return {
      score: 0,
      over: false,
      get body() { return body; },
      get food() { return food; },
      update({ pressed }) {
        if (this.over) return;
        for (const d of Object.keys(DIRS)) {
          if (!pressed[d] || queue.length > 1) continue;
          const [px, py] = DIRS[queue.at(-1) ?? dir];
          const [nx, ny] = DIRS[d];
          const reversing = px + nx === 0 && py + ny === 0;
          const same = px === nx && py === ny;
          if (!reversing && !same) queue.push(d);
        }
        if (++wait < Math.max(4, 9 - Math.floor(this.score / 60))) return;
        wait = 0;
        dir = queue.shift() ?? dir;
        const head = [body[0][0] + DIRS[dir][0], body[0][1] + DIRS[dir][1]];
        const tail = grow ? null : body.at(-1); // the tail moves out of the way
        const hitSelf = body.some(b => b !== tail && b[0] === head[0] && b[1] === head[1]);
        if (head[0] < 0 || head[1] < 0 || head[0] >= COLS || head[1] >= ROWS || hitSelf) {
          this.over = true;
          return;
        }
        body = [head, ...body];
        if (grow) grow--;
        else body.pop();
        if (food && head[0] === food[0] && head[1] === food[1]) {
          this.score += 10;
          grow += 2;
          sound.beep(520, 0.06, 780);
          feed();
          if (!food) this.over = true; // board full: you win
        }
      },
      draw(L) {
        L.rect(0, 0, L.w, L.h, K.C0);
        L.frame(OX - 1, OY - 1, COLS * CELL + 2, ROWS * CELL + 2, K.C4);
        L.each(OX, OY, COLS * CELL, ROWS * CELL, (x, y) => (((x - OX) / CELL | 0) + ((y - OY) / CELL | 0)) & 1 ? K.G0 : K.C1);
        if (food) {
          const [x, y] = [OX + food[0] * CELL, OY + food[1] * CELL];
          L.rect(x + 1, y + 1, 4, 4, K.O2);
          L.set(x + 1, y + 1, K.O4);
          L.rect(x + 2, y, 1, 1, K.G3);
        }
        body.forEach(([cx, cy], i) => {
          const x = OX + cx * CELL;
          const y = OY + cy * CELL;
          const c = this.over ? K.O1 : i === 0 ? K.G4 : i % 2 ? K.G2 : K.G3;
          L.rect(x, y, CELL, CELL, c);
          L.each(x, y + CELL - 1, CELL, 1, (a, b) => (threshold(a, b) < 0.5 ? K.G1 : undefined));
          if (i === 0) {
            const [dx, dy] = DIRS[dir];
            for (const s of [-1, 1]) L.set(x + 2 + dx + (dy ? s : 0), y + 2 + dy + (dx ? s : 0), K.C0);
          }
        });
        L.text(6, 5, "SNAKE", K.G3);
        const s = String(this.score);
        L.text(L.w - 5 - s.length * 6, 5, s, K.P6);
      }
    };
  }
};
