// Haftalık/aylık takip bloğu: telefon uygulaması ve izleme paneli ortak kullanır.
import { targets, dayTotals, dateKey, addDays, shortDay, parseKey, fmt, goalProgress } from './calc.js';
import { barChart, lineChart } from './charts.js';

const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function statsBlock({ keys, days, profile, weights, wk, withButton }) {
  const byDate = Object.fromEntries(days.map((d) => [d.date || d.id, d]));
  const kgNow = weights.length ? weights[weights.length - 1].kg : profile.startWeight;
  const t = targets(profile, kgNow);
  const tot = keys.map((k) => dayTotals(byDate[k], { kg: kgNow, height: profile.height }));
  const labels = keys.map((k) => (wk ? shortDay(k) : String(parseKey(k).getDate())));
  const hi = keys.length - 1;
  const logged = tot.filter((x) => x.intake.kcal > 0);
  const avgIn = logged.length ? logged.reduce((s, x) => s + x.intake.kcal, 0) / logged.length : 0;
  const onTarget = logged.filter((x) => x.intake.kcal - x.burned <= t.kcal * 1.05).length;
  const burnSum = tot.reduce((s, x) => s + x.burned, 0);
  const waterDays = tot.filter((x) => x.water > 0);
  const avgWater = waterDays.length ? waterDays.reduce((s, x) => s + x.water, 0) / waterDays.length : 0;

  const wKeys = Array.from({ length: 12 }, (_, i) => addDays(dateKey(), (i - 11) * 7));
  const wVals = wKeys.map((k, i) => {
    const from = i ? wKeys[i - 1] : '0000';
    const inWeek = weights.filter((w) => w.date > from && w.date <= k);
    return inWeek.length ? inWeek[inWeek.length - 1].kg : null;
  });
  const wLabels = wKeys.map((k) => { const d = parseKey(k); return `${d.getDate()}/${d.getMonth() + 1}`; });
  const prog = goalProgress(profile.startWeight, kgNow, profile.goalWeight);
  const diff = kgNow - profile.startWeight;

  return `
    <div class="stat-grid">
      <div class="stat"><small>Ort. alınan</small><b>${fmt(avgIn)}</b><span>kcal/gün</span></div>
      <div class="stat"><small>Hedefte kalınan</small><b>${onTarget}/${logged.length || 0}</b><span>gün</span></div>
      <div class="stat"><small>Toplam yakılan</small><b>${fmt(burnSum)}</b><span>kcal</span></div>
      <div class="stat"><small>Ort. su</small><b>${fmt(avgWater / 1000, 1)}</b><span>L/gün</span></div>
    </div>
    <section class="card">
      <div class="row between"><h3>Kalori</h3><div class="legend"><span><i style="background:var(--coral)"></i>Alınan</span><span><i style="background:var(--mint)"></i>Yakılan</span></div></div>
      ${barChart({ labels, series: [{ values: tot.map((x) => x.intake.kcal), color: 'var(--coral)' }, { values: tot.map((x) => x.burned), color: 'var(--mint)' }], target: t.kcal, highlight: hi, unit: 'kcal' })}
    </section>
    <section class="card">
      <div class="row between"><h3>Su</h3><small class="muted">hedef ${fmt(t.water)} ml</small></div>
      ${barChart({ labels, series: [{ values: tot.map((x) => x.water), color: 'var(--sky)' }], target: t.water, highlight: hi, unit: 'ml' })}
    </section>
    ${tot.some((x) => x.steps) ? `<section class="card">
      <div class="row between"><h3>Adım</h3><small class="muted">ort. ${fmt(avg(tot.filter((x) => x.steps).map((x) => x.steps)))} adım/gün</small></div>
      ${barChart({ labels, series: [{ values: tot.map((x) => x.steps), color: 'var(--mint)' }], highlight: hi, unit: 'adım' })}
    </section>` : ''}
    <section class="card">
      <div class="row between"><h3>Kilo</h3><small class="muted">son 12 hafta</small></div>
      ${lineChart({ labels: wLabels, values: wVals, target: profile.goalWeight, unit: 'kg' })}
      <div class="row between small"><span class="muted">Başlangıçtan beri</span><b class="${diff <= 0 ? 'good-t' : 'warn-t'}">${diff > 0 ? '+' : ''}${fmt(diff, 1)} kg</b></div>
    </section>
    <section class="card goal">
      <div class="row between"><h3>Hedef</h3><b>%${Math.round(prog * 100)}</b></div>
      <div class="bar big"><i style="width:${Math.round(prog * 100)}%"></i></div>
      <div class="row between small muted"><span>${fmt(profile.startWeight, 1)} kg</span><span>şimdi ${fmt(kgNow, 1)} kg</span><span>${fmt(profile.goalWeight, 1)} kg</span></div>
      ${withButton ? '<button class="btn ghost small" data-act="weight">⚖️ Kilomu güncelle</button>' : ''}
    </section>`;
}
