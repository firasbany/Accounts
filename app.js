'use strict';
const KEY = 'accounts.data.v1', PINKEY = 'accounts.pin.v1';
const $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cats = names => names.map(name => ({id: uid(), name}));
const blank = () => ({accounts: [], tx: [],
  income: cats(['Salary', 'Car Allowance', 'Extra', 'Gift', 'Other']),
  expense: cats(['Home', 'Car', 'Wife', 'Children', 'Gifts', 'Other'])});

let db;
try { db = JSON.parse(localStorage.getItem(KEY)) || blank(); }
catch (e) {
  // keep a copy of the unreadable data before starting fresh
  localStorage.setItem(KEY + '.damaged', localStorage.getItem(KEY));
  alert('Saved data could not be read. Restore a backup from Settings.'); db = blank();
}
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  catch (e) { alert('Could not save: phone storage is full or blocked.'); return false; }
};

/* ---------- money & dates (amounts are stored as integer cents) ---------- */
const money = c => (c / 100).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
function parseAmount(s) {
  s = String(s).replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776)
    .replace(/٫/g, '.').replace(/[,٬\s]/g, '');
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(s)) return null;
  const c = Math.round(Number(s) * 100);
  return c > 0 && c <= 1e14 ? c : null;
}
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => iso(new Date());
const monthEnd = m => { const [y, n] = m.split('-').map(Number); return iso(new Date(y, n, 0)); };

/* ---------- data helpers ---------- */
const effect = (t, id) => t.type === 'income' ? (t.to === id ? t.amount : 0)
  : t.type === 'expense' ? (t.from === id ? -t.amount : 0)
  : (t.to === id ? t.amount : 0) - (t.from === id ? t.amount : 0);
