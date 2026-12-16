/*
  Aero Boy
  Jogo de sobrevivência futurista com p5.js
  Controles: WASD/setas, mouse, clique, Q/espaço e ESC.

  VERSÃO 0.4.0
  - MIRA AUTOMÁTICA REMOVIDA: o tiro sai só enquanto você segura o mouse (ou o dedo),
    na direção do cursor. Existe um retículo mostrando a direção do disparo.
  - MENU NOVO: "HABILIDADES" lista todas as habilidades e suas evoluções, mais as
    melhorias extras; "COMO JOGAR" explica controles, classes e chefes.
  - Chefe voltou para a cada 5.000 pontos.
  - Dificuldade aumentada: horda maior e mais rápida, inimigos mais resistentes e
    especiais aparecem mais cedo, escala por pontuação e tempo mais agressiva.

  VERSÃO 0.3.0 — REBALANCEAMENTO
  - Hordas mais leves no início: limite 8 inimigos, tipos especiais só depois de 400 pontos,
    vida e dano dos inimigos menores e escala mais suave.
  - Munição infinita: o tiro sai sozinho, com mira automática; segurar o mouse mira na mão.
  - Curva de XP mais generosa e +6 de vida máxima por nível (antes o HP nunca subia).
  - Novas opções de upgrade (Blindagem, Cadência, Dano, Míssil guiado, Ímã de XP, Reparo).
  - BUG CORRIGIDO: a 1ª melhoria de "Tiro múltiplo" não dava projétil nenhum
    (o bônus só vinha em níveis pares). Agora o nível 1 já adiciona 1 projétil.
  - BUG CORRIGIDO: "Munição perfurante" não tinha efeito; agora soma perfuração de verdade.
  - BUG CORRIGIDO: o chefe ARTILHEIRO travava parado quando o jogador chegava perto e
    nunca atirava. Agora ele recua e continua atacando.
  - Chefes: aviso de 8 s com a arena se limpando, vida e dano calibrados por simulação,
    hitbox de contato menor que o desenho, dano de contato reduzido.
  - Chefe derrotado: cura 25%, +1 nível na hora e recompensa própria.
*/

const W = 960;
const H = 640;

// Área de jogo usada de fato. No computador é 960x640; no celular a mesma proporção em
// pixels menores (o navegador amplia), então personagens, botões e controles ficam maiores
// e mais fáceis de tocar.
const isMobileView =
  (typeof window !== "undefined") &&
  ((typeof navigator !== "undefined" && navigator.maxTouchPoints > 0) ||
   ("ontouchstart" in window));
const VIEW_SCALE = isMobileView ? 0.68 : 1;
const VIEW_W = Math.round(W * VIEW_SCALE);
const VIEW_H = Math.round(H * VIEW_SCALE);

// CONFIGURAÇÕES DA VERSÃO E PROGRESSÃO
const GAME_VERSION = "0.4.0";
const MAX_PLAYER_LEVEL = 90;
const MAX_SKILL_LEVEL = 10;
const BOSS_SCORE_INTERVAL = 5000;
const BOSS_FIRST_SPAWN_DELAY = 8;      // segundos de respiro (e de limpeza da arena) antes do chefe

let canvasElement = null;
let selectedClassId = "mercenary";
let nextBossScore = BOSS_SCORE_INTERVAL;
let bossSequenceIndex = 0;
let bossPendingTimer = -1;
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
    hp: 90, speed: 230, damage: 30, fireRate: 0.21,
    activeName: "NOVA ARCANA", activeDesc: "Pulso de energia ao redor do jogador.",
    passiveName: "FOCO ARCANO", passiveDesc: "+18% de dano; -8% de velocidade.",
    color: [105, 125, 255], active: "nova",
    modifiers: { damage: 1.18, speed: 0.92, fireRate: 1.0 }
  },
  bomber: {
    name: "BOMBARDEIRO", tagline: "Explosão e dano em grupo",
    description: "Especialista em detonações; ataques lentos, mas contundentes.",
    hp: 110, speed: 220, damage: 33, fireRate: 0.25,
    activeName: "CARGA EXPLOSIVA", activeDesc: "Detona uma carga na direção da mira.",
    passiveName: "ESTOPIM", passiveDesc: "+25% no raio explosivo; -10% na frequência de tiro.",
    color: [255, 155, 65], active: "bomb",
    modifiers: { damage: 1.0, speed: 1.0, fireRate: 1.10, explosionRadius: 1.25 }
  },
  paladin: {
    name: "PALADINO", tagline: "Resistência e sobrevivência",
    description: "Suporta mais dano e pode erguer um escudo temporário.",
    hp: 150, speed: 205, damage: 25, fireRate: 0.25,
    activeName: "ESCUDO AEGIS", activeDesc: "Reduz fortemente o dano recebido por alguns segundos.",
    passiveName: "VIGOR", passiveDesc: "+45 de vida máxima e -18% de dano recebido; -10% de velocidade.",
    color: [90, 235, 170], active: "shield",
    modifiers: { damage: 0.94, speed: 0.90, fireRate: 1.0, damageReduction: 0.18, maxHp: 45 }
  },
  mercenary: {
    name: "MERCENÁRIO", tagline: "Mobilidade e cadência de tiro",
    description: "Move-se rapidamente e pressiona com disparos frequentes.",
    hp: 95, speed: 280, damage: 22, fireRate: 0.15,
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
      { id: "barrier", name: "Barreira", desc: "Reduz permanentemente parte do dano recebido." },
      { id: "retaliate", name: "Retaliação", desc: "Golpes recebidos devolvem dano ao agressor." },
      { id: "fortitude", name: "Fortitude", desc: "Aumenta a vida máxima e concede uma pequena cura." }
    ]
  },
  regen: {
    name: "Regeneração", color: [90, 255, 165],
    evolutions: [
      { id: "regen_fast", name: "Recuperação acelerada", desc: "Recupera 1 HP a cada 1,5 segundo." },
      { id: "regen_pulse", name: "Pulso vital", desc: "Recupera 8 HP a cada 10 segundos." },
      { id: "regen_emergency", name: "Reserva de emergência", desc: "Abaixo de 30% de vida, recupera 12 HP. Recarga de 25 segundos." }
    ]
  },
  multishot: {
    name: "Tiro múltiplo", color: [255, 185, 85],
    evolutions: [
      { id: "multi_fan", name: "Leque ampliado", desc: "Adiciona 2 projéteis por disparo, em leque." },
      { id: "multi_focus", name: "Rajada concentrada", desc: "Dispara 2 projéteis extras com menor dispersão." },
      { id: "multi_pierce", name: "Munição perfurante", desc: "Todos os projéteis atravessam 1 inimigo adicional." }
    ]
  }
};

// Upgrades de nível que NÃO são habilidades: opções extras que resolvem os problemas
// do começo (vida curta, cadência baixa, cura inexistente).
const BONUS_DEFS = {
  bonus_hp: { name: "Blindagem", desc: "+18 de vida máxima e cura 18 HP agora.", color: [120, 255, 200] },
  bonus_rate: { name: "Cadência", desc: "-8% no intervalo entre disparos.", color: [255, 225, 90] },
  bonus_damage: { name: "Sobrecarga de dano", desc: "+10% de dano em todos os projéteis.", color: [255, 120, 165] },
  bonus_missile: { name: "Míssil guiado", desc: "Dispara 1 míssil teleguiado a cada 1,6 s.", color: [255, 170, 90] },
  bonus_magnet: { name: "Ímã de XP", desc: "Coleta cristais de longe e +1 XP por cristal.", color: [150, 200, 255] },
  bonus_heal: { name: "Reparo", desc: "Recupera 35% da vida máxima.", color: [90, 255, 165] }
};

// Efeito final de cada evolução — os números aqui são os mesmos usados em applyEvolutionEffect().
const EVOLUTION_EFFECTS = {
  shot: {
    radial: "A cada 2,6 s um pulso de 8 projéteis ao redor do jogador (58% do dano cada).",
    duplicate: "Cada projétil vira dois, paralelos, com 72% do dano.",
    piercing: "Cada projétil atravessa até 3 inimigos."
  },
  fire: {
    burst: "A cada 3 disparos, uma rajada de 3 projéteis extras (60% do dano).",
    focus: "Dispersão cai de 0,13 para 0,05 rad e o dano sobe 8%.",
    overdrive: "Intervalo entre disparos 20% menor."
  },
  damage: {
    explosive: "Cada impacto explode em área (48 × raio de explosão) com 42% do dano.",
    burn: "Acertos queimam o inimigo por 2,6 s a 20% do dano por segundo.",
    critical: "18% de chance de causar dano dobrado."
  },
  mobility: {
    trail: "Movimentar-se libera pulsos elétricos que ferem quem está perto.",
    evade: "20% de chance de evitar completamente um golpe.",
    quickdash: "Recarga da habilidade de classe 18% menor."
  },
  active: {
    cooldown: "Recarga da habilidade 22% menor.",
    power: "Potência da habilidade +35%.",
    area: "Raio das habilidades em área +35%."
  },
  passive: {
    barrier: "+10% de redução de dano permanente.",
    retaliate: "Golpes recebidos devolvem dano ao agressor.",
    fortitude: "+20 de vida máxima e cura 20 HP na hora."
  },
  regen: {
    regen_fast: "Recupera 1 HP a cada 1,5 s.",
    regen_pulse: "Recupera 8 HP a cada 10 s.",
    regen_emergency: "Abaixo de 30% de vida recupera 12 HP (recarga de 25 s)."
  },
  multishot: {
    multi_fan: "+2 projéteis por disparo, em leque mais aberto (0,23 rad).",
    multi_focus: "+2 projéteis por disparo, quase sem dispersão (0,045 rad).",
    multi_pierce: "Todos os projéteis atravessam 1 inimigo adicional."
  }
};

const BOSS_ROTATION = [
  { id: "arauto", name: "ARAUTO", type: "boss_summoner", radius: 66, hitR: 46, hp: 2000, speed: 41.5, damage: 24, color: [255, 65, 110] },
  { id: "titan", name: "TITÃ DE CERCO", type: "boss_tank", radius: 60, hitR: 44, hp: 2400, speed: 38, damage: 27, color: [255, 145, 65] },
  { id: "artilheiro", name: "ARTILHEIRO VÓRTICE", type: "boss_shooter", radius: 54, hitR: 38, hp: 2200, speed: 44, damage: 17, color: [255, 195, 75] },
  { id: "espectro", name: "ESPECTRO", type: "boss_flanker", radius: 52, hitR: 36, hp: 2250, speed: 68, damage: 22, color: [185, 105, 255] },
  { id: "guardiao", name: "GUARDIÃO", type: "boss_protector", radius: 58, hitR: 42, hp: 2550, speed: 34, damage: 21, color: [80, 255, 175] }
];

const FORM_URL = "https://forms.gle/kUsXodRwYiZZPNaY6";

let gameState = "menu";

// ---- MODO ADMIN (testes) ----
const ADMIN_PASSWORD = "MZ19MR13";
let adminUnlocked = false;      // já digitou a senha certa nesta sessão
let adminMode = false;          // modo de teste ligado
let adminPassword = "";         // o que está sendo digitado
let adminMessage = "";
let adminTab = "skills";        // aba aberta no painel
let enemiesFrozen = false;      // inimigos parados (e não aparecem novos)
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
let mouseFire = false;
let touchAimX = W;
let touchAimY = H / 2;

