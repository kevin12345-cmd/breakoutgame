// ===============================
// BREAKOUT (VSCode) - FULL SCRIPT (ROBUST)
// Includes:
// ✅ Difficulty dropdown BEFORE start (locked after start)
// ✅ High score shown in HUD (#highscore) + saved in localStorage
// ✅ Pause prevents paddle movement (keyboard + mouse)
// ✅ Subtle background blur while paused
// ✅ Resume countdown (3..2..1) when unpausing
// ===============================

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const livesEl = document.getElementById("lives");
const levelEl = document.getElementById("level");
const highScoreHudEl = document.getElementById("highscore");

// Menu elements
const menuEl = document.getElementById("menu");
const startBtn = document.getElementById("startBtn");
const soundBtn = document.getElementById("soundBtn");
const difficultySelect = document.getElementById("difficultySelect");

let inMenu = true;
let paused = false;

// Resume countdown state
let countdownActive = false;
let countdownValue = 0;
let countdownLastTick = 0;

// -------------------------------
// Round-rect helper (no ctx.roundRect dependency)
// -------------------------------
function roundRectPath(ctx, x, y, w, h, r = 8) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// =====================
// HIGH SCORE (localStorage)
// =====================
const HS_KEY = "breakout_highscore_v2";
let highScore = Number(localStorage.getItem(HS_KEY) || 0);

function setHighScoreIfNeeded() {
  if (score > highScore) {
    highScore = score;
    localStorage.setItem(HS_KEY, String(highScore));
    if (highScoreHudEl) highScoreHudEl.textContent = String(highScore);
  }
}

// =====================
// DIFFICULTY MODES (locked after start)
// =====================
const DIFFICULTIES = {
  Easy: { ballSpeedMult: 0.9, paddleSizeMult: 1.15 },
  Normal: { ballSpeedMult: 1.0, paddleSizeMult: 1.0 },
  Hard: { ballSpeedMult: 1.18, paddleSizeMult: 0.82 }
};

const DIFF_KEY = "breakout_difficulty_v2";
let difficulty = localStorage.getItem(DIFF_KEY) || "Normal";
if (!DIFFICULTIES[difficulty]) difficulty = "Normal";

// menu selected difficulty (dropdown controls this)
let menuSelectedDifficulty = difficulty;

function applyDifficultyToPaddleBase(name) {
  const d = DIFFICULTIES[name] || DIFFICULTIES.Normal;
  paddle.baseW = Math.round(92 * d.paddleSizeMult);
  paddle.widenMax = Math.round(160 * d.paddleSizeMult);
  paddle.targetW = paddle.baseW;
  paddle.w = paddle.baseW;
  paddle.x = (canvas.width - paddle.w) / 2;
}

function commitDifficultySelection() {
  difficulty = menuSelectedDifficulty;
  localStorage.setItem(DIFF_KEY, difficulty);
  applyDifficultyToPaddleBase(difficulty);
}

// =====================
// Audio (WebAudio, no files)
// =====================
let audioCtx = null;
let audioReady = false;
let soundEnabled = true;

function initAudio() {
  if (audioReady) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  audioReady = true;
}

function sfx({ type = "sine", freq = 440, dur = 0.06, vol = 0.08, freq2 = null } = {}) {
  if (!audioReady || !audioCtx || !soundEnabled) return;

  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (freq2 != null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq2), now + dur);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.start(now);
  osc.stop(now + dur + 0.02);
}

const SFX = {
  paddle() {
    sfx({ type: "square", freq: 520, freq2: 380, dur: 0.05, vol: 0.07 });
  },
  brick() {
    sfx({ type: "triangle", freq: 720, freq2: 520, dur: 0.045, vol: 0.06 });
  },
  wall() {
    sfx({ type: "sine", freq: 340, freq2: 260, dur: 0.03, vol: 0.04 });
  },
  power() {
    sfx({ type: "sine", freq: 880, freq2: 1320, dur: 0.09, vol: 0.06 });
  },
  boom() {
    sfx({ type: "sawtooth", freq: 140, freq2: 60, dur: 0.13, vol: 0.09 });
  },
  nuke() {
    sfx({ type: "sawtooth", freq: 220, freq2: 55, dur: 0.22, vol: 0.12 });
    setTimeout(() => sfx({ type: "square", freq: 110, freq2: 40, dur: 0.2, vol: 0.1 }), 60);
  },
  tick() {
    sfx({ type: "sine", freq: 780, freq2: 560, dur: 0.06, vol: 0.055 });
  },
  go() {
    sfx({ type: "sine", freq: 520, freq2: 1040, dur: 0.12, vol: 0.07 });
  }
};

