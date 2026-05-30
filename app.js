/* ═══════════════════════════════════════════════════════════
   CATAN HAND TRACKER — app.js
   Pure vanilla JS, no dependencies.
   State is persisted to localStorage on every mutation.
════════════════════════════════════════════════════════════ */

// ── A. STATE ────────────────────────────────────────────────
const DEFAULT_STATE = {
  playerName: '',
  playerColor: '',
  gameStarted: false,
  resources: { brick: 0, lumber: 0, ore: 0, grain: 0, wool: 0 },
  devCards: { knight: 0, roadBuilding: 0, yearOfPlenty: 0, monopoly: 0, victoryPoint: 0 },
  newDevCardsThisTurn: { knight: 0, roadBuilding: 0, yearOfPlenty: 0, monopoly: 0, victoryPoint: 0 },
  devCardPlayedThisTurn: false,
  knightsPlayed: 0,
  harbors: { threeToOne: false, brick: false, lumber: false, ore: false, grain: false, wool: false },
  vp: { settlements: 0, cities: 0, largestArmy: false, longestRoad: false, roadsBuilt: 0 },
  lastRoll: null,
  handHidden: false,
  virtualDeck: null, // null = not yet built; built on game start
};

let state = JSON.parse(JSON.stringify(DEFAULT_STATE));

const STORAGE_KEY = 'catan-hand-tracker-state';

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      // Deep merge to handle new fields added in updates
      state = deepMerge(JSON.parse(JSON.stringify(DEFAULT_STATE)), parsed);
    }
  } catch (e) {
    console.warn('Could not load saved state', e);
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Could not save state', e);
  }
}

function resetState() {
  localStorage.removeItem(STORAGE_KEY);
  state = JSON.parse(JSON.stringify(DEFAULT_STATE));
}

