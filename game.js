// Idle Space Empire — simple idle + prestige

const SAVE_KEY = 'idleSpaceEmpire_v3';
const PRESTIGE_THRESHOLD = 5000;

const state = {
  credits: 0,
  energy: 0,
  minerals: 0,
  totalCredits: 0,
  playTime: 0,
  lastSave: Date.now(),
  stardust: 0,
  prestigeCount: 0,
  upgrades: { miningLaser: 0, solarArray: 0, cargoBay: 0 },
  ships: { drone: 0, freighter: 0, explorer: 0 },
};

const UPGRADES = {
  miningLaser: { name: 'Mining Laser', desc: '+0.5 Minerals/s', baseCost: 15, costMult: 1.45, effect: (n) => n * 0.5 },
  solarArray:  { name: 'Solar Array',  desc: '+0.8 Energy/s',   baseCost: 25, costMult: 1.5,  effect: (n) => n * 0.8 },
  cargoBay:    { name: 'Cargo Bay',    desc: '+2 Credits/s',    baseCost: 40, costMult: 1.55, effect: (n) => n * 2 },
};

const SHIPS = {
  drone:     { name: 'Mining Drone',   desc: '+1.2 Minerals/s', baseCost: 50,  costMult: 1.35, minerals: 1.2, energy: 0,   credits: 0 },
  freighter: { name: 'Freighter',      desc: '+4 Credits/s',    baseCost: 120, costMult: 1.4,  minerals: 0,   energy: 0,   credits: 4 },
  explorer:  { name: 'Explorer Probe', desc: '+1.5 Energy/s',   baseCost: 200, costMult: 1.5,  minerals: 0,   energy: 1.5, credits: 0.5 },
};

function format(n) {
  if (n < 1000) return n.toFixed(1);
  if (n < 1e6) return (n / 1e3).toFixed(2) + 'K';
  if (n < 1e9) return (n / 1e6).toFixed(2) + 'M';
  return (n / 1e9).toFixed(2) + 'B';
}

function costOf(def, owned) {
  return Math.floor(def.baseCost * Math.pow(def.costMult, owned));
}

// Each Stardust = +5% production forever
function mult() {
  return 1 + state.stardust * 0.05;
}

function stardustGain() {
  if (state.totalCredits < PRESTIGE_THRESHOLD) return 0;
  return Math.floor(Math.sqrt(state.totalCredits / 500));
}

function getRates() {
  let minerals = UPGRADES.miningLaser.effect(state.upgrades.miningLaser);
  let energy = UPGRADES.solarArray.effect(state.upgrades.solarArray);
  let credits = UPGRADES.cargoBay.effect(state.upgrades.cargoBay);

  for (const [k, def] of Object.entries(SHIPS)) {
    const n = state.ships[k];
    minerals += def.minerals * n;
    energy += def.energy * n;
    credits += def.credits * n;
  }

  credits += 0.3;
  energy += 0.2;

  const m = mult();
  return { credits: credits * m, energy: energy * m, minerals: minerals * m };
}

function tick(dt) {
  const r = getRates();
  state.credits += r.credits * dt;
  state.energy += r.energy * dt;
  state.minerals += r.minerals * dt;
  state.totalCredits += r.credits * dt;
  state.playTime += dt;
}

function applyOffline() {
  const elapsed = (Date.now() - state.lastSave) / 1000;
  if (elapsed < 5) return null;
  const sec = Math.min(elapsed, 86400);
  const r = getRates();
  const gained = { credits: r.credits * sec, energy: r.energy * sec, minerals: r.minerals * sec };
  state.credits += gained.credits;
  state.energy += gained.energy;
  state.minerals += gained.minerals;
  state.totalCredits += gained.credits;
  state.playTime += sec;
  return { seconds: sec, ...gained };
}

function buyUpgrade(key) {
  const cost = costOf(UPGRADES[key], state.upgrades[key]);
  if (state.credits < cost) return;
  state.credits -= cost;
  state.upgrades[key]++;
  save();
}

function buyShip(key) {
  const cost = costOf(SHIPS[key], state.ships[key]);
  if (state.credits < cost) return;
  state.credits -= cost;
  state.ships[key]++;
  save();
}

function doPrestige() {
  const gain = stardustGain();
  if (gain <= 0) return;
  if (!confirm(`Ascend? Gain ${gain} Stardust and reset this run.`)) return;

  state.stardust += gain;
  state.prestigeCount++;
  state.credits = 0;
  state.energy = 0;
  state.minerals = 0;
  state.totalCredits = 0;
  state.upgrades = { miningLaser: 0, solarArray: 0, cargoBay: 0 };
  state.ships = { drone: 0, freighter: 0, explorer: 0 };

  const msg = document.getElementById('prestige-msg');
  msg.classList.remove('hidden');
  msg.textContent = `+${gain} Stardust · Production is now ×${mult().toFixed(2)}`;
  setTimeout(() => msg.classList.add('hidden'), 8000);
  save();
}

