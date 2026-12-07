# Idle Space Empire

A 2D idle / incremental space game. Collect resources, upgrade your fleet, ascend for permanent power, and keep progressing even while you're offline.

## Play

Open `index.html` in a browser (or host the folder anywhere).

```bash
# Optional local server
npx serve .
```

## Features

- **Resource generation** – Credits, Energy, and Minerals tick in real time
- **Offline progress** – Time offline is calculated when you return (up to 24h)
- **Upgrades & Fleet** – Mining lasers, solar arrays, drones, freighters, explorer probes
- **Prestige / Ascension** – Reset the run for **Stardust**, a permanent currency
- **Permanent upgrades** – Spend Stardust on production mult, starting boost, offline efficiency, and cost reduction
- **2D canvas** – Starfield + mothership (gains a gold glow after your first ascent)
- **Save system** – Auto-saves to `localStorage` (migrates old v1 saves)

## Prestige guide

1. Earn **5,000+ total credits** in a single run.
2. Hit **Ascend to the Stars** to convert progress into **Stardust**.
3. Run progress (credits, upgrades, ships) resets; Stardust and permanent upgrades stay.
4. Spend Stardust on:
   - **Cosmic Amplifier** – +10% all production per level
   - **Emergency Cache** – +50 starting credits per level after ascend
   - **Time Dilation** – +5% offline efficiency per level
   - **Bulk Contracts** – −2% shop costs per level (floors at 50%)

Stardust gain scales with √(total credits this run), so longer runs still reward more.

## Planned

- Research tree
- Multiple star systems / sectors
- Random events & encounters
- Sound & richer particles

---

Made for fun. Feel free to fork and expand!
