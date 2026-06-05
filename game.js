const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const startButton = document.querySelector("#startButton");
const resetButton = document.querySelector("#resetButton");
const scoreboard = document.querySelector("#scoreboard");
const statusText = document.querySelector("#status");
const playerSetup = document.querySelector("#playerSetup");
const currentScoreText = document.querySelector("#currentScore");
const bestScoreText = document.querySelector("#bestScore");
const championInitialsText = document.querySelector("#championInitials");
const championScoreText = document.querySelector("#championScore");
const recordEntry = document.querySelector("#recordEntry");
const recordForm = document.querySelector("#recordForm");
const recordSummary = document.querySelector("#recordSummary");
const initialsInput = document.querySelector("#initialsInput");
const skipRecordButton = document.querySelector("#skipRecordButton");

const size = canvas.width;
const wall = 34;
const arena = {
  min: wall,
  max: size - wall,
};

const players = [
  {
    id: "top",
    name: "Top",
    color: "#4cc9f0",
    axis: "x",
    side: "top",
    negativeWall: true,
    keys: ["a", "d"],
    controlLabel: "A / D",
    claimed: false,
  },
  {
    id: "right",
    name: "Right",
    color: "#ff6b8a",
    axis: "y",
    side: "right",
    negativeWall: false,
    keys: ["Numpad5", "Numpad2"],
    controlLabel: "Numpad 5 / 2",
    claimed: false,
  },
  {
    id: "bottom",
    name: "Bottom",
    color: "#b5e853",
    axis: "x",
    side: "bottom",
    negativeWall: false,
    keys: ["ArrowLeft", "ArrowRight"],
    controlLabel: "Left / Right",
    claimed: false,
  },
  {
    id: "left",
    name: "Left",
    color: "#ffd166",
    axis: "y",
    side: "left",
    negativeWall: true,
    keys: ["i", "k"],
    controlLabel: "I / K",
    claimed: false,
  },
];

const keysDown = new Set();
const activeTouches = new Map();
const paddleLength = 170;
const growPaddleScale = 1.35;
const growDuration = 10;
const growFlashDuration = 3;
const shrinkPaddleScale = 0.68;
const shrinkDuration = 8;
const paddleDepth = 18;
const paddleSpeed = 520;
const aiPaddleSpeed = paddleSpeed * 0.95;
const ballRadius = 12;
const hitSpeedBoost = 1.018;
const maxBalls = 5;
const powerUpRadius = 15;
const powerUpSpeed = 170;
const powerUpSpawnDelay = {
  min: 7,
  max: 13,
};

let running = false;
let lastTime = 0;
let winner = null;
let matchStarted = false;
let balls = [];
let powerUp = null;
let powerUpTimer = 0;
let music = null;
let currentScore = 0;
let champion = loadChampion();

const ball = createBall(size / 2, size / 2, 280, -230);

function createBall(x, y, vx, vy, spin = 0) {
  return {
    x,
    y,
    vx,
    vy,
    spin,
    lastHitSide: null,
    lastHitAt: 0,
    cornerTrapHits: 0,
  };
}

function resetPlayers() {
  for (const player of players) {
    player.alive = true;
    player.position = size / 2;
    player.velocity = 0;
    player.touchTarget = null;
    player.paddleScale = 1;
    player.growTimer = 0;
    player.shrinkTimer = 0;
    player.controlledBy = player.claimed ? "human" : "ai";
  }
}

function resetBall() {
  const launchBall = createLaunchBall();
  ball.x = launchBall.x;
  ball.y = launchBall.y;
  ball.vx = launchBall.vx;
  ball.vy = launchBall.vy;
  ball.spin = launchBall.spin;
  ball.lastHitSide = launchBall.lastHitSide;
  ball.lastHitAt = launchBall.lastHitAt;
  ball.cornerTrapHits = launchBall.cornerTrapHits;
  balls = [ball];
  powerUp = null;
  powerUpTimer = getNextPowerUpDelay();
}

function createLaunchBall() {
  const angle = Math.random() * Math.PI * 2;
  const minComponent = 0.35;
  const launchBall = createBall(size / 2, size / 2, Math.cos(angle) * 310, Math.sin(angle) * 310);

  if (Math.abs(Math.cos(angle)) < minComponent) {
    launchBall.vx = Math.sign(launchBall.vx || 1) * 170;
  }

  if (Math.abs(Math.sin(angle)) < minComponent) {
    launchBall.vy = Math.sign(launchBall.vy || 1) * 170;
  }

  normalizeBallSpeed(launchBall, 310);
  return launchBall;
}

