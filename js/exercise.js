// Egzersiz kalorisi: MET yöntemi, kişinin kilosuna göre, Gemini'ye gitmeden cihazda hesaplanır.
// Net yakım = (MET - 1) × kg × saat  (dinlenirken zaten yakılan kalori çıkarılır, çift sayım olmaz)

const ACTIVITIES = [
  { re: /koşu band|treadmill/, name: 'Koşu bandı', met: 7, speed: 8 },
  { re: /yürü|yuru|walk|yürüyüş/, name: 'Yürüyüş', met: 3.5, speed: 5 },
  { re: /koş|kos|jog|run/, name: 'Koşu', met: 9, speed: 9 },
  { re: /bisiklet|pedal|spinning|bike/, name: 'Bisiklet', met: 6.8, speed: 16 },
  { re: /yüzdüm|yüzme|yuzme|yuzdum|swim/, name: 'Yüzme', met: 6 },
  { re: /merdiven/, name: 'Merdiven çıkma', met: 8 },
  { re: /ip atla/, name: 'İp atlama', met: 11 },
  { re: /yoga/, name: 'Yoga', met: 2.5 },
  { re: /pilates/, name: 'Pilates', met: 3 },
  { re: /dans|zumba/, name: 'Dans', met: 5 },
  { re: /futbol|halı saha|hali saha/, name: 'Futbol', met: 7 },
  { re: /basket/, name: 'Basketbol', met: 6.5 },
  { re: /voleybol/, name: 'Voleybol', met: 4 },
  { re: /tenis/, name: 'Tenis', met: 7 },
  { re: /eliptik|kardiyo|cardio/, name: 'Kardiyo', met: 5 },
  { re: /fitness|ağırlık|agirlik|spor salonu|gym/, name: 'Ağırlık antrenmanı', met: 5 },
  { re: /şınav|sinav|mekik|squat|plank|egzersiz|antrenman|spor yaptım/, name: 'Vücut ağırlığı egzersizi', met: 3.8 },
  { re: /esneme|stretch/, name: 'Esneme', met: 2.3 },
  { re: /temizlik|süpür|supur|ev işi|ev isi/, name: 'Ev temizliği', met: 3.3 },
  { re: /bahçe|bahce/, name: 'Bahçe işi', met: 4 },
  { re: /alışveriş|alisveris/, name: 'Alışveriş (yürüyerek)', met: 2.3 }
];

const num = (s) => parseFloat(String(s).replace(/\./g, '').replace(',', '.'));
const dec = (s) => parseFloat(String(s).replace(',', '.'));

export function netKcal(met, kg, hours) {
  return Math.max(0, (met - 1) * kg * hours);
}

// "3 km yürüdüm", "45 dk bisiklet", "8.000 adım", "yarım saat tempolu yürüyüş" gibi metinleri anlar.
// Anlayamazsa null döner (o zaman Gemini'ye sorulur).
export function parseExercise(text, kg, heightCm = 170) {
  const t = ' ' + String(text).toLocaleLowerCase('tr-TR') + ' ';
  const act = ACTIVITIES.find((a) => a.re.test(t));

  let minutes = null;
  const h = t.match(/(\d+(?:[.,]\d+)?)\s*(?:saat|sa\b|h\b)/);
  const mm = t.match(/(\d+(?:[.,]\d+)?)\s*(?:dk|dak|dakika|min)/);
  if (h) minutes = dec(h[1]) * 60;
  if (/buçuk saat|bucuk saat/.test(t)) minutes = (minutes || 60) + 30;
  if (/yarım saat|yarim saat/.test(t)) minutes = 30;
  if (/bir saat/.test(t) && minutes == null) minutes = 60;
  if (mm) minutes = (minutes || 0) + dec(mm[1]);

  let km = null;
  const kmM = t.match(/(\d+(?:[.,]\d+)?)\s*(?:km|kilometre)/);
  const mM = t.match(/(\d+)\s*(?:m|metre)\b/);
  const stepM = t.match(/(\d[\d.]*)\s*adım/);
  if (kmM) km = dec(kmM[1]);
  else if (mM) km = num(mM[1]) / 1000;
  let steps = null;
  if (stepM) {
    steps = num(stepM[1]);
    km = (steps * (heightCm * 0.415 / 100)) / 1000;
  }

  const walkingLike = (act && act.speed) || (steps && !act);
  const base = act || (steps ? ACTIVITIES[1] : null);
  if (!base) return null;

  let met = base.met;
  let speed = base.speed;
  if (base.name === 'Yürüyüş') {
    if (/hızlı|hizli|tempolu|tempo/.test(t)) { met = 4.5; speed = 6; }
    else if (/yavaş|yavas|ağır|agir/.test(t)) { met = 2.8; speed = 3.5; }
  }
  if (base.name === 'Koşu' && minutes && km) {
    const sp = km / (minutes / 60);
    met = sp < 8 ? 8 : sp < 10 ? 9.8 : sp < 12 ? 11 : 12.5;
  }

  if (minutes == null && km != null && walkingLike) minutes = (km / speed) * 60;
  if (minutes == null || !(minutes > 0)) return null;

  const kcal = Math.round(netKcal(met, kg, minutes / 60));
  const bits = [];
  if (steps) bits.push(`${Math.round(steps).toLocaleString('tr-TR')} adım`);
  if (km != null) bits.push(`${km.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} km`);
  bits.push(`~${Math.round(minutes)} dk`);
  return { name: base.name, minutes: Math.round(minutes), kcal, detail: bits.join(' · '), source: 'cihaz' };
}

