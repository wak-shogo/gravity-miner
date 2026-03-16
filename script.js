"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreValue = document.getElementById("scoreValue");
const healthValue = document.getElementById("healthValue");
const fuelValue = document.getElementById("fuelValue");
const pulseValue = document.getElementById("pulseValue");
const waveValue = document.getElementById("waveValue");
const statusText = document.getElementById("statusText");
const overlayCard = document.getElementById("overlayCard");
const startButton = document.getElementById("startButton");
const restartButton = document.getElementById("restartButton");
const overlayStartButton = document.getElementById("overlayStartButton");
const mobileControls = document.getElementById("mobileControls");
const joystickArea = document.getElementById("joystickArea");
const joystickKnob = document.getElementById("joystickKnob");
const pulseButton = document.getElementById("pulseButton");
const brakeButton = document.getElementById("brakeButton");
const searchParams = new URLSearchParams(window.location.search);

const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
const WORLD = { width: 2600, height: 2600 };
const G = 420000;
const THRUST = 420;
const BRAKE_FORCE = 3.6;
const ENEMY_BASE_SPAWN = 3.4;
const CRYSTAL_TARGET = 16;

const planets = [
  { x: 700, y: 760, radius: 154, mass: 26, color: "#215f8f", glow: "#6fe9ff", name: "Aster" },
  { x: 1860, y: 1060, radius: 126, mass: 19, color: "#6c2d83", glow: "#ff86f8", name: "Nyx" },
  { x: 1300, y: 1810, radius: 182, mass: 32, color: "#94480c", glow: "#ffb86d", name: "Vesta" },
];

const state = {
  running: false,
  ended: false,
  lastTime: 0,
  enemyTimer: 0,
  score: 0,
  wave: 1,
  elapsed: 0,
  message: "Start Mission を押すとゲーム開始です。",
  player: null,
  enemies: [],
  crystals: [],
  particles: [],
  stars: [],
};

const input = {
  up: false,
  down: false,
  left: false,
  right: false,
  pulse: false,
  brake: false,
  touchVector: { x: 0, y: 0, active: false },
};

const activeTouches = {
  joystickId: null,
};

function createStars() {
  const stars = [];
  for (let i = 0; i < 180; i += 1) {
    stars.push({
      x: Math.random() * WORLD.width,
      y: Math.random() * WORLD.height,
      size: Math.random() * 2.2 + 0.3,
      alpha: Math.random() * 0.7 + 0.2,
    });
  }
  return stars;
}

function createPlayer() {
  return {
    x: 1280,
    y: 360,
    vx: 0,
    vy: 0,
    angle: Math.PI / 2,
    health: 100,
    fuel: 100,
    pulse: 100,
    radius: 18,
    invuln: 0,
    trail: [],
  };
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function gravityAt(x, y) {
  let ax = 0;
  let ay = 0;
  for (const planet of planets) {
    const dx = planet.x - x;
    const dy = planet.y - y;
    const distSq = dx * dx + dy * dy;
    const minDist = planet.radius + 40;
    const softened = Math.max(distSq, minDist * minDist);
    const dist = Math.sqrt(softened);
    const force = (G * planet.mass) / softened;
    ax += (dx / dist) * force;
    ay += (dy / dist) * force;
  }
  return { ax, ay };
}

function collidesPlanet(entity) {
  for (const planet of planets) {
    if (distance(entity, planet) < entity.radius + planet.radius) {
      return planet;
    }
  }
  return null;
}

function randomSafePosition(radius) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const pos = {
      x: rand(radius + 80, WORLD.width - radius - 80),
      y: rand(radius + 80, WORLD.height - radius - 80),
      radius,
    };
    if (!collidesPlanet({ ...pos, radius: radius + 130 }) && distance(pos, state.player || createPlayer()) > 220) {
      return pos;
    }
  }
  return { x: WORLD.width / 2, y: WORLD.height / 2, radius };
}

function spawnCrystal() {
  const pos = randomSafePosition(10);
  state.crystals.push({
    x: pos.x,
    y: pos.y,
    vx: rand(-18, 18),
    vy: rand(-18, 18),
    radius: 10,
    spin: rand(-3, 3),
    angle: rand(0, Math.PI * 2),
  });
}

