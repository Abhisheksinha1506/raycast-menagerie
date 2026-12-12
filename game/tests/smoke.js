'use strict';
const path = require('path');
const ROOT = path.join(__dirname, '..');
global.DATA = require(path.join(ROOT, 'js/data.js'));
global.SIM = require(path.join(ROOT, 'js/sim.js'));
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL', n); } };
const step = (s, inp, n) => { for (let i = 0; i < n; i++) SIM.step(s, inp, 0.016); };

const s = SIM.create();
ok(s.phase === 'title', 'title');
SIM.start(s);
ok(s.phase === 'play', 'play');
ok(s.s.p && s.s.foes.length === 5, 'level loaded w/ foes');
ok(s.s.p.hp === DATA.player.hp, 'player starts with full health');
ok(s.s.grid.flat().includes('#'), 'walls present');

// turning changes angle
const a0 = s.s.p.angle;
step(s, { turn: 1 }, 20);
ok(s.s.p.angle > a0, 'turn right');

// forward movement
s.s.p.angle = 0; // face +x
const x0 = s.s.p.x;
step(s, { r: true }, 30);
ok(s.s.p.x > x0, 'moves forward');

// wall collision: walk into wall for a while — stays in bounds
for (let i = 0; i < 400; i++) SIM.step(s, { r: true, turn: 0.3 }, 0.016);
ok(s.s.p.x > 0 && s.s.p.x < s.s.W && s.s.p.y > 0 && s.s.p.y < s.s.H, 'stays in bounds');
const tx = Math.floor(s.s.p.x), ty = Math.floor(s.s.p.y);
ok(s.s.grid[ty][tx] !== '#', 'never inside wall');

// shooting: teleport enemy in front, fire
s.s.p.angle = 0;
const foe = s.s.foes[0];
foe.x = s.s.p.x + 3; foe.y = s.s.p.y; foe.hp = 1;
s.s.ammo = 10; s.s.fireCd = 0;
step(s, { fire: true }, 3);
ok(s.s.foes.length === 4 || s.kills > 0, 'shot kills foe');
ok(s.score > 0, 'kill scores');
ok(s.s.ammo < 10, 'ammo consumed');

// no ammo → no fire
s.s.ammo = 0; s.s.fireCd = 0;
const foesN = s.s.foes.length;
step(s, { fire: true }, 10);
ok(s.s.foes.length === foesN, 'no ammo no kill');

// enemy chase: beast moves toward player
const beast = s.s.foes.find(f => f.type === 2) || s.s.foes[0];
const bd0 = Math.hypot(beast.x - s.s.p.x, beast.y - s.s.p.y);
for (let i = 0; i < 120; i++) SIM.step(s, {}, 0.016);
const bd1 = Math.hypot(beast.x - s.s.p.x, beast.y - s.s.p.y);
ok(bd1 < bd0 + 0.5, 'enemy closes distance');

// death: drain hp via contact
s.s.p.hp = 5; s.s.p.inv = 0;
// teleport a foe onto player repeatedly
for (let i = 0; i < 300 && s.phase === 'play'; i++) {
  const f = s.s.foes[0];
  if (f) { f.x = s.s.p.x + 0.3; f.y = s.s.p.y; f.atkT = 0; }
  SIM.step(s, {}, 0.016);
}
ok(s.phase === 'dead', 'lethal contact → dead');

// exit → next level
const s2 = SIM.create(); SIM.start(s2);
s2.s.p.x = s2.s.exitX; s2.s.p.y = s2.s.exitY;
step(s2, {}, 3);
ok(s2.level === 1 && s2.phase === 'play', 'exit advances level');

// final exit → win
const s3 = SIM.create(); SIM.start(s3);
s3.level = DATA.levels.length - 1; SIM.loadLevel(s3);
s3.s.p.x = s3.s.exitX; s3.s.p.y = s3.s.exitY;
step(s3, {}, 3);
ok(s3.phase === 'win', 'final exit → win');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
