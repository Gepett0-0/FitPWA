// Veri katmanı. Firebase ayarlıysa Firestore (çevrimdışı önbellekli), değilse yalnızca bu cihazda (localStorage).
// Uygulamanın geri kalanı sadece buradaki küçük API'yi kullanır.
import { firebaseConfig, FIREBASE_VERSION, isFirebaseConfigured } from './config.js';

export const INC = (n) => ({ __op: 'inc', n });
export const DEL = () => ({ __op: 'del' });

let impl = null;

export async function initDb() {
  if (impl) return impl;
  impl = isFirebaseConfigured() ? await firebaseImpl() : localImpl();
  return impl;
}

export const db = {
  get mode() { return impl.mode; },
  get uid() { return impl.uid; },
  get: (path) => impl.get(path),
  set: (path, data, merge = true) => impl.set(path, data, merge),
  del: (path) => impl.del(path),
  watch: (path, cb) => impl.watch(path, cb),
  list: (path, range) => impl.list(path, range),
  watchList: (path, range, cb) => impl.watchList(path, range, cb)
};

// ---------- Firestore ----------
async function firebaseImpl() {
  const CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
  const [{ initializeApp }, authMod, fs] = await Promise.all([
    import(`${CDN}/firebase-app.js`),
    import(`${CDN}/firebase-auth.js`),
    import(`${CDN}/firebase-firestore.js`)
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);
  let store;
  try {
    store = fs.initializeFirestore(app, {
      localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() })
    });
  } catch (e) {
    console.warn('Kalıcı önbellek açılamadı, bellek önbelleği kullanılıyor', e);
    store = fs.getFirestore(app);
  }

  await auth.authStateReady();
  if (!auth.currentUser) {
    try {
      await authMod.signInAnonymously(auth);
    } catch (e) {
      const err = new Error(navigator.onLine
        ? 'Firebase girişi başarısız. Firebase konsolunda "Anonim" girişin açık olduğundan emin ol.'
        : 'İlk açılışta internet bağlantısı gerekiyor.');
      err.cause = e;
      throw err;
    }
  }

  const conv = (v) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      if (v.__op === 'inc') return fs.increment(v.n);
      if (v.__op === 'del') return fs.deleteField();
      const o = {};
      for (const k of Object.keys(v)) o[k] = conv(v[k]);
      return o;
    }
    return v;
  };
  const ref = (path) => fs.doc(store, path);
  const q = (path, range) => {
    const col = fs.collection(store, path);
    if (!range) return col;
    const parts = [];
    if (range.from) parts.push(fs.where('date', '>=', range.from));
    if (range.to) parts.push(fs.where('date', '<=', range.to));
    return fs.query(col, ...parts);
  };
  const meta = (snap) => ({ pending: snap.metadata.hasPendingWrites, fromCache: snap.metadata.fromCache });

  return {
    mode: 'cloud',
    uid: auth.currentUser.uid,
    async get(path) {
      try {
        const s = await fs.getDoc(ref(path));
        return s.exists() ? s.data() : null;
      } catch (e) {
        try {
          const s = await fs.getDocFromCache(ref(path));
          return s.exists() ? s.data() : null;
        } catch {
          throw e;
        }
      }
    },
    set(path, data, merge) {
      // Çevrimdışıyken bu söz sunucuya ulaşana kadar bitmez; arayüz beklememeli.
      return fs.setDoc(ref(path), conv(data), { merge });
    },
    del(path) {
      return fs.deleteDoc(ref(path));
    },
    watch(path, cb) {
      return fs.onSnapshot(ref(path), { includeMetadataChanges: true },
        (s) => cb(s.exists() ? s.data() : null, meta(s)),
        (e) => console.error('watch', path, e));
    },
    async list(path, range) {
      const s = await fs.getDocs(q(path, range));
      return s.docs.map((d) => ({ id: d.id, ...d.data() }));
    },
    watchList(path, range, cb) {
      return fs.onSnapshot(q(path, range), { includeMetadataChanges: true },
        (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() })), meta(s)),
        (e) => console.error('watchList', path, e));
    }
  };
}

// ---------- Yalnızca bu cihaz (Firebase ayarlanmamışken) ----------
function localImpl() {
  const KEY = 'fitpwa:localdb';
  let data = {};
  try { data = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { data = {}; }
  const docWatchers = new Map();
  const listWatchers = new Set();
  const save = () => localStorage.setItem(KEY, JSON.stringify(data));
  const clone = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)));

  const apply = (target, patch, merge) => {
    const out = merge && target ? clone(target) : {};
    for (const [k, v] of Object.entries(patch)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        if (v.__op === 'inc') { out[k] = (Number(out[k]) || 0) + v.n; continue; }
        if (v.__op === 'del') { delete out[k]; continue; }
        out[k] = apply(merge && out[k] && typeof out[k] === 'object' ? out[k] : null, v, merge);
        continue;
      }
      out[k] = v;
    }
    return out;
  };
  const parentOf = (path) => path.split('/').slice(0, -1).join('/');
  const inRange = (d, range) => !range || ((!range.from || d.date >= range.from) && (!range.to || d.date <= range.to));
  const listNow = (path, range) => Object.keys(data)
    .filter((p) => parentOf(p) === path)
    .map((p) => ({ id: p.split('/').pop(), ...clone(data[p]) }))
    .filter((d) => inRange(d, range));
  const notify = (path) => {
    (docWatchers.get(path) || []).forEach((cb) => cb(clone(data[path]), { pending: false, fromCache: false }));
    const parent = parentOf(path);
    listWatchers.forEach((w) => { if (w.path === parent) w.cb(listNow(w.path, w.range), { pending: false, fromCache: false }); });
  };

  return {
    mode: 'local',
    uid: 'local-device',
    async get(path) { return clone(data[path]); },
    async set(path, patch, merge) { data[path] = apply(data[path], patch, merge); save(); notify(path); },
    async del(path) { delete data[path]; save(); notify(path); },
    watch(path, cb) {
      if (!docWatchers.has(path)) docWatchers.set(path, new Set());
      docWatchers.get(path).add(cb);
      queueMicrotask(() => cb(clone(data[path]), { pending: false, fromCache: false }));
      return () => docWatchers.get(path).delete(cb);
    },
    async list(path, range) { return listNow(path, range); },
    watchList(path, range, cb) {
      const w = { path, range, cb };
      listWatchers.add(w);
      queueMicrotask(() => cb(listNow(path, range), { pending: false, fromCache: false }));
      return () => listWatchers.delete(w);
    }
  };
}