const balance = id => db.tx.reduce((s, t) => s + effect(t, id), 0);
const accName = id => db.accounts.find(a => a.id === id)?.name ?? '?';
const catName = t => db[t.type]?.find(c => c.id === t.cat)?.name ?? '';
const sorted = list => [...list].sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
const sum = (list, type) => list.reduce((s, t) => s + (t.type === type ? t.amount : 0), 0);
const options = (list, sel) => list.map(x => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');

function txCard(t, accId, running) {
  const e = accId ? effect(t, accId) : 0;
  const cls = t.type === 'transfer' ? 'tra' : t.type === 'income' ? 'pos' : 'neg';
  const sign = accId ? (e > 0 ? '+' : '−') : t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '';
  const head = t.type === 'transfer' ? `${accName(t.from)} → ${accName(t.to)}` : `${catName(t)} · ${accName(t.to || t.from)}`;
  return `<div class="card tap" data-go="edit/${esc(t.id)}"><div class="row"><div><b>${esc(head)}</b>
    <div class="muted">${esc(t.date)} · ${esc(t.type)}</div>${t.notes ? `<div class="muted">${esc(t.notes)}</div>` : ''}</div>
    <div style="text-align:right"><div class="amt ${cls}">${sign}${money(t.amount)}</div>
    ${running === undefined ? '' : `<div class="muted">Bal ${money(running)}</div>`}</div></div></div>`;
}

/* ---------- screens ---------- */
const go = h => { location.hash = h; };
const leave = () => history.length > 1 ? history.back() : go('');
function screen(title, html) {
  $('#title').textContent = title; $('#main').innerHTML = html;
  const home = !location.hash.slice(1);
  $('#back').hidden = home; $('#nav1').hidden = !home; $('#nav2').hidden = !home;
  window.scrollTo(0, 0);
}

function home() {
  const total = db.accounts.reduce((s, a) => s + balance(a.id), 0);
  const m = today().slice(0, 7), month = db.tx.filter(t => t.date.startsWith(m));
  screen('My Accounts', `
    <div class="card total">Total Balance<b>${money(total)}</b>
      <div>This month: +${money(sum(month, 'income'))} / −${money(sum(month, 'expense'))}</div></div>
    <div class="actions"><button class="btn blue" data-go="new/transfer">Transfer</button>
      <button class="btn green" data-go="new/income">Add Income</button>
      <button class="btn red" data-go="new/expense">Add Expenses</button></div>
    ${db.accounts.map(a => `<div class="card tap" data-go="account/${esc(a.id)}"><div class="row">
      <div><b>${esc(a.name)}</b><div class="muted">${esc(a.notes)}</div></div>
      <div class="amt ${balance(a.id) < 0 ? 'neg' : ''}">${money(balance(a.id))}</div></div></div>`).join('')
      || '<div class="card muted">No accounts yet. Add your first account.</div>'}
    <button class="btn light" data-go="accform">+ Add Account</button>`);
}

function accountView(id) {
  const a = db.accounts.find(x => x.id === id);
  if (!a) return go('');
  let run = balance(id);
  const rows = sorted(db.tx.filter(t => t.from === id || t.to === id)).map(t => {
    const h = txCard(t, id, run); run -= effect(t, id); return h;
  }).join('');
  screen(a.name, `<div class="card total">Balance<b>${money(balance(id))}</b><div>${esc(a.notes)}</div></div>
    <div class="grid2"><button class="btn light" data-go="accform/${esc(id)}">Edit Account</button>
    <button class="btn light" id="delAcc">Delete Account</button></div>
    <h2>Transactions</h2>${rows || '<div class="card muted">No transactions yet.</div>'}`);
  $('#delAcc').onclick = () => {
    if (db.tx.some(t => t.from === id || t.to === id)) return alert('This account has transactions. Delete them first.');
    if (!confirm('Delete this account?')) return;
    db.accounts = db.accounts.filter(x => x.id !== id); save(); leave();
  };
}

function accountForm(id) {
  const a = db.accounts.find(x => x.id === id);
  screen(a ? 'Edit Account' : 'Add Account', `<form id="f" class="card">
    <label>Account Name</label><input name="name" maxlength="40" required value="${esc(a?.name)}">
    <label>Notes</label><textarea name="notes" rows="3">${esc(a?.notes)}</textarea>
    ${a ? '' : '<p class="muted gap">Opening balance is 0.00</p>'}
    <button class="btn gap">Save</button></form>`);
  $('#f').onsubmit = ev => {
    ev.preventDefault();
    const f = ev.target.elements, name = f.name.value.trim();
    if (!name) return alert('Enter a name.');
    if (db.accounts.some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return alert('This name already exists.');
    if (a) Object.assign(a, {name, notes: f.notes.value.trim()});
    else db.accounts.push({id: uid(), name, notes: f.notes.value.trim()});
    if (save()) leave();
  };
}

function addCategory(type) {
  const name = (prompt('New category name:') || '').trim().slice(0, 40);
  if (!name) return null;
  let c = db[type].find(x => x.name.toLowerCase() === name.toLowerCase());
  if (!c) { c = {id: uid(), name}; db[type].push(c); save(); }
  return c;
}

function txForm(type, old) {
  const need = type === 'transfer' ? 2 : 1;
  if (db.accounts.length < need) { alert(`Add at least ${need} account(s) first.`); return location.replace('#accform'); }
  const acc = (name, label, sel) => `<label>${label}</label><select name="${name}" required><option value="">Select account…</option>${options(db.accounts, sel)}</select>`;
  const titles = {transfer: 'Transfer', income: 'Add Income', expense: 'Add Expenses'};
  screen(old ? 'Edit Transaction' : titles[type], `<form id="f" class="card">
    ${type === 'transfer' ? acc('from', 'From Account', old?.from) + acc('to', 'To Account', old?.to)
      : type === 'income' ? acc('to', 'Deposit to Account', old?.to) : acc('from', 'Pay from Account', old?.from)}
    <label>Amount</label><input name="amount" inputmode="decimal" autocomplete="off" required value="${old ? old.amount / 100 : ''}">
    <label>Date</label><input type="date" name="date" required value="${esc(old?.date || today())}">
    ${type === 'transfer' ? '' : `<label>${type === 'income' ? 'Income' : 'Expense'} Category</label>
      <div class="inline"><select name="cat" required><option value="">Select category…</option>${options(db[type], old?.cat)}</select>
      <button type="button" class="btn light" id="addCat">+ New</button></div>`}
    <label>Notes</label><textarea name="notes" rows="3">${esc(old?.notes)}</textarea>
    <button class="btn gap">Save</button>
    ${old ? '<button type="button" class="btn red gap" id="del">Delete Transaction</button>' : ''}</form>`);
  const f = $('#f');
  if (type !== 'transfer') $('#addCat').onclick = () => {
    const c = addCategory(type);
    if (c) { f.elements.cat.innerHTML = '<option value="">Select category…</option>' + options(db[type], c.id); }
  };
  if (old) $('#del').onclick = () => {
    if (!confirm('Delete this transaction? Balances will be updated.')) return;
    db.tx = db.tx.filter(t => t.id !== old.id); save(); leave();
  };
  f.onsubmit = ev => {
    ev.preventDefault();
    const v = Object.fromEntries(new FormData(f)), amount = parseAmount(v.amount);
    if (!amount) return alert('Enter a valid amount greater than 0 (max 2 decimals).');
    if (type === 'transfer' && v.from === v.to) return alert('Choose two different accounts.');
    const t = {id: old?.id || uid(), created: old?.created || Date.now(), type, amount, date: v.date, notes: v.notes.trim()};
    if (v.from) t.from = v.from;
    if (v.to) t.to = v.to;
    if (v.cat) t.cat = v.cat;
    if (t.from) {
      const after = balance(t.from) - (old ? effect(old, t.from) : 0) - amount;
      if (after < 0 && !confirm(`"${accName(t.from)}" balance will be ${money(after)}. Continue?`)) return;
    }
    const before = db.tx;
    db.tx = [...db.tx.filter(x => x.id !== t.id), t];
    if (save()) leave(); else db.tx = before;
  };
}

/* ---------- reports ---------- */
let q = {mode: 'month', month: today().slice(0, 7), from: today().slice(0, 8) + '01', to: today(), type: '', acc: '', cat: ''};

function filtered() {
  const from = q.mode === 'month' ? q.month + '-01' : q.mode === 'range' ? q.from : '';
  const to = q.mode === 'month' ? monthEnd(q.month) : q.mode === 'range' ? q.to : '';
  return sorted(db.tx.filter(t => (!from || t.date >= from) && (!to || t.date <= to)
    && (!q.type || t.type === q.type) && (!q.acc || t.from === q.acc || t.to === q.acc)
    && (!q.cat || t.cat === q.cat)));
}

function breakdown(list, type) {
  const total = sum(list, type), by = {};
  list.filter(t => t.type === type).forEach(t => { const n = catName(t); by[n] = (by[n] || 0) + t.amount; });
  const rows = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([n, v]) =>
    `<div class="card"><div class="row"><span>${esc(n)}</span><span class="amt">${money(v)} · ${(v / total * 100).toFixed(1)}%</span></div>
     <div class="bar"><i style="width:${v / total * 100}%"></i></div></div>`).join('');
  return rows ? `<h2>${type === 'expense' ? 'Expenses' : 'Income'} by Category</h2>${rows}` : '';
}

function reports() {
  const catOpts = (type, label) => `<optgroup label="${label}">${options(db[type], q.cat)}</optgroup>`;
  screen('Reports', `<div class="card">
    <label>Period</label><select id="mode"><option value="month">Whole month</option><option value="range">From – To date</option><option value="all">All time</option></select>
    <div id="pm"><label>Month</label><input type="month" id="month" value="${esc(q.month)}"></div>
    <div id="pr" class="grid2"><div><label>From</label><input type="date" id="from" value="${esc(q.from)}"></div><div><label>To</label><input type="date" id="to" value="${esc(q.to)}"></div></div>
    <label>Operation</label><select id="type"><option value="">All</option><option value="expense">Expenses (payments)</option><option value="income">Income (deposits)</option><option value="transfer">Transfers</option></select>
    <label>Account</label><select id="acc"><option value="">All accounts</option>${options(db.accounts, q.acc)}</select>
    <label>Category</label><select id="cat"><option value="">All categories</option>${catOpts('expense', 'Expense Category')}${catOpts('income', 'Income Category')}</select>
    </div><div id="out"></div>`);
  const draw = () => {
    $('#pm').hidden = q.mode !== 'month';
    $('#pr').style.display = q.mode === 'range' ? '' : 'none';
    if ((q.mode === 'month' && !q.month) || (q.mode === 'range' && (!q.from || !q.to || q.from > q.to))) {
      $('#out').innerHTML = '<div class="card neg">Choose a valid period.</div>'; return;
    }
    const list = filtered(), inc = sum(list, 'income'), exp = sum(list, 'expense');
    const line = (n, v, c = '') => `<div class="row"><span>${n}</span><span class="amt ${c}">${v}</span></div>`;
    let extra = '';
    if (exp) {
      const dates = list.filter(t => t.type === 'expense').map(t => t.date).sort();
      const start = q.mode === 'month' ? q.month + '-01' : q.mode === 'range' ? q.from : dates[0];
      let end = q.mode === 'month' ? monthEnd(q.month) : q.mode === 'range' ? q.to : today();
      if (end > today()) end = today();
      if (dates.at(-1) > end) end = dates.at(-1);
      const days = Math.round((Date.parse(end) - Date.parse(start)) / 864e5) + 1;
      extra += line('Average expense per day', money(Math.round(exp / Math.max(days, 1))));
    }
    // month-over-month comparison for the selected month
    if (q.mode === 'month') {
      const [y, m] = q.month.split('-').map(Number), prev = iso(new Date(y, m - 2, 1)).slice(0, 7);
      const p = sum(db.tx.filter(t => t.date.startsWith(prev) && (!q.acc || t.from === q.acc) && (!q.cat || t.cat === q.cat)), 'expense');
      if (p && q.type !== 'income' && q.type !== 'transfer') {
        const d = (exp - p) / p * 100;
        extra += line('Expenses vs previous month', (d > 0 ? '▲ ' : d < 0 ? '▼ ' : '') + Math.abs(d).toFixed(1) + '%', d > 0 ? 'neg' : 'pos');
      }
    }
    const top = list.filter(t => t.type === 'expense').sort((a, b) => b.amount - a.amount).slice(0, 5);
    // last 6 months, independent of the filters except the account
    const now = new Date();
    const six = [0, 1, 2, 3, 4, 5].map(i => {
      const m = iso(new Date(now.getFullYear(), now.getMonth() - i, 1)).slice(0, 7);
      const l = db.tx.filter(t => t.date.startsWith(m) && (!q.acc || t.from === q.acc || t.to === q.acc));
      const a = q.acc ? sum(l.filter(t => t.to === q.acc), 'income') : sum(l, 'income'), b = sum(l, 'expense');
      return `<div class="card"><div class="row"><b>${m}</b><span><span class="pos">+${money(a)}</span> &nbsp;<span class="neg">−${money(b)}</span></span></div>
        <div class="muted">Net ${money(a - b)}</div></div>`;
    }).join('');
    $('#out').innerHTML = `<div class="card">${line('Total Income', money(inc), 'pos')}${line('Total Expenses', money(exp), 'neg')}
      ${line('Net (Income − Expenses)', money(inc - exp), inc < exp ? 'neg' : 'pos')}${line('Total Transfers', money(sum(list, 'transfer')), 'tra')}${extra}</div>
      ${breakdown(list, 'expense')}${breakdown(list, 'income')}
      ${top.length ? '<h2>Top 5 Expenses</h2>' + top.map(t => txCard(t)).join('') : ''}
      <h2>Details (${list.length})</h2>${list.map(t => txCard(t)).join('') || '<div class="card muted">No results.</div>'}
      ${list.length ? '<button class="btn light" id="csv">Export results to Excel (CSV)</button>' : ''}
      <h2>Last 6 Months</h2>${six}`;
    if (list.length) $('#csv').onclick = () => {
      const cell = s => { s = String(s ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
      const rows = [['Date', 'Type', 'From', 'To', 'Category', 'Amount', 'Notes'],
        ...list.map(t => [t.date, t.type, t.from ? accName(t.from) : '', t.to ? accName(t.to) : '', catName(t), (t.amount / 100).toFixed(2), t.notes])];
      download('report.csv', '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n'), 'text/csv');
    };
  };
  ['mode', 'month', 'from', 'to', 'type', 'acc', 'cat'].forEach(k => {
    $('#' + k).value = q[k];
    $('#' + k).onchange = e => { q[k] = e.target.value; draw(); };
  });
  draw();
}

/* ---------- settings, categories, backup ---------- */
function download(name, text, mime) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], {type: mime}));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function validBackup(d) {
  const named = l => Array.isArray(l) && l.every(x => x && typeof x.id === 'string' && typeof x.name === 'string');
  if (!d || !named(d.accounts) || !named(d.income) || !named(d.expense) || !Array.isArray(d.tx)) return false;
  const has = (l, id) => l.some(x => x.id === id);
  return d.tx.every(t => t && typeof t.id === 'string' && Number.isSafeInteger(t.amount) && t.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(t.date)
    && (t.type === 'transfer' ? has(d.accounts, t.from) && has(d.accounts, t.to)
      : t.type === 'income' ? has(d.accounts, t.to) && has(d.income, t.cat)
      : t.type === 'expense' && has(d.accounts, t.from) && has(d.expense, t.cat)));
}

