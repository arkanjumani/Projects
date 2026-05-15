const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const helpPanel = document.getElementById("helpPanel");

const MAGAZINE_SIZE = 96;
const PLAYER_MAX_HEALTH = 100;
const FOV = Math.PI / 3;
const MAX_VIEW_DISTANCE = 22;
const FIRE_INTERVAL = 0.075;
const RELOAD_SECONDS = 1.85;
const PLAYER_RADIUS = 0.22;
const ZOMBIE_RADIUS = 0.32;
const WAVE_BREAK_SECONDS = 3.2;
const SPEED_BOOST_SECONDS = 10;
const SPEED_BOOST_MULTIPLIER = 1.45;
const SOLID_TILES = new Set(["#", "B", "W"]);

let screenWidth = 0;
let screenHeight = 0;
let gameState = "title";
let lastFrameTime = performance.now();
let wave = 0;
let waveCooldown = null;
let score = 0;
let zombies = [];
let powerups = [];
let floatingTexts = [];
let cityMap = buildCityMap();

const player = {
  x: 15.5,
  y: 24.5,
  angle: -Math.PI / 2,
  health: PLAYER_MAX_HEALTH,
  ammo: MAGAZINE_SIZE,
  reloading: false,
  reloadTimer: 0,
  fireTimer: 0,
  speedBoostTimer: 0,
  hurtFlash: 0,
  muzzleFlash: 0,
  recoil: 0
};

const input = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  firing: false,
  pointerLocked: false
};

window.addEventListener("resize", resizeCanvas);
window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
window.addEventListener("mousedown", (event) => {
  if (event.button !== 0) {
    return;
  }
  input.firing = true;
  if (gameState !== "running") {
    startGame();
  }
  requestPointerLock();
});
window.addEventListener("mouseup", (event) => {
  if (event.button === 0) {
    input.firing = false;
  }
});
canvas.addEventListener("click", requestPointerLock);
document.addEventListener("pointerlockchange", () => {
  input.pointerLocked = document.pointerLockElement === canvas;
  helpPanel.style.opacity = input.pointerLocked ? "0.18" : "1";
});
document.addEventListener("mousemove", (event) => {
  if (input.pointerLocked && gameState === "running") {
    player.angle += event.movementX * 0.0025;
  }
});

resizeCanvas();
requestAnimationFrame(animate);

