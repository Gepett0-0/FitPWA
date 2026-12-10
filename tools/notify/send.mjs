// GitHub Actions'ta çalışır: zamanı gelen hatırlatmayı tüm abonelere gönderir.
// Ortam değişkenleri: FIREBASE_SERVICE_ACCOUNT (JSON), VAPID_PRIVATE_KEY, SLOT (auto|10|14|18|21), DRY_RUN (true/false)
// Not: Depo herkese açık olduğu için çalışma kayıtlarına isim veya kişisel veri YAZILMAZ, sadece sayılar.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { setVapidDetails, sendNotification, WebPushError } from 'web-push';
import { buildMessage } from './messages.mjs';

const VAPID_PUBLIC_KEY = 'BIA7ylzoPfZKUyU6dtY-qvZ1eRLXsITUPyegicd6puqLG9Gxncr8CiethDeAUw42yRM4uB_2Axo8PesvRjxThwk';
const SUBJECT = 'https://gepett0-0.github.io/FitPWA/';
const SLOTS = [10, 14, 18, 21];
const TZ_OFFSET_H = 3; // Türkiye: UTC+3, yaz saati uygulaması yok

const istanbul = (ms = Date.now()) => new Date(ms + TZ_OFFSET_H * 3600e3);
const dateKeyOf = (d) => d.toISOString().slice(0, 10);

// Hangi hatırlatma? Erken başladıysak saatini bekle; geç kaldıysak (en çok 60 dk) hemen gönder.
async function pickSlot() {
  const forced = process.env.SLOT && process.env.SLOT !== 'auto' ? Number(process.env.SLOT) : null;
  if (forced) return forced;
  const now = Date.now();
  const ist = istanbul(now);
  for (const h of SLOTS) {
    const targetMs = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), h) - TZ_OFFSET_H * 3600e3;
    const diff = targetMs - now;
    if (diff <= 75 * 60e3 && diff >= -60 * 60e3) {
      if (diff > 0) {
        console.log(`Saat ${h}:00 bekleniyor (${Math.round(diff / 60e3)} dk)`);
        await new Promise((r) => setTimeout(r, diff));
      }
      return h;
    }
  }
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

console.log(`Saat ${slot}:00 → gönderilen ${sent}, atlanan ${skipped}, geçersiz abonelik silinen ${removed}, hata ${failed}`);
if (failed && !sent) process.exit(1);
