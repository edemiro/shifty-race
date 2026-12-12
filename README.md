# Shifty Race 🏁

İstanbul'un 39 ilçesinde geçen 3D sokak yarışı oyunu. iPhone'a uygulama (PWA) olarak kurulur, tam ekran ve internetsiz çalışır.

## İçinde neler var

- **39 ilçe:** Avrupa yakasında 25, Anadolu yakasında 14 ilçe var. Her birinin kendi pisti, teması ve simge yapısı var. Örnekler: Boğaz Köprüsü, Galata Kulesi, Kız Kulesi, Bozdoğan Kemeri, Şile Feneri, Tuzla tersaneleri, Çamlıca Kulesi, Rumeli Hisarı, havalimanı kulesi.
- **Gündüz / gün batımı / gece:** Gece pencereler yanıyor, sokak lambaları yola ışık düşürüyor, farlar açılıyor.
- **13 araç:** Togg T10X, Togg T10F, Toyota Corolla, Toyota C-HR, Renault Clio, Renault Megane, Hyundai i20, Tucson, IONIQ 5, IONIQ 6, Apex GT, ve pembe-peri desenli **Fairy GT** ile lavanta-hilal desenli **Luna R**.
- **Garaj:** Boya, jant rengi ve livery seçimi. Motor, turbo, lastik, süspansiyon, nitro ve ağırlık için 5'er kademe geliştirme var. Parçayı almadan önce kazancı yeşil olarak görürsün.
- **Yarış:** 5 rakip, 2 tur, nitro, mini harita ve 3 kamera açısı (Chase / Far / Bumper). Kamera yakınlaşma yapmaz.
- **Kontroller:** Dokunmatik butonlar ya da telefonu eğerek direksiyon. Bilgisayarda klavyeyle de oynanır: ok tuşları ve nitro için Space.

## Telefona kurmak

Oyun bir web sunucusunda yayında olmalı. Sonra iPhone'da:

1. Linki **Safari**'de aç.
2. **Paylaş** → **Ana Ekrana Ekle**'ye bas.
3. Ana ekrandaki **Shifty Race** ikonundan aç.

### Ücretsiz yayınlama seçenekleri

`shifty-race-app.zip` hazır derlenmiş oyundur. İçeriği doğrudan yayınlanabilir.

- **Netlify Drop:** app.netlify.com/drop adresine zip'ten çıkan klasörü sürükle. Hemen bir link alırsın.
- **GitHub Pages:** Yeni bir repo aç ve zip'in içindekileri yükle. Ardından Settings → Pages → Branch: `main` / root seç.

## Geliştirme

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/ klasörü = yayınlanacak dosyalar
```

## Dosya yapısı

- `src/data/` — araçlar (`cars.js`) ve ilçeler (`districts.js`)
- `src/render/` — araç modelleyici, binalar, doğa, simge yapılar, gökyüzü/ışık
- `src/game/` — pist üretici, yarış fiziği ve rakip yapay zekası, ses, kontroller
- `src/ui/` — HUD ve İstanbul haritası
- `public/` — manifest, service worker, ikonlar
