const BASE_URL = 'https://oracleapex.com/ords/wmad/lootvault';

const PAGES = {
  dashboard: 'DASHBOARD', players: 'PLAYERS REGISTRY', items: 'ITEM REGISTRY',
  inventory: 'INVENTORY', trades: 'TRADE LOGS', database: 'DATABASE INFO'
};

let cachedData = { players: [], items: [], inventory: [], trades: [] };

// ── NAVIGATION ────────────────────────────────────────────────
function navigate(id, el) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + id).classList.add('active');
  el.classList.add('active');
  document.getElementById('topbar-title').textContent = PAGES[id];
}

// ── TOAST ─────────────────────────────────────────────────────
function showToast(msg, type = 'success') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast toast-' + type + ' toast-show';
  setTimeout(() => t.className = 'toast', 3000);
}

// ── MODAL ─────────────────────────────────────────────────────
function openModal(id) {
  document.getElementById('modal-overlay').classList.add('active');
  document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function closeModal() {
  document.getElementById('modal-overlay').classList.remove('active');
  document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
}

// ── FETCH HELPERS ─────────────────────────────────────────────
async function fetchData(endpoint) {
  try {
    const res = await fetch(`${BASE_URL}/${endpoint}/`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json.items || [];
  } catch (err) {
    console.error(`Fetch error [${endpoint}]:`, err);
    return [];
  }
}

async function apiCall(method, endpoint, body = null) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${BASE_URL}/${endpoint}`, opts);
  return res;
}

function loadingRow(cols) {
  return `<tr><td colspan="${cols}" style="text-align:center;color:var(--text-dim);padding:24px;font-style:italic">Loading live data from Oracle...</td></tr>`;
}

// ── BADGES ────────────────────────────────────────────────────
const rarityMap = { legendary:'badge-legendary', epic:'badge-epic', rare:'badge-rare', uncommon:'badge-uncommon', common:'badge-common' };
const typeMap   = { weapon:'badge-weapon', armor:'badge-armor', potion:'badge-potion' };

function rarityBadge(r) { return r ? `<span class="badge ${rarityMap[r.toLowerCase()]||'badge-common'}">${r}</span>` : ''; }
function typeBadge(t)   { return t ? `<span class="badge ${typeMap[t.toLowerCase()]||'badge-common'}">${t}</span>` : ''; }
function statusBadge(s) {
  if (!s) return '';
  return s.toLowerCase() === 'committed'
    ? `<span class="badge badge-committed">Committed</span>`
    : `<span class="badge badge-rolledback">Rolled Back</span>`;
}
function itemIcon(t) { return { weapon:'⚔', armor:'🛡', potion:'🧪' }[(t||'').toLowerCase()] || '◇'; }

// ── RENDER PLAYERS ────────────────────────────────────────────
function renderPlayers(players) {
  const tbody = document.getElementById('players-tbody');
  if (!players.length) { tbody.innerHTML = loadingRow(6); return; }
  tbody.innerHTML = players.map(p => {
    const itemCount = cachedData.inventory.filter(i => i.username === p.username).length;
    return `<tr>
      <td style="color:var(--text-dim)">${p.player_id}</td>
      <td style="font-family:'Cinzel',serif;font-size:13px">${p.username}</td>
      <td>${p.player_level}</td>
      <td style="color:var(--gold);font-family:'Cinzel',serif">${Number(p.total_gold).toLocaleString()} ◈</td>
      <td style="color:var(--text-secondary)">${itemCount} item(s)</td>
      <td>
        <button class="btn-row-edit" onclick="openEditModal(${p.player_id},'${p.username}',${p.player_level},${p.total_gold})">Edit</button>
        <button class="btn-row-delete" onclick="openDeleteModal(${p.player_id},'${p.username}')">Delete</button>
      </td>
    </tr>`;
  }).join('');
}

// ── RENDER ITEMS ──────────────────────────────────────────────
function renderItems(items) {
  const tbody = document.getElementById('items-tbody');
  if (!items.length) { tbody.innerHTML = loadingRow(6); return; }
  tbody.innerHTML = items.map(i => `
    <tr>
      <td style="color:var(--text-dim)">${i.item_id}</td>
      <td style="font-weight:600">${i.item_name}</td>
      <td>${typeBadge(i.item_type)}</td>
      <td>${rarityBadge(i.rarity)}</td>
      <td style="color:var(--gold);font-family:'Cinzel',serif">${Number(i.base_value).toLocaleString()} ◈</td>
      <td><button class="btn-row-delete" onclick="openDeleteItemModal(${i.item_id},'${i.item_name}')">Delete</button></td>
    </tr>`).join('');
}

// ── RENDER INVENTORY ──────────────────────────────────────────
function renderInventory(inventory) {
  const grid = document.getElementById('inventory-grid');
  if (!inventory.length) { grid.innerHTML = '<p style="color:var(--text-dim);padding:20px">No inventory data.</p>'; return; }
  grid.innerHTML = inventory.map(inv => `
    <div class="inv-card">
      <span class="inv-icon">${itemIcon(inv.item_type)}</span>
      <div class="inv-name">${inv.item_name}</div>
      <div class="inv-owner">${inv.username}</div>
      <span class="badge ${rarityMap[(inv.rarity||'').toLowerCase()]||'badge-common'}" style="display:block;margin-bottom:8px">${inv.rarity}</span>
      <div class="inv-qty">${inv.quantity}</div>
      <div class="inv-qty-label">QTY</div>
    </div>`).join('');
}

// ── RENDER TRADES ─────────────────────────────────────────────
function renderTrades(trades) {
  const tbody    = document.getElementById('trades-tbody');
  const timeline = document.getElementById('trades-timeline');
  if (!trades.length) { if (tbody) tbody.innerHTML = loadingRow(7); return; }

  if (tbody) {
    tbody.innerHTML = trades.map(t => `
      <tr>
        <td style="color:var(--text-dim)">#${t.tradeid}</td>
        <td>${t.seller}</td><td>${t.buyer}</td><td>${t.item_name}</td>
        <td style="color:var(--gold);font-family:'Cinzel',serif">${Number(t.goldamount).toLocaleString()} ◈</td>
        <td style="color:var(--text-secondary);font-size:12px">${t.tradetime}</td>
        <td>${statusBadge(t.status)}</td>
      </tr>`).join('');
  }

  if (timeline) {
    timeline.innerHTML = trades.map(t => {
      const ok = t.status && t.status.toLowerCase() === 'committed';
      return `<div class="trade-item">
        <div class="trade-dot" style="background:${ok ? 'var(--committed)' : 'var(--rolled-back)'}"></div>
        <div class="trade-body">
          <div class="trade-desc">${t.seller} → ${t.buyer} &nbsp;·&nbsp; ${t.item_name}</div>
          <div class="trade-meta">${t.tradetime} &nbsp;·&nbsp; Trade #${t.tradeid}</div>
        </div>
        <div>
          <div class="trade-amount">${Number(t.goldamount).toLocaleString()} ◈</div>
          <div class="trade-status">${statusBadge(t.status)}</div>
        </div>
      </div>`;
    }).join('');
  }
}

// ── RENDER DASHBOARD PLAYERS ──────────────────────────────────
function renderDashboardPlayers(players) {
  const grid = document.getElementById('dashboard-players-grid');
  if (!grid || !players.length) return;
  const sorted   = [...players].sort((a, b) => b.total_gold - a.total_gold);
  const maxLevel = Math.max(...players.map(p => p.player_level));
  grid.innerHTML = sorted.map(p => {
    const initials = p.username.slice(0, 2).toUpperCase();
    const items    = cachedData.inventory.filter(i => i.username === p.username).length;
    return `<div class="player-card">
      <div class="player-avatar">${initials}</div>
      <div class="player-info">
        <div class="player-name">${p.username}</div>
        <div class="player-meta"><span>Level ${p.player_level}</span><span>${items} item(s)</span></div>
        <div class="level-bar-wrap"><div class="level-bar-bg"><div class="level-bar-fill" style="width:${Math.round(p.player_level/maxLevel*100)}%"></div></div></div>
      </div>
      <div>
        <div class="player-gold">${Number(p.total_gold).toLocaleString()}</div>
        <div class="player-gold-label">GOLD</div>
      </div>
    </div>`;
  }).join('');
}

// ── UPDATE STATS ──────────────────────────────────────────────
function updateStats(players, items, inventory, trades) {
  const totalGold  = players.reduce((s, p) => s + Number(p.total_gold), 0);
  const committed  = trades.filter(t => t.status && t.status.toLowerCase() === 'committed').length;
  const rolledBack = trades.length - committed;

  document.getElementById('stat-players').textContent  = players.length;
  document.getElementById('stat-gold').textContent     = totalGold.toLocaleString();
  document.getElementById('stat-trades').textContent   = trades.length;
  document.getElementById('stat-trades-sub').textContent = `${committed} committed · ${rolledBack} rolled back`;
  document.getElementById('stat-items').textContent    = items.length;

  const cp = document.getElementById('db-count-players');
  const ci = document.getElementById('db-count-items');
  const cv = document.getElementById('db-count-inventory');
  const ct = document.getElementById('db-count-trades');
  if (cp) cp.textContent = players.length + ' rows';
  if (ci) ci.textContent = items.length + ' rows';
  if (cv) cv.textContent = inventory.length + ' rows';
  if (ct) ct.textContent = trades.length + ' rows';

  const dbRows = document.getElementById('db-economy-rows');
  if (dbRows && players.length) {
    const richest = players.reduce((a, b) => Number(a.total_gold) > Number(b.total_gold) ? a : b);
    const highVal = items.length ? items.reduce((a, b) => Number(a.base_value) > Number(b.base_value) ? a : b) : {};
    dbRows.innerHTML = `
      <div class="db-row"><span class="db-key">Total Gold in Economy</span><span class="db-val db-val-gold">${totalGold.toLocaleString()} ◈</span></div>
      <div class="db-row"><span class="db-key">Richest Player</span><span class="db-val">${richest.username}</span></div>
      <div class="db-row"><span class="db-key">Highest Value Item</span><span class="db-val">${highVal.item_name || '—'}</span></div>
      <div class="db-row"><span class="db-key">Committed Trades</span><span class="db-val" style="color:var(--committed)">${committed}</span></div>
      <div class="db-row"><span class="db-key">Rolled Back Trades</span><span class="db-val" style="color:var(--rolled-back)">${rolledBack}</span></div>`;
  }
}

// ── CONNECTION STATUS ─────────────────────────────────────────
function setLoading(on) {
  const dot   = document.querySelector('.status-dot');
  const label = document.getElementById('connection-label');
  if (dot)   dot.style.background = on ? 'var(--gold)' : 'var(--committed)';
  if (label) label.textContent    = on ? 'Fetching live data...' : 'Oracle Connected';
}

// ── REFRESH ALL DATA ──────────────────────────────────────────
async function refreshAll() {
  setLoading(true);
  const [players, items, inventory, trades] = await Promise.all([
    fetchData('players'), fetchData('items'),
    fetchData('inventory'), fetchData('trades')
  ]);
  cachedData = { players, items, inventory, trades };
  renderPlayers(players);
  renderItems(items);
  renderInventory(inventory);
  renderTrades(trades);
  renderDashboardPlayers(players);
  updateStats(players, items, inventory, trades);
  setLoading(false);
}

// ── ADD PLAYER ────────────────────────────────────────────────
async function addPlayer() {
  const id       = document.getElementById('add-player-id').value.trim();
  const username = document.getElementById('add-player-username').value.trim();
  const level    = document.getElementById('add-player-level').value.trim();
  const gold     = document.getElementById('add-player-gold').value.trim();

  if (!id || !username || !level || !gold) { showToast('Please fill in all fields.', 'error'); return; }

  try {
    const res = await apiCall('POST', 'players/', { player_id: Number(id), username, player_level: Number(level), total_gold: Number(gold) });
    if (res.ok || res.status === 201 || res.status === 200) {
      closeModal();
      showToast(`Player "${username}" created successfully!`);
      await refreshAll();
    } else {
      const txt = await res.text();
      showToast('Error: ' + (txt || res.status), 'error');
    }
  } catch (err) {
    showToast('Network error: ' + err.message, 'error');
  }
}

// ── OPEN EDIT MODAL ───────────────────────────────────────────
function openEditModal(id, username, level, gold) {
  document.getElementById('edit-player-id').value       = id;
  document.getElementById('edit-player-username').value = username;
  document.getElementById('edit-player-level').value    = level;
  document.getElementById('edit-player-gold').value     = gold;
  openModal('modal-edit-player');
}

// ── UPDATE PLAYER ─────────────────────────────────────────────
async function updatePlayer() {
  const id    = document.getElementById('edit-player-id').value;
  const level = document.getElementById('edit-player-level').value;
  const gold  = document.getElementById('edit-player-gold').value;
  const name  = document.getElementById('edit-player-username').value;

  try {
    const res = await fetch(`${BASE_URL}/players/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ player_level: Number(level), total_gold: Number(gold) })
    });
    if (res.ok || res.status === 200 || res.status === 204) {
      closeModal();
      showToast(`Player "${name}" updated successfully!`);
      await refreshAll();
    } else {
      showToast('Update failed: ' + res.status, 'error');
    }
  } catch (err) {
    showToast('Network error: ' + err.message, 'error');
  }
}