document.addEventListener("keydown", initAudio, { once: true });
document.addEventListener("pointerdown", initAudio, { once: true });

// =====================
// Utilities
// =====================
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
function rand(min, max) {
  return min + Math.random() * (max - min);
}

function updateHUD() {
  if (scoreEl) scoreEl.textContent = score;
  if (livesEl) livesEl.textContent = lives;
  if (levelEl) levelEl.textContent = level;
  if (highScoreHudEl) highScoreHudEl.textContent = String(highScore);
}

function circleRectCollision(cx, cy, cr, rx, ry, rw, rh) {
  const closestX = clamp(cx, rx, rx + rw);
  const closestY = clamp(cy, ry, ry + rh);
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= cr * cr;
}

// =====================
// State
// =====================
let score = 0;
let lives = 3;
let level = 1;

let left = false,
  right = false;

// Paddle
const paddle = {
  baseW: 92,
  w: 92,
  targetW: 92,
  h: 12,
  x: (canvas.width - 92) / 2,
  y: canvas.height - 22,
  speed: 8,

  widenTimer: 0,
  shrinkTimer: 0,
  widenMax: 160,
  shrinkFrames: 420
};

// Apply preview size based on stored difficulty (menu)
applyDifficultyToPaddleBase(menuSelectedDifficulty);

// Balls (multiball)
let balls = [];
let trails = new Map();
let nextBallId = 1;

// Bricks
const bricks = {
  cols: 8,
  w: 54,
  h: 18,
  pad: 10,
  top: 58,
  left: 0
};

let grid = [];
let rowsThisLevel = 5; // capped to 6

// Power-ups
const powerUps = [];
const POWER_COLORS = { W: "#00d4ff", M: "#b721ff", S: "#ffc371", L: "#9be15d", N: "#ff2d2d" };

// Flash + particles
let screenFlash = 0;
const particles = [];

