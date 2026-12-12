# HexPulse

HexPulse, Windows 10 ve Windows 11 için geliştirilmiş bir Electron masaüstü uygulamasıdır. Winget üzerinden yüklü uygulamaların güncellemelerini tarar ve seçilen paketlerin güncellenmesini sağlar. Ayrıca Node.js, npm, Python, pip, Git ve Visual Studio Code komut satırı araçlarının kurulu sürümlerini görüntüler.

## Özellikler

- Node.js, npm, Yarn, Python/pip/pipx, Java, .NET, C++ derleyicisi, Git, VS Code, Chocolatey ve Winget kurulumlarını algılama
- Winget, Chocolatey, global npm paketleri ve pip paketlerindeki güncellemeleri tek listede gösterme
- Güncelleme sırasında etkin paketi, paket yüzdesini, toplam ilerlemeyi ve tahmini bitişi izleme
- İşlem sonuçlarını ve günlük kayıtlarını takip etme
- Çalışan güncellemeyi **İptal et** düğmesiyle durdurma; yarım kalan paket durdurulur, sıradakiler atlanır
- Winget paketlerini sessiz kurulumla ve lisans sözleşmelerini otomatik kabul ederek güncelleme; 30 dakikada bitmeyen işlemi durdurma
- Yönetici izni isteyen güncellemeler için **Yönetici olarak başlat** düğmesiyle tek bir UAC onayıyla yeniden açılma
- Kurulu uygulamanın yeni sürümleri arka planda indirip yeniden başlatmayı önermesi
- Geliştirici araçlarının kurulu sürümünü resmi kaynaklardaki en son sürümle karşılaştırma (sonuçlar 6 saat önbellekte tutulur); npm, Yarn, pip ve pipx'i uygulama içinden güncelleme, diğerleri için resmi indirme sayfasını açma
- **Mağaza** sekmesinde Winget ve Microsoft Store kataloğunda arama ve tek tıkla sessiz kurulum
- **Yüklü uygulamalar** sekmesinde Winget'in gördüğü tüm uygulamaları listeleme ve onay alarak kaldırma
- **Yedek** sekmesinde uygulama listesini JSON dosyasına aktarma ve bu dosyadan toplu kurulum (kurulmadan önce paket sayısı sorulur)
- Güncelleme listesinde ve araç kartlarında arama ve filtreleme
- Türkçe ve İngilizce arayüz (üst çubuktaki **EN/TR** düğmesi; seçim hatırlanır)

> Araçların kendileri kurulum ve sürüm olarak listelenir; paket güncellemeleri Winget, Chocolatey, global npm ve geçerli Python ortamındaki pip üzerinden bulunur. VS Code eklentileri listelenir, ancak CLI güncel olmayan eklentileri tek tek bildirmediğinden güncellemeleri ayrı satır olarak sunulmaz.

## Gereksinimler

- Windows 10 veya Windows 11
- Winget (Windows App Installer'ın parçasıdır)
- Kaynaktan çalıştırmak için Node.js LTS ve npm

## Kurulum

[Son sürüm sayfasından](https://github.com/an1lbayram/HexPulse/releases/latest) `HexPulse-Setup.exe` dosyasını indirip çalıştırın. Kurulum yönetici izni istemez; uygulama kullanıcı klasörüne kurulur ve Başlat menüsüne eklenir. Kurulum dosyası henüz imzalı olmadığı için Windows SmartScreen ilk açılışta uyarı gösterebilir.

Kurulu HexPulse, GitHub'da yayımlanan yeni sürümleri arka planda kontrol eder ve indirince yeniden başlatmanızı ister.

### Kaynaktan çalıştırma

Windows PowerShell'de aşağıdaki tek satırlık komut depoyu indirir, bağımlılıkları yükler ve uygulamayı geliştirme modunda başlatır:

```powershell
git clone https://github.com/an1lbayram/HexPulse.git; Set-Location HexPulse; npm install; npm run dev
```

## Kullanım

1. **Şimdi tara** seçeneğiyle Winget, Chocolatey, npm ve pip taramasını başlatın.
2. Listelenen paketleri inceleyip güncellemek istediklerinizi seçin. pip paketleri, global Python ortamındaki diğer paketleri bozabileceği için varsayılan olarak seçilmez. Chocolatey'de sabitlenmiş (pinned) paketler listelenmez.
3. **Seçilenleri güncelle** seçeneğiyle işlemi başlatın.
4. İlerleme ve sonuçları işlem günlüğünden takip edin.

Winget kullanılamıyorsa Windows App Installer kurulumunu ve Winget kaynaklarını kontrol edin.

**Mağaza**, **Yüklü uygulamalar** ve **Yedek** sekmeleri Winget ile çalışır. Kaldırma ve yedekten kurma işlemleri başlamadan önce Windows onay penceresi açılır. Yedek dosyası, Windows'un kaydetme ve açma pencerelerinden seçilir.

Arayüz dili değişse de işlem günlüğündeki satırlar ve Winget çıktısı kendi dillerinde kalır.

Chocolatey ve makine genelinde kurulu bazı Winget paketleri yönetici izni ister. Kurulu uygulamada üst çubuktaki **Yönetici olarak başlat** düğmesi HexPulse'u tek bir UAC onayıyla yeniden açar; böylece her paket için ayrı onay istenmez.

## Geliştirme

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Vite ve Electron'u geliştirme modunda başlatır |
| `npm test` | Otomatik testleri çalıştırır |
| `npm run build` | Arayüzü `dist` klasörüne derler |
| `npm start` | Arayüzü derleyip Electron'da açar |
| `npm run make` | Windows kurulum dosyasını `out/make` klasörüne üretir |

## Sürüm yayımlama

1. `package.json` sürümünü yükseltin (örneğin `npm version minor --no-git-tag-version`) ve değişikliği `main` dalına birleştirin.
2. Aynı sürümle bir etiket gönderin: `git tag v1.4.0` ve `git push origin v1.4.0`.
3. **Release** iş akışı kurulum dosyasını üretip taslak bir GitHub sürümüne yükler.
4. GitHub'da taslağı yayımlayın. Kurulu uygulamalar bu sürümü update.electronjs.org üzerinden alır.

Her çekme isteğinde CI da kurulum dosyasını üretir ve iş akışı çıktısı olarak 14 gün saklar.

## Vercel

Vercel'de yayımlanan site, uygulamanın tanıtım ve indirme sayfasıdır. Vercel Web Analytics ve Speed Insights yalnızca Vercel üzerinde oluşturulan web derlemelerinde etkinleşir. Yerel ve Electron derlemeleri telemetri göndermez. Veri toplamak için Vercel proje ayarlarından iki özelliği de etkinleştirip projeyi yeniden dağıtın. Tarama ve güncelleme işlemleri yalnızca Windows masaüstü uygulamasında çalışır.

## Proje yapısı

- `src/main.js`, `src/preload.js`, `src/utils/`: Electron ana süreci, preload köprüsü ve yardımcılar
- `src/core/`, `src/config/`: Tarama, güncelleme, sağlayıcılar ve yapılandırma
- `src/ui/`: React arayüzü, bileşenleri ve tanıtım sayfası (`Landing.jsx`)
- `forge.config.js`: Kurulum dosyası, Electron fuses ve GitHub yayımlama ayarları
- `tests/`: Birim, bileşen ve entegrasyon testleri

## Lisans

Bu proje [MIT Lisansı](LICENSE) ile lisanslanmıştır.