// ---------- Spor programı ----------
// Hareket başına süre: set × (tekrar × tempo veya tutma süresi) + setler arası dinlenme.
const PROGRAM_MET = [
  { re: /dips|şınav|sinav|barfiks çek|pull ?up/, met: 3.8 },
  { re: /asıl|asil|hang/, met: 3 },
  { re: /boyun|çene|cene/, met: 1.5 },
  { re: /kürek|kurek|scapula/, met: 2 },
  { re: /row|press|kaldır|kaldir|curl|dumbbell|squat|lunge/, met: 3.5 }
];

export function programMet(name) {
  const t = String(name).toLocaleLowerCase('tr-TR');
  return (PROGRAM_MET.find((p) => p.re.test(t)) || { met: 3.5 }).met;
}

function avgNums(str) {
  const ns = String(str).match(/\d+(?:[.,]\d+)?/g);
  if (!ns) return null;
  const vals = ns.map(dec);
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

// item: { name, sets, reps: "10-12" | "10-20 sn" | "5 sn tut, 10 tekrar", perSide }
export function programEstimate(item, kg) {
  const sets = Math.max(1, Number(item.sets) || 1);
  const reps = String(item.reps || '');
  const holdM = reps.match(/(\d+(?:\s*-\s*\d+)?)\s*(?:sn|saniye|s\b)/i);
  const repM = reps.match(/(\d+(?:\s*-\s*\d+)?)\s*(?:tekrar|x\b)/i);
  const hold = holdM ? avgNums(holdM[1]) : null;
  let repCount = repM ? avgNums(repM[1]) : null;
  if (repCount == null && hold == null) repCount = avgNums(reps) || 10;

  let workSec;
  if (hold != null && repCount != null) workSec = repCount * (hold + 1);
  else if (hold != null) workSec = hold;
  else workSec = repCount * 3;

  const sides = item.perSide ? 2 : 1;
  const totalWork = sets * sides * workSec;
  const restSec = Math.max(0, sets * sides - 1) * 60;
  const met = item.met || programMet(item.name);
  const kcal = ((met - 1) * totalWork + 0.3 * restSec) * kg / 3600;
  return {
    met,
    minutes: Math.round(((totalWork + restSec) / 60) * 10) / 10,
    kcal: Math.max(1, Math.round(kcal))
  };
}

// Gün seçimi. Değerler JS getDay(): 0 = Pazar. Boş/yok = her gün.
export const WEEK_DAYS = [
  { v: 1, label: 'Pzt' }, { v: 2, label: 'Sal' }, { v: 3, label: 'Çar' }, { v: 4, label: 'Per' },
  { v: 5, label: 'Cum' }, { v: 6, label: 'Cmt' }, { v: 0, label: 'Paz' }
];

export function isEveryDay(item) {
  return !Array.isArray(item.days) || item.days.length === 0 || item.days.length === 7;
}

// dateKey: "YYYY-AA-GG" (yerel). O gün yapılacak hareketler.
export function programForDay(program, dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const wd = new Date(y, m - 1, d).getDay();
  return program.filter((it) => isEveryDay(it) || it.days.includes(wd));
}

export function daysLabel(item) {
  if (isEveryDay(item)) return 'Her gün';
  return WEEK_DAYS.filter((d) => item.days.includes(d.v)).map((d) => d.label).join(', ');
}

export function programDetail(item) {
  return `${item.sets} set × ${item.reps}${item.perSide ? ' (her kol)' : ''}${item.note ? ' · ' + item.note : ''}`;
}

export const DEFAULT_PROGRAM = [
  { name: 'Tek kol dumbbell row', note: 'Bench destekli, 1-2 kg', sets: 2, reps: '10-12 tekrar', perSide: true },
  { name: 'Bench’te dumbbell press', note: '1-2 kg', sets: 2, reps: '10-12 tekrar' },
  { name: 'Dumbbell yan omuz kaldırma', note: '1-2 kg', sets: 2, reps: '10-12 tekrar' },
  { name: 'Dumbbell ön omuz kaldırma', note: '1-2 kg', sets: 2, reps: '10-12 tekrar' },
  { name: 'Biceps curl', note: '1-2 kg', sets: 2, reps: '10-12 tekrar' },
  { name: 'Bench’te triceps dips', note: '', sets: 2, reps: '10-12 tekrar' },
  { name: 'Barfiks çubuğunda asılma', note: '', sets: 2, reps: '10-20 sn' },
  { name: 'Boyun çene içe çekme', note: '', sets: 2, reps: '5 sn tut, 10 tekrar' },
  { name: 'Kürek kemiği sıkma', note: '', sets: 2, reps: '10 tekrar' }
];
