/*
  Aero boy
  Jogo de sobrevivência futurista com p5.js
  Controles: WASD/setas, mouse, clique e ESC.
*/

const W = 960;
const H = 640;


// CONFIGURAÇÕES DA VERSÃO E PROGRESSÃO
const GAME_VERSION = "0.2.0";
const MAX_PLAYER_LEVEL = 30;
const MAX_SKILL_LEVEL = 10;
const BOSS_SCORE_INTERVAL = 5000;

let canvasElement = null;
let selectedClassId = "mercenary";
let nextBossScore = BOSS_SCORE_INTERVAL;
let bossSequenceIndex = 0;
let regenActive = false;
let regenTimer = 20;
let pendingEvolutionSkill = null;
let activeTouchId = null;
let lastTouchInputAt = -1000;
let lastTrailTime = 0;

const CLASS_DEFS = {
  mage: {
    name: "MAGO", tagline: "Dano em área e controle",
    description: "Concentra energia em ondas arcanas que atingem grupos.",
    hp: 85, speed: 225, damage: 31, fireRate: 0.23,
    activeName: "NOVA ARCANA", activeDesc: "Pulso de energia ao redor do jogador.",
    passiveName: "FOCO ARCANO", passiveDesc: "+18% de dano; -8% de velocidade.",
    color: [105, 125, 255], active: "nova",
    modifiers: { damage: 1.18, speed: 0.92, fireRate: 1.0 }
  },
  bomber: {
    name: "BOMBARDEIRO", tagline: "Explosão e dano em grupo",
    description: "Especialista em detonações; ataques lentos, mas contundentes.",
    hp: 105, speed: 215, damage: 34, fireRate: 0.27,
    activeName: "CARGA EXPLOSIVA", activeDesc: "Detona uma carga na direção da mira.",
    passiveName: "ESTOPIM", passiveDesc: "+25% no raio explosivo; -10% na frequência de tiro.",
    color: [255, 155, 65], active: "bomb",
    modifiers: { damage: 1.0, speed: 1.0, fireRate: 1.10, explosionRadius: 1.25 }
  },
  paladin: {
    name: "PALADINO", tagline: "Resistência e sobrevivência",
    description: "Suporta mais dano e pode erguer um escudo temporário.",
    hp: 145, speed: 198, damage: 23, fireRate: 0.27,
    activeName: "ESCUDO AEGIS", activeDesc: "Reduz fortemente o dano recebido por alguns segundos.",
    passiveName: "VIGOR", passiveDesc: "+45 de vida máxima e -18% de dano recebido; -10% de velocidade.",
    color: [90, 235, 170], active: "shield",
    modifiers: { damage: 0.94, speed: 0.90, fireRate: 1.0, damageReduction: 0.18, maxHp: 45 }
  },
  mercenary: {
    name: "MERCENÁRIO", tagline: "Mobilidade e cadência de tiro",
    description: "Move-se rapidamente e pressiona com disparos frequentes.",
    hp: 88, speed: 280, damage: 23, fireRate: 0.16,
    activeName: "AVANÇO TÁTICO", activeDesc: "Arrancada na direção do movimento ou da mira.",
    passiveName: "REFLEXOS", passiveDesc: "+12% de velocidade e tiro; -12 de vida máxima.",
    color: [65, 220, 255], active: "dash",
    modifiers: { damage: 1.0, speed: 1.12, fireRate: 0.88, maxHp: -12 }
  }
};

const SKILL_DEFS = {
  shot: {
    name: "Disparo principal", color: [65, 245, 255],
    evolutions: [
      { id: "radial", name: "Disparo circular", desc: "Pulso de 8 projéteis ao redor do jogador." },
      { id: "duplicate", name: "Disparo duplicado", desc: "Cada disparo gera dois projéteis paralelos." },
      { id: "piercing", name: "Perfuração", desc: "Projéteis atravessam até 3 inimigos." }
    ]
  },
  fire: {
    name: "Tiro rápido", color: [255, 225, 90],
    evolutions: [
      { id: "burst", name: "Rajada", desc: "A cada 3 disparos, libera uma rajada extra." },
      { id: "focus", name: "Foco", desc: "Reduz a dispersão e aumenta levemente o dano." },
      { id: "overdrive", name: "Sobrecarga", desc: "Grande bônus de cadência de tiro." }
    ]
  },
  damage: {
    name: "Tiro potente", color: [255, 90, 140],
    evolutions: [
      { id: "explosive", name: "Munição explosiva", desc: "Impactos causam dano em pequena área." },
      { id: "burn", name: "Incendiário", desc: "Acertos aplicam dano contínuo." },
      { id: "critical", name: "Crítico", desc: "Chance de causar dano dobrado." }
    ]
  },
  mobility: {
    name: "Motor Neon", color: [90, 190, 255],
    evolutions: [
      { id: "trail", name: "Rastro elétrico", desc: "Movimentar-se libera pulsos que ferem inimigos próximos." },
      { id: "evade", name: "Esquiva", desc: "Chance de evitar completamente um golpe." },
      { id: "quickdash", name: "Arrancada", desc: "A habilidade ativa recarrega mais rápido." }
    ]
  },
  active: {
    name: "Habilidade ativa", color: [190, 125, 255],
    evolutions: [
      { id: "cooldown", name: "Recarga otimizada", desc: "Reduz o tempo de recarga da habilidade de classe." },
      { id: "power", name: "Potência ampliada", desc: "Aumenta o efeito da habilidade ativa." },
      { id: "area", name: "Campo expandido", desc: "Aumenta o alcance das habilidades em área." }
    ]
  },
  passive: {
    name: "Habilidade passiva", color: [90, 255, 165],
    evolutions: [
      { id: "regen", name: "Regeneração", desc: "Recupera 1 HP a cada 8 segundos." },
      { id: "barrier", name: "Barreira", desc: "Reduz permanentemente parte do dano recebido." },
      { id: "retaliate", name: "Retaliação", desc: "Golpes recebidos devolvem dano ao agressor." }
    ]
  }
};

const BOSS_ROTATION = [
  { id: "arauto", name: "ARAUTO", type: "boss_summoner", radius: 70, hp: 3000, speed: 41.5, damage: 35, color: [255, 65, 110] },
  { id: "titan", name: "TITÃ DE CERCO", type: "boss_tank", radius: 62, hp: 3600, speed: 38, damage: 38, color: [255, 145, 65] },
  { id: "artilheiro", name: "ARTILHEIRO VÓRTICE", type: "boss_shooter", radius: 55, hp: 3200, speed: 44, damage: 22, color: [255, 195, 75] },
  { id: "espectro", name: "ESPECTRO", type: "boss_flanker", radius: 52, hp: 3400, speed: 74, damage: 30, color: [185, 105, 255] },
  { id: "guardiao", name: "GUARDIÃO", type: "boss_protector", radius: 60, hp: 3900, speed: 34, damage: 28, color: [80, 255, 175] }
];

const FORM_URL = "https://forms.gle/kUsXodRwYiZZPNaY6";

let gameState = "menu";
let player;
let bullets = [];
let enemyBullets = [];
let enemies = [];
let particles = [];
let pickups = [];
let qrCode;
// =========================================
// CONTROLES PARA CELULAR
// =========================================

const isTouchDevice =
  ("ontouchstart" in window) ||
  (navigator.maxTouchPoints > 0);

let touchMoveX = 0;
let touchMoveY = 0;
let touchFire = false;
let touchAimX = W;
let touchAimY = H / 2;

let touchJoystickId = null;
let touchOriginX = 105;
let touchOriginY = H - 105;

let score = 0;
let elapsed = 0;
let spawnTimer = 0;
let shake = 0;
let lastTime = 0;
let upgradeChoices = [];
let audioCtx = null;
let soundEnabled = true;

const COLORS = {
  cyan: [65, 245, 255],
  pink: [255, 65, 210],
  yellow: [255, 225, 90],
  red: [255, 65, 100],
  green: [90, 255, 165],
  white: [235, 250, 255]
};

function preload() {
  qrCode = loadImage("qrcode_docs.google.com.png");
}

function setup() {
  canvasElement = createCanvas(W, H);
  pixelDensity(1);
  textFont("monospace");
  frameRate(60);
  fitCanvasToWindow();
  if (typeof document !== "undefined") {
    // Viewport real no celular: evita o canvas ser tratado como página desktop reduzida.
    if (typeof document.querySelector === "function" && document.head) {
      let viewport = document.querySelector('meta[name="viewport"]');
      if (!viewport) {
        viewport = document.createElement("meta");
        viewport.name = "viewport";
        document.head.appendChild(viewport);
      }
      viewport.setAttribute("content", "width=device-width, initial-scale=1, viewport-fit=cover");
    }
    document.body.style.margin = "0";
    document.body.style.background = "#050814";
    document.body.style.overflow = "hidden";
    document.body.style.touchAction = "none";
    document.body.style.display = "flex";
    document.body.style.alignItems = "center";
    document.body.style.justifyContent = "center";
    document.body.style.minHeight = "100vh";
    if (document.documentElement) document.documentElement.style.touchAction = "none";
  }
  if (canvasElement && canvasElement.elt) {
    canvasElement.elt.style.display = "block";
    canvasElement.elt.style.touchAction = "none";
    canvasElement.elt.style.userSelect = "none";
    canvasElement.elt.style.webkitUserSelect = "none";
  }
  resetGame();
  gameState = "menu";
}

