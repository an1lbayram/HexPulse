# HexPulse

**HexPulse**, Windows bilgisayarınızdaki bekleyen uygulama güncellemelerini tek ekranda görmenize ve seçtiklerinizi kolayca güncellemenize yardımcı olan bir masaüstü bakım aracıdır. Geliştirici araçlarınızın durumunu da tarama sırasında görüntüler; ilerleme, sonuçlar ve işlem kayıtları arayüzde sunulur.

## Öne çıkanlar

- Winget ile bulunan uygulama güncellemelerini listeleme ve seçilenleri güncelleme
- Node.js, npm, Python, pip, Git ve Visual Studio Code komut satırı araçlarının kurulu sürümlerini algılama
- İşlem ilerlemesini, sonuç özetini ve günlük çıktısını görüntüleme
- Electron ana/ön yüz ayrımı, kısıtlı IPC kanalları ve güvenli pencere yapılandırması

> **Not:** npm, pip, Git ve VS Code eklentileri için sağlayıcı modülleri kod tabanında bulunsa da şu an ana arayüzün tarama/güncelleme akışına bağlı değildir. Arayüzdeki güncelleme listesi Winget sonuçlarını gösterir.

## Kolay Kurulum

PowerShell'de tek satırda kurup geliştirme modunda başlatın: `git clone https://github.com/an1lbayram/HexPulse.git; cd HexPulse; npm install; npm run dev`

### Gereksinimler

- Windows 10 veya Windows 11
- Node.js LTS ve npm
- Winget (Windows App Installer ile gelir); uygulama güncellemelerini taramak için gereklidir
- Sürüm tespiti için ilgili komut satırı araçları (`node`, `npm`, `python`, `git`, `code`) PATH üzerinde bulunmalıdır. Kurulu olmayan araçlar listede algılanmadı olarak görünür.

### Kaynak kodundan çalıştırma

PowerShell veya Windows Terminal'de proje klasörüne geçin ve bağımlılıkları yükleyin:

```powershell
npm install
```

Geliştirme modunda arayüzü ve masaüstü uygulamasını birlikte başlatın:

```powershell
npm run dev
```

Üretim derlemesi oluşturmak ve ardından uygulamayı başlatmak için:

```powershell
npm run build
npm start
```

`npm start`, önceden oluşturulmuş `dist` klasörünü yükler; bu nedenle ilk çalıştırmadan önce `npm run build` komutunu çalıştırın. Bu depoda ayrı bir kurulum paketi/dağıtım betiği tanımlı değildir.

## Kullanım

1. HexPulse'u açıp **Şimdi tara** düğmesine basın.
2. Winget tarafından bulunan güncellemeleri inceleyin; isterseniz seçimleri değiştirin.
3. **Seçilenleri güncelle** düğmesiyle işlemi başlatın.
4. İlerleme, sonuç özeti ve günlük panelinden işlemin durumunu takip edin.

Winget kullanılamıyorsa Windows App Installer kurulumunu ve Winget kaynaklarını kontrol edin. Bazı uygulamaların güncellenmesi Windows yönetici onayı gerektirebilir.

## Proje yapısı

- `src/main.js`, `src/preload.js`, `src/utils/`: Electron penceresi, güvenli köprü ve IPC kanalları
- `src/core/`: Winget taraması, çıktı ayrıştırma, güncelleme, güvenlik ve günlükleme
- `src/core/providers/`: npm, pip, Git ve VS Code eklentileri için sağlayıcı prototipleri
- `src/ui/`: React arayüzü ve bileşenleri
- `src/config/`: Araç yapılandırmaları

## Geliştirme komutları

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Vite geliştirme sunucusunu ve Electron uygulamasını başlatır |
| `npm run build` | React/Vite arayüzünü `dist` klasörüne derler |
| `npm start` | Derlenmiş arayüzle Electron uygulamasını başlatır |

Otomatik testleri çalıştırmak için `npm test` komutunu kullanın. Testler tarama, sağlayıcılar, IPC güvenliği, güncelleme sonuçları ve arayüz bileşenlerini kapsar.
