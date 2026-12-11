# Fit Günlüğüm: Kurulum Rehberi

Hepsi ücretsiz. Toplam süre yaklaşık 20 dakika. Adımları sırayla yap.

| Ne | Nerede | Neden |
|---|---|---|
| Uygulama dosyaları | GitHub Pages | iPhone'un açacağı HTTPS adresi |
| Veriler (öğün, su, spor, kilo) | Firebase Firestore (Spark, ücretsiz) | Bulut yedeği, telefon değişse de kaybolmaz, bilgisayardan izleme |
| Yemek tanıma | Gemini API (ücretsiz katman) | Fotoğraftan ve metinden kalori tahmini |

---

## Adım 1: GitHub'a yükle (GitHub Desktop ile)

1. https://github.com adresinde hesabın yoksa aç.
2. **GitHub Desktop**'ı aç: **File → Add local repository**.
3. `C:\Users\MSI\Documents\Codex\FitPWA` klasörünü seç. "Bu bir depo değil" uyarısı gelirse **create a repository** bağlantısına tıkla ve **Create repository** de.
4. Sol altta özet olarak `ilk sürüm` yaz, **Commit to main** de.
5. Üstte **Publish repository** de. **Keep this code private** kutusunun **işaretini kaldır** (ücretsiz GitHub Pages için depo herkese açık olmalı), sonra **Publish** de.
   > Depoda gizli bir şey yok: Gemini anahtarın sadece telefonda durur. Firebase ayarları ise zaten herkese açık olacak şekilde tasarlanmıştır.
6. Tarayıcıda depoyu aç: **Settings → Pages**. **Source: Deploy from a branch**, **Branch: main / (root)** seç ve **Save** de.
7. 1-2 dakika sonra adresin hazır olur: `https://KULLANICI_ADIN.github.io/FitPWA/`

## Adım 2: Firebase (bulut yedeği)

1. https://console.firebase.google.com: **Proje oluştur**. Ad olarak `fit-gunlugum` yazabilirsin. Google Analytics'i **kapat**.
2. Sol menü **Derleme (Build) → Authentication → Başlayın**. **Sign-in method** sekmesinde **Anonim (Anonymous)** satırını aç ve **Kaydet** de.
   - Aynı sayfada **Settings → Authorized domains → Add domain** ile `KULLANICI_ADIN.github.io` alan adını ekle.
3. Sol menü **Firestore Database → Veritabanı oluştur**. Konum olarak **eur3 (Europe)** seç, **Production mode** ile başlat.
4. Firestore'da **Rules (Kurallar)** sekmesini aç. İçindekileri sil, projedeki `firestore.rules` dosyasının tamamını yapıştır ve **Publish (Yayınla)** de.
5. Sol üstteki ⚙️ **Proje ayarları → Genel**. En altta **Uygulamalarınız** bölümünde **</>** (Web) simgesine tıkla. Takma ad olarak `Fit Günlüğüm` yaz. **Hosting kutusunu işaretleme**. **Uygulamayı kaydet** de.
6. Ekranda çıkan `firebaseConfig` değerlerini `js/config.js` dosyasındaki ilgili yerlere yapıştır:
   ```js
   export const firebaseConfig = {
     apiKey: 'AIza...',
     authDomain: 'fit-gunlugum.firebaseapp.com',
     projectId: 'fit-gunlugum',
     storageBucket: 'fit-gunlugum.firebasestorage.app',
     messagingSenderId: '123...',
     appId: '1:123...:web:abc...'
   };
   ```
7. GitHub Desktop'ta **Commit** ve ardından **Push origin** de. 1-2 dakika sonra site güncellenir.

> Bu adımı yapmadan da uygulama çalışır. Ancak o durumda veriler yalnızca o telefonda kalır ve panel onları göremez (uygulamada sarı bir uyarı görünür).

## Adım 3: Gemini API anahtarı

1. https://aistudio.google.com/apikey: **Create API key** (Google hesabınla).
2. Anahtarı kopyala. Uygulamada **⚙️ Ayarlar → Gemini** alanına yapıştır ve **Kaydet ve dene** de. "✓ Çalışıyor" görmelisin.
3. Anahtar yalnızca o telefonda saklanır, buluta veya GitHub'a gitmez. Kimseyle paylaşma.

**Kota nasıl korunuyor?**
- Aynı fotoğraf ve aynı metin bir daha sorulmaz. Sonuçlar hem telefonda hem bulutta saklanır.
- Yürüyüş, koşu, bisiklet ve adım gibi egzersizler ile spor programı **telefonda** hesaplanır. Bunlar Gemini'ye hiç gitmez.
- **⭐ Liste** sekmesindeki hazır yiyecekler ve daha önce yediklerin kota harcamaz.
- Kota dolarsa uygulama otomatik olarak daha hafif modele geçer. Hepsi dolarsa sana haber verir. Kota her gece sıfırlanır.