// áreas de toque (coordenadas 960x640)
const PAUSE_X = W - 96, PAUSE_Y = 10, PAUSE_W = 86, PAUSE_H = 86;
const ABILITY_X = W - 175, ABILITY_Y = H - 315, ABILITY_W = 165, ABILITY_H = 120;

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
let slowMotionTimer = 0;
let healFlash = 0;
let comboDisplay = 0;

const COLORS = {
  cyan: [65, 245, 255],
  pink: [255, 65, 210],
  yellow: [255, 225, 90],
  red: [255, 65, 100],
  green: [90, 255, 165],
  white: [235, 250, 255]
};

function preload() {
  // O QR é opcional: se a imagem faltar (404 no GitHub Pages, nome diferente, etc.) o jogo
  // continua normalmente. Antes, uma falha aqui travava o preload e a tela ficava em branco.
  qrCode = loadImage("qrcode_docs.google.com.png", () => {}, () => { qrCode = null; });
}

function setup() {
  try { setupInner(); } catch (err) { showFatalError(err); }
}

function setupInner() {
  // No celular a "área de jogo" é menor, então tudo aparece maior e os controles ficam
  // mais fáceis de acertar com o dedo. No computador continua 960x640.
  canvasElement = createCanvas(VIEW_W, VIEW_H);
  pixelDensity(1);
  textFont("monospace");
  frameRate(60);
  fitCanvasToWindow();
  if (typeof document !== "undefined") {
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
    canvasElement.elt.style.webkitTapHighlightColor = "transparent";
    canvasElement.elt.style.webkitUserSelect = "none";
    canvasElement.elt.style.userSelect = "none";
    // evita que o navegador mobile "roube" o toque (scroll/zoom) e permite dois dedos ao mesmo tempo
    canvasElement.elt.addEventListener("touchstart", function (e) {
      if (e.cancelable) e.preventDefault();
      touchStarted(e);
    }, { passive: false });
    canvasElement.elt.addEventListener("touchmove", function (e) {
      if (e.cancelable) e.preventDefault();
      touchMoved(e);
    }, { passive: false });
    canvasElement.elt.addEventListener("touchend", function (e) {
      if (e.cancelable) e.preventDefault();
      touchEnded(e);
    }, { passive: false });
    canvasElement.elt.addEventListener("touchcancel", function (e) { touchEnded(e); }, { passive: false });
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
  // No celular a tela é pequena: usamos a largura toda (mesmo passando dos 960 px do desenho).
  // No computador, mantemos o tamanho original e reduzimos só se a janela for menor.
  let cssWidth = isTouchDevice ? vw : min(W, vw);
  // em pé, nunca deixamos passar da altura disponível (mantendo 3:2)
  if (cssWidth * H / W > vh) cssWidth = vh * W / H;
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
    pierceBonus: 0,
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
    regenTimer: 8,
    regenEmergencyCooldown: 0,
    // Extras do rebalanceamento
    pickupBonus: 0,
    magnetRadius: 95,
    missileTimer: 1.4,
    missileCount: 0,
    bonusLevels: {},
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
  spawnTimer = 1.2;
  nextBossScore = BOSS_SCORE_INTERVAL;
  bossSequenceIndex = 0;
  bossPendingTimer = -1;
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
  mouseFire = false;
  slowMotionTimer = 0;
  healFlash = 0;
  comboDisplay = 0;
  lastTrailTime = 0;
}

// Diagnóstico: se algo quebrar, a tela mostra o erro em vez de ficar em branco.
let lastError = null;

// Se algo falhar no setup/preload, a tela mostra o erro em vez de ficar em branco.
function showFatalError(err) {
  lastError = String((err && err.message) || err);
  if (typeof console !== "undefined") console.error(err);
  if (typeof document !== "undefined" && document.body && !document.getElementById("fatalError")) {
    let box = document.createElement("div");
    box.id = "fatalError";
    box.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;display:flex;align-items:center;" +
      "justify-content:center;padding:24px;font:14px/1.5 monospace;color:#ff6b8a;background:#050814;" +
      "text-align:center;z-index:99999;white-space:pre-wrap;";
    box.textContent = "O jogo não conseguiu iniciar:\n\n" + lastError +
      "\n\nAbra o console do navegador (F12) para ver o detalhe.";
    document.body.appendChild(box);
  }
}

function draw() {
  try { drawFrame(); }
  catch (err) {
    if (!lastError) { lastError = String(err && err.message || err); console.error(err); }
    noStroke(); fill(40, 0, 10, 235); rect(0, 0, W, H);
    fill(255, 120, 140); textAlign(CENTER, CENTER); textSize(16);
    text("ERRO NO JOGO", W / 2, H / 2 - 60);
    fill(235, 235, 245); textSize(11);
    text(lastError, W / 2, H / 2 - 20, W - 120, 120);
    fill(150, 200, 230); textSize(11);
    text("Recarregue a página. Se continuar, copie esta mensagem.", W / 2, H / 2 + 90);
    textAlign(LEFT);
  }
}

function drawFrame() {
  let dt = min(deltaTime / 1000, 0.033);
  drawBackground();

  if (gameState === "playing") updateGame(dt);

  // tudo é desenhado em coordenadas 960x640 e reduzido para a área real do canvas
  push();
  scale(VIEW_SCALE);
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
  if (gameState === "howto") drawHowTo();
  if (gameState === "skills") drawSkillLibrary();
  if (gameState === "select") drawCharacterSelect();
  if (gameState === "paused") drawPause();
  if (gameState === "levelup") drawLevelUp();
  if (gameState === "evolution") drawEvolution();
  if (gameState === "gameover") drawGameOver();
  if (gameState === "adminpass") drawAdminPrompt();
  if (gameState === "admin") { adminClickTargets = []; drawAdmin(); }
  pop();   // fim da escala do desenho
}

function drawBackground() {
  background(5, 8, 20);
  // garante o fundo até as bordas da área real do canvas
  noStroke(); fill(5, 8, 20);
  rect(0, 0, VIEW_W, VIEW_H);

  noStroke();
  for (let i = 8; i >= 1; i--) {
    fill(10, 25, 55, 4);
    ellipse(W / 2, H / 2, i * 145, i * 100);
  }

  stroke(35, 95, 125, 35);
  strokeWeight(1);

  let grid = 40;
  let offset = (elapsed * 12) % grid;

  for (let x = -grid + offset; x < W + grid; x += grid) line(x, 0, x, H);
  for (let y = -grid + offset; y < H + grid; y += grid) line(0, y, W, y);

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
  if (healFlash > 0) healFlash = max(0, healFlash - dt * 2);
  if (comboDisplay > 0) comboDisplay = max(0, comboDisplay - dt);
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

  // Míssil guiado (upgrade "Míssil guiado")
  if (player.missileCount > 0) {
    player.missileTimer -= dt;
    if (player.missileTimer <= 0 && enemies.length > 0) {
      fireMissiles(player.missileCount);
      player.missileTimer = max(0.6, 1.6 - player.missileCount * 0.12);
    }
  }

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

  // Regeneração básica: melhora a cada nível da habilidade própria.
  const regenSkill = player.skills.regen;
  if (regenSkill && regenSkill.level > 0) {
    player.regenTimer -= dt;
    if (player.regenTimer <= 0) {
      const interval = player.evolutions.regen === "regen_fast" ? 1.5 :
        max(2.5, 8 - (regenSkill.level - 1) * 0.55);
      const healing = player.evolutions.regen === "regen_pulse" ? 8 :
        1 + floor((regenSkill.level - 1) / 5);
      player.hp = min(player.maxHp, player.hp + healing);
      player.regenTimer += player.evolutions.regen === "regen_pulse" ? 10 : interval;
      if (healing > 0) burst(player.x, player.y, COLORS.green, 3, 45);
    }
    if (player.evolutions.regen === "regen_emergency") {
      player.regenEmergencyCooldown = max(0, player.regenEmergencyCooldown - dt);
      if (player.hp <= player.maxHp * 0.30 && player.regenEmergencyCooldown <= 0) {
        player.hp = min(player.maxHp, player.hp + 12);
        player.regenEmergencyCooldown = 25;
        burst(player.x, player.y, COLORS.green, 14, 110);
      }
    }
  }
}

// Mira: sempre na direção do mouse (ou do toque, no celular). Sem mira automática.
function computeAimAngle() {
  let manualX = touchFire ? touchAimX : mouseX;
  let manualY = touchFire ? touchAimY : mouseY;
  return atan2(manualY - player.y, manualX - player.x);
}

function fireMissiles(count) {
  let targets = [...enemies].sort((a, b) =>
    dist(player.x, player.y, a.x, a.y) - dist(player.x, player.y, b.x, b.y)).slice(0, count);
  for (let t of targets) {
    bullets.push({
      x: player.x, y: player.y, vx: 0, vy: 0, r: 5,
      damage: player.damage * 0.9, life: 2.6, pierce: 0, hitIds: [],
      homing: t, homingSpeed: 520, color: [255, 180, 90], trail: [255, 140, 60]
    });
  }
}

function updateShooting(dt) {
  // Munição infinita, mas o disparo é do jogador: segure o mouse (ou o dedo na tela) para atirar.
  if (gameState !== "playing") return;
  if (!mouseFire && !touchFire) return;
  if (player.fireTimer > 0) return;

  player.fireTimer = player.fireRate;

  let angle = computeAimAngle();

  let spread = player.evolutions.fire === "focus" ? 0.05 : 0.13;
  let count = player.multishot;
  if (player.evolutions.multishot === "multi_focus") spread = 0.045;
  if (player.evolutions.multishot === "multi_fan") spread = 0.23;

  function fireOne(a, multiplier = 1) {
    bullets.push({
      x: player.x + cos(a) * 19,
      y: player.y + sin(a) * 19,
      vx: cos(a) * player.bulletSpeed,
      vy: sin(a) * player.bulletSpeed,
      r: 4,
      damage: player.damage * multiplier,
      life: 1.5,
      pierce: (player.evolutions.shot === "piercing" ? 2 : 0) + (player.pierceBonus || 0),
      hitIds: []
    });
  }

  for (let i = 0; i < count; i++) {
    let a = angle + (i - (count - 1) / 2) * spread;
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

  playTone(440, 0.035, "square", 0.022);
  burst(player.x + cos(angle) * 20, player.y + sin(angle) * 20, COLORS.cyan, 2, 55);
}

function getNearestEnemyAngle() {
  if (enemies.length === 0) return 0;
  let nearest = enemies[0];
  let shortest = Infinity;
  for (let e of enemies) {
    let d = dist(player.x, player.y, e.x, e.y);
    if (d < shortest) { shortest = d; nearest = e; }
  }
  return atan2(nearest.y - player.y, nearest.x - player.x);
}

function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    let b = bullets[i];

    if (b.homing) {
      if (!enemies.includes(b.homing)) b.homing = null;
    }
    if (b.homing) {
      let a = atan2(b.homing.y - b.y, b.homing.x - b.x);
      let cur = Math.atan2(b.vy, b.vx) || a;
      let turn = atan2(sin(a - cur), cos(a - cur));
      let na = cur + constrain(turn, -7 * dt, 7 * dt);
      b.vx = cos(na) * b.homingSpeed;
      b.vy = sin(na) * b.homingSpeed;
    }

    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;

    if (b.life <= 0 || b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) {
      bullets.splice(i, 1);
    }
  }
}

// --------------------------------------------------
// INIMIGOS
// --------------------------------------------------

// Limite de inimigos: começa baixo (8) e sobe devagar.
function getEnemyLimit() {
  return min(30, 10 + floor(score / 1300) + floor(elapsed / 75));
}