function fitCanvasToWindow() {
  if (!canvasElement || !canvasElement.elt) return;
  let vw = typeof windowWidth === "number" ? windowWidth : W;
  let vh = typeof windowHeight === "number" ? windowHeight : H;
  let cssWidth = min(W, vw, vh * (W / H));
  cssWidth = max(280, cssWidth);
  let cssHeight = cssWidth * H / W;
  canvasElement.elt.style.width = cssWidth + "px";
  canvasElement.elt.style.height = cssHeight + "px";
  canvasElement.elt.style.maxWidth = "100vw";
  canvasElement.elt.style.maxHeight = "100vh";
  canvasElement.elt.style.margin = "auto";
}

function windowResized() {
  fitCanvasToWindow();
}

function resetGame() {
  const cls = CLASS_DEFS[selectedClassId] || CLASS_DEFS.mercenary;
  const mods = cls.modifiers || {};
  player = {
    x: W / 2, y: H / 2, r: 13,
    classId: selectedClassId,
    speed: cls.speed * (mods.speed || 1),
    hp: cls.hp + (mods.maxHp || 0),
    maxHp: cls.hp + (mods.maxHp || 0),
    fireRate: cls.fireRate * (mods.fireRate || 1),
    fireTimer: 0,
    damage: cls.damage * (mods.damage || 1),
    bulletSpeed: 650,
    multishot: 1,
    xp: 0,
    nextXp: 5,
    level: 1,
    invulnerable: 0,
    damageReduction: mods.damageReduction || 0,
    explosionRadius: mods.explosionRadius || 1,
    activeCooldown: 0,
    activeCooldownMultiplier: 1,
    activeDuration: 0,
    activePower: 1,
    activeRadius: 1,
    shieldTimer: 0,
    dashTimer: 0,
    dashVX: 0,
    dashVY: 0,
    radialTimer: 0,
    shotCounter: 0,
    trailTimer: 0,
    passiveTimer: 8,
    skills: Object.fromEntries(Object.keys(SKILL_DEFS).map(id => [id, { level: 0, evolution: null }])),
    evolutions: {},
    burnImmune: false
  };

  bullets = [];
  enemyBullets = [];
  enemies = [];
  particles = [];
  pickups = [];
  score = 0;
  elapsed = 0;
  spawnTimer = 0.5;
  nextBossScore = BOSS_SCORE_INTERVAL;
  bossSequenceIndex = 0;
  regenActive = false;
  regenTimer = 20;
  shake = 0;
  upgradeChoices = [];
  pendingEvolutionSkill = null;
  activeTouchId = null;
  lastTouchInputAt = -1000;
  touchJoystickId = null;
  touchMoveX = 0;
  touchMoveY = 0;
  touchFire = false;
  lastTrailTime = 0;
}

function draw() {
  let dt = min(deltaTime / 1000, 0.033);
  drawBackground();

  if (gameState === "playing") updateGame(dt);

  push();
  if (gameState === "playing" && shake > 0) {
    translate(random(-shake, shake), random(-shake, shake));
    shake = max(0, shake - 35 * dt);
  }
  drawPickups();
  drawBullets();
  drawEnemyBullets();
  drawEnemies();
  if (player) drawPlayer();
  drawParticles();
  pop();

  if (player) drawHUD();
  drawTouchControls();

  if (gameState === "menu") drawMenu();
  if (gameState === "select") drawCharacterSelect();
  if (gameState === "paused") drawPause();
  if (gameState === "levelup") drawLevelUp();
  if (gameState === "evolution") drawEvolution();
  if (gameState === "gameover") drawGameOver();
}

function drawBackground() {
  background(5, 8, 20);

  // Gradiente simulado por círculos transparentes.
  noStroke();
  for (let i = 8; i >= 1; i--) {
    fill(10, 25, 55, 4);
    ellipse(W / 2, H / 2, i * 145, i * 100);
  }

  stroke(35, 95, 125, 35);
  strokeWeight(1);

  let grid = 40;
  let offset = (elapsed * 12) % grid;

  for (let x = -grid + offset; x < W + grid; x += grid) {
    line(x, 0, x, H);
  }

  for (let y = -grid + offset; y < H + grid; y += grid) {
    line(0, y, W, y);
  }

  // Moldura da arena.
  noFill();
  stroke(50, 220, 255, 110);
  strokeWeight(2);
  rect(8, 8, W - 16, H - 16, 8);

  stroke(255, 60, 210, 100);
  strokeWeight(1);
  rect(15, 15, W - 30, H - 30, 6);
}

// --------------------------------------------------
// ATUALIZAÇÃO PRINCIPAL
// --------------------------------------------------

function updateGame(dt) {
  elapsed += dt;
  updateBossSystem(dt);
  updatePlayer(dt);
  updateClassAbilityTimers(dt);
  updateShooting(dt);
  updateBullets(dt);
  updateSpawning(dt);
  updateEnemies(dt);
  updateEnemyBullets(dt);
  updatePickups(dt);
  updateParticles(dt);
  checkCollisions();
}

function updatePlayer(dt) {
  let dx = 0, dy = 0;
  if (keyIsDown(65) || keyIsDown(LEFT_ARROW)) dx--;
  if (keyIsDown(68) || keyIsDown(RIGHT_ARROW)) dx++;
  if (keyIsDown(87) || keyIsDown(UP_ARROW)) dy--;
  if (keyIsDown(83) || keyIsDown(DOWN_ARROW)) dy++;
  dx += touchMoveX;
  dy += touchMoveY;
  let mag = Math.hypot(dx, dy);
  if (mag > 1) { dx /= mag; dy /= mag; }

  if (player.dashTimer > 0) {
    player.x += player.dashVX * 700 * dt;
    player.y += player.dashVY * 700 * dt;
    player.dashTimer = max(0, player.dashTimer - dt);
  } else {
    player.x += dx * player.speed * dt;
    player.y += dy * player.speed * dt;
  }

  player.x = constrain(player.x, 27, W - 27);
  player.y = constrain(player.y, 27, H - 27);
  player.fireTimer = max(0, player.fireTimer - dt);
  player.invulnerable = max(0, player.invulnerable - dt);
  player.radialTimer = max(0, player.radialTimer - dt);

  if (player.evolutions.mobility === "trail" && (abs(dx) + abs(dy) > 0.15)) {
    player.trailTimer -= dt;
    if (player.trailTimer <= 0) {
      for (let e of [...enemies]) {
        if (dist(player.x, player.y, e.x, e.y) < 62) damageEnemy(e, 15, "trail");
      }
      burst(player.x, player.y, [75, 200, 255], 5, 85);
      player.trailTimer = 0.5;
    }
  }

  if (player.evolutions.passive === "regen") {
    player.passiveTimer -= dt;
    if (player.passiveTimer <= 0) {
      player.hp = min(player.maxHp, player.hp + 1);
      player.passiveTimer += 8;
    }
  }
}

function updateShooting(dt) {
  let pointerOverAbility = mouseIsPressed && isInside(mouseX, mouseY, W - 155, H - 285, 130, 90);
  let pointerOverPause = mouseIsPressed && isInside(mouseX, mouseY, W - 82, 18, 60, 60);
  let firing = (mouseIsPressed && !pointerOverAbility && !pointerOverPause) || touchFire;
  if (!firing || gameState !== "playing" || player.fireTimer > 0) return;

  player.fireTimer = player.fireRate;
  let aimX = touchFire ? touchAimX : mouseX;
  let aimY = touchFire ? touchAimY : mouseY;
  let angle = atan2(aimY - player.y, aimX - player.x);
  let spread = player.evolutions.fire === "focus" ? 0.05 : 0.14;
  let count = player.multishot;

  function fireOne(a, multiplier = 1) {
    bullets.push({
      x: player.x + cos(a) * 19,
      y: player.y + sin(a) * 19,
      vx: cos(a) * player.bulletSpeed,
      vy: sin(a) * player.bulletSpeed,
      r: 4,
      damage: player.damage * multiplier,
      life: 1.5,
      pierce: player.evolutions.shot === "piercing" ? 2 : 0,
      hitIds: []
    });
  }

  for (let i = 0; i < count; i++) {
    let offset = (i - (count - 1) / 2) * spread;
    let a = angle + offset;
    if (player.evolutions.shot === "duplicate") {
      fireOne(a - 0.075, 0.72);
      fireOne(a + 0.075, 0.72);
    } else {
      fireOne(a);
    }
  }

  player.shotCounter++;
  if (player.evolutions.fire === "burst" && player.shotCounter % 3 === 0) {
    for (let i = -1; i <= 1; i++) fireOne(angle + i * 0.20, 0.60);
  }

  if (player.evolutions.shot === "radial" && player.radialTimer <= 0) {
    for (let i = 0; i < 8; i++) fireOne(i * TWO_PI / 8, 0.58);
    player.radialTimer = 2.6;
  }

  playTone(440, 0.035, "square", 0.025);
  burst(player.x + cos(angle) * 20, player.y + sin(angle) * 20, COLORS.cyan, 3, 65);
}

function getNearestEnemyAngle() {
  if (enemies.length === 0) {
    return 0;
  }

  let nearest = enemies[0];
  let shortest = Infinity;

  for (let e of enemies) {
    let d = dist(
      player.x,
      player.y,
      e.x,
      e.y
    );

    if (d < shortest) {
      shortest = d;
      nearest = e;
    }
  }

  return atan2(
    nearest.y - player.y,
    nearest.x - player.x
  );
}

function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    let b = bullets[i];

    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;

    if (
      b.life <= 0 ||
      b.x < -20 || b.x > W + 20 ||
      b.y < -20 || b.y > H + 20
    ) {
      bullets.splice(i, 1);
    }
  }
}

// --------------------------------------------------
// INIMIGOS
// --------------------------------------------------

