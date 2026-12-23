<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="Waystone İkonu" width="96" height="96" />
</p>

<h1 align="center">Waystone — Save Manager</h1>

<p align="center">
  <strong>Tauri v2, Rust ve React ile geliştirilmiş; hızlı, güvenli ve çoklu platform destekli PC oyun kayıt (save) yedekleme ve geri yükleme aracı.</strong>
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.tr.md"><strong>Türkçe</strong></a>
</p>

<p align="center">
  <a href="https://github.com/mesar-e/Waystone-Save-Manager/releases/latest">
    <img src="https://img.shields.io/github/v/release/mesar-e/Waystone-Save-Manager?style=flat-square&color=FF6B35" alt="Son Sürüm" />
  </a>
  <img src="https://img.shields.io/badge/Tauri-v2-24C8D8?style=flat-square" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/Backend-Rust-DEA584?style=flat-square" alt="Rust" />
  <img src="https://img.shields.io/badge/Platformlar-Windows%20%7C%20Linux%20%7C%20macOS-555?style=flat-square" alt="Çoklu Platform" />
</p>

---

## Ekran Görüntüleri

<p align="center">
  <img src="docs/screenshots/master-detail.jpg" alt="Waystone — Liste ve Detay Görünümü (Ember + Aurora)" width="100%" />
</p>

<p align="center">
  <img src="docs/screenshots/card-grid.jpg" alt="Waystone — Kart Izgarası Görünümü (Emerald + Magic Rings)" width="100%" />
</p>

---

## Özellikler

- **21.000+ Oyun Otomatik Algılama (Çevrimdışı Hazır):** Uygulama içine gömülü [Ludusavi / PCGamingWiki](https://github.com/mtkennerly/ludusavi-manifest) veritabanı sayesinde bilgisayarınızda gerçekten kayıt dosyası veya yedeği bulunan oyunları saniyeler içinde tespit eder. Ayarlar üzerinden tek tıkla güncelleyebilirsiniz.
- **Tam Manuel Kontrol:** Özel veya modlu oyunlar ekleyin, birden fazla kayıt klasörü ve işlem adı (`.exe`) tanımlayın; manifest güncellemelerinde özel ayarlarınız asla silinmez.
- **Profil Bazlı ZIP Yedekleri:** Farklı oynanışlarınızı (`Default`, `Modded`, `NG+` vb.) temiz ve düzenli arşivlerde saklayın:
  ```text
  <YedekKlasörü>/<OyunAdı>/<ProfilAdı>/<YYYY-AA-GG_SS-dd-ss>.zip
  ```
- **Önce Güvenlik Motoru (Rust):**
  - **Atomik Yazma:** Tüm ZIP arşivleri ve yapılandırma dosyaları önce `.tmp` olarak yazılıp atomik şekilde taşınır — iptal veya çökme durumunda bozuk yedek oluşmaz.
  - **SHA-256 Tekrar Algılama:** Son yedekten bu yana kayıt dosyaları değişmediyse gereksiz kopya oluşturmadan önce sizi uyarır.
  - **Çalışan Oyun ve Dosya Kilidi Koruması:** Oyun açıkken veya kayıt dosyaları kilitliyken yedekleme/geri yükleme işlemini engelleyerek dosya bozulmasını önler.
  - **Otomatik Geri Yükleme Öncesi Yedek (`pre-restore`):** Canlı geri yükleme yapmadan önce mevcut kayıtlarınızı otomatik olarak `_pre-restore.zip` şeklinde yedekler.
  - **1:1 Sandbox Test Geri Yüklemesi:** Canlı kayıt dosyalarınıza dokunmadan herhangi bir yedeği `<YedekKlasörü>/_SandboxRestore/<OyunAdı>/` klasörüne çıkarıp kontrol edebilirsiniz.
  - **Zip-Slip Koruması:** Çıkarılan her dosya diske yazılmadan önce hedef klasör sınırlarına karşı doğrulanır.
- **Otomatik Oyun Kapak Görselleri:** Özel kapaklar, yerel Steam kütüphane önbelleği ve Steam CDN üzerinden kapak görsellerini arka planda yükler.
- **Çift Görünüm ve Kişiselleştirme:**
  - **Liste (Master-Detail)** ve **Kart Izgarası (Card Grid)** görünümleri ile **Rahat** ve **Kompakt** satır yoğunluğu arasında anında geçiş yapın.
  - **Obsidian Koyu** ve **Porcelain Açık** temalar, vurgu rengi ön ayarları (varsayılan **Ember** `#FF6B35`) ve WCAG-AA kontrast garantili özel renk seçici.
  - **Vurgu Rengine Uyumlu Animasyonlu Arka Planlar:** **Aurora**, **Shape Grid**, **Particle Rays**, **Magic Rings** veya **Kapalı** seçenekleri — uygulama küçültüldüğünde veya tam ekran bir oyun açıldığında otomatik olarak duraklatılarak sıfır FPS kaybı sağlar.

---

## İndirme ve Kurulum

En güncel Windows sürümünü [**Releases**](https://github.com/mesar-e/Waystone-Save-Manager/releases/latest) sayfasından indirebilirsiniz:

- **`Waystone_1.0.0_x64-setup.exe`** — Standart Windows kurulum dosyası (Başlat Menüsü kısayolu ve kaldırıcı içerir).
- **`Waystone.exe`** — Kurulum gerektirmeyen taşınabilir (portable) sürüm (Windows 10/11 dahili WebView2 bileşenini kullanır).

---

## Kaynak Koddan Derleme

### Gereksinimler
- [Node.js](https://nodejs.org/) 20+
- [Rust](https://rustup.rs/) (stable toolchain)
- Platforma özgü Tauri v2 derleme araçları (Windows: Visual Studio C++ Build Tools; Linux: `webkit2gtk` + `libayatana-appindicator`; macOS: Xcode Command Line Tools)

### Komutlar
```bash
# Arayüz bağımlılıklarını yükle
npm install

# Masaüstü uygulamasını geliştirme modunda başlat
npm run tauri dev

# Tarayıcı önizleme modunu başlat (örnek verilerle)
npm run dev

# Rust ve arayüz testlerini çalıştır
cd src-tauri && cargo test && cd ..
npm run test -- --run

# Yayın sürümünü ve kurulum dosyalarını derle
npm run tauri build
```

---

## Yedek ve Yapılandırma Konumları

| Veri | Varsayılan Konum |
|---|---|
| **Yedekler** | `<Belgeler>\GameBackups\<Oyun>\<Profil>\<Tarih>.zip` *(Ayarlardan değiştirilebilir)* |
| **Sandbox Test Geri Yükleme** | `<YedekKlasörü>\_SandboxRestore\<Oyun>\` |
| **Uygulama Ayarları ve Kapak Önbelleği** | Windows: `%AppData%\SaveBackupManager\SaveBackupManagerTauri\config` <br/> Linux: `~/.config/SaveBackupManagerTauri` <br/> macOS: `~/Library/Application Support/com.SaveBackupManager.SaveBackupManagerTauri` |

> Bir oyunu kütüphaneden kaldırdığınızda yalnızca `games.json` listesinden silinir — diskteki `.zip` yedeklerinize **asla** dokunulmaz.

---

## Teşekkürler
- Oyun kayıt yolu veritabanı: [ludusavi-manifest](https://github.com/mtkennerly/ludusavi-manifest).
- Animasyonlu arka plan bileşenleri: [React Bits](https://reactbits.dev/).