// Dificuldade em duas fases: rampa suave até o primeiro chefe, depois acelera.
function difficultyTier() {
  return min(1, score / BOSS_SCORE_INTERVAL);
}

function updateSpawning(dt) {
  if (adminMode && enemiesFrozen) return;
  if (enemies.some(e => e.isBoss)) return;
  if (bossPendingTimer > 0) {
    // Durante o aviso do chefe a arena se limpa: nada novo aparece e a horda foge.
    for (let e of enemies) { e.fleeing = true; }
    return;
  }
  for (let e of enemies) e.fleeing = false;
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    let batch = enemies.length < 4 ? 1 : (difficultyTier() > 0.5 && random() < 0.35 ? 2 : 1);
    for (let i = 0; i < batch; i++) {
      if (enemies.length < getEnemyLimit()) spawnEnemy();
    }
    // Intervalo de spawn: 1,25 s no começo, caindo até 0,42 s.
    let base = lerp(1.35, 0.48, difficultyTier());
    base = max(0.42, base - elapsed * 0.0042);
    spawnTimer = base * random(0.85, 1.2);
  }
}

function spawnEnemy(typeOverride = null, summoned = false, origin = null) {
  if (enemies.length >= getEnemyLimit() && !summoned) return null;
  let side = floor(random(4));
  let x = side === 1 ? W + 25 : side === 3 ? -25 : random(W);
  let y = side === 0 ? -25 : side === 2 ? H + 25 : random(H);
  if (origin) {
    let a = random(TWO_PI), radius = random(95, 145);
    x = constrain(origin.x + cos(a) * radius, 25, W - 25);
    y = constrain(origin.y + sin(a) * radius, 25, H - 25);
  }

  // Tipos especiais só entram depois que o jogador já tem algumas evoluções.
  let t = difficultyTier();
  let roll = random();
  let type;
  if (typeOverride) type = typeOverride;
  else if (score < 250) {
    type = roll < 0.84 ? "normal" : "fast";
  } else if (score < 900) {
    type = roll < 0.56 ? "normal" : roll < 0.74 ? "fast" : roll < 0.88 ? "tank" : "shooter";
  } else if (score < 2500) {
    type = roll < 0.42 ? "normal" : roll < 0.58 ? "fast" :
      roll < 0.72 ? "tank" : roll < 0.84 ? "shooter" :
      roll < 0.92 ? "protector" : "flanker";
  } else {
    type = roll < 0.34 ? "normal" : roll < 0.48 ? "fast" :
      roll < 0.62 ? "tank" : roll < 0.74 ? "shooter" :
      roll < 0.84 ? "protector" : roll < 0.92 ? "flanker" :
      roll < 0.97 ? "bomber" : "sniper";
  }

  const stats = {
    normal: { r: 14, hp: 32, speed: 84, damage: 10, value: 20 },
    fast: { r: 10, hp: 19, speed: 140, damage: 8, value: 15 },
    tank: { r: 20, hp: 76, speed: 54, damage: 15, value: 35 },
    shooter: { r: 15, hp: 48, speed: 60, damage: 11, value: 30 },
    protector: { r: 17, hp: 76, speed: 66, damage: 17, value: 35 },
    flanker: { r: 12, hp: 34, speed: 112, damage: 13, value: 25 },
    bomber: { r: 17, hp: 62, speed: 74, damage: 19, value: 32 },
    sniper: { r: 14, hp: 52, speed: 52, damage: 13, value: 34 }
  };
  let base = stats[type];
  // Vida escala suave até 5.000 pontos e depois acelera um pouco.
  let scale = 1 + min(score / 5000, 1) * 0.65 + max(0, score - 5000) / 5000 * 0.5;
  enemies.push({
    x, y, type, r: base.r, hp: base.hp * scale, maxHp: base.hp * scale,
    speed: base.speed, damage: base.damage, value: base.value,
    phase: random(TWO_PI), fireTimer: random(1.2, 2.4), fireRate: 2.1,
    preferredDistance: type === "sniper" ? 360 : 255,
    shieldRadius: 125, orbitDirection: random() < 0.5 ? -1 : 1,
    flankState: "approach", flankTimer: 0, flankCooldown: random(1.4, 2.4),
    dashVX: 0, dashVY: 0, dashSpeed: 400,
    attackState: "idle", attackTimer: random(1.6, 2.6),
    aimAngle: 0, summoned, burnTimer: 0, burnDps: 0,
    spawnGrace: 0.35
  });
}

function updateEnemies(dt) {
  if (adminMode && enemiesFrozen) return;
  for (let i = 0; i < enemies.length; i++) {
    let e = enemies[i];
    if (e.spawnGrace > 0) e.spawnGrace = max(0, e.spawnGrace - dt);
    if (e.fleeing) {
      // Horda recua durante o aviso do chefe (foge do centro da arena).
      let fx = e.x - W / 2, fy = e.y - H / 2;
      let fm = max(1, Math.hypot(fx, fy));
      e.x += fx / fm * e.speed * 1.6 * dt;
      e.y += fy / fm * e.speed * 1.6 * dt;
      continue;
    }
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
      if (e.fireTimer <= 0 && d < 480) {
        spawnEnemyBullet(e.x, e.y, atan2(dy, dx), 215, e.damage, 6);
        e.fireTimer = e.fireRate;
      }
    } else if (e.type === "sniper") {
      let move = d > e.preferredDistance + 45 ? 0.6 : d < e.preferredDistance - 45 ? -0.9 : 0;
      e.x += nx * e.speed * move * dt;
      e.y += ny * e.speed * move * dt;
      if (e.attackState === "idle") e.attackTimer -= dt;
      if (e.attackState === "idle" && e.attackTimer <= 0 && d < 600) {
        e.attackState = "aim";
        e.attackTimer = 0.85;
        e.aimAngle = atan2(dy, dx);
      } else if (e.attackState === "aim") {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          for (let a of [-0.13, 0, 0.13]) spawnEnemyBullet(e.x, e.y, e.aimAngle + a, 300, e.damage, 5);
          e.attackState = "idle";
          e.attackTimer = 2.8;
        }
      }
    } else if (e.type === "bomber") {
      if (e.attackState === "idle") {
        if (d > 145) { e.x += nx * e.speed * dt; e.y += ny * e.speed * dt; }
        e.attackTimer -= dt;
        if (d < 200 && e.attackTimer <= 0) { e.attackState = "windup"; e.attackTimer = 1.05; }
      } else if (e.attackState === "windup") {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          if (d < 110 && player.invulnerable <= 0) damagePlayer(e.damage + 6, e);
          burst(e.x, e.y, [255, 135, 70], 22, 230);
          e.attackState = "idle";
          e.attackTimer = 3.6;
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
        if (d < 360 && e.flankCooldown <= 0) {
          e.dashVX = nx; e.dashVY = ny;
          e.flankState = "windup"; e.flankTimer = 0.62;
        }
      } else if (e.flankState === "windup") {
        e.flankTimer -= dt;
        if (e.flankTimer <= 0) { e.flankState = "dash"; e.flankTimer = 0.45; }
      } else if (e.flankState === "dash") {
        e.x += e.dashVX * e.dashSpeed * dt; e.y += e.dashVY * e.dashSpeed * dt;
        e.flankTimer -= dt;
        if (e.flankTimer <= 0) { e.flankState = "recover"; e.flankTimer = 0.6; }
      } else {
        e.flankTimer -= dt;
        if (e.flankTimer <= 0) { e.flankState = "approach"; e.flankCooldown = 2.6; e.orbitDirection *= -1; }
      }
    } else {
      e.x += nx * e.speed * dt;
      e.y += ny * e.speed * dt;
    }
  }
}

function updateEnemyBullets(dt) {
  if (adminMode && enemiesFrozen) return;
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
      circle(e.x, e.y, map(max(0, e.attackTimer), 0, 1.05, 235, 35));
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

  // Retículo de mira: mostra para onde o tiro vai sair.
  stroke(65, 245, 255, 90); strokeWeight(1); noFill();
  line(player.x + cos(angle) * 26, player.y + sin(angle) * 26,
       player.x + cos(angle) * 96, player.y + sin(angle) * 96);
  noFill(); stroke(65, 245, 255, 120);
  circle(player.x + cos(angle) * 104, player.y + sin(angle) * 104, 9);
}

function drawBullets() {
  for (let b of bullets) {
    let col = b.color || [65, 245, 255];
    stroke(col[0], col[1], col[2], 70);
    strokeWeight(7);
    line(b.x - b.vx * 0.025, b.y - b.vy * 0.025, b.x, b.y);

    noStroke();
    fill(col[0], col[1], col[2], 80);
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
    let removeBullet = false;
    for (let j = enemies.length - 1; j >= 0; j--) {
      let e = enemies[j];
      if (b.hitIds && b.hitIds.includes(e)) continue;
      if (dist(b.x, b.y, e.x, e.y) >= b.r + e.r) continue;

      let isShielded = !e.isBoss && e.type !== "protector" && enemies.some(other =>
        other !== e && other.type === "protector" && dist(e.x, e.y, other.x, other.y) < other.shieldRadius
      );
      let appliedDamage = isShielded ? b.damage * 0.55 : b.damage;
      if (player.evolutions.damage === "critical" && random() < 0.18) appliedDamage *= 2;
      e.hp -= appliedDamage;
      if (player.evolutions.damage === "burn") { e.burnTimer = 2.6; e.burnDps = max(e.burnDps || 0, player.damage * 0.20); }
      if (player.evolutions.damage === "explosive") damageArea(e.x, e.y, 48 * player.explosionRadius, b.damage * 0.42, e);
      burst(b.x, b.y, b.trail || COLORS.cyan, 3, 90);
      playTone(180, 0.025, "triangle", 0.016);

      if (e.hp <= 0) killEnemy(e);
      if (b.pierce > 0) {
        b.pierce--;
        if (!b.hitIds) b.hitIds = [];
        b.hitIds.push(e);
      } else {
        removeBullet = true;
      }
      break;
    }
    if (removeBullet) bullets.splice(i, 1);
  }

  for (let e of enemies) {
    if (e.spawnGrace > 0) continue;
    let contactR = e.isBoss ? (e.hitR || e.r * 0.7) : e.r;
    if (dist(player.x, player.y, e.x, e.y) < player.r + contactR && player.invulnerable <= 0) {
      damagePlayer(e.isBoss ? e.damage * 0.6 : e.damage, e);
      let angle = atan2(player.y - e.y, player.x - e.x);
      player.x = constrain(player.x + cos(angle) * 22, 27, W - 27);
      player.y = constrain(player.y + sin(angle) * 22, 27, H - 27);
      if (gameState === "gameover") return;
    }
  }
}