function settings() {
  const section = (type, title) => `<h2>${title}</h2>${db[type].map(c => `<div class="card row"><span>${esc(c.name)}</span>
    <span class="inline"><button class="btn light" data-ren="${type}/${esc(c.id)}">Rename</button><button class="btn light" data-rm="${type}/${esc(c.id)}">Delete</button></span></div>`).join('')}
    <button class="btn light" data-add="${type}">+ Add Category</button>`;
  screen('Settings', `${section('income', 'Income Category')}${section('expense', 'Expense Category')}
    <h2>Backup</h2><button class="btn" id="exp">Save Backup File</button>
    <label>Restore from backup file</label><input type="file" id="imp" accept=".json,application/json">
    <h2>Security</h2><button class="btn light" id="chg">Change PIN</button><button class="btn light gap" id="lck">Lock Now</button>`);
  $('#main').querySelectorAll('[data-add]').forEach(b => b.onclick = () => { if (addCategory(b.dataset.add)) settings(); });
  $('#main').querySelectorAll('[data-ren]').forEach(b => b.onclick = () => {
    const [type, id] = b.dataset.ren.split('/'), c = db[type].find(x => x.id === id);
    const n = (prompt('Rename category:', c.name) || '').trim().slice(0, 40);
    if (!n) return;
    if (db[type].some(x => x !== c && x.name.toLowerCase() === n.toLowerCase())) return alert('This name already exists.');
    c.name = n; save(); settings();
  });
  $('#main').querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
    const [type, id] = b.dataset.rm.split('/');
    if (db.tx.some(t => t.type === type && t.cat === id)) return alert('This category is used in transactions. You can rename it instead.');
    if (confirm('Delete this category?')) { db[type] = db[type].filter(x => x.id !== id); save(); settings(); }
  });
  $('#exp').onclick = () => download(`accounts-backup-${today()}.json`, JSON.stringify(db), 'application/json');
  $('#imp').onchange = async e => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      if (!validBackup(d)) throw new Error();
      if (confirm('Replace ALL current data with this backup?')) { db = d; save(); go(''); }
    } catch (err) { alert('Invalid backup file.'); }
    e.target.value = '';
  };
  $('#chg').onclick = () => showLock('verify-change');
  $('#lck').onclick = () => showLock('unlock');
}