// ── OPEN DELETE MODAL ─────────────────────────────────────────
function openDeleteModal(id, username) {
  document.getElementById('delete-player-id').value   = id;
  document.getElementById('delete-player-name').textContent = username;
  openModal('modal-delete-player');
}

// ── DELETE PLAYER ─────────────────────────────────────────────
async function deletePlayer() {
  const id   = document.getElementById('delete-player-id').value;
  const name = document.getElementById('delete-player-name').textContent;

  try {
    const res = await fetch(`${BASE_URL}/players/${id}`, { method: 'DELETE' });
    if (res.ok || res.status === 200 || res.status === 204) {
      closeModal();
      showToast(`Player "${name}" deleted.`, 'warning');
      await refreshAll();
    } else {
      showToast('Delete failed: ' + res.status, 'error');
    }
  } catch (err) {
    showToast('Network error: ' + err.message, 'error');
  }
}

// ── OPEN TRADE MODAL ──────────────────────────────────────────
function openTradeModal() {
  const players = cachedData.players;
  const items   = cachedData.items;

  const senderSel   = document.getElementById('trade-sender');
  const receiverSel = document.getElementById('trade-receiver');
  const itemSel     = document.getElementById('trade-item');

  senderSel.innerHTML   = players.map(p => `<option value="${p.player_id}">${p.username} (${Number(p.total_gold).toLocaleString()} ◈)</option>`).join('');
  receiverSel.innerHTML = players.map(p => `<option value="${p.player_id}">${p.username}</option>`).join('');
  itemSel.innerHTML     = items.map(i => `<option value="${i.item_id}">${i.item_name} (${i.rarity})</option>`).join('');
  document.getElementById('trade-gold').value = '';
  document.getElementById('trade-warning').style.display = 'none';
  openModal('modal-trade');
}

