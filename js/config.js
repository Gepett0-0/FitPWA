// Firebase proje ayarların. Firebase konsolundan kopyalayıp buraya yapıştır (docs/KURULUM.md, Adım 2).
// Bu bilgiler gizli değildir; güvenliği firestore.rules sağlar.
// apiKey "BURAYA" ile başladığı sürece uygulama "yalnızca bu cihaz" modunda çalışır.
export const firebaseConfig = {
  apiKey: 'AIzaSyArW7N08JW9gCRrDyrcO_h7BAszxlaNAUY',
  authDomain: 'fit-gunlugum-e9322.firebaseapp.com',
  projectId: 'fit-gunlugum-e9322',
  storageBucket: 'fit-gunlugum-e9322.firebasestorage.app',
  messagingSenderId: '199132861851',
  appId: '1:199132861851:web:d9c8b1b7fbbefd87c27d3e'
};

export const FIREBASE_VERSION = '13.5.0';

// Gemini modelleri (Aralık 2026 itibarıyla güncel, kararlı sürümler).
// Kota dolarsa veya model bulunamazsa sıradaki modele geçilir. Ayarlar ekranından değiştirilebilir.
export const GEMINI_DEFAULTS = {
  vision: 'gemini-3.6-flash',
  text: 'gemini-3.5-flash-lite',
  fallbacks: ['gemini-3.5-flash-lite', 'gemini-3-flash-preview', 'gemini-3.1-flash-lite']
};

// Bildirim (Web Push) genel anahtarı. Gizli eşi yalnızca GitHub Secrets'ta (VAPID_PRIVATE_KEY) durur.
export const VAPID_PUBLIC_KEY = 'BIA7ylzoPfZKUyU6dtY-qvZ1eRLXsITUPyegicd6puqLG9Gxncr8CiethDeAUw42yRM4uB_2Axo8PesvRjxThwk';

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey) && !firebaseConfig.apiKey.startsWith('BURAYA') && Boolean(firebaseConfig.projectId);
}