function updateSpawning(dt) {
  if (enemies.some(e => e.isBoss)) return;
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnEnemy();
    spawnTimer = max(0.28, 1.05 - elapsed * 0.008);
  }
}

function spawnEnemy(typeOverride = null, summoned = false, origin = null) {
  let side = floor(random(4));
  let x = side === 1 ? W + 25 : side === 3 ? -25 : random(W);
  let y = side === 0 ? -25 : side === 2 ? H + 25 : random(H);
  if (origin) {
    let a = random(TWO_PI), radius = random(95, 145);
    x = constrain(origin.x + cos(a) * radius, 25, W - 25);
    y = constrain(origin.y + sin(a) * radius, 25, H - 25);
  }

  let roll = random();
  let type = typeOverride || (roll < 0.42 ? "normal" : roll < 0.56 ? "fast" :
    roll < 0.67 ? "tank" : roll < 0.77 ? "shooter" :
    roll < 0.85 ? "protector" : roll < 0.92 ? "flanker" :
    roll < 0.97 ? "bomber" : "sniper");

  const stats = {
    normal: { r: 14, hp: 50, speed: 83, damage: 15, value: 20 },
    fast: { r: 10, hp: 25, speed: 145, damage: 15, value: 15 },
    tank: { r: 20, hp: 100, speed: 52, damage: 25, value: 35 },
    shooter: { r: 15, hp: 48, speed: 58, damage: 12, value: 30 },
    protector: { r: 17, hp: 78, speed: 62, damage: 20, value: 35 },
    flanker: { r: 12, hp: 38, speed: 112, damage: 17, value: 25 },
    bomber: { r: 17, hp: 65, speed: 72, damage: 24, value: 32 },
    sniper: { r: 14, hp: 52, speed: 48, damage: 13, value: 34 }
  };
  let base = stats[type];
  let scale = 1 + min(elapsed / 150, 0.8);
  enemies.push({
    x, y, type, r: base.r, hp: base.hp * scale, maxHp: base.hp * scale,
    speed: base.speed, damage: base.damage, value: base.value,
    phase: random(TWO_PI), fireTimer: random(0.5, 1.4), fireRate: 1.65,
    preferredDistance: type === "sniper" ? 360 : 255,
    shieldRadius: 125, orbitDirection: random() < 0.5 ? -1 : 1,
    flankState: "approach", flankTimer: 0, flankCooldown: random(0.7, 1.5),
    dashVX: 0, dashVY: 0, dashSpeed: 430,
    attackState: "idle", attackTimer: random(0.8, 1.5),
    aimAngle: 0, summoned, burnTimer: 0, burnDps: 0
  });
}

function updateEnemies(dt) {
  for (let i = 0; i < enemies.length; i++) {
    let e = enemies[i];
    let dx = player.x - e.x, dy = player.y - e.y;
    let d = max(1, Math.hypot(dx, dy));
    let nx = dx / d, ny = dy / d;
    e.phase += dt * 4;

    if (e.isBoss) {
      updateBossBehavior(e, dt, dx, dy, d, nx, ny);
      continue;
    }

    if (e.burnTimer > 0) {
      e.burnTimer -= dt;
      e.hp -= e.burnDps * dt;
      if (e.hp <= 0) { killEnemy(e); i--; continue; }
    }

    if (e.type === "shooter") {
      let move = d > e.preferredDistance + 35 ? 1 : d < e.preferredDistance - 35 ? -1 : 0;
      e.x += nx * e.speed * move * dt;
      e.y += ny * e.speed * move * dt;
      e.fireTimer -= dt;
      if (e.fireTimer <= 0 && d < 520) {
        spawnEnemyBullet(e.x, e.y, atan2(dy, dx), 245, e.damage, 6);
        e.fireTimer = e.fireRate;
      }
    } else if (e.type === "sniper") {
      let move = d > e.preferredDistance + 45 ? 0.6 : d < e.preferredDistance - 45 ? -0.9 : 0;
      e.x += nx * e.speed * move * dt;
      e.y += ny * e.speed * move * dt;
      if (e.attackState === "idle") e.attackTimer -= dt;
      if (e.attackState === "idle" && e.attackTimer <= 0 && d < 650) {
        e.attackState = "aim";
        e.attackTimer = 0.72;
        e.aimAngle = atan2(dy, dx);
      } else if (e.attackState === "aim") {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          for (let a of [-0.13, 0, 0.13]) spawnEnemyBullet(e.x, e.y, e.aimAngle + a, 340, e.damage, 5);
          e.attackState = "idle";
          e.attackTimer = 2.2;
        }
      }
    } else if (e.type === "bomber") {
      if (e.attackState === "idle") {
        if (d > 145) { e.x += nx * e.speed * dt; e.y += ny * e.speed * dt; }
        e.attackTimer -= dt;
        if (d < 220 && e.attackTimer <= 0) { e.attackState = "windup"; e.attackTimer = 0.95; }
      } else if (e.attackState === "windup") {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          if (d < 118 && player.invulnerable <= 0) damagePlayer(e.damage + 8, e);
          burst(e.x, e.y, [255, 135, 70], 22, 230);
          e.attackState = "idle";
          e.attackTimer = 3.1;
        }
      }
    } else if (e.type === "flanker") {
      e.flankCooldown -= dt;
      if (e.flankState === "approach") {
        let approach = d > 125 ? 0.72 : 0.18;
        let vx = nx * approach + (-ny) * e.orbitDirection * 0.95;
        let vy = ny * approach + nx * e.orbitDirection * 0.95;
        let mag = max(1, Math.hypot(vx, vy));
        e.x += vx / mag * e.speed * dt; e.y += vy / mag * e.speed * dt;
        if (d < 380 && e.flankCooldown <= 0) {
          e.dashVX = nx; e.dashVY = ny;
          e.flankState = "windup"; e.flankTimer = 0.58;
        }
      } else if (e.flankState === "windup") {
        e.flankTimer -= dt;
        if (e.flankTimer <= 0) { e.flankState = "dash"; e.flankTimer = 0.48; }
      } else if (e.flankState === "dash") {
        e.x += e.dashVX * e.dashSpeed * dt; e.y += e.dashVY * e.dashSpeed * dt;
        e.flankTimer -= dt;
        if (e.flankTimer <= 0) { e.flankState = "recover"; e.flankTimer = 0.48; }
      } else {
        e.flankTimer -= dt;
        if (e.flankTimer <= 0) { e.flankState = "approach"; e.flankCooldown = 2; e.orbitDirection *= -1; }
      }
    } else {
      e.x += nx * e.speed * dt;
      e.y += ny * e.speed * dt;
    }
  }
}

function updateEnemyBullets(dt) {
  for (let i = enemyBullets.length - 1; i >= 0; i--) {
    let b = enemyBullets[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life <= 0 || b.x < -25 || b.x > W + 25 || b.y < -25 || b.y > H + 25) {
      enemyBullets.splice(i, 1); continue;
    }
    if (dist(b.x, b.y, player.x, player.y) < b.r + player.r) {
      damagePlayer(b.damage, b);
      enemyBullets.splice(i, 1);
      if (gameState === "gameover") return;
    }
  }
}

function drawEnemyBullets() {
  for (let b of enemyBullets) {
    stroke(255, 105, 75, 75);
    strokeWeight(8);
    line(b.x - b.vx * 0.025, b.y - b.vy * 0.025, b.x, b.y);

    noStroke();
    fill(255, 95, 75, 75);
    circle(b.x, b.y, 16);
    fill(255, 180, 125);
    circle(b.x, b.y, b.r * 1.35);
  }
}

function drawEnemies() {
  for (let e of enemies) {
    if (e.isBoss) { drawBoss(e); continue; }
    let col = e.type === "tank" ? COLORS.pink : e.type === "fast" ? COLORS.yellow :
      e.type === "shooter" ? [255, 145, 75] : e.type === "protector" ? COLORS.green :
      e.type === "flanker" ? [180, 105, 255] : e.type === "bomber" ? [255, 135, 65] :
      e.type === "sniper" ? [255, 210, 100] : COLORS.red;
    let pulse = 1 + sin(e.phase) * 0.08;
    let shielded = e.type !== "protector" && enemies.some(other => other.type === "protector" && dist(e.x, e.y, other.x, other.y) < other.shieldRadius);

    if (e.type === "protector") {
      noFill(); stroke(COLORS.green[0], COLORS.green[1], COLORS.green[2], 65); strokeWeight(2); circle(e.x, e.y, e.shieldRadius * 2);
    } else if (shielded) {
      noFill(); stroke(90, 255, 165, 145); strokeWeight(2); circle(e.x, e.y, e.r * 3.2);
    }

    if (e.type === "bomber" && e.attackState === "windup") {
      noFill(); stroke(255, 120, 65, 190); strokeWeight(3);
      circle(e.x, e.y, map(max(0, e.attackTimer), 0, 0.95, 235, 35));
    }
    if (e.type === "sniper" && e.attackState === "aim") {
      stroke(255, 220, 110, 140); strokeWeight(2);
      line(e.x, e.y, e.x + cos(e.aimAngle) * 500, e.y + sin(e.aimAngle) * 500);
    }
    if (e.type === "flanker" && e.flankState === "windup") {
      stroke(190, 125, 255, 210); strokeWeight(3);
      line(e.x, e.y, e.x + e.dashVX * 155, e.y + e.dashVY * 155);
    }

    noStroke(); fill(col[0], col[1], col[2], 22); circle(e.x, e.y, e.r * 4 * pulse);
    fill(col[0], col[1], col[2], 45); circle(e.x, e.y, e.r * 2.5 * pulse);
    push(); translate(e.x, e.y); rotate(e.phase * 0.25); rectMode(CENTER);
    stroke(col[0], col[1], col[2]); strokeWeight(2); fill(15, 12, 30, 220);
    if (e.type === "tank") rect(0, 0, e.r * 1.7, e.r * 1.7, 4);
    else if (e.type === "fast") triangle(0, -e.r, e.r, e.r, -e.r, e.r);
    else if (e.type === "shooter" || e.type === "sniper") {
      beginShape(); vertex(0, -e.r); vertex(e.r, 0); vertex(0, e.r); vertex(-e.r, 0); endShape(CLOSE);
      line(0, -e.r * 0.5, 0, -e.r * 1.45);
    } else if (e.type === "protector") {
      beginShape(); for (let a = 0; a < TWO_PI; a += TWO_PI / 6) vertex(cos(a) * e.r, sin(a) * e.r); endShape(CLOSE);
    } else if (e.type === "flanker") triangle(e.r, 0, -e.r, -e.r * 0.8, -e.r * 0.5, e.r);
    else if (e.type === "bomber") { beginShape(); for (let a = 0; a < TWO_PI; a += TWO_PI / 8) vertex(cos(a) * e.r, sin(a) * e.r); endShape(CLOSE); }
    else { beginShape(); vertex(0, -e.r); vertex(e.r, 0); vertex(0, e.r); vertex(-e.r, 0); endShape(CLOSE); }
    noStroke(); fill(col); circle(0, 0, 5); pop();

    if (e.hp < e.maxHp) {
      noStroke(); fill(50, 30, 50); rect(e.x - e.r, e.y - e.r - 9, e.r * 2, 3);
      fill(col); rect(e.x - e.r, e.y - e.r - 9, e.r * 2 * max(0, e.hp / e.maxHp), 3);
    }
  }
}