// ── EXECUTE TRADE ─────────────────────────────────────────────
async function executeTrade() {
  const senderId   = Number(document.getElementById('trade-sender').value);
  const receiverId = Number(document.getElementById('trade-receiver').value);
  const itemId     = Number(document.getElementById('trade-item').value);
  const gold       = Number(document.getElementById('trade-gold').value);
  const warn       = document.getElementById('trade-warning');

  if (senderId === receiverId) { warn.style.display='block'; warn.textContent='Seller and buyer cannot be the same player.'; return; }
  if (!gold || gold <= 0)      { warn.style.display='block'; warn.textContent='Please enter a valid gold amount.'; return; }

  const sender = cachedData.players.find(p => p.player_id === senderId);
  if (sender && gold > Number(sender.total_gold)) {
    warn.style.display = 'block';
    warn.textContent = `Warning: Buyer may not have enough gold. This trade may roll back.`;
  } else {
    warn.style.display = 'none';
  }

  try {
    const res = await apiCall('POST', 'trades/', { sender_id: senderId, receiver_id: receiverId, item_id: itemId, gold_amount: gold });
    if (res.ok || res.status === 200 || res.status === 201) {
      closeModal();
      showToast('Trade executed! Check Trade Logs for result.');
      await refreshAll();
    } else {
      showToast('Trade failed: ' + res.status, 'error');
    }
  } catch (err) {
    showToast('Network error: ' + err.message, 'error');
  }
}

