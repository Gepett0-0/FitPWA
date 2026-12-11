# Fit Günlüğüm (FitPWA)

iPhone'a ana ekrandan eklenen diyet ve fitness web uygulaması (PWA), artı bilgisayardan salt okunur izleme paneli. Tek kullanıcı için yapıldı. Kurulum adımları `docs/KURULUM.md` dosyasında.

## Yapı
- `index.html` + `js/app.js`: telefon uygulaması. `dashboard.html` + `js/dashboard.js`: canlı izleme paneli, hiçbir şeyi değiştiremez.
- `js/db.js`, `js/account.js`: Firestore'a kayıt. Giriş şifresiz: ad + soyad normalize edilip hesap anahtarı olur (Türkçe karakter, büyük/küçük harf ve boşluk farkı aynı hesaba gider). Arka planda Firebase anonim giriş.
- `js/calc.js`: BMR (Mifflin-St Jeor), TDEE, kalori hedefi, su (kilo × 33 ml + aktivite), makrolar, MET ile egzersiz, adımdan km ve kalori. Egzersiz kalorisi **net** hesaplanıyor (dinlenme kalorisi düşülüyor).
- `js/gemini.js`: yemek fotoğrafı ve yazılı yemek için Gemini. Model listesi `js/config.js` içinde, kota dolunca sıradakine geçiyor. Anahtar sadece telefonda saklanıyor.
- `js/foods.js`: hazır Türk yiyecekleri listesi (kota harcamaz).
- `js/exercise.js`: egzersiz programı. Her harekette set, tekrar, ağırlık ve gün seçimi (boşsa her gün). Gün dağılımını uygulama kendi belirlemiyor.
- `js/push.js` + `sw.js`: bildirim aboneliği ve service worker. `sw.js` uygulama her öne geldiğinde yeni sürüme bakıp sessizce yenileniyor.
- `firestore.rules`: güvenlik kuralları. Değişince Firebase konsolunda elle yayınlanması gerekiyor.

## Barındırma ve servisler
- GitHub Pages (herkese açık depo): https://gepett0-0.github.io/FitPWA/ ve `/dashboard.html`.
- Firebase projesi `fit-gunlugum-e9322`, Spark (ücretsiz) plan, Firestore, anonim giriş.
- GitHub Secrets: `FIREBASE_SERVICE_ACCOUNT` (base64 JSON da kabul ediliyor), `VAPID_PRIVATE_KEY`. Bu dosyalar asla depoya girmemeli (`.gitignore` ayarlı).

## Hatırlatma bildirimleri
- `.github/workflows/hatirlatma.yml` + `tools/notify/send.mjs`, `messages.mjs`. Türkiye saatiyle 10:00 kahvaltı, 12:05 su, 14:05 öğle, 16:05 su, 18:05 egzersiz, 20:05 su, 21:00 günün özeti.
- Cron ~25 dk erken başlıyor, betik tam saati bekliyor; 90 dk'dan fazla gecikirse atlıyor. Cron satırları değişirse `send.mjs` içindeki `SLOTS` da değişmeli.
- Su bildirimleri sadece su geride kaldıysa gidiyor (gün 08:00–21:00 kabul edilip hedef eşit dağıtılıyor).
- Her ayın 1'inde `canli-tut` işi zamanlamayı yeniden etkinleştiriyor (GitHub'ın 60 gün kuralına karşı).
- Apple push servisi `Topic` gibi ek başlıkları reddetti (400); o başlık kaldırıldı.

## Adım sayar
- iPhone Kestirmeler'deki "Fit Adım" kestirmesi Sağlık'tan günün toplam adımını alıp Firestore REST ile o günün kaydına PATCH ediyor (üzerine yazar, toplamaz). Otomasyon saate değil, sık açılan uygulamaların açılmasına bağlı. Saatli otomasyonlar telefon kilitliyken Sağlık verisini okuyamadığı için kaldırıldı.
- Spor ekranındaki eski "egzersiz yaz, Gemini hesaplasın" bölümü kaldırıldı, yerini adım kartı aldı. Eski egzersiz kayıtları "Diğer egzersizler" olarak görünmeye devam ediyor.
- Adım kalorisi 4,5 km/sa yürüyüş üzerinden, adım boyu boydan hesaplanıyor.

## Çalışma şekli
- Değişiklikleri kullanıcı kendisi GitHub Desktop ile `main` dalına commit ve push ediyor.
- Uygulama dosyası değişince `sw.js` içindeki `VERSION` artırılmalı (şu an `fit-v6`).
- Test, gerçek veritabanını kirletmemek için bulutsuz (yalnızca o tarayıcıda) bir kopyada yapılıyor.

## Açık konular
- Aylık `canli-tut` işi ilk kez 1 Ocak'ta çalışacak, Actions sayfasından kontrol edilmeli.
- Kapsam dışı bırakılanlar: sık yiyecekler listesinden silme, kilo geçmişinden gün silme, PIN, otomatik yedek.