/* ---------- router ---------- */
function render() {
  if ($('#app').hidden) return;
  drawn = location.hash;
  const [page, arg] = location.hash.slice(1).split('/');
  if (page === 'account') accountView(arg);
  else if (page === 'accform') accountForm(arg);
  else if (page === 'new' && ['transfer', 'income', 'expense'].includes(arg)) txForm(arg);
  else if (page === 'edit' && db.tx.some(t => t.id === arg)) { const t = db.tx.find(x => x.id === arg); txForm(t.type, t); }
  else if (page === 'reports') reports();
  else if (page === 'settings') settings();
  else home();
}
addEventListener('hashchange', render);
$('#main').addEventListener('click', e => { const el = e.target.closest('[data-go]'); if (el) go(el.dataset.go); });
$('#back').onclick = leave;
$('#nav1').onclick = () => go('reports');
$('#nav2').onclick = () => go('settings');

/* ---------- PIN lock ---------- */
let mode, entry = '', first = '', fails = 0, waitUntil = 0, busy = false, away = 0;
const hash = async (pin, salt) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + pin))), b => b.toString(16).padStart(2, '0')).join('');
const titles = {unlock: 'Enter PIN', create: 'Create a 4-digit PIN', confirm: 'Repeat the PIN', 'verify-change': 'Enter current PIN'};