function drawPlayer() {
  if (player.invulnerable > 0 && frameCount % 6 < 3) return;
  let aimX = touchFire ? touchAimX : mouseX, aimY = touchFire ? touchAimY : mouseY;
  let angle = atan2(aimY - player.y, aimX - player.x);
  let c = CLASS_DEFS[player.classId].color;
  noStroke(); fill(c[0], c[1], c[2], 18); circle(player.x, player.y, 65);
  fill(c[0], c[1], c[2], 35); circle(player.x, player.y, 40);
  if (player.shieldTimer > 0) { noFill(); stroke(90, 255, 190, 180); strokeWeight(3); circle(player.x, player.y, 48); }
  push(); translate(player.x, player.y); rotate(angle);
  stroke(c[0],c[1],c[2]); strokeWeight(2); fill(10,35,55);
  beginShape(); vertex(19,0); vertex(-11,-11); vertex(-6,0); vertex(-11,11); endShape(CLOSE);
  noStroke(); fill(255); circle(2,0,5); stroke(255,65,210,190); line(-9,-5,-15,-8); line(-9,5,-15,8); pop();
}

function drawBullets() {
  for (let b of bullets) {
    stroke(65, 245, 255, 70);
    strokeWeight(7);
    line(b.x - b.vx * 0.025, b.y - b.vy * 0.025,
         b.x, b.y);

    noStroke();
    fill(65, 245, 255, 80);
    circle(b.x, b.y, 13);
    fill(235, 255, 255);
    circle(b.x, b.y, b.r * 1.4);
  }
}

// --------------------------------------------------
// COLISÕES, PONTOS E EXPERIÊNCIA
// --------------------------------------------------

function checkCollisions() {
  for (let i = bullets.length - 1; i >= 0; i--) {
    let b = bullets[i];
    let removeBullet = true;
    for (let j = enemies.length - 1; j >= 0; j--) {
      let e = enemies[j];
      if (b.hitIds && b.hitIds.includes(e)) continue;
      if (dist(b.x, b.y, e.x, e.y) >= b.r + e.r) continue;

      let isShielded = !e.isBoss && e.type !== "protector" && enemies.some(other =>
        other !== e && other.type === "protector" && dist(e.x, e.y, other.x, other.y) < other.shieldRadius
      );
      let appliedDamage = isShielded ? b.damage * 0.45 : b.damage;
      if (player.evolutions.damage === "critical" && random() < 0.18) appliedDamage *= 2;
      e.hp -= appliedDamage;
      if (player.evolutions.damage === "burn") { e.burnTimer = 2.6; e.burnDps = max(e.burnDps || 0, player.damage * 0.20); }
      if (player.evolutions.damage === "explosive") damageArea(e.x, e.y, 48 * player.explosionRadius, b.damage * 0.42, e);
      burst(b.x, b.y, COLORS.cyan, 4, 100);
      playTone(180, 0.025, "triangle", 0.018);

      if (e.hp <= 0) killEnemy(e);
      if (b.pierce > 0) {
        b.pierce--;
        if (!b.hitIds) b.hitIds = [];
        b.hitIds.push(e);
        removeBullet = false;
      }
      break;
    }
    if (removeBullet) bullets.splice(i, 1);
  }

  for (let e of enemies) {
    if (dist(player.x, player.y, e.x, e.y) < player.r + e.r && player.invulnerable <= 0) {
      damagePlayer(e.damage, e);
      let angle = atan2(player.y - e.y, player.x - e.x);
      player.x = constrain(player.x + cos(angle) * 20, 27, W - 27);
      player.y = constrain(player.y + sin(angle) * 20, 27, H - 27);
      if (gameState === "gameover") return;
    }
  }
}

function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    let p = pickups[i];
    p.phase += dt * 4;
    if (p.magnetized) {
      let dx = player.x - p.x, dy = player.y - p.y;
      let d = max(1, Math.hypot(dx, dy));
      let speed = min(950, 260 + d * 2.4);
      p.x += dx / d * speed * dt; p.y += dy / d * speed * dt;
    }
    if (dist(player.x, player.y, p.x, p.y) < 28) {
      pickups.splice(i, 1);
      gainXP(1);
      burst(p.x, p.y, COLORS.green, 8, 130);
      playTone(700, 0.09, "sine", 0.035);
      if (gameState !== "playing") return;
    }
  }
}

function drawPickups() {
  for (let p of pickups) {
    let pulse = 1 + sin(p.phase) * 0.25;

    noStroke();
    fill(90, 255, 165, 30);
    circle(p.x, p.y, 27 * pulse);
    fill(90, 255, 165, 210);
    circle(p.x, p.y, p.r * 2 * pulse);
    fill(235, 255, 240);
    circle(p.x, p.y, 4);
  }
}

// --------------------------------------------------
// PARTÍCULAS
// --------------------------------------------------

function burst(x, y, color, count, force) {
  for (let i = 0; i < count; i++) {
    let a = random(TWO_PI);
    let speed = random(force * 0.25, force);

    particles.push({
      x, y,
      vx: cos(a) * speed,
      vy: sin(a) * speed,
      life: random(0.18, 0.55),
      maxLife: 0.55,
      size: random(2, 5),
      color
    });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    let p = particles[i];

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.vy *= 0.96;
    p.life -= dt;

    if (p.life <= 0) particles.splice(i, 1);
  }
}

function drawParticles() {
  noStroke();

  for (let p of particles) {
    let alpha = map(p.life, 0, p.maxLife, 0, 230);
    fill(p.color[0], p.color[1], p.color[2], alpha);
    circle(p.x, p.y, p.size);
  }
}

// --------------------------------------------------
// INTERFACE E HUD
// --------------------------------------------------

function drawHUD() {
  noStroke(); fill(5, 10, 25, 220);
  rect(22, 22, 245, 83, 8); rect(W - 220, 22, 195, 83, 8);
  stroke(65, 245, 255, 120); noFill();
  rect(22, 22, 245, 83, 8); rect(W - 220, 22, 195, 83, 8);
  noStroke(); fill(65, 245, 255); textSize(11); text("INTEGRIDADE", 36, 42);
  fill(40, 25, 45); rect(36, 51, 215, 12, 3);
  fill(player.hp > 30 ? COLORS.cyan : COLORS.red); rect(36, 51, 215 * player.hp / player.maxHp, 12, 3);
  fill(235, 250, 255); textSize(12);
  text(floor(player.hp) + " / " + player.maxHp + " HP", 36, 81);
  text("NÍVEL " + player.level + "/" + MAX_PLAYER_LEVEL, 36, 96);
  fill(255, 65, 210); textSize(11); text("PONTUAÇÃO", W - 205, 42);
  fill(235, 250, 255); textSize(22); text(nf(score, 5), W - 205, 70);
  fill(65, 245, 255); textSize(11); text("TEMPO  " + formatTime(elapsed), W - 205, 91);

  let boss = enemies.find(e => e.isBoss);
  if (boss) {
    let bw = 370, bx = (W - bw) / 2;
    fill(10, 8, 25, 225); rect(bx, 18, bw, 35, 7);
    fill(255, 220, 230); textAlign(CENTER); textSize(11); text(boss.name, W / 2, 31);
    fill(55, 25, 40); rect(bx + 12, 37, bw - 24, 8, 3);
    fill(boss.color[0], boss.color[1], boss.color[2]); rect(bx + 12, 37, (bw - 24) * max(0, boss.hp / boss.maxHp), 8, 3);
    textAlign(LEFT);
  }

  fill(5, 10, 25, 220); rect(W / 2 - 130, H - 31, 260, 15, 5);
  noStroke(); fill(255, 65, 210, 60); rect(W / 2 - 130, H - 31, 260, 15, 5);
  fill(COLORS.pink); rect(W / 2 - 130, H - 31, 260 * (player.level >= MAX_PLAYER_LEVEL ? 1 : player.xp / player.nextXp), 15, 5);
  fill(235, 250, 255); textAlign(CENTER); textSize(10);
  text(player.level >= MAX_PLAYER_LEVEL ? "NÍVEL MÁXIMO" : "XP  " + player.xp + " / " + player.nextXp, W / 2, H - 38);
  textAlign(LEFT);

  // Botões fixos de pausa e habilidade ativa (áreas com hitbox usadas no toque e no mouse).
  drawButton(W - 62, 22, 40, 40, "Ⅱ", COLORS.cyan);
  drawButton(W - 145, H - 270, 110, 52, "ATIVO", CLASS_DEFS[player.classId].color);
  fill(150, 180, 200); textSize(9); textAlign(CENTER);
  text(player.activeCooldown > 0 ? player.activeCooldown.toFixed(1) + "s" : "PRONTO (Q)", W - 90, H - 205);
  textAlign(LEFT);

  if (regenActive) { fill(COLORS.green); textSize(9); text("REGEN +5 / 20S", 145, 96); }
  fill(130, 175, 195); textSize(10);
  text("WASD / SETAS: MOVER  •  MOUSE: MIRAR/ATIRAR  •  Q: HABILIDADE", 25, H - 13);
}