function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    let p = pickups[i];
    p.phase += dt * 4;
    let dx = player.x - p.x, dy = player.y - p.y;
    let d = max(1, Math.hypot(dx, dy));
    if (!p.magnetized && d < player.magnetRadius) p.magnetized = true;
    if (p.magnetized) {
      let speed = min(950, 300 + d * 2.6);
      p.x += dx / d * speed * dt; p.y += dy / d * speed * dt;
    }
    if (d < 28) {
      pickups.splice(i, 1);
      gainXP(1 + player.pickupBonus);
      burst(p.x, p.y, COLORS.green, 6, 120);
      playTone(700, 0.09, "sine", 0.03);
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
  fill(player.hp > player.maxHp * 0.3 ? COLORS.cyan : COLORS.red); rect(36, 51, 215 * max(0, player.hp) / player.maxHp, 12, 3);
  fill(235, 250, 255); textSize(12);
  text(floor(max(0, player.hp)) + " / " + floor(player.maxHp) + " HP", 36, 81);
  text("NÍVEL " + player.level + "/" + MAX_PLAYER_LEVEL, 36, 96);
  text("INIMIGOS " + enemies.length + "/" + getEnemyLimit(), 36, 111);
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
  } else if (bossPendingTimer > 0) {
    fill(255, 90, 130); textAlign(CENTER); textSize(13);
    text("CHEFE EM " + ceil(bossPendingTimer) + "...", W / 2, 40);
    textAlign(LEFT);
  } else {
    let remaining = max(0, nextBossScore - score);
    fill(120, 170, 195); textAlign(CENTER); textSize(10);
    text("PRÓXIMO CHEFE EM " + remaining + " PONTOS", W / 2, 40);
    // Barra do chefe: o jogador vê a meta, não só o número.
    let bw2 = 200, bx2 = (W - bw2) / 2;
    fill(30, 40, 60); rect(bx2, 46, bw2, 4, 2);
    fill(255, 90, 130); rect(bx2, 46, bw2 * (1 - remaining / BOSS_SCORE_INTERVAL), 4, 2);
    textAlign(LEFT);
  }

  fill(5, 10, 25, 220); rect(W / 2 - 130, H - 31, 260, 15, 5);
  noStroke(); fill(255, 65, 210, 60); rect(W / 2 - 130, H - 31, 260, 15, 5);
  fill(COLORS.pink); rect(W / 2 - 130, H - 31, 260 * (player.level >= MAX_PLAYER_LEVEL ? 1 : player.xp / player.nextXp), 15, 5);
  fill(235, 250, 255); textAlign(CENTER); textSize(10);
  text(player.level >= MAX_PLAYER_LEVEL ? "NÍVEL MÁXIMO" : "XP  " + player.xp + " / " + player.nextXp, W / 2, H - 38);
  textAlign(LEFT);

  drawButton(W - 62, 22, 40, 40, "II", COLORS.cyan);
  drawButton(W - 145, H - 270, 110, 52, "ATIVO", CLASS_DEFS[player.classId].color);
  fill(150, 180, 200); textSize(9); textAlign(CENTER);
  text(player.activeCooldown > 0 ? player.activeCooldown.toFixed(1) + "s" : "PRONTO", W - 90, H - 205);
  if (player.activeCooldown <= 0) {
    fill(255, 235, 120);
    textSize(10);
    text(isTouchDevice ? "TOQUE PARA USAR" : "Q / ESPAÇO", W - 90, H - 190);
  }
  textAlign(LEFT);

  if (healFlash > 0) {
    noStroke(); fill(90, 255, 165, 70 * healFlash);
    rect(0, 0, W, H);
  }

  fill(130, 175, 195); textSize(10);
  text("WASD / SETAS: MOVER  •  MOUSE: MIRAR  •  TIRO AUTOMÁTICO  •  Q: HABILIDADE", 25, H - 13);
}

function formatTime(seconds) {
  let s = floor(seconds);
  return nf(floor(s / 60), 2) + ":" + nf(s % 60, 2);
}

// --------------------------------------------------
// MENU, PAUSA E GAME OVER
// --------------------------------------------------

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

function drawPause() {
  overlay();
  titleText("JOGO PAUSADO", 62, 30);
  drawButton(W / 2 - 205, H - 78, 190, 48, "CONTINUAR", COLORS.cyan);
  drawButton(W / 2 + 15, H - 78, 190, 48, "SAIR AO MENU", COLORS.pink);
  fill(185, 215, 230); textAlign(CENTER); textSize(12);
  text("CLASSE: " + CLASS_DEFS[player.classId].name + "  •  NÍVEL " + player.level + "/" + MAX_PLAYER_LEVEL, W / 2, 105);
  text("HABILIDADES", W / 2, 145);
  let ids = Object.keys(SKILL_DEFS);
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

  fill(255, 100, 135);
  textAlign(CENTER);
  textSize(16);
  text("PONTUAÇÃO: " + score, W / 2, H / 2 - 145);

  fill(190, 210, 225);
  textSize(12);
  text("TEMPO DE SOBREVIVÊNCIA: " + formatTime(elapsed), W / 2, H / 2 - 118);

  fill(65, 245, 255);
  textSize(16);
  text("ahh você perdeu... Mas o que achou do jogo?", W / 2, H / 2 - 88);

  if (qrCode) image(qrCode, W / 2 - 60, H / 2 - 75, 120, 120);

  fill(190, 210, 225);
  textSize(11);
  text("https://forms.gle/kUsXodRwYiZZPNaY6", W / 2, H / 2 + 82);

  drawButton(W / 2 - 110, H / 2 + 105, 220, 46, "TENTAR NOVAMENTE", COLORS.pink);
  drawButton(W / 2 - 125, H / 2 + 160, 250, 42, "TROCAR PERSONAGEM", COLORS.cyan);

  textAlign(LEFT);
}

function drawMenu() {
  overlay();
  titleText("Aero Boy", H / 2 - 118, 48);
  fill(100, 220, 245); textAlign(CENTER); textSize(13);
  text("SOBREVIVA À ARENA. EVOLUA. RESISTA.", W / 2, H / 2 - 76);
  drawButton(W / 2 - 112, H / 2 - 48, 224, 46, "INICIAR JOGO", COLORS.cyan);
  drawButton(W / 2 - 112, H / 2 + 8, 224, 42, "HABILIDADES", COLORS.green);
  drawButton(W / 2 - 112, H / 2 + 60, 224, 42, "COMO JOGAR", COLORS.cyan);
  fill(180, 205, 220); textSize(12);
  text("WASD / SETAS PARA MOVER • SEGURE O MOUSE PARA ATIRAR", W / 2, H / 2 + 128);
  text("Q / ESPAÇO: HABILIDADE • ESC: PAUSAR", W / 2, H / 2 + 150);
  fill(120, 155, 180); textSize(10); text("VERSÃO " + GAME_VERSION, W / 2, H - 35);
  textAlign(LEFT);
}

// --------------------------------------------------
// MENUS DE CONSULTA (habilidades e controles) — antes de jogar
// --------------------------------------------------


// --------------------------------------------------
// MODO ADMIN (testes) — ativado pela senha no menu "COMO JOGAR"
// --------------------------------------------------

function adminFreeze(on) {
  enemiesFrozen = on;
  if (on) adminMessage = "Inimigos desligados."; else adminMessage = "Inimigos ligados.";
  if (on) {
    // limpa a arena e os tiros inimigos para testar em paz
    for (let e of [...enemies]) burst(e.x, e.y, [120, 160, 200], 6, 110);
    enemies.length = 0;
    enemyBullets.length = 0;
  }
}

function adminAddXp(amount) {
  if (!player) return;
  player.xp += amount;
  // dá quantos níveis couberem, sem abrir as telas (o admin escolhe pelo painel)
  let guard = 0;
  while (player.xp >= player.nextXp && player.level < MAX_PLAYER_LEVEL && guard++ < 200) {
    player.xp -= player.nextXp;
    player.level = min(MAX_PLAYER_LEVEL, player.level + 1);
    player.nextXp = ceil(player.nextXp * 1.28 + 2);
    player.maxHp += 8;
    player.hp = min(player.maxHp, player.hp + 8 + player.maxHp * 0.10);
  }
  if (player.level >= MAX_PLAYER_LEVEL) player.xp = 0;
  playTone(880, 0.08, "sine", 0.03);
}

function adminSkillLevel(id, delta) {
  if (!player || !player.skills[id]) return;
  let skill = player.skills[id];
  let painel = gameState;
  if (delta > 0) {
    if (skill.level >= MAX_SKILL_LEVEL) {
      adminMessage = "Nível " + MAX_SKILL_LEVEL + "/" + MAX_SKILL_LEVEL + " — use EVOL. para escolher a evolução.";
      gameState = painel;
      return;
    }
    upgradeSkill(id);
    // Subiu ao 10: a tela de evolução abre (a escolha é permanente, igual no jogo normal).
    if (gameState === "evolution") { pendingEvolutionSkill = id; return; }
    gameState = painel;
    adminMessage = SKILL_DEFS[id].name + " agora está no nível " + skill.level + "/" + MAX_SKILL_LEVEL + ".";
  } else {
    if (skill.level <= 0) return;
    skill.level--;
    // desfaz a evolução se voltou abaixo do máximo
    if (skill.level < MAX_SKILL_LEVEL && skill.evolution) {
      skill.evolution = null;
      player.evolutions[id] = null;
    }
    gameState = painel;
  }
}

function openAdminEvolution(id) {
  if (!player || !player.skills[id]) return;
  let skill = player.skills[id];
  if (skill.level < MAX_SKILL_LEVEL) { adminMessage = "Suba a habilidade até o nível " + MAX_SKILL_LEVEL + " para escolher a evolução."; return; }
  if (skill.evolution) { adminMessage = "Esta habilidade já tem evolução escolhida — use ZERAR para escolher outra."; return; }
  pendingEvolutionSkill = id;
  gameState = "evolution";
}

function adminResetSkill(id) {
  if (!player || !player.skills[id]) return;
  player.skills[id].level = 0;
  player.skills[id].evolution = null;
  player.evolutions[id] = null;
  adminMessage = SKILL_DEFS[id].name + " zerada.";
}

function adminResetAllSkills() {
  if (!player) return;
  for (let id of Object.keys(SKILL_DEFS)) { player.skills[id].level = 0; player.skills[id].evolution = null; player.evolutions[id] = null; }
  adminMessage = "Todas as habilidades voltaram ao nível 0.";
}

function adminSpawn(kind) {
  if (!player) return;
  if (kind === "boss") {
    spawnBossForSequence();
    bossSequenceIndex++;
    adminMessage = "Chefe invocado.";
    return;
  }
  if (kind === "horde") {
    for (let i = 0; i < 12; i++) spawnEnemy(null, true);
    adminMessage = "12 inimigos invocados.";
    return;
  }
  spawnEnemy(kind, true);
  adminMessage = "Inimigo " + kind + " invocado.";
}

function adminHeal() {
  if (!player) return;
  player.hp = player.maxHp;
  player.invulnerable = max(player.invulnerable, 1.5);
  adminMessage = "Vida cheia.";
}

function drawAdminPrompt() {
  overlay();
  titleText("ACESSO ADMIN", 92, 30);
  fill(190, 215, 230); textAlign(CENTER); textSize(12);
  text("Digite a senha e pressione ENTER", W / 2, 126);
  // caixa da senha
  stroke(COLORS.cyan[0], COLORS.cyan[1], COLORS.cyan[2], 160); strokeWeight(1);
  fill(8, 16, 30, 230); rect(W / 2 - 160, 150, 320, 46, 8);
  noStroke(); fill(235, 250, 255); textSize(18);
  let shown = adminPassword.replace(/./g, "•");
  text(shown + (frameCount % 60 < 30 ? "|" : ""), W / 2, 180);
  fill(150, 180, 200); textSize(10);
  text("BORRAR APAGA • ESC CANCELA", W / 2, 216);
  if (adminMessage) { fill(255, 150, 160); textSize(11); text(adminMessage, W / 2, 244); }
  textAlign(LEFT);
}

