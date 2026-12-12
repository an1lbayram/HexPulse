# HexPulse

HexPulse, Windows 10 ve Windows 11 için geliştirilmiş bir Electron masaüstü uygulamasıdır. Winget üzerinden yüklü uygulamaların güncellemelerini tarar ve seçilen paketlerin güncellenmesini sağlar. Ayrıca Node.js, npm, Python, pip, Git ve Visual Studio Code komut satırı araçlarının kurulu sürümlerini görüntüler.

## Özellikler

- Node.js, npm, Yarn, Python/pip/pipx, Java, .NET, C++ derleyicisi, Git, VS Code, Chocolatey ve Winget kurulumlarını algılama
- Winget, Chocolatey, global npm paketleri ve pip paketlerindeki güncellemeleri tek listede gösterme
- Güncelleme sırasında etkin paketi, paket yüzdesini, toplam ilerlemeyi ve tahmini bitişi izleme
- İşlem sonuçlarını ve günlük kayıtlarını takip etme
- Çalışan güncellemeyi **İptal et** düğmesiyle durdurma; yarım kalan paket durdurulur, sıradakiler atlanır
- Winget paketlerini sessiz kurulumla ve lisans sözleşmelerini otomatik kabul ederek güncelleme; 30 dakikada bitmeyen işlemi durdurma

> Araçların kendileri kurulum ve sürüm olarak listelenir; paket güncellemeleri Winget, Chocolatey, global npm ve geçerli Python ortamındaki pip üzerinden bulunur. VS Code eklentileri listelenir, ancak CLI güncel olmayan eklentileri tek tek bildirmediğinden güncellemeleri ayrı satır olarak sunulmaz.

## Gereksinimler

- Windows 10 veya Windows 11
- Node.js LTS ve npm
- Winget (Windows App Installer'ın parçasıdır)

## Kurulum

Windows PowerShell'de aşağıdaki tek satırlık komut depoyu indirir, bağımlılıkları yükler ve uygulamayı geliştirme modunda başlatır:

```powershell
git clone https://github.com/an1lbayram/HexPulse.git; Set-Location HexPulse; npm install; npm run dev
```

## Kullanım

1. **Şimdi tara** seçeneğiyle Winget, Chocolatey, npm ve pip taramasını başlatın.
2. Listelenen paketleri inceleyip güncellemek istediklerinizi seçin. pip paketleri, global Python ortamındaki diğer paketleri bozabileceği için varsayılan olarak seçilmez. Chocolatey'de sabitlenmiş (pinned) paketler listelenmez.
3. **Seçilenleri güncelle** seçeneğiyle işlemi başlatın.
4. İlerleme ve sonuçları işlem günlüğünden takip edin.

Winget kullanılamıyorsa Windows App Installer kurulumunu ve Winget kaynaklarını kontrol edin. Bazı paketlerin güncellenmesi yönetici onayı gerektirebilir.

## Geliştirme

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Vite ve Electron'u geliştirme modunda başlatır |
| `npm test` | Otomatik testleri çalıştırır |
| `npm run build` | Arayüzü `dist` klasörüne derler |
| `npm start` | Arayüzü derleyip Electron'da açar |

## Vercel

Vercel Web Analytics ve Speed Insights yalnızca Vercel üzerinde oluşturulan web derlemelerinde etkinleşir. Yerel ve Electron derlemeleri telemetri göndermez. Veri toplamak için Vercel proje ayarlarından iki özelliği de etkinleştirip projeyi yeniden dağıtın. Tarayıcı arayüzü sistem taraması yapmaz; güncelleme işlemleri Windows masaüstü uygulamasında kullanılabilir.

## Proje yapısı

- `src/main.js`, `src/preload.js`, `src/utils/`: Electron ana süreci, preload köprüsü ve yardımcılar
- `src/core/`, `src/config/`: Tarama, güncelleme, sağlayıcılar ve yapılandırma
- `src/ui/`: React arayüzü ve bileşenleri
- `tests/`: Birim, bileşen ve entegrasyon testleri

## Lisans

Bu proje [MIT Lisansı](LICENSE) ile lisanslanmıştır.
