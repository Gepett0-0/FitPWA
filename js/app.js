// Fit Günlüğüm — telefon uygulaması
import { initDb, db, INC, DEL } from './db.js';
import { restoreAccount, lookupName, createAccount, claimAccount, validateName, prettyName, nameKey, forgetAccount, accountPath } from './account.js';
import { ACTIVITY, PACE, targets, bmiLabel, dayTotals, stepsInfo, dateKey, addDays, prettyDate, shortDay, parseKey, fmt, goalProgress, ageOf } from './calc.js';
import { programEstimate, DEFAULT_PROGRAM, WEEK_DAYS, programForDay, isEveryDay, daysLabel, programDetail } from './exercise.js';
import { BUILTIN_FOODS } from './foods.js';
import { getApiKey, setApiKey, getModels, setModels, setCacheAccount, analyzeFoodPhoto, analyzeFoodText, resizeImage, testKey, normalizeText } from './gemini.js';
import { GEMINI_DEFAULTS, firebaseConfig } from './config.js';

const STEP_SHORTCUT = 'Fit Adım';
import { ring, waterGlass } from './charts.js';
import { statsBlock } from './stats.js';
import { esc, $, $$, uid, toast, openSheet, confirmDialog, numVal, haptic } from './ui.js';
import { pushState, enablePush, disablePush, refreshPush } from './push.js';

const MEALS = [
  { id: 'breakfast', label: 'Kahvaltı', icon: '🍳' },
  { id: 'lunch', label: 'Öğle', icon: '🥗' },
  { id: 'dinner', label: 'Akşam', icon: '🍲' },
  { id: 'snack', label: 'Ara öğün', icon: '🍎' }
];
const MACRO_LABEL = { kcal: 'kcal', protein: 'Protein', carbs: 'Karb.', fat: 'Yağ' };
const TABS = [
  { id: 'home', label: 'Bugün', icon: '🏠' },
  { id: 'meals', label: 'Öğünler', icon: '🍽️' },
  { id: 'water', label: 'Su', icon: '💧' },
  { id: 'sport', label: 'Spor', icon: '💪' },
  { id: 'stats', label: 'Takip', icon: '📈' }
];

const S = {
  account: null,
  profile: null,
  weights: [],
  program: [],
  foods: [],
  day: null,
  dayMeta: {},
  dayKey: dateKey(),
  tab: 'home',
  statsRange: 'week',
  statsDays: [],
  unsubDay: null,
  unsubStats: null,
  subs: []
};

const app = $('#app');
const A = () => accountPath(S.account.key);

// ---------------------------------------------------------------- Başlangıç
boot();

