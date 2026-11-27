'use strict';
/* Rememberly – all logic. Data lives in localStorage on this device only. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const K = { ev: 'rememberly.events', st: 'rememberly.settings', fired: 'rememberly.fired' };
const CATS = {
  birthday: ['Birthday', '🎂', '#635BFF'], anniversary: ['Anniversary', '💞', '#E5484D'], wedding: ['Wedding', '💍', '#D6409F'],
  meeting: ['Meeting', '💼', '#0091FF'], festival: ['Festival', '🎉', '#F5A623'], graduation: ['Graduation', '🎓', '#30A46C'],
  personal: ['Personal', '⭐', '#8E4EC6'], other: ['Other', '📌', '#777777']
};
const VIEWS = [['dashboard', 'Dashboard', '🏠'], ['add', 'Add Event', '➕'], ['events', 'My Events', '🗂️'], ['calendar', 'Calendar', '📅'],
  ['countdown', 'Countdown', '⏳'], ['reminders', 'Reminders', '🔔'], ['settings', 'Settings', '⚙️']];

/* ---------- storage helpers (safe against empty/corrupt data) ---------- */
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast('Could not save — browser storage is full or blocked.', 'error'); } };
let S = Object.assign({ theme: 'system', notify: true, df: 'long', name: '' }, load(K.st, {}));
let events = load(K.ev, null);
let editId = null, cal = { y: new Date().getFullYear(), m: new Date().getMonth(), sel: null };

