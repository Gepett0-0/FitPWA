// Hatırlatma mesajları: saate ve o günkü kayıtlara göre seçilir. null dönerse bildirim gönderilmez.
import { targets, dayTotals } from '../../js/calc.js';
import { programForDay, programEstimate } from '../../js/exercise.js';

const L = (ml) => (ml / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
const N = (n) => Math.round(n).toLocaleString('tr-TR');

// Su kontrolü: gün 08:00–21:00 arası kabul edilir; o saate kadar içilmesi beklenen pay hesaplanır.
const WATER_CHECK = { 12: 12 + 5 / 60, 16: 16 + 5 / 60, 20: 20 + 5 / 60 };
const DAY_START = 8;
const DAY_END = 21;

export function buildMessage(slot, { displayName, profile, kg, day, program, dateKey }) {
  const first = String(displayName || '').split(' ')[0];
  const t = targets(profile, kg);
  const d = dayTotals(day, { kg, height: profile?.height });
  const meals = day?.meals || [];
  const has = (m) => meals.some((x) => x.meal === m);
  const waterPct = Math.round((d.water / t.water) * 100);
  const msg = (title, body, tab) => ({ title, body, url: `./?tab=${tab}`, tag: `fit-${slot}` });

  if (slot === 10) {
    if (has('breakfast')) return msg(`☀️ Günaydın ${first}!`, 'Güzel başlangıç! Güne bir bardak suyla devam edelim 💧', 'water');
    return msg(`🍳 Günaydın ${first}!`, 'Kahvaltını ekledin mi? Tabağın fotoğrafını çekmen yeter.', 'meals');
  }

  if (WATER_CHECK[slot]) {
    const frac = Math.min(1, Math.max(0, (WATER_CHECK[slot] - DAY_START) / (DAY_END - DAY_START)));
    const expected = t.water * frac;
    if (d.water >= expected - 250) return null; // yeterince içilmiş: bildirim yok
    if (!d.water) return msg('💧 Su içme zamanı', 'Bugün henüz su eklenmemiş. İçtiysen eklemeyi unutma, içmediysen bir bardakla başlayalım 🙂', 'water');
    return msg('💧 Su içme zamanı', `Şu ana kadar ${L(d.water)} L içtin; bu saate kadar hedefin ~${L(expected)} L. Bir bardak (250 ml) iyi gelir.`, 'water');
  }

  if (slot === 14) {
    if (!has('lunch')) return msg('🥗 Öğle yemeği vakti', `Öğle yemeğini eklemeyi unutma. Su: ${L(d.water)} / ${L(t.water)} L`, 'meals');
    if (d.water >= t.water) return msg('💧 Su hedefin tamam!', 'Harika! Öğleden sonra da ara ara içmeyi unutma.', 'water');
    return msg('💧 Su molası', `Bugün ${L(d.water)} / ${L(t.water)} L içtin. Bir bardak daha?`, 'water');
  }

  if (slot === 18) {
    if (!program.length) return null;
    const todays = programForDay(program, dateKey);
    if (!todays.length) return msg('🌿 Bugün dinlenme günü', 'Bugün programda hareket yok. İstersen kısa bir yürüyüş iyi gelir.', 'sport');
    const done = day?.program || {};
    const left = todays.filter((it) => !done[it.id]);
    if (!left.length) return null;
    if (left.length === todays.length) {
      const min = Math.max(1, Math.round(todays.reduce((s, it) => s + programEstimate(it, kg).minutes, 0)));
      return msg('💪 Egzersiz zamanı', `Bugünkü ${todays.length} hareketin seni bekliyor (~${min} dk). Acele etme, rahat bir tempoda yap.`, 'sport');
    }
    return msg('💪 Az kaldı!', `Programdan ${left.length} hareket kaldı. Bitirince işaretlemeyi unutma ✓`, 'sport');
  }

  if (slot === 21) {
    if (!meals.length) return msg('🌙 Günü tamamlayalım', 'Bugün henüz öğün eklenmemiş. Yediklerini eklemek ister misin?', 'meals');
    const net = d.intake.kcal - d.burned;
    const tail = waterPct < 75 ? ' Yatmadan bir bardak su? 💧'
      : net > t.kcal * 1.1 ? ' Yarın yeni bir gün 🙂'
        : ' Harika gidiyorsun! ⭐';
    return msg('🌙 Günün özeti', `${N(d.intake.kcal)} / ${N(t.kcal)} kcal · su %${waterPct}.${tail}`, 'home');
  }

  return null;
}