function adminSetClass(id) {
  if (!CLASS_DEFS[id]) return;
  let painel = gameState;
  // guarda a progressão para não perder o que já foi testado
  let keep = player ? {
    level: player.level, xp: player.xp, nextXp: player.nextXp,
    skills: JSON.parse(JSON.stringify(player.skills)),
    evolutions: JSON.parse(JSON.stringify(player.evolutions)),
    bonusLevels: JSON.parse(JSON.stringify(player.bonusLevels || {})),
    pierceBonus: player.pierceBonus || 0
  } : null;

  selectedClassId = id;
  resetGame();                       // monta o jogador com os atributos da nova classe
  gameState = painel;                // resetGame põe em "playing"; o painel continua aberto

  if (keep) {
    player.level = keep.level;
    player.xp = keep.xp;
    player.nextXp = keep.nextXp;
    player.skills = keep.skills;
    player.evolutions = keep.evolutions;
    player.bonusLevels = keep.bonusLevels;
    player.pierceBonus = keep.pierceBonus;
    // vida e atributos que cresceram por nível são reaplicados por cima da nova classe
    let extraHp = max(0, (keep.level - 1)) * 8;
    player.maxHp += extraHp;
    player.hp = player.maxHp;
  }
  adminMessage = "Classe trocada para " + CLASS_DEFS[id].name + " (progressão mantida).";
}

function drawAdmin() {
  overlay();
  titleText("MODO ADMIN — TESTES", 40, 26);
  fill(160, 195, 215); textAlign(LEFT); textSize(10);
  text("F1: este painel  •  F2: ligar/desligar inimigos  •  F3: invocar chefe  •  F4: matar tudo  •  F5: vida cheia  •  F6: 10 níveis  •  ESC: sair", 40, 62);

  // abas
  let tabs = [["skills", "HABILIDADES"], ["spawn", "INIMIGOS E CHEFES"], ["player", "JOGADOR"]];
  for (let i = 0; i < tabs.length; i++) {
    let x = 40 + i * 176, y = 76, w = 168, h = 30, on = adminTab === tabs[i][0];
    stroke(on ? COLORS.cyan[0] : 90, on ? COLORS.cyan[1] : 110, on ? COLORS.cyan[2] : 130, on ? 255 : 150);
    fill(on ? 25 : 10, on ? 45 : 18, on ? 60 : 30, 220); rect(x, y, w, h, 6);
    noStroke(); fill(on ? 235 : 180, on ? 250 : 200, 255); textSize(10); textAlign(CENTER);
    text(tabs[i][1], x + w / 2, y + 20); textAlign(LEFT);
  }

  if (adminTab === "skills") {
    let ids = Object.keys(SKILL_DEFS);
    for (let i = 0; i < ids.length; i++) {
      let id = ids[i], def = SKILL_DEFS[id], skill = player ? player.skills[id] : { level: 0 };
      let x = 40 + (i % 2) * 452, y = 120 + floor(i / 2) * 58, w = 440, h = 50;
      noStroke(); fill(8, 16, 30, 220); rect(x, y, w, h, 6);
      stroke(def.color[0], def.color[1], def.color[2], 110); noFill(); rect(x, y, w, h, 6);
      noStroke(); fill(def.color); textSize(11); text(def.name, x + 10, y + 19);
      fill(190, 210, 225); textSize(9);
      text("NÍVEL " + skill.level + "/" + MAX_SKILL_LEVEL + (skill.evolution ? "  •  " + evolutionName(id, skill.evolution) : ""), x + 10, y + 35);
      // botões
      adminMiniButton(x + 250, y + 10, 28, 30, "-", () => adminSkillLevel(id, -1));
      adminMiniButton(x + 284, y + 10, 28, 30, "+", () => adminSkillLevel(id, 1));
      adminMiniButton(x + 318, y + 10, 52, 30, "EVOL.", () => openAdminEvolution(id));
      adminMiniButton(x + 376, y + 10, 54, 30, "ZERAR", () => adminResetSkill(id));
    }
    adminMiniButton(40, H - 60, 200, 34, "ZERAR TODAS", adminResetAllSkills);
  }

  if (adminTab === "spawn") {
    let kinds = ["normal", "fast", "tank", "shooter", "protector", "flanker", "bomber", "sniper"];
    fill(200, 220, 235); textSize(10); text("INIMIGOS", 40, 140);
    for (let i = 0; i < kinds.length; i++) {
      adminMiniButton(40 + (i % 4) * 224, 152 + floor(i / 4) * 44, 210, 34, kinds[i].toUpperCase(), () => adminSpawn(kinds[i]));
    }
    adminMiniButton(40, 252, 210, 34, "12 ALEATÓRIOS", () => adminSpawn("horde"));
    fill(200, 220, 235); textSize(10); text("CHEFES", 40, 312);
    for (let i = 0; i < BOSS_ROTATION.length; i++) {
      let b = BOSS_ROTATION[i];
      adminMiniButton(40 + (i % 3) * 300, 324 + floor(i / 3) * 44, 286, 34, b.name, () => adminSpawn("boss"));
    }
    let fy = 420;
    adminMiniButton(40, fy, 300, 40, enemiesFrozen ? "INIMIGOS: DESLIGADOS" : "INIMIGOS: LIGADOS", () => adminFreeze(!enemiesFrozen));
    adminMiniButton(352, fy, 200, 40, "MATAR TODOS", () => {
      for (let e of [...enemies]) { if (!e.isBoss) { score += e.value; burst(e.x, e.y, [120, 200, 255], 8, 120); } }
      enemies.length = 0; enemyBullets.length = 0; adminMessage = "Arena limpa.";
    });
    fill(150, 180, 200); textSize(9);
    text("Com os inimigos desligados nada novo aparece e os que estão na arena são removidos.", 40, fy + 60);
  }

  if (adminTab === "player") {
    fill(200, 220, 235); textSize(10);
    if (player) {
      text("CLASSE: " + CLASS_DEFS[player.classId].name, 40, 138);
      text("NÍVEL " + player.level + "/" + MAX_PLAYER_LEVEL + "   XP " + floor(player.xp) + "/" + player.nextXp, 40, 156);
      text("VIDA " + Math.round(player.hp) + "/" + Math.round(player.maxHp) + "   DANO " + player.damage.toFixed(1) +
           "   CADÊNCIA " + player.fireRate.toFixed(3) + "   PROJÉTEIS " + player.multishot, 40, 174);
      text("PONTOS " + score + "   PRÓXIMO CHEFE EM " + max(0, nextBossScore - score) + "   INIMIGOS " + enemies.length, 40, 192);
    }
    // troca de personagem
    fill(200, 220, 235); textSize(10); text("TROCAR PERSONAGEM (mantém nível e habilidades)", 40, 224);
    let classIds = Object.keys(CLASS_DEFS);
    for (let i = 0; i < classIds.length; i++) {
      let cid = classIds[i], c = CLASS_DEFS[cid], atual = player && player.classId === cid;
      let x = 40 + i * 224, y = 236, w = 210, h = 38;
      let hover = isInside(mouseX, mouseY, x, y, w, h);
      stroke(c.color[0], c.color[1], c.color[2], atual ? 255 : (hover ? 220 : 120));
      strokeWeight(atual ? 2 : 1);
      fill(c.color[0], c.color[1], c.color[2], atual ? 45 : (hover ? 26 : 10));
      rect(x, y, w, h, 6);
      noStroke(); fill(c.color); textAlign(CENTER, CENTER); textSize(11);
      text((atual ? "▶ " : "") + c.name, x + w / 2, y + h / 2);
      textAlign(LEFT, BASELINE);
      adminClickTargets.push({ x, y, w, h, action: () => adminSetClass(cid) });
    }

    adminMiniButton(40, 292, 200, 34, "+1 NÍVEL", () => adminAddXp(player ? player.nextXp : 0));
    adminMiniButton(252, 292, 200, 34, "+10 NÍVEIS", () => { for (let i = 0; i < 10; i++) adminAddXp(player.nextXp); });
    adminMiniButton(464, 292, 220, 34, "VIDA CHEIA", adminHeal);
    adminMiniButton(40, 338, 200, 34, "+1000 PONTOS", () => { score += 1000; adminMessage = "+1000 pontos."; });
    adminMiniButton(252, 338, 200, 34, "CHEFE AGORA", () => { nextBossScore = score; bossPendingTimer = 0; adminSpawn("boss"); });
    adminMiniButton(464, 338, 220, 34, "REINICIAR PARTIDA", () => { resetGame(); gameState = "playing"; adminMessage = "Partida reiniciada."; });
  }

  fill(255, 190, 120); textSize(10);
  if (adminMessage) text(adminMessage, 40, H - 78);
  fill(140, 170, 190); textSize(9);
  text("MODO ADMIN ATIVO — nada aqui é salvo; recarregar a página volta ao normal.", 40, H - 22);
}

// botão pequeno do painel admin (desenha e responde ao clique)
function adminMiniButton(x, y, w, h, label, action) {
  let hover = isInside(mouseX, mouseY, x, y, w, h);
  stroke(hover ? COLORS.cyan[0] : 90, hover ? COLORS.cyan[1] : 120, hover ? COLORS.cyan[2] : 140, hover ? 255 : 140);
  fill(hover ? 30 : 12, hover ? 50 : 22, hover ? 70 : 36, 220);
  rect(x, y, w, h, 6);
  noStroke(); fill(225, 240, 250); textAlign(CENTER, CENTER); textSize(10);
  text(label, x + w / 2, y + h / 2);
  textAlign(LEFT, BASELINE);
  adminClickTargets.push({ x, y, w, h, action });
}

let adminClickTargets = [];

// trata o clique no painel admin; devolve true se consumiu o clique
function adminHandleClick(px, py) {
  let hit = null;
  for (let t of adminClickTargets) if (isInside(px, py, t.x, t.y, t.w, t.h)) hit = t;
  if (hit) { hit.action(); return true; }
  // abas
  let tabs = ["skills", "spawn", "player"];
  for (let i = 0; i < 3; i++) {
    if (isInside(px, py, 40 + i * 176, 76, 168, 30)) { adminTab = tabs[i]; adminMessage = ""; return true; }
  }
  return false;
}

function drawPanelBack(extraY) {
  drawButton(28, H - 66, 150, 40, "VOLTAR", COLORS.cyan);
  fill(120, 155, 180); textSize(10); textAlign(LEFT);
  text("ESC / CLIQUE PARA VOLTAR", 190, H - 46);
}

function drawHowTo() {
  overlay();
  titleText("COMO JOGAR", 62, 34);
  let lines = [
    ["MOVER", "WASD ou as setas do teclado."],
    ["ATIRAR", "Segure o botão esquerdo do mouse (ou o dedo, no celular)."],
    ["MIRAR", "O tiro sai na direção do cursor. Não há mira automática."],
    ["HABILIDADE", "Q ou ESPAÇO ativa a habilidade da sua classe."],
    ["PAUSAR", "ESC pausa e retoma. No pause você pode voltar ao menu."],
    ["EVOLUIR", "Colete cristais de XP. A cada nível escolhe uma melhoria."],
    ["CHEFES", "A cada " + BOSS_SCORE_INTERVAL.toLocaleString("pt-BR") + " pontos surge um chefe. A arena é limpa antes."]
  ];
  let y = 112;
  for (let pair of lines) { let k = pair[0], v = pair[1];
    fill(65, 245, 255); textSize(11); textStyle(BOLD); textAlign(LEFT);
    text(k, 70, y);
    fill(205, 225, 235); textStyle(NORMAL); textSize(12);
    text(v, 210, y);
    y += 30;
  }
  // classes
  y += 8;
  fill(255, 255, 255, 120); textSize(10);
  text("CLASSES", 70, y);
  y += 24;
  let ids = Object.keys(CLASS_DEFS);
  for (let i = 0; i < ids.length; i++) {
    let c = CLASS_DEFS[ids[i]], col = c.color;
    let x = 70 + (i % 2) * 430, yy = y + floor(i / 2) * 96;
    noStroke(); fill(col[0], col[1], col[2], 14); rect(x, yy - 16, 400, 84, 6);
    fill(col[0], col[1], col[2]); textSize(12); textStyle(BOLD); text(c.name, x + 12, yy);
    textStyle(NORMAL); fill(190, 210, 225); textSize(10);
    text(c.tagline, x + 12, yy + 16);
    fill(160, 185, 205);
    text("ATIVA: " + c.activeName, x + 12, yy + 36);
    text("PASSIVA: " + c.passiveName, x + 12, yy + 54);
  }
  drawButton(W - 240, H - 66, 210, 40, adminUnlocked ? "MODO ADMIN" : "ACESSO ADMIN", COLORS.pink);
  drawPanelBack();
  textAlign(LEFT);
}

