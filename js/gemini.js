// Gemini istekleri. API anahtarı yalnızca bu cihazda (localStorage) saklanır, buluta gönderilmez.
// Her sonuç önbelleğe yazılır (cihaz + bulut), aynı soru bir daha sorulmaz.
import { GEMINI_DEFAULTS } from './config.js';
import { db } from './db.js';

const LS_KEY = 'fitpwa:geminiKey';
const LS_MODELS = 'fitpwa:geminiModels';
const LS_CACHE = 'fitpwa:aiCache';

export const getApiKey = () => localStorage.getItem(LS_KEY) || '';
export const setApiKey = (k) => (k ? localStorage.setItem(LS_KEY, k.trim()) : localStorage.removeItem(LS_KEY));

export function getModels() {
  try {
    return { ...GEMINI_DEFAULTS, ...JSON.parse(localStorage.getItem(LS_MODELS) || '{}') };
  } catch {
    return { ...GEMINI_DEFAULTS };
  }
}
export function setModels(m) {
  localStorage.setItem(LS_MODELS, JSON.stringify({ vision: m.vision, text: m.text }));
}

// ---------- Önbellek ----------
let accountKey = null;
export function setCacheAccount(key) { accountKey = key; }

function localCache() {
  try { return JSON.parse(localStorage.getItem(LS_CACHE) || '{}'); } catch { return {}; }
}

async function cacheGet(hash) {
  const mem = localCache()[hash];
  if (mem) return mem;
  if (!accountKey) return null;
  try {
    const doc = await db.get(`accounts/${accountKey}/aiCache/${hash}`);
    if (doc?.result) {
      cachePutLocal(hash, doc.result);
      return doc.result;
    }
  } catch { /* çevrimdışı */ }
  return null;
}

function cachePutLocal(hash, result) {
  const c = localCache();
  c[hash] = result;
  const keys = Object.keys(c);
  if (keys.length > 300) delete c[keys[0]];
  localStorage.setItem(LS_CACHE, JSON.stringify(c));
}

function cachePut(hash, kind, result) {
  cachePutLocal(hash, result);
  if (accountKey) {
    db.set(`accounts/${accountKey}/aiCache/${hash}`, { kind, result, at: Date.now() }, false).catch(console.error);
  }
}

export async function hashString(s) {
  if (globalThis.crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return Array.from(new Uint8Array(buf)).slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Güvenli olmayan bağlamda (http) yedek: FNV-1a
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619);
    h2 = Math.imul(h2 ^ s.charCodeAt(i), 2246822519);
  }
  return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16) + s.length.toString(16);
}

export const normalizeText = (s) => String(s).toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim();

// ---------- İstek ----------
export class GeminiError extends Error {}

async function call(model, parts, schema) {
  const key = getApiKey();
  if (!key) throw new GeminiError('Önce Ayarlar\'dan Gemini API anahtarını gir.');
  if (!navigator.onLine) throw new GeminiError('İnternet bağlantısı yok. Bağlanınca tekrar dene.');
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: schema }
    })
  });
  if (!res.ok) {
    let msg = '';
    try { msg = (await res.json())?.error?.message || ''; } catch { /* yok */ }
    const err = new GeminiError(msg || `Gemini hatası (${res.status})`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  try {
    return JSON.parse(text);
  } catch {
    throw new GeminiError('Gemini anlaşılır bir sonuç döndürmedi, tekrar dene.');
  }
}

// Kota dolarsa (429) veya model yoksa (404) sıradaki modeli dener.
async function callWithFallback(primary, parts, schema) {
  const chain = [primary, ...getModels().fallbacks.filter((m) => m !== primary)];
  let lastErr;
  for (const model of chain) {
    try {
      return await call(model, parts, schema);
    } catch (e) {
      lastErr = e;
      if (e.status === 429 || e.status === 404 || e.status === 503) continue;
      if (e.status === 400 && /api key/i.test(e.message)) throw new GeminiError('API anahtarı geçersiz. Ayarlar\'dan kontrol et.');
      if (e.status === 403) throw new GeminiError('API anahtarının bu modele izni yok. Ayarlar\'dan kontrol et.');
      throw e;
    }
  }
  if (lastErr?.status === 429) throw new GeminiError('Gemini günlük ücretsiz kotası doldu. Hızlı listeden veya elle ekleyebilirsin; kota gece sıfırlanır.');
  throw lastErr;
}

const FOOD_SCHEMA = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          portion: { type: 'STRING' },
          kcal: { type: 'NUMBER' },
          protein: { type: 'NUMBER' },
          carbs: { type: 'NUMBER' },
          fat: { type: 'NUMBER' }
        },
        required: ['name', 'portion', 'kcal', 'protein', 'carbs', 'fat']
      }
    },
    note: { type: 'STRING' }
  },
  required: ['items']
};