/* ---------- date utilities ---------- */
const pad = n => String(n).padStart(2, '0');
const leap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const sod = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const validISO = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parseISO(s)) === s && +s.slice(0, 4) >= 1900 && +s.slice(0, 4) <= 2100;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function fmt(d) {
  if (S.df === 'iso') return iso(d);
  if (S.df === 'dmy') return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  if (S.df === 'mdy') return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
/* Next (or only) occurrence of an event. Yearly events roll to next year once passed; Feb 29 falls back to Feb 28 in non-leap years. */
function occ(ev, now = new Date()) {
  const [y, m, d] = ev.date.split('-').map(Number), [hh, mm] = (ev.time || '00:00').split(':').map(Number);
  const mk = Y => new Date(Y, m - 1, m === 2 && d === 29 && !leap(Y) ? 28 : d, hh, mm);
  if (!ev.recurring) return mk(y);
  let t = mk(Math.max(now.getFullYear(), y));
  if (t < sod(now)) t = mk(t.getFullYear() + 1);
  return t;
}
const daysLeft = (t, now = new Date()) => Math.round((sod(t) - sod(now)) / 864e5); // round() keeps DST changes safe
const upcoming = () => events.map(e => ({ e, t: occ(e) })).filter(x => x.t >= sod(new Date())).sort((a, b) => a.t - b.t);
function occursOn(ev, Y, M, D) {
  const [y, m, d] = ev.date.split('-').map(Number);
  if (!ev.recurring) return y === Y && m - 1 === M && d === D;
  return Y >= y && m - 1 === M && (m === 2 && d === 29 && !leap(Y) ? 28 : d) === D;
}
const dayText = n => n < 0 ? `${-n} day${n === -1 ? '' : 's'} ago` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${n} days left`;

/* ---------- sample data (first run only) ---------- */
function sample() {
  const off = (n, yr) => { const d = new Date(); d.setDate(d.getDate() + n); return `${yr || d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const mk = (name, person, category, date, time, desc, recurring, remind) => ({ id: crypto.randomUUID?.() || String(Math.random()).slice(2), name, person, category, date, time, desc, recurring, remind, created: Date.now() - Math.random() * 1e6 });
  return [
    mk("Sarah's Birthday", 'Sarah Johnson', 'birthday', off(12, 1996), '09:00', 'Order the cake from the bakery.', true, [0, 1, 7]),
    mk('Mom & Dad Anniversary', 'Mom & Dad', 'anniversary', off(40, 1990), '18:00', 'Dinner reservation for two.', true, [0, 1, 7]),
    mk('Project Review Meeting', 'Team', 'meeting', off(2), '10:30', 'Bring the Q4 summary.', false, [0, 1]),
    mk('Winter Festival', '', 'festival', off(25), '17:00', 'Meet at the town square.', false, [1]),
    mk("Leo's Birthday (Leap Day)", 'Leo', 'birthday', '2000-02-29', '08:00', 'Born on 29 February — celebrated 28 Feb in common years.', true, [0, 1]),
    mk('Graduation Ceremony', 'Priya', 'graduation', off(60), '11:00', '', false, [0, 7])
  ];
}
if (!Array.isArray(events)) { events = sample(); save(K.ev, events); }
const persist = () => save(K.ev, events);

/* ---------- UI helpers ---------- */
function toast(msg, type = 'ok') {
  const t = document.createElement('div'); t.className = 'toast ' + (type === 'error' ? 'error' : ''); t.textContent = msg;
  $('#toasts').append(t); setTimeout(() => t.remove(), 3200);
}
function confirmBox(msg, label = 'Delete') {
  return new Promise(res => { const d = $('#dlg'); $('#dlgMsg').textContent = msg; $('#dlgOk').textContent = label; d.onclose = () => res(d.returnValue === 'yes'); d.showModal(); });
}
function applyTheme() {
  const dark = S.theme === 'dark' || (S.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
const cd = t => `<div class="cd" data-cd="${t.getTime()}">${['Days', 'Hours', 'Minutes', 'Seconds'].map(u => `<div><b>00</b><small>${u}</small></div>`).join('')}</div>`;
function tick() {
  const now = Date.now();
  $$('[data-cd]').forEach(el => {
    let s = Math.max(0, Math.floor((+el.dataset.cd - now) / 1000));
    const v = [Math.floor(s / 86400), Math.floor(s % 86400 / 3600), Math.floor(s % 3600 / 60), s % 60];
    $$('b', el).forEach((b, i) => b.textContent = pad(v[i]));
  });
}
function card(e, t = occ(e)) {
  const [label, icon, color] = CATS[e.category] || CATS.other, n = daysLeft(t);
  const age = e.category === 'birthday' && e.recurring && t.getFullYear() - +e.date.slice(0, 4) > 0 ? ` · turns ${t.getFullYear() - +e.date.slice(0, 4)}` : '';
  return `<article class="ev" style="--c:${color}"><span class="tag">${icon} ${label}</span><h3>${esc(e.name)}</h3>
  ${e.person ? `<p>👤 ${esc(e.person)}</p>` : ''}<p>📅 ${fmt(t)}${e.time ? ' · ' + e.time : ''}${age}${e.recurring ? ' · 🔁 yearly' : ''}</p>
  ${e.desc ? `<p>${esc(e.desc)}</p>` : ''}<div class="days ${n === 0 ? 'today' : n < 0 ? 'past' : n <= 7 ? 'soon' : ''}">${dayText(n)}</div>
  <div class="acts"><button class="btn ghost" data-act="edit" data-id="${e.id}" aria-label="Edit ${esc(e.name)}">✏️ Edit</button><button class="btn ghost" data-act="del" data-id="${e.id}" aria-label="Delete ${esc(e.name)}">🗑️ Delete</button></div></article>`;
}
const empty = (msg = 'No events yet', sub = 'Add your first birthday or special date.') => `<div class="empty">🗓️<b>${msg}</b>${sub}<br><br><button class="btn primary" data-go="add">+ Add event</button></div>`;

/* ---------- views ---------- */
function renderDashboard() {
  const now = new Date(), up = upcoming(), next = up[0];
  const month = events.filter(e => { const t = occ(e); return t.getMonth() === now.getMonth() && t.getFullYear() === now.getFullYear(); }).length;
  const count = cats => up.filter(x => cats.includes(x.e.category)).length;
  const hr = now.getHours(), hi = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const recent = [...events].sort((a, b) => b.created - a.created).slice(0, 4);
  $('#v-dashboard').innerHTML = `
  <div class="stats"><div class="stat"><b>${events.length}</b><span>Saved events</span></div><div class="stat"><b>${count(['birthday'])}</b><span>Upcoming birthdays</span></div>
  <div class="stat"><b>${count(['anniversary', 'wedding'])}</b><span>Upcoming anniversaries</span></div><div class="stat"><b>${month}</b><span>Happening this month</span></div></div>
  ${next ? `<div class="hero"><p>${hi}${S.name ? ', ' + esc(S.name) : ''} — next up</p><h2>${CATS[next.e.category][1]} ${esc(next.e.name)}</h2><p>${fmt(next.t)} · ${dayText(daysLeft(next.t))}</p>${cd(next.t)}</div>`
    : `<div class="hero"><p>${hi}${S.name ? ', ' + esc(S.name) : ''}</p><h2>Nothing coming up</h2><p>Add an event to start a countdown.</p></div>`}
  <div class="cols"><div class="card"><h2>Countdown cards</h2>${up.slice(1, 4).map(x => `<div class="mini"><i>${CATS[x.e.category][1]}</i><div><strong>${esc(x.e.name)}</strong><small>${fmt(x.t)}</small></div><b class="days">${daysLeft(x.t)}d</b></div>`).join('') || '<p class="muted">No other upcoming events.</p>'}</div>
  <div class="card"><h2>Recently added</h2>${recent.map(e => `<div class="mini"><i>${CATS[e.category][1]}</i><div><strong>${esc(e.name)}</strong><small>${fmt(occ(e))}</small></div></div>`).join('') || '<p class="muted">Nothing added yet.</p>'}</div></div>
  <button class="btn primary" data-go="add">+ Quick add event</button>`;
  tick();
}
function renderEvents() {
  const q = $('#q').value.trim().toLowerCase(), c = $('#fCat').value, s = $('#fSort').value;
  let list = events.map(e => ({ e, t: occ(e) })).filter(x => (c === 'all' || x.e.category === c) && (!q || `${x.e.name} ${x.e.person} ${x.e.desc}`.toLowerCase().includes(q)));
  const futureFirst = (a, b) => (a.t < sod(new Date())) - (b.t < sod(new Date())) || a.t - b.t;
  list.sort(s === 'soon' ? futureFirst : s === 'late' ? (a, b) => b.t - a.t : s === 'name' ? (a, b) => a.e.name.localeCompare(b.e.name) : (a, b) => b.e.created - a.e.created);
  $('#evList').innerHTML = list.map(x => card(x.e, x.t)).join('') || (events.length ? empty('No matches', 'Try a different search or filter.') : empty());
}
function renderCalendar() {
  const { y, m } = cal, first = new Date(y, m, 1), today = new Date(), start = first.getDay(), dim = new Date(y, m + 1, 0).getDate(), prevDim = new Date(y, m, 0).getDate();
  $('#calTitle').textContent = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  let h = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<div class="dow">${d}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const d = new Date(y, m, i - start + 1), out = d.getMonth() !== m, ev = events.filter(e => occursOn(e, d.getFullYear(), d.getMonth(), d.getDate()));
    h += `<button class="day ${out ? 'out' : ''} ${iso(d) === iso(today) ? 'today' : ''} ${cal.sel === iso(d) ? 'sel' : ''}" data-date="${iso(d)}" aria-label="${d.toDateString()}, ${ev.length} events">${d.getDate()}<span class="dots">${[...new Set(ev.map(e => e.category))].slice(0, 4).map(k => `<i style="--c:${CATS[k][2]}"></i>`).join('')}</span></button>`;
  }
  $('#calGrid').innerHTML = h;
  const sel = cal.sel && parseISO(cal.sel), list = sel ? events.filter(e => occursOn(e, sel.getFullYear(), sel.getMonth(), sel.getDate())) : [];
  $('#dayPanel').innerHTML = `<h2>${sel ? fmt(sel) : 'Select a date'}</h2>` + (sel ? (list.map(e => card(e, new Date(sel.getFullYear(), sel.getMonth(), sel.getDate()))).join('') || '<p class="muted">No events on this day.</p>') : '<p class="muted">Tap a date to see its events.</p>')
    + `<div class="legend">${Object.values(CATS).map(c => `<span><i style="--c:${c[2]}"></i>${c[0]}</span>`).join('')}</div>`;
}
function renderCountdown() {
  const up = upcoming().slice(0, 9);
  $('#cdList').innerHTML = up.map(({ e, t }) => `<article class="ev" style="--c:${CATS[e.category][2]}"><span class="tag">${CATS[e.category][1]} ${CATS[e.category][0]}</span><h3>${esc(e.name)}</h3><p>${fmt(t)}${e.time ? ' · ' + e.time : ''}</p>${cd(t)}</article>`).join('') || empty('No upcoming events', 'Countdowns appear here once you add an event.');
  tick();
}
function renderReminders() {
  const p = 'Notification' in window ? Notification.permission : 'unsupported';
  $('#permState').textContent = { granted: 'Allowed ✅', denied: 'Blocked — change it in your browser’s site settings', default: 'Not asked yet', unsupported: 'Not supported in this browser' }[p];
  $('#askPerm').disabled = p !== 'default'; $('#testNotif').disabled = p !== 'granted';
  const rows = [];
  upcoming().forEach(({ e, t }) => (e.remind || []).forEach(n => { const when = new Date(sod(t)); when.setDate(when.getDate() - n); if (when >= sod(new Date())) rows.push({ e, n, when }); }));
  rows.sort((a, b) => a.when - b.when);
  $('#remList').innerHTML = rows.slice(0, 12).map(r => `<div class="mini"><i>${CATS[r.e.category][1]}</i><div><strong>${esc(r.e.name)}</strong><small>${r.n === 0 ? 'On the day' : r.n === 1 ? '1 day before' : r.n + ' days before'} · ${fmt(r.when)}</small></div></div>`).join('') || '<p class="muted">No reminders scheduled. Pick reminder options when you add an event.</p>';
}
function renderSettings() { $('#sName').value = S.name; $('#sTheme').value = S.theme; $('#sDate').value = S.df; $('#sNotify').checked = S.notify; }

/* ---------- navigation ---------- */
const renderers = { dashboard: renderDashboard, events: renderEvents, calendar: renderCalendar, countdown: renderCountdown, reminders: renderReminders, settings: renderSettings, add: () => { } };
function go(v) { location.hash = v; }
function route() {
  let v = location.hash.slice(1); if (!renderers[v]) v = 'dashboard';
  $$('.view').forEach(s => s.hidden = s.id !== 'v-' + v);
  $$('#nav a').forEach(a => { a.classList.toggle('on', a.dataset.v === v); a.toggleAttribute('aria-current', a.dataset.v === v); });
  $('#pageTitle').textContent = v === 'add' && editId ? 'Edit Event' : VIEWS.find(x => x[0] === v)[1];
  if (v !== 'add' && editId) resetForm();
  renderers[v](); scrollTo(0, 0);
}

/* ---------- form ---------- */
const form = $('#evForm');
function resetForm() { editId = null; form.reset(); form.time.value = '09:00'; form.r0.checked = form.r1.checked = true; $('#formTitle').textContent = 'New event'; $('#saveBtn').textContent = 'Save event'; $('#cancelEdit').hidden = true; $('#formErr').textContent = ''; }
function startEdit(id) {
  const e = events.find(x => x.id === id); if (!e) return;
  resetForm(); editId = id;
  Object.assign(form.name, { value: e.name }); form.person.value = e.person || ''; form.category.value = e.category; form.date.value = e.date; form.time.value = e.time || '';
  form.desc.value = e.desc || ''; form.recurring.checked = !!e.recurring;
  form.r0.checked = e.remind.includes(0); form.r1.checked = e.remind.includes(1); form.r7.checked = e.remind.includes(7);
  form.rc.value = e.remind.find(n => ![0, 1, 7].includes(n)) || '';
  $('#formTitle').textContent = 'Edit event'; $('#saveBtn').textContent = 'Update event'; $('#cancelEdit').hidden = false; go('add');
  $('#pageTitle').textContent = 'Edit Event';
}
form.addEventListener('submit', ev => {
  ev.preventDefault();
  const btn = $('#saveBtn'); if (btn.disabled) return; // blocks double submits
  const f = form, err = m => { $('#formErr').textContent = m; toast(m, 'error'); };
  const name = f.name.value.trim(), date = f.date.value, cat = f.category.value, rc = f.rc.value.trim();
  if (!name) return err('Enter an event name.');
  if (!validISO(date)) return err('Choose a valid date between 1900 and 2100.');
  if (!CATS[cat]) return err('Choose a category.');
  if (rc && (!/^\d+$/.test(rc) || +rc < 1 || +rc > 365)) return err('Custom reminder must be between 1 and 365 days.');
  if (events.some(x => x.id !== editId && x.name.toLowerCase() === name.toLowerCase() && x.date === date && x.category === cat)) return err('This event already exists.');
  const remind = [f.r0.checked && 0, f.r1.checked && 1, f.r7.checked && 7, rc && +rc].filter(n => n !== false && n !== '');
  const data = { name, person: f.person.value.trim(), category: cat, date, time: f.time.value, desc: f.desc.value.trim(), recurring: f.recurring.checked, remind: [...new Set(remind)] };
  btn.disabled = true;
  if (editId) { Object.assign(events.find(x => x.id === editId), data); toast('Event updated'); }
  else { events.push({ id: crypto.randomUUID?.() || String(Date.now() + Math.random()), created: Date.now(), ...data }); toast('Event saved'); }
  persist(); resetForm(); btn.disabled = false; go('events');
});
$('#cancelEdit').onclick = () => { resetForm(); go('events'); };
$('#catSel').addEventListener('change', e => { if (['birthday', 'anniversary', 'wedding'].includes(e.target.value)) $('#recur').checked = true; });

/* ---------- notifications ---------- */
async function notify(title, body) {
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (reg) reg.showNotification(title, { body, icon: 'assets/icons/icon.svg', tag: title }); else new Notification(title, { body, icon: 'assets/icons/icon.svg' });
  } catch { toast('Could not show the notification.', 'error'); }
}
function checkReminders() {
  if (!S.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  const fired = load(K.fired, {}); let changed = false;
  upcoming().forEach(({ e, t }) => (e.remind || []).forEach(n => {
    const key = `${e.id}|${iso(t)}|${n}`;
    if (daysLeft(t) === n && !fired[key]) { fired[key] = 1; changed = true; notify(`${CATS[e.category][1]} ${e.name}`, n === 0 ? `Today${e.time ? ' at ' + e.time : ''}` : n === 1 ? 'Tomorrow' : `In ${n} days (${fmt(t)})`); }
  }));
  if (changed) save(K.fired, fired);
}
$('#askPerm').onclick = async () => { if (!('Notification' in window)) return toast('Notifications are not supported here.', 'error'); await Notification.requestPermission(); renderReminders(); checkReminders(); };
$('#testNotif').onclick = () => notify('Rememberly', 'Notifications are working. Never forget a special moment.');

/* ---------- settings: export / import / clear ---------- */
$('#sName').oninput = e => { S.name = e.target.value.trim(); save(K.st, S); };
$('#sTheme').onchange = e => { S.theme = e.target.value; save(K.st, S); applyTheme(); };
$('#sDate').onchange = e => { S.df = e.target.value; save(K.st, S); toast('Date format saved'); };
$('#sNotify').onchange = e => { S.notify = e.target.checked; save(K.st, S); toast(S.notify ? 'Notifications on' : 'Notifications off'); };
$('#themeBtn').onclick = () => { S.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; save(K.st, S); applyTheme(); if (!$('#v-settings').hidden) renderSettings(); };
$('#exportBtn').onclick = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'Rememberly', version: 1, profile: S.name, events }, null, 2)], { type: 'application/json' }));
  a.download = `rememberly-${iso(new Date())}.json`; a.click(); URL.revokeObjectURL(a.href); toast('Backup downloaded');
};
$('#importBtn').onclick = () => $('#importFile').click();
$('#importFile').onchange = async e => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  try {
    const data = JSON.parse(await file.text()), list = Array.isArray(data) ? data : data.events;
    if (!Array.isArray(list)) throw 0;
    const ok = list.filter(x => x && typeof x.name === 'string' && CATS[x.category] && validISO(x.date)).map(x => ({ id: String(x.id || Date.now() + Math.random()), name: x.name.slice(0, 80), person: String(x.person || '').slice(0, 60), category: x.category, date: x.date, time: x.time || '', desc: String(x.desc || '').slice(0, 300), recurring: !!x.recurring, remind: Array.isArray(x.remind) ? x.remind.filter(n => Number.isInteger(n) && n >= 0 && n <= 365) : [], created: +x.created || Date.now() }));
    if (!ok.length) throw 0;
    ok.forEach(n => { const i = events.findIndex(x => x.id === n.id); i > -1 ? events[i] = n : events.push(n); });
    persist(); toast(`Imported ${ok.length} event${ok.length === 1 ? '' : 's'}`);
  } catch { toast('That file is not a valid Rememberly export.', 'error'); }
};
$('#clearBtn').onclick = async () => {
  if (!await confirmBox('Delete all events and your local profile from this browser? This cannot be undone.', 'Clear everything')) return;
  events = []; persist(); localStorage.removeItem(K.fired); S.name = ''; save(K.st, S); renderSettings(); toast('All data cleared');
};

