'use strict';
const RENDER = (() => {
  const VW = 960, VH = 540;
  function cast(s, col) {
    const g = s.s, p = g.p;
    const W = VW, H = VH;
    const planeScale = Math.tan(DATA.player.fov / 2);
    const ca = Math.cos(p.angle), sa = Math.sin(p.angle);
    // camera plane perpendicular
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
  function draw(ctx, s) {
    if (s.phase === 'title') return drawTitle(ctx, s);
    const g = s.s, W = VW, H = VH;
    // sky + floor gradient
    const sky = ctx.createLinearGradient(0, 0, 0, H / 2);
    sky.addColorStop(0, '#0a0e1a'); sky.addColorStop(1, '#1a2a4a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H / 2);
    const fl = ctx.createLinearGradient(0, H / 2, 0, H);
    fl.addColorStop(0, '#3a2f1d'); fl.addColorStop(1, '#241c10');
    ctx.fillStyle = fl; ctx.fillRect(0, H / 2, W, H / 2);
    // walls
    const zbuf = new Float32Array(W);
    const p = g.p;
    for (let col = 0; col < W; col += 2) {
      const h = cast(s, col);
      const lineH = Math.min(H * 2, H / h.dist);
      const y0 = H / 2 - lineH / 2;
      // shading: side + distance
      const shade = Math.max(0.15, 1 - h.dist / 14) * (h.side ? 0.7 : 1);
      const isExit = h.exit;
      ctx.fillStyle = isExit ? `rgb(${60 * shade | 0},${200 * shade | 0},${120 * shade | 0})` : `rgb(${120 * shade | 0},${90 * shade | 0},${60 * shade | 0})`;
      ctx.fillRect(col, y0, 2, lineH);
      // brick lines
      if (((col / 2) | 0) % 8 === 0) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(col, y0, 2, lineH); }
      zbuf[col] = h.dist;
    }
    // sprites (enemies) — billboard
    const ca = Math.cos(p.angle), sa = Math.sin(p.angle);
    const plX = -sa * Math.tan(DATA.player.fov / 2), plY = ca * Math.tan(DATA.player.fov / 2);
    const sprites = g.foes.map(f => ({ ...f, kind: 'e' }));
    if (g.exitX) sprites.push({ x: g.exitX, y: g.exitY, kind: 'exit', r: 0.4, color: '#66bb6a' });
    for (const sp of sprites) {
      const relX = sp.x - p.x, relY = sp.y - p.y;
      const invDet = 1 / (plX * ca - plY * sa);
      // transform to camera space
      const tx = invDet * (ca * relY - sa * relX);
      const ty = invDet * (-plY * relY + plX * relX);
      if (ty <= 0.05) continue;
      const screenX = (W / 2) * (1 + tx / ty);
      const size = (H / ty) * (sp.kind === 'exit' ? 0.9 : 0.8);
      const y0 = H / 2 + size / 2 - size * 0.1;
      if (screenX < -size || screenX > W + size) continue;
      const shade = Math.max(0.2, 1 - ty / 14);
      ctx.fillStyle = sp.kind === 'exit' ? `rgb(${40 * shade | 0},${160 * shade | 0},${80 * shade | 0})` : sp.color;
      ctx.globalAlpha = sp.hitT > 0 ? 0.6 : 0.95;
      if (sp.kind === 'exit') {
        ctx.fillRect(screenX - size / 2, y0 - size, size, size);
        ctx.fillStyle = '#000'; ctx.font = `bold ${size * 0.4}px monospace`; ctx.textAlign = 'center';
        ctx.fillText('EXIT', screenX, y0 - size * 0.35);
      } else {
        // creature: body + eyes toward player
        const wob = Math.sin(s.time * 6 + sp.x * 7) * size * 0.03;
        ctx.beginPath(); ctx.ellipse(screenX, y0 - size / 2 + wob, size * 0.32, size * 0.45, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#000';
        ctx.beginPath(); ctx.arc(screenX - size * 0.12, y0 - size * 0.72 + wob, size * 0.06, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(screenX + size * 0.12, y0 - size * 0.72 + wob, size * 0.06, 0, 7); ctx.fill();
        // hp bar
        if (sp.hp < sp.maxHp) { ctx.fillStyle = '#000'; ctx.fillRect(screenX - size * 0.3, y0 - size * 1.05, size * 0.6, size * 0.06); ctx.fillStyle = '#ef5350'; ctx.fillRect(screenX - size * 0.3, y0 - size * 1.05, size * 0.6 * sp.hp / sp.maxHp, size * 0.06); }
      }
      ctx.globalAlpha = 1;
    }
    // gun viewmodel
    ctx.fillStyle = '#37474f'; ctx.fillRect(W / 2 - 18, H - 60, 36, 50);
    ctx.fillStyle = g.fireCd > 0 ? '#ef5350' : '#69f0ae';
    ctx.fillRect(W / 2 - 6, H - 80, 12, 22);
    if (g.fireCd > DATA.weapons.pulse.cd * 0.5) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(W / 2, H / 2, 6 + (1 - g.fireCd / DATA.weapons.pulse.cd) * 14, 0, 7); ctx.stroke(); }
    // HUD
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, H - 40, W, 40);
    ctx.font = 'bold 14px monospace'; ctx.textAlign = 'left';
    ctx.fillStyle = '#ef5350'; ctx.fillText(`HP ${Math.ceil(p.hp)}`, 12, H - 16);
    ctx.fillStyle = '#ffd54f'; ctx.fillText(`AMMO ${g.ammo}`, 110, H - 16);
    ctx.fillStyle = '#a5d6a7'; ctx.fillText(`SCORE ${s.score}  KILLS ${s.kills}`, 210, H - 16);
    ctx.fillStyle = '#7e57c2'; ctx.textAlign = 'center';
    ctx.fillText(DATA.levels[s.level].name, W / 2, H - 16);
    ctx.fillStyle = '#888'; ctx.textAlign = 'right';
    ctx.fillText('Arrows turn/move · Space fire', W - 12, H - 16);
    if (s.msgT > 0) { ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 20px monospace'; ctx.textAlign = 'center'; ctx.fillText(s.msg, W / 2, H / 3); }
    if (s.phase === 'dead' || s.phase === 'win' || s.phase === 'levelclear') drawEnd(ctx, s);
  }
  function drawTitle(ctx, s) {
    ctx.fillStyle = '#05060f'; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 100; i++) { ctx.fillStyle = `rgba(255,255,255,${0.2 + (i % 4) * 0.12})`; ctx.fillRect((i * 131) % VW, (i * 71) % VH, 2, 2); }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7e57c2'; ctx.font = 'bold 48px monospace';
    ctx.fillText('RAYCAST MENAGERIE', VW / 2, VH / 2 - 90);
    ctx.fillStyle = '#4fc3f7'; ctx.font = 'bold 22px monospace';
    ctx.fillText('Strange things grow in these halls', VW / 2, VH / 2 - 56);
    ctx.fillStyle = '#aaa'; ctx.font = '14px monospace';
    ctx.fillStyle = '#ccc'; ctx.font = '14px monospace';
    ctx.fillText('Explore the chambers. Blast the creatures. Reach EXIT.', VW / 2, VH / 2 + 40);
    ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 18px monospace';
    ctx.fillText('←/→ turn · ↑/↓ move · SPACE fire · ENTER start', VW / 2, VH / 2 + 90);
  }
  function drawEnd(ctx, s) {
    ctx.fillStyle = 'rgba(0,0,0,0.8)'; ctx.fillRect(0, 0, VW, VH);
    ctx.textAlign = 'center';
    ctx.fillStyle = s.phase === 'win' ? '#66bb6a' : '#ef5350';
    ctx.font = 'bold 40px monospace';
    ctx.fillText(s.phase === 'win' ? 'DEMO COMPLETE' : 'SIGNAL LOST', VW / 2, VH / 2 - 30);
    ctx.fillStyle = '#fff'; ctx.font = '18px monospace';
    ctx.fillText(`SCORE ${s.score} — KILLS ${s.kills}`, VW / 2, VH / 2 + 12);
    ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 16px monospace';
    ctx.fillText('ENTER — title', VW / 2, VH / 2 + 56);
  }
  return { draw, VW, VH };
})();
