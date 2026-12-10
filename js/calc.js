// Vücut hesapları: BMI, BMR (Mifflin-St Jeor), TDEE, kalori hedefi, su ve makro hedefleri.

// Aktivite: egzersiz HARİÇ günlük hareket. Egzersizler ayrıca eklenir ve kalan kaloriye eklenir.
export const ACTIVITY = [
  { id: 'sedentary', label: 'Hareketsiz', hint: 'Masa başı, gün içinde az yürüme', factor: 1.2, water: 0 },
  { id: 'light', label: 'Az hareketli', hint: 'Ev işi, kısa yürüyüşler', factor: 1.375, water: 250 },
  { id: 'moderate', label: 'Orta', hint: 'Gün boyu ayakta, sık yürüme', factor: 1.55, water: 500 },
  { id: 'active', label: 'Çok hareketli', hint: 'Fiziksel olarak yorucu iş', factor: 1.725, water: 750 }
];

export const PACE = [
  { id: 'slow', label: 'Yavaş', hint: 'haftada ~0,25 kg', delta: 250 },
  { id: 'normal', label: 'Dengeli', hint: 'haftada ~0,5 kg', delta: 500 },
  { id: 'fast', label: 'Hızlı', hint: 'haftada ~0,75 kg', delta: 750 }
];

const round = (v, step = 1) => Math.round(v / step) * step;

export function ageOf(profile) {
  if (!profile?.birthYear) return 30;
  return new Date().getFullYear() - profile.birthYear;
}

export function bmi(kg, cm) {
  const m = cm / 100;
  return kg / (m * m);
}

export function bmiLabel(v) {
  if (v < 18.5) return { text: 'Zayıf', tone: 'info' };
  if (v < 25) return { text: 'Normal', tone: 'good' };
  if (v < 30) return { text: 'Fazla kilolu', tone: 'warn' };
  return { text: 'Obez', tone: 'bad' };
}

export function bmr(profile, kg) {
  const base = 10 * kg + 6.25 * profile.height - 5 * ageOf(profile);
  return profile.sex === 'male' ? base + 5 : base - 161;
}

export function goalDirection(kg, goal) {
  if (goal == null) return 'keep';
  if (goal < kg - 0.5) return 'lose';
  if (goal > kg + 0.5) return 'gain';
  return 'keep';
}

// Tüm hedefleri tek yerde üretir.
export function targets(profile, kg) {
  const act = ACTIVITY.find((a) => a.id === profile.activity) || ACTIVITY[0];
  const pace = PACE.find((p) => p.id === profile.pace) || PACE[1];
  const b = bmr(profile, kg);
  const tdee = b * act.factor;
  const dir = goalDirection(kg, profile.goalWeight);
  let delta = 0;
  if (dir === 'lose') delta = -pace.delta;
  if (dir === 'gain') delta = Math.round(pace.delta * 0.6);
  const floor = profile.sex === 'male' ? 1500 : 1200;
  const kcal = Math.max(round(tdee + delta, 10), floor);

  const refKg = dir === 'lose' ? profile.goalWeight : kg;
  const protein = round(refKg * 1.6);
  const fat = round((kcal * 0.28) / 9);
  const carbs = Math.max(round((kcal - protein * 4 - fat * 9) / 4), 0);
  const water = round(kg * 33 + act.water, 50);

  const dailyDiff = Math.abs(kcal - tdee);
  const weeks = dir === 'keep' || dailyDiff < 50 ? 0 : Math.ceil((Math.abs(kg - profile.goalWeight) * 7700) / dailyDiff / 7);

  return {
    bmi: bmi(kg, profile.height),
    bmr: round(b),
    tdee: round(tdee),
    kcal,
    protein,
    fat,
    carbs,
    water,
    direction: dir,
    weeks,
    floorApplied: kcal === floor && tdee + delta < floor
  };
}

// Başlangıç kilosundan hedefe ilerleme (0-1).
export function goalProgress(startKg, currentKg, goalKg) {
  if (startKg == null || goalKg == null || startKg === goalKg) return currentKg === goalKg ? 1 : 0;
  const p = (startKg - currentKg) / (startKg - goalKg);
  return Math.max(0, Math.min(1, p));
}

// Bir günün toplamları.
// Adımdan mesafe ve net kalori: adım boyu ≈ boy × 0,415; ortalama 4,5 km/sa yürüyüş (MET 3,5).
// Dinlenirken zaten yakılacak kalori (1 MET) düşülür.
export function stepsInfo(count, kg, heightCm) {
  const n = Math.max(0, Number(count) || 0);
  const km = (n * ((Number(heightCm) || 165) * 0.415 / 100)) / 1000;
  const minutes = (km / 4.5) * 60;
  const kcal = kg ? Math.max(0, (3.5 - 1) * kg * (minutes / 60)) : 0;
  return { count: n, km, minutes, kcal: Math.round(kcal) };
}

// body: { kg, height } verilirse adımların kalorisi de yakılana eklenir.
export function dayTotals(day, body = null) {
  const meals = day?.meals || [];
  const intake = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const m of meals) {
    intake.kcal += Number(m.kcal) || 0;
    intake.protein += Number(m.protein) || 0;
    intake.carbs += Number(m.carbs) || 0;
    intake.fat += Number(m.fat) || 0;
  }
  const exBurn = (day?.exercises || []).reduce((s, e) => s + (Number(e.kcal) || 0), 0);
  const progBurn = Object.values(day?.program || {}).reduce((s, p) => s + (Number(p.kcal) || 0), 0);
  const steps = Math.max(0, Number(day?.steps?.count) || 0);
  const stepBurn = body && steps ? stepsInfo(steps, body.kg, body.height).kcal : 0;
  return {
    intake,
    burned: Math.round(exBurn + progBurn + stepBurn),
    steps,
    stepBurn,
    exBurn: Math.round(exBurn),
    progBurn: Math.round(progBurn),
    water: Math.max(0, Number(day?.waterMl) || 0)
  };
}

// Tarih yardımcıları (yerel saat).
export function dateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key, n) {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

const DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

export function shortDay(key) { return DAYS[parseKey(key).getDay()]; }

export function prettyDate(key) {
  const today = dateKey();
  if (key === today) return 'Bugün';
  if (key === addDays(today, -1)) return 'Dün';
  const d = parseKey(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${DAYS[d.getDay()]}`;
}

export function fmt(n, digits = 0) {
  return Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}