/* ---------- global events ---------- */
document.addEventListener('click', async e => {
  const g = e.target.closest('[data-go]'); if (g) return go(g.dataset.go);
  const a = e.target.closest('[data-act]');
  if (a) {
    const ev = events.find(x => x.id === a.dataset.id); if (!ev) return;
    if (a.dataset.act === 'edit') return startEdit(ev.id);
    if (await confirmBox(`Delete “${ev.name}”?`)) { events = events.filter(x => x.id !== ev.id); persist(); toast('Event deleted'); route(); }
    return;
  }
  const d = e.target.closest('[data-date]'); if (d) { cal.sel = d.dataset.date; const p = parseISO(cal.sel); cal.y = p.getFullYear(); cal.m = p.getMonth(); renderCalendar(); }
});
const shiftMonth = n => { const d = new Date(cal.y, cal.m + n, 1); cal.y = d.getFullYear(); cal.m = d.getMonth(); renderCalendar(); };
$('#prevM').onclick = () => shiftMonth(-1); $('#nextM').onclick = () => shiftMonth(1);
$('#todayM').onclick = () => { const t = new Date(); cal = { y: t.getFullYear(), m: t.getMonth(), sel: iso(t) }; renderCalendar(); };
['q', 'fCat', 'fSort'].forEach(id => $('#' + id).addEventListener('input', renderEvents));

/* ---------- init ---------- */
const catOpts = Object.entries(CATS).map(([k, v]) => `<option value="${k}">${v[1]} ${v[0]}</option>`).join('');
$('#catSel').innerHTML = catOpts; $('#fCat').innerHTML = '<option value="all">All categories</option>' + catOpts;
$('#nav').innerHTML = VIEWS.map(v => `<a href="#${v[0]}" data-v="${v[0]}"><span aria-hidden="true">${v[2]}</span>${v[1]}</a>`).join('');
$('#todayLine').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
applyTheme(); addEventListener('hashchange', route); route();
setInterval(tick, 1000); setInterval(checkReminders, 60000); checkReminders();
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkReminders(); if (location.hash.slice(1) === 'dashboard' || !location.hash) renderDashboard(); } });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('service-worker.js').catch(() => { });
