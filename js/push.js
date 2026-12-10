// Bildirim izni ve abonelik. Abonelik bulutta accounts/{hesap}/push/{id} altına yazılır;
// GitHub Actions'taki gönderici oradan okuyup belirli saatlerde bildirim yollar.
import { VAPID_PUBLIC_KEY } from './config.js';
import { db } from './db.js';
import { hashString } from './gemini.js';

export function isStandalone() {
  return Boolean(window.navigator.standalone) || window.matchMedia('(display-mode: standalone)').matches;
}

export function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

// 'on' | 'off' | 'denied' | 'needs-install' | 'unsupported' | 'no-cloud'
export async function pushState() {
  if (db.mode !== 'cloud') return 'no-cloud';
  if (isIOS() && !isStandalone()) return 'needs-install';
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

function keyBytes(b64u) {
  const pad = '='.repeat((4 - (b64u.length % 4)) % 4);
  const raw = atob((b64u + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const subId = (endpoint) => hashString(endpoint);

// Mutlaka bir dokunuşun içinden çağrılmalı (iPhone başka türlü izin sormaz).
export async function enablePush(accountKey) {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied'
    ? 'Bildirim izni reddedildi. iPhone Ayarlar → Bildirimler → Fit Günlüğüm bölümünden açabilirsin.'
    : 'Bildirim izni verilmedi.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) });
  }
  const json = sub.toJSON();
  const id = await subId(json.endpoint);
  await db.set(`accounts/${accountKey}/push/${id}`, {
    endpoint: json.endpoint,
    keys: json.keys,
    createdAt: Date.now(),
    device: navigator.userAgent.slice(0, 120)
  }, false);
  return true;
}

export async function disablePush(accountKey) {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  const id = await subId(sub.endpoint);
  await sub.unsubscribe().catch(() => {});
  await db.del(`accounts/${accountKey}/push/${id}`).catch(console.error);
}

// Abonelik tarayıcı tarafında yenilenmişse buluttaki kaydı güncel tut.
export async function refreshPush(accountKey) {
  try {
    if ((await pushState()) !== 'on') return;
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    const json = sub.toJSON();
    const id = await subId(json.endpoint);
    db.set(`accounts/${accountKey}/push/${id}`, { endpoint: json.endpoint, keys: json.keys, seenAt: Date.now() }).catch(console.error);
  } catch (e) {
    console.warn('push refresh', e);
  }
}