function resizeCanvas() {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  screenWidth = window.innerWidth;
  screenHeight = window.innerHeight;
  canvas.width = Math.floor(screenWidth * pixelRatio);
  canvas.height = Math.floor(screenHeight * pixelRatio);
  canvas.style.width = `${screenWidth}px`;
  canvas.style.height = `${screenHeight}px`;
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

function handleKeyDown(event) {
  if (["KeyW", "KeyA", "KeyS", "KeyD", "Space", "KeyR", "Enter"].includes(event.code)) {
    event.preventDefault();
  }

  if (event.code === "Enter" && gameState !== "running") {
    startGame();
    return;
  }

  if (event.code === "KeyR" && gameState === "running") {
    beginReload();
  }

  setKey(event.code, true);
}

function handleKeyUp(event) {
  setKey(event.code, false);
}

function setKey(code, value) {
  switch (code) {
    case "KeyW":
      input.forward = value;
      break;
    case "KeyS":
      input.backward = value;
      break;
    case "KeyA":
      input.left = value;
      break;
    case "KeyD":
      input.right = value;
      break;
    case "Space":
      input.firing = value;
      break;
  }
}

function requestPointerLock() {
  if (document.pointerLockElement !== canvas) {
    canvas.requestPointerLock();
  }
}

function startGame() {
  gameState = "running";
  wave = 0;
  waveCooldown = null;
  score = 0;
  zombies = [];
  powerups = [];
  floatingTexts = [];
  Object.assign(player, {
    x: 15.5,
    y: 24.5,
    angle: -Math.PI / 2,
    health: PLAYER_MAX_HEALTH,
    ammo: MAGAZINE_SIZE,
    reloading: false,
    reloadTimer: 0,
    fireTimer: 0,
    speedBoostTimer: 0,
    hurtFlash: 0,
    muzzleFlash: 0,
    recoil: 0
  });
  scatterPowerups(6);
  startNextWave();
}

function animate(time) {
  const rawDelta = Math.min((time - lastFrameTime) / 1000, 0.05);
  lastFrameTime = time;

  update(rawDelta);
  render();
  requestAnimationFrame(animate);
}

function update(deltaSeconds) {
  updateFloatingTexts(deltaSeconds);

  if (gameState !== "running") {
    player.muzzleFlash = Math.max(0, player.muzzleFlash - deltaSeconds * 8);
    return;
  }

  const tempo = getTempoMultiplier();
  player.fireTimer = Math.max(0, player.fireTimer - deltaSeconds * tempo);
  player.muzzleFlash = Math.max(0, player.muzzleFlash - deltaSeconds * 9);
  player.recoil = Math.max(0, player.recoil - deltaSeconds * 8);
  player.hurtFlash = Math.max(0, player.hurtFlash - deltaSeconds * 2.5);
  player.speedBoostTimer = Math.max(0, player.speedBoostTimer - deltaSeconds);

  updatePlayer(deltaSeconds);
  updateReload(deltaSeconds, tempo);
  updateGun(tempo);
  updateZombies(deltaSeconds);
  updatePowerups();
  updateWave(deltaSeconds);

  if (player.health <= 0) {
    gameState = "gameOver";
    input.firing = false;
    player.health = 0;
    addFloatingText("Overrun", screenWidth / 2, screenHeight * 0.36, "#ff5d5d");
  }
}

function updatePlayer(deltaSeconds) {
  let forward = 0;
  let strafe = 0;

  if (input.forward) {
    forward += 1;
  }
  if (input.backward) {
    forward -= 1;
  }
  if (input.right) {
    strafe += 1;
  }
  if (input.left) {
    strafe -= 1;
  }

  if (forward === 0 && strafe === 0) {
    return;
  }

  const length = Math.hypot(forward, strafe) || 1;
  const moveSpeed = 3.15 * (player.speedBoostTimer > 0 ? SPEED_BOOST_MULTIPLIER : 1);
  const moveDistance = moveSpeed * deltaSeconds;
  const sin = Math.sin(player.angle);
  const cos = Math.cos(player.angle);
  const dx = ((cos * forward) - (sin * strafe)) * moveDistance / length;
  const dy = ((sin * forward) + (cos * strafe)) * moveDistance / length;

  moveEntity(player, dx, dy, PLAYER_RADIUS);
}

function updateReload(deltaSeconds, tempo) {
  if (!player.reloading) {
    if (player.ammo <= 0) {
      beginReload();
    }
    return;
  }

  player.reloadTimer -= deltaSeconds * tempo;
  if (player.reloadTimer <= 0) {
    player.reloading = false;
    player.reloadTimer = 0;
    player.ammo = MAGAZINE_SIZE;
    addFloatingText("Reloaded", screenWidth / 2, screenHeight * 0.66, "#f7dc75");
  }
}

function updateGun(tempo) {
  if (!input.firing || player.reloading || player.fireTimer > 0) {
    return;
  }

  if (player.ammo <= 0) {
    beginReload();
    return;
  }

  fireMachineGunRound();
  player.fireTimer = FIRE_INTERVAL / tempo;
}

function beginReload() {
  if (player.reloading || player.ammo === MAGAZINE_SIZE) {
    return;
  }

  player.reloading = true;
  player.reloadTimer = RELOAD_SECONDS;
  addFloatingText("Reloading", screenWidth / 2, screenHeight * 0.66, "#ffdc75");
}

function fireMachineGunRound() {
  player.ammo -= 1;
  player.muzzleFlash = 1;
  player.recoil = Math.min(1, player.recoil + 0.25);

  const target = acquireTarget();
  if (target) {
    const damage = 24 + Math.floor(wave * 0.8);
    target.health -= damage;
    target.hitFlash = 0.18;
    target.x += Math.cos(player.angle) * 0.025;
    target.y += Math.sin(player.angle) * 0.025;

    if (target.health <= 0) {
      target.dead = true;
      score += 100 + wave * 15;
      addFloatingText("+100", screenWidth / 2 + randomBetween(-28, 28), screenHeight * 0.43, "#b9ff7c");
    }
  }

  if (player.ammo <= 0) {
    beginReload();
  }
}

function acquireTarget() {
  let bestTarget = null;
  let bestScore = Infinity;

  for (const zombie of zombies) {
    if (zombie.dead) {
      continue;
    }

    const dx = zombie.x - player.x;
    const dy = zombie.y - player.y;
    const distance = Math.hypot(dx, dy);
    const angleToZombie = Math.atan2(dy, dx);
    const angleDifference = Math.abs(normalizeAngle(angleToZombie - player.angle));
    const hitWindow = 0.026 + ZOMBIE_RADIUS / Math.max(distance, 0.001);

    if (angleDifference > hitWindow || isLineBlocked(angleToZombie, distance)) {
      continue;
    }

    const targetScore = distance + angleDifference * 7;
    if (targetScore < bestScore) {
      bestScore = targetScore;
      bestTarget = zombie;
    }
  }

  return bestTarget;
}

function updateZombies(deltaSeconds) {
  const livingZombies = [];

  for (const zombie of zombies) {
    if (zombie.dead) {
      continue;
    }

    zombie.hitFlash = Math.max(0, zombie.hitFlash - deltaSeconds);
    zombie.attackTimer = Math.max(0, zombie.attackTimer - deltaSeconds);

    const dx = player.x - zombie.x;
    const dy = player.y - zombie.y;
    const distance = Math.hypot(dx, dy);

    if (distance > 0.62) {
      const step = zombie.speed * deltaSeconds;
      const moveX = dx / distance * step;
      const moveY = dy / distance * step;

      if (!moveEntity(zombie, moveX, moveY, ZOMBIE_RADIUS)) {
        moveEntity(zombie, moveY * 0.75, -moveX * 0.75, ZOMBIE_RADIUS);
      }
    } else if (zombie.attackTimer <= 0) {
      zombie.attackTimer = Math.max(0.45, 1.05 - wave * 0.025);
      player.health -= zombie.damage;
      player.hurtFlash = 1;
    }

    livingZombies.push(zombie);
  }

  zombies = livingZombies;
}

function updatePowerups() {
  for (let i = powerups.length - 1; i >= 0; i -= 1) {
    const powerup = powerups[i];
    const distance = Math.hypot(powerup.x - player.x, powerup.y - player.y);

    powerup.spin += 0.035;
    if (distance > 0.65) {
      continue;
    }

    if (powerup.type === "heal") {
      player.health = PLAYER_MAX_HEALTH;
      addFloatingText("Full health", screenWidth / 2, screenHeight * 0.58, "#64ff8f");
    } else {
      player.speedBoostTimer = SPEED_BOOST_SECONDS;
      addFloatingText("Haste", screenWidth / 2, screenHeight * 0.58, "#75d7ff");
    }

    score += 50;
    powerups.splice(i, 1);
  }

  if (powerups.length < 5 && Math.random() < 0.006) {
    scatterPowerups(1);
  }
}

function updateWave(deltaSeconds) {
  if (waveCooldown === null) {
    if (zombies.length === 0) {
      waveCooldown = WAVE_BREAK_SECONDS;
      scatterPowerups(2);
      addFloatingText("Wave clear", screenWidth / 2, screenHeight * 0.31, "#ffdc75");
    }
    return;
  }

  waveCooldown -= deltaSeconds;
  if (waveCooldown <= 0) {
    startNextWave();
  }
}

function startNextWave() {
  wave += 1;
  waveCooldown = null;
  const zombieCount = 5 + wave * 3;

  for (let i = 0; i < zombieCount; i += 1) {
    zombies.push(createZombie());
  }

  addFloatingText(`Wave ${wave}`, screenWidth / 2, screenHeight * 0.31, "#ffdc75");
}

function createZombie() {
  const spawn = getRandomOpenPoint(8);
  return {
    x: spawn.x,
    y: spawn.y,
    health: 48 + wave * 13,
    maxHealth: 48 + wave * 13,
    speed: 0.68 + Math.min(wave * 0.035, 0.42),
    damage: 8 + Math.floor(wave * 1.2),
    attackTimer: randomBetween(0.2, 1),
    hitFlash: 0,
    dead: false
  };
}

function scatterPowerups(count) {
  for (let i = 0; i < count; i += 1) {
    const point = getRandomOpenPoint(5);
    powerups.push({
      x: point.x,
      y: point.y,
      type: Math.random() > 0.5 ? "heal" : "haste",
      spin: randomBetween(0, Math.PI * 2)
    });
  }
}

function getTempoMultiplier() {
  return player.speedBoostTimer > 0 ? SPEED_BOOST_MULTIPLIER : 1;
}

function moveEntity(entity, dx, dy, radius) {
  let moved = false;

  if (!isCircleBlocked(entity.x + dx, entity.y, radius)) {
    entity.x += dx;
    moved = moved || Math.abs(dx) > 0.0001;
  }

  if (!isCircleBlocked(entity.x, entity.y + dy, radius)) {
    entity.y += dy;
    moved = moved || Math.abs(dy) > 0.0001;
  }

  return moved;
}

function isCircleBlocked(x, y, radius) {
  return isSolidAt(x - radius, y - radius) ||
    isSolidAt(x + radius, y - radius) ||
    isSolidAt(x - radius, y + radius) ||
    isSolidAt(x + radius, y + radius);
}

function isLineBlocked(angle, distance) {
  const hit = castRay(angle, distance);
  return hit.distance < distance - 0.18;
}

function castRay(angle, maxDistance = MAX_VIEW_DISTANCE) {
  const step = 0.035;
  const rayX = Math.cos(angle);
  const rayY = Math.sin(angle);
  let distance = 0;
  let previousTileX = Math.floor(player.x);
  let previousTileY = Math.floor(player.y);

  while (distance < maxDistance) {
    const x = player.x + rayX * distance;
    const y = player.y + rayY * distance;
    const tileX = Math.floor(x);
    const tileY = Math.floor(y);
    const tile = getTile(tileX, tileY);

    if (SOLID_TILES.has(tile)) {
      const hitVertical = previousTileX !== tileX;
      return {
        distance,
        tile,
        hitVertical,
        x,
        y
      };
    }

    previousTileX = tileX;
    previousTileY = tileY;
    distance += step;
  }

  return {
    distance: maxDistance,
    tile: ".",
    hitVertical: false,
    x: player.x + rayX * maxDistance,
    y: player.y + rayY * maxDistance
  };
}

function getTile(tileX, tileY) {
  if (tileY < 0 || tileY >= cityMap.length || tileX < 0 || tileX >= cityMap[0].length) {
    return "#";
  }
  return cityMap[tileY][tileX];
}

function isSolidAt(x, y) {
  return SOLID_TILES.has(getTile(Math.floor(x), Math.floor(y)));
}

function getRandomOpenPoint(minDistanceFromPlayer) {
  for (let attempts = 0; attempts < 350; attempts += 1) {
    const x = randomBetween(1.5, cityMap[0].length - 1.5);
    const y = randomBetween(1.5, cityMap.length - 1.5);

    if (
      !isCircleBlocked(x, y, 0.35) &&
      Math.hypot(x - player.x, y - player.y) >= minDistanceFromPlayer
    ) {
      return { x, y };
    }
  }

  return { x: 2.5, y: 2.5 };
}

function render() {
  renderWorld();
  renderEntities();
  renderWeapon();
  renderHud();
  renderMinimap();
  renderFloatingTexts();

  if (gameState !== "running") {
    renderOverlay();
  }
}

function renderWorld() {
  const skyGradient = ctx.createLinearGradient(0, 0, 0, screenHeight * 0.55);
  skyGradient.addColorStop(0, "#111923");
  skyGradient.addColorStop(0.45, "#34211b");
  skyGradient.addColorStop(1, "#62513b");
  ctx.fillStyle = skyGradient;
  ctx.fillRect(0, 0, screenWidth, screenHeight * 0.52);

  renderSkyline();

  const floorGradient = ctx.createLinearGradient(0, screenHeight * 0.5, 0, screenHeight);
  floorGradient.addColorStop(0, "#22231f");
  floorGradient.addColorStop(1, "#0b0c0a");
  ctx.fillStyle = floorGradient;
  ctx.fillRect(0, screenHeight * 0.5, screenWidth, screenHeight * 0.5);

  renderRoadLines();
  renderWalls();
}

function renderSkyline() {
  ctx.save();
  ctx.globalAlpha = 0.58;
  for (let i = 0; i < 18; i += 1) {
    const width = 60 + (i % 4) * 18;
    const height = 90 + ((i * 37) % 120);
    const x = (i * 97 - (player.angle * 34)) % (screenWidth + 140) - 80;
    const y = screenHeight * 0.5 - height;
    ctx.fillStyle = i % 3 === 0 ? "#141819" : "#1a1d1b";
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = "rgba(255, 164, 73, 0.18)";
    for (let wx = x + 10; wx < x + width - 10; wx += 18) {
      if ((Math.floor(wx) + i) % 4 === 0) {
        ctx.fillRect(wx, y + 20 + (i % 5) * 9, 5, 10);
      }
    }
  }
  ctx.restore();
}

function renderRoadLines() {
  ctx.save();
  ctx.globalAlpha = 0.25;
  ctx.strokeStyle = "#c7a96c";
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i += 1) {
    const depth = i / 14;
    const y = screenHeight * (0.56 + depth * depth * 0.42);
    const spread = depth * screenWidth * 0.7;
    ctx.beginPath();
    ctx.moveTo(screenWidth / 2 - 16 - spread, y);
    ctx.lineTo(screenWidth / 2 - 3 - spread * 0.18, y + 10 + depth * 25);
    ctx.moveTo(screenWidth / 2 + 16 + spread, y);
    ctx.lineTo(screenWidth / 2 + 3 + spread * 0.18, y + 10 + depth * 25);
    ctx.stroke();
  }
  ctx.restore();
}