function formatTime(seconds) {
  let s = floor(seconds);
  return nf(floor(s / 60), 2) + ":" + nf(s % 60, 2);
}

// --------------------------------------------------
// MENU, PAUSA E GAME OVER
// --------------------------------------------------

function drawMenu() {
  overlay();
  titleText("Aero Boy", H / 2 - 105, 48);
  fill(100, 220, 245); textAlign(CENTER); textSize(13);
  text("SOBREVIVA À ARENA. EVOLUA. RESISTA.", W / 2, H / 2 - 62);
  drawButton(W / 2 - 112, H / 2 - 18, 224, 52, "INICIAR JOGO", COLORS.cyan);
  fill(180, 205, 220); textSize(12);
  text("WASD / SETAS PARA MOVER • MOUSE PARA MIRAR E ATIRAR", W / 2, H / 2 + 63);
  text("Q / ESPAÇO: HABILIDADE DE CLASSE • ESC: PAUSAR", W / 2, H / 2 + 86);
  fill(120, 155, 180); textSize(10); text("VERSÃO " + GAME_VERSION, W / 2, H - 35);
  textAlign(LEFT);
}

function drawPause() {
  overlay();
  titleText("JOGO PAUSADO", 62, 30);
  drawButton(W / 2 - 105, H - 78, 210, 48, "CONTINUAR", COLORS.cyan);
  fill(185, 215, 230); textAlign(CENTER); textSize(12);
  text("CLASSE: " + CLASS_DEFS[player.classId].name + "  •  NÍVEL " + player.level + "/" + MAX_PLAYER_LEVEL, W / 2, 105);
  text("HABILIDADES", W / 2, 145);
  let ids = Object.keys(SKILL_DEFS);
  let left = 145;
  for (let i = 0; i < ids.length; i++) {
    let id = ids[i], def = SKILL_DEFS[id], skill = player.skills[id];
    let col = i % 2, row = floor(i / 2);
    let x = col === 0 ? 120 : 500;
    let y = 178 + row * 58;
    stroke(def.color[0], def.color[1], def.color[2], 125);
    fill(10, 18, 35, 225); rect(x, y, 340, 46, 6);
    noStroke(); fill(def.color); textAlign(LEFT); textSize(12);
    text(def.name + " — Nível " + skill.level + "/10", x + 12, y + 18);
    fill(190, 210, 225); textSize(10);
    let evolution = skill.evolution ? evolutionName(id, skill.evolution) : (skill.level >= 10 ? "Evolução pendente" : "Sem evolução escolhida");
    text(evolution, x + 12, y + 34);
  }
  fill(165, 190, 210); textAlign(CENTER); textSize(10);
  text("ATIVA: " + CLASS_DEFS[player.classId].activeName + "  •  PASSIVA: " + CLASS_DEFS[player.classId].passiveName, W / 2, H - 105);
  text("Pressione ESC para continuar", W / 2, H - 93);
  textAlign(LEFT);
}

function drawGameOver() {
  overlay();

  titleText("FIM DE JOGO", H / 2 - 190, 38);

  // Pontuação
  fill(255, 100, 135);
  textAlign(CENTER);
  textSize(16);
  text("PONTUAÇÃO: " + score, W / 2, H / 2 - 145);

  // Tempo de sobrevivência
  fill(190, 210, 225);
  textSize(12);
  text("TEMPO DE SOBREVIVÊNCIA: " + formatTime(elapsed),
       W / 2, H / 2 - 118);

  // Mensagem de avaliação
  fill(65, 245, 255);
  textSize(16);
  text("ahh você perdeu... Mas o que achou do jogo?",
       W / 2, H / 2 - 88);

  // QR Code
  image(qrCode, W / 2 - 60, H / 2 - 75, 120, 120);

  // Link do formulário
  fill(190, 210, 225);
  textSize(11);
  text("https://forms.gle/kUsXodRwYiZZPNaY6",
       W / 2, H / 2 + 82);

  // Botão de reiniciar
  drawButton(W / 2 - 110, H / 2 + 105, 220, 46,
             "TENTAR NOVAMENTE", COLORS.pink);

  textAlign(LEFT);
}

function overlay() {
  noStroke();
  fill(2, 5, 15, 205);
  rect(0, 0, W, H);
}

function titleText(label, y, size) {
  textAlign(CENTER);
  textSize(size);
  textStyle(BOLD);
  fill(65, 245, 255, 35);
  text(label, W / 2 + 2, y + 2);
  fill(65, 245, 255);
  text(label, W / 2, y);
  textStyle(NORMAL);
  textAlign(LEFT);
}

function drawButton(x, y, w, h, label, col) {
  let hover = mouseX >= x && mouseX <= x + w &&
              mouseY >= y && mouseY <= y + h;

  stroke(col[0], col[1], col[2], hover ? 255 : 150);
  strokeWeight(hover ? 2 : 1);
  fill(col[0], col[1], col[2], hover ? 35 : 12);
  rect(x, y, w, h, 7);

  noStroke();
  fill(235, 250, 255);
  textAlign(CENTER, CENTER);
  textSize(13);
  textStyle(BOLD);
  text(label, x + w / 2, y + h / 2);
  textStyle(NORMAL);
  textAlign(LEFT);
}

function openLevelUp() {
  if (player.level >= MAX_PLAYER_LEVEL) return;
  let available = Object.keys(SKILL_DEFS).filter(id => player.skills[id].level < MAX_SKILL_LEVEL);
  if (!available.length) { player.hp = min(player.maxHp, player.hp + 8); return; }
  available = shuffle(available).slice(0, 3);
  upgradeChoices = available.map(id => ({
    skillId: id,
    name: SKILL_DEFS[id].name,
    desc: skillUpgradeDescription(id),
    color: SKILL_DEFS[id].color,
    apply: () => upgradeSkill(id)
  }));
  gameState = "levelup";
}

function drawLevelUp() {
  overlay(); titleText("SISTEMA EVOLUÍDO", H / 2 - 135, 30);
  fill(190, 220, 235); textAlign(CENTER); textSize(13); text("ESCOLHA UMA HABILIDADE PARA APRIMORAR", W / 2, H / 2 - 95);
  let count = upgradeChoices.length, cardW = min(220, 700 / max(1, count)), gap = 15;
  let total = count * cardW + max(0, count - 1) * gap, startX = (W - total) / 2, y = H / 2 - 55;
  for (let i = 0; i < count; i++) {
    let u = upgradeChoices[i], x = startX + i * (cardW + gap), col = u.color;
    let hover = isInside(mouseX, mouseY, x, y, cardW, 160);
    stroke(col[0], col[1], col[2], hover ? 255 : 145); fill(col[0], col[1], col[2], hover ? 35 : 12); rect(x, y, cardW, 160, 9);
    noStroke(); fill(col); textAlign(CENTER); textSize(12); text("[" + (i + 1) + "]", x + cardW / 2, y + 28);
    textSize(14); text(u.name, x + cardW / 2, y + 67);
    fill(195, 215, 230); textSize(10); text(u.desc, x + cardW / 2, y + 105);
    fill(135, 160, 185); textSize(10); text("NÍVEL " + player.skills[u.skillId].level + "/10 → " + (player.skills[u.skillId].level + 1) + "/10", x + cardW / 2, y + 135);
  }
  fill(150, 185, 205); textSize(11); text("TOQUE/CLIQUE EM UMA CARTA OU PRESSIONE 1, 2 OU 3", W / 2, y + 195); textAlign(LEFT);
}

function drawEvolution() {
  overlay();
  let def = SKILL_DEFS[pendingEvolutionSkill];
  titleText("EVOLUÇÃO DESBLOQUEADA", H / 2 - 145, 28);
  fill(190, 220, 235); textAlign(CENTER); textSize(13);
  text(def.name + " — escolha apenas um caminho permanente", W / 2, H / 2 - 105);
  let count = def.evolutions.length, cardW = 220, gap = 15;
  let startX = (W - (count * cardW + (count - 1) * gap)) / 2, y = H / 2 - 65;
  for (let i = 0; i < count; i++) {
    let option = def.evolutions[i], x = startX + i * (cardW + gap), col = def.color;
    let hover = isInside(mouseX, mouseY, x, y, cardW, 190);
    stroke(col[0], col[1], col[2], hover ? 255 : 145);
    fill(col[0], col[1], col[2], hover ? 38 : 12); rect(x, y, cardW, 190, 9);
    noStroke(); fill(col); textAlign(CENTER); textSize(12); text("[" + (i + 1) + "]", x + cardW / 2, y + 30);
    textSize(14); text(option.name, x + cardW / 2, y + 75);
    fill(195, 215, 230); textSize(11); text(option.desc, x + cardW / 2, y + 120);
    fill(125, 160, 185); textSize(10); text("ESCOLHA PERMANENTE", x + cardW / 2, y + 163);
  }
  textAlign(LEFT);
}

