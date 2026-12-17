const MP = {
  W: 360,
  H: 480,
  MAX_PARTY: 5,
  cv: null,
  ctx: null,
  raf: null,
  running: false,
  score: 0,
  lives: 3,
  player: { x: 180, y: 440, w: 56, h: 14 },
  drops: [],
  speed: 2,
  spawnT: 0,
  keys: {},
  pointerX: null
};

function mpInit() {
  if (MP.cv) return;
  MP.cv = document.getElementById('mp-canvas');
  MP.ctx = MP.cv.getContext('2d');
  MP.cv.width = MP.W;
  MP.cv.height = MP.H;
  document.addEventListener('keydown', e => { MP.keys[e.key] = true; });
  document.addEventListener('keyup', e => { MP.keys[e.key] = false; });
  MP.cv.addEventListener('pointermove', e => {
    let r = MP.cv.getBoundingClientRect();
    MP.pointerX = (e.clientX - r.left) * (MP.W / r.width);
  });
  MP.cv.addEventListener('pointerleave', () => { MP.pointerX = null; });
  mpDraw();
}

function mpStart() {
  mpInit();
  if (MP.running) return;
  MP.score = 0; MP.lives = 3; MP.speed = 2; MP.drops = []; MP.spawnT = 0;
  MP.player.x = MP.W / 2 - MP.player.w / 2;
  MP.running = true;
  document.getElementById('mp-start').style.display = 'none';
  mpUpdateHud();
  MP.raf = requestAnimationFrame(mpLoop);
}

function mpStop(msg) {
  MP.running = false;
  cancelAnimationFrame(MP.raf);
  document.getElementById('mp-start').style.display = 'inline-block';
  document.getElementById('mp-start').innerText = '↻ ЕЩЁ РАЗ';
  mpDraw(msg);
  mpSubmitScore(MP.score);
}

function mpLoop() {
  if (!MP.running) return;
  mpStep();
  if (!MP.running) return;
  mpDraw();
  MP.raf = requestAnimationFrame(mpLoop);
}

function mpStep() {
  let p = MP.player;
  if (MP.pointerX !== null) p.x = MP.pointerX - p.w / 2;
  if (MP.keys['ArrowLeft'] || MP.keys['a']) p.x -= 6;
  if (MP.keys['ArrowRight'] || MP.keys['d']) p.x += 6;
  p.x = Math.max(0, Math.min(MP.W - p.w, p.x));

  MP.spawnT++;
  if (MP.spawnT > Math.max(18, 60 - MP.score)) {
    MP.spawnT = 0;
    MP.drops.push({ x: Math.random() * (MP.W - 14), y: -14, r: 7 + Math.random() * 5, v: MP.speed + Math.random() * 1.5 });
  }

  for (let i = MP.drops.length - 1; i >= 0; i--) {
    let d = MP.drops[i];
    d.y += d.v;
    if (d.y + d.r >= p.y && d.y - d.r <= p.y + p.h && d.x >= p.x - d.r && d.x <= p.x + p.w + d.r) {
      MP.drops.splice(i, 1);
      MP.score++;
      if (MP.score % 5 === 0) MP.speed += 0.4;
      mpUpdateHud();
      continue;
    }
    if (d.y - d.r > MP.H) {
      MP.drops.splice(i, 1);
      MP.lives--;
      mpUpdateHud();
      if (MP.lives <= 0) { mpStop('* Игра окончена! Счёт: ' + MP.score); return; }
    }
  }
}

function mpDraw(overlay) {
  let c = MP.ctx;
  if (!c) return;
  c.fillStyle = '#0b0d17';
  c.fillRect(0, 0, MP.W, MP.H);

  c.fillStyle = 'rgba(255,255,255,0.6)';
  for (let i = 0; i < 40; i++) c.fillRect((i * 97) % MP.W, (i * 53) % MP.H, 2, 2);

  c.beginPath();
  c.fillStyle = '#f5e6a8';
  c.shadowColor = '#f5e6a8';
  c.shadowBlur = 25;
  c.arc(MP.W - 60, 60, 26, 0, Math.PI * 2);
  c.fill();
  c.shadowBlur = 0;

  MP.drops.forEach(d => {
    c.beginPath();
    c.fillStyle = '#a8d8ff';
    c.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    c.fill();
  });

  c.fillStyle = '#a8b2d1';
  c.fillRect(MP.player.x, MP.player.y, MP.player.w, MP.player.h);

  if (overlay) {
    c.fillStyle = 'rgba(0,0,0,0.6)';
    c.fillRect(0, MP.H / 2 - 40, MP.W, 80);
    c.fillStyle = '#fff';
    c.font = '14px sans-serif';
    c.textAlign = 'center';
    c.fillText(overlay, MP.W / 2, MP.H / 2 + 5);
  }
}

function mpUpdateHud() {
  let h = document.getElementById('mp-hud');
  if (h) h.innerText = 'ОЧКИ: ' + MP.score + '   ЖИЗНИ: ' + '♥'.repeat(Math.max(0, MP.lives));
}

function mpSubmitScore(score) {
  if (typeof db === 'undefined' || !db || !myId) return;
  db.ref('scores/moonphase/' + myId).transaction(best => (best === null || score > best) ? score : best);
}
