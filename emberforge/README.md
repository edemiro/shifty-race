# Ejder Yolu (Dragon Road) 🐉

Telefon için 3D fantastik aksiyon RPG. Forge Master tarzı demirhane, Silkroad tarzı eşya ve yetenekler, açık dünyada canavar avı. iPhone'a uygulama (PWA) olarak kurulur.

## İçinde neler var

- **4 kahraman:** Rowan (Kılıç Ustası), Lyra (Okçu), Garrick (Muhafız), Selene (Büyücü). Kahraman değiştirince seviye korunur. Yetenekler sıfırlanır ama puanlar geri gelir.
- **Demirhane:** Çekiçle eşya dövme, 6 nadirlik, 7 eşya serisi (her 20 seviyede bir), +25'e kadar geliştirme, çoklu çekiç, otomatik dövme ve satma. Dövdükçe demir çıkar. Her 12 vuruşta destansı eşya garantisi var.
- **Açık dünya:** 6 bölge, 1–120 seviye. Her bölgede 44 canavar, seçkinler, bir boss ve 6 sandık var.
- **Kontroller:** Yere dokununca yürürsün, canavara dokununca saldırırsın, sürükleyince joystick açılır. Auto Attack 12/20/30 m menzille çalışır, haritada "Find target" butonu var.
- **Yetenekler:** Her kahramana 9 yetenek, seviye başına 1 puan, 20 kademe. Otomatik kullanım sırası da ayarlanabilir.
- **Evrim:** 10, 40, 80 ve 120. seviyelerde açılır (aura, omuz ışıkları, kanatlar, taç).
- **Yoldaşlar:** Yumurtadan çıkar (tilki, kurt, panter, ejder), 100 seviyeye kadar gelişir, 4 evresi var. Pençe, zırh ve tılsım ekipmanları takılabilir.
- **Tılsımlar:** Canavar ve bosslardan düşen 12 özel eşya.
- **Diğer:** Ana ve günlük görevler, skinler, oyun içinde sentezlenen müzik ve sesler, İngilizce ve Türkçe.

## Geliştirme

```bash
npm install
npm run dev
npm run build   # dist/ yayınlanacak dosyalar
```

## Telif / Lisanslar

- Karakterler, canavarlar ve dekorlar: **KayKit**, Kay Lousberg (CC0).
- Tilki modeli: PixelMannen (CC0). Rig ve animasyon: tomkranis (CC-BY 4.0), Khronos glTF Sample Assets üzerinden.
- `tools/build-assets.mjs`, orijinal paketlerden sıkıştırılmış `public/assets/*.glb` dosyalarını üretir.

## v3 yenilikleri
- 8 kahraman: 4 erkek + 4 kadın, başlangıçta cinsiyet seçimi.
- Elmas Mağazası: 15 kostüm (parçacık auralı), 7 kanat, 8 özel silah (seviyenle güçlenir), takviyeler.
- Özel canavarlar (her bölgede 4 tane): haritada dolaşır, belirince ve ölünce ekranın üstünde duyuru çıkar.
- Seviye farkı: senden yüksek seviyeli canavarlar daha sert vurur, daha zor hasar alır (ıska), daha çok TP verir.
- Harita ~2,3 kat büyük, vahşi kamplar, daha çok seçkin canavar.
- Oto avlanma 20/50/100 m menzil, hedef yoksa çevrede dolaşarak av arar.