// ── ADD ITEM ──────────────────────────────────────────────────
async function addItem() {
  const id    = document.getElementById('add-item-id').value.trim();
  const name  = document.getElementById('add-item-name').value.trim();
  const type  = document.getElementById('add-item-type').value;
  const rarity = document.getElementById('add-item-rarity').value;
  const value = document.getElementById('add-item-value').value.trim();

  if (!id || !name || !value) { showToast('Please fill in all fields.', 'error'); return; }

  try {
    const res = await apiCall('POST', 'items/', { item_id: Number(id), item_name: name, item_type: type, rarity, base_value: Number(value) });
    if (res.ok || res.status === 200 || res.status === 201) {
      closeModal();
      showToast(`Item "${name}" created successfully!`);
      await refreshAll();
    } else {
      showToast('Error: ' + res.status, 'error');
    }
  } catch (err) {
    showToast('Network error: ' + err.message, 'error');
  }
}

// ── OPEN DELETE ITEM MODAL ────────────────────────────────────
function openDeleteItemModal(id, name) {
  document.getElementById('delete-item-id').value = id;
  document.getElementById('delete-item-name').textContent = name;
  openModal('modal-delete-item');
}

// ── DELETE ITEM ───────────────────────────────────────────────
async function deleteItem() {
  const id   = document.getElementById('delete-item-id').value;
  const name = document.getElementById('delete-item-name').textContent;

  try {
    const res = await fetch(`${BASE_URL}/items/${id}`, { method: 'DELETE' });
    if (res.ok || res.status === 200 || res.status === 204) {
      closeModal();
      showToast(`Item "${name}" deleted.`, 'warning');
      await refreshAll();
    } else {
      showToast('Delete failed: ' + res.status, 'error');
    }
  } catch (err) {
    showToast('Network error: ' + err.message, 'error');
  }
}

// ── INIT ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  ['players-tbody', 'items-tbody', 'trades-tbody'].forEach((id, i) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = loadingRow([6, 5, 7][i]);
  });
  refreshAll();
});