// Yeni sürüm: uygulama her öne geldiğinde (ve açıkken saatte bir) kontrol edilir.
// Yeni sürüm gelince, açık bir pencere ya da yazılan bir alan yoksa sayfa sessizce yenilenir.
function watchUpdates(reg) {
  let last = 0;
  const check = () => {
    if (document.visibilityState !== 'visible' || Date.now() - last < 60e3) return;
    last = Date.now();
    reg.update().catch(() => {});
  };
  document.addEventListener('visibilitychange', check);
  setInterval(check, 60 * 60e3);
  if (!navigator.serviceWorker.controller) return; // ilk kurulum: yenilemeye gerek yok
  let waiting = false;
  const reloadWhenIdle = () => {
    const busy = document.querySelector('.sheet-wrap') || document.activeElement?.matches?.('input, textarea, select');
    if (busy) { if (!waiting) { waiting = true; setTimeout(() => { waiting = false; reloadWhenIdle(); }, 5000); } return; }
    location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', reloadWhenIdle);
}

async function boot() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then(watchUpdates).catch((e) => console.warn('SW', e));
  }
  app.innerHTML = `<div class="splash"><div class="logo-bubble">🥗</div><p>Yükleniyor…</p></div>`;
  try {
    await initDb();
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="splash"><div class="logo-bubble">😕</div><p>${esc(e.message)}</p>
      <button class="btn primary" onclick="location.reload()">Tekrar dene</button></div>`;
    return;
  }
  const acc = await restoreAccount();
  if (acc) startSession(acc);
  else showLogin();
}

// ---------------------------------------------------------------- Giriş
function showLogin() {
  app.innerHTML = `
    <div class="login">
      <div class="login-art"><div class="logo-bubble big">🥗</div></div>
      <h1>Fit Günlüğüm</h1>
      <p class="muted">Kalorini, suyunu ve sporunu kolayca takip et.</p>
      <form id="loginForm" class="card login-card" autocomplete="off">
        <label class="field"><span>Adın ve soyadın</span>
          <input id="loginName" class="in big" placeholder="ör. Ayşe Yılmaz" autocapitalize="words" enterkeyhint="go" required></label>
        <p class="error" id="loginErr"></p>
        <button class="btn primary block big" id="loginBtn">Başla</button>
        <p class="muted small center">Şifre yok. Bir kez yazman yeterli; uygulama seni hatırlar.<br>Telefon değişirse aynı ismi yazınca verilerin geri gelir.</p>
      </form>
      ${db.mode === 'local' ? '<p class="pill warn center-block">Bulut henüz ayarlanmadı: veriler şimdilik yalnızca bu cihazda.</p>' : ''}
    </div>`;
  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#loginName').value;
    const err = validateName(name);
    $('#loginErr').textContent = err || '';
    if (err) return;
    const btn = $('#loginBtn');
    btn.disabled = true;
    btn.textContent = 'Kontrol ediliyor…';
    try {
      const r = await lookupName(name);
      if (r.status === 'new') {
        const acc = await createAccount(name);
        startSession(acc);
        return;
      }
      if (r.status === 'mine') {
        await claimAccount(r.account);
        startSession(r.account);
        return;
      }
      const created = r.account.createdAt ? new Date(r.account.createdAt).toLocaleDateString('tr-TR') : '';
      const yes = await confirmDialog({
        title: 'Bu isimle bir hesap var',
        text: `<b>${esc(r.account.displayName)}</b> adına ${created ? `${created} tarihinde açılmış ` : ''}bir hesap zaten kayıtlı.<br><br>
          Bu hesap <b>senin</b> mi? Evet dersen o hesabın tüm kayıtları bu cihaza gelir.<br>
          Senin değilse geri dönüp ismini farklı yaz (ör. ikinci adınla).`,
        ok: 'Evet, benim',
        cancel: 'Hayır, değil'
      });
      if (yes) {
        await claimAccount(r.account);
        startSession(r.account);
      } else {
        btn.disabled = false;
        btn.textContent = 'Başla';
        $('#loginName').focus();
      }
    } catch (ex) {
      console.error(ex);
      $('#loginErr').textContent = navigator.onLine ? 'Bir sorun oldu, tekrar dene.' : 'İlk giriş için internet gerekiyor.';
      btn.disabled = false;
      btn.textContent = 'Başla';
    }
  };
}

// ---------------------------------------------------------------- Oturum
function startSession(acc) {
  S.account = acc;
  S.profile = acc.profile || null;
  setCacheAccount(acc.key);
  S.subs.forEach((u) => u && u());
  S.subs = [];

  S.subs.push(db.watch(A(), (doc) => {
    if (!doc) return;
    S.account = doc;
    const hadProfile = Boolean(S.profile);
    S.profile = doc.profile || null;
    if (!S.profile) { if (!$('#pf')) showOnboarding(); return; }
    if (!hadProfile || !$('#view')) shell();
    else render();
  }));
  S.subs.push(db.watchList(`${A()}/weights`, null, (list) => {
    S.weights = list.filter((w) => w.kg).sort((a, b) => a.date.localeCompare(b.date));
    if ($('#view')) render();
  }));
  S.subs.push(db.watchList(`${A()}/program`, null, (list) => {
    S.program = list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    if ($('#view')) render();
  }));
  S.subs.push(db.watchList(`${A()}/foods`, null, (list) => {
    S.foods = list.sort((a, b) => (b.uses || 0) - (a.uses || 0) || (b.lastUsed || 0) - (a.lastUsed || 0));
  }));
  watchDay(S.dayKey);

  if (acc.offlineGuess && !acc.profile) {
    app.innerHTML = `<div class="splash"><div class="logo-bubble">📶</div><p>Verilerini getirmek için bir kez internete bağlan.</p></div>`;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && S.followToday !== false) {
      const today = dateKey();
      if (S.dayKey !== today && S.lastToday && S.dayKey === S.lastToday) setDay(today);
      S.lastToday = today;
    }
  });
  S.lastToday = dateKey();
  window.addEventListener('online', updateSync);
  window.addEventListener('offline', updateSync);
}

function watchDay(key) {
  S.unsubDay && S.unsubDay();
  S.dayKey = key;
  S.day = null;
  S.unsubDay = db.watch(`${A()}/days/${key}`, (doc, meta) => {
    S.day = doc || { date: key };
    S.dayMeta = meta || {};
    if ($('#view')) render();
  });
}

function setDay(key) {
  if (key > dateKey()) return;
  watchDay(key);
  renderHeader();
}

const dayPath = () => `${A()}/days/${S.dayKey}`;
function writeDay(patch) {
  db.set(dayPath(), { date: S.dayKey, ...patch }).catch((e) => {
    console.error(e);
    toast('Kaydedilemedi: ' + (e.message || e), 'bad');
  });
}

function currentKg() {
  return S.weights.length ? S.weights[S.weights.length - 1].kg : S.profile?.startWeight;
}
function T() { return targets(S.profile, currentKg()); }
function B() { return { kg: currentKg(), height: S.profile?.height }; }

// ---------------------------------------------------------------- Profil / ilk kurulum
function showOnboarding() {
  app.innerHTML = `<div class="onboard">
    <h1>Merhaba ${esc((S.account.displayName || '').split(' ')[0])} 👋</h1>
    <p class="muted">Sana özel hedefleri hesaplamam için birkaç bilgi lazım. Bunları sadece bir kez soracağım.</p>
    <div id="pf"></div></div>`;
  profileForm($('#pf'), {}, async (p) => {
    const kg = p.weight;
    delete p.weight;
    const profile = { ...p, startWeight: kg, startDate: dateKey() };
    db.set(`${A()}/weights/${dateKey()}`, { date: dateKey(), kg }).catch(console.error);
    if (!S.account.programSeeded) {
      DEFAULT_PROGRAM.forEach((it, i) => {
        const id = uid() + i;
        db.set(`${A()}/program/${id}`, { ...it, id, order: i }).catch(console.error);
      });
    }
    await db.set(A(), { profile, programSeeded: true }).catch(console.error);
    S.profile = profile;
    shell();
  }, true);
}

function profileForm(root, init, onSave, first = false) {
  const p = {
    sex: init.sex || '', age: init.birthYear ? ageOf(init) : '', height: init.height || '',
    weight: init.weight || '', goalWeight: init.goalWeight || '', activity: init.activity || 'light', pace: init.pace || 'normal'
  };
  root.innerHTML = `<form class="pform" novalidate>
    <div class="field"><span>Cinsiyet</span>
      <div class="seg" data-name="sex">
        <button type="button" data-v="female">👩 Kadın</button><button type="button" data-v="male">👨 Erkek</button>
      </div></div>
    <div class="grid3">
      <label class="field"><span>Yaş</span><input class="in" name="age" inputmode="numeric" placeholder="30" value="${esc(p.age)}"></label>
      <label class="field"><span>Boy (cm)</span><input class="in" name="height" inputmode="numeric" placeholder="165" value="${esc(p.height)}"></label>
      ${first ? `<label class="field"><span>Kilo (kg)</span><input class="in" name="weight" inputmode="decimal" placeholder="70" value="${esc(p.weight)}"></label>` : '<span></span>'}
    </div>
    <label class="field"><span>Hedef kilo (kg)</span><input class="in" name="goalWeight" inputmode="decimal" placeholder="62" value="${esc(p.goalWeight)}"></label>
    <div class="field"><span>Günlük hareket <small class="muted">(spor hariç, sporları ayrıca ekleyeceksin)</small></span>
      <div class="choice-list" data-name="activity">
        ${ACTIVITY.map((a) => `<button type="button" data-v="${a.id}"><b>${a.label}</b><small>${a.hint}</small></button>`).join('')}
      </div></div>
    <div class="field" id="paceField"><span>Tempo</span>
      <div class="seg" data-name="pace">${PACE.map((x) => `<button type="button" data-v="${x.id}">${x.label}<small>${x.hint}</small></button>`).join('')}</div></div>
    <div class="preview card soft" id="pfPreview"></div>
    <p class="error" id="pfErr"></p>
    <button class="btn primary block big" type="submit">${first ? 'Hedeflerimi oluştur' : 'Kaydet'}</button>
  </form>`;
  const form = $('form', root);
  const sync = () => {
    $$('[data-name]', form).forEach((g) => $$('button', g).forEach((b) => b.classList.toggle('on', p[g.dataset.name] === b.dataset.v)));
    const read = (n) => { const el = form.elements[n]; return el ? numVal(el) : null; };
    const age = read('age'), height = read('height'), goal = read('goalWeight');
    const kg = first ? read('weight') : currentKg();
    const ok = p.sex && age > 9 && height > 100 && kg > 25 && goal > 25;
    $('#paceField', form).style.display = ok && Math.abs(kg - goal) > 0.5 ? '' : 'none';
    if (!ok) { $('#pfPreview', form).innerHTML = '<p class="muted small center">Bilgileri doldurdukça hedeflerin burada görünecek.</p>'; return null; }
    const prof = { sex: p.sex, birthYear: new Date().getFullYear() - age, height, goalWeight: goal, activity: p.activity, pace: p.pace };
    const t = targets(prof, kg);
    const b = bmiLabel(t.bmi);
    $('#pfPreview', form).innerHTML = `
      <div class="kv"><span>Günlük kalori hedefi</span><b>${fmt(t.kcal)} kcal</b></div>
      <div class="kv"><span>Su hedefi</span><b>${fmt(t.water / 1000, 1)} L</b></div>
      <div class="kv"><span>Vücut kitle indeksi</span><b>${fmt(t.bmi, 1)} <span class="pill ${b.tone}">${b.text}</span></b></div>
      <div class="kv small muted"><span>Bazal (BMR) / Günlük harcama (TDEE)</span><span>${fmt(t.bmr)} / ${fmt(t.tdee)} kcal</span></div>
      ${t.weeks ? `<div class="kv small muted"><span>Hedefe tahmini süre</span><span>~${t.weeks} hafta</span></div>` : ''}
      ${t.floorApplied ? '<p class="small muted">Sağlık için günlük hedef güvenli alt sınırın altına indirilmedi.</p>' : ''}`;
    return { ...prof, weight: kg };
  };
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-name] button');
    if (!b) return;
    p[b.closest('[data-name]').dataset.name] = b.dataset.v;
    haptic();
    sync();
  });
  form.addEventListener('input', sync);
  form.onsubmit = (e) => {
    e.preventDefault();
    const out = sync();
    if (!out) { $('#pfErr', form).textContent = 'Lütfen tüm alanları doldur.'; return; }
    $('#pfErr', form).textContent = '';
    onSave(out);
  };
  sync();
}

// ---------------------------------------------------------------- Kabuk
function shell() {
  app.innerHTML = `
    <header class="appbar" id="appbar"></header>
    ${db.mode === 'local' ? '<div class="banner">☁️ Bulut ayarlanmadı: veriler sadece bu cihazda. (Kurulum rehberi, Adım 2)</div>' : ''}
    <main id="view" class="view"></main>
    <nav class="tabbar">${TABS.map((t) => `<button data-tab="${t.id}"><span class="ti">${t.icon}</span><span>${t.label}</span></button>`).join('')}</nav>`;
  $('.tabbar').onclick = (e) => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    S.tab = b.dataset.tab;
    haptic();
    render();
    window.scrollTo({ top: 0 });
  };
  $('#view').addEventListener('click', onAction);
  const wantTab = new URLSearchParams(location.search).get('tab');
  if (TABS.some((t) => t.id === wantTab)) S.tab = wantTab;
  renderHeader();
  render();
  window.scrollTo({ top: 0 });
  maybeInstallHint();
  pushState().then((st) => {
    S.push = st;
    if (st === 'on') refreshPush(S.account.key);
    if (S.tab === 'home') render();
  }).catch(() => {});
}

function renderHeader() {
  const bar = $('#appbar');
  if (!bar) return;
  const isToday = S.dayKey === dateKey();
  bar.innerHTML = `
    <div class="datenav">
      <button class="icon-btn" data-d="-1" aria-label="Önceki gün">‹</button>
      <button class="date-title" data-d="0">${esc(prettyDate(S.dayKey))}</button>
      <button class="icon-btn" data-d="1" ${isToday ? 'disabled' : ''} aria-label="Sonraki gün">›</button>
    </div>
    <div class="appbar-right"><span id="sync" class="sync"></span><button class="icon-btn" id="gear" aria-label="Ayarlar">⚙️</button></div>`;
  bar.onclick = (e) => {
    const d = e.target.closest('[data-d]');
    if (d) {
      const n = Number(d.dataset.d);
      setDay(n === 0 ? dateKey() : addDays(S.dayKey, n));
      return;
    }
    if (e.target.closest('#gear')) openSettings();
  };
  updateSync();
}

function updateSync() {
  const el = $('#sync');
  if (!el) return;
  let cls = 'ok', txt = 'Yedeklendi';
  if (db.mode === 'local') { cls = 'warn'; txt = 'Sadece cihaz'; }
  else if (!navigator.onLine) { cls = 'off'; txt = 'Çevrimdışı'; }
  else if (S.dayMeta.pending) { cls = 'warn'; txt = 'Kaydediliyor'; }
  el.className = `sync ${cls}`;
  el.innerHTML = `<i></i>${txt}`;
}

function render() {
  const view = $('#view');
  if (!view || !S.profile) return;
  $$('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
  // Yazılan metni ve odağı koru
  const active = document.activeElement;
  const keep = active && active.id && view.contains(active) ? { id: active.id, v: active.value, s: active.selectionStart } : null;
  const screens = { home: viewHome, meals: viewMeals, water: viewWater, sport: viewSport, stats: viewStats };
  view.innerHTML = screens[S.tab]();
  if (S.tab === 'stats') loadStats();
  if (keep) {
    const el = document.getElementById(keep.id);
    if (el) { el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.s, keep.s); } catch { /* yok */ } }
  }
  updateSync();
}

// ---------------------------------------------------------------- Bugün
function viewHome() {
  const t = T();
  const d = dayTotals(S.day, B());
  const remain = t.kcal - d.intake.kcal + d.burned;
  const kg = currentKg();
  const prog = goalProgress(S.profile.startWeight, kg, S.profile.goalWeight);
  const todays = programForDay(S.program, S.dayKey);
  const doneCount = todays.filter((it) => (S.day?.program || {})[it.id]).length;
  const wPct = d.water / t.water;
  const b = bmiLabel(t.bmi);
  const first = (S.account.displayName || '').split(' ')[0];
  const macro = (k, color) => {
    const v = d.intake[k], tg = t[k];
    return `<div class="macro"><div class="macro-top"><span>${MACRO_LABEL[k]}</span><b>${fmt(v)}<small>/${tg} g</small></b></div>
      <div class="bar"><i style="width:${Math.min(100, (v / tg) * 100)}%;background:${color}"></i></div></div>`;
  };
  return `
    <h1 class="hello">${S.dayKey === dateKey() ? greet() : '📅'} ${esc(first)}</h1>
    <section class="card hero">
      <div class="ring-wrap">${ring({ value: d.intake.kcal, max: t.kcal + d.burned, size: 190, stroke: 18 })}
        <div class="ring-center"><b class="${remain < 0 ? 'neg' : ''}">${fmt(Math.abs(remain))}</b><span>${remain < 0 ? 'kcal fazla' : 'kcal kaldı'}</span></div>
      </div>
      <div class="hero-stats">
        <div><span class="dot coral"></span><small>Alınan</small><b>${fmt(d.intake.kcal)}</b></div>
        <div><span class="dot mint"></span><small>Yakılan</small><b>${fmt(d.burned)}</b></div>
        <div><span class="dot sun"></span><small>Hedef</small><b>${fmt(t.kcal)}</b></div>
      </div>
    </section>
    <section class="card">
      <div class="macros">${macro('protein', 'var(--lilac)')}${macro('carbs', 'var(--sun)')}${macro('fat', 'var(--peach)')}</div>
    </section>
    <div class="grid2">
      <button class="card tile water-tile" data-act="tab" data-tab="water">
        <div class="mini-glass"><i style="height:${Math.min(100, wPct * 100)}%"></i></div>
        <div><small>Su</small><b>${fmt(d.water / 1000, 2)} L</b><small class="muted">/ ${fmt(t.water / 1000, 1)} L</small></div>
      </button>
      <button class="card tile" data-act="tab" data-tab="sport">
        <div class="tile-ico">💪</div>
        <div><small>Program</small><b>${todays.length ? `${doneCount}/${todays.length}` : 'Dinlenme'}</b><small class="muted">${fmt(d.progBurn)} kcal</small></div>
      </button>
    </div>
    <section class="card goal">
      <div class="row between"><div><small class="muted">Hedefe ilerleme</small><h3>${fmt(kg, 1)} kg → ${fmt(S.profile.goalWeight, 1)} kg</h3></div>
        <span class="pill ${b.tone}">BMI ${fmt(t.bmi, 1)} · ${b.text}</span></div>
      <div class="bar big"><i style="width:${Math.round(prog * 100)}%"></i></div>
      <div class="row between small muted"><span>Başlangıç ${fmt(S.profile.startWeight, 1)} kg</span><span>%${Math.round(prog * 100)}</span></div>
      <button class="btn ghost small" data-act="weight">⚖️ Kilomu güncelle</button>
    </section>
    ${S.push === 'off' && !localStorage.getItem('fitpwa:pushAskHidden') ? `
    <section class="card push-ask">
      <div><b>🔔 Hatırlatmaları aç</b><small class="muted">Gün içinde öğün, egzersiz ve su için kısa hatırlatmalar. Su yeterince içildiyse su hatırlatması gelmez.</small></div>
      <div class="row gap"><button class="btn primary sm" data-act="push-on">Aç</button><button class="btn ghost sm" data-act="push-hide">Şimdi değil</button></div>
    </section>` : ''}
    <div class="quick">
      <button class="qbtn" data-act="add-food" data-mode="photo"><span>📷</span>Fotoğrafla ekle</button>
      <button class="qbtn" data-act="add-food" data-mode="text"><span>✍️</span>Yazarak ekle</button>
      <button class="qbtn" data-act="add-food" data-mode="list"><span>⭐</span>Sık yediklerim</button>
    </div>`;
}

function greet() {
  const h = new Date().getHours();
  return h < 11 ? 'Günaydın' : h < 18 ? 'Merhaba' : 'İyi akşamlar';
}

// ---------------------------------------------------------------- Öğünler
function viewMeals() {
  const meals = S.day?.meals || [];
  const d = dayTotals(S.day, B());
  return `
    <div class="row between"><h1>Öğünler</h1><span class="pill">${fmt(d.intake.kcal)} kcal</span></div>
    ${MEALS.map((m) => {
      const items = meals.filter((x) => x.meal === m.id);
      const sum = items.reduce((s, x) => s + (Number(x.kcal) || 0), 0);
      return `<section class="card meal">
        <div class="meal-head"><span class="meal-ico">${m.icon}</span><div><h3>${m.label}</h3><small class="muted">${items.length ? `${fmt(sum)} kcal` : 'Henüz bir şey yok'}</small></div>
          <button class="add-round" data-act="add-food" data-meal="${m.id}" aria-label="${m.label} ekle">＋</button></div>
        ${items.length ? `<ul class="items">${items.map((x) => `
          <li data-act="edit-food" data-id="${x.id}">
            <div><b>${esc(x.name)}</b><small class="muted">${esc(x.portion || '')}${x.source === 'foto' ? ' · 📷' : ''}</small></div>
            <div class="item-k"><b>${fmt(x.kcal)}</b><small class="muted">P${fmt(x.protein)} K${fmt(x.carbs)} Y${fmt(x.fat)}</small></div>
          </li>`).join('')}</ul>` : ''}
      </section>`;
    }).join('')}`;
}

function defaultMeal() {
  if (S.dayKey !== dateKey()) return 'dinner';
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  if (h < 10.5) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 18) return 'snack';
  if (h < 22) return 'dinner';
  return 'snack';
}

function mealPicker(sel) {
  return `<div class="seg meal-seg">${MEALS.map((m) => `<button type="button" data-meal="${m.id}" class="${m.id === sel ? 'on' : ''}">${m.icon} ${m.label}</button>`).join('')}</div>`;
}

function addMeals(items, meal, source) {
  const now = Date.now();
  const clean = items.map((it) => ({
    id: uid(), meal, source, at: now,
    name: String(it.name || 'Yiyecek').trim(),
    portion: String(it.portion || '').trim(),
    kcal: Math.round(Number(it.kcal) || 0),
    protein: round1(it.protein), carbs: round1(it.carbs), fat: round1(it.fat)
  }));
  writeDay({ meals: [...(S.day?.meals || []), ...clean] });
  for (const it of items) rememberFood(it.fav || it);
  haptic();
  toast(`${clean.length} kalem eklendi · ${fmt(clean.reduce((s, x) => s + x.kcal, 0))} kcal`, 'good');
}

function rememberFood(it) {
  const key = nameKey(it.name);
  if (!key) return;
  db.set(`${A()}/foods/${key}`, {
    name: String(it.name).trim(), portion: String(it.portion || '').trim(),
    kcal: Math.round(Number(it.kcal) || 0), protein: round1(it.protein), carbs: round1(it.carbs), fat: round1(it.fat),
    uses: INC(1), lastUsed: Date.now()
  }).catch(console.error);
}

const round1 = (v) => Math.round((Number(v) || 0) * 10) / 10;

function openAddFood(mode = 'photo', meal = defaultMeal()) {
  const st = { mode, meal };
  openSheet({
    title: 'Yiyecek ekle',
    render(body, close) {
      const draw = () => {
        body.innerHTML = `
          <div class="seg tabs4">${[['photo', '📷 Foto'], ['text', '✍️ Yaz'], ['list', '⭐ Liste'], ['manual', '✏️ Elle']]
            .map(([k, l]) => `<button type="button" data-mode="${k}" class="${st.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
          <div id="addBody"></div>`;
        $$('[data-mode]', body).forEach((b) => (b.onclick = () => { st.mode = b.dataset.mode; draw(); }));
        const inner = $('#addBody', body);
        if (st.mode === 'photo') photoPane(inner, st, close);
        if (st.mode === 'text') textPane(inner, st, close);
        if (st.mode === 'list') listPane(inner, st);
        if (st.mode === 'manual') itemsEditor(inner, { items: [{ name: '', portion: '', kcal: '', protein: '', carbs: '', fat: '' }], st, source: 'elle', close });
      };
      draw();
    }
  });
}