function spawnEnemy() {
  const edge = Math.floor(Math.random() * 4);
  let x = 0;
  let y = 0;
  if (edge === 0) {
    x = rand(0, WORLD.width);
    y = -50;
  } else if (edge === 1) {
    x = WORLD.width + 50;
    y = rand(0, WORLD.height);
  } else if (edge === 2) {
    x = rand(0, WORLD.width);
    y = WORLD.height + 50;
  } else {
    x = -50;
    y = rand(0, WORLD.height);
  }

  state.enemies.push({
    x,
    y,
    vx: rand(-20, 20),
    vy: rand(-20, 20),
    radius: rand(16, 24),
    hp: 1,
    tint: Math.random() > 0.5 ? "#ff6d75" : "#ffab55",
  });
}

function emitParticles(x, y, count, color, spread = 1) {
  for (let i = 0; i < count; i += 1) {
    state.particles.push({
      x,
      y,
      vx: rand(-1, 1) * 180 * spread,
      vy: rand(-1, 1) * 180 * spread,
      life: rand(0.4, 0.9),
      size: rand(2, 5),
      color,
    });
  }
}

function setMessage(text) {
  state.message = text;
  statusText.textContent = text;
}

function resetGame() {
  state.running = false;
  state.ended = false;
  state.lastTime = 0;
  state.enemyTimer = 0;
  state.score = 0;
  state.wave = 1;
  state.elapsed = 0;
  state.player = createPlayer();
  state.enemies = [];
  state.crystals = [];
  state.particles = [];
  state.stars = createStars();
  for (let i = 0; i < CRYSTAL_TARGET; i += 1) {
    spawnCrystal();
  }
  updateHud();
  setMessage("Start Mission を押すとゲーム開始です。");
  overlayCard.classList.remove("hidden");
}

function startGame() {
  if (!state.player) {
    resetGame();
  }
  state.running = true;
  state.ended = false;
  state.lastTime = performance.now();
  overlayCard.classList.add("hidden");
  setMessage("結晶を回収しながらドローンを回避してください。");
  requestAnimationFrame(loop);
}

function endGame() {
  state.running = false;
  state.ended = true;
  overlayCard.classList.remove("hidden");
  overlayStartButton.textContent = "Retry";
  setMessage(`Mission failed | Score ${Math.floor(state.score)} | Wave ${state.wave}`);
}

function getMovementVector() {
  let x = 0;
  let y = 0;
  if (input.left) x -= 1;
  if (input.right) x += 1;
  if (input.up) y -= 1;
  if (input.down) y += 1;
  if (input.touchVector.active) {
    x += input.touchVector.x;
    y += input.touchVector.y;
  }
  const mag = Math.hypot(x, y);
  if (mag > 1) {
    return { x: x / mag, y: y / mag };
  }
  return { x, y };
}

function usePulse() {
  if (!state.player || state.player.pulse < 30) {
    return;
  }
  state.player.pulse = Math.max(0, state.player.pulse - 30);
  state.player.invuln = Math.max(state.player.invuln, 0.3);
  emitParticles(state.player.x, state.player.y, 30, "#6fe9ff", 1.3);
  const survivors = [];
  for (const enemy of state.enemies) {
    const dx = enemy.x - state.player.x;
    const dy = enemy.y - state.player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 210) {
      const push = clamp(1 - dist / 210, 0.15, 1);
      enemy.vx += (dx / Math.max(dist, 1)) * 520 * push;
      enemy.vy += (dy / Math.max(dist, 1)) * 520 * push;
      if (dist < 120) {
        state.score += 18;
        emitParticles(enemy.x, enemy.y, 16, enemy.tint, 1);
        continue;
      }
    }
    survivors.push(enemy);
  }
  state.enemies = survivors;
}

