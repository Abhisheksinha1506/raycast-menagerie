'use strict';
(function () {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  canvas.width = RENDER.VW; canvas.height = RENDER.VH;
  const s = SIM.create();
  const keys = {}; let last = 0;
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)) e.preventDefault();
    if (!keys[k]) {
      if (s.phase === 'title' && k === 'enter') SIM.start(s);
      else if (['dead','win'].includes(s.phase) && k === 'enter') { s.phase = 'title'; }
    }
    keys[k] = true;
  });
  addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!last) last = ts;
    const dt = Math.min(0.05, (ts - last) / 1000); last = ts;
    if (s.phase === 'play') {
      SIM.step(s, {
        turn: (keys['arrowright'] || keys['d'] ? 1 : 0) - (keys['arrowleft'] || keys['a'] ? 1 : 0),
        r: keys['arrowup'] || keys['w'], l: keys['arrowdown'] || keys['s'],
        str: keys['e'], ftl: keys['q'],
        fire: keys[' '] || keys['j'] || keys['x'],
      }, dt);
    }
    RENDER.draw(ctx, s);
  }
  requestAnimationFrame(frame);
})();