function photoPane(root, st, close) {
  if (!getApiKey()) {
    root.innerHTML = noKeyHtml();
    return;
  }
  root.innerHTML = `
    <div class="photo-pick">
      <label class="pick big"><input type="file" accept="image/*" capture="environment" hidden><span>📸</span>Fotoğraf çek</label>
      <label class="pick"><input type="file" accept="image/*" hidden><span>🖼️</span>Galeriden seç</label>
    </div>
    <label class="field"><span>Not <small class="muted">(isteğe bağlı: “yarım porsiyon”, “yağsız” gibi)</small></span><input class="in" id="photoHint"></label>
    <p class="muted small">İpucu: Tabağı tepeden, iyi ışıkta çek. Aynı fotoğraf tekrar sorulmaz, kota korunur.</p>`;
  $$('input[type=file]', root).forEach((inp) => (inp.onchange = async () => {
    const file = inp.files?.[0];
    if (!file) return;
    const hint = $('#photoHint', root).value;
    root.innerHTML = `<div class="analyzing"><div class="spinner"></div><p>Fotoğraf hazırlanıyor…</p></div>`;
    try {
      const img = await resizeImage(file);
      root.innerHTML = `<img class="photo-prev" src="${img.dataUrl}" alt=""><div class="analyzing"><div class="spinner"></div><p>Yemek tanınıyor…</p></div>`;
      const r = await analyzeFoodPhoto(img.b64, hint);
      const wrap = document.createElement('div');
      root.innerHTML = `<img class="photo-prev" src="${img.dataUrl}" alt="">`;
      root.appendChild(wrap);
      if (!r.items?.length) {
        wrap.innerHTML = `<p class="pill warn">Fotoğrafta yiyecek bulunamadı. ${esc(r.note || '')}</p>`;
        return;
      }
      itemsEditor(wrap, { items: r.items, st, source: 'foto', close, note: r.note, cached: r.cached });
    } catch (e) {
      root.innerHTML = `<p class="error">${esc(e.message)}</p><button class="btn ghost" id="retry">Tekrar dene</button>`;
      $('#retry', root).onclick = () => photoPane(root, st, close);
    }
  }));
}