function resetMatch() {
  running = false;
  winner = null;
  matchStarted = false;
  stopMusic(true);
  currentScore = 0;
  activeTouches.clear();
  hideRecordEntry();
  resetPlayers();
  resetBall();
  statusText.textContent = "Claim a side or let AI fill it.";
  startButton.textContent = "Start Round";
  renderScoreboard();
  renderRallyScore();
  renderPlayerSetup();
  draw();
}

function startRound() {
  if (winner) {
    resetMatch();
  }

  if (!matchStarted) {
    matchStarted = true;
    for (const player of players) {
      player.controlledBy = player.claimed ? "human" : "ai";
    }
    renderScoreboard();
    renderPlayerSetup();
  }

  running = true;
  lastTime = performance.now();
  statusText.textContent = "Keep the ball away from your wall.";
  startButton.textContent = "Pause";
  startMusic();
  requestAnimationFrame(loop);
}

function pauseRound() {
  running = false;
  startButton.textContent = "Resume";
  statusText.textContent = "Paused.";
  stopMusic();
}

function renderScoreboard() {
  scoreboard.innerHTML = players
    .map(
      (player) => `
        <div class="score ${player.alive ? "" : "out"}" style="border-color: ${player.color}">
          <strong>${player.name}</strong>
          <span>${getScoreLabel(player)}</span>
        </div>
      `,
    )
    .join("");
}

function renderPlayerSetup() {
  playerSetup.innerHTML = players
    .map(
      (player) => `
        <div class="claim" style="border-color: ${player.color}">
          <div>
            <strong>${player.name}</strong>
            <span>${player.claimed ? player.controlLabel : "AI opponent"}</span>
          </div>
          <button
            class="${player.claimed ? "claimed" : ""}"
            data-player="${player.id}"
            type="button"
            ${matchStarted ? "disabled" : ""}
          >
            ${player.claimed ? "Claimed" : "Claim"}
          </button>
        </div>
      `,
    )
    .join("");
}

function getScoreLabel(player) {
  if (!player.alive) {
    return "Out";
  }

  return player.controlledBy === "human" ? "Human" : "AI";
}

