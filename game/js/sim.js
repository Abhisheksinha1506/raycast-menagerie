'use strict';
// Player: move/turn/shoot in grid map; enemies chase or hold; exit = level clear.
const SIM = (() => {
  function create() { return { phase: 'title', level: 0, score: 0, kills: 0, time: 0, s: null, msg: '', msgT: 0 }; }
  function loadLevel(s) {
    const lv = DATA.levels[s.level];
    const rows = lv.map.map(r => r.split(''));
    let p = null; const foes = [];
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[0].length; x++) {
      const c = rows[y][x];
      if (c === 'P') { p = { x: x + 0.5, y: y + 0.5, angle: 0 }; rows[y][x] = '.'; }
      else if (c === 'E') { rows[y][x] = 'E'; }
      else if (DATA.enemies[c]) { const d = DATA.enemies[c]; foes.push({ x: x + 0.5, y: y + 0.5, type: +c, hp: d.hp, maxHp: d.hp, speed: d.speed, dmg: d.dmg, score: d.score, color: d.color, r: d.r, hitT: 0, atkT: 1 }); rows[y][x] = '.'; }
      else if (c !== '#') rows[y][x] = '.';
    }
    if (!p) p = { x: 1.5, y: 1.5, angle: 0 };
    // face nearest enemy or exit
    let best = null, bd = 1e9;
    for (const f of foes) { const d = Math.hypot(f.x - p.x, f.y - p.y); if (d < bd) { bd = d; best = f; } }
    if (best) p.angle = Math.atan2(best.y - p.y, best.x - p.x);
    p.hp = DATA.player.hp;
    s.s = { W: rows[0].length, H: rows.length, grid: rows, p, foes,
      ammo: DATA.weapons.pulse.startAmmo, fireCd: 0, inv: 0,
      exitX: 0, exitY: 0 };
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[0].length; x++)
      if (rows[y][x] === 'E') { s.s.exitX = x + 0.5; s.s.exitY = y + 0.5; }
    s.phase = 'play'; s.msg = DATA.levels[s.level].name; s.msgT = 2;
  }
  function start(s) { s.level = 0; s.score = 0; s.kills = 0; loadLevel(s); }
  function toast(s, m) { s.msg = m; s.msgT = 1.6; }
  function tile(s, x, y) {
    const tx = Math.floor(x), ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= s.s.W || ty >= s.s.H) return '#';
    return s.s.grid[ty][tx];
  }
  function step(s, inp, dt) {
    s.time += dt;
    if (s.msgT > 0) s.msgT -= dt;
    if (s.phase === 'title') return;
    if (s.phase === 'dead' || s.phase === 'levelclear' || s.phase === 'win') return;
    const g = s.s, p = g.p;
    if (g.inv > 0) g.inv -= dt;
    if (g.fireCd > 0) g.fireCd -= dt;
    // turn
    p.angle += (inp.turn || 0) * dt;
    // move with wall collision (axis separated)
    const sp = DATA.player.speed * dt;
    const fwd = ((inp.r ? 1 : 0) - (inp.l ? 1 : 0));       // r=fwd, l=back
    const str = ((inp.str ? 1 : 0) - (inp.ftl ? 1 : 0));   // strafe right/left
    if (fwd || str) {
      const ca = Math.cos(p.angle), sa = Math.sin(p.angle);
      const nx = p.x + (ca * fwd - sa * str) * sp, ny = p.y + (sa * fwd + ca * str) * sp;
      const r = DATA.player.radius;
      const free = (x, y) => tile(s, x - r, y - r) !== '#' && tile(s, x + r, y - r) !== '#' && tile(s, x - r, y + r) !== '#' && tile(s, x + r, y + r) !== '#' && tile(s, x, y - r) !== '#' && tile(s, x, y + r) !== '#' && tile(s, x - r, y) !== '#' && tile(s, x + r, y) !== '#';
      if (free(nx, p.y)) p.x = nx;
      if (free(p.x, ny)) p.y = ny;
    }
    // shoot: hitscan along angle
    if (inp.fire && g.fireCd <= 0 && g.ammo > 0) {
      g.fireCd = DATA.weapons.pulse.cd; g.ammo--;
      const dx = Math.cos(p.angle), dy = Math.sin(p.angle);
      let hit = null, bestD = 1e9;
      for (const f of g.foes) {
        // distance along ray
        const rx = f.x - p.x, ry = f.y - p.y;
        const t = rx * dx + ry * dy;
        if (t < 0.2 || t > 20) continue;
        const px = p.x + dx * t, py = p.y + dy * t;
        if (Math.hypot(f.x - px, f.y - py) < f.r + 0.15) { if (t < bestD) { bestD = t; hit = f; } }
      }
      if (hit) { hit.hp -= DATA.weapons.pulse.dmg; hit.hitT = 0.15;
        if (hit.hp <= 0) { g.foes.splice(g.foes.indexOf(hit), 1); s.kills++; s.score += hit.score; toast(s, `+${hit.score} ${DATA.enemies[hit.type].name} destroyed`); } }
    }
    // enemies
    for (const f of g.foes) {
      if (f.hitT > 0) f.hitT -= dt;
      f.atkT -= dt;
      const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 1;
      const dfn = DATA.enemies[f.type];
      if (d < 0.8) { // contact attack
        if (f.atkT <= 0 && g.inv <= 0) { f.atkT = 1.0; p.hp -= f.dmg; g.inv = 0.6;
          if (p.hp <= 0) { p.hp = 0; s.phase = 'dead'; toast(s, 'SIGNAL LOST'); return; } }
      } else if (f.speed > 0 && dfn) {
        // chase if beast; plants (speed low) shuffle slowly
        const stepLen = f.speed * dt * (dfn.speed > 0.8 ? 1 : 0.4);
        const nx = f.x + dx / d * stepLen, ny = f.y + dy / d * stepLen;
        const fr = f.r;
        const free = (x, y) => tile(s, x - fr, y - fr) !== '#' && tile(s, x + fr, y - fr) !== '#' && tile(s, x - fr, y + fr) !== '#' && tile(s, x + fr, y + fr) !== '#' && tile(s, x, y - fr) !== '#' && tile(s, x, y + fr) !== '#' && tile(s, x - fr, y) !== '#' && tile(s, x + fr, y) !== '#';
        if (free(nx, f.y)) f.x = nx;
        if (free(f.x, ny)) f.y = ny;
      }
    }
    // exit
    if (Math.hypot(g.exitX - p.x, g.exitY - p.y) < 0.6) {
      s.score += 500;
      if (s.level + 1 >= DATA.levels.length) { s.phase = 'win'; toast(s, 'ENGINE DEMO COMPLETE'); }
      else { s.level++; loadLevel(s); toast(s, `SECTOR ${s.level + 1}`); }
    }
    // ammo pickup: none (keeps simple) — resupply on level load only
  }
  return { create, start, step, loadLevel, tile };
})();
if (typeof module !== 'undefined') module.exports = SIM;