function textPane(root, st, close) {
  if (!getApiKey()) {
    root.innerHTML = noKeyHtml() + `<p class="muted small">Anahtar olmadan “Liste” veya “Elle” sekmesini kullanabilirsin.</p>`;
    return;
  }
  root.innerHTML = `
    <label class="field"><span>Ne yedin?</span>
      <textarea class="in" id="foodText" rows="3" placeholder="ör. 2 yumurta, 1 dilim beyaz peynir, 5 zeytin, 1 bardak çay"></textarea></label>
    <button class="btn primary block" id="foodGo">Kaloriyi hesapla</button>
    <div id="foodRes"></div>`;
  $('#foodGo', root).onclick = async () => {
    const text = $('#foodText', root).value.trim();
    if (!text) return;
    const res = $('#foodRes', root);
    // Tam olarak bilinen bir yiyecekse Gemini'ye hiç gitme.
    const known = findKnownFood(text);
    if (known) {
      itemsEditor(res, { items: [known], st, source: 'liste', close, cached: true });
      return;
    }
    res.innerHTML = `<div class="analyzing"><div class="spinner"></div><p>Hesaplanıyor…</p></div>`;
    try {
      const r = await analyzeFoodText(text);
      if (!r.items?.length) { res.innerHTML = `<p class="pill warn">Anlayamadım. ${esc(r.note || '')}</p>`; return; }
      itemsEditor(res, { items: r.items, st, source: 'metin', close, note: r.note, cached: r.cached });
    } catch (e) {
      res.innerHTML = `<p class="error">${esc(e.message)}</p>`;
    }
  };
}

function findKnownFood(text) {
  const k = normalizeText(text);
  return [...S.foods, ...BUILTIN_FOODS].find((f) => normalizeText(f.name) === k) || null;
}

function listPane(root, st) {
  root.innerHTML = `
    <div class="field"><span>Öğün</span>${mealPicker(st.meal)}</div>
    <input class="in search" id="foodSearch" placeholder="🔎 Ara: yumurta, pilav, elma…" autocomplete="off">
    <div id="foodList" class="food-list"></div>`;
  const listEl = $('#foodList', root);
  $$('.meal-seg button', root).forEach((b) => (b.onclick = () => {
    st.meal = b.dataset.meal;
    $$('.meal-seg button', root).forEach((x) => x.classList.toggle('on', x === b));
  }));
  let open = -1;
  let shown = [];
  const draw = () => {
    const q = normalizeText($('#foodSearch', root).value);
    const mine = S.foods.map((f) => ({ ...f, mine: true }));
    const mineKeys = new Set(mine.map((f) => nameKey(f.name)));
    const all = [...mine, ...BUILTIN_FOODS.filter((f) => !mineKeys.has(nameKey(f.name)))];
    shown = (q ? all.filter((f) => normalizeText(f.name).includes(q)) : all).slice(0, 60);
    listEl.innerHTML = shown.length ? shown.map((f, i) => `
      <div class="food-row ${open === i ? 'open' : ''}" data-i="${i}">
        <div class="food-main"><div><b>${f.mine ? '⭐ ' : ''}${esc(f.name)}</b><small class="muted">${esc(f.portion)}</small></div><b class="k">${fmt(f.kcal)}</b></div>
        ${open === i ? `<div class="mult">${[0.5, 1, 1.5, 2].map((m) => `<button data-m="${m}">${m === 0.5 ? '½' : m === 1.5 ? '1½' : m}×</button>`).join('')}</div>` : ''}
      </div>`).join('') : '<p class="muted center">Bulunamadı. “Yaz” veya “Elle” sekmesini dene.</p>';
  };
  listEl.onclick = (e) => {
    const mb = e.target.closest('[data-m]');
    const row = e.target.closest('.food-row');
    if (!row) return;
    const i = Number(row.dataset.i);
    if (mb) {
      const m = Number(mb.dataset.m);
      const f = shown[i];
      addMeals([{
        name: f.name, portion: m === 1 ? f.portion : `${String(m).replace('.', ',')} × ${f.portion}`,
        kcal: f.kcal * m, protein: f.protein * m, carbs: f.carbs * m, fat: f.fat * m, fav: f
      }], st.meal, 'liste');
      open = -1;
      draw();
      return;
    }
    open = open === i ? -1 : i;
    draw();
  };
  $('#foodSearch', root).oninput = () => { open = -1; draw(); };
  draw();
}