function updatePlayer(dt) {
  const player = state.player;
  const gravity = gravityAt(player.x, player.y);
  const move = getMovementVector();
  const thrustActive = (Math.abs(move.x) > 0.01 || Math.abs(move.y) > 0.01) && player.fuel > 0;

  if (thrustActive) {
    player.vx += move.x * THRUST * dt;
    player.vy += move.y * THRUST * dt;
    player.fuel = clamp(player.fuel - 22 * dt, 0, 100);
    player.angle = Math.atan2(move.y, move.x);
  } else {
    player.fuel = clamp(player.fuel + 12 * dt, 0, 100);
  }

  if (input.brake) {
    player.vx *= Math.max(0, 1 - BRAKE_FORCE * dt);
    player.vy *= Math.max(0, 1 - BRAKE_FORCE * dt);
  }

  player.pulse = clamp(player.pulse + 10 * dt, 0, 100);
  player.invuln = Math.max(0, player.invuln - dt);

  player.vx += gravity.ax * dt;
  player.vy += gravity.ay * dt;
  player.vx *= 0.999;
  player.vy *= 0.999;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = clamp(player.x, 10, WORLD.width - 10);
  player.y = clamp(player.y, 10, WORLD.height - 10);

  player.trail.push({ x: player.x, y: player.y });
  if (player.trail.length > 20) {
    player.trail.shift();
  }

  const impactPlanet = collidesPlanet(player);
  if (impactPlanet && player.invuln <= 0) {
    player.health = 0;
    emitParticles(player.x, player.y, 30, "#ff6d75", 1.4);
    endGame();
  }
}

function updateCrystals(dt) {
  const remaining = [];
  for (const crystal of state.crystals) {
    const gravity = gravityAt(crystal.x, crystal.y);
    crystal.vx += gravity.ax * dt;
    crystal.vy += gravity.ay * dt;
    crystal.x += crystal.vx * dt;
    crystal.y += crystal.vy * dt;
    crystal.angle += crystal.spin * dt;

    if (collidesPlanet(crystal)) {
      continue;
    }

    if (distance(crystal, state.player) < crystal.radius + state.player.radius + 8) {
      state.score += 25;
      state.player.fuel = clamp(state.player.fuel + 10, 0, 100);
      state.player.pulse = clamp(state.player.pulse + 12, 0, 100);
      emitParticles(crystal.x, crystal.y, 12, "#7dffd3", 0.9);
      spawnCrystal();
      continue;
    }

    remaining.push(crystal);
  }
  state.crystals = remaining;
  while (state.crystals.length < CRYSTAL_TARGET) {
    spawnCrystal();
  }
}

function updateEnemies(dt) {
  const nextEnemies = [];
  for (const enemy of state.enemies) {
    const gravity = gravityAt(enemy.x, enemy.y);
    const dx = state.player.x - enemy.x;
    const dy = state.player.y - enemy.y;
    const dist = Math.hypot(dx, dy);
    enemy.vx += gravity.ax * dt;
    enemy.vy += gravity.ay * dt;
    enemy.vx += (dx / Math.max(dist, 1)) * 86 * dt;
    enemy.vy += (dy / Math.max(dist, 1)) * 86 * dt;
    enemy.vx *= 0.996;
    enemy.vy *= 0.996;
    enemy.x += enemy.vx * dt;
    enemy.y += enemy.vy * dt;

    if (collidesPlanet(enemy)) {
      emitParticles(enemy.x, enemy.y, 14, enemy.tint, 1.1);
      continue;
    }

    if (
      enemy.x < -120 ||
      enemy.x > WORLD.width + 120 ||
      enemy.y < -120 ||
      enemy.y > WORLD.height + 120
    ) {
      continue;
    }

    if (distance(enemy, state.player) < enemy.radius + state.player.radius) {
      if (state.player.invuln <= 0) {
        state.player.health = clamp(state.player.health - 22, 0, 100);
        state.player.invuln = 1;
        emitParticles(state.player.x, state.player.y, 20, "#ff6d75", 1.2);
        if (state.player.health <= 0) {
          endGame();
        } else {
          setMessage("Hull damaged. Brake か Pulse で距離を取り直してください。");
        }
      }
      emitParticles(enemy.x, enemy.y, 12, enemy.tint, 1);
      continue;
    }

    nextEnemies.push(enemy);
  }
  state.enemies = nextEnemies;

  state.enemyTimer -= dt;
  if (state.enemyTimer <= 0) {
    const burst = 1 + Math.floor((state.wave - 1) / 2);
    for (let i = 0; i < burst; i += 1) {
      spawnEnemy();
    }
    state.enemyTimer = Math.max(0.9, ENEMY_BASE_SPAWN - state.wave * 0.12);
  }
}