// =====================
// Particles
// =====================
function spawnParticles(x, y, color, count = 18, speed = 2.6, life = 38) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = (Math.random() * 0.9 + 0.35) * speed;
    particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: life + Math.random() * 16,
      size: 1.5 + Math.random() * 2.8,
      color
    });
  }
}
function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.05;
    p.vx *= 0.985;
    p.life -= 1;
    if (p.life <= 0) particles.splice(i, 1);
  }
}
function drawParticles() {
  for (const p of particles) {
    const a = Math.max(0, Math.min(1, p.life / 60));
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

// =====================
// Balls
// =====================
function spawnBall({ x, y, speedScale = 1, angleBias = 0 } = {}) {
  const id = nextBallId++;
  const d = DIFFICULTIES[difficulty] || DIFFICULTIES.Normal;
  const baseSpeed = (3.2 + (level - 1) * 0.25) * d.ballSpeedMult;
  const dir = Math.random() < 0.5 ? -1 : 1;

  const b = {
    id,
    x: x ?? canvas.width / 2,
    y: y ?? canvas.height - 70,
    r: 8,
    vx: dir * (baseSpeed + rand(0, 1.2)) * speedScale + angleBias,
    vy: -(baseSpeed + rand(0, 1.2)) * speedScale
  };

  balls.push(b);
  trails.set(id, []);
}
function resetBallsToSingleCentered() {
  balls = [];
  trails.clear();
  spawnBall({ x: canvas.width / 2, y: canvas.height - 70 });
}
function applyBallTrail(ball) {
  const arr = trails.get(ball.id) || [];
  arr.push({ x: ball.x, y: ball.y });
  while (arr.length > 14) arr.shift();
  trails.set(ball.id, arr);
}
function drawBallWithTrail(ball) {
  const arr = trails.get(ball.id) || [];
  for (let i = 0; i < arr.length; i++) {
    const t = arr[i];
    const a = i / arr.length;
    ctx.beginPath();
    ctx.arc(t.x, t.y, ball.r * (0.55 + a * 0.45), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(94,241,255,${0.08 + a * 0.18})`;
    ctx.fill();
    ctx.closePath();
  }

  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
  ctx.fillStyle = "#5ef1ff";
  ctx.shadowBlur = 14;
  ctx.shadowColor = "rgba(94,241,255,0.6)";
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.closePath();
}
function resetToCenter() {
  paddle.x = (canvas.width - paddle.w) / 2;
  resetBallsToSingleCentered();
}

// =====================
// Bricks / Level layout
// =====================
function brickFillColor(row, hits, kind) {
  if (kind === "boom") return "#ffcc00";
  const palette = ["#ff5f6d", "#ffc371", "#9be15d", "#00c6ff", "#b721ff", "#7cff6b"];
  return palette[row % palette.length];
}

function buildLevel() {
  rowsThisLevel = clamp(4 + level, 5, 6); // max 6 rows
  const totalWidth = bricks.cols * bricks.w + (bricks.cols - 1) * bricks.pad;
  bricks.left = Math.floor((canvas.width - totalWidth) / 2);

  grid = [];
  for (let c = 0; c < bricks.cols; c++) {
    grid[c] = [];
    for (let r = 0; r < rowsThisLevel; r++) {
      const x = bricks.left + c * (bricks.w + bricks.pad);
      const y = bricks.top + r * (bricks.h + bricks.pad);

      const hits = level >= 4 && r < 2 ? 2 : 1;
      const boomChance = clamp(0.03 + level * 0.01, 0.03, 0.1);
      const kind = Math.random() < boomChance && r !== rowsThisLevel - 1 ? "boom" : "normal";

      grid[c][r] = { alive: true, hits, kind, x, y, w: bricks.w, h: bricks.h };
    }
  }
}
function allBricksCleared() {
  for (let c = 0; c < bricks.cols; c++) {
    for (let r = 0; r < rowsThisLevel; r++) {
      if (grid[c][r].alive) return false;
    }
  }
  return true;
}

// =====================
// Power-ups
// =====================
function maybeDropPowerUp(x, y) {
  const baseChance = clamp(0.12 + level * 0.015, 0.12, 0.22);
  if (Math.random() > baseChance) return;

  let type;
  if (Math.random() < 0.035) type = "N";
  else type = ["W", "M", "S", "L"][Math.floor(Math.random() * 4)];

  powerUps.push({ x, y, vy: 2.2 + level * 0.12, type, size: 14 });
}

function applyPowerUp(type) {
  if (type === "W") {
    paddle.widenTimer = 240;
    paddle.shrinkTimer = 0;
    paddle.targetW = paddle.widenMax;
    SFX.power();
  }
  if (type === "M") {
    const ref = balls[0] || { x: canvas.width / 2, y: canvas.height - 70 };
    spawnBall({ x: ref.x, y: ref.y, angleBias: 1.3 });
    spawnBall({ x: ref.x, y: ref.y, angleBias: -1.3 });
    SFX.power();
  }
  if (type === "S") {
    const d = DIFFICULTIES[difficulty] || DIFFICULTIES.Normal;
    for (const b of balls) {
      b.vx *= 0.78;
      b.vy *= 0.78;
      const min = 2.2 * d.ballSpeedMult;
      if (Math.abs(b.vx) < min) b.vx = Math.sign(b.vx || 1) * min;
      if (Math.abs(b.vy) < min) b.vy = Math.sign(b.vy || -1) * min;
    }
    SFX.power();
  }
  if (type === "L") {
    lives += 1;
    updateHUD();
    SFX.power();
  }
  if (type === "N") triggerNuke();
}

function updatePowerUps() {
  for (let i = powerUps.length - 1; i >= 0; i--) {
    const p = powerUps[i];
    p.y += p.vy;

    if (circleRectCollision(p.x, p.y, p.size / 2, paddle.x, paddle.y, paddle.w, paddle.h)) {
      applyPowerUp(p.type);
      powerUps.splice(i, 1);
      continue;
    }
    if (p.y - p.size > canvas.height) powerUps.splice(i, 1);
  }
}

// Smooth W shrink back
function updatePaddleWidth() {
  if (paddle.widenTimer > 0) {
    paddle.widenTimer--;
    if (paddle.widenTimer === 0) {
      paddle.shrinkTimer = paddle.shrinkFrames;
      paddle.targetW = paddle.baseW;
    }
  }

  const ease = 0.12;
  paddle.w += (paddle.targetW - paddle.w) * ease;

  if (paddle.shrinkTimer > 0) paddle.shrinkTimer--;

  if (Math.abs(paddle.w - paddle.targetW) < 0.2 && paddle.shrinkTimer === 0) paddle.w = paddle.targetW;

  paddle.x = clamp(paddle.x, 0, canvas.width - paddle.w);
}

// =====================
// Explosions + Nuke
// =====================
function explodeAt(c0, r0, radius = 1) {
  for (let c = c0 - radius; c <= c0 + radius; c++) {
    for (let r = r0 - radius; r <= r0 + radius; r++) {
      if (c < 0 || c >= bricks.cols) continue;
      if (r < 0 || r >= rowsThisLevel) continue;

      const b = grid[c][r];
      if (!b.alive) continue;

      b.alive = false;
      score += 8;
      setHighScoreIfNeeded();

      spawnParticles(b.x + b.w / 2, b.y + b.h / 2, "#ffcc00", 14, 2.8, 34);
      maybeDropPowerUp(b.x + b.w / 2, b.y + b.h / 2);

      if (b.kind === "boom" && !(c === c0 && r === r0)) {
        b.kind = "normal";
        explodeAt(c, r, 1);
      }
    }
  }
  updateHUD();
}

function triggerNuke() {
  let cleared = 0;
  screenFlash = 1;
  SFX.nuke();

  for (let c = 0; c < bricks.cols; c++) {
    for (let r = 0; r < rowsThisLevel; r++) {
      const b = grid[c][r];
      if (b.alive) {
        b.alive = false;
        cleared++;
        spawnParticles(b.x + b.w / 2, b.y + b.h / 2, "#ff2d2d", 10, 3.4, 40);
      }
    }
  }

  score += cleared * 12 + 150;
  setHighScoreIfNeeded();
  updateHUD();
  powerUps.length = 0;

  paused = true;
  countdownActive = false;

  setTimeout(() => {
    paused = false;
    if (cleared > 0) nextLevel();
  }, 450);
}

// =====================
// Drawing
// =====================
function drawBackground() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  for (let i = 0; i < 60; i++) {
    const sx = (i * 73) % canvas.width;
    const sy = (i * 41) % canvas.height;
    ctx.fillRect(sx, sy, 2, 2);
  }
}
function drawPaddle() {
  roundRectPath(ctx, paddle.x, paddle.y, paddle.w, paddle.h, 8);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.fill();
}
function drawBricks() {
  for (let c = 0; c < bricks.cols; c++) {
    for (let r = 0; r < rowsThisLevel; r++) {
      const b = grid[c][r];
      if (!b.alive) continue;

      roundRectPath(ctx, b.x, b.y, b.w, b.h, 6);
      ctx.fillStyle = brickFillColor(r, b.hits, b.kind);
      ctx.globalAlpha = b.hits > 1 ? 0.78 : 0.95;
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(b.x + 6, b.y + 4, b.w - 12, 2);

      if (b.hits > 1) {
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(b.x + 10, b.y + b.h - 6, b.w - 20, 2);
      }

      if (b.kind === "boom") {
        ctx.fillStyle = "rgba(0,0,0,0.25)";
        ctx.fillRect(b.x + b.w / 2 - 6, b.y + b.h / 2 - 1, 12, 2);
        ctx.fillRect(b.x + b.w / 2 - 1, b.y + b.h / 2 - 6, 2, 12);
      }
    }
  }
}
function drawPowerUps() {
  for (const p of powerUps) {
    roundRectPath(ctx, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size, 5);
    ctx.fillStyle = POWER_COLORS[p.type] || "#fff";
    ctx.globalAlpha = 0.95;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(0,0,0,0.8)";
    ctx.fillText(p.type, p.x, p.y + 0.5);
  }
}
function drawFlash() {
  if (screenFlash <= 0) return;
  ctx.fillStyle = `rgba(255,255,255,${0.35 * screenFlash})`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  screenFlash *= 0.85;
  if (screenFlash < 0.02) screenFlash = 0;
}

function drawCenteredText(text, y, size = 28, alpha = 0.95) {
  ctx.font = `${size}px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.fillText(text, canvas.width / 2, y);
}

function drawPauseOverlay() {
  // dark overlay
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // soft vignette/glow
  const g = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, 20, canvas.width / 2, canvas.height / 2, 280);
  g.addColorStop(0, "rgba(255,255,255,0.08)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (countdownActive) {
    drawCenteredText("RESUMING IN", canvas.height / 2 - 40, 16, 0.75);
    drawCenteredText(String(countdownValue), canvas.height / 2 + 6, 54, 0.95);
  } else {
    drawCenteredText("PAUSED", canvas.height / 2 - 10, 34, 0.95);
    drawCenteredText("Press P to Resume", canvas.height / 2 + 28, 14, 0.7);
  }
}

// =====================
// Collisions
// =====================
function handlePaddleCollision(ball) {
  if (!circleRectCollision(ball.x, ball.y, ball.r, paddle.x, paddle.y, paddle.w, paddle.h)) return;

  ball.vy = -Math.abs(ball.vy);

  const hit = (ball.x - paddle.x) / paddle.w;
  const angle = (hit - 0.5) * 1.4;
  ball.vx += angle * 2.6;
  ball.vx = clamp(ball.vx, -6.8, 6.8);

  SFX.paddle();
}

function handleBrickCollisions(ball) {
  for (let c = 0; c < bricks.cols; c++) {
    for (let r = 0; r < rowsThisLevel; r++) {
      const b = grid[c][r];
      if (!b.alive) continue;

      if (circleRectCollision(ball.x, ball.y, ball.r, b.x, b.y, b.w, b.h)) {
        if (b.kind === "boom") {
          b.alive = false;
          score += 12;
          setHighScoreIfNeeded();
          spawnParticles(b.x + b.w / 2, b.y + b.h / 2, "#ffcc00", 18, 3.2, 38);
          maybeDropPowerUp(b.x + b.w / 2, b.y + b.h / 2);
          explodeAt(c, r, 1);
          SFX.boom();
        } else {
          b.hits -= 1;
          spawnParticles(b.x + b.w / 2, b.y + b.h / 2, "#00c6ff", 10, 2.2, 28);

          if (b.hits <= 0) {
            b.alive = false;
            score += 10;
            maybeDropPowerUp(b.x + b.w / 2, b.y + b.h / 2);
          } else {
            score += 4;
          }
          setHighScoreIfNeeded();
          updateHUD();
          SFX.brick();
        }

        // bounce direction
        const prevX = ball.x - ball.vx;
        const prevY = ball.y - ball.vy;
        const wasLeft = prevX <= b.x;
        const wasRight = prevX >= b.x + b.w;
        const wasAbove = prevY <= b.y;
        const wasBelow = prevY >= b.y + b.h;

        if (wasLeft || wasRight) ball.vx *= -1;
        else if (wasAbove || wasBelow) ball.vy *= -1;
        else ball.vy *= -1;

        return;
      }
    }
  }
}

// =====================
// Level Flow
// =====================
function buildAndStartLevel() {
  buildLevel();
  powerUps.length = 0;

  paddle.targetW = paddle.baseW;
  paddle.w = paddle.baseW;
  paddle.widenTimer = 0;
  paddle.shrinkTimer = 0;

  resetToCenter();
}

function nextLevel() {
  level += 1;
  updateHUD();
  buildAndStartLevel();

  paused = true;
  countdownActive = false;
  setTimeout(() => (paused = false), 650);
}

// =====================
// Pause / Resume with Countdown
// =====================
function startResumeCountdown() {
  // lock movement and show overlay while counting
  paused = true;
  countdownActive = true;
  countdownValue = 3;
  countdownLastTick = performance.now();
  left = false;
  right = false;
  SFX.tick();
}

function updateCountdown(now) {
  if (!countdownActive) return;

  const elapsed = now - countdownLastTick;
  if (elapsed >= 1000) {
    countdownLastTick += 1000;
    countdownValue -= 1;

    if (countdownValue > 0) {
      SFX.tick();
    } else {
      countdownActive = false;
      paused = false;
      SFX.go();
    }
  }
}

// =====================
// Controls
// =====================
document.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();

  if (!inMenu) {
    if (k === "arrowleft" || k === "a") left = true;
    if (k === "arrowright" || k === "d") right = true;

    if (k === "p") {
      if (!paused && !countdownActive) {
        paused = true;
        left = false;
        right = false;
      } else if (paused && !countdownActive) {
        // start countdown to resume
        startResumeCountdown();
      }
    }

    if (k === "r") restartGame();
  }
});

document.addEventListener("keyup", (e) => {
  const k = e.key.toLowerCase();
  if (!inMenu) {
    if (k === "arrowleft" || k === "a") left = false;
    if (k === "arrowright" || k === "d") right = false;
  }
});

// Block mouse paddle movement while paused OR counting down OR in menu
canvas.addEventListener("mousemove", (e) => {
  if (inMenu || paused || countdownActive) return;
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  paddle.x = clamp(mx - paddle.w / 2, 0, canvas.width - paddle.w);
});

// =====================
// Menu logic
// =====================
function startFromMenu() {
  commitDifficultySelection();
  inMenu = false;
  if (menuEl) menuEl.style.display = "none";
  restartGame();
}

if (startBtn && menuEl) startBtn.addEventListener("click", startFromMenu);

if (soundBtn) {
  soundBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundBtn.textContent = `Sound: ${soundEnabled ? "On" : "Off"}`;
  });
}

