'use strict';
/* Raycast Menagerie renderer: first-person halls with textured mossy stone,
   fog, overgrown creature sprites hidden correctly behind walls, a pulse gun
   in hand, a minimap and a HUD. Reads the simulation state and draws it; it
   never changes the rules. */
const RENDER = (() => {
  const VW = 960, VH = 540;            // canvas size game.js starts with
  const SW = 1280, SH = 720;           // stage size
  const RAYS = 480;                    // wall columns cast across the window
  const FOG = 11;                      // distance where walls fade out
  const TEX = 64;
  const TAU = Math.PI * 2;
  const rnd = n => FX.rnd(n);
  const INK = '#06070d';
  const MONO = "'Consolas','SF Mono','Menlo',monospace";
  const FONT = "'Trebuchet MS','Segoe UI',sans-serif";
  const look = { phase: '', ammo: 0, flash: 0, hp: 100, hurt: 0, kills: 0, bob: 0, bobT: 0, px: 0, py: 0 };
  let textures = null, spriteCanvas = null, demo = null;

  // ---------- textures, painted once ----------
  function makeTex(paint) { const c = document.createElement('canvas'); c.width = c.height = TEX; paint(c.getContext('2d')); return c; }
  function stone(g, seed, moss) {
    g.fillStyle = '#4a4238'; g.fillRect(0, 0, TEX, TEX);
    for (let r = 0; r < 4; r++) for (let c = -1; c < 3; c++) {
      const x = c * 32 + (r % 2) * 16, y = r * 16, n = seed + r * 7 + c;
      const l = 70 + rnd(n) * 30;
      g.fillStyle = `rgb(${l + 18},${l + 8},${l - 6})`; g.fillRect(x + 1, y + 1, 30, 14);
      g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 1, y + 1, 30, 2);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 1, y + 13, 30, 2);
      for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x + 2 + rnd(n + k) * 26, y + 2 + rnd(n + k + 9) * 10, 2, 2); }
    }
    if (moss) {
      for (let k = 0; k < 140; k++) { const x = rnd(seed + k * 3) * TEX, y = Math.pow(rnd(seed + k * 5), 2) * TEX; g.fillStyle = rnd(k + seed) < 0.5 ? 'rgba(76,140,60,.75)' : 'rgba(120,180,70,.6)'; g.fillRect(x, y, 3, 2 + rnd(k) * 3); }
      g.strokeStyle = 'rgba(70,130,50,.9)'; g.lineWidth = 2;
      for (let v = 0; v < 3; v++) { let x = 8 + rnd(seed + v) * 48; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y < TEX; y += 6) { x += (rnd(seed + v * 10 + y) - 0.5) * 6; g.lineTo(x, y); } g.stroke(); g.fillStyle = '#7cc46a'; for (let y = 8; y < TEX; y += 12) { g.beginPath(); g.ellipse(x + 3, y, 3, 1.6, 0.5, 0, TAU); g.fill(); } }
    }
  }
  function door(g) {
    g.fillStyle = '#1d2a24'; g.fillRect(0, 0, TEX, TEX);
    g.fillStyle = '#2f4a3c'; g.fillRect(6, 4, 52, 60);
    g.fillStyle = '#69f0ae'; g.fillRect(10, 8, 44, 3); g.fillRect(10, 8, 3, 52); g.fillRect(51, 8, 3, 52);
    g.fillStyle = 'rgba(105,240,174,.35)'; g.fillRect(13, 11, 38, 49);
    g.fillStyle = '#0d1812'; g.font = 'bold 13px monospace'; g.textAlign = 'center'; g.fillText('EXIT', 32, 30);
    g.fillStyle = '#b9f6ca'; g.beginPath(); g.moveTo(24, 40); g.lineTo(40, 40); g.lineTo(32, 52); g.fill();
  }
  function ensureTextures() {
    if (textures) return;
    textures = { walls: [makeTex(g => stone(g, 11, false)), makeTex(g => stone(g, 37, true)), makeTex(g => stone(g, 83, true))], door: makeTex(door) };
    spriteCanvas = document.createElement('canvas'); spriteCanvas.width = spriteCanvas.height = 192;
  }

  // ---------- creatures, painted into a 192x192 sprite each frame ----------
  function paintPlant(g, t, hit, x0) {
    const sway = Math.sin(t * 2 + x0) * 6, bite = Math.max(0, Math.sin(t * 5 + x0)) * 0.5;
    g.strokeStyle = INK; g.lineWidth = 5;
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(96, 186); g.quadraticCurveTo(96 + sd * 70, 170, 96 + sd * 80, 140); g.quadraticCurveTo(96 + sd * 30, 160, 96, 186); g.fillStyle = hit ? '#fff' : '#3f8f3a'; g.fill(); g.stroke(); }
    g.strokeStyle = INK; g.lineWidth = 16; g.beginPath(); g.moveTo(96, 188); g.quadraticCurveTo(96 + sway, 130, 96 + sway * 1.5, 80); g.stroke();
    g.strokeStyle = hit ? '#fff' : '#5aa548'; g.lineWidth = 10; g.stroke();
    g.save(); g.translate(96 + sway * 1.5, 70);
    for (const sd of [-1, 1]) {
      g.save(); g.rotate(sd * (0.35 + bite));
      g.beginPath(); g.ellipse(0, sd * -2, 46, 28, 0, sd > 0 ? Math.PI : 0, sd > 0 ? TAU : Math.PI); g.closePath();
      g.fillStyle = hit ? '#fff' : (sd < 0 ? '#c62828' : '#e53935'); g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
      g.fillStyle = '#fff59d'; for (let k = -36; k <= 36; k += 12) { g.beginPath(); g.moveTo(k - 5, 0); g.lineTo(k, sd * 10); g.lineTo(k + 5, 0); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.7)'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(-26 + k * 13, sd * -16, 3, 0, TAU); g.fill(); }
      g.restore();
    }
    g.restore();
  }
  function paintBeast(g, t, hit, x0) {
    const step = Math.sin(t * 9 + x0) * 6, breathe = Math.sin(t * 3 + x0) * 3;
    g.fillStyle = INK; for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(96 + sd * 36 + sd * step * 0.3, 176 - Math.max(0, sd * step), 18, 12, 0, 0, TAU); g.fill(); }
    g.beginPath(); g.ellipse(96, 122 + breathe * 0.5, 64, 58 + breathe, 0, 0, TAU);
    const grad = g.createRadialGradient(80, 100, 10, 96, 122, 70); grad.addColorStop(0, hit ? '#fff' : '#ff8a80'); grad.addColorStop(0.6, hit ? '#fff' : '#d32f2f'); grad.addColorStop(1, hit ? '#fff' : '#6d0f0f');
    g.fillStyle = grad; g.fill(); g.strokeStyle = INK; g.lineWidth = 5; g.stroke();
    g.strokeStyle = 'rgba(60,0,0,.45)'; g.lineWidth = 3; for (let k = 0; k < 9; k++) { const a = -2.6 + k * 0.32; g.beginPath(); g.moveTo(96 + Math.cos(a) * 58, 122 + Math.sin(a) * 52); g.lineTo(96 + Math.cos(a) * 68, 122 + Math.sin(a) * 62); g.stroke(); }
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(96 + sd * 34, 76); g.quadraticCurveTo(96 + sd * 66, 52, 96 + sd * 58, 18); g.quadraticCurveTo(96 + sd * 50, 52, 96 + sd * 20, 70); g.fillStyle = '#f5e6c8'; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); }
    for (const sd of [-1, 1]) { g.beginPath(); g.arc(96 + sd * 22, 104, 12, 0, TAU); g.fillStyle = '#fffde7'; g.fill(); g.stroke(); g.beginPath(); g.arc(96 + sd * 20, 106, 6, 0, TAU); g.fillStyle = '#ffeb3b'; g.fill(); g.beginPath(); g.arc(96 + sd * 20, 106, 2.5, 0, TAU); g.fillStyle = INK; g.fill(); }
    g.beginPath(); g.moveTo(62, 140); g.quadraticCurveTo(96, 168, 130, 140); g.closePath(); g.fillStyle = '#3a0505'; g.fill(); g.stroke();
    g.fillStyle = '#fffde7'; for (let k = 68; k < 126; k += 10) { g.beginPath(); g.moveTo(k, 142); g.lineTo(k + 5, 152); g.lineTo(k + 10, 142); g.fill(); }
  }
  function paintExitSign(g, t) {
    g.fillStyle = 'rgba(105,240,174,.25)'; g.beginPath(); g.arc(96, 96, 80, 0, TAU); g.fill();
    g.save(); g.translate(96, 96 + Math.sin(t * 3) * 8);
    g.fillStyle = '#69f0ae'; g.strokeStyle = INK; g.lineWidth = 5;
    g.beginPath(); g.moveTo(-26, -40); g.lineTo(26, -40); g.lineTo(26, 0); g.lineTo(46, 0); g.lineTo(0, 48); g.lineTo(-46, 0); g.lineTo(-26, 0); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }

  // ---------- ray casting (same maths as before, textured) ----------
  function cast(g, p, rdx, rdy) {
    let mapX = Math.floor(p.x), mapY = Math.floor(p.y);
    const ddx = Math.abs(1 / (rdx || 1e-9)), ddy = Math.abs(1 / (rdy || 1e-9));
    let stepX, stepY, sdx, sdy;
    if (rdx < 0) { stepX = -1; sdx = (p.x - mapX) * ddx; } else { stepX = 1; sdx = (mapX + 1 - p.x) * ddx; }
    if (rdy < 0) { stepY = -1; sdy = (p.y - mapY) * ddy; } else { stepY = 1; sdy = (mapY + 1 - p.y) * ddy; }
    let side = 0;
    for (let guard = 0; guard < 64; guard++) {
      if (sdx < sdy) { sdx += ddx; mapX += stepX; side = 0; } else { sdy += ddy; mapY += stepY; side = 1; }
      if (mapX < 0 || mapY < 0 || mapX >= g.W || mapY >= g.H) break;
      const c = g.grid[mapY][mapX];
      if (c === '#' || c === 'E') {
        const dist = Math.max(0.01, side === 0 ? sdx - ddx : sdy - ddy);
        let wallX = side === 0 ? p.y + dist * rdy : p.x + dist * rdx; wallX -= Math.floor(wallX);
        return { dist, side, mapX, mapY, exit: c === 'E', wallX };
      }
    }
    return { dist: 64, side: 0, mapX: 0, mapY: 0, exit: false, wallX: 0 };
  }

  function world(ctx, s, v, t) {
    ensureTextures();
    const g = s.s, p = g.p, X0 = v.x, Y0 = v.y, W = v.w, H = v.h, HZ = Y0 + H / 2 + look.bob * 0.3;
    // ceiling: dark vaulted gradient; floor: earthy gradient with light bands
    ctx.fillStyle = FX.fade(ctx, 0, Y0, 0, HZ, ['#07080f', '#151a26', '#232a33']); ctx.fillRect(X0, Y0, W, HZ - Y0);
    ctx.fillStyle = FX.fade(ctx, 0, HZ, 0, Y0 + H, ['#1b1912', '#3a3022', '#5a4a33']); ctx.fillRect(X0, HZ, W, Y0 + H - HZ);
    for (let k = 1; k < 14; k++) { ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(X0, Math.min(Y0 + H, HZ + H * 0.5 / (15 - k) * 1.2), W, 1.5); }
    // the field of view widens with the window so walls keep their proportions
    const plane = Math.tan(DATA.player.fov / 2) * (W / H) / (SW / SH);
    const ca = Math.cos(p.angle), sa = Math.sin(p.angle), plX = -sa * plane, plY = ca * plane;
    const colW = W / RAYS, zbuf = new Float32Array(RAYS), scale = (W / 2) / plane;
    for (let i = 0; i < RAYS; i++) {
      const camX = 2 * (i + 0.5) / RAYS - 1;
      const h = cast(g, p, ca + plX * camX, sa + plY * camX);
      zbuf[i] = h.dist;
      const lineH = scale / h.dist, y0 = HZ - lineH / 2, x = X0 + i * colW;
      const tex = h.exit ? textures.door : textures.walls[(h.mapX * 7 + h.mapY * 3) % 3];
      let tx = Math.floor(h.wallX * TEX); if (h.side === 0 && ca + plX * camX < 0 || h.side === 1 && sa + plY * camX > 0) tx = TEX - tx - 1;
      ctx.drawImage(tex, tx, 0, 1, TEX, x, y0, colW + 0.6, lineH);
      const fog = Math.min(1, h.dist / FOG), dark = (h.side ? 0.25 : 0) + fog * 0.75;
      if (dark > 0.02) { ctx.fillStyle = `rgba(8,10,18,${Math.min(0.92, dark)})`; ctx.fillRect(x, y0, colW + 0.6, lineH); }
      if (h.exit) { ctx.fillStyle = `rgba(105,240,174,${0.15 * (1 - fog)})`; ctx.fillRect(x, y0, colW + 0.6, lineH); }
    }
    // sprites, far to near, clipped column by column against the wall depth
    const sprites = g.foes.map(f => ({ x: f.x, y: f.y, f, kind: f.type === 2 ? 'beast' : 'plant', size: f.type === 2 ? 0.85 : 0.95 }));
    if (g.exitX) sprites.push({ x: g.exitX, y: g.exitY, kind: 'exit', size: 0.6 });
    const invDet = 1 / (plX * sa - ca * plY);
    const items = sprites.map(sp => {
      const rx = sp.x - p.x, ry = sp.y - p.y;
      return { sp, tx: invDet * (sa * rx - ca * ry), ty: invDet * (-plY * rx + plX * ry) };
    }).filter(o => o.ty > 0.1).sort((a, b) => b.ty - a.ty);
    for (const o of items) {
      const { sp, ty, tx } = o;
      const cx = (RAYS / 2) * (1 + tx / ty), size = scale / ty * sp.size;
      const sizeCols = size / colW;
      const c0 = Math.max(0, Math.floor(cx - sizeCols / 2)), c1 = Math.min(RAYS - 1, Math.ceil(cx + sizeCols / 2));
      if (c1 < 0 || c0 >= RAYS || c1 < c0) continue;
      const sg = spriteCanvas.getContext('2d'); sg.clearRect(0, 0, 192, 192);
      const hit = sp.f && sp.f.hitT > 0;
      if (sp.kind === 'plant') paintPlant(sg, t, hit, sp.x * 3);
      else if (sp.kind === 'beast') paintBeast(sg, t, hit, sp.x * 3);
      else paintExitSign(sg, t);
      const yb = HZ + scale / ty * 0.5, yTop = yb - size, fog = Math.min(1, ty / FOG);
      const seen = zbuf[Math.min(RAYS - 1, Math.max(0, Math.round(cx)))] > ty;
      if (sp.kind !== 'exit' && seen) { ctx.fillStyle = `rgba(0,0,0,${0.45 * (1 - fog)})`; FX.disc(ctx, X0 + cx * colW, yb - size * 0.02, size * 0.35, size * 0.06); ctx.fill(); }
      // draw the whole sprite once per run of columns not hidden by a nearer wall
      ctx.globalAlpha = 1 - fog * 0.85;
      let run = -1;
      for (let c = c0; c <= c1 + 1; c++) {
        const open = c <= c1 && zbuf[c] >= ty;
        if (open && run < 0) run = c;
        if (!open && run >= 0) {
          ctx.save(); ctx.beginPath(); ctx.rect(X0 + run * colW, yTop - 2, (c - run) * colW, size + 4); ctx.clip();
          ctx.drawImage(spriteCanvas, X0 + (cx - sizeCols / 2) * colW, yTop, size, size);
          ctx.restore(); run = -1;
        }
      }
      ctx.globalAlpha = 1;
      if (sp.f && sp.f.hp < sp.f.maxHp && zbuf[Math.min(RAYS - 1, Math.max(0, Math.round(cx)))] > ty) FX.bar(ctx, X0 + cx * colW - size * 0.25, yTop - 12, size * 0.5, Math.max(4, size * 0.04), sp.f.hp / sp.f.maxHp, ['#ff8a80', '#c62828']);
      if (sp.kind === 'exit' && zbuf[Math.min(RAYS - 1, Math.max(0, Math.round(cx)))] > ty) FX.glow(ctx, X0 + cx * colW, yTop + size / 2, size, '#69f0ae', 0.4 * (1 - fog));
    }
    return { HZ };
  }

  // ---------- gun, crosshair, minimap, HUD ----------
  function gun(ctx, s, v, t) {
    const g = s.s, cd = DATA.weapons.pulse.cd, kick = Math.max(0, g.fireCd / cd);
    const bx = v.x + v.w / 2 + v.w * 0.16 + Math.sin(look.bobT) * 10, by = v.y + v.h + 10 + Math.abs(Math.cos(look.bobT)) * 10 + kick * 26;
    ctx.save(); ctx.translate(bx, by); ctx.rotate(-0.12);
    if (look.flash > 0) { FX.glow(ctx, -40, -300, 160, '#69f0ae', look.flash * 6); ctx.fillStyle = '#e8fff2'; FX.disc(ctx, -40, -296, 26 * look.flash * 10); ctx.fill(); }
    FX.poly(ctx, [-70, -280, -10, -280, 40, -60, 40, 20, -110, 20, -100, -120]); FX.ink(ctx, FX.fade(ctx, -110, 0, 40, 0, ['#2a313d', '#5b6678', '#2a313d']), 4, INK);
    FX.box(ctx, -66, -296, 52, 26, 6); FX.ink(ctx, '#3a4352', 3, INK);
    ctx.fillStyle = g.fireCd > 0 ? '#ff8a65' : '#69f0ae'; FX.box(ctx, -56, -200, 32, 90, 6); ctx.fill();
    FX.glow(ctx, -40, -155, 60, g.fireCd > 0 ? '#ff8a65' : '#69f0ae', 0.5);
    for (let k = 0; k < 5; k++) { ctx.fillStyle = k < Math.ceil(g.ammo / DATA.weapons.pulse.maxAmmo * 5) ? '#b9f6ca' : 'rgba(255,255,255,.12)'; ctx.fillRect(-54 + k * 6, -100, 4, 12); }
    ctx.fillStyle = '#c68e5f'; FX.poly(ctx, [-120, 20, -60, -60, 20, -40, 30, 40]); FX.ink(ctx, '#e0a878', 3, INK);
    ctx.restore();
    const cx = v.x + v.w / 2, cy = v.y + v.h / 2;
    ctx.strokeStyle = 'rgba(232,255,242,.85)'; ctx.lineWidth = 2;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.beginPath(); ctx.moveTo(cx + dx * 6, cy + dy * 6); ctx.lineTo(cx + dx * (14 + kick * 8), cy + dy * (14 + kick * 8)); ctx.stroke(); }
  }
  function minimap(ctx, s, v) {
    const g = s.s, p = g.p, k = Math.min(9, 170 / g.W), w = g.W * k, h = g.H * k, x = v.x + v.w - w - 20, y = v.y + 20;
    FX.box(ctx, x - 8, y - 8, w + 16, h + 16, 10); FX.ink(ctx, 'rgba(6,8,14,.75)', 1.5, 'rgba(126,87,194,.6)');
    for (let ty = 0; ty < g.H; ty++) for (let tx = 0; tx < g.W; tx++) {
      const c = g.grid[ty][tx]; if (c === '.') continue;
      ctx.fillStyle = c === 'E' ? '#69f0ae' : '#5a5246'; ctx.fillRect(x + tx * k, y + ty * k, k, k);
    }
    for (const f of g.foes) { ctx.fillStyle = f.type === 2 ? '#ef5350' : '#66bb6a'; FX.disc(ctx, x + f.x * k, y + f.y * k, k * 0.38); ctx.fill(); }
    ctx.save(); ctx.translate(x + p.x * k, y + p.y * k); ctx.rotate(p.angle);
    ctx.fillStyle = 'rgba(255,235,59,.18)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, k * 4, -DATA.player.fov / 2, DATA.player.fov / 2); ctx.fill();
    FX.poly(ctx, [k * 0.7, 0, -k * 0.45, k * 0.4, -k * 0.45, -k * 0.4]); ctx.fillStyle = '#ffeb3b'; ctx.fill();
    ctx.restore();
  }
  function hud(ctx, s, v) {
    const g = s.s, p = g.p, y = v.y + v.h - 70, x = v.x + 22;
    FX.box(ctx, x, y, 420, 52, 12); FX.ink(ctx, 'rgba(6,8,14,.78)', 1.5, 'rgba(126,87,194,.6)');
    FX.text(ctx, '✚', x + 22, y + 27, { size: 22, weight: 900, color: '#ff8a80' });
    FX.bar(ctx, x + 40, y + 16, 150, 20, p.hp / DATA.player.hp, ['#ff8a80', '#c62828']);
    FX.text(ctx, `${Math.ceil(p.hp)}`, x + 115, y + 27, { size: 13, font: MONO, weight: 700, color: '#fff' });
    FX.text(ctx, '⚡', x + 214, y + 27, { size: 20, color: '#69f0ae' });
    FX.text(ctx, `${g.ammo}`, x + 232, y + 28, { size: 24, align: 'left', font: MONO, weight: 700, color: g.ammo ? '#b9f6ca' : '#ff8a80' });
    FX.text(ctx, `${s.score}`, x + 400, y + 20, { size: 18, align: 'right', font: MONO, weight: 700, color: '#ffe082' });
    FX.text(ctx, `${s.kills} downed`, x + 400, y + 38, { size: 12, align: 'right', font: MONO, color: '#b0bec5' });
    FX.text(ctx, DATA.levels[s.level].name, v.x + 24, v.y + 32, { size: 20, align: 'left', font: MONO, weight: 700, color: '#d1c4e9', line: INK, width: 4 });
    FX.text(ctx, `${g.foes.length} creatures left · find the green EXIT`, v.x + 24, v.y + 56, { size: 13, align: 'left', color: '#b0bec5', line: INK, width: 3 });
    FX.text(ctx, '←/→ turn · ↑/↓ move · Q/E strafe · Space fire', v.x + v.w - 22, v.y + v.h - 22, { size: 12, align: 'right', color: 'rgba(220,220,240,.6)' });
    if (s.msgT > 0 && s.phase === 'play') {
      ctx.globalAlpha = Math.min(1, s.msgT * 2);
      FX.text(ctx, s.msg, v.x + v.w / 2, v.y + v.h * 0.28, { size: 30, weight: 900, color: '#ffe082', line: INK, width: 6, font: MONO });
      ctx.globalAlpha = 1;
    }
  }

  // ---------- title and end ----------
  function drawTitle(ctx) {
    const v = FX.begin(ctx, SW, SH), t = v.t;
    ensureTextures();
    // the title scene is a real raycast view down a demo corridor
    if (!demo) {
      const rows = ['#######', '###E###', '#.....#', '#.#.#.#', '#.....#', '##...##', '#.....#', '#.#.#.#', '#.....#', '#.....#', '#######'];
      const foe = (x, y, type) => ({ x, y, type, hp: 2, maxHp: 2, hitT: 0 });
      demo = { s: { W: 7, H: rows.length, grid: rows.map(r => r.split('')), p: { x: 3.5, y: 9.2, angle: -Math.PI / 2 }, foes: [foe(2.9, 6.0, 1), foe(4.1, 4.2, 2)], exitX: 3.5, exitY: 2.2 } };
    }
    demo.s.p.angle = -Math.PI / 2 + (v.calm ? 0 : Math.sin(t * 0.4) * 0.18);
    world(ctx, demo, v, t);
    FX.vignette(ctx, 0.6);
    FX.text(ctx, 'RAYCAST', SW / 2, 140, { size: 96, font: MONO, weight: 900, color: FX.fade(ctx, 0, 90, 0, 180, ['#e1bee7', '#9575cd', '#5e35b1']), line: INK, width: 10 });
    FX.text(ctx, 'MENAGERIE', SW / 2, 230, { size: 70, font: MONO, weight: 900, color: '#81c784', line: INK, width: 8 });
    FX.text(ctx, 'Strange things grow in these halls', SW / 2, 290, { size: 24, color: '#e0f2f1', line: INK, width: 4 });
    FX.box(ctx, SW / 2 - 250, 470, 500, 140, 14); FX.ink(ctx, 'rgba(6,8,14,.85)', 1.5, 'rgba(126,87,194,.6)');
    FX.text(ctx, 'Blast the creatures. Reach the green EXIT.', SW / 2, 500, { size: 19, color: '#e0f2f1', weight: 700 });
    FX.text(ctx, '←/→ turn   ↑/↓ move   Q/E strafe   Space fire', SW / 2, 540, { size: 17, color: '#b0bec5', font: MONO });
    ctx.globalAlpha = v.calm ? 1 : 0.7 + Math.sin(t * 4) * 0.3;
    FX.text(ctx, 'PRESS ENTER', SW / 2, 586, { size: 28, font: MONO, weight: 900, color: '#ffe082', line: INK, width: 5 });
    ctx.globalAlpha = 1;
  }
  function drawEnd(ctx, s, v) {
    const win = s.phase === 'win', cx = v.x + v.w / 2, cy = v.y + v.h / 2;
    ctx.fillStyle = win ? 'rgba(4,20,12,.72)' : 'rgba(30,0,4,.75)'; ctx.fillRect(v.x, v.y, v.w, v.h);
    FX.box(ctx, cx - 260, cy - 110, 520, 220, 16); FX.ink(ctx, 'rgba(6,8,14,.92)', 2, win ? '#69f0ae' : '#ef5350');
    FX.text(ctx, win ? 'ALL HALLS CLEARED' : 'SIGNAL LOST', cx, cy - 46, { size: 42, font: MONO, weight: 900, color: win ? '#69f0ae' : '#ef5350', line: INK, width: 6, fit: 480 });
    FX.text(ctx, `SCORE ${s.score}  ·  ${s.kills} creatures`, cx, cy + 10, { size: 22, font: MONO, weight: 700, color: '#ffe082' });
    FX.text(ctx, 'ENTER — title screen', cx, cy + 64, { size: 18, font: MONO, color: '#e0f2f1' });
  }

  // ---------- frame ----------
  function watch(s) {
    const g = s.s, dt = FX.view.dt;
    if (look.phase !== s.phase) { look.phase = s.phase; look.ammo = g.ammo; look.hp = g.p.hp; look.kills = s.kills; }
    if (g.ammo < look.ammo) look.flash = 0.09;
    look.ammo = g.ammo; look.flash = Math.max(0, look.flash - dt);
    if (g.p.hp < look.hp) look.hurt = 0.4;
    look.hp = g.p.hp; look.hurt = Math.max(0, look.hurt - dt);
    const moved = Math.hypot(g.p.x - look.px, g.p.y - look.py);
    look.px = g.p.x; look.py = g.p.y;
    if (!FX.view.calm && moved > 0.001 && moved < 1) look.bobT += moved * 6;
    look.bob = FX.view.calm ? 0 : Math.sin(look.bobT * 2) * 6;
  }
  function draw(ctx, s) {
    if (s.phase === 'title' || !s.s) { look.phase = s.phase; drawTitle(ctx); return; }
    const v = FX.begin(ctx, SW, SH), t = v.t;
    watch(s);
    world(ctx, s, v, t);
    FX.vignette(ctx, 0.5);
    if (s.phase === 'play') gun(ctx, s, v, t);
    if (look.hurt > 0) { ctx.fillStyle = `rgba(200,0,20,${look.hurt * 0.5})`; ctx.fillRect(v.x, v.y, v.w, v.h); }
    minimap(ctx, s, v);
    hud(ctx, s, v);
    if (s.phase === 'dead' || s.phase === 'win') drawEnd(ctx, s, v);
  }
  return { draw, VW, VH };
})();