const FOOD_RULES = `Sen bir diyetisyensin. Türk mutfağını iyi bilirsin.
Her yiyeceği ayrı bir kalem olarak ver. Yiyecek adlarını Türkçe yaz.
"portion" alanına tahmini miktarı yaz (ör. "1 kase (250 g)").
kcal tam sayı, protein/carbs/fat gram cinsinden (en fazla 1 ondalık).
Emin olmadığın yerde ortalama ev porsiyonunu varsay. Yiyecek yoksa items boş dizi olsun ve note alanında nedenini yaz.`;

// Fotoğraftan yemek tanıma. imageB64: küçültülmüş JPEG (base64, önek yok)
export async function analyzeFoodPhoto(imageB64, hint = '') {
  const hash = 'img-' + await hashString(imageB64 + '|' + normalizeText(hint));
  const cached = await cacheGet(hash);
  if (cached) return { ...cached, cached: true };
  const parts = [
    { inlineData: { mimeType: 'image/jpeg', data: imageB64 } },
    { text: `${FOOD_RULES}\nFotoğraftaki yemekleri tanı ve besin değerlerini tahmin et.${hint ? `\nKullanıcının notu: ${hint}` : ''}` }
  ];
  const result = await callWithFallback(getModels().vision, parts, FOOD_SCHEMA);
  cachePut(hash, 'photo', result);
  return result;
}

// Metinden yemek: "2 yumurta, 1 dilim ekmek, çay"
export async function analyzeFoodText(text) {
  const hash = 'food-' + await hashString(normalizeText(text));
  const cached = await cacheGet(hash);
  if (cached) return { ...cached, cached: true };
  const result = await callWithFallback(getModels().text, [{ text: `${FOOD_RULES}\nKullanıcının yediği: ${text}` }], FOOD_SCHEMA);
  cachePut(hash, 'food', result);
  return result;
}

const EX_SCHEMA = {
  type: 'OBJECT',
  properties: {
    name: { type: 'STRING' },
    minutes: { type: 'NUMBER' },
    met: { type: 'NUMBER' },
    note: { type: 'STRING' }
  },
  required: ['name', 'minutes', 'met']
};

// Cihazın anlayamadığı egzersiz metinleri için. Gemini sadece aktiviteyi, süreyi ve MET'i söyler;
// kalori kişinin kilosuyla cihazda hesaplanır. Böylece kilo değişse de önbellek geçerli kalır.
export async function analyzeExercise(text) {
  const hash = 'ex-' + await hashString(normalizeText(text));
  const cached = await cacheGet(hash);
  if (cached) return { ...cached, cached: true };
  const prompt = `Kullanıcının yaptığı fiziksel aktiviteyi Türkçe adlandır, süresini dakika olarak tahmin et
(metinde yoksa makul bir süre varsay ve note alanında belirt) ve Compendium of Physical Activities'e göre MET değerini ver.
Metin: ${text}`;
  const result = await callWithFallback(getModels().text, [{ text: prompt }], EX_SCHEMA);
  cachePut(hash, 'exercise', result);
  return result;
}

// Anahtarı denemek için çok küçük bir istek.
export async function testKey() {
  const r = await callWithFallback(getModels().text, [{ text: 'Sadece {"ok":true} döndür.' }], {
    type: 'OBJECT', properties: { ok: { type: 'BOOLEAN' } }, required: ['ok']
  });
  return Boolean(r?.ok);
}

// Fotoğrafı küçült: daha az veri, daha az kota, daha hızlı.
export async function resizeImage(file, maxSide = 768, quality = 0.8) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Fotoğraf açılamadı.'));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    return { dataUrl, b64: dataUrl.split(',')[1] };
  } finally {
    URL.revokeObjectURL(url);
  }
}
