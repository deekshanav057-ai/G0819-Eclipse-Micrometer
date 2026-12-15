(function () {
  'use strict';

  const bgCanvas = document.getElementById('menu-bg-canvas');
  const bgCtx = bgCanvas.getContext('2d');
  const gameCanvas = document.getElementById('game-canvas');

  let bgStars = [];
  function resizeBg() {
    bgCanvas.width = window.innerWidth;
    bgCanvas.height = window.innerHeight;
    bgStars = [];
    const count = Math.min(180, Math.floor((bgCanvas.width * bgCanvas.height) / 9000));
    for (let i = 0; i < count; i++) {
      bgStars.push({
        x: Math.random() * bgCanvas.width,
        y: Math.random() * bgCanvas.height,
        r: 0.6 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        speed: 0.8 + Math.random() * 2,
      });
    }
  }
  resizeBg();
  window.addEventListener('resize', resizeBg);

  function renderMenuBackground(t) {
    const w = bgCanvas.width;
    const h = bgCanvas.height;
    bgCtx.clearRect(0, 0, w, h);

    // Stars
    for (const st of bgStars) {
      const a = 0.3 + 0.55 * (0.5 + 0.5 * Math.sin(t * st.speed + st.phase));
      bgCtx.fillStyle = `rgba(235, 240, 255, ${a.toFixed(3)})`;
      bgCtx.beginPath();
      bgCtx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      bgCtx.fill();
    }

    // Animated Eclipse Halo behind menu
    const cx = w * 0.5;
    const cy = h * 0.28;
    const sunR = Math.min(w, h) * 0.11;
    const drift = Math.sin(t * 0.35) * (sunR * 0.55);

    const corona = bgCtx.createRadialGradient(cx, cy, sunR * 0.7, cx, cy, sunR * 3.1);
    corona.addColorStop(0, 'rgba(245, 184, 65, 0.55)');
    corona.addColorStop(0.45, 'rgba(195, 92, 255, 0.16)');
    corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
    bgCtx.fillStyle = corona;
    bgCtx.beginPath();
    bgCtx.arc(cx, cy, sunR * 3.1, 0, Math.PI * 2);
    bgCtx.fill();

    // Sun
    bgCtx.fillStyle = '#f5b841';
    bgCtx.beginPath();
    bgCtx.arc(cx, cy, sunR, 0, Math.PI * 2);
    bgCtx.fill();

    // Moon
    bgCtx.fillStyle = '#090b1a';
    bgCtx.beginPath();
    bgCtx.arc(cx + drift, cy, sunR * 0.96, 0, Math.PI * 2);
    bgCtx.fill();

    // Subtle brass astrolabe ring
    bgCtx.strokeStyle = 'rgba(245, 184, 65, 0.18)';
    bgCtx.lineWidth = 1.5;
    bgCtx.beginPath();
    bgCtx.arc(cx, cy, sunR * 1.85, 0, Math.PI * 2);
    bgCtx.stroke();
  }

  let ui = null;
  const engine = new window.EclipseEngine(gameCanvas, {
    onWin: (stats) => ui && ui.showWinModal(stats),
    onLose: (info) => ui && ui.showLoseModal(info),
  });
  ui = new window.EclipseUI(engine);

  // Expose for debugging/testing if needed
  window.__eclipseGame = { engine, ui };

  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    const tSec = ts / 1000;

    renderMenuBackground(tSec);

    if (engine.state === 'playing') {
      engine.update(dt);
      ui.updateHUD();
    }
    if (ui.screens.game.classList.contains('active')) {
      engine.render();
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