function drawCharacterSelect() {
  overlay(); titleText("ESCOLHA SUA CLASSE", 65, 30);
  fill(180, 205, 220); textAlign(CENTER); textSize(12); text("Cada classe possui atributos e habilidades próprios.", W / 2, 95);
  const ids = Object.keys(CLASS_DEFS);
  const positions = [ [105, 135], [500, 135], [105, 345], [500, 345] ];
  for (let i = 0; i < ids.length; i++) {
    let id = ids[i], c = CLASS_DEFS[id], [x, y] = positions[i], chosen = selectedClassId === id;
    stroke(c.color[0], c.color[1], c.color[2], chosen ? 255 : 115);
    strokeWeight(chosen ? 3 : 1); fill(c.color[0], c.color[1], c.color[2], chosen ? 32 : 10); rect(x, y, 350, 175, 10);
    noStroke(); fill(c.color); textAlign(LEFT); textSize(17); text(c.name, x + 18, y + 28);
    fill(225, 235, 245); textSize(11); text(c.tagline, x + 18, y + 49);
    let mods = c.modifiers || {};
    let shownHp = c.hp + (mods.maxHp || 0);
    let shownDamage = Math.round(c.damage * (mods.damage || 1));
    let shownSpeed = Math.round(c.speed * (mods.speed || 1));
    fill(175, 200, 215); textSize(10); text("HP " + shownHp + "   DANO " + shownDamage + "   VEL. " + shownSpeed, x + 18, y + 72);
    text("ATIVA: " + c.activeName, x + 18, y + 97);
    text("PASSIVA: " + c.passiveName, x + 18, y + 119);
    fill(195, 215, 230); textSize(9); text(c.description, x + 18, y + 145);
    if (chosen) { fill(c.color); textAlign(RIGHT); textSize(10); text("SELECIONADO", x + 332, y + 25); }
  }
  drawButton(W / 2 - 115, H - 78, 230, 48, "CONFIRMAR E JOGAR", COLORS.cyan);
  fill(135, 165, 185); textAlign(CENTER); textSize(10); text("Toque em um cartão para selecionar.", W / 2, H - 92); textAlign(LEFT);
}

function touchStarted(evt) {
  initAudio();
  lastTouchInputAt = millis();
  let p = null;
  if (evt && evt.changedTouches && evt.changedTouches.length && canvasElement) {
    let t = evt.changedTouches[0];
    p = clientToGame(t.clientX, t.clientY);
  } else if (touches && touches.length) {
    p = { x: touches[0].x, y: touches[0].y };
  }
  if (gameState === "playing" && p && isInside(p.x, p.y, W - 82, 18, 60, 60)) {
    gameState = "paused";
    touchFire = false;
    touchMoveX = 0;
    touchMoveY = 0;
    return false;
  }
  if (gameState !== "playing") {
    if (p) handlePointerPress(p.x, p.y);
  } else {
    updateTouchControls();
  }
  return false;
}

function touchMoved() {
  if (gameState === "playing") updateTouchControls();
  return false;
}

function touchEnded() {
  updateTouchControls();
  if (!touches || touches.length === 0) {
    touchJoystickId = null; activeTouchId = null;
    touchMoveX = 0; touchMoveY = 0; touchFire = false;
  }
  return false;
}

function updateTouchControls() {
  let joystickTouch = null;
  let firingTouch = null;
  touchFire = false;
  if (!touches) return;

  for (let i = 0; i < touches.length; i++) {
    let t = touches[i];
    let id = t.id !== undefined ? t.id : (t.identifier !== undefined ? t.identifier : i);
    let tx = t.x, ty = t.y;

    if (activeTouchId !== null && id === activeTouchId) continue;
    if (isInside(tx, ty, W - 155, H - 285, 130, 90)) {
      if (activeTouchId === null) { activeTouchId = id; activateClassAbility(); }
      continue;
    }
    if (tx > W * 0.48) firingTouch = t;
    else if (touchJoystickId === null || id === touchJoystickId) {
      if (touchJoystickId === null) { touchJoystickId = id; touchOriginX = tx; touchOriginY = ty; }
      if (id === touchJoystickId) joystickTouch = t;
    }
  }

  if (firingTouch) {
    touchFire = true; touchAimX = firingTouch.x; touchAimY = firingTouch.y;
  }
  if (joystickTouch) {
    let dx = joystickTouch.x - touchOriginX, dy = joystickTouch.y - touchOriginY;
    let mag = Math.hypot(dx, dy);
    if (mag > 55) { dx = dx / mag * 55; dy = dy / mag * 55; }
    touchMoveX = dx / 55; touchMoveY = dy / 55;
  } else {
    let stillPresent = touches.some((t, i) => (t.id !== undefined ? t.id : (t.identifier !== undefined ? t.identifier : i)) === touchJoystickId);
    if (!stillPresent) { touchJoystickId = null; touchMoveX = 0; touchMoveY = 0; }
  }
  if (!touches.some((t, i) => (t.id !== undefined ? t.id : (t.identifier !== undefined ? t.identifier : i)) === activeTouchId)) activeTouchId = null;
}

function drawTouchControls() {
  if (!isTouchDevice || gameState !== "playing") return;
  let baseX = touchJoystickId !== null ? touchOriginX : 105;
  let baseY = touchJoystickId !== null ? touchOriginY : H - 105;
  noFill(); stroke(65, 245, 255, 100); strokeWeight(3); circle(baseX, baseY, 110);
  let knobX = baseX + touchMoveX * 35, knobY = baseY + touchMoveY * 35;
  fill(65, 245, 255, 65); stroke(65, 245, 255); circle(knobX, knobY, 45);
  noFill(); stroke(255, 65, 210, 120); circle(W - 105, H - 105, 110);
  noStroke(); fill(255, 65, 210); textAlign(CENTER, CENTER); textSize(13); text("ATIRAR", W - 105, H - 105);
  let c = CLASS_DEFS[player.classId].color;
  stroke(c[0], c[1], c[2], 180); fill(c[0], c[1], c[2], 25); circle(W - 90, H - 244, 76);
  noStroke(); fill(c); textSize(10); text("ATIVO", W - 90, H - 248);
  fill(220); textSize(9); text(player.activeCooldown > 0 ? player.activeCooldown.toFixed(1) + "s" : "PRONTO", W - 90, H - 232);
  textAlign(LEFT);
}

function mousePressed() {
  initAudio();
  // Evita que o clique sintético do navegador duplique o toque tratado acima.
  if (millis() - lastTouchInputAt < 350) return false;
  handlePointerPress(mouseX, mouseY);
  return false;
}

function handlePointerPress(px, py) {
  if (gameState === "menu") {
    if (isInside(px, py, W / 2 - 112, H / 2 - 18, 224, 52)) gameState = "select";
    return;
  }
  if (gameState === "select") {
    const ids = Object.keys(CLASS_DEFS), positions = [[105,135],[500,135],[105,345],[500,345]];
    for (let i = 0; i < ids.length; i++) {
      let [x,y] = positions[i];
      if (isInside(px,py,x,y,350,175)) { selectedClassId = ids[i]; return; }
    }
    if (isInside(px,py,W/2-115,H-78,230,48)) { resetGame(); gameState = "playing"; }
    return;
  }
  if (gameState === "paused") {
    if (isInside(px,py,W/2-105,H-78,210,48)) gameState = "playing";
    return;
  }
  if (gameState === "playing") {
    if (isInside(px,py,W-82,18,60,60)) { gameState = "paused"; touchFire = false; return; }
    if (isInside(px,py,W-155,H-285,130,90)) { activateClassAbility(); return; }
    return;
  }
  if (gameState === "gameover") {
    if (isInside(px,py,W/2-110,H/2+105,220,46)) { resetGame(); gameState = "playing"; }
    else if (isInside(px,py,W/2-160,H/2+65,320,35)) window.open(FORM_URL,"_blank");
    return;
  }
  if (gameState === "levelup") {
    let count = upgradeChoices.length, cardW = min(220,700/max(1,count)), gap=15;
    let total=count*cardW+max(0,count-1)*gap, startX=(W-total)/2, y=H/2-55;
    for(let i=0;i<count;i++){ let x=startX+i*(cardW+gap); if(isInside(px,py,x,y,cardW,160)){ chooseUpgrade(i); return; } }
    return;
  }
  if (gameState === "evolution") {
    let count=3, cardW=220, gap=15, startX=(W-(count*cardW+(count-1)*gap))/2, y=H/2-65;
    for(let i=0;i<count;i++){ let x=startX+i*(cardW+gap); if(isInside(px,py,x,y,cardW,190)){ chooseEvolution(i); return; } }
  }
}

function keyPressed() {
  initAudio();
  if (keyCode === ESCAPE) {
    if (gameState === "playing") gameState = "paused";
    else if (gameState === "paused") gameState = "playing";
    return false;
  }
  if ((key === "q" || key === "Q" || keyCode === 32) && gameState === "playing") { activateClassAbility(); return false; }
  if (gameState === "levelup") {
    if (key === "1") chooseUpgrade(0);
    if (key === "2") chooseUpgrade(1);
    if (key === "3") chooseUpgrade(2);
  } else if (gameState === "evolution") {
    if (key === "1") chooseEvolution(0);
    if (key === "2") chooseEvolution(1);
    if (key === "3") chooseEvolution(2);
  } else if (gameState === "gameover" && keyCode === ENTER) {
    resetGame(); gameState = "playing";
  } else if (gameState === "menu" && keyCode === ENTER) {
    gameState = "select";
  }
}