## Adım 4: iPhone'a kurulum

1. iPhone'da **Safari** ile `https://KULLANICI_ADIN.github.io/FitPWA/` adresini aç. Chrome'da değil, Safari'de açmalısın.
2. Alttaki **Paylaş** düğmesine (kare ve yukarı ok) dokun, **Ana Ekrana Ekle** seç ve **Ekle** de.
3. Ana ekrandaki **Fit Günlüğüm** simgesinden aç. Uygulama tam ekran açılır.
4. **Adını ve soyadını** yaz, ardından profil bilgilerini doldur. Bunu sadece bir kez yaparsın.
5. İlk fotoğrafta iPhone kamera izni sorar. **İzin Ver** de.

**Telefon değişirse:** Yeni telefonda 1. ve 2. adımları tekrarla, sonra **aynı adı ve soyadı** yaz. Büyük/küçük harf veya Türkçe karakter farkı önemli değil. Uygulama "Bu isimle bir hesap var, senin mi?" diye sorar. **Evet, benim** dersen tüm verilerin geri gelir.

## Adım 5: Bilgisayardan izleme

Tarayıcıda `https://KULLANICI_ADIN.github.io/FitPWA/dashboard.html` adresini aç ve telefondaki kişinin adını ve soyadını yaz.
- Panel **canlıdır**: telefonda bir şey eklenince birkaç saniyede görünür.
- Panel **salt okunurdur**: hiçbir şeyi değiştiremez ve hesaba cihaz olarak eklenmez.

## Adım 6: Hatırlatma bildirimleri

Saatler: 10:00 kahvaltı, 14:05 öğle yemeği, 18:05 egzersiz, 21:00 günün özeti. 12:05, 16:05 ve 20:05: su o saate göre geride kaldıysa su hatırlatması (yeterince içildiyse gönderilmez). Saatleri değiştirmek için `.github/workflows/hatirlatma.yml` ve `tools/notify/send.mjs` birlikte düzenlenir.

Bildirimleri GitHub Actions gönderir (herkese açık depoda ücretsiz). Bunun için iki gizli anahtarı GitHub'a bir kez eklemen gerekir:

1. **Firebase anahtarı:** Firebase konsolu → **Ayarlar › Proje ayarları → Hizmet hesapları → Yeni özel anahtar oluştur**. Bir `.json` dosyası iner.
2. GitHub'da depo → **Settings → Secrets and variables → Actions → New repository secret**:
   - Ad: `FIREBASE_SERVICE_ACCOUNT` → Değer: indirilen `.json` dosyasının **tüm içeriği** (Not Defteri ile aç, kopyala).
   - Ad: `VAPID_PRIVATE_KEY` → Değer: `C:\Users\MSI\Documents\Codex\VAPID_PRIVATE_KEY.txt` dosyasının içeriği.
3. İki dosyayı da bilgisayardan **sil**. Asla depoya koyma.
4. Telefonda uygulamayı **ana ekrandan** aç → **🔔 Hatırlatmaları aç** (Bugün ekranında veya ⚙️ Ayarlar'da) → **İzin ver**. (iOS 16.4 veya üstü gerekir.)
5. Deneme: GitHub'da depo → **Actions → Hatırlatma bildirimleri → Run workflow** → bir saat seç → **Run workflow**. Telefona bildirim gelmeli.

> GitHub zamanlamaları birkaç dakika gecikebilir. GitHub, depoda 60 gün hareket olmazsa zamanlamayı durdurur; bunu önlemek için iş akışı her ayın 1'inde kendini yeniler. Yine de bir gün durmuş görürsen Actions sekmesinde çıkan **Enable workflow** düğmesine basman yeterli.

## Adım 7: Adım sayar (iPhone Kestirmeler)

Web uygulamaları iPhone'un Sağlık verisini okuyamaz. Bu yüzden adımları iPhone'un **Kestirmeler** (Shortcuts) uygulaması gönderir. Kurulum bir kez, annenin telefonunda yapılır.

**A) Firebase kuralları:** `firestore.rules` dosyasının tamamını Firebase konsolu → Firestore → **Kurallar** sekmesine yapıştır → **Yayınla**.

**B) Uygulamada bağla:** ⚙️ Ayarlar → **👣 Adım sayar** → **Adım sayarı bağla**. Sonra **Kestirme kurulum bilgileri** bölümünü aç. Buradaki **Adres** ve **İstek gövdesi** birazdan kopyalanacak.

