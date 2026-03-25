# Catan Hand Tracker

A mobile-first static website for tracking your Catan hand — resources, development cards, dice rolls, trades, and victory points. No backend, no dependencies, no installation.

## Features

- **Resources** — Track Brick, Lumber, Ore, Grain, and Wool with tap-friendly +/− buttons
- **Dice Roller** — 2d6 with animation; auto-triggers robber alert on 7
- **Robber Button** — Manual robber trigger so players can self-check when another player rolls 7 or plays a Knight
- **Build Actions** — Road, Settlement, City, Dev Card with cost confirmation and resource validation
- **Trading** — Bank trades (auto-adjusted for harbors) and player trades
- **Harbor Config** — Toggle which harbors you own; affects bank trade ratios
- **Development Cards** — All standard cards with correct play rules (no same-turn play, one per turn)
- **Year of Plenty / Monopoly / Road Building** — Full play flows
- **Hand Hide Mode** — Collapse to a simple count view; leave your phone face-up safely
- **Victory Points** — Tracks settlements, cities, Largest Army, Longest Road, and VP cards
- **Persistent State** — Survives page refreshes via localStorage

## Deploy to GitHub Pages

1. Create a new GitHub repository (public, or private with Pages enabled on your plan)
2. Push or upload these files to the `main` branch:
   - `index.html`
   - `style.css`
   - `app.js`
   - `README.md`
3. Go to **Settings → Pages**
   - Source: **Deploy from a branch**
   - Branch: `main` / `/ (root)`
4. Click **Save** — your site will be live at:
   `https://<your-username>.github.io/<repo-name>/`

No build step required. The site is pure static HTML/CSS/JS.

## Local Usage

Just open `index.html` in any browser. No server needed.

For the best mobile experience, open the deployed GitHub Pages URL on your phone and use **Add to Home Screen** in your browser to install it as a PWA-like shortcut.

## Standard Catan Rules Enforced

| Rule | How it's handled |
|---|---|
| Discard on 7 | `floor(cards / 2)` with interactive discard picker |
| Dev card same-turn restriction | Cards bought this turn are blocked from being played |
| One dev card per turn | Second play is blocked until next dice roll |
| Knight before roll | UI label reminds player; Knight play is always available until turn tracking resets |
| City upgrades a settlement | Settlements auto-decrement when a city is built |
| Largest Army min 3 knights | Warning shown if toggled with fewer knights played |
| Longest Road min 5 roads | Warning shown if toggled with fewer roads built |
| VP cards revealed at end | No "Play" button; counted in VP total from the moment drawn |