// Düzenlenebilir sonuç listesi (foto, metin, elle girişte ortak)
function itemsEditor(root, { items, st, source, close, note, cached }) {
  const list = items.map((it) => ({ ...it, _on: true }));
  const fmtIn = (v) => (v === '' || v == null ? '' : String(Math.round(Number(v) * 10) / 10).replace('.', ','));
  const draw = () => {
    root.innerHTML = `
      ${cached ? '<p class="pill good">♻️ Kayıtlı sonuç kullanıldı, kota harcanmadı</p>' : ''}
      ${note ? `<p class="muted small">${esc(note)}</p>` : ''}
      <div class="edit-list">${list.map((it, i) => `
        <div class="edit-item ${it._on ? '' : 'off'}" data-i="${i}">
          <label class="check"><input type="checkbox" data-f="_on" ${it._on ? 'checked' : ''}><span></span></label>
          <div class="edit-fields">
            <input class="in" data-f="name" value="${esc(it.name)}" placeholder="Yiyecek adı">
            <input class="in sm" data-f="portion" value="${esc(it.portion || '')}" placeholder="Porsiyon (ör. 1 kase)">
            <div class="macro-in">${['kcal', 'protein', 'carbs', 'fat'].map((f) => `
              <label><span>${MACRO_LABEL[f]}${f === 'kcal' ? '' : ' g'}</span><input class="in" inputmode="decimal" data-f="${f}" value="${fmtIn(it[f])}"></label>`).join('')}</div>
          </div>
        </div>`).join('')}</div>
      <button class="btn ghost small" data-x="more">＋ Kalem ekle</button>
      <div class="field"><span>Öğün</span>${mealPicker(st.meal)}</div>
      <div class="total-row"><span>Toplam</span><b id="edTotal"></b></div>
      <button class="btn primary block big" data-x="save">Öğüne ekle</button>`;
    total();
  };
  const total = () => {
    const sum = list.filter((x) => x._on).reduce((s, x) => s + (Number(String(x.kcal).replace(',', '.')) || 0), 0);
    const el = $('#edTotal', root);
    if (el) el.textContent = `${fmt(sum)} kcal`;
  };
  root.oninput = (e) => {
    const f = e.target.dataset.f;
    const row = e.target.closest('[data-i]');
    if (!f || !row) return;
    const it = list[Number(row.dataset.i)];
    if (f === '_on') { it._on = e.target.checked; row.classList.toggle('off', !it._on); }
    else it[f] = ['kcal', 'protein', 'carbs', 'fat'].includes(f) ? (numVal(e.target) ?? '') : e.target.value;
    total();
  };
  root.onclick = (e) => {
    const mb = e.target.closest('.meal-seg button');
    if (mb) {
      st.meal = mb.dataset.meal;
      $$('.meal-seg button', root).forEach((x) => x.classList.toggle('on', x === mb));
      return;
    }
    const x = e.target.closest('[data-x]');
    if (!x) return;
    if (x.dataset.x === 'more') { list.push({ name: '', portion: '', kcal: '', protein: '', carbs: '', fat: '', _on: true }); draw(); return; }
    if (x.dataset.x === 'save') {
      const chosen = list.filter((it) => it._on && String(it.name).trim());
      if (!chosen.length) { toast('Eklenecek bir şey yok', 'warn'); return; }
      if (chosen.some((it) => it.kcal === '' || it.kcal == null)) { toast('Her kalem için kalori yaz', 'warn'); return; }
      addMeals(chosen, st.meal, source);
      close();
    }
  };
  draw();
}

function openEditFood(id) {
  const meals = S.day?.meals || [];
  const it = meals.find((m) => m.id === id);
  if (!it) return;
  const st = { meal: it.meal };
  openSheet({
    title: 'Düzenle',
    render(body, close) {
      body.innerHTML = `
        <label class="field"><span>Yiyecek</span><input class="in" id="efName" value="${esc(it.name)}"></label>
        <label class="field"><span>Porsiyon</span><input class="in" id="efPortion" value="${esc(it.portion || '')}"></label>
        <div class="macro-in four">${['kcal', 'protein', 'carbs', 'fat'].map((f) => `
          <label><span>${MACRO_LABEL[f]}${f === 'kcal' ? '' : ' g'}</span><input class="in" inputmode="decimal" id="ef_${f}" value="${String(it[f] ?? '').replace('.', ',')}"></label>`).join('')}</div>
        <div class="field"><span>Öğün</span>${mealPicker(st.meal)}</div>
        <button class="btn primary block" id="efSave">Kaydet</button>
        <button class="btn danger-ghost block" id="efDel">🗑️ Sil</button>`;
      $$('.meal-seg button', body).forEach((b) => (b.onclick = () => {
        st.meal = b.dataset.meal;
        $$('.meal-seg button', body).forEach((x) => x.classList.toggle('on', x === b));
      }));
      $('#efSave', body).onclick = () => {
        const upd = {
          ...it, meal: st.meal, name: $('#efName', body).value.trim() || it.name, portion: $('#efPortion', body).value.trim(),
          kcal: Math.round(numVal($('#ef_kcal', body)) ?? it.kcal), protein: round1(numVal($('#ef_protein', body))),
          carbs: round1(numVal($('#ef_carbs', body))), fat: round1(numVal($('#ef_fat', body)))
        };
        writeDay({ meals: (S.day?.meals || []).map((m) => (m.id === id ? upd : m)) });
        rememberFoodSilently(upd);
        close();
        toast('Güncellendi', 'good');
      };
      $('#efDel', body).onclick = () => {
        writeDay({ meals: (S.day?.meals || []).filter((m) => m.id !== id) });
        close();
        toast('Silindi');
      };
    }
  });
}

function rememberFoodSilently(it) {
  const key = nameKey(it.name);
  if (!key) return;
  db.set(`${A()}/foods/${key}`, {
    name: it.name, portion: it.portion, kcal: it.kcal, protein: it.protein, carbs: it.carbs, fat: it.fat, lastUsed: Date.now()
  }).catch(console.error);
}

function noKeyHtml() {
  return `<div class="card soft center"><p>📷 Fotoğrafla ve yazarak hesaplama için Gemini API anahtarı gerekiyor.</p>
    <button class="btn primary" data-open-settings>Ayarlar’a git</button></div>`;
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-open-settings]')) {
    $$('.sheet-wrap').forEach((w) => w.querySelector('.sheet-x')?.click());
    setTimeout(openSettings, 260);
  }
});

// ---------------------------------------------------------------- Su
function viewWater() {
  const t = T();
  const w = dayTotals(S.day, B()).water;
  const pct = w / t.water;
  const msg = pct >= 1 ? 'Harika! Bugünkü su hedefin tamam 🎉' : pct >= 0.75 ? 'Az kaldı, devam! 💪' : pct >= 0.4 ? 'Güzel gidiyorsun 🙂' : 'Bir bardak suyla başlayalım 💧';
  return `
    <h1>Su</h1>
    <section class="card water-card">
      <div class="glass-wrap ${pct >= 1 ? 'full' : ''}">${waterGlass(pct)}
        <div class="glass-label"><b>${fmt(w)}</b><span>/ ${fmt(t.water)} ml</span></div></div>
      <p class="water-msg">${msg}</p>
      <div class="water-pct"><div class="bar"><i style="width:${Math.min(100, pct * 100)}%;background:var(--sky)"></i></div><b>%${Math.round(pct * 100)}</b></div>
    </section>
    <div class="water-btns">
      <button class="wbtn plus" data-act="water" data-ml="250">＋250<small>ml · 1 bardak</small></button>
      <button class="wbtn plus" data-act="water" data-ml="500">＋500<small>ml · 1 şişe</small></button>
      <button class="wbtn minus" data-act="water" data-ml="-250">−250<small>ml</small></button>
      <button class="wbtn minus" data-act="water" data-ml="-500">−500<small>ml</small></button>
    </div>
    <p class="muted small center">Günlük su hedefin kilona ve hareketine göre hesaplandı.</p>`;
}

