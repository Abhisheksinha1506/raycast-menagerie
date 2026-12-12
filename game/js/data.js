'use strict';
// levels, blast plant-creatures (KILL), reach the exit.
const DATA = {
  // Maps generated deterministically — bordered chambers, wall blocks,
  // guaranteed connectivity, placed enemies + exit.
  enemies: {
    1: { name: 'Spore Plant', hp: 2, speed: 0.6, dmg: 8, score: 100, color: '#66bb6a', r: 0.35 },
    2: { name: 'Kill Beast',  hp: 4, speed: 1.1, dmg: 15, score: 250, color: '#ef5350', r: 0.4 },
  },
  weapons: {
    pulse: { name: 'Pulse Repeater', dmg: 1, cd: 0.28, ammo: 'cell', maxAmmo: 60, startAmmo: 40 },
  },
  player: { hp: 100, speed: 3.2, radius: 0.25, fov: Math.PI / 3 },
};
function buildLevel(w, h, seed, enemyCount) {
  let s = seed >>> 0;
  const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const g = [];
  for (let y = 0; y < h; y++) { const r = []; for (let x = 0; x < w; x++) r.push('#'); g.push(r); }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) g[y][x] = '.';
  // scatter wall blocks; keep spawn area (top-left) open
  const blocks = Math.floor(w * h / 14);
  let placed = 0, guard = 0;
  while (placed < blocks && guard++ < 900) {
    const bw = 1 + ((rnd() * 2) | 0), bh = 1 + ((rnd() * 2) | 0);
    const bx = 2 + ((rnd() * (w - bw - 3)) | 0), by = 2 + ((rnd() * (h - bh - 3)) | 0);
    if (bx < 4 && by < 4) continue;
    let ok = true;
    for (let y = by - 1; y <= by + bh && ok; y++) for (let x = bx - 1; x <= bx + bw && ok; x++)
      if (g[y][x] !== '.') ok = false;
    if (!ok) continue;
    for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) g[y][x] = '#';
    placed++;
  }
  // open a horizontal corridor row near bottom for exit approach
  const ey = h - 2;
  for (let x = 1; x < w - 1; x++) if (g[ey][x] === '#') g[ey][x] = '.';
  // carve exit alcove at right end
  g[ey][w - 2] = 'E';
  // place enemies on floor cells away from spawn/exit
  const cells = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++)
    if (g[y][x] === '.' && !(x < 4 && y < 4) && !(y === ey)) cells.push([x, y]);
  for (let i = cells.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [cells[i], cells[j]] = [cells[j], cells[i]]; }
  const picks = cells.slice(0, enemyCount);
  picks.forEach(([x, y], i) => { g[y][x] = i % 2 === 0 ? '1' : '2'; });
  g[1][1] = 'P';
  return { w, h, map: g.map(r => r.join('')) };
}
DATA.levels = [
  { name: 'TEST CHAMBER 1', ...buildLevel(15, 11, 1995, 5) },
  { name: 'TANGLE GARDEN',  ...buildLevel(19, 13, 777, 8) },
];
if (typeof module !== 'undefined') module.exports = DATA;
