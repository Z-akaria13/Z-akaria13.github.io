import { K } from "../../console/pixel-kit.js";

const PADDLE = 20;
const WIN = 7;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export default {
  id: "pong",
  name: "PONG",
  hint: "FIRST TO SEVEN",
  bestLabel: "BEST RALLY",
  icon(L, x, y) {
    L.rect(x, y + 1, 3, 10, K.T2);
    L.rect(x + 20, y + 3, 3, 10, K.O3);
    L.rect(x + 13, y + 5, 3, 3, K.P6);
    L.rect(x + 9, y + 7, 2, 2, K.C5);
    L.set(x + 6, y + 9, K.C4);
  },
  create({ w, h, rand, sound }) {
    const top = 2;
    const you = { y: h / 2, v: 0 };
    const cpu = { y: h / 2, aim: h / 2, think: 0 };
    let ball = null;
    let serve = 50;
    let toward = rand() < 0.5 ? -1 : 1;
    let rally = 0;
    const trail = [];

    const game = {
      score: 0, // longest rally, which is what gets remembered
      you: 0,
      cpu: 0,
      over: false,
      won: false,
      get ball() { return ball; },
      paddle: you,
      update({ held }) {
        if (this.over) return;
        const push = (held.down ? 1 : 0) - (held.up ? 1 : 0);
        you.v = (you.v + push * 0.55) * 0.78;
        you.y = clamp(you.y + you.v, top + PADDLE / 2, h - top - PADDLE / 2);

        if (!ball) {
          if (--serve > 0) return;
          const a = (rand() - 0.5) * 0.9;
          ball = { x: w / 2, y: h / 2, vx: Math.cos(a) * 1.3 * toward, vy: Math.sin(a) * 1.3 };
          rally = 0;
          trail.length = 0;
        }
        trail.unshift([ball.x, ball.y]);
        trail.length = Math.min(trail.length, 5);

        // The machine only looks up now and then, and its guess is a bit off
        if (--cpu.think <= 0) {
          cpu.think = 14 + rand() * 10;
          if (ball.vx > 0) {
            const t = (w - 12 - ball.x) / ball.vx;
            const span = h - top * 2 - 3;
            let y = (ball.y + ball.vy * t - top) % (span * 2); // fold in the bounces
            if (y < 0) y += span * 2;
            cpu.aim = top + (y > span ? span * 2 - y : y) + (rand() - 0.5) * 30;
          } else cpu.aim = h / 2 + (rand() - 0.5) * 20;
        }
        cpu.y = clamp(cpu.y + clamp(cpu.aim - cpu.y, -0.92, 0.92), top + PADDLE / 2, h - top - PADDLE / 2);

        ball.x += ball.vx;
        ball.y += ball.vy;
        if (ball.y < top + 1 || ball.y > h - top - 2) {
          ball.y = clamp(ball.y, top + 1, h - top - 2);
          ball.vy *= -1;
          sound.beep(220, 0.03, 220, 0.04);
        }
        const hit = (p, face, dir) => {
          const off = (ball.y - p.y) / (PADDLE / 2 + 2);
          const reached = dir > 0 ? ball.x <= face && ball.x - ball.vx > face - 1 : ball.x >= face && ball.x - ball.vx < face + 1;
          if (!reached || Math.abs(off) > 1 || ball.vx * dir > 0) return;
          const speed = Math.min(3.4, Math.hypot(ball.vx, ball.vy) * 1.06);
          const a = off * 0.95; // edges of the paddle send it off steeper
          ball.vx = Math.cos(a) * speed * dir;
          ball.vy = Math.sin(a) * speed;
          ball.x = face;
          rally++;
          game.score = Math.max(game.score, rally);
          sound.beep(dir > 0 ? 440 : 330, 0.04);
        };
        hit(you, 10, 1);
        hit(cpu, w - 11, -1);

        if (ball.x < -4 || ball.x > w + 4) {
          const mine = ball.x > w;
          mine ? this.you++ : this.cpu++;
          toward = mine ? 1 : -1;
          ball = null;
          serve = 45;
          sound.beep(mine ? 520 : 200, 0.22, mine ? 880 : 90);
          if (this.you === WIN || this.cpu === WIN) {
            this.over = true;
            this.won = this.you === WIN;
          }
        }
      },
      draw(L) {
        L.rect(0, 0, w, h, K.C0);
        for (let y = 3; y < h; y += 7) L.rect(w / 2 - 1, y, 2, 4, K.C3);
        L.big(w / 2 - 26, 8, String(this.you), K.T2);
        L.big(w / 2 + 16, 8, String(this.cpu), K.O3);
        const bat = (x, y, a, b) => {
          L.rect(x, Math.round(y - PADDLE / 2), 3, PADDLE, a);
          L.rect(x, Math.round(y - PADDLE / 2), 1, PADDLE, b);
        };
        bat(7, you.y, K.T2, K.T3);
        bat(w - 10, cpu.y, K.O2, K.O4);
        if (!ball) return;
        trail.forEach(([x, y], i) => { if (i > 1) L.rect(Math.round(x) - 1, Math.round(y) - 1, 2, 2, i > 3 ? K.C2 : K.C4); });
        L.rect(Math.round(ball.x) - 1, Math.round(ball.y) - 1, 3, 3, K.P6);
      }
    };
    return game;
  }
};