function addWater(ml) {
  const cur = dayTotals(S.day, B()).water;
  const delta = ml < 0 ? -Math.min(cur, -ml) : ml;
  if (!delta) { toast('Bugün henüz su eklenmedi'); return; }
  writeDay({ waterMl: INC(delta) });
  haptic();
}

// ---------------------------------------------------------------- Spor
function viewSport() {
  const kg = currentKg();
  const d = dayTotals(S.day, B());
  const ex = S.day?.exercises || [];
  const done = S.day?.program || {};
  const todays = programForDay(S.program, S.dayKey);
  const doneN = todays.filter((it) => done[it.id]).length;
  const progTotal = todays.reduce((s, it) => s + programEstimate(it, kg).kcal, 0);
  const restDay = S.program.length > 0 && todays.length === 0;
  return `
    <div class="row between"><h1>Spor</h1><span class="pill good">🔥 ${fmt(d.burned)} kcal</span></div>
    ${stepsCard(d)}
    ${ex.length ? `<section class="card">
      <h3>Diğer egzersizler</h3>
      <ul class="items">${ex.map((e) => `<li><div><b>${esc(e.name)}</b><small class="muted">${esc(e.detail || e.text || '')}</small></div>
        <div class="item-k"><b>−${fmt(e.kcal)}</b><button class="x" data-act="ex-del" data-id="${e.id}" aria-label="Sil">✕</button></div></li>`).join('')}</ul>
    </section>` : ''}
    <section class="card program">
      <div class="row between"><div><h3>Programım · ${esc(prettyDate(S.dayKey))}</h3><small class="muted">${restDay ? 'Bugün program yok' : `${doneN}/${todays.length} hareket · toplam ~${fmt(progTotal)} kcal`}</small></div>
        <button class="btn ghost sm" data-act="prog-edit">Düzenle</button></div>
      ${restDay ? '<p class="rest-day">🌿 Bugün dinlenme günü. Programdaki hareketler başka günlere ayarlı.</p>' : `
      <div class="bar"><i style="width:${todays.length ? (doneN / todays.length) * 100 : 0}%;background:var(--mint)"></i></div>
      <ul class="prog-list">${todays.map((it) => {
        const e = programEstimate(it, kg);
        const on = Boolean(done[it.id]);
        return `<li class="${on ? 'done' : ''}" data-act="prog-toggle" data-id="${it.id}">
          <span class="tick">${on ? '✓' : ''}</span>
          <div class="pl-main"><b>${esc(it.name)}</b><small class="muted">${esc(programDetail(it))}</small>${isEveryDay(it) ? '' : `<small class="days-tag">📅 ${esc(daysLabel(it))}</small>`}</div>
          <span class="pl-k">${on ? '−' : ''}${fmt(on ? done[it.id].kcal : e.kcal)}<small>kcal</small></span>
        </li>`;
      }).join('')}</ul>
      ${todays.length && doneN < todays.length ? '<button class="btn ghost block" data-act="prog-all">✅ Hepsini yaptım</button>' : ''}`}
      <p class="muted small">Kaloriler kilona (${fmt(kg, 1)} kg), set/tekrar sayısına ve hareket türüne göre cihazda hesaplanır. Dinlenirken zaten yakacağın kalori sayılmaz.</p>
    </section>`;
}

