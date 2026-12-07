// Idle Space Empire - Core Game Logic + Prestige

const SAVE_KEY = 'idleSpaceEmpire_v2';
const PRESTIGE_THRESHOLD = 5000; // total credits this run required to ascend

// ---------- Game State ----------
const state = {
  credits: 0,
  energy: 0,
  minerals: 0,
  totalCredits: 0,       // this run only
  lifetimeCredits: 0,    // never resets (except hard reset)
  playTime: 0,
  lastSave: Date.now(),

  // Prestige
  stardust: 0,
  prestigeCount: 0,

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

  // Permanent upgrades (bought with Stardust)
  prestigeUpgrades: {
    production: 0,   // +10% all rates per level
    startingBoost: 0, // start with more credits after prestige
    offlineBoost: 0,  // +5% offline efficiency per level
    costCut: 0,       // -2% shop costs per level (min 50%)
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

const PRESTIGE_UPGRADES = {
  production: {
    name: 'Cosmic Amplifier',
    desc: '+10% all production per level',
    baseCost: 1,
    costMult: 1.8,
  },
  startingBoost: {
    name: 'Emergency Cache',
    desc: '+50 starting credits per level after ascend',
    baseCost: 2,
    costMult: 1.7,
  },
  offlineBoost: {
    name: 'Time Dilation',
    desc: '+5% offline progress efficiency per level',
    baseCost: 3,
    costMult: 1.9,
  },
  costCut: {
    name: 'Bulk Contracts',
    desc: '-2% upgrade & ship costs per level (floor 50%)',
    baseCost: 2,
    costMult: 1.75,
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
  let cost = def.baseCost * Math.pow(def.costMult, owned);
  // Permanent cost reduction
  const cut = Math.min(0.5, state.prestigeUpgrades.costCut * 0.02);
  cost *= 1 - cut;
  return Math.floor(cost);
}

function prestigeCostOf(def, owned) {
  return Math.floor(def.baseCost * Math.pow(def.costMult, owned));
}

/** Production multiplier from prestige upgrades + base 1.0 */
function getProductionMult() {
  return 1 + state.prestigeUpgrades.production * 0.1;
}

/** How much Stardust you would gain if you prestiged right now */
function calculateStardustGain() {
  if (state.totalCredits < PRESTIGE_THRESHOLD) return 0;
  // Soft scaling: sqrt so early prestiges feel good, later ones still grow
  return Math.floor(Math.sqrt(state.totalCredits / 500));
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

  const mult = getProductionMult();
  return {
    credits: credits * mult,
    energy: energy * mult,
    minerals: minerals * mult,
  };
}

// ---------- Production Tick ----------
function tick(dt) {
  const rates = getRates();
  state.credits += rates.credits * dt;
  state.energy += rates.energy * dt;
  state.minerals += rates.minerals * dt;
  state.totalCredits += rates.credits * dt;
  state.lifetimeCredits += rates.credits * dt;
  state.playTime += dt;
}

// ---------- Offline Progress ----------
function applyOffline() {
  const now = Date.now();
  const elapsed = (now - state.lastSave) / 1000;
  if (elapsed < 5) return null;

  const offlineSec = Math.min(elapsed, 86400);
  const offlineMult = 1 + state.prestigeUpgrades.offlineBoost * 0.05;
  const rates = getRates();
  const gained = {
    credits: rates.credits * offlineSec * offlineMult,
    energy: rates.energy * offlineSec * offlineMult,
    minerals: rates.minerals * offlineSec * offlineMult,
  };

  state.credits += gained.credits;
  state.energy += gained.energy;
  state.minerals += gained.minerals;
  state.totalCredits += gained.credits;
  state.lifetimeCredits += gained.credits;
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

function buyPrestigeUpgrade(key) {
  const def = PRESTIGE_UPGRADES[key];
  const owned = state.prestigeUpgrades[key];
  const cost = prestigeCostOf(def, owned);
  if (state.stardust < cost) return;
  state.stardust -= cost;
  state.prestigeUpgrades[key]++;
  renderShop();
  renderPrestige();
  save();
}

// ---------- Prestige ----------
function canPrestige() {
  return state.totalCredits >= PRESTIGE_THRESHOLD && calculateStardustGain() > 0;
}

function doPrestige() {
  const gain = calculateStardustGain();
  if (gain <= 0) return;

  if (!confirm(
    `Ascend and reset this run?\n\nYou will gain ${gain} Stardust.\nUpgrades, ships, and current resources will reset.\nPermanent upgrades and Stardust are kept.`
  )) return;

  state.stardust += gain;
  state.prestigeCount++;

  // Reset run progress
  state.credits = 0;
  state.energy = 0;
  state.minerals = 0;
  state.totalCredits = 0;
  state.upgrades = { miningLaser: 0, solarArray: 0, cargoBay: 0 };
  state.ships = { drone: 0, freighter: 0, explorer: 0 };

  // Starting boost from permanent upgrade
  const startCredits = state.prestigeUpgrades.startingBoost * 50;
  state.credits = startCredits;
  state.totalCredits = startCredits;
  state.lifetimeCredits += startCredits; // already counted if earned, but seed is fine as small

  // Flash message
  const msg = document.getElementById('prestige-msg');
  msg.classList.remove('hidden');
  msg.textContent = `Ascension complete! +${gain} Stardust · Production multiplier is now ×${getProductionMult().toFixed(2)}`;
  setTimeout(() => msg.classList.add('hidden'), 10000);

  renderShop();
  renderPrestige();
  renderResources();
  renderStats();
  save();
}

// ---------- Save / Load ----------
function save() {
  state.lastSave = Date.now();
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
}

function load() {
  // Migrate from v1 if present
  let raw = localStorage.getItem(SAVE_KEY);
  if (!raw) {
    const old = localStorage.getItem('idleSpaceEmpire_v1');
    if (old) {
      try {
        const data = JSON.parse(old);
        Object.assign(state, data);
        // Ensure prestige fields exist
        state.stardust = state.stardust || 0;
        state.prestigeCount = state.prestigeCount || 0;
        state.lifetimeCredits = state.lifetimeCredits || state.totalCredits || 0;
        state.prestigeUpgrades = state.prestigeUpgrades || {
          production: 0,
          startingBoost: 0,
          offlineBoost: 0,
          costCut: 0,
        };
        localStorage.removeItem('idleSpaceEmpire_v1');
        save();
        return applyOffline();
      } catch {
        /* ignore bad old save */
      }
    }
    return null;
  }

  try {
    const data = JSON.parse(raw);
    // Deep-merge nested objects so new fields are safe
    Object.assign(state, data);
    state.upgrades = { ...{ miningLaser: 0, solarArray: 0, cargoBay: 0 }, ...data.upgrades };
    state.ships = { ...{ drone: 0, freighter: 0, explorer: 0 }, ...data.ships };
    state.prestigeUpgrades = {
      production: 0,
      startingBoost: 0,
      offlineBoost: 0,
      costCut: 0,
      ...data.prestigeUpgrades,
    };
    state.stardust = data.stardust || 0;
    state.prestigeCount = data.prestigeCount || 0;
    state.lifetimeCredits = data.lifetimeCredits || data.totalCredits || 0;
    return applyOffline();
  } catch {
    return null;
  }
}

function reset() {
  if (!confirm('HARD RESET: Wipe ALL progress including Stardust and prestige upgrades? This cannot be undone.')) return;
  localStorage.removeItem(SAVE_KEY);
  localStorage.removeItem('idleSpaceEmpire_v1');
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

  document.getElementById('stardust').textContent = format(state.stardust);
  document.getElementById('prestige-mult').textContent = `×${getProductionMult().toFixed(2)} mult`;
}

function renderStats() {
  const t = Math.floor(state.playTime);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  document.getElementById('play-time').textContent =
    h > 0 ? `${h}h ${m}m ${s}s` : m > 0 ? `${m}m ${s}s` : `${s}s`;
  document.getElementById('total-credits').textContent = format(state.totalCredits);
  document.getElementById('lifetime-credits').textContent = format(state.lifetimeCredits);
  document.getElementById('drone-count').textContent = state.ships.drone;
}

function renderPrestige() {
  document.getElementById('prestige-count').textContent = state.prestigeCount;
  const next = calculateStardustGain();
  document.getElementById('next-stardust').textContent = next > 0 ? `+${next}` : '—';

  const btn = document.getElementById('prestige-btn');
  btn.disabled = !canPrestige();
  if (canPrestige()) {
    btn.textContent = `Ascend (+${next} Stardust)`;
  } else if (state.totalCredits < PRESTIGE_THRESHOLD) {
    const pct = Math.min(100, (state.totalCredits / PRESTIGE_THRESHOLD) * 100).toFixed(0);
    btn.textContent = `Ascend (${pct}% to threshold)`;
  } else {
    btn.textContent = 'Ascend to the Stars';
  }

  const list = document.getElementById('prestige-upgrades-list');
  list.innerHTML = '';
  for (const [key, def] of Object.entries(PRESTIGE_UPGRADES)) {
    const owned = state.prestigeUpgrades[key];
    const cost = prestigeCostOf(def, owned);
    const btnEl = document.createElement('button');
    btnEl.className = 'buy-btn prestige-up';
    btnEl.disabled = state.stardust < cost;
    btnEl.innerHTML = `
      <span>${def.name} <span class="owned">(${owned})</span></span>
      <span class="cost">${cost} ✦</span>
    `;
    btnEl.title = def.desc;
    btnEl.onclick = () => buyPrestigeUpgrade(key);
    list.appendChild(btnEl);
  }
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

  renderPrestige();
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

  shipBob += 0.03;
  const sx = canvas.width * 0.28;
  const sy = canvas.height * 0.5 + Math.sin(shipBob) * 6;

  // Stronger glow after prestige
  const glowSize = 50 + Math.min(state.prestigeCount * 4, 30);
  const grad = ctx.createRadialGradient(sx, sy, 5, sx, sy, glowSize);
  grad.addColorStop(0, 'rgba(0, 212, 255, 0.35)');
  grad.addColorStop(1, 'transparent');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(sx, sy, glowSize, 0, Math.PI * 2);
  ctx.fill();

  // Gold accent ring when player has prestiged
  if (state.prestigeCount > 0) {
    ctx.strokeStyle = `rgba(255, 215, 0, ${0.25 + Math.sin(shipBob) * 0.1})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, glowSize * 0.7, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#1a1a3a';
  ctx.strokeStyle = state.prestigeCount > 0 ? '#ffd700' : '#00d4ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx + 40, sy);
  ctx.lineTo(sx - 25, sy - 18);
  ctx.lineTo(sx - 35, sy);
  ctx.lineTo(sx - 25, sy + 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = state.prestigeCount > 0 ? '#ffd700' : '#00d4ff';
  ctx.beginPath();
  ctx.arc(sx + 12, sy, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(123, 92, 255, ${0.6 + Math.sin(shipBob * 2) * 0.3})`;
  ctx.beginPath();
  ctx.ellipse(sx - 38, sy, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();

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
  document.getElementById('prestige-btn').onclick = doPrestige;

  let last = performance.now();
  let uiTimer = 0;

  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;

    tick(dt);
    draw();

    uiTimer += dt;
    if (uiTimer >= 0.15) {
      renderResources();
      renderStats();
      renderShop();
      uiTimer = 0;
    }

    requestAnimationFrame(loop);
  }

  setInterval(save, 10000);
  window.addEventListener('beforeunload', save);

  requestAnimationFrame(loop);
}

init();
