import { paintLandscape } from "./watercolour/landscape.js";

// A small print of the same painting the MTN WIND page uses.
export async function renderMtnWindThumb(targetCanvas, seed = Math.random() * 1e9) {
  const { width, height } = targetCanvas;
  const scene = await paintLandscape({ width, height, seed });
  const ctx = targetCanvas.getContext("2d");
  ctx.drawImage(scene.back, 0, 0, width, height);
  ctx.drawImage(scene.front, 0, 0, width, height);
}