function drawSkillLibrary() {
  overlay();
  titleText("HABILIDADES", 46, 32);
  fill(150, 180, 200); textAlign(CENTER); textSize(11);
  text("Cada habilidade vai até o nível " + MAX_SKILL_LEVEL + " e evolui ao máximo. As melhorias extras aparecem em qualquer nível.",
    W / 2, 74);
  textAlign(LEFT);

  let ids = Object.keys(SKILL_DEFS);
  let cardW = 214, cardH = 118, gapX = 12, gapY = 12;
  let startX = (W - (4 * cardW + 3 * gapX)) / 2, startY = 92;
  for (let i = 0; i < ids.length; i++) {
    let d = SKILL_DEFS[ids[i]], col = d.color;
    let x = startX + (i % 4) * (cardW + gapX);
    let y = startY + floor(i / 4) * (cardH + gapY);
    noStroke(); fill(8, 16, 30, 220); rect(x, y, cardW, cardH, 8);
    stroke(col[0], col[1], col[2], 120); strokeWeight(1); noFill(); rect(x, y, cardW, cardH, 8);
    noStroke(); fill(col[0], col[1], col[2]); textSize(12); textStyle(BOLD);
    text(d.name, x + 12, y + 22);
    textStyle(NORMAL);
    fill(120, 150, 170); textSize(9);
    text("NÍVEL 1 → " + MAX_SKILL_LEVEL, x + cardW - 12 - textWidth("NÍVEL 1 → " + MAX_SKILL_LEVEL), y + 22);
    fill(195, 215, 230); textSize(10);
    text("EVOLUÇÕES AO MÁXIMO", x + 12, y + 42);
    let ey = y + 60;
    for (let ev of d.evolutions) {
      fill(col[0], col[1], col[2]); textSize(10); textStyle(BOLD);
      text("• " + ev.name, x + 12, ey);
      textStyle(NORMAL);
      ey += 19;
    }
  }

  // melhorias extras
  let by = startY + 2 * (cardH + gapY) + 10;
  fill(255, 255, 255, 140); textSize(10); textAlign(LEFT);
  text("MELHORIAS EXTRAS (oferecidas ao subir de nível, junto das habilidades)", startX, by);
  let bids = Object.keys(BONUS_DEFS), bw = (W - 2 * startX - 2 * 10) / 3;
  for (let i = 0; i < bids.length; i++) {
    let b = BONUS_DEFS[bids[i]], col = b.color;
    let x = startX + (i % 3) * (bw + 10), y = by + 10 + floor(i / 3) * 62;
    noStroke(); fill(8, 16, 30, 210); rect(x, y, bw, 54, 6);
    stroke(col[0], col[1], col[2], 90); noFill(); rect(x, y, bw, 54, 6);
    noStroke(); fill(col[0], col[1], col[2]); textSize(11); textStyle(BOLD);
    text(b.name, x + 10, y + 18);
    textStyle(NORMAL); fill(175, 200, 215); textSize(9);
    text(b.desc, x + 10, y + 34, bw - 20, 18);
  }
  drawPanelBack();
  textAlign(LEFT);
}

// --------------------------------------------------
// SISTEMA DE UPGRADE (agora com opções extras e mais úteis)
// --------------------------------------------------

function availableSkillIds() {
  return Object.keys(SKILL_DEFS).filter(id => player.skills[id].level < MAX_SKILL_LEVEL);
}

function buildUpgradeChoices() {
  let pool = [];
  let skills = availableSkillIds();

  // Prioridade inicial: dano garantido nos primeiros níveis (antes era só regen/multishot).
  const earlyPriority = ["damage", "multishot", "regen", "fire"];
  if (player.level <= 6) {
    for (let id of earlyPriority) {
      if (skills.includes(id) && player.skills[id].level < 2 && pool.length < 2) {
        if (!pool.some(c => c.skillId === id)) {
          pool.push({
            id: "skill_" + id, skillId: id, name: SKILL_DEFS[id].name,
            desc: skillUpgradeDescription(id), color: SKILL_DEFS[id].color
          });
        }
      }
    }
  }

  // Extras: sempre presentes, resolvem vida/cadência/cura.
  let bonusPool = Object.keys(BONUS_DEFS);
  bonusPool = shuffle(bonusPool).slice(0, 2);
  for (let id of bonusPool) {
    if (pool.length >= 3) break;
    let b = BONUS_DEFS[id];
    pool.push({ id, skillId: null, name: b.name, desc: b.desc, color: b.color });
  }

  // Completa com habilidades aleatórias que ainda têm espaço.
  let remaining = shuffle(skills.filter(id => !pool.some(c => c.skillId === id)));
  for (let id of remaining) {
    if (pool.length >= 3) break;
    pool.push({
      id: "skill_" + id, skillId: id, name: SKILL_DEFS[id].name,
      desc: skillUpgradeDescription(id), color: SKILL_DEFS[id].color
    });
  }

  return pool.slice(0, 3);
}

function openLevelUp() {
  if (player.level >= MAX_PLAYER_LEVEL) return;
  upgradeChoices = buildUpgradeChoices();
  if (!upgradeChoices.length) { player.hp = min(player.maxHp, player.hp + 8); return; }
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
    fill(135, 160, 185); textSize(10);
    if (u.skillId) text("NÍVEL " + player.skills[u.skillId].level + "/10 → " + (player.skills[u.skillId].level + 1) + "/10", x + cardW / 2, y + 135);
    else text("MELHORIA EXTRA", x + cardW / 2, y + 135);
  }
  fill(150, 185, 205); textSize(11); text("TOQUE/CLIQUE EM UMA CARTA OU PRESSIONE 1, 2 OU 3", W / 2, y + 195); textAlign(LEFT);
}

function drawEvolution() {
  overlay();
  let def = SKILL_DEFS[pendingEvolutionSkill];
  titleText("EVOLUÇÃO DESBLOQUEADA", 58, 28);
  fill(190, 220, 235); textAlign(CENTER); textSize(13);
  text(def.name + " chegou ao nível " + MAX_SKILL_LEVEL + " — escolha um caminho permanente", W / 2, 92);

  let count = def.evolutions.length, cardW = 262, cardH = 300, gap = 22;
  let startX = (W - (count * cardW + (count - 1) * gap)) / 2, y = 126;
  for (let i = 0; i < count; i++) {
    let option = def.evolutions[i], x = startX + i * (cardW + gap), col = def.color;
    let hover = isInside(mouseX, mouseY, x, y, cardW, cardH);

    // caixa
    stroke(col[0], col[1], col[2], hover ? 255 : 150);
    strokeWeight(hover ? 2 : 1);
    fill(col[0], col[1], col[2], hover ? 34 : 10);
    rect(x, y, cardW, cardH, 10);

    // número e nome, centralizados dentro da caixa
    noStroke(); textAlign(CENTER);
    fill(col); textSize(11); text("[" + (i + 1) + "]", x + cardW / 2, y + 26);
    textSize(15); textStyle(BOLD); text(option.name, x + cardW / 2, y + 52); textStyle(NORMAL);

    // descrição curta
    fill(200, 220, 235); textSize(11);
    text(option.desc, x + 16, y + 80, cardW - 32, 40);

    // efeito final, dentro de um quadro próprio na mesma caixa
    let boxY = y + 132, boxH = cardH - 132 - 52;
    stroke(col[0], col[1], col[2], 90); strokeWeight(1); noFill();
    rect(x + 14, boxY, cardW - 28, boxH, 7);
    noStroke(); fill(col[0], col[1], col[2], 200); textSize(9);
    text("EFEITO FINAL", x + cardW / 2, boxY + 16);
    fill(215, 232, 242); textSize(10);
    text(EVOLUTION_EFFECTS[pendingEvolutionSkill][option.id] || "Efeito permanente nesta habilidade.",
         x + 24, boxY + 32, cardW - 48, boxH - 38);

    fill(125, 160, 185); textSize(9);
    text("ESCOLHA PERMANENTE", x + cardW / 2, y + cardH - 16);
  }
  fill(150, 185, 205); textSize(11); textAlign(CENTER);
  text("CLIQUE NUMA CARTA OU PRESSIONE 1, 2 OU 3", W / 2, y + cardH + 28);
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
  if (gameState === "playing" && p && isInside(p.x, p.y, PAUSE_X, PAUSE_Y, PAUSE_W, PAUSE_H)) {
    gameState = "paused";
    touchFire = false; mouseFire = false;
    touchMoveX = 0;
    touchMoveY = 0;
    return false;
  }
  if (gameState !== "playing") {
    if (p) handlePointerPress(p.x, p.y);
  } else {
    // usa o dedo que acabou de encostar: o joystick nasce onde ele tocou
    if (p) {
      let id = (evt && evt.changedTouches && evt.changedTouches[0] && evt.changedTouches[0].identifier !== undefined)
        ? evt.changedTouches[0].identifier : 0;
      if (!isInside(p.x, p.y, ABILITY_X, ABILITY_Y, ABILITY_W, ABILITY_H) && p.x <= W * 0.48 && touchJoystickId === null) {
        touchJoystickId = id; touchOriginX = p.x; touchOriginY = p.y;
        touchMoveX = 0; touchMoveY = 0;
      }
      if (p.x > W * 0.48 && !isInside(p.x, p.y, ABILITY_X, ABILITY_Y, ABILITY_W, ABILITY_H)) {
        touchFire = true; touchAimX = p.x; touchAimY = p.y;
      }
    }
    updateTouchControls(evt);
  }
  return false;
}

function touchMoved(evt) {
  if (gameState === "playing") updateTouchControls(evt);
  return false;
}

function touchEnded(evt) {
  updateTouchControls(evt);
  if ((evt && evt.touches && evt.touches.length === 0) || !touches || touches.length === 0) {
    touchJoystickId = null; activeTouchId = null;
    touchMoveX = 0; touchMoveY = 0; touchFire = false;
  }
  return false;
}

