// GitHub Actions'ta çalışır: zamanı gelen hatırlatmayı tüm abonelere gönderir.
// Ortam değişkenleri: FIREBASE_SERVICE_ACCOUNT (JSON), VAPID_PRIVATE_KEY, SLOT (auto|10|14|18|21), DRY_RUN (true/false)
// Not: Depo herkese açık olduğu için çalışma kayıtlarına isim veya kişisel veri YAZILMAZ, sadece sayılar.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { setVapidDetails, sendNotification, WebPushError } from 'web-push';
import { buildMessage } from './messages.mjs';

const VAPID_PUBLIC_KEY = 'BIA7ylzoPfZKUyU6dtY-qvZ1eRLXsITUPyegicd6puqLG9Gxncr8CiethDeAUw42yRM4uB_2Axo8PesvRjxThwk';
const SUBJECT = 'https://gepett0-0.github.io/FitPWA/';
// Hatırlatmalar (Türkiye saati). İş akışı her birinden ~25 dk önce başlar, betik tam saati bekler.
const SLOTS = {
  10: { h: 10, m: 0, cron: '35 6 * * *' },
  12: { h: 12, m: 5, cron: '40 8 * * *' },
  14: { h: 14, m: 5, cron: '40 10 * * *' },
  16: { h: 16, m: 5, cron: '40 12 * * *' },
  18: { h: 18, m: 5, cron: '40 14 * * *' },
  20: { h: 20, m: 5, cron: '40 16 * * *' },
  21: { h: 21, m: 0, cron: '35 17 * * *' }
};
const TZ_OFFSET_H = 3; // Türkiye: UTC+3, yaz saati uygulaması yok

const istanbul = (ms = Date.now()) => new Date(ms + TZ_OFFSET_H * 3600e3);
const dateKeyOf = (d) => d.toISOString().slice(0, 10);

// Hangi hatırlatma? Elle çalıştırmada seçilen; zamanlanmışta tetikleyen cron satırı belirler.
// Erken başladıysa saatini bekler; GitHub 90 dakikadan fazla geciktirdiyse göndermez.
async function pickSlot() {
  const forced = process.env.SLOT && process.env.SLOT !== 'auto' ? Number(process.env.SLOT) : null;
  if (forced) return SLOTS[forced] ? forced : null;
  const id = Number(Object.keys(SLOTS).find((k) => SLOTS[k].cron === process.env.SCHEDULE));
  if (!id) return null;
  const { h, m } = SLOTS[id];
  const now = Date.now();
  const ist = istanbul(now);
  const targetMs = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), h, m) - TZ_OFFSET_H * 3600e3;
  const diff = targetMs - now;
  if (diff > 0 && diff <= 60 * 60e3) {
    console.log(`Saat ${h}:${String(m).padStart(2, '0')} bekleniyor (${Math.round(diff / 60e3)} dk)`);
    await new Promise((r) => setTimeout(r, diff));
    return id;
  }
  if (diff <= 0 && diff >= -90 * 60e3) return id;
  return null;
}

const slot = await pickSlot();
if (!slot) {
  console.log('Şu an için zamanı gelen hatırlatma yok.');
  process.exit(0);
}

const dry = process.env.DRY_RUN === 'true';
// Anahtar düz JSON ya da tek satır base64 olarak girilebilir.
const rawKey = String(process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
const keyJson = rawKey.startsWith('{') ? rawKey : Buffer.from(rawKey, 'base64').toString('utf8');
initializeApp({ credential: cert(JSON.parse(keyJson)) });
const db = getFirestore();
if (!dry) setVapidDetails(SUBJECT, VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);

const dateKey = dateKeyOf(istanbul());
let sent = 0, skipped = 0, removed = 0, failed = 0;

const accounts = await db.collection('accounts').get();
for (const acc of accounts.docs) {
  const a = acc.data();
  if (!a.profile) continue;
  const subs = await acc.ref.collection('push').get();
  if (subs.empty) continue;

  const [daySnap, wSnap, progSnap] = await Promise.all([
    acc.ref.collection('days').doc(dateKey).get(),
    acc.ref.collection('weights').orderBy('date', 'desc').limit(1).get(),
    acc.ref.collection('program').get()
  ]);
  const kg = wSnap.empty ? a.profile.startWeight : wSnap.docs[0].data().kg;
  const program = progSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const msg = buildMessage(slot, {
    displayName: a.displayName, profile: a.profile, kg,
    day: daySnap.exists ? daySnap.data() : null, program, dateKey
  });
  if (!msg) { skipped++; continue; }
  if (dry) { console.log(`[deneme] 1 mesaj hazır (${msg.url}), ${subs.size} cihaza gidecekti`); continue; }

  for (const s of subs.docs) {
    const { endpoint, keys } = s.data();
    try {
      await sendNotification({ endpoint, keys }, JSON.stringify(msg), { TTL: 3 * 3600, urgency: 'normal' });
      sent++;
    } catch (e) {
      if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) {
        await s.ref.delete();
        removed++;
      } else {
        failed++;
        console.error('Gönderim hatası:', e instanceof WebPushError ? `${e.statusCode} ${String(e.body || '').slice(0, 200)}` : e.message);
      }
    }
  }
}

console.log(`Hatırlatma ${slot} → gönderilen ${sent}, atlanan ${skipped}, geçersiz abonelik silinen ${removed}, hata ${failed}`);
if (failed && !sent) process.exit(1);
