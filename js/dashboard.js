// İzleme paneli: bilgisayardan SALT OKUNUR görüntüleme. Bu dosyada hiçbir yazma işlemi yoktur.
import { initDb, db } from './db.js';
import { nameKey, accountPath } from './account.js';
import { targets, dayTotals, stepsInfo, dateKey, addDays, prettyDate, fmt, bmiLabel } from './calc.js';
import { ring } from './charts.js';
import { statsBlock } from './stats.js';
import { programForDay, programEstimate, programDetail, daysLabel, isEveryDay } from './exercise.js';
import { esc, $ } from './ui.js';

const LS_WATCH = 'fitpwa:watchKey';
const MEALS = [
  { id: 'breakfast', label: 'Kahvaltı', icon: '🍳' },
  { id: 'lunch', label: 'Öğle', icon: '🥗' },
  { id: 'dinner', label: 'Akşam', icon: '🍲' },
  { id: 'snack', label: 'Ara öğün', icon: '🍎' }
];

const D = { key: null, account: null, weights: [], program: [], day: null, dayKey: dateKey(), range: 'week', days: [], subs: [], subDay: null, subStats: null, updated: null };
const root = $('#dash');

start();

async function start() {
  root.innerHTML = `<div class="splash"><div class="logo-bubble">📊</div><p>Bağlanıyor…</p></div>`;
  try {
    await initDb();
  } catch (e) {
    root.innerHTML = `<div class="splash"><div class="logo-bubble">😕</div><p>${esc(e.message)}</p></div>`;
    return;
  }
  const saved = localStorage.getItem(LS_WATCH);
  if (saved) open(saved);
  else askName();
}

function askName(msg = '') {
  stopAll();
  root.innerHTML = `
    <div class="login">
      <div class="login-art"><div class="logo-bubble big">📊</div></div>
      <h1>İzleme Paneli</h1>
      <p class="muted">Takip etmek istediğin kişinin adını ve soyadını yaz.<br>Panel yalnızca görüntüler, hiçbir şeyi değiştiremez.</p>
      <form class="card login-card" id="wForm">
        <label class="field"><span>Ad soyad</span><input class="in big" id="wName" placeholder="ör. Ayşe Yılmaz" required></label>
        <p class="error">${esc(msg)}</p>
        <button class="btn primary block big">İzlemeye başla</button>
      </form>
      ${db.mode === 'local' ? '<p class="pill warn center-block">Firebase ayarlanmadı: panel yalnızca bu tarayıcıdaki verileri görebilir.</p>' : ''}
    </div>`;
  $('#wForm').onsubmit = async (e) => {
    e.preventDefault();
    const key = nameKey($('#wName').value);
    if (!key) return;
    const acc = await db.get(accountPath(key)).catch(() => null);
    if (!acc) { askName('Bu isimle bir hesap bulunamadı. Telefondaki ismi aynen yaz.'); return; }
    localStorage.setItem(LS_WATCH, key);
    open(key);
  };
}

function stopAll() {
  D.subs.forEach((u) => u && u());
  D.subs = [];
  D.subDay && D.subDay();
  D.subStats && D.subStats();
}

function open(key) {
  stopAll();
  D.key = key;
  const A = accountPath(key);
  root.innerHTML = `<div class="splash"><div class="logo-bubble">📊</div><p>Veriler yükleniyor…</p></div>`;
  D.subs.push(db.watch(A, (acc) => {
    if (!acc) { localStorage.removeItem(LS_WATCH); askName('Hesap bulunamadı.'); return; }
    D.account = acc;
    touch();
  }));
  D.subs.push(db.watchList(`${A}/weights`, null, (l) => { D.weights = l.filter((w) => w.kg).sort((a, b) => a.date.localeCompare(b.date)); touch(); }));
  D.subs.push(db.watchList(`${A}/program`, null, (l) => { D.program = l.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)); touch(); }));
  watchDay(D.dayKey);
  watchStats();
}

function watchDay(k) {
  D.subDay && D.subDay();
  D.dayKey = k;
  D.subDay = db.watch(`${accountPath(D.key)}/days/${k}`, (d) => { D.day = d || { date: k }; touch(); });
}

function rangeKeys() {
  const n = D.range === 'week' ? 7 : 30;
  return Array.from({ length: n }, (_, i) => addDays(dateKey(), i - n + 1));
}