// Dropdown: update preview sizing ONLY (still in menu)
if (difficultySelect) {
  difficultySelect.value = menuSelectedDifficulty;
  difficultySelect.addEventListener("change", () => {
    menuSelectedDifficulty = difficultySelect.value;
    applyDifficultyToPaddleBase(menuSelectedDifficulty);
  });
}

// =====================
// Game Loop
// =====================
function restartGame() {
  score = 0;
  lives = 3;
  level = 1;

  paused = false;
  countdownActive = false;

  screenFlash = 0;
  particles.length = 0;

  applyDifficultyToPaddleBase(difficulty);

  updateHUD();
  buildAndStartLevel();
}

function update(now) {
  // countdown runs even while paused (so we can resume)
  if (countdownActive) updateCountdown(now);

  if (paused) return;
  if (inMenu) return;

  // Paddle movement is blocked by paused/countdownActive guards above, but keep safe:
  if (!paused && !countdownActive) {
    if (left) paddle.x -= paddle.speed;
    if (right) paddle.x += paddle.speed;
  }
  paddle.x = clamp(paddle.x, 0, canvas.width - paddle.w);

  updatePaddleWidth();

  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    applyBallTrail(b);

    b.x += b.vx;
    b.y += b.vy;

    if (b.x - b.r <= 0) {
      b.x = b.r;
      b.vx *= -1;
      SFX.wall();
    }
    if (b.x + b.r >= canvas.width) {
      b.x = canvas.width - b.r;
      b.vx *= -1;
      SFX.wall();
    }
    if (b.y - b.r <= 0) {
      b.y = b.r;
      b.vy *= -1;
      SFX.wall();
    }

    handlePaddleCollision(b);
    handleBrickCollisions(b);

    if (b.y - b.r > canvas.height) {
      trails.delete(b.id);
      balls.splice(i, 1);
    }
  }

  if (balls.length === 0) {
    lives -= 1;
    updateHUD();
    if (lives <= 0) {
      paused = true;
      countdownActive = false;
      setHighScoreIfNeeded();

      // bring menu back on game over
      inMenu = true;
      if (menuEl) menuEl.style.display = "grid";
      return;
    }
    resetToCenter();
  }

  updatePowerUps();
  updateParticles();

  if (allBricksCleared()) nextLevel();
}

function drawScene() {
  drawBackground();
  drawBricks();
  drawPowerUps();
  drawPaddle();

  for (const b of balls) drawBallWithTrail(b);

  drawParticles();
  drawFlash();
}

function draw() {
  // If paused/countdown, draw the scene with a subtle blur
  if (!inMenu && (paused || countdownActive)) {
    ctx.save();
    ctx.filter = "blur(2px)";
    drawScene();
    ctx.restore();

    drawPauseOverlay();
    return;
  }

  // normal draw
  drawScene();
}

function loop(now) {
  update(now);
  draw();
  requestAnimationFrame(loop);
}

// =====================
// INIT (never blank)
// Build a preview level behind the menu
// =====================
updateHUD();
buildAndStartLevel();
inMenu = true;
paused = false;
countdownActive = false;
if (menuEl) menuEl.style.display = "grid";
loop();