function renderWalls() {
  const columnWidth = Math.max(2, Math.floor(screenWidth / 480));

  for (let x = 0; x < screenWidth; x += columnWidth) {
    const cameraX = x / screenWidth - 0.5;
    const rayAngle = player.angle + cameraX * FOV;
    const ray = castRay(rayAngle);
    const correctedDistance = Math.max(0.001, ray.distance * Math.cos(rayAngle - player.angle));
    const wallHeight = Math.min(screenHeight * 2.4, screenHeight / correctedDistance * 0.82);
    const wallTop = screenHeight * 0.52 - wallHeight / 2;
    const shade = Math.max(0.22, 1 - correctedDistance / MAX_VIEW_DISTANCE);
    const baseColor = getWallColor(ray.tile);
    const brightness = ray.hitVertical ? shade * 0.78 : shade;

    ctx.fillStyle = shadeColor(baseColor, brightness);
    ctx.fillRect(x, wallTop, columnWidth + 1, wallHeight);

    ctx.fillStyle = `rgba(0, 0, 0, ${0.1 + correctedDistance / 36})`;
    ctx.fillRect(x, wallTop, columnWidth + 1, wallHeight);

    if (ray.tile === "#" && correctedDistance < 8 && x % (columnWidth * 7) === 0) {
      ctx.fillStyle = "rgba(255, 214, 122, 0.12)";
      ctx.fillRect(x + 1, wallTop + wallHeight * 0.24, Math.max(1, columnWidth - 1), wallHeight * 0.08);
    }
  }
}