function watchStats() {
  D.subStats && D.subStats();
  const keys = rangeKeys();
  D.subStats = db.watchList(`${accountPath(D.key)}/days`, { from: keys[0], to: keys[keys.length - 1] }, (days) => { D.days = days; touch(); });
}

let raf = 0;
function touch() {
  D.updated = new Date();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(render);
}

function render() {
  const acc = D.account;
  if (!acc) return;
  if (!acc.profile) {
    root.innerHTML = `<div class="splash"><div class="logo-bubble">⏳</div><p><b>${esc(acc.displayName)}</b> henüz profilini tamamlamadı.</p>
      <button class="btn ghost" id="chg">Başka kişi</button></div>`;
    $('#chg').onclick = () => { localStorage.removeItem(LS_WATCH); askName(); };
    return;
  }
  const p = acc.profile;
  const kg = D.weights.length ? D.weights[D.weights.length - 1].kg : p.startWeight;
  const t = targets(p, kg);
  const d = dayTotals(D.day, { kg, height: p.height });
  const remain = t.kcal - d.intake.kcal + d.burned;
  const b = bmiLabel(t.bmi);
  const meals = D.day?.meals || [];
  const ex = D.day?.exercises || [];
  const done = D.day?.program || {};
  const time = (ms) => (ms ? new Date(ms).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '');
  const isToday = D.dayKey === dateKey();
  const todays = programForDay(D.program, D.dayKey);

  root.innerHTML = `
    <header class="dash-head">
      <div class="dash-title"><div class="logo-bubble sm">📊</div><div><h1>${esc(acc.displayName)}</h1>
        <small class="muted">İzleme paneli · <span class="pill info">Salt okunur</span> · <span class="live"><i></i>Canlı</span> son güncelleme ${D.updated.toLocaleTimeString('tr-TR')}</small></div></div>
      <div class="dash-tools">
        <div class="datenav card-ish">
          <button class="icon-btn" data-d="-1">‹</button>
          <input type="date" id="datePick" value="${D.dayKey}" max="${dateKey()}">
          <button class="icon-btn" data-d="1" ${isToday ? 'disabled' : ''}>›</button>
          ${isToday ? '' : '<button class="btn ghost sm" data-d="0">Bugün</button>'}
        </div>
        <button class="btn ghost sm" id="chg">Kişiyi değiştir</button>
      </div>
    </header>

    <h2 class="dash-day">${esc(prettyDate(D.dayKey))}</h2>
    <div class="kpis">
      <div class="card kpi ring-kpi">${ring({ value: d.intake.kcal, max: t.kcal + d.burned, size: 110, stroke: 12 })}
        <div><small>Kalan</small><b class="${remain < 0 ? 'neg' : ''}">${fmt(remain)}</b><span>kcal</span></div></div>
      <div class="card kpi"><small>Alınan</small><b>${fmt(d.intake.kcal)}</b><span>hedef ${fmt(t.kcal)} kcal</span></div>
      <div class="card kpi"><small>Yakılan</small><b class="good-t">${fmt(d.burned)}</b><span>adım ${fmt(d.stepBurn)} · program ${fmt(d.progBurn)}${d.exBurn ? ` · diğer ${fmt(d.exBurn)}` : ''}</span></div>
      <div class="card kpi"><small>Su</small><b style="color:var(--sky)">${fmt(d.water / 1000, 2)} L</b><span>hedef ${fmt(t.water / 1000, 1)} L · %${Math.round((d.water / t.water) * 100)}</span></div>
      <div class="card kpi"><small>Kilo</small><b>${fmt(kg, 1)} kg</b><span>hedef ${fmt(p.goalWeight, 1)} · <span class="pill ${b.tone}">BMI ${fmt(t.bmi, 1)}</span></span></div>
    </div>

    <div class="dash-grid">
      <section class="card">
        <div class="row between"><h3>🍽️ Yedikleri</h3><small class="muted">P ${fmt(d.intake.protein)} / ${t.protein} g · K ${fmt(d.intake.carbs)} / ${t.carbs} g · Y ${fmt(d.intake.fat)} / ${t.fat} g</small></div>
        ${meals.length ? MEALS.map((m) => {
          const items = meals.filter((x) => x.meal === m.id);
          if (!items.length) return '';
          const sum = items.reduce((s, x) => s + (Number(x.kcal) || 0), 0);
          return `<div class="dash-meal"><div class="row between"><b>${m.icon} ${m.label}</b><span class="pill">${fmt(sum)} kcal</span></div>
            <table class="tbl"><thead><tr><th>Saat</th><th>Yiyecek</th><th>Porsiyon</th><th>kcal</th><th>P</th><th>K</th><th>Y</th></tr></thead><tbody>
            ${items.map((x) => `<tr><td class="muted">${time(x.at)}</td><td>${esc(x.name)}${x.source === 'foto' ? ' 📷' : ''}</td><td class="muted">${esc(x.portion || '')}</td><td><b>${fmt(x.kcal)}</b></td><td>${fmt(x.protein)}</td><td>${fmt(x.carbs)}</td><td>${fmt(x.fat)}</td></tr>`).join('')}
            </tbody></table></div>`;
        }).join('') : '<p class="muted">Bu gün için öğün kaydı yok.</p>'}
      </section>
      <div>
        <section class="card">
          <div class="row between"><h3>👣 Adımlar</h3>${D.day?.steps?.at ? `<small class="muted">son güncelleme ${esc(D.day.steps.at)}</small>` : ''}</div>
          ${d.steps ? (() => { const si = stepsInfo(d.steps, kg, p.height); return `<div class="steps-big"><b>${fmt(d.steps)}</b><span>adım</span></div>
            <div class="steps-meta"><span>📏 ${fmt(si.km, 1)} km</span><span>⏱️ ~${fmt(si.minutes)} dk</span><span class="good-t">🔥 −${fmt(d.stepBurn)} kcal</span></div>`; })() : '<p class="muted">Adım kaydı yok.</p>'}
          ${ex.length ? `<h4>Diğer egzersizler</h4><ul class="items">${ex.map((e) => `<li><div><b>${esc(e.name)}</b><small class="muted">${time(e.at)} · ${esc(e.text || e.detail || '')}</small></div><b class="good-t">−${fmt(e.kcal)}</b></li>`).join('')}</ul>` : ''}
        </section>
        <section class="card">
          <div class="row between"><h3>💪 Program</h3><span class="pill good">${todays.length ? `${todays.filter((it) => done[it.id]).length}/${todays.length}` : 'Dinlenme günü'}</span></div>
          ${todays.length ? `<ul class="items">${todays.map((it) => `<li><div><b>${done[it.id] ? '✅' : '⬜'} ${esc(it.name)}</b><small class="muted">${esc(programDetail(it))}${isEveryDay(it) ? '' : ` · 📅 ${esc(daysLabel(it))}`}</small></div>
            <small class="muted dash-pk">${done[it.id] ? `${time(done[it.id].at)} · −${fmt(done[it.id].kcal)} kcal` : `~${fmt(programEstimate(it, kg).kcal)} kcal`}</small></li>`).join('')}</ul>` : '<p class="muted">Bu gün için programda hareket yok.</p>'}
        </section>
      </div>
    </div>

    <div class="row between dash-sec"><h2>Gidişat</h2>
      <div class="seg small"><button data-r="week" class="${D.range === 'week' ? 'on' : ''}">Son 7 gün</button><button data-r="month" class="${D.range === 'month' ? 'on' : ''}">Son 30 gün</button></div></div>
    <div class="stats-cols">${statsBlock({ keys: rangeKeys(), days: D.days, profile: p, weights: D.weights, wk: D.range === 'week', withButton: false })}</div>`;

  root.querySelectorAll('[data-d]').forEach((btn) => (btn.onclick = () => {
    const n = Number(btn.dataset.d);
    const k = n === 0 ? dateKey() : addDays(D.dayKey, n);
    if (k <= dateKey()) watchDay(k);
  }));
  $('#datePick').onchange = (e) => { if (e.target.value && e.target.value <= dateKey()) watchDay(e.target.value); };
  root.querySelectorAll('[data-r]').forEach((btn) => (btn.onclick = () => { D.range = btn.dataset.r; watchStats(); }));
  $('#chg').onclick = () => { localStorage.removeItem(LS_WATCH); askName(); };
}

// Gece yarısı geçince "bugün"e kendiliğinden geç
setInterval(() => {
  if (!D.key) return;
  const today = dateKey();
  if (D.lastToday && D.lastToday !== today && D.dayKey === D.lastToday) { watchDay(today); watchStats(); }
  D.lastToday = today;
}, 60000);