**C) Kestirmeyi oluştur:** Kestirmeler → **+** → adı tam olarak **Fit Adım** olsun. Sırasıyla şu eylemleri ekle:
1. **Sağlık Örneklerini Bul**: Tür **Adımlar**, filtre **Başlangıç Tarihi → bugün**.
2. **İstatistikleri Hesapla**: **Toplam**, girdi olarak önceki adımın sonucu.
3. **Sayıyı Yuvarla**.
4. **Tarihi Biçimle**: **Geçerli Tarih**, biçim **Özel** → `yyyy-MM-dd`.
5. **Tarihi Biçimle** (ikinci kez): **Geçerli Tarih**, biçim **Özel** → `HH:mm`.
6. **Metin**: uygulamadaki **İstek gövdesi**ni yapıştır. İçinde üç yer var:
   - `TARIH` yazısını sil, yerine 4. adımın sonucunu koy.
   - `SAAT` yazısını sil, yerine 5. adımın sonucunu koy.
   - `ADIM` yazısını sil, yerine 3. adımın (yuvarlanmış sayı) sonucunu koy.
   Tırnak işaretlerine dokunma.
7. **URL'nin İçeriğini Al**:
   - URL: uygulamadaki **Adres**'i yapıştır, içindeki `TARIH` yerine 4. adımın sonucunu koy.
   - **Göster**'e dokun. Yöntem **PATCH**, Başlıklar: `Content-Type` = `application/json`, İstek Gövdesi **Dosya** → 6. adımdaki **Metin**.

Kestirmeyi bir kez ▶︎ ile çalıştır. Sağlık izni sorarsa **İzin Ver** de. Uygulamada Spor ekranında adımlar görünmeli.

**D) Otomatik çalışsın:** Kestirmeler → **Otomasyon** → **+** → aramanın altındaki **Otomasyon** düğmesi → **Uygulama**. Sık açılan uygulamaları seç (WhatsApp, Telefon, Kamera, varsa Fit Günlüğüm), **Açıldığında**, **Bildir** kapalı. Eylem olarak **Kestirmeyi Çalıştır → Fit Adım**. Saatli otomasyon kullanma: telefon o anda kilitliyse Sağlık verisi okunamaz ve çalıştırma boş geçer.

> Her çalıştırma günün o ana kadarki toplamını yazar. Günün son sayısı, gece yarısından önce o uygulamaların son açıldığı andaki sayıdır. Uygulamada Spor ekranındaki **🔄 Güncelle** düğmesi kestirmeyi o an çalıştırır.

---

## Geliştirirken telefonda test

iPhone'da kamera ve çevrimdışı çalışma için **HTTPS** gerekir. İki yol var:

**A) En kolayı: GitHub Pages üzerinden.** Değişikliği GitHub Desktop'ta commit edip push et. 1-2 dakika sonra telefonda uygulamayı tamamen kapatıp yeniden aç. Bazen iki kez açmak gerekir, çünkü yeni sürüm arka planda iner.
> Uygulama dosyalarını değiştirdiğinde `sw.js` içindeki `VERSION` değerini artır (ör. `fit-v2`). Böylece telefonlar eski önbelleği bırakır.

**B) Anında deneme: bilgisayardan geçici HTTPS adresi.**
1. Cloudflare tünel aracını bir kez kur:
   ```powershell
   winget install --id Cloudflare.cloudflared
   ```
2. Proje klasöründe yerel sunucuyu başlat:
   ```powershell
   npx http-server C:\Users\MSI\Documents\Codex\FitPWA -p 5500 -c-1
   ```
3. İkinci bir PowerShell penceresinde tüneli aç:
   ```powershell
   cloudflared tunnel --url http://localhost:5500
   ```
4. Ekrana `https://....trycloudflare.com` gibi bir adres gelir. Bunu iPhone Safari'de aç.
   - Firebase kullanıyorsan bu alan adını da Firebase **Authorized domains** listesine ekle.
   - Adres her seferinde değişir. Sadece test içindir.

Bilgisayarda hızlıca bakmak için `http://localhost:5500` yeterlidir. localhost güvenli sayıldığı için her şey çalışır.

---

## Bilmen gerekenler

- **Giriş güvenliği:** Şifre olmadığı için adını ve soyadını bilen biri, uygulamayı kendi telefonuna kurup bu hesaba girebilir. Tek kişilik kullanım için kabul edilebilir bir kolaylık. İleride istenirse 4 haneli bir PIN eklenebilir.
- **Ücretsiz Firebase limitleri:** Günde 50.000 okuma ve 20.000 yazma. Tek kişilik kullanım bunun çok altında kalır.
- **Kalori hesapları tahmindir.** Fotoğraftan gelen değerleri kaydetmeden önce düzenleyebilirsin. Egzersizlerde "net" kalori kullanılır, yani dinlenirken zaten yakacağın kalori çıkarılır. Böylece günlük hedefle çift sayım olmaz.
- **Verileri indirmek:** Ayarlar → **Verilerimi indir (JSON)**.
