<p align="center">
  <img src="assets/logo.png" alt="DarkStone Downloader" width="96" />
</p>

# DarkStone Downloader (Mobil)

**React Native + Expo (JavaScript)** ile geliştirilmiş, Android odaklı mobil indirici.

[English](./README.md) · **Türkçe**

## Ekran Görüntüleri

| Karşılama | İndir | Kuyruk |
| --- | --- | --- |
| ![Karşılama](screenshots/00-onboarding-1.png) | ![İndir](screenshots/01-home.png) | ![Kuyruk](screenshots/02-queue.png) |

| Kütüphane | Ayarlar | Hakkında |
| --- | --- | --- |
| ![Kütüphane](screenshots/03-library.png) | ![Ayarlar](screenshots/04-settings.png) | ![Hakkında](screenshots/05-about.png) |

## Kapsam

- Temel akış: bağlantı yapıştır -> bilgiyi getir -> biçim/kalite seç -> kuyruğa ekle/indir -> kütüphane
- Playlist seçimi desteği
- Yalnızca **Türkçe / İngilizce**
- Tek bir **koyu tema**

## Teknolojiler

- Expo (React Native, JS)
- Zustand
- Özel animasyonlu alt dock (navigasyon kütüphanesi yok)
- expo-file-system / expo-sharing / expo-clipboard

## Çalıştırma

Expo Go ile hızlı başlangıç (yalnızca arayüz; native yt-dlp burada yok):

```bash
cd Mobile
npm install
npm run android
```

## Native Android derlemesi (indirmeler için önerilir)

Uygulama, cihaz üzerinde gerçek `yt-dlp` + `ffmpeg` çalıştıran
[`youtubedl-android`](https://github.com/yausername/youtubedl-android) sarmalayıcısı olan yerel bir native modül
(`modules/darkstone-downloader`) içerir. Bu modül yalnızca native derlemede bulunur, Expo Go’da yoktur.

```bash
cd Mobile
npx expo prebuild -p android --clean
cd android
./gradlew assembleRelease
adb install -r app/build/outputs/apk/release/app-release.apk
```

Notlar:
- `ANDROID_HOME` / Android SDK ve JDK 17 gerekir.
- Release APK varsayılan olarak debug keystore ile imzalanır (yerel kurulumlar için yeterli).
- Expo Go’da uygulama herkese açık çıkarım API’lerine geri döner (best-effort; YouTube tarafından sıklıkla engellenir).

## Notlar

- Bu mobil sürüm Android odaklıdır.
- Native modül yoksa uygulama JS tabanlı bir metadata/akış çözücü (YouTube oEmbed + Piped API fallback) ve indirme için `expo-file-system` kullanır. Bazı kaynak/biçimler platform/API durumuna göre kullanılamayabilir.
- Dosyalar uygulama belge depolaması altında (`DarkStone/`) saklanır.
- Native derlemelerde indirme yerel Expo modülü üzerinden yt-dlp ile yapılır; ilerleme arayüzdeki kuyruğa aktarılır.