function loop(now) {
  if (!running) {
    return;
  }

  const dt = Math.min((now - lastTime) / 1000, 0.025);
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

function update(dt) {
  updatePlayerPowerUps(dt);
  movePaddles(dt);

  for (const activeBall of balls) {
    applySpin(activeBall, dt);

    activeBall.x += activeBall.vx * dt;
    activeBall.y += activeBall.vy * dt;

    handlePaddleCollision(activeBall);
    handleWallMisses(activeBall);
    handleDeadWalls(activeBall);
  }

  updatePowerUp(dt);
}

function updatePlayerPowerUps(dt) {
  for (const player of players) {
    player.growTimer = Math.max(0, player.growTimer - dt);
    player.shrinkTimer = Math.max(0, player.shrinkTimer - dt);

    if (player.growTimer <= 0 && player.shrinkTimer <= 0) {
      player.paddleScale = 1;
    }
  }
}

function updatePowerUp(dt) {
  if (!matchStarted || winner) {
    return;
  }

  if (!powerUp) {
    powerUpTimer -= dt;

    if (powerUpTimer <= 0) {
      spawnPowerUp();
    }

    return;
  }

  powerUp.x += powerUp.vx * dt;
  powerUp.y += powerUp.vy * dt;

  if (powerUp.x - powerUpRadius <= arena.min || powerUp.x + powerUpRadius >= arena.max) {
    powerUp.x = clamp(powerUp.x, arena.min + powerUpRadius, arena.max - powerUpRadius);
    powerUp.vx *= -1;
  }

  if (powerUp.y - powerUpRadius <= arena.min || powerUp.y + powerUpRadius >= arena.max) {
    powerUp.y = clamp(powerUp.y, arena.min + powerUpRadius, arena.max - powerUpRadius);
    powerUp.vy *= -1;
  }

  const collectingPlayer = players.find(
    (player) => player.alive && isPowerUpTouchingPaddle(player),
  );

  if (collectingPlayer) {
    activatePowerUp(collectingPlayer);
  }
}

function spawnPowerUp() {
  const angle = Math.random() * Math.PI * 2;
  const type = getRandomPowerUpType();

  powerUp = {
    type,
    x: randomBetween(arena.min + 140, arena.max - 140),
    y: randomBetween(arena.min + 140, arena.max - 140),
    vx: Math.cos(angle) * powerUpSpeed,
    vy: Math.sin(angle) * powerUpSpeed,
    age: 0,
  };
}

function activatePowerUp(player) {
  if (powerUp.type === "multiball") {
    activateMultiball(player);
  } else if (powerUp.type === "grow") {
    activateGrowPaddle(player);
  } else if (powerUp.type === "shrink") {
    activateShrinkPaddle(player);
  }

  powerUp = null;
  powerUpTimer = getNextPowerUpDelay();
}

function activateMultiball(player) {
  const roomForBalls = maxBalls - balls.length;
  const additions = Math.min(1, roomForBalls);

  for (let index = 0; index < additions; index += 1) {
    balls.push(createLaunchBall());
  }

  statusText.textContent = `${player.name} triggered multiball.`;
}

function activateGrowPaddle(player) {
  player.paddleScale = growPaddleScale;
  player.growTimer = growDuration;
  player.shrinkTimer = 0;
  statusText.textContent = `${player.name} grew their paddle.`;
}

function activateShrinkPaddle(player) {
  player.paddleScale = shrinkPaddleScale;
  player.shrinkTimer = shrinkDuration;
  player.growTimer = 0;
  statusText.textContent = `${player.name} shrank their paddle.`;
}

function isPowerUpTouchingPaddle(player) {
  const length = getPaddleLength(player);

  if (player.side === "top") {
    return (
      powerUp.y - powerUpRadius <= arena.min + paddleDepth &&
      powerUp.x >= player.position - length / 2 - powerUpRadius &&
      powerUp.x <= player.position + length / 2 + powerUpRadius
    );
  }

  if (player.side === "bottom") {
    return (
      powerUp.y + powerUpRadius >= arena.max - paddleDepth &&
      powerUp.x >= player.position - length / 2 - powerUpRadius &&
      powerUp.x <= player.position + length / 2 + powerUpRadius
    );
  }

  if (player.side === "left") {
    return (
      powerUp.x - powerUpRadius <= arena.min + paddleDepth &&
      powerUp.y >= player.position - length / 2 - powerUpRadius &&
      powerUp.y <= player.position + length / 2 + powerUpRadius
    );
  }

  return (
    powerUp.x + powerUpRadius >= arena.max - paddleDepth &&
    powerUp.y >= player.position - length / 2 - powerUpRadius &&
    powerUp.y <= player.position + length / 2 + powerUpRadius
  );
}

function getNextPowerUpDelay() {
  return randomBetween(powerUpSpawnDelay.min, powerUpSpawnDelay.max);
}

function getRandomPowerUpType() {
  const roll = Math.random();

  if (roll < 0.45) {
    return "multiball";
  }

  if (roll < 0.75) {
    return "grow";
  }

  return "shrink";
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function movePaddles(dt) {
  for (const player of players) {
    if (!player.alive) {
      player.velocity = 0;
      continue;
    }

    const direction = player.controlledBy === "ai" ? getAiDirection(player) : getHumanDirection(player);
    const previousPosition = player.position;
    const speed = player.controlledBy === "ai" ? aiPaddleSpeed : paddleSpeed;
    const length = getPaddleLength(player);
    player.position += direction * speed * dt;
    player.position = clamp(
      player.position,
      arena.min + length / 2,
      arena.max - length / 2,
    );
    player.velocity = (player.position - previousPosition) / dt;
  }
}

function getHumanDirection(player) {
  if (player.touchTarget !== null) {
    const distance = player.touchTarget - player.position;

    if (Math.abs(distance) < 8) {
      return 0;
    }

    return Math.sign(distance);
  }

  const [backKey, forwardKey] = player.keys;
  return Number(keysDown.has(forwardKey)) - Number(keysDown.has(backKey));
}

function getAiDirection(player) {
  const target = getAiTarget(player);
  const distance = target - player.position;

  if (Math.abs(distance) < 10) {
    return 0;
  }

  return Math.sign(distance);
}

function getAiTarget(player) {
  const targetBall = getBestBallForAi(player);

  if (!targetBall || !isBallHeadingToward(player, targetBall)) {
    return size / 2;
  }

  const target =
    player.axis === "x" ? predictXAtSide(player, targetBall) : predictYAtSide(player, targetBall);
  const wobble = Math.sin((targetBall.x + targetBall.y + performance.now() * 0.12) / 41) * 18;
  const length = getPaddleLength(player);
  return clamp(target + wobble, arena.min + length / 2, arena.max - length / 2);
}

function getBestBallForAi(player) {
  const incomingBalls = balls.filter((activeBall) => isBallHeadingToward(player, activeBall));

  if (incomingBalls.length === 0) {
    return balls[0];
  }

  return incomingBalls.reduce((closest, activeBall) =>
    getTimeToPlayerSide(player, activeBall) < getTimeToPlayerSide(player, closest) ? activeBall : closest,
  );
}

function getTimeToPlayerSide(player, activeBall) {
  if (player.side === "top" || player.side === "bottom") {
    const sideY = player.side === "top" ? arena.min + paddleDepth : arena.max - paddleDepth;
    return Math.abs((sideY - activeBall.y) / (activeBall.vy || 1));
  }

  const sideX = player.side === "left" ? arena.min + paddleDepth : arena.max - paddleDepth;
  return Math.abs((sideX - activeBall.x) / (activeBall.vx || 1));
}

function isBallHeadingToward(player, activeBall) {
  if (player.side === "top") {
    return activeBall.vy < 0;
  }

  if (player.side === "bottom") {
    return activeBall.vy > 0;
  }

  if (player.side === "left") {
    return activeBall.vx < 0;
  }

  return activeBall.vx > 0;
}

function predictXAtSide(player, activeBall) {
  const sideY = player.side === "top" ? arena.min + paddleDepth : arena.max - paddleDepth;
  const time = Math.abs((sideY - activeBall.y) / (activeBall.vy || 1));
  return reflectIntoArena(activeBall.x + activeBall.vx * time);
}

function predictYAtSide(player, activeBall) {
  const sideX = player.side === "left" ? arena.min + paddleDepth : arena.max - paddleDepth;
  const time = Math.abs((sideX - activeBall.x) / (activeBall.vx || 1));
  return reflectIntoArena(activeBall.y + activeBall.vy * time);
}

function reflectIntoArena(value) {
  const min = arena.min + paddleLength / 2;
  const max = arena.max - paddleLength / 2;
  const span = max - min;
  let offset = (value - min) % (span * 2);

  if (offset < 0) {
    offset += span * 2;
  }

  return offset <= span ? min + offset : max - (offset - span);
}

function applySpin(activeBall, dt) {
  if (Math.abs(activeBall.spin) < 0.01) {
    activeBall.spin = 0;
    return;
  }

  const speed = Math.hypot(activeBall.vx, activeBall.vy) || 1;
  const curveForce = activeBall.spin * 720;
  const perpendicularX = -activeBall.vy / speed;
  const perpendicularY = activeBall.vx / speed;

  activeBall.vx += perpendicularX * curveForce * dt;
  activeBall.vy += perpendicularY * curveForce * dt;
  normalizeBallSpeed(activeBall, speed);
  activeBall.spin *= Math.pow(0.18, dt);
}

function handlePaddleCollision(activeBall) {
  for (const player of players) {
    if (!player.alive || !isBallAtPlayerSide(player, activeBall)) {
      continue;
    }

    const ballPosition = player.axis === "x" ? activeBall.x : activeBall.y;
    const distanceFromPaddle = Math.abs(ballPosition - player.position);
    const length = getPaddleLength(player);

    if (distanceFromPaddle > length / 2 + ballRadius) {
      continue;
    }

    const hitOffset = clamp((ballPosition - player.position) / (length / 2), -1, 1);
    const speed = Math.min((Math.hypot(activeBall.vx, activeBall.vy) + 18) * hitSpeedBoost, 690);
    const paddleVelocity = clamp(player.velocity / paddleSpeed, -1, 1);

    if (player.side === "top") {
      activeBall.y = arena.min + paddleDepth + ballRadius;
      activeBall.vy = Math.abs(activeBall.vy);
      activeBall.vx = (hitOffset * 0.62 + paddleVelocity * 0.38) * speed;
    } else if (player.side === "bottom") {
      activeBall.y = arena.max - paddleDepth - ballRadius;
      activeBall.vy = -Math.abs(activeBall.vy);
      activeBall.vx = (hitOffset * 0.62 + paddleVelocity * 0.38) * speed;
    } else if (player.side === "left") {
      activeBall.x = arena.min + paddleDepth + ballRadius;
      activeBall.vx = Math.abs(activeBall.vx);
      activeBall.vy = (hitOffset * 0.62 + paddleVelocity * 0.38) * speed;
    } else {
      activeBall.x = arena.max - paddleDepth - ballRadius;
      activeBall.vx = -Math.abs(activeBall.vx);
      activeBall.vy = (hitOffset * 0.62 + paddleVelocity * 0.38) * speed;
    }

    activeBall.spin = clamp(activeBall.spin + paddleVelocity * 1.15, -1.8, 1.8);
    normalizeBallSpeed(activeBall, speed);
    handlePostPaddleHit(activeBall, player);
    return;
  }
}

function handlePostPaddleHit(activeBall, player) {
  const now = performance.now() / 1000;
  const rapidHit = now - activeBall.lastHitAt < 0.18;
  const adjacentHit = activeBall.lastHitSide && isAdjacentSide(activeBall.lastHitSide, player.side);
  const cornerHit = isBallNearCorner(activeBall);

  if (rapidHit && adjacentHit && cornerHit) {
    activeBall.cornerTrapHits += 1;
  } else {
    activeBall.cornerTrapHits = 0;
  }

  activeBall.lastHitSide = player.side;
  activeBall.lastHitAt = now;

  if (activeBall.cornerTrapHits >= 4) {
    relaunchBallFromCenter(activeBall);
    statusText.textContent = "Corner stall cleared.";
    return;
  }

  addRallyPoint();
}

function isAdjacentSide(firstSide, secondSide) {
  if (firstSide === secondSide) {
    return false;
  }

  const horizontal = ["top", "bottom"].includes(firstSide);
  const otherHorizontal = ["top", "bottom"].includes(secondSide);
  return horizontal !== otherHorizontal;
}

function isBallNearCorner(activeBall) {
  const cornerRange = paddleLength * 0.45;
  const nearLeft = activeBall.x <= arena.min + cornerRange;
  const nearRight = activeBall.x >= arena.max - cornerRange;
  const nearTop = activeBall.y <= arena.min + cornerRange;
  const nearBottom = activeBall.y >= arena.max - cornerRange;
  return (nearLeft || nearRight) && (nearTop || nearBottom);
}

function relaunchBallFromCenter(activeBall) {
  const speed = Math.min(Math.max(Math.hypot(activeBall.vx, activeBall.vy), 360), 620);
  const launchBall = createLaunchBall();

  activeBall.x = launchBall.x;
  activeBall.y = launchBall.y;
  activeBall.vx = launchBall.vx;
  activeBall.vy = launchBall.vy;
  activeBall.spin = 0;
  activeBall.lastHitSide = null;
  activeBall.lastHitAt = performance.now() / 1000;
  activeBall.cornerTrapHits = 0;
  normalizeBallSpeed(activeBall, speed);
}

function addRallyPoint() {
  currentScore += 1;
  renderRallyScore();
}

function renderRallyScore() {
  currentScoreText.textContent = currentScore;
  bestScoreText.textContent = champion.score;
  championInitialsText.textContent = champion.initials;
  championScoreText.textContent = champion.score;
}

function getPaddleLength(player) {
  return paddleLength * (player.paddleScale || 1);
}

function isBallAtPlayerSide(player, activeBall) {
  if (player.side === "top") {
    return activeBall.y - ballRadius <= arena.min + paddleDepth && activeBall.vy < 0;
  }

  if (player.side === "bottom") {
    return activeBall.y + ballRadius >= arena.max - paddleDepth && activeBall.vy > 0;
  }

  if (player.side === "left") {
    return activeBall.x - ballRadius <= arena.min + paddleDepth && activeBall.vx < 0;
  }

  return activeBall.x + ballRadius >= arena.max - paddleDepth && activeBall.vx > 0;
}

function normalizeBallSpeed(activeBall, speed) {
  const current = Math.hypot(activeBall.vx, activeBall.vy) || 1;
  activeBall.vx = (activeBall.vx / current) * speed;
  activeBall.vy = (activeBall.vy / current) * speed;
}

function handleWallMisses(activeBall) {
  const misses = [
    { player: players[0], hit: activeBall.y - ballRadius <= arena.min && activeBall.vy < 0 },
    { player: players[1], hit: activeBall.x + ballRadius >= arena.max && activeBall.vx > 0 },
    { player: players[2], hit: activeBall.y + ballRadius >= arena.max && activeBall.vy > 0 },
    { player: players[3], hit: activeBall.x - ballRadius <= arena.min && activeBall.vx < 0 },
  ];

  for (const miss of misses) {
    if (!miss.hit || !miss.player.alive) {
      continue;
    }

    miss.player.alive = false;
    renderScoreboard();
    statusText.textContent = `${miss.player.name} is out.`;
    bounceBackFromMiss(miss.player, activeBall);
    checkWinner();
  }
}

function bounceBackFromMiss(player, activeBall) {
  const speed = Math.max(Math.hypot(activeBall.vx, activeBall.vy), 330);
  activeBall.x = clamp(activeBall.x, arena.min + ballRadius, arena.max - ballRadius);
  activeBall.y = clamp(activeBall.y, arena.min + ballRadius, arena.max - ballRadius);

  if (player.side === "top") {
    activeBall.vy = Math.abs(activeBall.vy || speed);
  } else if (player.side === "bottom") {
    activeBall.vy = -Math.abs(activeBall.vy || speed);
  } else if (player.side === "left") {
    activeBall.vx = Math.abs(activeBall.vx || speed);
  } else {
    activeBall.vx = -Math.abs(activeBall.vx || speed);
  }

  normalizeBallSpeed(activeBall, speed);
}

function handleDeadWalls(activeBall) {
  const [top, right, bottom, left] = players;

  if (!left.alive && activeBall.x - ballRadius <= arena.min && activeBall.vx < 0) {
    activeBall.x = arena.min + ballRadius;
    activeBall.vx = Math.abs(activeBall.vx);
  }

  if (!right.alive && activeBall.x + ballRadius >= arena.max && activeBall.vx > 0) {
    activeBall.x = arena.max - ballRadius;
    activeBall.vx = -Math.abs(activeBall.vx);
  }

  if (!top.alive && activeBall.y - ballRadius <= arena.min && activeBall.vy < 0) {
    activeBall.y = arena.min + ballRadius;
    activeBall.vy = Math.abs(activeBall.vy);
  }

  if (!bottom.alive && activeBall.y + ballRadius >= arena.max && activeBall.vy > 0) {
    activeBall.y = arena.max - ballRadius;
    activeBall.vy = -Math.abs(activeBall.vy);
  }
}

function checkWinner() {
  const alive = players.filter((player) => player.alive);

  if (alive.length === 1) {
    winner = alive[0];
    running = false;
    startButton.textContent = "New Match";
    statusText.textContent = `${winner.name} wins.`;
    stopMusic(true);
    offerChampionEntry();
  }
}

function offerChampionEntry() {
  if (currentScore <= champion.score || winner?.controlledBy !== "human") {
    return;
  }

  recordSummary.textContent = `Score ${currentScore}. Enter champion initials.`;
  initialsInput.value = "";
  recordEntry.classList.remove("hidden");
  initialsInput.focus();
}

function saveChampion(initials) {
  champion = {
    initials: sanitizeInitials(initials),
    score: currentScore,
  };
  localStorage.setItem("fourPlayerPongChampion", JSON.stringify(champion));
  localStorage.setItem("fourPlayerPongBestScore", String(champion.score));
  renderRallyScore();
  hideRecordEntry();
  statusText.textContent = `${champion.initials} takes the high score.`;
}

function hideRecordEntry() {
  recordEntry.classList.add("hidden");
}

function sanitizeInitials(value) {
  const initials = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
  return initials || "???";
}

function loadChampion() {
  const savedChampion = localStorage.getItem("fourPlayerPongChampion");

  if (savedChampion) {
    try {
      const parsed = JSON.parse(savedChampion);
      const score = Number(parsed.score) || 0;
      return {
        initials: sanitizeInitials(String(parsed.initials || "---")),
        score,
      };
    } catch {
      localStorage.removeItem("fourPlayerPongChampion");
    }
  }

  const legacyScore = Number(localStorage.getItem("fourPlayerPongBestScore") || 0);
  return {
    initials: legacyScore > 0 ? "---" : "---",
    score: legacyScore,
  };
}

function draw() {
  ctx.clearRect(0, 0, size, size);
  drawArena();
  drawPaddles();
  drawPowerUp();
  drawBalls();
}

function drawArena() {
  ctx.fillStyle = "#0e100e";
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "#272c25";
  ctx.lineWidth = 2;
  ctx.strokeRect(arena.min, arena.min, arena.max - arena.min, arena.max - arena.min);

  ctx.setLineDash([12, 14]);
  ctx.strokeStyle = "#30362e";
  ctx.beginPath();
  ctx.moveTo(size / 2, arena.min);
  ctx.lineTo(size / 2, arena.max);
  ctx.moveTo(arena.min, size / 2);
  ctx.lineTo(arena.max, size / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const player of players) {
    ctx.strokeStyle = player.alive ? player.color : "#3a3d36";
    ctx.lineWidth = 8;
    ctx.beginPath();

    if (player.side === "top") {
      ctx.moveTo(arena.min, arena.min);
      ctx.lineTo(arena.max, arena.min);
    } else if (player.side === "right") {
      ctx.moveTo(arena.max, arena.min);
      ctx.lineTo(arena.max, arena.max);
    } else if (player.side === "bottom") {
      ctx.moveTo(arena.max, arena.max);
      ctx.lineTo(arena.min, arena.max);
    } else {
      ctx.moveTo(arena.min, arena.max);
      ctx.lineTo(arena.min, arena.min);
    }

    ctx.stroke();
  }
}

function drawPaddles() {
  for (const player of players) {
    if (!player.alive) {
      continue;
    }

    ctx.fillStyle = player.color;
    const length = getPaddleLength(player);
    const isGrowFlashing =
      player.growTimer > 0 &&
      player.growTimer <= growFlashDuration &&
      Math.floor(performance.now() / 140) % 2 === 0;

    if (isGrowFlashing) {
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = player.color;
      ctx.shadowBlur = 18;
    }

    if (player.side === "top") {
      ctx.fillRect(player.position - length / 2, arena.min, length, paddleDepth);
    } else if (player.side === "bottom") {
      ctx.fillRect(player.position - length / 2, arena.max - paddleDepth, length, paddleDepth);
    } else if (player.side === "left") {
      ctx.fillRect(arena.min, player.position - length / 2, paddleDepth, length);
    } else {
      ctx.fillRect(arena.max - paddleDepth, player.position - length / 2, paddleDepth, length);
    }

    ctx.shadowBlur = 0;
  }
}

function drawPowerUp() {
  if (!powerUp) {
    return;
  }

  const style = getPowerUpStyle(powerUp.type);

  ctx.save();
  ctx.translate(powerUp.x, powerUp.y);
  ctx.rotate(performance.now() / 420);
  ctx.fillStyle = style.fill;
  ctx.strokeStyle = "#101813";
  ctx.lineWidth = 3;
  ctx.shadowColor = style.fill;
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.moveTo(0, -powerUpRadius);
  ctx.lineTo(powerUpRadius, 0);
  ctx.lineTo(0, powerUpRadius);
  ctx.lineTo(-powerUpRadius, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.shadowBlur = 0;
  drawPowerUpLabel();
}

function drawPowerUpLabel() {
  const style = getPowerUpStyle(powerUp.type);

  ctx.fillStyle = "#101813";
  ctx.font = "700 17px Inter, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(style.label, powerUp.x, powerUp.y + 1);
}

function getPowerUpStyle(type) {
  if (type === "multiball") {
    return { fill: "#9bffcb", label: "M" };
  }

  if (type === "grow") {
    return { fill: "#8fd3ff", label: "G" };
  }

  return { fill: "#ff4b5f", label: "S" };
}

function drawBalls() {
  for (const activeBall of balls) {
    drawBall(activeBall);
  }
}

function drawBall(activeBall) {
  ctx.fillStyle = "#f2f0e8";
  ctx.shadowColor = "#f2f0e8";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(activeBall.x, activeBall.y, ballRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getTouchPlayer(event) {
  if (event.pointerType === "mouse" && event.button !== 0) {
    return null;
  }

  const point = getCanvasPoint(event);
  const humanPlayers = players.filter(
    (player) => player.alive && player.controlledBy === "human",
  );

  if (humanPlayers.length === 0) {
    return null;
  }

  return humanPlayers.reduce((closest, player) =>
    getDistanceToSide(point, player.side) < getDistanceToSide(point, closest.side) ? player : closest,
  );
}

function updateTouchTarget(player, event) {
  const point = getCanvasPoint(event);
  const length = getPaddleLength(player);
  const target = player.axis === "x" ? point.x : point.y;

  player.touchTarget = clamp(target, arena.min + length / 2, arena.max - length / 2);
}

function releaseTouch(pointerId) {
  const playerId = activeTouches.get(pointerId);

  if (!playerId) {
    return;
  }

  const player = players.find((candidate) => candidate.id === playerId);

  if (player) {
    player.touchTarget = null;
  }

  activeTouches.delete(pointerId);
}

function getCanvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY,
  };
}

function getDistanceToSide(point, side) {
  if (side === "top") {
    return point.y;
  }

  if (side === "bottom") {
    return size - point.y;
  }

  if (side === "left") {
    return point.x;
  }

  return size - point.x;
}

window.addEventListener("keydown", (event) => {
  if (event.target === initialsInput) {
    return;
  }

  const key = getControlKey(event);
  keysDown.add(key);

  if (key === "Space") {
    event.preventDefault();
    running ? pauseRound() : startRound();
  }

  if (key.startsWith("Arrow")) {
    event.preventDefault();
  }
});

window.addEventListener("keyup", (event) => {
  keysDown.delete(getControlKey(event));
});

canvas.addEventListener("pointerdown", (event) => {
  const player = getTouchPlayer(event);

  if (!player) {
    return;
  }

  event.preventDefault();
  canvas.setPointerCapture(event.pointerId);
  activeTouches.set(event.pointerId, player.id);
  updateTouchTarget(player, event);
});

canvas.addEventListener("pointermove", (event) => {
  const playerId = activeTouches.get(event.pointerId);

  if (!playerId) {
    return;
  }

  const player = players.find((candidate) => candidate.id === playerId);

  if (!player || !player.alive || player.controlledBy !== "human") {
    releaseTouch(event.pointerId);
    return;
  }

  event.preventDefault();
  updateTouchTarget(player, event);
});

canvas.addEventListener("pointerup", (event) => {
  releaseTouch(event.pointerId);
});

canvas.addEventListener("pointercancel", (event) => {
  releaseTouch(event.pointerId);
});

canvas.addEventListener("lostpointercapture", (event) => {
  releaseTouch(event.pointerId);
});

startButton.addEventListener("click", () => {
  running ? pauseRound() : startRound();
});

resetButton.addEventListener("click", resetMatch);

recordForm.addEventListener("submit", (event) => {
  event.preventDefault();
  saveChampion(initialsInput.value);
});

initialsInput.addEventListener("input", () => {
  initialsInput.value = initialsInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
});

skipRecordButton.addEventListener("click", hideRecordEntry);

playerSetup.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-player]");

  if (!button || matchStarted) {
    return;
  }

  const player = players.find((candidate) => candidate.id === button.dataset.player);

  if (!player) {
    return;
  }

  player.claimed = !player.claimed;
  player.controlledBy = player.claimed ? "human" : "ai";
  statusText.textContent = player.claimed
    ? `${player.name} claimed.`
    : `${player.name} returned to AI.`;
  renderScoreboard();
  renderPlayerSetup();
});

resetMatch();

function startMusic() {
  if (music?.playing) {
    return;
  }

  if (!music) {
    music = createMusic();
  }

  music.start();
}

function stopMusic(resetTrack = false) {
  if (!music?.playing) {
    if (resetTrack) {
      music?.reset();
    }

    return;
  }

  music.stop(resetTrack);
}

function createMusic() {
  const audio = new Audio("music/Theme.ogg");
  audio.loop = true;
  audio.volume = 0.1;

  return {
    playing: false,
    start() {
      audio.play().catch(() => {
        this.playing = false;
      });
      this.playing = true;
    },
    stop(resetTrack = false) {
      audio.pause();

      if (resetTrack) {
        audio.currentTime = 0;
      }

      this.playing = false;
    },
    reset() {
      audio.currentTime = 0;
    },
  };
}

function getControlKey(event) {
  if (event.code.startsWith("Numpad") || event.code.startsWith("Arrow") || event.code === "Space") {
    return event.code;
  }

  return event.key.toLowerCase();
}
