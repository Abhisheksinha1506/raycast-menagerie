'use strict';
// Raycast Menagerie — canvas renderer.
// Wolfenstein-style raycaster: textured dungeon/garden walls,
// glowing exit portal, detailed billboard creatures (Spore Plant,
// Kill Beast), weapon viewmodel with muzzle flash, styled HUD.
// cast() DDA is unchanged — it defines the level geometry.
const RENDER = (() => {
  const VW = 960, VH = 540;

  // per-level art themes
  const THEMES = [
    { // TEST CHAMBER 1 — cold stone bunker
      sky0: '#070a14', sky1: '#16233e',
      floor0: '#2a241a', floor1: '#171310',
      wallA: [96, 84, 70], wallB: [70, 60, 52], sideMul: 0.68,
      trim: 'rgba(140,190,255,0.25)', name: 'bunker'
    },
    { // TANGLE GARDEN — overgrown hedge maze
      sky0: '#0a1410', sky1: '#1e3428',
      floor0: '#22301e', floor1: '#101a0e',
      wallA: [52, 96, 54], wallB: [38, 74, 40], sideMul: 0.68,
      trim: 'rgba(160,255,140,0.22)', name: 'garden'
    },
  ];

  function cast(s, col) {
    const g = s.s, p = g.p;
    const W = VW, H = VH;
    const planeScale = Math.tan(DATA.player.fov / 2);
    const ca = Math.cos(p.angle), sa = Math.sin(p.angle);
    const plX = -sa * planeScale, plY = ca * planeScale;
    const colX = 2 * col / W - 1;
    const rdx = ca + plX * colX, rdy = sa + plY * colX;
    let mapX = Math.floor(p.x), mapY = Math.floor(p.y);
    const ddx = Math.abs(1 / (rdx || 1e-9)), ddy = Math.abs(1 / (rdy || 1e-9));
    let stepX, stepY, sdx, sdy;
    if (rdx < 0) { stepX = -1; sdx = (p.x - mapX) * ddx; } else { stepX = 1; sdx = (mapX + 1 - p.x) * ddx; }
    if (rdy < 0) { stepY = -1; sdy = (p.y - mapY) * ddy; } else { stepY = 1; sdy = (mapY + 1 - p.y) * ddy; }
    let side = 0, guard = 0;
    while (guard++ < 64) {
      if (sdx < sdy) { sdx += ddx; mapX += stepX; side = 0; } else { sdy += ddy; mapY += stepY; side = 1; }
      if (mapX < 0 || mapY < 0 || mapX >= g.W || mapY >= g.H) return { dist: 64, side, mapX, mapY };
      const c = g.grid[mapY][mapX];
      if (c === '#' || c === 'E') {
        let dist = side === 0 ? sdx - ddx : sdy - ddy;
        return { dist: Math.max(0.01, dist), side, mapX, mapY, exit: c === 'E' };
      }
    }
    return { dist: 64, side: 0 };
  }

  function hash(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0) / 4294967296;
  }

  function draw(ctx, s) {
    if (s.phase === 'title') return drawTitle(ctx, s);
    const g = s.s, W = VW, H = VH;
    const th = THEMES[s.level] || THEMES[0];
    const t = s.time;

    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, H / 2);
    sky.addColorStop(0, th.sky0); sky.addColorStop(1, th.sky1);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H / 2);
    if (th.name === 'bunker') {
      // stars + a cold moon
      for (let i = 0; i < 90; i++) {
        const sx = (i * 173) % W, sy = (i * 97) % (H * 0.42);
        ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 1.5 + i));
        ctx.fillStyle = '#cfe0ff'; ctx.fillRect(sx, sy, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#dfe8f0'; ctx.beginPath(); ctx.arc(W * 0.78, H * 0.16, 16, 0, 7); ctx.fill();
      ctx.fillStyle = th.sky0; ctx.beginPath(); ctx.arc(W * 0.78 - 5, H * 0.16 - 3, 13, 0, 7); ctx.fill();
    } else {
      // garden — aurora-ish glow + fireflies
      const ag = ctx.createLinearGradient(0, 0, 0, H / 2);
      ag.addColorStop(0, 'rgba(80,200,140,0)'); ag.addColorStop(0.7, 'rgba(120,255,160,0.14)'); ag.addColorStop(1, 'rgba(120,255,160,0)');
      ctx.fillStyle = ag; ctx.fillRect(0, 0, W, H / 2);
      for (let i = 0; i < 16; i++) {
        const fx = (i * 197 + t * 22) % W, fy = H * 0.15 + hash(i, 5) * H * 0.35 + Math.sin(t * 2 + i) * 8;
        ctx.globalAlpha = 0.3 + 0.6 * Math.abs(Math.sin(t * 3 + i * 2));
        ctx.fillStyle = '#d8ff9a'; ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // floor — checker planks with perspective-ish stripes
    const fl = ctx.createLinearGradient(0, H / 2, 0, H);
    fl.addColorStop(0, th.floor0); fl.addColorStop(1, th.floor1);
    ctx.fillStyle = fl; ctx.fillRect(0, H / 2, W, H / 2);
    for (let i = 0; i < 8; i++) {
      const y = H / 2 + (i / 8) * (H / 2);
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, y, W, 2);
    }

    // walls
    const zbuf = new Float32Array(W);
    const p = g.p;
    for (let col = 0; col < W; col += 2) {
      const h = cast(s, col);
      const lineH = Math.min(H * 2, H / h.dist);
      const y0 = H / 2 - lineH / 2;
      const fog = Math.max(0.12, 1 - h.dist / 15);
      const sideMul = h.side ? th.sideMul : 1;
      const tex = hash(h.mapX * 3 + (h.side ? 7 : 0), h.mapY * 5);
      const isExit = h.exit;
      let r, gg, b;
      if (isExit) { r = 40; gg = 190; b = 90; }
      else {
        const base = tex > 0.6 ? th.wallA : th.wallB;
        r = base[0]; gg = base[1]; b = base[2];
      }
      ctx.fillStyle = `rgb(${r * fog * sideMul | 0},${gg * fog * sideMul | 0},${b * fog * sideMul | 0})`;
      ctx.fillRect(col, y0, 2, lineH);
      // texture: horizontal mortar lines every ~12px of wall height
      const mortarEvery = Math.max(6, lineH / 6 | 0);
      ctx.fillStyle = `rgba(0,0,0,${0.22 * fog})`;
      for (let my = y0 + mortarEvery; my < y0 + lineH; my += mortarEvery) ctx.fillRect(col, my, 2, 1);
      // vertical seams every ~14 columns
      if (((col / 2) | 0) % 14 === 0) { ctx.fillStyle = `rgba(0,0,0,${0.3 * fog})`; ctx.fillRect(col, y0, 2, lineH); }
      // top edge highlight (fake lighting)
      ctx.fillStyle = `rgba(255,255,255,${0.1 * fog * sideMul})`;
      ctx.fillRect(col, y0, 2, Math.min(3, lineH * 0.05));
      // exit glow trim
      if (isExit) {
        ctx.fillStyle = `rgba(140,255,180,${0.5 * fog})`;
        ctx.fillRect(col, y0, 2, Math.min(4, lineH * 0.06));
        ctx.fillRect(col, y0 + lineH - Math.min(4, lineH * 0.06), 2, Math.min(4, lineH * 0.06));
      }
      zbuf[col] = h.dist;
      zbuf[col + 1] = h.dist;
    }

    // sprites
    const ca = Math.cos(p.angle), sa = Math.sin(p.angle);
    const plX = -sa * Math.tan(DATA.player.fov / 2), plY = ca * Math.tan(DATA.player.fov / 2);
    const sprites = g.foes.map(f => ({ ...f, kind: 'e' }));
    if (g.exitX) sprites.push({ x: g.exitX, y: g.exitY, kind: 'exit', r: 0.4, color: '#66bb6a' });
    for (const sp of sprites) {
      const relX = sp.x - p.x, relY = sp.y - p.y;
      const invDet = 1 / (plX * ca - plY * sa);
      const tx = invDet * (ca * relY - sa * relX);
      const ty = invDet * (-plY * relY + plX * relX);
      if (ty <= 0.05) continue;
      const screenX = (W / 2) * (1 + tx / ty);
      const size = (H / ty) * (sp.kind === 'exit' ? 1.0 : 0.9);
      const y0 = H / 2 + size / 2;
      if (screenX < -size || screenX > W + size) continue;
      const shade = Math.max(0.15, 1 - ty / 15);
      if (sp.kind === 'exit') {
        drawExit(ctx, screenX, y0, size, t, shade);
      } else {
        drawCreature(ctx, sp, screenX, y0, size, t, shade, DATA.enemies[sp.type]);
      }
      if (sp.hitT > 0) {
        ctx.strokeStyle = `rgba(255,255,255,${sp.hitT * 4})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(screenX, y0 - size / 2, size * 0.5 + sp.hitT * 30, 0, 7); ctx.stroke();
      }
    }

    // weapon viewmodel
    drawWeapon(ctx, s, W, H, t);

    // HUD
    drawHUD(ctx, s);
    if (s.msgT > 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(W / 2 - ctx.measureText(s.msg).width / 2 - 14, H / 3 - 24, ctx.measureText(s.msg).width + 28, 34);
      ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 20px monospace';
      ctx.fillText(s.msg, W / 2, H / 3);
    }
    if (s.phase === 'dead' || s.phase === 'win' || s.phase === 'levelclear') drawEnd(ctx, s);
  }

  function drawExit(ctx, x, y0, size, t, shade) {
    const w = size * 0.8, h = size * 1.0;
    const x0 = x - w / 2, y1 = y0 - h;
    // glow
    const g = ctx.createRadialGradient(x, y0 - h / 2, 2, x, y0 - h / 2, size * 0.7);
    g.addColorStop(0, `rgba(120,255,170,${0.5 * shade})`); g.addColorStop(1, 'rgba(120,255,170,0)');
    ctx.fillStyle = g; ctx.fillRect(x0 - size * 0.4, y1 - size * 0.4, w + size * 0.8, h + size * 0.8);
    // portal frame + swirling interior
    ctx.fillStyle = `rgb(${30 * shade | 0},${90 * shade | 0},${60 * shade | 0})`;
    ctx.fillRect(x0 - 4, y1 - 4, w + 8, h + 4);
    const ig = ctx.createLinearGradient(0, y1, 0, y0);
    ig.addColorStop(0, `rgba(180,255,210,${0.9 * shade})`); ig.addColorStop(1, `rgba(60,200,120,${0.9 * shade})`);
    ctx.fillStyle = ig; ctx.fillRect(x0, y1, w, h);
    // swirl lines
    ctx.strokeStyle = `rgba(255,255,255,${0.6 * shade})`; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const yy = y1 + ((t * 40 + i * h / 3) % h);
      ctx.beginPath(); ctx.moveTo(x0, yy); ctx.quadraticCurveTo(x, yy + 8, x0 + w, yy); ctx.stroke();
    }
    // EXIT label
    ctx.fillStyle = `rgba(0,40,20,${shade})`; ctx.font = `bold ${size * 0.16}px monospace`; ctx.textAlign = 'center';
    ctx.fillText('EXIT', x, y0 - h * 0.75);
  }

  function drawCreature(ctx, sp, x, y0, size, t, shade, def) {
    const isBeast = sp.type === 2;
    const wob = Math.sin(t * 6 + sp.x * 7) * size * 0.03;
    const cx = x, cy = y0 - size * 0.42 + wob;
    if (isBeast) {
      // Kill Beast — hulking red brute with jaw + claws
      ctx.fillStyle = `rgb(${def.color === '#ef5350' ? 239 : 239},${shade < 1 ? 83 * shade : 83},${shade < 1 ? 83 * shade : 83})`;
      // use hex parse for tint
      const col = hexShade(def.color, shade);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(cx, cy, size * 0.34, size * 0.46, 0, 0, 7); ctx.fill();
      // head/jaw
      ctx.beginPath(); ctx.ellipse(cx, cy - size * 0.34, size * 0.26, size * 0.2, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2a0505';
      ctx.beginPath(); ctx.ellipse(cx, cy - size * 0.28, size * 0.18, size * 0.08, 0, 0, 7); ctx.fill();
      // eyes glow
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath(); ctx.arc(cx - size * 0.1, cy - size * 0.4, size * 0.035, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + size * 0.1, cy - size * 0.4, size * 0.035, 0, 7); ctx.fill();
      // claws
      ctx.strokeStyle = col; ctx.lineWidth = size * 0.05; ctx.lineCap = 'round';
      for (const sgn of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(cx + sgn * size * 0.3, cy + size * 0.1); ctx.lineTo(cx + sgn * size * 0.5, cy + size * 0.4); ctx.stroke();
      }
      // back spikes
      ctx.fillStyle = '#7a1414';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(cx + i * size * 0.14 - size * 0.05, cy - size * 0.4);
        ctx.lineTo(cx + i * size * 0.14, cy - size * 0.58); ctx.lineTo(cx + i * size * 0.14 + size * 0.05, cy - size * 0.4); ctx.closePath(); ctx.fill();
      }
    } else {
      // Spore Plant — bulbous pod with stem, spots, maw
      const col = hexShade(def.color, shade);
      // stem
      ctx.strokeStyle = '#2e6b34'; ctx.lineWidth = size * 0.06; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, y0 - size * 0.05); ctx.quadraticCurveTo(cx + wob * 2, cy + size * 0.2, cx, cy + size * 0.3); ctx.stroke();
      // bulb
      const bg = ctx.createRadialGradient(cx - size * 0.08, cy - size * 0.1, size * 0.02, cx, cy, size * 0.36);
      bg.addColorStop(0, lighten(col, 0.4)); bg.addColorStop(1, col);
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.ellipse(cx, cy, size * 0.3, size * 0.38, wob * 0.5, 0, 7); ctx.fill();
      // spots
      ctx.fillStyle = 'rgba(20,60,25,0.7)';
      ctx.beginPath(); ctx.arc(cx - size * 0.12, cy - size * 0.12, size * 0.05, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + size * 0.14, cy + size * 0.05, size * 0.04, 0, 7); ctx.fill();
      // maw — pulsing
      const open = 0.5 + 0.5 * Math.sin(t * 4 + sp.x);
      ctx.fillStyle = '#1a2a10';
      ctx.beginPath(); ctx.ellipse(cx, cy + size * 0.12, size * (0.1 + open * 0.04), size * (0.05 + open * 0.05), 0, 0, 7); ctx.fill();
      // eyes on stalks
      ctx.strokeStyle = col; ctx.lineWidth = size * 0.025;
      ctx.beginPath(); ctx.moveTo(cx - size * 0.1, cy - size * 0.3); ctx.lineTo(cx - size * 0.16, cy - size * 0.45); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + size * 0.1, cy - size * 0.3); ctx.lineTo(cx + size * 0.16, cy - size * 0.45); ctx.stroke();
      ctx.fillStyle = '#ffe082';
      ctx.beginPath(); ctx.arc(cx - size * 0.17, cy - size * 0.47, size * 0.035, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + size * 0.17, cy - size * 0.47, size * 0.035, 0, 7); ctx.fill();
    }
    // hp bar
    if (sp.hp < sp.maxHp) {
      const bw = size * 0.6;
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(x - bw / 2, y0 - size * 1.15, bw, size * 0.05);
      ctx.fillStyle = '#ef5350'; ctx.fillRect(x - bw / 2, y0 - size * 1.15, bw * sp.hp / sp.maxHp, size * 0.05);
    }
  }

  function hexShade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((n >> 16) & 255) * f) | 0, g = Math.min(255, ((n >> 8) & 255) * f) | 0, b = Math.min(255, (n & 255) * f) | 0;
    return `rgb(${r},${g},${b})`;
  }
  function lighten(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((n >> 16) & 255) + (255 - ((n >> 16) & 255)) * f) | 0;
    const g = Math.min(255, ((n >> 8) & 255) + (255 - ((n >> 8) & 255)) * f) | 0;
    const b = Math.min(255, (n & 255) + (255 - (n & 255)) * f) | 0;
    return `rgb(${r},${g},${b})`;
  }

  function drawWeapon(ctx, s, W, H, t) {
    const g = s.s;
    const bob = Math.sin(t * 2) * 2;
    const kick = g.fireCd > DATA.weapons.pulse.cd * 0.7 ? 6 : 0;
    const cx = W / 2, baseY = H - 40 + bob;
    ctx.save();
    ctx.translate(cx, baseY + kick);
    // arms hint
    ctx.fillStyle = '#2e3a48';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-40, 10, 34, 60, 8) : ctx.rect(-40, 10, 34, 60); ctx.fill();
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(6, 10, 34, 60, 8) : ctx.rect(6, 10, 34, 60); ctx.fill();
    // gun body — pulse repeater
    const gg = ctx.createLinearGradient(0, -70, 0, 20);
    gg.addColorStop(0, '#4a5a68'); gg.addColorStop(0.5, '#2e3a48'); gg.addColorStop(1, '#1c242e');
    ctx.fillStyle = gg;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-16, -72, 32, 70, 6) : ctx.rect(-16, -72, 32, 70); ctx.fill();
    // barrel
    ctx.fillStyle = '#141c24'; ctx.fillRect(-5, -92, 10, 24);
    ctx.fillStyle = '#37474f'; ctx.fillRect(-8, -90, 16, 6);
    // energy cell — glows
    const cellOn = g.ammo > 0;
    const cg = ctx.createRadialGradient(0, -40, 1, 0, -40, 12);
    cg.addColorStop(0, cellOn ? '#69f0ae' : '#333'); cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, -40, 12, 0, 7); ctx.fill();
    ctx.fillStyle = cellOn ? '#69f0ae' : '#555';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-6, -48, 12, 18, 3) : ctx.rect(-6, -48, 12, 18); ctx.fill();
    // grip
    ctx.fillStyle = '#3e2c1c'; ctx.fillRect(10, -30, 12, 30);
    // muzzle flash
    if (g.fireCd > DATA.weapons.pulse.cd * 0.85) {
      const fa = (g.fireCd / DATA.weapons.pulse.cd) * 0.9;
      ctx.fillStyle = `rgba(255,240,160,${fa})`;
      ctx.beginPath();
      ctx.moveTo(-10, -92); ctx.lineTo(10, -92); ctx.lineTo(0, -92 - 26 * fa); ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${fa})`;
      ctx.beginPath(); ctx.arc(0, -94, 5 * fa, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  function drawHUD(ctx, s) {
    const g = s.s, p = g.p, W = VW, H = VH;
    // bottom panel
    ctx.fillStyle = 'rgba(6,8,14,0.8)'; ctx.fillRect(0, H - 44, W, 44);
    ctx.fillStyle = 'rgba(126,87,194,0.3)'; ctx.fillRect(0, H - 44, W, 1);
    // HP
    const hpF = Math.max(0, p.hp / DATA.player.hp);
    ctx.fillStyle = '#1a0f0f'; ctx.fillRect(14, H - 32, 140, 14);
    const hg = ctx.createLinearGradient(14, 0, 154, 0);
    hg.addColorStop(0, hpF > 0.3 ? '#7b1fa2' : '#c62828'); hg.addColorStop(1, hpF > 0.3 ? '#ab47bc' : '#ef5350');
    ctx.fillStyle = hg; ctx.fillRect(15, H - 31, 138 * hpF, 12);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.strokeRect(14.5, H - 31.5, 139, 13);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px monospace';
    ctx.fillText(`HP ${Math.ceil(p.hp)}`, 20, H - 21);
    // AMMO
    ctx.fillStyle = '#1a1408'; ctx.fillRect(166, H - 32, 90, 14);
    ctx.fillStyle = g.ammo > 0 ? '#f9a825' : '#c62828'; ctx.fillRect(167, H - 31, 88 * Math.min(1, g.ammo / DATA.weapons.pulse.maxAmmo), 12);
    ctx.fillStyle = '#fff'; ctx.fillText(`AMMO ${g.ammo}`, 172, H - 21);
    // SCORE
    ctx.fillStyle = '#a5d6a7'; ctx.font = 'bold 14px monospace';
    ctx.fillText(`SCORE ${s.score}  KILLS ${s.kills}`, 270, H - 22);
    // level name
    ctx.fillStyle = '#7e57c2'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'center';
    ctx.fillText(DATA.levels[s.level].name.toUpperCase(), W / 2, H - 22);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#78909c'; ctx.font = '10px monospace'; ctx.textAlign = 'right';
    ctx.fillText('Arrows turn/move · Space fire', W - 12, H - 22);
  }

  function drawTitle(ctx, s) {
    ctx.fillStyle = '#05060f'; ctx.fillRect(0, 0, VW, VH);
    // nebula gradient
    const ng = ctx.createRadialGradient(VW / 2, VH * 0.4, 10, VW / 2, VH * 0.4, 400);
    ng.addColorStop(0, 'rgba(126,87,194,0.25)'); ng.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ng; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 120; i++) {
      const sx = (i * 131) % VW, sy = (i * 71) % VH;
      ctx.fillStyle = `rgba(255,255,255,${0.15 + (i % 5) * 0.1})`; ctx.fillRect(sx, sy, 2, 2);
    }
    // creature silhouettes
    ctx.fillStyle = 'rgba(60,200,120,0.25)';
    ctx.beginPath(); ctx.ellipse(VW * 0.2, VH * 0.72, 40, 55, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(239,83,80,0.25)';
    ctx.beginPath(); ctx.ellipse(VW * 0.8, VH * 0.7, 45, 60, 0, 0, 7); ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7e57c2'; ctx.font = 'bold 52px monospace';
    ctx.shadowColor = '#7e57c2'; ctx.shadowBlur = 24;
    ctx.fillText('RAYCAST MENAGERIE', VW / 2, VH / 2 - 80);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#4fc3f7'; ctx.font = 'bold 22px monospace';
    ctx.fillText('Strange things grow in these halls', VW / 2, VH / 2 - 46);
    ctx.fillStyle = '#ccc'; ctx.font = '15px monospace';
    ctx.fillText('Explore the chambers. Blast the creatures. Reach EXIT.', VW / 2, VH / 2 + 30);
    ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 17px monospace';
    const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 300);
    ctx.globalAlpha = pulse;
    ctx.fillText('←/→ turn · ↑/↓ move · SPACE fire · ENTER start', VW / 2, VH / 2 + 78);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#666'; ctx.font = '12px monospace';
    ctx.fillText('2 levels · Spore Plant & Kill Beast · pulse repeater', VW / 2, VH / 2 + 108);
  }

  function drawEnd(ctx, s) {
    ctx.fillStyle = 'rgba(0,0,0,0.82)'; ctx.fillRect(0, 0, VW, VH);
    ctx.textAlign = 'center';
    ctx.fillStyle = s.phase === 'win' ? '#66bb6a' : '#ef5350';
    ctx.font = 'bold 44px monospace';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 20;
    ctx.fillText(s.phase === 'win' ? 'DEMO COMPLETE' : 'SIGNAL LOST', VW / 2, VH / 2 - 30);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff'; ctx.font = '18px monospace';
    ctx.fillText(`SCORE ${s.score} — KILLS ${s.kills}`, VW / 2, VH / 2 + 12);
    ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 16px monospace';
    const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 300);
    ctx.globalAlpha = pulse;
    ctx.fillText('ENTER — title', VW / 2, VH / 2 + 56);
    ctx.globalAlpha = 1;
  }

  return { draw, VW, VH };
})();
if (typeof module !== 'undefined') module.exports = RENDER;