function deepMerge(target, source) {
  for (const key of Object.keys(source)) {
    if (source[key] !== null && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      if (!target[key] || typeof target[key] !== 'object') target[key] = {};
      deepMerge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}

// ── B. COMPUTED HELPERS ─────────────────────────────────────
function getTotalCards() {
  return Object.values(state.resources).reduce((a, b) => a + b, 0);
}

function getTotalVP() {
  return (
    state.vp.settlements * 1 +
    state.vp.cities * 2 +
    (state.vp.largestArmy ? 2 : 0) +
    (state.vp.longestRoad ? 2 : 0) +
    state.devCards.victoryPoint
  );
}

function getTradeRatio(resource) {
  if (state.harbors[resource]) return 2;
  if (state.harbors.threeToOne) return 3;
  return 4;
}

function canAfford(costs) {
  return Object.entries(costs).every(([res, amt]) => state.resources[res] >= amt);
}

function getDiscardTarget() {
  const total = getTotalCards();
  return total > 7 ? Math.floor(total / 2) : 0;
}

const COSTS = {
  road:       { brick: 1, lumber: 1 },
  settlement: { brick: 1, lumber: 1, wool: 1, grain: 1 },
  city:       { grain: 2, ore: 3 },
  devCard:    { ore: 1, grain: 1, wool: 1 },
};

const RES_NAMES = { brick: 'Brick', lumber: 'Lumber', ore: 'Ore', grain: 'Grain', wool: 'Wool' };
const RES_ICONS = { brick: '🧱', lumber: '🌲', ore: '⛏️', grain: '🌾', wool: '🐑' };
const RESOURCES = ['brick', 'lumber', 'ore', 'grain', 'wool'];

const DEV_NAMES = {
  knight: 'Knight', roadBuilding: 'Road Building',
  yearOfPlenty: 'Year of Plenty', monopoly: 'Monopoly', victoryPoint: 'Victory Point'
};

// ── B2. DECK ─────────────────────────────────────────────────
// Standard Catan dev card deck: 25 cards total
function buildDeck() {
  const deck = [
    ...Array(14).fill('knight'),
    ...Array(5).fill('victoryPoint'),
    ...Array(2).fill('roadBuilding'),
    ...Array(2).fill('yearOfPlenty'),
    ...Array(2).fill('monopoly'),
  ];
  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function drawFromDeck() {
  if (!state.virtualDeck || state.virtualDeck.length === 0) {
    // Refund the cost — deck is empty
    const costs = COSTS.devCard;
    for (const [res, amt] of Object.entries(costs)) state.resources[res] += amt;
    saveState();
    render();
    showToast('🃏 The development card deck is empty!');
    return;
  }

  const type = state.virtualDeck.pop();
  state.devCards[type]++;
  state.newDevCardsThisTurn[type]++;

  if (type === 'victoryPoint') {
    // Brief, discreet toast — player should shield their screen
    showToast('🌟 Victory Point card! (keep it secret)', 2000);
  } else {
    showToast(`🃏 Drew: ${DEV_NAMES[type]} (${state.virtualDeck.length} left in deck)`);
  }

  saveState();
  render();
}

// ── C. RENDER ───────────────────────────────────────────────
function render() {
  renderResources();
  renderDevCards();
  renderVP();
  renderDice();
  renderBuyButtons();
  renderHarbors();
  renderHandHidden();
  renderBadgeToggles();
}

function renderResources() {
  const total = getTotalCards();
  const badge = document.getElementById('total-cards-badge');
  badge.textContent = total === 1 ? '1 card' : `${total} cards`;
  badge.classList.toggle('cards-warning', total >= 8);

  for (const res of RESOURCES) {
    const countEl = document.getElementById(`count-${res}`);
    if (countEl) countEl.textContent = state.resources[res];

    const minusBtn = document.querySelector(`.btn-res-minus[data-resource="${res}"]`);
    if (minusBtn) minusBtn.disabled = state.resources[res] <= 0;
  }
}

function renderDevCards() {
  let anyCards = false;
  for (const type of ['knight', 'roadBuilding', 'yearOfPlenty', 'monopoly', 'victoryPoint']) {
    const count = state.devCards[type];
    const countEl = document.getElementById(`dev-count-${type}`);
    if (countEl) countEl.textContent = count;

    const row = document.getElementById(`dev-row-${type}`);
    if (row) row.style.opacity = count === 0 ? '0.4' : '1';

    const playBtn = row ? row.querySelector('.btn-play') : null;
    if (playBtn) {
      const boughtThisTurn = type !== 'knight' && state.newDevCardsThisTurn[type] > 0;
      const alreadyPlayedOne = state.devCardPlayedThisTurn;
      playBtn.disabled = count === 0 || boughtThisTurn || alreadyPlayedOne;
    }

    if (count > 0) anyCards = true;
  }

  document.getElementById('knights-played-count').textContent = state.knightsPlayed;

  const deckEl = document.getElementById('deck-remaining');
  if (deckEl) {
    const remaining = state.virtualDeck ? state.virtualDeck.length : 25;
    deckEl.textContent = `${remaining} / 25 cards left in deck`;
  }

  const warningEl = document.getElementById('dev-turn-warning');
  warningEl.hidden = !state.devCardPlayedThisTurn;
}

function renderVP() {
  const totalVP = getTotalVP();
  // Header shows only public VP — VP dev cards are secret and excluded
  const publicVP = totalVP - state.devCards.victoryPoint;
  document.getElementById('vp-display').textContent = `VP: ${publicVP}`;
  document.getElementById('vp-total').textContent = totalVP;
  document.getElementById('vp-settlements').textContent = state.vp.settlements;
  document.getElementById('vp-cities').textContent = state.vp.cities;
  document.getElementById('vp-devcards').textContent = state.devCards.victoryPoint;
  document.getElementById('vp-roads-built').textContent = state.vp.roadsBuilt;
  checkWinCondition();
}

function renderDice() {
  if (state.lastRoll) {
    document.getElementById('die1').textContent = state.lastRoll.die1;
    document.getElementById('die2').textContent = state.lastRoll.die2;
  }
}

function renderBuyButtons() {
  for (const [item, costs] of Object.entries(COSTS)) {
    const btn = document.querySelector(`.buy-btn[data-item="${item}"]`);
    if (!btn) continue;
    const affordable = canAfford(costs);
    btn.classList.toggle('cant-afford', !affordable);
  }
}

function renderHarbors() {
  for (const key of Object.keys(state.harbors)) {
    const cb = document.querySelector(`[data-harbor="${key}"]`);
    if (cb) cb.checked = state.harbors[key];
  }
  // Update ratio badge based on current "give" selection
  updateBankRatioBadge();
}

function renderBadgeToggles() {
  document.getElementById('toggle-largest-army').classList.toggle('active', state.vp.largestArmy);
  document.getElementById('toggle-longest-road').classList.toggle('active', state.vp.longestRoad);
}

function renderHandHidden() {
  const gameScreen = document.getElementById('game-screen');
  gameScreen.classList.toggle('hand-hidden', state.handHidden);
  const btn = document.getElementById('toggle-hand-btn');
  btn.title = state.handHidden ? 'Show Hand' : 'Hide Hand';
  btn.textContent = state.handHidden ? '👁️' : '🙈';
}

function updateBankRatioBadge() {
  const give = document.getElementById('bank-give');
  if (!give) return;
  const resource = give.value;
  const ratio = getTradeRatio(resource);
  document.getElementById('bank-ratio').textContent = `${ratio}:1`;
}

// ── D. RESOURCE OPS ─────────────────────────────────────────
function addResource(resource, amount) {
  state.resources[resource] = Math.max(0, state.resources[resource] + amount);
  saveState();
  render();
  flashCount(resource, 'add');
}

function removeResource(resource, amount) {
  state.resources[resource] = Math.max(0, state.resources[resource] - amount);
  saveState();
  render();
  flashCount(resource, 'remove');
}

function flashCount(resource, type) {
  const el = document.getElementById(`count-${resource}`);
  if (!el) return;
  el.classList.remove('flash-add', 'flash-remove');
  void el.offsetWidth; // reflow to restart animation
  el.classList.add(`flash-${type}`);
  setTimeout(() => el.classList.remove(`flash-${type}`), 400);
}

// ── E. DICE ──────────────────────────────────────────────────
function rollDice() {
  const rollBtn = document.getElementById('roll-dice-btn');
  rollBtn.disabled = true;

  const die1El = document.getElementById('die1');
  const die2El = document.getElementById('die2');
  die1El.classList.add('rolling');
  die2El.classList.add('rolling');

  // Reset turn tracking on each roll (new turn)
  state.devCardPlayedThisTurn = false;
  state.newDevCardsThisTurn = { knight: 0, roadBuilding: 0, yearOfPlenty: 0, monopoly: 0, victoryPoint: 0 };

  setTimeout(() => {
    const die1 = Math.floor(Math.random() * 6) + 1;
    const die2 = Math.floor(Math.random() * 6) + 1;
    const total = die1 + die2;

    state.lastRoll = { die1, die2, total };
    saveState();

    die1El.textContent = die1;
    die2El.textContent = die2;
    die1El.classList.remove('rolling');
    die2El.classList.remove('rolling');

    const resultEl = document.getElementById('dice-result');
    if (total === 7) {
      resultEl.textContent = `Total: ${total} — ROBBER ACTIVATED!`;
      resultEl.className = 'robber';
      handleRobberCheck();
    } else {
      resultEl.textContent = `Total: ${total}`;
      resultEl.className = '';
    }

    rollBtn.disabled = false;
    render();
  }, 520);
}

function handleRobberCheck() {
  const discardTarget = getDiscardTarget();
  if (discardTarget > 0) {
    openDiscardModal();
  } else {
    showToast(`🗡️ Robber! Move the robber & steal a card. You're safe (${getTotalCards()} cards).`);
  }
}

function manualRobberCheck() {
  const discardTarget = getDiscardTarget();
  if (discardTarget > 0) {
    openDiscardModal();
  } else {
    showToast(`✅ You're safe! (${getTotalCards()} cards — 7 or fewer)`);
  }
}

// ── F. BUY ACTIONS ───────────────────────────────────────────
let pendingBuyAction = null;

function attemptBuy(item) {
  const costs = COSTS[item];
  if (!canAfford(costs)) {
    const btn = document.querySelector(`.buy-btn[data-item="${item}"]`);
    if (btn) {
      btn.classList.add('shake');
      setTimeout(() => btn.classList.remove('shake'), 400);
    }
    showToast('❌ Not enough resources');
    return;
  }

  const costStr = Object.entries(costs)
    .map(([res, amt]) => `${amt} ${RES_NAMES[res]}`)
    .join(', ');

  const itemLabels = {
    road: 'Road', settlement: 'Settlement', city: 'City', devCard: 'Development Card'
  };

  document.getElementById('confirm-title').textContent = `Build ${itemLabels[item]}?`;
  document.getElementById('confirm-message').textContent = `This will cost: ${costStr}`;
  pendingBuyAction = item;
  showModal('confirm-modal');
}

function executeBuy(item) {
  const costs = COSTS[item];
  for (const [res, amt] of Object.entries(costs)) {
    state.resources[res] = Math.max(0, state.resources[res] - amt);
  }

  if (item === 'road') {
    state.vp.roadsBuilt++;
    showToast('🛤️ Road built! Place it on the board.');
  } else if (item === 'settlement') {
    if (state.vp.settlements < 5) state.vp.settlements++;
    showToast('🏘️ Settlement built! Place it on the board.');
  } else if (item === 'city') {
    if (state.vp.cities < 4) {
      state.vp.cities++;
      if (state.vp.settlements > 0) state.vp.settlements--;
    }
    showToast('🏙️ City built! Replace a settlement on the board.');
  } else if (item === 'devCard') {
    state.devCardBoughtThisTurn = true;
    drawFromDeck(); // auto-draws from virtual deck, handles save/render/toast
    return;
  }

  saveState();
  render();
}

// ── G. TRADE ─────────────────────────────────────────────────
function executeBankTrade() {
  const giveRes = document.getElementById('bank-give').value;
  const getRes  = document.getElementById('bank-receive').value;

  if (giveRes === getRes) {
    showToast('❌ Cannot trade for the same resource');
    return;
  }

  const ratio = getTradeRatio(giveRes);
  if (state.resources[giveRes] < ratio) {
    showToast(`❌ Need ${ratio} ${RES_NAMES[giveRes]} for this trade`);
    return;
  }

  state.resources[giveRes] -= ratio;
  state.resources[getRes]  += 1;
  saveState();
  render();
  showToast(`✅ Traded ${ratio} ${RES_NAMES[giveRes]} → 1 ${RES_NAMES[getRes]}`);
}

let playerGiveAmt    = 1;
let playerReceiveAmt = 1;

function executePlayerTrade() {
  const giveRes    = document.getElementById('player-give-res').value;
  const receiveRes = document.getElementById('player-receive-res').value;

  if (state.resources[giveRes] < playerGiveAmt) {
    showToast(`❌ Not enough ${RES_NAMES[giveRes]}`);
    return;
  }
  if (playerGiveAmt <= 0 || playerReceiveAmt <= 0) {
    showToast('❌ Amounts must be at least 1');
    return;
  }

  state.resources[giveRes]    -= playerGiveAmt;
  state.resources[receiveRes] += playerReceiveAmt;
  saveState();
  render();
  showToast(`✅ Traded ${playerGiveAmt} ${RES_NAMES[giveRes]} for ${playerReceiveAmt} ${RES_NAMES[receiveRes]}`);
  playerGiveAmt = 1;
  playerReceiveAmt = 1;
  document.getElementById('player-give-amt').textContent    = '1';
  document.getElementById('player-receive-amt').textContent = '1';
}

// ── H. DEV CARDS ─────────────────────────────────────────────

function playDevCard(type) {
  if (state.devCards[type] <= 0) return;

  if (type !== 'knight' && state.newDevCardsThisTurn[type] > 0) {
    showToast('⚠️ Cannot play a card you bought this turn');
    return;
  }

  if (state.devCardPlayedThisTurn) {
    showToast('⚠️ Already played a dev card this turn');
    return;
  }

  state.devCards[type]--;
  state.devCardPlayedThisTurn = true;

  switch (type) {
    case 'knight':       handleKnight();       break;
    case 'roadBuilding': handleRoadBuilding();  break;
    case 'yearOfPlenty': handleYearOfPlenty();  break;
    case 'monopoly':     handleMonopoly();      break;
  }

  saveState();
  render();
}

function handleKnight() {
  state.knightsPlayed++;
  saveState();
  render();

  const discardTarget = getDiscardTarget();
  if (discardTarget > 0) {
    showToast(`⚔️ Knight played! Move the robber & steal. (Discard ${discardTarget} cards)`);
    openDiscardModal();
  } else {
    showToast(`⚔️ Knight played! Move the robber & steal a card. (${state.knightsPlayed} knights total)`);
  }
}

function handleRoadBuilding() {
  showToast('🛤️ Road Building! Place 2 free roads on the board.');
  state.vp.roadsBuilt += 2;
  saveState();
  render();
}

function handleYearOfPlenty() {
  showModal('yop-modal');
}

function handleMonopoly() {
  document.getElementById('mono-amount').textContent = '0';
  monoAmount = 0;
  showModal('monopoly-modal');
}

let monoAmount = 0;

function confirmYearOfPlenty() {
  const res1 = document.getElementById('yop-res1').value;
  const res2 = document.getElementById('yop-res2').value;
  state.resources[res1]++;
  state.resources[res2]++;
  saveState();
  render();
  hideModal('yop-modal');
  showToast(`🎁 Took 1 ${RES_NAMES[res1]} and 1 ${RES_NAMES[res2]} from bank`);
}

function confirmMonopoly() {
  const res = document.getElementById('mono-resource').value;
  if (monoAmount > 0) {
    state.resources[res] += monoAmount;
    saveState();
    render();
  }
  hideModal('monopoly-modal');
  showToast(`💰 Collected ${monoAmount} ${RES_NAMES[res]} via Monopoly`);
}

// ── I0. STEAL ────────────────────────────────────────────────
function confirmSteal() {
  if (getTotalCards() === 0) {
    showToast('👑 Nothing to steal — your hand is empty!');
    return;
  }
  document.getElementById('confirm-title').textContent = 'Robber Stealing From You?';
  document.getElementById('confirm-message').textContent = 'A random card will be removed from your hand.';
  pendingBuyAction = '__steal__';
  showModal('confirm-modal');
}

function stealRandomCard() {
  const pool = [];
  for (const res of RESOURCES) {
    for (let i = 0; i < state.resources[res]; i++) pool.push(res);
  }
  const stolen = pool[Math.floor(Math.random() * pool.length)];
  state.resources[stolen] = Math.max(0, state.resources[stolen] - 1);
  saveState();
  render();

  const display = document.getElementById('steal-result-display');
  display.textContent = `${RES_ICONS[stolen]} ${RES_NAMES[stolen]}`;
  showModal('steal-modal');
}

// ── I. DISCARD ───────────────────────────────────────────────
let discardSelected = { brick: 0, lumber: 0, ore: 0, grain: 0, wool: 0 };

function openDiscardModal() {
  const target = getDiscardTarget();
  discardSelected = { brick: 0, lumber: 0, ore: 0, grain: 0, wool: 0 };

  document.getElementById('discard-target').textContent = target;
  document.getElementById('discard-needed').textContent = target;

  for (const res of RESOURCES) {
    document.getElementById(`discard-avail-${res}`).textContent = `(${state.resources[res]})`;
    document.getElementById(`discard-count-${res}`).textContent = '0';
  }

  renderDiscardProgress();
  showModal('discard-modal');
}

function renderDiscardProgress() {
  const total = Object.values(discardSelected).reduce((a, b) => a + b, 0);
  const target = getDiscardTarget();
  document.getElementById('discard-selected').textContent = total;
  document.getElementById('discard-confirm-btn').disabled = total !== target;
}

function adjustDiscard(resource, delta) {
  const current = discardSelected[resource];
  const available = state.resources[resource];
  const totalSelected = Object.values(discardSelected).reduce((a, b) => a + b, 0);
  const target = getDiscardTarget();

  if (delta > 0 && current >= available) return;
  if (delta > 0 && totalSelected >= target) return;
  if (delta < 0 && current <= 0) return;

  discardSelected[resource] += delta;
  document.getElementById(`discard-count-${resource}`).textContent = discardSelected[resource];
  renderDiscardProgress();
}

function confirmDiscard() {
  for (const res of RESOURCES) {
    state.resources[res] = Math.max(0, state.resources[res] - discardSelected[res]);
  }
  saveState();
  render();
  hideModal('discard-modal');
  showToast(`🗑️ Cards discarded. ${getTotalCards()} cards remaining.`);
}

// ── I1. WIN CONDITION ────────────────────────────────────────
function checkWinCondition() {
  if (getTotalVP() < 10) return;
  if (!document.getElementById('win-modal').hidden) return;
  launchConfetti();
  document.getElementById('win-vp-display').textContent = `${getTotalVP()} VP`;
  showModal('win-modal');
}

function launchConfetti() {
  const colors = ['#C8960A', '#E8B820', '#D32F2F', '#1565C0', '#2E7D32', '#E65100', '#F0E6D0'];
  const container = document.body;

  for (let i = 0; i < 80; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.cssText = `
      left: ${Math.random() * 100}vw;
      background: ${colors[Math.floor(Math.random() * colors.length)]};
      width: ${6 + Math.random() * 8}px;
      height: ${6 + Math.random() * 8}px;
      animation-delay: ${Math.random() * 1.5}s;
      animation-duration: ${2 + Math.random() * 2}s;
      border-radius: ${Math.random() > 0.5 ? '50%' : '2px'};
    `;
    container.appendChild(piece);
    piece.addEventListener('animationend', () => piece.remove());
  }
}

// ── J. VP ────────────────────────────────────────────────────
function updateVP(field, delta) {
  if (field === 'settlements') {
    const next = state.vp.settlements + delta;
    if (next < 0 || next > 5) return;
    state.vp.settlements = next;
  } else if (field === 'cities') {
    const next = state.vp.cities + delta;
    if (next < 0 || next > 4) return;
    state.vp.cities = next;
    // City upgrade removes a settlement
    if (delta > 0 && state.vp.settlements > 0) {
      state.vp.settlements--;
    }
  } else if (field === 'roadsBuilt') {
    state.vp.roadsBuilt = Math.max(0, state.vp.roadsBuilt + delta);
  }
  saveState();
  render();
}

function toggleBadge(badge) {
  if (badge === 'largestArmy' && !state.vp.largestArmy && state.knightsPlayed < 3) {
    showToast('⚠️ Largest Army requires at least 3 knights played');
  }
  if (badge === 'longestRoad' && !state.vp.longestRoad && state.vp.roadsBuilt < 5) {
    showToast('⚠️ Longest Road requires at least 5 roads built');
  }
  state.vp[badge] = !state.vp[badge];
  saveState();
  render();
}

// ── K. MODALS ────────────────────────────────────────────────
function showModal(id) {
  document.getElementById(id).hidden = false;
}

function hideModal(id) {
  document.getElementById(id).hidden = true;
}

function showToast(message, duration = 2800) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.hidden = false;

  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => {
    toast.hidden = true;
  }, duration);
}

// ── L. TABS ──────────────────────────────────────────────────
function switchTab(panel, tab) {
  const bar = document.querySelector(`#${panel} .tab-bar`);
  if (!bar) return;
  bar.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  document.getElementById(`tab-bank`).hidden   = true;
  document.getElementById(`tab-player`).hidden = true;
  document.getElementById(`tab-harbors`).hidden = true;
  const target = document.getElementById(`tab-${tab}`);
  if (target) target.hidden = false;
}

// ── M. PANELS (collapsible) ──────────────────────────────────
function togglePanel(bodyId) {
  const body = document.getElementById(bodyId);
  if (!body) return;
  const panel = body.closest('.panel');
  panel.classList.toggle('collapsed');
}

// ── N. SCREENS ───────────────────────────────────────────────
function showSetupScreen() {
  document.getElementById('setup-screen').hidden = false;
  document.getElementById('game-screen').hidden  = true;

  const hasSave = localStorage.getItem(STORAGE_KEY) !== null;
  document.getElementById('resume-game-btn').hidden = !hasSave;
}

function showGameScreen() {
  // Build the virtual deck on first game start (or migrate old saves that lack it)
  if (!state.virtualDeck) {
    state.virtualDeck = buildDeck();
    saveState();
  }

  document.getElementById('setup-screen').hidden = true;
  document.getElementById('game-screen').hidden  = false;

  document.getElementById('player-name-display').textContent = state.playerName || 'Player';
  const dot = document.getElementById('player-dot');
  dot.className = 'player-dot';
  if (state.playerColor) dot.classList.add(state.playerColor);

  render();
}

// ── O. SETUP ─────────────────────────────────────────────────
function startGame() {
  const nameInput = document.getElementById('player-name');
  const name = nameInput.value.trim();
  if (!name) {
    nameInput.focus();
    nameInput.style.borderColor = '#C0392B';
    setTimeout(() => nameInput.style.borderColor = '', 800);
    showToast('⚠️ Please enter your name');
    return;
  }

  const selectedColor = document.querySelector('.color-swatch.selected');
  if (!selectedColor) {
    showToast('⚠️ Please choose a color');
    return;
  }

  state.playerName  = name;
  state.playerColor = selectedColor.dataset.color;
  state.gameStarted = true;
  state.vp.settlements = 2;
  state.vp.roadsBuilt  = 2;
  saveState();
  showGameScreen();
}

function resumeGame() {
  loadState();
  if (state.gameStarted) {
    showGameScreen();
  } else {
    showSetupScreen();
  }
}

// ── P. EVENT LISTENERS ──────────────────────────────────────
function attachEventListeners() {

  // ── Setup screen
  document.getElementById('start-game-btn').addEventListener('click', startGame);
  document.getElementById('resume-game-btn').addEventListener('click', resumeGame);

  document.getElementById('player-name').addEventListener('keydown', e => {
    if (e.key === 'Enter') startGame();
  });

  document.querySelectorAll('.color-swatch').forEach(swatch => {
    swatch.addEventListener('click', () => {
      document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
      swatch.classList.add('selected');
    });
  });

  // ── Header
  document.getElementById('toggle-hand-btn').addEventListener('click', () => {
    state.handHidden = !state.handHidden;
    saveState();
    renderHandHidden();
  });

  document.getElementById('settings-btn').addEventListener('click', () => {
    document.getElementById('settings-player-info').textContent =
      `Playing as: ${state.playerName} (${state.playerColor || 'no color'})`;
    showModal('settings-modal');
  });

  // ── Panel collapse toggles
  document.querySelectorAll('[data-toggle]').forEach(header => {
    header.addEventListener('click', () => togglePanel(header.dataset.toggle));
  });

  // ── Resource +/- (delegated)
  document.getElementById('resources-panel').addEventListener('click', e => {
    const btn = e.target.closest('[data-resource]');
    if (!btn) return;
    const res = btn.dataset.resource;
    if (btn.classList.contains('btn-res-plus'))  addResource(res, 1);
    if (btn.classList.contains('btn-res-minus')) removeResource(res, 1);
  });

  // ── Dice
  document.getElementById('roll-dice-btn').addEventListener('click', rollDice);
  document.getElementById('robber-btn').addEventListener('click', manualRobberCheck);
  document.getElementById('steal-btn').addEventListener('click', confirmSteal);
  document.getElementById('steal-ok-btn').addEventListener('click', () => hideModal('steal-modal'));

  // ── Buy buttons
  document.querySelectorAll('.buy-btn').forEach(btn => {
    btn.addEventListener('click', () => attemptBuy(btn.dataset.item));
  });

  // ── Confirm modal
  document.getElementById('confirm-yes-btn').addEventListener('click', () => {
    hideModal('confirm-modal');
    if (pendingBuyAction === '__steal__') {
      pendingBuyAction = null;
      stealRandomCard();
    } else if (pendingBuyAction) {
      executeBuy(pendingBuyAction);
      pendingBuyAction = null;
    }
  });
  document.getElementById('confirm-no-btn').addEventListener('click', () => {
    hideModal('confirm-modal');
    pendingBuyAction = null;
  });

  // ── Dev card info tooltips (delegated)
  document.getElementById('dev-body').addEventListener('click', e => {
    const infoBtn = e.target.closest('.btn-info');
    if (infoBtn) {
      const key = infoBtn.dataset.info;
      const box = document.getElementById(`info-${key}`);
      if (!box) return;
      const isOpen = !box.hidden;
      // Close all info boxes first
      document.querySelectorAll('.dev-info-box').forEach(b => { b.hidden = true; });
      document.querySelectorAll('.btn-info').forEach(b => b.classList.remove('active'));
      if (!isOpen) {
        box.hidden = false;
        infoBtn.classList.add('active');
      }
      return;
    }

    const playBtn = e.target.closest('.btn-play');
    if (!playBtn || playBtn.disabled) return;
    playDevCard(playBtn.dataset.card);
  });

  // ── Year of Plenty
  document.getElementById('yop-confirm-btn').addEventListener('click', confirmYearOfPlenty);
  document.getElementById('yop-cancel-btn').addEventListener('click', () => {
    // Refund the card
    state.devCards.yearOfPlenty++;
    state.devCardPlayedThisTurn = false;
    saveState();
    render();
    hideModal('yop-modal');
  });

  // ── Monopoly
  document.getElementById('mono-minus').addEventListener('click', () => {
    if (monoAmount > 0) {
      monoAmount--;
      document.getElementById('mono-amount').textContent = monoAmount;
    }
  });
  document.getElementById('mono-plus').addEventListener('click', () => {
    monoAmount++;
    document.getElementById('mono-amount').textContent = monoAmount;
  });
  document.getElementById('mono-confirm-btn').addEventListener('click', confirmMonopoly);
  document.getElementById('mono-cancel-btn').addEventListener('click', () => {
    // Refund the card
    state.devCards.monopoly++;
    state.devCardPlayedThisTurn = false;
    saveState();
    render();
    hideModal('monopoly-modal');
  });

  // ── Discard modal
  document.querySelectorAll('.discard-plus').forEach(btn => {
    btn.addEventListener('click', () => adjustDiscard(btn.dataset.resource, 1));
  });
  document.querySelectorAll('.discard-minus').forEach(btn => {
    btn.addEventListener('click', () => adjustDiscard(btn.dataset.resource, -1));
  });
  document.getElementById('discard-confirm-btn').addEventListener('click', confirmDiscard);

  // ── Trade tabs
  document.querySelectorAll('#trade-panel .tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab('trade-body', btn.dataset.tab));
  });

  // ── Bank trade
  document.getElementById('bank-give').addEventListener('change', updateBankRatioBadge);
  document.getElementById('bank-trade-btn').addEventListener('click', executeBankTrade);

  // ── Player trade amounts
  const playerTradeCtrls = {
    'player-give-amt':    () => { playerGiveAmt;    },
    'player-receive-amt': () => { playerReceiveAmt; },
  };

  document.querySelectorAll('[data-target="player-give-amt"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const delta = btn.classList.contains('btn-sm-plus') ? 1 : -1;
      playerGiveAmt = Math.max(1, playerGiveAmt + delta);
      document.getElementById('player-give-amt').textContent = playerGiveAmt;
    });
  });
  document.querySelectorAll('[data-target="player-receive-amt"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const delta = btn.classList.contains('btn-sm-plus') ? 1 : -1;
      playerReceiveAmt = Math.max(1, playerReceiveAmt + delta);
      document.getElementById('player-receive-amt').textContent = playerReceiveAmt;
    });
  });
  document.getElementById('player-trade-btn').addEventListener('click', executePlayerTrade);

  // ── Harbors
  document.querySelectorAll('[data-harbor]').forEach(cb => {
    cb.addEventListener('change', () => {
      const key = cb.dataset.harbor;
      state.harbors[key] = cb.checked;
      saveState();
      updateBankRatioBadge();
    });
  });

  // ── VP
  document.querySelectorAll('[data-vp]').forEach(btn => {
    btn.addEventListener('click', () => {
      const field = btn.dataset.vp;
      const delta = btn.classList.contains('btn-sm-plus') ? 1 : -1;
      updateVP(field, delta);
    });
  });

  document.getElementById('toggle-largest-army').addEventListener('click', () => toggleBadge('largestArmy'));
  document.getElementById('toggle-longest-road').addEventListener('click', () => toggleBadge('longestRoad'));

  // ── Win modal
  document.getElementById('win-ok-btn').addEventListener('click', () => hideModal('win-modal'));

  // ── Settings
  document.getElementById('settings-close-btn').addEventListener('click', () => hideModal('settings-modal'));
  document.getElementById('reset-game-btn').addEventListener('click', () => {
    if (confirm('Reset everything and start a new game? This cannot be undone.')) {
      resetState();
      hideModal('settings-modal');
      showSetupScreen();
    }
  });

  // ── Close modals on overlay click
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', e => {
      if (e.target === overlay) {
        // Don't allow closing discard modal by tapping outside
        if (overlay.id !== 'discard-modal') {
          overlay.hidden = true;
          pendingBuyAction = null;
        }
      }
    });
  });
}

// ── Q. INIT ──────────────────────────────────────────────────
function init() {
  loadState();
  attachEventListeners();

  if (state.gameStarted) {
    showGameScreen();
  } else {
    showSetupScreen();
  }
}

document.addEventListener('DOMContentLoaded', init);
