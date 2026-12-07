// Idle Space Empire - Core Game Logic

const SAVE_KEY = 'idleSpaceEmpire_v1';
const TICK_MS = 100; // 10 ticks per second

// ---------- Game State ----------
const state = {
  credits: 0,
  energy: 0,
  minerals: 0,
  totalCredits: 0,
  playTime: 0, // seconds
  lastSave: Date.now(),
  upgrades: {
    miningLaser: 0,
    solarArray: 0,
    cargoBay: 0,
  },
  ships: {
    drone: 0,
    freighter: 0,
    explorer: 0,
  },
};

// ---------- Definitions ----------
const UPGRADES = {
  miningLaser: {
    name: 'Mining Laser',
    desc: '+0.5 Minerals/s per level',
    baseCost: 15,
    costMult: 1.45,
    effect: (lvl) => lvl * 0.5,
  },
  solarArray: {
    name: 'Solar Array',
    desc: '+0.8 Energy/s per level',
    baseCost: 25,
    costMult: 1.5,
    effect: (lvl) => lvl * 0.8,
  },
  cargoBay: {
    name: 'Cargo Bay',
    desc: '+2 Credits/s per level (from trade)',
    baseCost: 40,
    costMult: 1.55,
    effect: (lvl) => lvl * 2,
  },
};

const SHIPS = {
  drone: {
    name: 'Mining Drone',
    desc: '+1.2 Minerals/s',
    baseCost: 50,
    costMult: 1.35,
    minerals: 1.2,
    energy: 0,
    credits: 0,
  },
  freighter: {
    name: 'Freighter',
    desc: '+4 Credits/s',
    baseCost: 120,
    costMult: 1.4,
    minerals: 0,
    energy: 0,
    credits: 4,
  },
  explorer: {
    name: 'Explorer Probe',
    desc: '+1.5 Energy/s + discovery bonus',
    baseCost: 200,
    costMult: 1.5,
    minerals: 0,
    energy: 1.5,
    credits: 0.5,
  },
};

// ---------- Helpers ----------
function format(n) {
  if (n < 1000) return n.toFixed(1);
  if (n < 1e6) return (n / 1e3).toFixed(2) + 'K';
  if (n < 1e9) return (n / 1e6).toFixed(2) + 'M';
  if (n < 1e12) return (n / 1e9).toFixed(2) + 'B';
  return (n / 1e12).toFixed(2) + 'T';
}

function costOf(def, owned) {
  return Math.floor(def.baseCost * Math.pow(def.costMult, owned));
}

function getRates() {
  let minerals = UPGRADES.miningLaser.effect(state.upgrades.miningLaser);
  let energy = UPGRADES.solarArray.effect(state.upgrades.solarArray);
  let credits = UPGRADES.cargoBay.effect(state.upgrades.cargoBay);

  for (const [key, def] of Object.entries(SHIPS)) {
    const count = state.ships[key];
    minerals += def.minerals * count;
    energy += def.energy * count;
    credits += def.credits * count;
  }

  // Base passive income so the game starts moving
  credits += 0.3;
  energy += 0.2;

  return { credits, energy, minerals };
}

// ---------- Production Tick ----------
function tick(dt) {
  const rates = getRates();
  state.credits += rates.credits * dt;
  state.energy += rates.energy * dt;
  state.minerals += rates.minerals * dt;
  state.totalCredits += rates.credits * dt;
  state.playTime += dt;
}

// ---------- Offline Progress ----------
function applyOffline() {
  const now = Date.now();
  const elapsed = (now - state.lastSave) / 1000;
  if (elapsed < 5) return null; // ignore short gaps

  // Cap offline at 24 hours
  const offlineSec = Math.min(elapsed, 86400);
  const rates = getRates();
  const gained = {
    credits: rates.credits * offlineSec,
    energy: rates.energy * offlineSec,
    minerals: rates.minerals * offlineSec,
  };

  state.credits += gained.credits;
  state.energy += gained.energy;
  state.minerals += gained.minerals;
  state.totalCredits += gained.credits;
  state.playTime += offlineSec;

  return { seconds: offlineSec, ...gained };
}

// ---------- Buy Actions ----------
function buyUpgrade(key) {
  const def = UPGRADES[key];
  const cost = costOf(def, state.upgrades[key]);
  if (state.credits < cost) return;
  state.credits -= cost;
  state.upgrades[key]++;
  renderShop();
  save();
}

function buyShip(key) {
  const def = SHIPS[key];
  const cost = costOf(def, state.ships[key]);
  if (state.credits < cost) return;
  state.credits -= cost;
  state.ships[key]++;
  renderShop();
  save();
}

// ---------- Save / Load ----------
function save() {
  state.lastSave = Date.now();
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
}

function load() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    Object.assign(state, data);
    return applyOffline();
  } catch {
    return null;
  }
}

function reset() {
  if (!confirm('Reset all progress? This cannot be undone.')) return;
  localStorage.removeItem(SAVE_KEY);
  location.reload();
}

// ---------- UI ----------
function renderResources() {
  const rates = getRates();
  document.getElementById('credits').textContent = format(state.credits);
  document.getElementById('energy').textContent = format(state.energy);
  document.getElementById('minerals').textContent = format(state.minerals);
  document.getElementById('credits-rate').textContent = `+${format(rates.credits)} /s`;
  document.getElementById('energy-rate').textContent = `+${format(rates.energy)} /s`;
  document.getElementById('minerals-rate').textContent = `+${format(rates.minerals)} /s`;
}