function showLock(m) {
  mode = m; entry = '';
  // hide the data but keep the current screen, so a half-filled form survives
  $('#app').hidden = true; $('#lock').hidden = false;
  $('#lockTitle').textContent = titles[m]; $('#dots').textContent = '';
  $('#forgot').hidden = m !== 'unlock';
}
let drawn = null;
function open() {
  $('#lock').hidden = true; $('#app').hidden = false;
  if (drawn !== location.hash) render();
}

async function press(k) {
  if (busy) return;
  if (Date.now() < waitUntil) { $('#lockTitle').textContent = 'Wait 30 seconds'; return; }
  entry = k === '⌫' ? entry.slice(0, -1) : (entry + k).slice(0, 4);
  $('#dots').textContent = '●'.repeat(entry.length);
  if (entry.length < 4) return;
  busy = true;
  const pin = entry;
  try {
    if (mode === 'create') { first = pin; showLock('confirm'); }
    else if (mode === 'confirm') {
      if (pin !== first) { showLock('create'); $('#lockTitle').textContent = 'No match. Create PIN again'; }
      else {
        const salt = uid();
        localStorage.setItem(PINKEY, JSON.stringify({salt, h: await hash(pin, salt)}));
        open();
      }
    } else {
      const s = JSON.parse(localStorage.getItem(PINKEY));
      if (await hash(pin, s.salt) === s.h) { fails = 0; mode === 'unlock' ? open() : showLock('create'); }
      else {
        if (++fails >= 5) { waitUntil = Date.now() + 30000; fails = 0; }
        showLock(mode); $('#lockTitle').textContent = 'Wrong PIN';
      }
    }
  } finally { busy = false; }
}
['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].forEach(k => {
  const b = document.createElement('button');
  b.textContent = k;
  if (!k) b.style.visibility = 'hidden'; else b.onclick = () => press(k);
  $('#pad').appendChild(b);
});
$('#forgot').onclick = () => {
  if (prompt('The only way to reset the PIN is to ERASE ALL DATA. Type ERASE to continue.') !== 'ERASE') return;
  localStorage.removeItem(KEY); localStorage.removeItem(PINKEY); location.hash = ''; location.reload();
};
// lock again after 60 seconds in the background (short enough to be safe, long enough for the file picker)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) away = Date.now();
  else if (away && Date.now() - away > 60000 && !$('#app').hidden) showLock('unlock');
});

showLock(localStorage.getItem(PINKEY) ? 'unlock' : 'create');
save();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
navigator.storage?.persist?.();