function getWallColor(tile) {
  if (tile === "B") {
    return [116, 82, 48];
  }
  if (tile === "W") {
    return [80, 85, 81];
  }
  return [54, 63, 61];
}

function shadeColor(rgb, brightness) {
  const r = Math.floor(rgb[0] * brightness);
  const g = Math.floor(rgb[1] * brightness);
  const b = Math.floor(rgb[2] * brightness);
  return `rgb(${r}, ${g}, ${b})`;
}

function renderEntities() {
  const sprites = [];

  for (const powerup of powerups) {
    sprites.push({ kind: "powerup", entity: powerup, distance: distanceToPlayer(powerup) });
  }

  for (const zombie of zombies) {
    sprites.push({ kind: "zombie", entity: zombie, distance: distanceToPlayer(zombie) });
  }

  sprites.sort((a, b) => b.distance - a.distance);

  for (const sprite of sprites) {
    const projection = projectEntity(sprite.entity, sprite.distance);
    if (!projection) {
      continue;
    }

    if (isLineBlocked(projection.angleToEntity, sprite.distance)) {
      continue;
    }

    if (sprite.kind === "zombie") {
      drawZombie(sprite.entity, projection);
    } else {
      drawPowerup(sprite.entity, projection);
    }
  }
}

function projectEntity(entity, distance) {
  const dx = entity.x - player.x;
  const dy = entity.y - player.y;
  const angleToEntity = Math.atan2(dy, dx);
  const relativeAngle = normalizeAngle(angleToEntity - player.angle);

  if (Math.abs(relativeAngle) > FOV * 0.62 || distance < 0.05) {
    return null;
  }

  const screenX = screenWidth / 2 + Math.tan(relativeAngle) / Math.tan(FOV / 2) * screenWidth / 2;
  const scale = screenHeight / distance;
  return { screenX, scale, relativeAngle, angleToEntity, distance };
}