function updateParticles(dt) {
  const particles = [];
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.98;
    particle.vy *= 0.98;
    particle.life -= dt;
    if (particle.life > 0) {
      particles.push(particle);
    }
  }
  state.particles = particles;
}

function updateGame(dt) {
  if (!state.running || !state.player) {
    return;
  }
  state.elapsed += dt;
  state.score += dt * 5;
  state.wave = Math.max(1, 1 + Math.floor(state.elapsed / 18));

  if (input.pulse) {
    input.pulse = false;
    usePulse();
  }

  updatePlayer(dt);
  if (!state.running) {
    return;
  }
  updateCrystals(dt);
  updateEnemies(dt);
  updateParticles(dt);
  updateHud();
}

function updateHud() {
  const player = state.player || createPlayer();
  scoreValue.textContent = Math.floor(state.score).toString();
  healthValue.textContent = Math.round(player.health).toString();
  fuelValue.textContent = Math.round(player.fuel).toString();
  pulseValue.textContent = Math.round(player.pulse).toString();
  waveValue.textContent = state.wave.toString();
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.floor(rect.width * DPR);
  canvas.height = Math.floor(rect.height * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}

function getCamera() {
  const player = state.player || createPlayer();
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const zoom = clamp(Math.min(width / 980, height / 760), 0.65, 1.15);
  return {
    x: clamp(player.x - width / (2 * zoom), 0, WORLD.width - width / zoom),
    y: clamp(player.y - height / (2 * zoom), 0, WORLD.height - height / zoom),
    zoom,
    width,
    height,
  };
}

function worldToScreen(camera, x, y) {
  return {
    x: (x - camera.x) * camera.zoom,
    y: (y - camera.y) * camera.zoom,
  };
}

function drawBackground(camera) {
  ctx.clearRect(0, 0, camera.width, camera.height);
  ctx.fillStyle = "#04101a";
  ctx.fillRect(0, 0, camera.width, camera.height);

  for (const star of state.stars) {
    const screen = worldToScreen(camera, star.x, star.y);
    if (
      screen.x < -10 ||
      screen.x > camera.width + 10 ||
      screen.y < -10 ||
      screen.y > camera.height + 10
    ) {
      continue;
    }
    ctx.globalAlpha = star.alpha;
    ctx.fillStyle = "#d8f6ff";
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, star.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPlanets(camera) {
  for (const planet of planets) {
    const screen = worldToScreen(camera, planet.x, planet.y);
    const radius = planet.radius * camera.zoom;
    const glow = ctx.createRadialGradient(screen.x, screen.y, radius * 0.2, screen.x, screen.y, radius * 1.55);
    glow.addColorStop(0, `${planet.glow}77`);
    glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, radius * 1.55, 0, Math.PI * 2);
    ctx.fill();

    const gradient = ctx.createRadialGradient(
      screen.x - radius * 0.25,
      screen.y - radius * 0.25,
      radius * 0.2,
      screen.x,
      screen.y,
      radius
    );
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.18, planet.glow);
    gradient.addColorStop(1, planet.color);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(236, 247, 255, 0.8)";
    ctx.font = "600 14px 'Chakra Petch', sans-serif";
    ctx.fillText(planet.name, screen.x - radius * 0.35, screen.y + radius + 22);
  }
}

function drawCrystals(camera) {
  for (const crystal of state.crystals) {
    const screen = worldToScreen(camera, crystal.x, crystal.y);
    const radius = crystal.radius * camera.zoom;
    ctx.save();
    ctx.translate(screen.x, screen.y);
    ctx.rotate(crystal.angle);
    ctx.fillStyle = "#7dffd3";
    ctx.strokeStyle = "#d3fff3";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 1.3);
    ctx.lineTo(radius * 0.9, 0);
    ctx.lineTo(0, radius * 1.5);
    ctx.lineTo(-radius * 0.9, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawEnemies(camera) {
  for (const enemy of state.enemies) {
    const screen = worldToScreen(camera, enemy.x, enemy.y);
    const angle = Math.atan2(enemy.vy, enemy.vx);
    const radius = enemy.radius * camera.zoom;
    ctx.save();
    ctx.translate(screen.x, screen.y);
    ctx.rotate(angle);
    ctx.fillStyle = enemy.tint;
    ctx.beginPath();
    ctx.moveTo(radius, 0);
    ctx.lineTo(-radius * 0.9, radius * 0.75);
    ctx.lineTo(-radius * 0.45, 0);
    ctx.lineTo(-radius * 0.9, -radius * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawPlayer(camera) {
  const player = state.player;
  if (!player) {
    return;
  }

  for (let i = 0; i < player.trail.length; i += 1) {
    const point = player.trail[i];
    const screen = worldToScreen(camera, point.x, point.y);
    const alpha = (i + 1) / player.trail.length;
    ctx.fillStyle = `rgba(111, 233, 255, ${alpha * 0.22})`;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, alpha * 8 * camera.zoom, 0, Math.PI * 2);
    ctx.fill();
  }

  const screen = worldToScreen(camera, player.x, player.y);
  const radius = player.radius * camera.zoom;
  ctx.save();
  ctx.translate(screen.x, screen.y);
  ctx.rotate(player.angle + Math.PI / 2);

  if (player.invuln > 0) {
    ctx.globalAlpha = 0.55 + Math.sin(performance.now() * 0.03) * 0.25;
  }

  ctx.fillStyle = "#dffcff";
  ctx.beginPath();
  ctx.moveTo(0, -radius * 1.45);
  ctx.lineTo(radius * 0.9, radius);
  ctx.lineTo(0, radius * 0.45);
  ctx.lineTo(-radius * 0.9, radius);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#6fe9ff";
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.45, 0, Math.PI * 2);
  ctx.fill();

  const move = getMovementVector();
  if ((Math.abs(move.x) > 0.01 || Math.abs(move.y) > 0.01) && player.fuel > 0) {
    ctx.fillStyle = "#ffab55";
    ctx.beginPath();
    ctx.moveTo(-radius * 0.35, radius * 0.92);
    ctx.lineTo(0, radius * 2.2 + Math.random() * 8);
    ctx.lineTo(radius * 0.35, radius * 0.92);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawParticles(camera) {
  for (const particle of state.particles) {
    const screen = worldToScreen(camera, particle.x, particle.y);
    ctx.globalAlpha = clamp(particle.life, 0, 1);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, particle.size * camera.zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawCompass(camera) {
  const pad = 18;
  const width = 168;
  const height = 84;
  const x = camera.width - width - pad;
  const y = pad;
  ctx.fillStyle = "rgba(7, 18, 30, 0.74)";
  ctx.strokeStyle = "rgba(111, 233, 255, 0.16)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "rgba(236, 247, 255, 0.8)";
  ctx.font = "600 12px 'Chakra Petch', sans-serif";
  ctx.fillText("Nearest Crystal", x + 14, y + 20);

  let nearest = null;
  let bestDist = Infinity;
  for (const crystal of state.crystals) {
    const d = distance(crystal, state.player);
    if (d < bestDist) {
      bestDist = d;
      nearest = crystal;
    }
  }

  if (!nearest) {
    ctx.fillText("No signal", x + 14, y + 48);
    return;
  }

  const dx = nearest.x - state.player.x;
  const dy = nearest.y - state.player.y;
  const angle = Math.atan2(dy, dx);
  const cx = x + width - 40;
  const cy = y + height / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.strokeStyle = "#7dffd3";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-20, 0);
  ctx.lineTo(8, 0);
  ctx.stroke();
  ctx.fillStyle = "#7dffd3";
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(2, -10);
  ctx.lineTo(2, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "rgba(236, 247, 255, 0.92)";
  ctx.fillText(`${Math.round(bestDist)} m`, x + 14, y + 50);
}

function drawHudBars(camera) {
  const player = state.player;
  const bars = [
    { label: "Hull", value: player.health / 100, color: "#ff6d75" },
    { label: "Fuel", value: player.fuel / 100, color: "#ffab55" },
    { label: "Pulse", value: player.pulse / 100, color: "#6fe9ff" },
  ];

  let y = camera.height - 86;
  for (const bar of bars) {
    ctx.fillStyle = "rgba(7, 18, 30, 0.74)";
    ctx.fillRect(18, y, 180, 16);
    ctx.fillStyle = bar.color;
    ctx.fillRect(18, y, 180 * clamp(bar.value, 0, 1), 16);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.strokeRect(18, y, 180, 16);
    ctx.fillStyle = "#ecf7ff";
    ctx.font = "600 12px 'Chakra Petch', sans-serif";
    ctx.fillText(bar.label, 18, y - 6);
    y -= 32;
  }
}

function draw() {
  const camera = getCamera();
  drawBackground(camera);
  drawPlanets(camera);
  drawCrystals(camera);
  drawEnemies(camera);
  drawPlayer(camera);
  drawParticles(camera);
  drawCompass(camera);
  drawHudBars(camera);
}

function loop(now) {
  if (!state.running) {
    draw();
    return;
  }
  const dt = Math.min(0.03, (now - state.lastTime) / 1000 || 0.016);
  state.lastTime = now;
  updateGame(dt);
  draw();
  if (state.running) {
    requestAnimationFrame(loop);
  }
}

function setKeyState(code, pressed) {
  if (code === "ArrowUp" || code === "KeyW") input.up = pressed;
  if (code === "ArrowDown" || code === "KeyS") input.down = pressed;
  if (code === "ArrowLeft" || code === "KeyA") input.left = pressed;
  if (code === "ArrowRight" || code === "KeyD") input.right = pressed;
  if (code === "ShiftLeft" || code === "ShiftRight") input.brake = pressed;
}

window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    input.pulse = true;
    return;
  }
  setKeyState(event.code, true);
});

window.addEventListener("keyup", (event) => {
  setKeyState(event.code, false);
});

function updateJoystick(clientX, clientY) {
  const rect = joystickArea.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  let dx = clientX - centerX;
  let dy = clientY - centerY;
  const distanceToCenter = Math.hypot(dx, dy);
  const maxRadius = rect.width * 0.32;
  if (distanceToCenter > maxRadius) {
    dx = (dx / distanceToCenter) * maxRadius;
    dy = (dy / distanceToCenter) * maxRadius;
  }
  const normalX = clamp(dx / maxRadius, -1, 1);
  const normalY = clamp(dy / maxRadius, -1, 1);
  input.touchVector.x = normalX;
  input.touchVector.y = normalY;
  input.touchVector.active = true;
  joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
}

function resetJoystick() {
  input.touchVector.x = 0;
  input.touchVector.y = 0;
  input.touchVector.active = false;
  joystickKnob.style.transform = "translate(-50%, -50%)";
}

joystickArea.addEventListener("pointerdown", (event) => {
  activeTouches.joystickId = event.pointerId;
  joystickArea.setPointerCapture(event.pointerId);
  updateJoystick(event.clientX, event.clientY);
});

joystickArea.addEventListener("pointermove", (event) => {
  if (activeTouches.joystickId !== event.pointerId) {
    return;
  }
  updateJoystick(event.clientX, event.clientY);
});

function releaseJoystick(event) {
  if (activeTouches.joystickId !== event.pointerId) {
    return;
  }
  activeTouches.joystickId = null;
  resetJoystick();
}

joystickArea.addEventListener("pointerup", releaseJoystick);
joystickArea.addEventListener("pointercancel", releaseJoystick);

function bindHoldButton(button, field) {
  button.addEventListener("pointerdown", (event) => {
    button.setPointerCapture(event.pointerId);
    input[field] = true;
    if (field === "pulse") {
      input.pulse = true;
    }
  });
  button.addEventListener("pointerup", () => {
    input[field] = false;
  });
  button.addEventListener("pointercancel", () => {
    input[field] = false;
  });
}

bindHoldButton(pulseButton, "pulse");
bindHoldButton(brakeButton, "brake");

function updateControlVisibility() {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  mobileControls.classList.toggle("active", coarse);
}

startButton.addEventListener("click", startGame);
overlayStartButton.addEventListener("click", startGame);
restartButton.addEventListener("click", () => {
  resetGame();
  startGame();
});

window.addEventListener("resize", () => {
  resizeCanvas();
  updateControlVisibility();
  draw();
});

resetGame();
resizeCanvas();
updateControlVisibility();
draw();

if (searchParams.get("autostart") === "1") {
  startGame();
}