function save() {
  state.lastSave = Date.now();
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
}

function load() {
  // Prefer v3, fall back to v2/v1
  let raw = localStorage.getItem(SAVE_KEY)
    || localStorage.getItem('idleSpaceEmpire_v2')
    || localStorage.getItem('idleSpaceEmpire_v1');
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    Object.assign(state, data);
    state.upgrades = { miningLaser: 0, solarArray: 0, cargoBay: 0, ...data.upgrades };
    state.ships = { drone: 0, freighter: 0, explorer: 0, ...data.ships };
    state.stardust = data.stardust || 0;
    state.prestigeCount = data.prestigeCount || 0;
    // Drop old prestigeUpgrades if present — stardust alone drives the mult now
    return applyOffline();
  } catch {
    return null;
  }
}

function hardReset() {
  if (!confirm('Wipe ALL progress including Stardust?')) return;
  localStorage.removeItem(SAVE_KEY);
  localStorage.removeItem('idleSpaceEmpire_v2');
  localStorage.removeItem('idleSpaceEmpire_v1');
  location.reload();
}

// --- UI ---
function renderResources() {
  const r = getRates();
  document.getElementById('credits').textContent = format(state.credits);
  document.getElementById('energy').textContent = format(state.energy);
  document.getElementById('minerals').textContent = format(state.minerals);
  document.getElementById('credits-rate').textContent = `+${format(r.credits)} /s`;
  document.getElementById('energy-rate').textContent = `+${format(r.energy)} /s`;
  document.getElementById('minerals-rate').textContent = `+${format(r.minerals)} /s`;
  document.getElementById('stardust').textContent = state.stardust;
  document.getElementById('prestige-mult').textContent = `×${mult().toFixed(2)}`;
}

function renderStats() {
  const t = Math.floor(state.playTime);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  document.getElementById('play-time').textContent =
    h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m ${s}s` : `${s}s`;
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
    btn.innerHTML = `<span>${def.name} <span class="owned">(${owned})</span></span><span class="cost">${format(cost)} ¢</span>`;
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
    btn.innerHTML = `<span>${def.name} <span class="owned">(${owned})</span></span><span class="cost">${format(cost)} ¢</span>`;
    btn.title = def.desc;
    btn.onclick = () => buyShip(key);
    shipList.appendChild(btn);
  }

  // Prestige button
  const gain = stardustGain();
  const btn = document.getElementById('prestige-btn');
  document.getElementById('prestige-count').textContent = state.prestigeCount;
  document.getElementById('next-stardust').textContent = gain;
  btn.disabled = gain <= 0;
  btn.textContent = gain > 0 ? `Ascend (+${gain} Stardust)` : 'Ascend (need 5K credits)';
}

// --- Canvas ---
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
    if (s.x < 0) { s.x = canvas.width; s.y = Math.random() * canvas.height; }
    ctx.fillStyle = `rgba(200,220,255,${0.4 + s.z * 0.6})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.z * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  shipBob += 0.03;
  const sx = canvas.width * 0.28;
  const sy = canvas.height * 0.5 + Math.sin(shipBob) * 6;

  const glow = 50 + Math.min(state.prestigeCount * 4, 30);
  const g = ctx.createRadialGradient(sx, sy, 5, sx, sy, glow);
  g.addColorStop(0, 'rgba(0,212,255,0.35)');
  g.addColorStop(1, 'transparent');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, glow, 0, Math.PI * 2);
  ctx.fill();

  if (state.prestigeCount > 0) {
    ctx.strokeStyle = `rgba(255,215,0,${0.25 + Math.sin(shipBob) * 0.1})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, glow * 0.7, 0, Math.PI * 2);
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

  ctx.fillStyle = `rgba(123,92,255,${0.6 + Math.sin(shipBob * 2) * 0.3})`;
  ctx.beginPath();
  ctx.ellipse(sx - 38, sy, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  const drones = Math.min(state.ships.drone, 8);
  for (let i = 0; i < drones; i++) {
    const a = shipBob * 0.7 + (i / drones) * Math.PI * 2;
    ctx.fillStyle = '#3dff9a';
    ctx.beginPath();
    ctx.arc(sx + Math.cos(a) * 55, sy + Math.sin(a) * 28, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function init() {
  const offline = load();
  if (offline) {
    const msg = document.getElementById('offline-msg');
    msg.classList.remove('hidden');
    const mins = Math.floor(offline.seconds / 60);
    msg.textContent = `Welcome back (${mins}m offline): +${format(offline.credits)} credits`;
    setTimeout(() => msg.classList.add('hidden'), 10000);
  }

  document.getElementById('reset-btn').onclick = hardReset;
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