function randomToken() {
  const b = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Kestirmenin kullanacağı Firestore REST adresi ve gövdesi (TARIH, SAAT, ADIM kestirmede doldurulur).
function stepSetup(token) {
  const base = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents`;
  return {
    url: `${base}/${A()}/days/TARIH?updateMask.fieldPaths=date&updateMask.fieldPaths=steps&key=${firebaseConfig.apiKey}`,
    body: JSON.stringify({ fields: { date: { stringValue: 'TARIH' }, steps: { mapValue: { fields: {
      count: { integerValue: 'ADIM' }, at: { stringValue: 'SAAT' }, token: { stringValue: token } } } } } })
  };
}

function stepsCard(d) {
  const linked = Boolean(S.account?.stepToken);
  const isToday = S.dayKey === dateKey();
  const info = stepsInfo(d.steps, currentKg(), S.profile?.height);
  const at = S.day?.steps?.at;
  const run = isToday && linked ? `<a class="btn ghost sm" href="shortcuts://run-shortcut?name=${encodeURIComponent(STEP_SHORTCUT)}">🔄 Güncelle</a>` : '';
  if (!linked) {
    return `<section class="card steps-card">
      <h3>👣 Adımlar</h3>
      <p class="muted small">Adım sayar henüz bağlı değil. iPhone'un saydığı adımlar otomatik gelsin diye ⚙️ Ayarlar → Adım sayar bölümünden bağlayabilirsin.</p>
      <button class="btn ghost sm" data-act="settings">⚙️ Ayarlar</button>
    </section>`;
  }
  return `<section class="card steps-card">
    <div class="row between"><h3>👣 Adımlar</h3>${run}</div>
    ${d.steps ? `<div class="steps-big"><b>${fmt(d.steps)}</b><span>adım</span></div>
      <div class="steps-meta"><span>📏 ${fmt(info.km, 1)} km</span><span>⏱️ ~${fmt(info.minutes)} dk</span><span class="good-t">🔥 −${fmt(d.stepBurn)} kcal</span></div>
      ${at ? `<small class="muted">Son güncelleme ${esc(at)}</small>` : ''}`
      : `<p class="muted small">${isToday ? 'Bugün için henüz adım gelmedi. Kestirme belirlenen saatlerde gönderir; hemen almak için Güncelle\'ye dokun.' : 'Bu gün için adım kaydı yok.'}</p>`}
  </section>`;
}

function progToggle(id) {
  const it = S.program.find((p) => p.id === id);
  if (!it) return;
  const done = S.day?.program || {};
  if (done[id]) {
    writeDay({ program: { [id]: DEL() } });
  } else {
    const e = programEstimate(it, currentKg());
    writeDay({ program: { [id]: { kcal: e.kcal, name: it.name, at: Date.now() } } });
    toast(`${it.name} ✓ −${e.kcal} kcal`, 'good');
  }
  haptic();
}

function progAll() {
  const done = S.day?.program || {};
  const patch = {};
  const kg = currentKg();
  for (const it of programForDay(S.program, S.dayKey)) {
    if (!done[it.id]) patch[it.id] = { kcal: programEstimate(it, kg).kcal, name: it.name, at: Date.now() };
  }
  writeDay({ program: patch });
  toast('Tebrikler, program tamam! 🎉', 'good');
}

function openProgramEditor() {
  const rows = S.program.map((p) => ({ ...p }));
  openSheet({
    title: 'Programı düzenle',
    render(body, close) {
      const draw = () => {
        body.innerHTML = `
          <p class="muted small">Set ve tekrar/süreyi yaz; kalori otomatik hesaplanır. Örnek: “10-12 tekrar”, “10-20 sn”, “5 sn tut, 10 tekrar”. Gün seçmezsen hareket her gün görünür.</p>
          <div class="pe-list">${rows.map((r, i) => `
            <div class="pe-row" data-i="${i}">
              <div class="pe-top"><input class="in" data-f="name" value="${esc(r.name)}" placeholder="Hareket adı">
                <button class="x" data-x="del" aria-label="Sil">🗑️</button></div>
              <div class="pe-grid">
                <label><span>Set</span><input class="in" data-f="sets" inputmode="numeric" value="${esc(r.sets)}"></label>
                <label><span>Tekrar / süre</span><input class="in" data-f="reps" value="${esc(r.reps)}"></label>
              </div>
              <input class="in sm" data-f="note" value="${esc(r.note || '')}" placeholder="Not (ör. 1-2 kg)">
              <label class="chk"><input type="checkbox" data-f="perSide" ${r.perSide ? 'checked' : ''}> Tek taraflı (her kol/bacak ayrı)</label>
              <div class="day-pick"><span class="small muted">Günler</span>
                <button type="button" data-x="every" class="${isEveryDay(r) ? 'on' : ''}">Her gün</button>
                ${WEEK_DAYS.map((d) => `<button type="button" data-x="day" data-v="${d.v}" class="${!isEveryDay(r) && r.days.includes(d.v) ? 'on' : ''}">${d.label}</button>`).join('')}
              </div>
              <div class="pe-k small muted">≈ ${programEstimate(r, currentKg()).kcal} kcal · ${programEstimate(r, currentKg()).minutes} dk</div>
            </div>`).join('')}</div>
          <button class="btn ghost block" data-x="add">＋ Hareket ekle</button>
          <button class="btn primary block big" data-x="save">Kaydet</button>`;
      };
      body.oninput = (e) => {
        const row = e.target.closest('[data-i]');
        const f = e.target.dataset.f;
        if (!row || !f) return;
        const r = rows[Number(row.dataset.i)];
        r[f] = f === 'perSide' ? e.target.checked : f === 'sets' ? Number(e.target.value) || 1 : e.target.value;
        const est = programEstimate(r, currentKg());
        $('.pe-k', row).textContent = `≈ ${est.kcal} kcal · ${est.minutes} dk`;
      };
      body.onclick = (e) => {
        const x = e.target.closest('[data-x]');
        if (!x) return;
        if (x.dataset.x === 'add') { rows.push({ id: uid(), name: '', sets: 2, reps: '10-12 tekrar', note: '', perSide: false }); draw(); }
        if (x.dataset.x === 'del') { rows.splice(Number(x.closest('[data-i]').dataset.i), 1); draw(); }
        if (x.dataset.x === 'every' || x.dataset.x === 'day') {
          const r = rows[Number(x.closest('[data-i]').dataset.i)];
          if (x.dataset.x === 'every') r.days = [];
          else {
            const v = Number(x.dataset.v);
            const cur = isEveryDay(r) ? [] : [...r.days];
            r.days = cur.includes(v) ? cur.filter((d) => d !== v) : [...cur, v];
            if (r.days.length === 7) r.days = [];
          }
          const pick = x.closest('.day-pick');
          $('[data-x="every"]', pick).classList.toggle('on', isEveryDay(r));
          $$('[data-x="day"]', pick).forEach((b) => b.classList.toggle('on', !isEveryDay(r) && r.days.includes(Number(b.dataset.v))));
          haptic();
        }
        if (x.dataset.x === 'save') {
          const keep = rows.filter((r) => String(r.name).trim());
          const ids = new Set(keep.map((r) => r.id));
          S.program.filter((p) => !ids.has(p.id)).forEach((p) => db.del(`${A()}/program/${p.id}`).catch(console.error));
          keep.forEach((r, i) => {
            const { met, ...clean } = r;
            db.set(`${A()}/program/${r.id}`, { ...clean, days: isEveryDay(r) ? [] : [...r.days].sort(), name: r.name.trim(), order: i }, false).catch(console.error);
          });
          close();
          toast('Program kaydedildi', 'good');
        }
      };
      draw();
    }
  });
}

// ---------------------------------------------------------------- Takip
function viewStats() {
  const wk = S.statsRange === 'week';
  return `
    <div class="row between"><h1>Takip</h1>
      <div class="seg small" id="rangeSeg"><button data-act="range" data-r="week" class="${wk ? 'on' : ''}">Hafta</button><button data-act="range" data-r="month" class="${!wk ? 'on' : ''}">Ay</button></div></div>
    <div id="statsBody"><div class="analyzing"><div class="spinner"></div></div></div>`;
}

function statsRangeKeys() {
  const n = S.statsRange === 'week' ? 7 : 30;
  const today = dateKey();
  return Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
}

function loadStats() {
  const keys = statsRangeKeys();
  S.unsubStats && S.unsubStats();
  S.unsubStats = db.watchList(`${A()}/days`, { from: keys[0], to: keys[keys.length - 1] }, (days) => {
    S.statsDays = days;
    const el = $('#statsBody');
    if (el && S.tab === 'stats') el.innerHTML = statsHtml(keys, days);
  });
}

function statsHtml(keys, days) {
  return statsBlock({ keys, days, profile: S.profile, weights: S.weights, wk: S.statsRange === 'week', withButton: true });
}

// ---------------------------------------------------------------- Kilo
function openWeight() {
  const kg = currentKg();
  openSheet({
    title: 'Kilomu güncelle',
    render(body, close) {
      body.innerHTML = `
        <div class="stepper"><button data-s="-0.1">−</button><input class="in big center" id="wIn" inputmode="decimal" value="${String(kg).replace('.', ',')}"><button data-s="0.1">＋</button></div>
        <p class="muted small center">kg · ${esc(prettyDate(dateKey()))}</p>
        <button class="btn primary block big" id="wSave">Kaydet</button>
        ${S.weights.length ? `<h4>Geçmiş</h4><ul class="items">${S.weights.slice(-8).reverse().map((w) => `<li><span>${esc(prettyDate(w.date))}</span><b>${fmt(w.kg, 1)} kg</b></li>`).join('')}</ul>` : ''}`;
      body.onclick = (e) => {
        const s = e.target.closest('[data-s]');
        if (!s) return;
        const inp = $('#wIn', body);
        const v = Math.round(((numVal(inp) || kg) + Number(s.dataset.s)) * 10) / 10;
        inp.value = String(v).replace('.', ',');
      };
      $('#wSave', body).onclick = () => {
        const v = numVal($('#wIn', body));
        if (!(v > 25 && v < 400)) { toast('Geçerli bir kilo yaz', 'warn'); return; }
        db.set(`${A()}/weights/${dateKey()}`, { date: dateKey(), kg: Math.round(v * 10) / 10 }).catch(console.error);
        close();
        toast('Kilo kaydedildi ⚖️', 'good');
      };
    }
  });
}

// ---------------------------------------------------------------- Ayarlar
function openSettings() {
  const t = T();
  const models = getModels();
  const panelUrl = new URL('dashboard.html', location.href).href;
  openSheet({
    title: 'Ayarlar',
    render(body, close) {
      body.innerHTML = `
        <section class="set-sec">
          <h4>👤 Profil</h4>
          <div class="kv"><span>İsim</span><b>${esc(S.account.displayName)}</b></div>
          <div class="kv"><span>Günlük kalori</span><b>${fmt(t.kcal)} kcal</b></div>
          <div class="kv"><span>Makrolar (P/K/Y)</span><b>${t.protein} / ${t.carbs} / ${t.fat} g</b></div>
          <div class="kv"><span>Su</span><b>${fmt(t.water)} ml</b></div>
          <div class="kv small muted"><span>BMR / TDEE</span><span>${fmt(t.bmr)} / ${fmt(t.tdee)} kcal</span></div>
          <button class="btn ghost block" id="editProfile">✏️ Profil bilgilerini düzenle</button>
        </section>
        <section class="set-sec">
          <h4>✨ Gemini (fotoğraf ve metin hesaplama)</h4>
          <p class="muted small">Anahtar yalnızca bu telefonda saklanır. Ücretsiz anahtarı <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> adresinden alabilirsin.</p>
          <div class="key-row"><input class="in" id="gKey" type="password" placeholder="AIza…" value="${esc(getApiKey())}" autocomplete="off"><button class="btn ghost sm" id="gShow">👁️</button></div>
          <div class="row gap"><button class="btn primary" id="gSave">Kaydet ve dene</button><span id="gStatus" class="small"></span></div>
          <details><summary class="small">Model ayarları</summary>
            <label class="field"><span>Fotoğraf modeli</span><input class="in" id="gVision" value="${esc(models.vision)}"></label>
            <label class="field"><span>Metin modeli</span><input class="in" id="gText" value="${esc(models.text)}"></label>
            <button class="btn ghost sm" id="gReset">Varsayılana dön</button>
          </details>
        </section>
        <section class="set-sec">
          <h4>🔔 Hatırlatmalar</h4>
          <p class="small muted">10:00 kahvaltı, 14:05 öğle yemeği, 18:05 egzersiz, 21:00 günün özeti. 12:05, 16:05 ve 20:05'te su geride kaldıysa su hatırlatması.</p>
          <div id="pushBox" class="small muted">Kontrol ediliyor…</div>
        </section>
        <section class="set-sec">
          <h4>👣 Adım sayar</h4>
          <p class="small muted">iPhone'un saydığı adımlar, Kestirmeler uygulamasındaki bir otomasyonla günde birkaç kez buraya gelir.</p>
          <div id="stepBox"></div>
        </section>
        <section class="set-sec">
          <h4>🖥️ Bilgisayardan izleme</h4>
          <p class="small">Bilgisayarda şu adresi aç ve isim olarak <b>${esc(S.account.displayName)}</b> yaz. Panel sadece görüntüler, hiçbir şeyi değiştiremez.</p>
          <div class="copy-row"><code>${esc(panelUrl)}</code></div>
        </section>
        <section class="set-sec">
          <h4>☁️ Veriler</h4>
          <div class="kv"><span>Yedekleme</span><b>${db.mode === 'cloud' ? 'Firebase bulutunda ✓' : 'Sadece bu cihaz'}</b></div>
          <button class="btn ghost block" id="export">⬇️ Verilerimi indir (JSON)</button>
          <button class="btn danger-ghost block" id="logout">Bu cihazdan çıkış yap</button>
          <p class="muted small">Çıkış yapınca veriler silinmez; aynı isimle tekrar girince geri gelir.</p>
        </section>`;
      $('#editProfile', body).onclick = () => {
        close();
        setTimeout(() => openSheet({
          title: 'Profil',
          render(b2, close2) {
            profileForm(b2, S.profile, (p) => {
              delete p.weight;
              db.set(A(), { profile: { ...S.profile, ...p } }).catch(console.error);
              close2();
              toast('Profil güncellendi', 'good');
            });
          }
        }), 260);
      };
      $('#gShow', body).onclick = () => { const i = $('#gKey', body); i.type = i.type === 'password' ? 'text' : 'password'; };
      $('#gSave', body).onclick = async () => {
        setApiKey($('#gKey', body).value);
        setModels({ vision: $('#gVision', body).value.trim() || GEMINI_DEFAULTS.vision, text: $('#gText', body).value.trim() || GEMINI_DEFAULTS.text });
        const st = $('#gStatus', body);
        if (!getApiKey()) { st.textContent = 'Anahtar silindi.'; return; }
        st.textContent = 'Deneniyor…';
        try {
          await testKey();
          st.innerHTML = '<span class="good-t">✓ Çalışıyor</span>';
        } catch (e) {
          st.innerHTML = `<span class="error">${esc(e.message)}</span>`;
        }
      };
      $('#gReset', body).onclick = () => {
        $('#gVision', body).value = GEMINI_DEFAULTS.vision;
        $('#gText', body).value = GEMINI_DEFAULTS.text;
      };
      const drawPush = async () => {
        const box = $('#pushBox', body);
        const st = await pushState().catch(() => 'unsupported');
        S.push = st;
        const msg = {
          'no-cloud': 'Bulut ayarlanmadığı için hatırlatmalar kullanılamıyor.',
          'needs-install': 'Hatırlatmalar için önce uygulamayı ana ekrana ekle (Paylaş → Ana Ekrana Ekle) ve oradan aç.',
          unsupported: 'Bu cihaz bildirimleri desteklemiyor (iPhone’da iOS 16.4 veya üstü gerekir).',
          denied: 'Bildirim izni kapalı. iPhone Ayarlar → Bildirimler → Fit Günlüğüm’den açabilirsin.'
        }[st];
        if (msg) { box.innerHTML = esc(msg); return; }
        box.innerHTML = st === 'on'
          ? '<div class="row between"><span class="good-t">✓ Açık</span><button class="btn ghost sm" id="pushOff">Kapat</button></div>'
          : '<button class="btn primary" id="pushOn">🔔 Hatırlatmaları aç</button>';
        const on = $('#pushOn', body);
        const off = $('#pushOff', body);
        if (on) on.onclick = async () => {
          try { await enablePush(S.account.key); toast('Hatırlatmalar açıldı 🔔', 'good'); } catch (e) { toast(e.message, 'bad'); }
          drawPush();
        };
        if (off) off.onclick = async () => { await disablePush(S.account.key); toast('Hatırlatmalar kapatıldı'); drawPush(); };
      };
      drawPush();
      const drawSteps = () => {
        const box = $('#stepBox', body);
        const token = S.account?.stepToken;
        if (db.mode !== 'cloud') { box.innerHTML = '<p class="small muted">Bulut ayarlanmadığı için kullanılamıyor.</p>'; return; }
        if (!token) {
          box.innerHTML = '<button class="btn primary" id="stepLink">👣 Adım sayarı bağla</button>';
          $('#stepLink', body).onclick = () => {
            const t = randomToken();
            S.account = { ...S.account, stepToken: t };
            db.set(A(), { stepToken: t }).catch(console.error);
            drawSteps();
          };
          return;
        }
        const s = stepSetup(token);
        const row = (label, id, text) => `<p class="small"><b>${label}</b></p><div class="copy-row"><code id="${id}">${esc(text)}</code><button class="btn ghost sm" data-copy="${id}">Kopyala</button></div>`;
        box.innerHTML = `<p class="small"><span class="good-t">✓ Bağlı</span> · Kestirme adı: <b>${esc(STEP_SHORTCUT)}</b></p>
          <details class="small"><summary>Kestirme kurulum bilgileri</summary>
            <p class="small muted">Adres ve gövdedeki TARIH, SAAT ve ADIM yazılarının yerine Kestirmeler'de ilgili değişkenleri koy. Ayrıntılı anlatım kurulum rehberinde.</p>
            ${row('1) Adres (URL)', 'stUrl', s.url)}
            ${row('2) İstek gövdesi (Metin)', 'stBody', s.body)}
          </details>`;
        box.querySelectorAll('[data-copy]').forEach((b) => {
          b.onclick = async () => {
            try { await navigator.clipboard.writeText($('#' + b.dataset.copy, body).textContent); toast('Kopyalandı', 'good'); }
            catch { toast('Kopyalanamadı; yazıya uzun basıp kopyala', 'bad'); }
          };
        });
      };
      drawSteps();
      $('#export', body).onclick = exportData;
      $('#logout', body).onclick = async () => {
        const ok = await confirmDialog({ title: 'Çıkış yapılsın mı?', text: 'Verilerin bulutta kalır. Aynı isimle tekrar girebilirsin.', ok: 'Çıkış yap', tone: 'danger' });
        if (!ok) return;
        forgetAccount();
        location.reload();
      };
    }
  });
}

async function exportData() {
  try {
    const [days, weights, program, foods] = await Promise.all([
      db.list(`${A()}/days`), db.list(`${A()}/weights`), db.list(`${A()}/program`), db.list(`${A()}/foods`)
    ]);
    const blob = new Blob([JSON.stringify({ account: { displayName: S.account.displayName, profile: S.profile }, days, weights, program, foods }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `fit-gunlugum-${dateKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } catch (e) {
    toast('Dışa aktarılamadı: ' + e.message, 'bad');
  }
}

// ---------------------------------------------------------------- Olaylar
function onAction(e) {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'tab') { S.tab = el.dataset.tab; render(); window.scrollTo({ top: 0 }); }
  if (act === 'add-food') openAddFood(el.dataset.mode || 'photo', el.dataset.meal || defaultMeal());
  if (act === 'edit-food') openEditFood(el.dataset.id);
  if (act === 'water') addWater(Number(el.dataset.ml));
  if (act === 'weight') openWeight();
  if (act === 'settings') openSettings();
  if (act === 'ex-del') writeDay({ exercises: (S.day?.exercises || []).filter((x) => x.id !== el.dataset.id) });
  if (act === 'prog-toggle') progToggle(el.dataset.id);
  if (act === 'prog-all') progAll();
  if (act === 'prog-edit') openProgramEditor();
  if (act === 'range') { S.statsRange = el.dataset.r; render(); }
  if (act === 'push-on') turnOnPush();
  if (act === 'push-hide') { localStorage.setItem('fitpwa:pushAskHidden', '1'); render(); }
}

async function turnOnPush() {
  try {
    await enablePush(S.account.key);
    S.push = 'on';
    toast('Hatırlatmalar açıldı 🔔', 'good');
  } catch (e) {
    S.push = await pushState().catch(() => 'off');
    toast(e.message || 'Bildirim açılamadı', 'bad');
  }
  render();
}


// ---------------------------------------------------------------- Ana ekrana ekle ipucu
function maybeInstallHint() {
  const standalone = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (standalone || !ios || localStorage.getItem('fitpwa:hintSeen')) return;
  const el = document.createElement('div');
  el.className = 'install-hint';
  el.innerHTML = `<b>📲 Uygulama gibi kullan</b><span>Alttaki <b>Paylaş</b> düğmesine dokun → <b>Ana Ekrana Ekle</b>.</span><button aria-label="Kapat">✕</button>`;
  el.querySelector('button').onclick = () => { localStorage.setItem('fitpwa:hintSeen', '1'); el.remove(); };
  document.body.appendChild(el);
}

export { S };