function renderStats() {
  const t = Math.floor(state.playTime);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  document.getElementById('play-time').textContent =
    h > 0 ? `${h}h ${m}m ${s}s` : m > 0 ? `${m}m ${s}s` : `${s}s`;
  document.getElementById('total-credits').textContent = format(state.totalCredits);
  document.getElementById('drone-count').textContent = state.ships.drone;
}

function renderShop() {
  const upList = document.getElementById('upgrades-list');
  upList.innerHTML = '';
  for (const [key, def] of Object.entries(UPGRADES)) {
    const owned = state.upgrades[key];
    const cost = costOf(def, owned);
    const btn = document.createElement('button');
    btn.className = 'buy-btn';
    btn.disabled = state.credits < cost;
    btn.innerHTML = `
      <span>${def.name} <span class="owned">(${owned})</span></span>
      <span class="cost">${format(cost)} ¢</span>
    `;
    btn.title = def.desc;
    btn.onclick = () => buyUpgrade(key);
    upList.appendChild(btn);
  }

  const shipList = document.getElementById('ships-list');
  shipList.innerHTML = '';
  for (const [key, def] of Object.entries(SHIPS)) {
    const owned = state.ships[key];
    const cost = costOf(def, owned);
    const btn = document.createElement('button');
    btn.className = 'buy-btn';
    btn.disabled = state.credits < cost;
    btn.innerHTML = `
      <span>${def.name} <span class="owned">(${owned})</span></span>
      <span class="cost">${format(cost)} ¢</span>
    `;
    btn.title = def.desc;
    btn.onclick = () => buyShip(key);
    shipList.appendChild(btn);
  }
}

// ---------- Canvas (starfield + ship) ----------
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const stars = Array.from({ length: 80 }, () => ({
  x: Math.random() * canvas.width,
  y: Math.random() * canvas.height,
  z: Math.random() * 0.8 + 0.2,
  speed: Math.random() * 0.6 + 0.15,
}));

let shipBob = 0;

function draw() {
  ctx.fillStyle = '#000010';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Stars
  for (const s of stars) {
    s.x -= s.speed * s.z;
    if (s.x < 0) {
      s.x = canvas.width;
      s.y = Math.random() * canvas.height;
    }
    const size = s.z * 1.8;
    ctx.fillStyle = `rgba(200, 220, 255, ${0.4 + s.z * 0.6})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, size, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mothership
  shipBob += 0.03;
  const sx = canvas.width * 0.28;
  const sy = canvas.height * 0.5 + Math.sin(shipBob) * 6;

  // Glow
  const grad = ctx.createRadialGradient(sx, sy, 5, sx, sy, 50);
  grad.addColorStop(0, 'rgba(0, 212, 255, 0.35)');
  grad.addColorStop(1, 'transparent');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(sx, sy, 50, 0, Math.PI * 2);
  ctx.fill();

  // Hull
  ctx.fillStyle = '#1a1a3a';
  ctx.strokeStyle = '#00d4ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx + 40, sy);
  ctx.lineTo(sx - 25, sy - 18);
  ctx.lineTo(sx - 35, sy);
  ctx.lineTo(sx - 25, sy + 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cockpit
  ctx.fillStyle = '#00d4ff';
  ctx.beginPath();
  ctx.arc(sx + 12, sy, 6, 0, Math.PI * 2);
  ctx.fill();

  // Engine glow
  ctx.fillStyle = `rgba(123, 92, 255, ${0.6 + Math.sin(shipBob * 2) * 0.3})`;
  ctx.beginPath();
  ctx.ellipse(sx - 38, sy, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Drones orbiting if owned
  const droneCount = Math.min(state.ships.drone, 8);
  for (let i = 0; i < droneCount; i++) {
    const angle = shipBob * 0.7 + (i / droneCount) * Math.PI * 2;
    const dx = sx + Math.cos(angle) * 55;
    const dy = sy + Math.sin(angle) * 28;
    ctx.fillStyle = '#3dff9a';
    ctx.beginPath();
    ctx.arc(dx, dy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------- Main Loop ----------
function init() {
  const offline = load();
  if (offline) {
    const msg = document.getElementById('offline-msg');
    msg.classList.remove('hidden');
    const mins = Math.floor(offline.seconds / 60);
    msg.textContent = `Welcome back! While you were away (${mins}m) you earned ${format(offline.credits)} credits, ${format(offline.energy)} energy & ${format(offline.minerals)} minerals.`;
    setTimeout(() => msg.classList.add('hidden'), 12000);
  }

  renderShop();
  document.getElementById('reset-btn').onclick = reset;

  let last = performance.now();
  let uiTimer = 0;

  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.1); // clamp
    last = now;

    tick(dt);
    draw();

    uiTimer += dt;
    if (uiTimer >= 0.15) {
      renderResources();
      renderStats();
      // re-enable buttons when affordable
      renderShop();
      uiTimer = 0;
    }

    requestAnimationFrame(loop);
  }

  // Auto-save every 10s
  setInterval(save, 10000);
  window.addEventListener('beforeunload', save);

  requestAnimationFrame(loop);
}

init();