function updateTouchControls(evt) {
  let joystickTouch = null;
  let firingTouch = null;
  touchFire = false;
  let lista = [];
  if (evt && evt.touches && evt.touches.length && canvasElement) {
    for (let i = 0; i < evt.touches.length; i++) {
      let ct = evt.touches[i];
      let pos = clientToGame(ct.clientX, ct.clientY);
      lista.push({ id: ct.identifier !== undefined ? ct.identifier : i, x: pos.x, y: pos.y });
    }
  } else if (touches) {
    for (let i = 0; i < touches.length; i++) {
      let t = touches[i];
      lista.push({ id: t.id !== undefined ? t.id : (t.identifier !== undefined ? t.identifier : i), x: t.x, y: t.y });
    }
  }
  if (!lista.length && ((evt && evt.touches && evt.touches.length === 0) ||
      (typeof touches !== "undefined" && touches && touches.length === 0))) {
    // todos os dedos saíram: solta tudo
    touchJoystickId = null; activeTouchId = null;
    touchMoveX = 0; touchMoveY = 0; touchFire = false;
    return;
  }

  for (let i = 0; i < lista.length; i++) {
    let t = lista[i];
    let id = t.id;
    let tx = t.x, ty = t.y;

    if (activeTouchId !== null && id === activeTouchId) continue;
    if (isInside(tx, ty, ABILITY_X, ABILITY_Y, ABILITY_W, ABILITY_H)) {
      if (activeTouchId === null) { activeTouchId = id; activateClassAbility(); }
      continue;
    }
    if (tx > W * 0.48) firingTouch = t;
    else if (touchJoystickId === null || id === touchJoystickId) {
      if (touchJoystickId === null) { touchJoystickId = id; touchOriginX = tx; touchOriginY = ty; }
      if (id === touchJoystickId) joystickTouch = t;
    }
  }
  touches = lista;

  if (firingTouch) {
    touchFire = true; touchAimX = firingTouch.x; touchAimY = firingTouch.y;
  }
  if (joystickTouch) {
    let dx = joystickTouch.x - touchOriginX, dy = joystickTouch.y - touchOriginY;
    let mag = Math.hypot(dx, dy);
    if (mag > 85) { dx = dx / mag * 85; dy = dy / mag * 85; }
    touchMoveX = dx / 85; touchMoveY = dy / 85;
  } else {
    let stillPresent = lista.some(t => t.id === touchJoystickId);
    if (!stillPresent) { touchJoystickId = null; touchMoveX = 0; touchMoveY = 0; }
  }
  if (!lista.some(t => t.id === activeTouchId)) activeTouchId = null;
}

function drawTouchControls() {
  if (!isTouchDevice || gameState !== "playing") return;
  // joystick grande, para o dedo acertar sem esforço
  let baseX = touchJoystickId !== null ? touchOriginX : 140;
  let baseY = touchJoystickId !== null ? touchOriginY : H - 140;
  noFill(); stroke(65, 245, 255, 90); strokeWeight(4); circle(baseX, baseY, 190);
  let knobX = baseX + touchMoveX * 60, knobY = baseY + touchMoveY * 60;
  fill(65, 245, 255, 70); stroke(65, 245, 255); strokeWeight(3); circle(knobX, knobY, 90);
  // área de tiro (lado direito)
  noFill(); stroke(255, 65, 210, 90); strokeWeight(3); circle(W - 140, H - 140, 190);
  noStroke(); fill(255, 65, 210); textAlign(CENTER, CENTER); textSize(16); text("MIRAR", W - 140, H - 140);
  // botão de habilidade da classe (maior)
  let c = CLASS_DEFS[player.classId].color;
  let cx = ABILITY_X + ABILITY_W / 2, cy = ABILITY_Y + ABILITY_H / 2;
  stroke(c[0], c[1], c[2], 200); strokeWeight(4); fill(c[0], c[1], c[2], 35); circle(cx, cy, 130);
  noStroke(); fill(c); textSize(14); text("ATIVO", cx, cy - 8);
  fill(220); textSize(12); text(player.activeCooldown > 0 ? player.activeCooldown.toFixed(1) + "s" : "PRONTO", cx, cy + 16);
  textAlign(LEFT);
}

function mousePressed() {
  initAudio();
  if (millis() - lastTouchInputAt < 350) return false;
  const pos = mouseToGame();
  const x = pos.x, y = pos.y;
  handlePointerPress(x, y);
  if (gameState === "playing" &&
      !isInside(x, y, PAUSE_X, PAUSE_Y, PAUSE_W, PAUSE_H) &&
      !isInside(x, y, ABILITY_X, ABILITY_Y, ABILITY_W, ABILITY_H)) {
    mouseFire = true;
  }
  return false;
}

function mouseReleased() {
  mouseFire = false;
  return false;
}

function handlePointerPress(px, py) {
  if (gameState === "menu") {
    if (isInside(px, py, W / 2 - 112, H / 2 - 48, 224, 46)) { gameState = "select"; return; }
    if (isInside(px, py, W / 2 - 112, H / 2 + 8, 224, 42)) { gameState = "skills"; return; }
    if (isInside(px, py, W / 2 - 112, H / 2 + 60, 224, 42)) { gameState = "howto"; return; }
    return;
  }
  if (gameState === "skills" || gameState === "howto") {
    if (isInside(px, py, 28, H - 66, 150, 40)) { gameState = "menu"; return; }
    if (gameState === "howto" && isInside(px, py, W - 240, H - 66, 210, 40)) {
      adminMessage = "";
      if (adminUnlocked) { adminMode = true; adminTab = "skills"; gameState = "admin"; adminMessage = "Modo admin ativo."; }
      else { adminPassword = ""; gameState = "adminpass"; }
      return;
    }
    return;
  }
  if (gameState === "adminpass") return;
  if (gameState === "admin") { adminHandleClick(px, py); return; }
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
    if (isInside(px, py, W / 2 - 205, H - 78, 190, 48)) {
      gameState = "playing";
    } else if (isInside(px, py, W / 2 + 15, H - 78, 190, 48)) {
      mouseFire = false; touchFire = false;
      touchMoveX = 0; touchMoveY = 0;
      gameState = "menu";
    }
    return;
  }
  if (gameState === "playing") {
    if (isInside(px,py,W-82,18,60,60)) { gameState = "paused"; touchFire = false; mouseFire = false; return; }
    if (isInside(px,py,W-155,H-285,130,90)) { activateClassAbility(); return; }
    return;
  }
  if (gameState === "gameover") {
    if (isInside(px, py, W / 2 - 110, H / 2 + 105, 220, 46)) {
      resetGame(); gameState = "playing";
    } else if (isInside(px, py, W / 2 - 125, H / 2 + 160, 250, 42)) {
      mouseFire = false; touchFire = false;
      gameState = "select";
    } else if (isInside(px, py, W / 2 - 160, H / 2 + 65, 320, 35)) {
      window.open(FORM_URL, "_blank");
    }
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

  // digitação da senha do admin
  if (gameState === "adminpass") {
    if (keyCode === ESCAPE) { adminPassword = ""; adminMessage = ""; gameState = "howto"; return false; }
    if (keyCode === ENTER || keyCode === RETURN || keyCode === 10) {
      if (adminPassword === ADMIN_PASSWORD) {
        adminUnlocked = true; adminMode = true; adminTab = "skills";
        adminMessage = "Senha correta — painel admin ligado.";
        adminPassword = "";
        gameState = "admin";
      } else {
        adminMessage = "Senha incorreta.";
        adminPassword = "";
      }
      return false;
    }
    if (keyCode === BACKSPACE) { adminPassword = adminPassword.slice(0, -1); return false; }
    // Caracteres pela keyCode quando disponível: funciona mesmo em teclado com acento/caps ou
    // navegador que entrega `key` vazio. keyCode 48-57 = 0-9, 65-90 = A-Z.
    if (keyCode >= 48 && keyCode <= 57 && adminPassword.length < 24) adminPassword += String.fromCharCode(keyCode);
    else if (keyCode >= 65 && keyCode <= 90 && adminPassword.length < 24) adminPassword += String.fromCharCode(keyCode);
    else if (key && key.length === 1 && adminPassword.length < 24) {
      let ch = key.toUpperCase();
      if ("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".indexOf(ch) >= 0) adminPassword += ch;
    }
    return false;
  }

  // atalhos do modo admin
  if (adminMode && gameState === "playing") {
    if (keyCode === 112) { adminTab = adminTab || "skills"; gameState = "admin"; return false; }   // F1
    if (keyCode === 113) { adminFreeze(!enemiesFrozen); return false; }                             // F2
    if (keyCode === 114) { adminSpawn("boss"); return false; }                                      // F3
    if (keyCode === 115) { enemies.length = 0; enemyBullets.length = 0; adminMessage = "Arena limpa."; return false; } // F4
    if (keyCode === 116) { adminHeal(); return false; }                                             // F5
    if (keyCode === 117) { for (let i = 0; i < 10; i++) adminAddXp(player.nextXp); return false; }   // F6
  }

  if (keyCode === ESCAPE) {
    if (gameState === "admin") { gameState = "playing"; return false; }
    if (gameState === "playing") gameState = "paused";
    else if (gameState === "paused") gameState = "playing";
    return false;
  }
  if ((key === "q" || key === "Q" || key === " ") && gameState === "playing") { activateClassAbility(); return false; }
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
  } else if ((gameState === "skills" || gameState === "howto") && (keyCode === ESCAPE || keyCode === ENTER)) {
    gameState = "menu";
  } else if (gameState === "menu" && keyCode === ENTER) {
    gameState = "select";
  }
}

function chooseUpgrade(index) {
  let choice = upgradeChoices[index];
  if (!choice || !player || gameState !== "levelup") return;
  upgradeChoices = [];
  if (choice.skillId) upgradeSkill(choice.skillId);
  else applyBonusUpgrade(choice.id);
  if (gameState === "playing") processPendingLevelUp();
  playTone(850, 0.15, "sine", 0.045);
  burst(player.x, player.y, COLORS.cyan, 20, 150);
}

function applyBonusUpgrade(id) {
  player.bonusLevels[id] = (player.bonusLevels[id] || 0) + 1;
  if (id === "bonus_hp") {
    player.maxHp += 18;
    player.hp = min(player.maxHp, player.hp + 18);
  } else if (id === "bonus_rate") {
    player.fireRate = max(0.06, player.fireRate * 0.92);
  } else if (id === "bonus_damage") {
    player.damage *= 1.10;
  } else if (id === "bonus_missile") {
    player.missileCount = min(3, player.missileCount + 1);
    player.missileTimer = 1.2;
  } else if (id === "bonus_magnet") {
    player.pickupBonus += 1;
    player.magnetRadius += 55;
  } else if (id === "bonus_heal") {
    player.hp = min(player.maxHp, player.hp + player.maxHp * 0.35);
    healFlash = 1;
  }
  gameState = "playing";
}

// --------------------------------------------------
// SISTEMAS DE CLASSES, HABILIDADES E CHEFES
// --------------------------------------------------
function isInside(x, y, rx, ry, rw, rh) { return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh; }
function clientToGame(clientX, clientY) {
  if (!canvasElement || !canvasElement.elt) return { x: 0, y: 0 };
  let r = canvasElement.elt.getBoundingClientRect();
  // o desenho usa coordenadas 960x640 (mesmo que o canvas real seja menor)
  return { x: (clientX - r.left) * W / r.width, y: (clientY - r.top) * H / r.height };
}