function chooseUpgrade(index) {
  let choice = upgradeChoices[index];
  if (!choice || !player || gameState !== "levelup") return;
  upgradeChoices = [];
  upgradeSkill(choice.skillId);
  if (gameState === "playing") processPendingLevelUp();
  playTone(850, 0.15, "sine", 0.045);
  burst(player.x, player.y, COLORS.cyan, 20, 150);
}

// --------------------------------------------------
// SISTEMAS DE CLASSES, HABILIDADES E CHEFES
// --------------------------------------------------
function isInside(x, y, rx, ry, rw, rh) { return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh; }
function clientToGame(clientX, clientY) {
  if (!canvasElement || !canvasElement.elt) return { x: 0, y: 0 };
  let r = canvasElement.elt.getBoundingClientRect();
  return { x: (clientX - r.left) * W / r.width, y: (clientY - r.top) * H / r.height };
}
function evolutionName(skillId, evolutionId) {
  let def = SKILL_DEFS[skillId];
  let found = def && def.evolutions.find(e => e.id === evolutionId);
  return found ? found.name : "Sem evolução escolhida";
}
function skillUpgradeDescription(id) {
  const descriptions = {
    shot: "+12% de velocidade dos projéteis",
    fire: "Aumenta a frequência de disparo",
    damage: "Aumenta o dano dos projéteis",
    mobility: "Aumenta a velocidade de movimento",
    active: "Fortalece a habilidade ativa da classe",
    passive: "Melhora a capacidade passiva e defensiva"
  };
  return descriptions[id] || "Aprimora a habilidade";
}
function upgradeSkill(id) {
  let skill = player.skills[id];
  if (!skill || skill.level >= MAX_SKILL_LEVEL) { gameState = "playing"; return; }
  skill.level++;
  if (id === "shot") {
    player.bulletSpeed = min(900, player.bulletSpeed * 1.035);
    if (skill.level % 3 === 0) player.multishot = min(4, player.multishot + 1);
  }
  if (id === "fire") player.fireRate = max(0.065, player.fireRate * 0.955);
  if (id === "damage") player.damage = min(150, player.damage * 1.065);
  if (id === "mobility") player.speed = min(390, player.speed + 6);
  if (id === "active") {
    player.activePower += 0.055;
    player.activeCooldownMultiplier = max(0.65, player.activeCooldownMultiplier * 0.97);
  }
  if (id === "passive") { player.damageReduction = min(0.45, player.damageReduction + 0.012); player.maxHp += 5; player.hp = min(player.maxHp, player.hp + 5); }
  if (skill.level === MAX_SKILL_LEVEL) {
    pendingEvolutionSkill = id;
    gameState = "evolution";
  } else gameState = "playing";
}
function chooseEvolution(index) {
  if (gameState !== "evolution" || !pendingEvolutionSkill) return;
  let skill = player.skills[pendingEvolutionSkill];
  let option = SKILL_DEFS[pendingEvolutionSkill].evolutions[index];
  if (!skill || !option || skill.evolution) return;
  let skillId = pendingEvolutionSkill;
  skill.evolution = option.id;
  player.evolutions[skillId] = option.id;
  applyEvolutionEffect(skillId, option.id);
  pendingEvolutionSkill = null;
  gameState = "playing";
  processPendingLevelUp();
  playTone(980, 0.22, "sine", 0.05);
  burst(player.x, player.y, SKILL_DEFS[skillId].color, 26, 180);
}
function applyEvolutionEffect(skillId, id) {
  if (skillId === "fire") {
    if (id === "focus") { player.damage *= 1.08; }
    if (id === "overdrive") player.fireRate = max(0.055, player.fireRate * 0.80);
  }
  if (skillId === "mobility" && id === "quickdash") player.activeCooldownMultiplier = max(0.55, player.activeCooldownMultiplier * 0.82);
  if (skillId === "passive" && id === "barrier") player.damageReduction = min(0.55, player.damageReduction + 0.10);
  if (skillId === "active" && id === "cooldown") player.activeCooldownMultiplier = max(0.55, player.activeCooldownMultiplier * 0.78);
  if (skillId === "active" && id === "power") player.activePower *= 1.35;
  if (skillId === "active" && id === "area") player.activeRadius *= 1.35;
}
function gainXP(amount) {
  if (player.level >= MAX_PLAYER_LEVEL) return;
  player.xp += amount;
  if (gameState === "playing") processPendingLevelUp();
}
function processPendingLevelUp() {
  if (gameState !== "playing" || player.level >= MAX_PLAYER_LEVEL) return;
  if (player.xp >= player.nextXp) {
    player.xp -= player.nextXp;
    player.level = min(MAX_PLAYER_LEVEL, player.level + 1);
    player.nextXp = ceil(player.nextXp * 1.45);
    if (player.level < MAX_PLAYER_LEVEL) openLevelUp();
    else player.xp = 0;
  }
}
function spawnEnemyBullet(x, y, angle, speed, damage, radius = 6) {
  enemyBullets.push({ x: x + cos(angle) * 20, y: y + sin(angle) * 20, vx: cos(angle) * speed, vy: sin(angle) * speed, r: radius, damage, life: 3.2 });
}
function damagePlayer(amount, source) {
  if (player.invulnerable > 0 || gameState !== "playing") return false;
  if (player.evolutions.mobility === "evade" && random() < 0.20) {
    player.invulnerable = 0.22; burst(player.x, player.y, [150, 210, 255], 8, 100); return false;
  }
  let reduction = player.damageReduction;
  if (player.shieldTimer > 0) reduction = max(reduction, 0.78);
  amount *= 1 - constrain(reduction, 0, 0.75);
  player.hp -= amount;
  player.invulnerable = player.shieldTimer > 0 ? 0.25 : 0.65;
  shake = max(shake, 7);
  burst(player.x, player.y, COLORS.red, 10, 150);
  playTone(115, 0.10, "sawtooth", 0.045);
  if (player.evolutions.passive === "retaliate" && source && typeof source.hp === "number") {
    source.hp -= player.damage * 0.25;
    if (source.hp <= 0) killEnemy(source);
  }
  if (player.hp <= 0) { player.hp = 0; gameState = "gameover"; }
  return true;
}
function damageEnemy(enemy, amount, source) {
  if (!enemy || !enemies.includes(enemy)) return;
  enemy.hp -= amount;
  if (enemy.hp <= 0) killEnemy(enemy);
}
function damageArea(x, y, radius, amount, excluded) {
  for (let e of [...enemies]) {
    if (e !== excluded && dist(x, y, e.x, e.y) <= radius + e.r) damageEnemy(e, amount, "area");
  }
  burst(x, y, [255, 145, 65], 16, 180);
}
function killEnemy(enemy) {
  let index = enemies.indexOf(enemy);
  if (index < 0) return;
  score += enemy.value;
  gainXP(1);
  pickups.push({ x: enemy.x, y: enemy.y, r: 6, phase: random(TWO_PI), magnetized: false });
  burst(enemy.x, enemy.y, enemy.isBoss ? enemy.color : (enemy.type === "fast" ? COLORS.yellow : COLORS.pink), enemy.isBoss ? 60 : 18, enemy.isBoss ? 320 : 210);
  if (enemy.isBoss) awardBossReward(enemy);
  enemies.splice(index, 1);
}
function updateBossSystem(dt) {
  if (regenActive) {
    regenTimer -= dt;
    if (regenTimer <= 0) {
      player.hp = min(player.maxHp, player.hp + 5);
      regenTimer += 20;
      burst(player.x, player.y, COLORS.green, 7, 90);
    }
  }
  if (!enemies.some(e => e.isBoss) && score >= nextBossScore) {
    spawnBossForSequence();
    nextBossScore += BOSS_SCORE_INTERVAL;
  }
}
function spawnBossForSequence() {
  let def = BOSS_ROTATION[bossSequenceIndex % BOSS_ROTATION.length];
  let cycle = floor(bossSequenceIndex / BOSS_ROTATION.length);
  let scale = 1 + cycle * 0.18 + min(elapsed / 420, 0.35);
  let side = floor(random(4));
  let x = side === 1 ? W + 85 : side === 3 ? -85 : random(W);
  let y = side === 0 ? -85 : side === 2 ? H + 85 : random(H);
  let e = {
    x, y, type: def.type, isBoss: true, bossId: def.id, name: def.name,
    r: def.radius, hp: def.hp * scale, maxHp: def.hp * scale,
    speed: def.speed, damage: def.damage + cycle * 2, value: 500 + cycle * 100,
    color: def.color.slice(), phase: 0, attackState: "approach",
    attackTimer: 1.2, fireTimer: 1.5, summonTimer: 7, summonLimit: 9,
    dashVX: 0, dashVY: 0, dashSpeed: 430, orbitDirection: 1,
    burstCount: 0
  };
  enemies.push(e);
  bossSequenceIndex++;
  enemyBullets = [];
  shake = 14;
  playTone(90, 0.55, "sawtooth", 0.07);
}
function updateBossBehavior(e, dt, dx, dy, d, nx, ny) {
  e.phase += dt * 1.25;
  if (e.bossId === "arauto") {
    e.x += nx * e.speed * dt; e.y += ny * e.speed * dt;
    e.summonTimer -= dt;
    if (e.summonTimer <= 0) {
      let count = enemies.filter(other => other.summoned).length;
      let amount = min(3, max(0, e.summonLimit - count));
      for (let i = 0; i < amount; i++) spawnEnemy("normal", true, e);
      e.summonTimer = 7;
    }
  } else if (e.bossId === "titan") {
    if (e.attackState === "approach") {
      if (d > 175) { e.x += nx * e.speed * dt; e.y += ny * e.speed * dt; }
      e.attackTimer -= dt;
      if (d < 300 && e.attackTimer <= 0) { e.attackState = "windup"; e.attackTimer = 0.9; e.dashVX = nx; e.dashVY = ny; }
    } else if (e.attackState === "windup") {
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) { e.attackState = "dash"; e.attackTimer = 0.72; }
    } else if (e.attackState === "dash") {
      e.x += e.dashVX * 310 * dt; e.y += e.dashVY * 310 * dt;
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) {
        e.attackState = "recovery"; e.attackTimer = 1.35;
        for (let i = 0; i < 12; i++) spawnEnemyBullet(e.x, e.y, i * TWO_PI / 12, 190, 12, 5);
      }
    } else { e.attackTimer -= dt; if (e.attackTimer <= 0) { e.attackState = "approach"; e.attackTimer = 1.0; } }
  } else if (e.bossId === "artilheiro") {
    let move = d > 330 ? 0.55 : d < 245 ? -0.6 : 0;
    e.x += nx * e.speed * move * dt; e.y += ny * e.speed * move * dt;
    e.fireTimer -= dt;
    if (e.attackState === "approach" && e.fireTimer <= 0) { e.attackState = "aim"; e.attackTimer = 0.85; e.aimAngle = atan2(dy, dx); }
    else if (e.attackState === "aim") {
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) {
        for (let a of [-0.32,-0.16,0,0.16,0.32]) spawnEnemyBullet(e.x,e.y,e.aimAngle+a,285,e.damage,7);
        e.attackState = "approach"; e.fireTimer = 2.0;
      }
    }
  } else if (e.bossId === "espectro") {
    if (e.attackState === "approach") {
      let vx = nx * 0.55 + (-ny) * e.orbitDirection * 0.85;
      let vy = ny * 0.55 + nx * e.orbitDirection * 0.85;
      let m = max(1, Math.hypot(vx,vy)); e.x += vx/m*e.speed*dt; e.y += vy/m*e.speed*dt;
      e.attackTimer -= dt;
      if (d < 390 && e.attackTimer <= 0) { e.attackState = "windup"; e.attackTimer = 0.62; e.dashVX = nx; e.dashVY = ny; }
    } else if (e.attackState === "windup") {
      e.attackTimer -= dt; if (e.attackTimer <= 0) { e.attackState = "dash"; e.attackTimer = 0.52; }
    } else if (e.attackState === "dash") {
      e.x += e.dashVX * 560 * dt; e.y += e.dashVY * 560 * dt;
      e.attackTimer -= dt; if (e.attackTimer <= 0) { e.attackState = "recovery"; e.attackTimer = 0.7; }
    } else { e.attackTimer -= dt; if (e.attackTimer <= 0) { e.attackState = "approach"; e.attackTimer = 1.8; e.orbitDirection *= -1; } }
  } else if (e.bossId === "guardiao") {
    if (d > 210) { e.x += nx * e.speed * dt; e.y += ny * e.speed * dt; }
    if (e.attackState !== "windup") {
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) { e.attackState = "windup"; e.attackTimer = 0.85; }
    } else {
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) {
        for (let i = 0; i < 10; i++) spawnEnemyBullet(e.x, e.y, i * TWO_PI / 10, 175, 14, 6);
        let summoned = enemies.filter(other => other.summoned).length;
        if (summoned < 6) { spawnEnemy("protector", true, e); spawnEnemy("normal", true, e); }
        e.attackState = "approach";
        e.attackTimer = 5.5;
      }
    }
  }
  e.x = constrain(e.x, -90, W + 90); e.y = constrain(e.y, -90, H + 90);
}
function drawBoss(e) {
  let pulse = 1 + sin(e.phase) * 0.06;
  noStroke(); fill(e.color[0], e.color[1], e.color[2], 25); circle(e.x, e.y, e.r * 3.1 * pulse);
  fill(e.color[0], e.color[1], e.color[2], 50); circle(e.x, e.y, e.r * 2.15 * pulse);
  if (e.attackState === "windup" || e.attackState === "aim" || (e.bossId === "arauto" && e.summonTimer < 1.2)) {
    noFill(); stroke(e.color[0], e.color[1], e.color[2], 185); strokeWeight(3);
    if (e.bossId === "titan" || e.bossId === "espectro") line(e.x, e.y, e.x + e.dashVX * 230, e.y + e.dashVY * 230);
    else if (e.bossId === "artilheiro") line(e.x, e.y, e.x + cos(e.aimAngle || 0) * 520, e.y + sin(e.aimAngle || 0) * 520);
    else circle(e.x, e.y, e.r * 3.3);
  }
  push(); translate(e.x,e.y); rotate(e.phase * 0.28); rectMode(CENTER);
  stroke(e.color[0],e.color[1],e.color[2]); strokeWeight(5); fill(18,10,30,245);
  if (e.bossId === "titan") rect(0,0,e.r*1.8,e.r*1.8,12);
  else if (e.bossId === "artilheiro") { beginShape(); for(let a=0;a<TWO_PI;a+=TWO_PI/4) vertex(cos(a)*e.r,sin(a)*e.r); endShape(CLOSE); line(-e.r,0,e.r,0); }
  else if (e.bossId === "espectro") { beginShape(); for(let a=0;a<TWO_PI;a+=TWO_PI/3) vertex(cos(a)*e.r,sin(a)*e.r); endShape(CLOSE); }
  else if (e.bossId === "guardiao") { beginShape(); for(let a=0;a<TWO_PI;a+=TWO_PI/6) vertex(cos(a)*e.r,sin(a)*e.r); endShape(CLOSE); circle(0,0,e.r*0.75); }
  else { beginShape(); for(let a=0;a<TWO_PI;a+=TWO_PI/8) vertex(cos(a)*e.r,sin(a)*e.r); endShape(CLOSE); circle(0,0,e.r*0.42); }
  noStroke(); fill(e.color); circle(0,0,14); pop();
}
function awardBossReward(boss) {
  magnetizeAllPickups();
  if (boss.bossId === "arauto") { regenActive = true; regenTimer = 20; }
  else if (boss.bossId === "titan") { player.maxHp = min(250, player.maxHp + 25); player.hp = min(player.maxHp, player.hp + 25); }
  else if (boss.bossId === "artilheiro") { player.fireRate = max(0.06, player.fireRate * 0.92); }
  else if (boss.bossId === "espectro") { player.speed = min(420, player.speed + 22); }
  else if (boss.bossId === "guardiao") { player.hp = min(player.maxHp, player.hp + 35); gainXP(3); }
}
function magnetizeAllPickups() { for (let p of pickups) p.magnetized = true; }
function updateClassAbilityTimers(dt) {
  player.activeCooldown = max(0, player.activeCooldown - dt);
  player.shieldTimer = max(0, player.shieldTimer - dt);
  player.activeDuration = max(0, player.activeDuration - dt);
}
function activateClassAbility() {
  if (gameState !== "playing" || player.activeCooldown > 0) return;
  const cls = CLASS_DEFS[player.classId];
  let cd = ({ mage: 12, bomber: 10, paladin: 14, mercenary: 8 })[player.classId];
  cd *= player.activeCooldownMultiplier || 1;
  player.activeCooldown = cd;
  let aimX = touchFire ? touchAimX : mouseX, aimY = touchFire ? touchAimY : mouseY;
  let radius = 145 * player.activeRadius;
  if (cls.active === "nova") {
    damageArea(player.x, player.y, radius, 82 * player.activePower, null);
    burst(player.x, player.y, cls.color, 32, 250);
  } else if (cls.active === "bomb") {
    let a = atan2(aimY - player.y, aimX - player.x);
    let tx = constrain(player.x + cos(a) * 240, 25, W - 25);
    let ty = constrain(player.y + sin(a) * 240, 25, H - 25);
    damageArea(tx, ty, radius * player.explosionRadius, 135 * player.activePower, null);
  } else if (cls.active === "shield") {
    player.shieldTimer = 3.8 * player.activePower;
    burst(player.x, player.y, cls.color, 20, 150);
  } else if (cls.active === "dash") {
    let dx = touchMoveX, dy = touchMoveY;
    if (Math.hypot(dx,dy) < 0.2) { let a=atan2(aimY-player.y,aimX-player.x); dx=cos(a); dy=sin(a); }
    let m=max(1,Math.hypot(dx,dy)); player.dashVX=dx/m; player.dashVY=dy/m;
    player.dashTimer=0.34; player.invulnerable=max(player.invulnerable,0.42);
    burst(player.x,player.y,cls.color,12,180);
  }
  playTone(300, 0.20, "triangle", 0.055);
}

function initAudio() {
  if (!soundEnabled) return;

  try {
    if (!audioCtx) {
      let AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      if (AudioContextClass) audioCtx = new AudioContextClass();
    }

    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  } catch (e) {
    // O jogo continua funcionando sem áudio.
  }
}

function playTone(freq, duration, type, volume) {
  if (!soundEnabled || !audioCtx) return;

  try {
    let osc = audioCtx.createOscillator();
    let gain = audioCtx.createGain();
    let now = audioCtx.currentTime;

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(
      max(40, freq * 0.65), now + duration
    );

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(
      0.001, now + duration
    );

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now);
    osc.stop(now + duration);
  } catch (e) {
    // Falha de áudio não interrompe a partida.
  }
}


