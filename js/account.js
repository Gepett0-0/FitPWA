// İsim-soyisim ile giriş. Büyük/küçük harf, Türkçe karakter ve fazla boşluk farkları aynı hesaba gider.
import { db } from './db.js';

const LS_ACCOUNT = 'fitpwa:account';

export function nameKey(fullName) {
  return String(fullName || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u')
    .replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function prettyName(fullName) {
  return String(fullName || '').trim().replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1).toLocaleLowerCase('tr-TR'))
    .join(' ');
}

export function validateName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return 'Lütfen adını ve soyadını birlikte yaz.';
  if (nameKey(fullName).length < 4) return 'İsim çok kısa görünüyor.';
  return null;
}

export const accountPath = (key) => `accounts/${key}`;

export function savedAccountKey() {
  return localStorage.getItem(LS_ACCOUNT);
}

export function forgetAccount() {
  localStorage.removeItem(LS_ACCOUNT);
}

// Kayıtlı hesabı sessizce geri yükler. Bu cihaz listede yoksa ekler.
export async function restoreAccount() {
  const key = savedAccountKey();
  if (!key) return null;
  let acc = null;
  try { acc = await db.get(accountPath(key)); } catch (e) { console.warn(e); }
  if (!acc) {
    // Çevrimdışı ve önbellek boşsa: yine de anahtarı kullanarak devam et.
    return { key, displayName: localStorage.getItem('fitpwa:displayName') || '', profile: null, offlineGuess: true };
  }
  if (!acc.devices || !acc.devices[db.uid]) {
    db.set(accountPath(key), { devices: { [db.uid]: true } }).catch(console.error);
  }
  return acc;
}

// Adım 1: isme bak. { status: 'new' | 'mine' | 'exists', account }
export async function lookupName(fullName) {
  const key = nameKey(fullName);
  const acc = await db.get(accountPath(key));
  if (!acc) return { status: 'new', key };
  if (acc.devices && acc.devices[db.uid]) return { status: 'mine', key, account: acc };
  return { status: 'exists', key, account: acc };
}

export async function createAccount(fullName) {
  const key = nameKey(fullName);
  const displayName = prettyName(fullName);
  const acc = { key, displayName, createdAt: Date.now(), devices: { [db.uid]: true } };
  await db.set(accountPath(key), acc, false);
  remember(key, displayName);
  return acc;
}

export async function claimAccount(account) {
  await db.set(accountPath(account.key), { devices: { [db.uid]: true } });
  remember(account.key, account.displayName);
  return account;
}

export function remember(key, displayName) {
  localStorage.setItem(LS_ACCOUNT, key);
  if (displayName) localStorage.setItem('fitpwa:displayName', displayName);
}