// posição do mouse/toque no espaço de desenho (960x640)
function mouseToGame() {
  if (!canvasElement || !canvasElement.elt) return { x: mouseX, y: mouseY };
  let r = canvasElement.elt.getBoundingClientRect();
  if (!r.width || !r.height) return { x: mouseX, y: mouseY };
  return {
    x: (mouseX - r.left) * W / r.width,
    y: (mouseY - r.top) * H / r.height
  };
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
    passive: "Melhora a capacidade passiva e defensiva",
    regen: "Aumenta a frequência e a eficiência da regeneração",
    multishot: "+1 projétil por disparo (níveis 1, 2, 4, 6 e 8)"
  };
  return descriptions[id] || "Aprimora a habilidade";
}
function upgradeSkill(id) {
  let skill = player.skills[id];
  if (!skill || skill.level >= MAX_SKILL_LEVEL) { gameState = "playing"; return; }
  skill.level++;
  if (id === "shot") {
    player.bulletSpeed = min(900, player.bulletSpeed * 1.035);
  }
  if (id === "regen") {
    player.regenTimer = min(player.regenTimer, max(2.5, 8 - (skill.level - 1) * 0.55));
    if (skill.level % 3 === 0) player.hp = min(player.maxHp, player.hp + 2);
  }
  if (id === "multishot") {
    // Bug corrigido: o primeiro nível precisa dar um projétil de verdade.
    // Antes o bônus só vinha em níveis pares (2, 4...), então a 1ª melhoria não fazia nada.
    if (skill.level < 10 && (skill.level === 1 || skill.level % 2 === 0)) {
      player.multishot = min(5, player.multishot + 1);
    }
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
  } else if (gameState !== "admin") gameState = "playing";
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
  if (skillId === "passive" && id === "fortitude") { player.maxHp += 20; player.hp = min(player.maxHp, player.hp + 20); }
  if (skillId === "regen" && id === "regen_fast") player.regenTimer = min(player.regenTimer, 1.5);
  if (skillId === "multishot" && id === "multi_fan") player.multishot = min(7, player.multishot + 2);
  if (skillId === "multishot" && id === "multi_focus") player.multishot = min(7, player.multishot + 2);
  if (skillId === "multishot" && id === "multi_pierce") player.pierceBonus += 1;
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
    // Curva de XP mais generosa (antes 1,45 — o jogador mal chegava ao nível 8).
    player.nextXp = ceil(player.nextXp * 1.28 + 2);
    // Cada nível dá um pouco de vida máxima e cura 8% — antes o HP ficava parado a partida inteira.
    player.maxHp += 8;
    player.hp = min(player.maxHp, player.hp + 8 + player.maxHp * 0.10);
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
  player.invulnerable = player.shieldTimer > 0 ? 0.3 : 0.8;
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
  if (bossPendingTimer > 0) {
    bossPendingTimer -= dt;
    if (bossPendingTimer <= 0) spawnBossForSequence();
    return;
  }
  if (!enemies.some(e => e.isBoss) && score >= nextBossScore) {
    // Respiro antes do chefe: limpa os projéteis e avisa o jogador.
    bossPendingTimer = BOSS_FIRST_SPAWN_DELAY;
    nextBossScore += BOSS_SCORE_INTERVAL;
    enemyBullets = [];
    playTone(140, 0.4, "triangle", 0.05);
  }
}
function spawnBossForSequence() {
  let def = BOSS_ROTATION[bossSequenceIndex % BOSS_ROTATION.length];
  let cycle = floor(bossSequenceIndex / BOSS_ROTATION.length);
  let scale = 1 + cycle * 0.25;
  let side = floor(random(4));
  let x = side === 1 ? W + 85 : side === 3 ? -85 : random(W);
  let y = side === 0 ? -85 : side === 2 ? H + 85 : random(H);
  // Chefe entra numa arena limpa: a horda comum sai de cena.
  for (let other of [...enemies]) {
    if (!other.isBoss) {
      burst(other.x, other.y, [120, 160, 200], 8, 130);
      enemies.splice(enemies.indexOf(other), 1);
    }
  }
  let e = {
    x, y, type: def.type, isBoss: true, bossId: def.id, name: def.name,
    r: def.radius, hitR: def.hitR || def.radius * 0.7, hp: def.hp * scale, maxHp: def.hp * scale,
    speed: def.speed, damage: def.damage + cycle * 4, value: 500 + cycle * 100,
    color: def.color.slice(), phase: 0, attackState: "approach",
    attackTimer: 2.2, fireTimer: 2.0, summonTimer: 9, summonLimit: 6,
    dashVX: 0, dashVY: 0, dashSpeed: 430, orbitDirection: 1,
    burstCount: 0, invuln: 1.2
  };
  enemies.push(e);
  bossSequenceIndex++;
  enemyBullets = [];
  shake = 14;
  playTone(90, 0.55, "sawtooth", 0.07);
}
function updateBossBehavior(e, dt, dx, dy, d, nx, ny) {
  e.phase += dt * 1.25;
  if (e.invuln > 0) e.invuln = max(0, e.invuln - dt);
  if (e.bossId === "arauto") {
    e.x += nx * e.speed * dt; e.y += ny * e.speed * dt;
    e.summonTimer -= dt;
    if (e.summonTimer <= 0) {
      let count = enemies.filter(other => other.summoned).length;
      let amount = min(2, max(0, e.summonLimit - count));
      for (let i = 0; i < amount; i++) spawnEnemy("normal", true, e);
      e.summonTimer = 9;
    }
    e.fireTimer -= dt;
    if (e.fireTimer <= 0 && d < 520) {
      for (let i = 0; i < 6; i++) spawnEnemyBullet(e.x, e.y, i * TWO_PI / 6 + e.phase, 170, 12, 6);
      e.fireTimer = 2.6;
    }
  } else if (e.bossId === "titan") {
    if (e.attackState === "approach") {
      if (d > 175) { e.x += nx * e.speed * dt; e.y += ny * e.speed * dt; }
      e.attackTimer -= dt;
      if (d < 300 && e.attackTimer <= 0) { e.attackState = "windup"; e.attackTimer = 1.0; e.dashVX = nx; e.dashVY = ny; }
    } else if (e.attackState === "windup") {
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) { e.attackState = "dash"; e.attackTimer = 0.7; }
    } else if (e.attackState === "dash") {
      e.x += e.dashVX * 300 * dt; e.y += e.dashVY * 300 * dt;
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) {
        e.attackState = "recovery"; e.attackTimer = 1.5;
        for (let i = 0; i < 10; i++) spawnEnemyBullet(e.x, e.y, i * TWO_PI / 10, 165, 11, 5);
      }
    } else { e.attackTimer -= dt; if (e.attackTimer <= 0) { e.attackState = "approach"; e.attackTimer = 1.4; } }
  } else if (e.bossId === "artilheiro") {
    // Mantém distância: se o jogador chega perto, recua (antes ficava travado e não atirava).
    let move = d > 330 ? 0.55 : d < 300 ? -0.85 : 0;
    e.x += nx * e.speed * move * dt; e.y += ny * e.speed * move * dt;
    e.fireTimer -= dt;
    if (e.attackState === "approach" && e.fireTimer <= 0) { e.attackState = "aim"; e.attackTimer = 0.9; e.aimAngle = atan2(dy, dx); }
    else if (e.attackState === "aim") {
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) {
        for (let a of [-0.32,-0.16,0,0.16,0.32]) spawnEnemyBullet(e.x,e.y,e.aimAngle+a,255,e.damage,7);
        e.attackState = "approach"; e.fireTimer = 2.6;
      }
    }
  } else if (e.bossId === "espectro") {
    if (e.attackState !== "dash" && e.attackState !== "windup" && random() < 1.2 * dt) {
      spawnEnemyBullet(e.x, e.y, atan2(dy, dx), 210, 10, 5);
    }
    if (e.attackState === "approach") {
      let vx = nx * 0.55 + (-ny) * e.orbitDirection * 0.85;
      let vy = ny * 0.55 + nx * e.orbitDirection * 0.85;
      let m = max(1, Math.hypot(vx,vy)); e.x += vx/m*e.speed*dt; e.y += vy/m*e.speed*dt;
      e.attackTimer -= dt;
      if (d < 380 && e.attackTimer <= 0) { e.attackState = "windup"; e.attackTimer = 0.72; e.dashVX = nx; e.dashVY = ny; }
    } else if (e.attackState === "windup") {
      e.attackTimer -= dt; if (e.attackTimer <= 0) { e.attackState = "dash"; e.attackTimer = 0.5; }
    } else if (e.attackState === "dash") {
      e.x += e.dashVX * 520 * dt; e.y += e.dashVY * 520 * dt;
      e.attackTimer -= dt; if (e.attackTimer <= 0) { e.attackState = "recovery"; e.attackTimer = 0.8; }
    } else { e.attackTimer -= dt; if (e.attackTimer <= 0) { e.attackState = "approach"; e.attackTimer = 2.1; e.orbitDirection *= -1; } }
  } else if (e.bossId === "guardiao") {
    if (d > 210) { e.x += nx * e.speed * dt; e.y += ny * e.speed * dt; }
    if (e.attackState !== "windup") {
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) { e.attackState = "windup"; e.attackTimer = 0.9; }
    } else {
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) {
        for (let i = 0; i < 9; i++) spawnEnemyBullet(e.x, e.y, i * TWO_PI / 9, 160, 12, 6);
        let summoned = enemies.filter(other => other.summoned).length;
        if (summoned < 4) { spawnEnemy("protector", true, e); spawnEnemy("normal", true, e); }
        e.attackState = "approach";
        e.attackTimer = 6.0;
      }
    }
  }
  e.x = constrain(e.x, -90, W + 90); e.y = constrain(e.y, -90, H + 90);
}
function drawBoss(e) {
  let pulse = 1 + sin(e.phase) * 0.06;
  noStroke(); fill(e.color[0], e.color[1], e.color[2], 25); circle(e.x, e.y, e.r * 3.1 * pulse);
  fill(e.color[0], e.color[1], e.color[2], 50); circle(e.x, e.y, e.r * 2.15 * pulse);
  if (e.invuln > 0) { noFill(); stroke(255, 255, 255, 120); strokeWeight(2); circle(e.x, e.y, e.r * 3.6); }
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
  // Recompensa de vida garantida: chefe dá sobrevida e um nível.
  player.hp = min(player.maxHp, player.hp + player.maxHp * 0.25);
  healFlash = 1;
  if (boss.bossId === "arauto") { regenActive = true; regenTimer = 20; }
  else if (boss.bossId === "titan") { player.maxHp += 25; player.hp = min(player.maxHp, player.hp + 25); }
  else if (boss.bossId === "artilheiro") { player.fireRate = max(0.06, player.fireRate * 0.92); }
  else if (boss.bossId === "espectro") { player.speed = min(420, player.speed + 22); }
  else if (boss.bossId === "guardiao") { player.damageReduction = min(0.55, player.damageReduction + 0.05); }
  gainXP(player.nextXp - player.xp); // sobe de nível na hora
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
  // Recargas mais curtas: a habilidade vira ferramenta de fuga, não bônus raro.
  let cd = ({ mage: 8, bomber: 7, paladin: 9, mercenary: 5.5 })[player.classId];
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
    player.invulnerable = max(player.invulnerable, 0.3);
    burst(player.x, player.y, cls.color, 20, 150);
  } else if (cls.active === "dash") {
    let dx = touchMoveX, dy = touchMoveY;
    if (Math.hypot(dx,dy) < 0.2) { let a=atan2(aimY-player.y,aimX-player.x); dx=cos(a); dy=sin(a); }
    let m=max(1,Math.hypot(dx,dy)); player.dashVX=dx/m; player.dashVY=dy/m;
    player.dashTimer=0.34; player.invulnerable=max(player.invulnerable,0.55);
    burst(player.x,player.y,cls.color,12,180);
  }
  playTone(300, 0.20, "triangle", 0.055);
}

function initAudio() {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) {
      let AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) audioCtx = new AudioContextClass();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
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
    osc.frequency.exponentialRampToValueAtTime(max(40, freq * 0.65), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  } catch (e) {
    // Falha de áudio não interrompe a partida.
  }
}