function drawZombie(zombie, projection) {
  const height = Math.min(screenHeight * 1.3, projection.scale * 0.9);
  const width = height * 0.42;
  const x = projection.screenX - width / 2;
  const y = screenHeight * 0.56 - height * 0.74;
  const fogAlpha = clamp(1 - projection.distance / MAX_VIEW_DISTANCE, 0.2, 1);

  ctx.save();
  ctx.globalAlpha = fogAlpha;
  ctx.fillStyle = zombie.hitFlash > 0 ? "#ffd2c1" : "#29442e";
  ctx.fillRect(x + width * 0.25, y + height * 0.26, width * 0.5, height * 0.48);

  ctx.fillStyle = zombie.hitFlash > 0 ? "#fff4dd" : "#49664a";
  ctx.beginPath();
  ctx.arc(projection.screenX, y + height * 0.16, width * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = zombie.hitFlash > 0 ? "#ffd2c1" : "#223826";
  ctx.lineWidth = Math.max(2, width * 0.08);
  ctx.beginPath();
  ctx.moveTo(x + width * 0.28, y + height * 0.38);
  ctx.lineTo(x - width * 0.12, y + height * 0.57);
  ctx.moveTo(x + width * 0.72, y + height * 0.38);
  ctx.lineTo(x + width * 1.12, y + height * 0.57);
  ctx.moveTo(x + width * 0.4, y + height * 0.72);
  ctx.lineTo(x + width * 0.24, y + height);
  ctx.moveTo(x + width * 0.6, y + height * 0.72);
  ctx.lineTo(x + width * 0.78, y + height);
  ctx.stroke();

  ctx.fillStyle = "#ffdf73";
  ctx.fillRect(projection.screenX - width * 0.12, y + height * 0.14, width * 0.07, width * 0.04);
  ctx.fillRect(projection.screenX + width * 0.05, y + height * 0.14, width * 0.07, width * 0.04);

  const healthPercent = clamp(zombie.health / zombie.maxHealth, 0, 1);
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.fillRect(x, y - 10, width, 5);
  ctx.fillStyle = "#b9ff7c";
  ctx.fillRect(x, y - 10, width * healthPercent, 5);
  ctx.restore();
}

function drawPowerup(powerup, projection) {
  const size = Math.min(screenHeight * 0.22, projection.scale * 0.34);
  const x = projection.screenX;
  const y = screenHeight * 0.57 - size * 0.6 + Math.sin(powerup.spin) * 8;
  const isHeal = powerup.type === "heal";

  ctx.save();
  ctx.globalAlpha = clamp(1 - projection.distance / MAX_VIEW_DISTANCE, 0.28, 1);
  ctx.translate(x, y);
  ctx.rotate(powerup.spin);
  ctx.fillStyle = isHeal ? "rgba(56, 255, 119, 0.25)" : "rgba(80, 203, 255, 0.25)";
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isHeal ? "#66ff8d" : "#75d7ff";
  ctx.lineWidth = Math.max(2, size * 0.05);
  ctx.strokeRect(-size * 0.35, -size * 0.35, size * 0.7, size * 0.7);
  ctx.rotate(-powerup.spin);
  ctx.fillStyle = isHeal ? "#d7ffe0" : "#e4f8ff";
  if (isHeal) {
    ctx.fillRect(-size * 0.08, -size * 0.28, size * 0.16, size * 0.56);
    ctx.fillRect(-size * 0.28, -size * 0.08, size * 0.56, size * 0.16);
  } else {
    ctx.beginPath();
    ctx.moveTo(-size * 0.18, -size * 0.28);
    ctx.lineTo(size * 0.22, 0);
    ctx.lineTo(-size * 0.18, size * 0.28);
    ctx.lineTo(-size * 0.04, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function renderWeapon() {
  const gunX = screenWidth * 0.54;
  const gunY = screenHeight * 0.84 + player.recoil * 26;
  const gunScale = Math.max(0.75, Math.min(screenWidth, screenHeight) / 820);

  ctx.save();
  ctx.translate(gunX, gunY);
  ctx.scale(gunScale, gunScale);
  ctx.fillStyle = "#161817";
  ctx.fillRect(-70, -16, 230, 38);
  ctx.fillStyle = "#2f3432";
  ctx.fillRect(-110, 5, 120, 36);
  ctx.fillStyle = "#252927";
  ctx.fillRect(70, -7, 170, 18);
  ctx.fillStyle = "#111";
  ctx.fillRect(218, -11, 34, 26);
  ctx.fillStyle = "#6c5a33";
  for (let i = 0; i < 12; i += 1) {
    ctx.fillRect(-82 + i * 11, 44 + Math.sin(i) * 2, 7, 16);
  }
  ctx.fillStyle = "#4b3323";
  ctx.fillRect(-38, 20, 48, 80);
  ctx.fillStyle = "#80634a";
  ctx.fillRect(-135, 28, 64, 28);

  if (player.muzzleFlash > 0) {
    ctx.globalAlpha = player.muzzleFlash;
    ctx.fillStyle = "#fff2ad";
    ctx.beginPath();
    ctx.moveTo(250, 0);
    ctx.lineTo(330 + Math.random() * 45, -28);
    ctx.lineTo(304 + Math.random() * 35, 4);
    ctx.lineTo(334 + Math.random() * 40, 34);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function renderHud() {
  drawBar(22, screenHeight - 72, 220, 18, player.health / PLAYER_MAX_HEALTH, "#4cff78", "HEALTH");
  drawBar(22, screenHeight - 42, 220, 14, player.ammo / MAGAZINE_SIZE, "#ffdc75", "MAG");

  ctx.fillStyle = "#f3f0df";
  ctx.font = "bold 28px Arial";
  ctx.textAlign = "left";
  ctx.fillText(`${player.ammo}`, 258, screenHeight - 30);
  ctx.font = "14px Arial";
  ctx.fillText(`/ ${MAGAZINE_SIZE}`, 314, screenHeight - 31);

  ctx.textAlign = "right";
  ctx.font = "bold 19px Arial";
  ctx.fillStyle = "#ffdc75";
  ctx.fillText(`WAVE ${wave}`, screenWidth - 26, 36);
  ctx.fillStyle = "#f3f0df";
  ctx.fillText(`ZOMBIES ${zombies.length}`, screenWidth - 26, 62);
  ctx.fillText(`SCORE ${score}`, screenWidth - 26, 88);

  if (player.reloading) {
    const reloadPercent = 1 - player.reloadTimer / RELOAD_SECONDS;
    drawCenteredProgress(screenWidth / 2, screenHeight * 0.63, 220, reloadPercent, "RELOADING");
  }

  if (waveCooldown !== null && gameState === "running") {
    ctx.textAlign = "center";
    ctx.font = "bold 22px Arial";
    ctx.fillStyle = "#ffdc75";
    ctx.fillText(`NEXT WAVE IN ${Math.ceil(waveCooldown)}`, screenWidth / 2, 78);
  }

  if (player.speedBoostTimer > 0) {
    const percent = player.speedBoostTimer / SPEED_BOOST_SECONDS;
    drawCenteredProgress(screenWidth / 2, screenHeight - 44, 250, percent, "HASTE");
  }

  renderCrosshair();

  if (player.hurtFlash > 0) {
    ctx.fillStyle = `rgba(180, 0, 0, ${player.hurtFlash * 0.28})`;
    ctx.fillRect(0, 0, screenWidth, screenHeight);
  }
}

function drawBar(x, y, width, height, percent, color, label) {
  ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width * clamp(percent, 0, 1), height);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.strokeRect(x, y, width, height);
  ctx.fillStyle = "#d9d1bb";
  ctx.font = "11px Arial";
  ctx.textAlign = "left";
  ctx.fillText(label, x + 6, y - 4);
}

function drawCenteredProgress(x, y, width, percent, label) {
  ctx.fillStyle = "rgba(0, 0, 0, 0.54)";
  ctx.fillRect(x - width / 2, y, width, 12);
  ctx.fillStyle = "#ffdc75";
  ctx.fillRect(x - width / 2, y, width * clamp(percent, 0, 1), 12);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.strokeRect(x - width / 2, y, width, 12);
  ctx.fillStyle = "#f3f0df";
  ctx.font = "bold 12px Arial";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y - 7);
}

function renderCrosshair() {
  const x = screenWidth / 2;
  const y = screenHeight / 2;
  ctx.strokeStyle = player.reloading ? "#ff8f75" : "#f3f0df";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 18, y);
  ctx.lineTo(x - 7, y);
  ctx.moveTo(x + 7, y);
  ctx.lineTo(x + 18, y);
  ctx.moveTo(x, y - 18);
  ctx.lineTo(x, y - 7);
  ctx.moveTo(x, y + 7);
  ctx.lineTo(x, y + 18);
  ctx.stroke();
  ctx.fillStyle = "#f3f0df";
  ctx.fillRect(x - 1, y - 1, 2, 2);
}

function renderMinimap() {
  const scale = 4.3;
  const mapWidth = cityMap[0].length * scale;
  const mapHeight = cityMap.length * scale;
  const x = screenWidth - mapWidth - 24;
  const y = 112;

  ctx.save();
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
  ctx.fillRect(x - 8, y - 8, mapWidth + 16, mapHeight + 16);

  for (let row = 0; row < cityMap.length; row += 1) {
    for (let column = 0; column < cityMap[row].length; column += 1) {
      const tile = cityMap[row][column];
      if (SOLID_TILES.has(tile)) {
        ctx.fillStyle = tile === "#" ? "#4c5551" : "#72553a";
      } else {
        ctx.fillStyle = "#171b19";
      }
      ctx.fillRect(x + column * scale, y + row * scale, scale, scale);
    }
  }

  for (const powerup of powerups) {
    ctx.fillStyle = powerup.type === "heal" ? "#66ff8d" : "#75d7ff";
    ctx.fillRect(x + powerup.x * scale - 1.5, y + powerup.y * scale - 1.5, 3, 3);
  }

  for (const zombie of zombies) {
    ctx.fillStyle = "#ff5d5d";
    ctx.fillRect(x + zombie.x * scale - 1.7, y + zombie.y * scale - 1.7, 3.4, 3.4);
  }

  ctx.fillStyle = "#ffdc75";
  ctx.beginPath();
  ctx.arc(x + player.x * scale, y + player.y * scale, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffdc75";
  ctx.beginPath();
  ctx.moveTo(x + player.x * scale, y + player.y * scale);
  ctx.lineTo(
    x + (player.x + Math.cos(player.angle) * 1.8) * scale,
    y + (player.y + Math.sin(player.angle) * 1.8) * scale
  );
  ctx.stroke();
  ctx.restore();
}

function renderFloatingTexts() {
  ctx.save();
  ctx.textAlign = "center";
  for (const text of floatingTexts) {
    ctx.globalAlpha = text.life / text.maxLife;
    ctx.fillStyle = text.color;
    ctx.font = "bold 24px Arial";
    ctx.fillText(text.value, text.x, text.y);
  }
  ctx.restore();
}

function renderOverlay() {
  ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
  ctx.fillRect(0, 0, screenWidth, screenHeight);

  ctx.textAlign = "center";
  ctx.fillStyle = "#ffdc75";
  ctx.font = "bold 54px Arial";
  ctx.fillText("DEAD GRID", screenWidth / 2, screenHeight * 0.31);

  ctx.fillStyle = "#f3f0df";
  ctx.font = "20px Arial";
  const message = gameState === "gameOver"
    ? `Overrun on wave ${wave}. Score ${score}.`
    : "Survive zombie waves in a ruined city.";
  ctx.fillText(message, screenWidth / 2, screenHeight * 0.4);

  ctx.font = "16px Arial";
  ctx.fillStyle = "#d9d1bb";
  ctx.fillText("Machine gun: 96-round magazine, automatic reload when empty, R to reload early.", screenWidth / 2, screenHeight * 0.47);
  ctx.fillText("Green pickups heal to full. Blue pickups trigger haste for faster movement and firing.", screenWidth / 2, screenHeight * 0.51);
  ctx.fillText("Click or press Enter to start. WASD moves, mouse aims, hold click or Space fires.", screenWidth / 2, screenHeight * 0.58);
}

function updateFloatingTexts(deltaSeconds) {
  for (const text of floatingTexts) {
    text.life -= deltaSeconds;
    text.y -= deltaSeconds * 28;
  }
  floatingTexts = floatingTexts.filter((text) => text.life > 0);
}

function addFloatingText(value, x, y, color) {
  floatingTexts.push({
    value,
    x,
    y,
    color,
    life: 1.25,
    maxLife: 1.25
  });
}

function distanceToPlayer(entity) {
  return Math.hypot(entity.x - player.x, entity.y - player.y);
}

function normalizeAngle(angle) {
  let normalized = angle;
  while (normalized > Math.PI) {
    normalized -= Math.PI * 2;
  }
  while (normalized < -Math.PI) {
    normalized += Math.PI * 2;
  }
  return normalized;
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function buildCityMap() {
  const width = 31;
  const height = 31;
  const map = Array.from({ length: height }, () => Array.from({ length: width }, () => "."));

  setRect(map, 0, 0, width, 1, "#");
  setRect(map, 0, height - 1, width, 1, "#");
  setRect(map, 0, 0, 1, height, "#");
  setRect(map, width - 1, 0, 1, height, "#");

  setRect(map, 2, 2, 5, 4, "#");
  setRect(map, 10, 2, 5, 5, "#");
  setRect(map, 19, 2, 8, 4, "#");
  setRect(map, 3, 8, 4, 6, "#");
  setRect(map, 10, 10, 4, 5, "#");
  setRect(map, 18, 9, 5, 6, "#");
  setRect(map, 25, 10, 3, 7, "#");
  setRect(map, 2, 18, 6, 5, "#");
  setRect(map, 11, 20, 6, 4, "#");
  setRect(map, 21, 19, 6, 5, "#");
  setRect(map, 4, 26, 6, 3, "#");
  setRect(map, 18, 26, 8, 3, "#");

  setRect(map, 14, 8, 2, 1, "W");
  setRect(map, 23, 7, 1, 2, "W");
  setRect(map, 8, 16, 2, 1, "W");
  setRect(map, 17, 17, 1, 2, "W");
  setRect(map, 12, 27, 2, 1, "W");

  setRect(map, 8, 4, 1, 2, "B");
  setRect(map, 15, 13, 2, 1, "B");
  setRect(map, 23, 16, 2, 1, "B");
  setRect(map, 8, 24, 1, 2, "B");
  setRect(map, 27, 24, 1, 2, "B");

  map[24][15] = ".";
  map[24][16] = ".";
  map[23][15] = ".";
  return map;
}

function setRect(map, x, y, width, height, tile) {
  for (let row = y; row < y + height; row += 1) {
    for (let column = x; column < x + width; column += 1) {
      if (row >= 0 && row < map.length && column >= 0 && column < map[row].length) {
        map[row][column] = tile;
      }
    }
  }
}