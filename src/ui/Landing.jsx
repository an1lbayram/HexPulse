import CreditLink from './components/CreditLink.jsx';

export const REPOSITORY_URL = 'https://github.com/an1lbayram/HexPulse';
export const DOWNLOAD_URL = `${REPOSITORY_URL}/releases/latest`;

const FEATURES = [
  {
    icon: '↻',
    title: 'Tek listede tüm güncellemeler',
    text: 'Winget, Chocolatey, global npm ve pip paketlerini tarar, bekleyen güncellemeleri bir arada gösterir.',
  },
  {
    icon: '⌘',
    title: 'Geliştirici araçları',
    text: 'Node.js, Python, Git, Java, .NET ve VS Code dahil 13 aracın kurulu sürümünü resmi kaynaklardaki en son sürümle karşılaştırır.',
  },
  {
    icon: '⬇',
    title: 'Mağaza ve kaldırma',
    text: 'Winget ve Microsoft Store kataloğunda arayıp tek tıkla kurar; yüklü uygulamaları onay alarak kaldırır.',
  },
  {
    icon: '⇅',
    title: 'Yedekle ve yeni bilgisayara taşı',
    text: 'Kurulu uygulama listesini dosyaya kaydeder, yeni bilgisayarda aynı uygulamaları tek seferde kurar.',
  },
  {
    icon: '⛨',
    title: 'Güvenli güncelleme',
    text: 'Sessiz kurulum, zaman aşımı ve iptal. Yönetici izni gereken işler tek bir UAC onayıyla çalışır.',
  },
  {
    icon: '✓',
    title: 'Kendini güncel tutar',
    text: 'Kurulu HexPulse yeni sürümleri arka planda indirir ve yeniden başlatmanızı ister.',
  },
];

/** Public product page served on Vercel; the desktop app renders App instead. */
export default function Landing() {
  return (
    <main className="app-shell landing">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">H</span>
          <div className="brand-copy">
            <a className="brand-name" href="/" aria-label="HexPulse ana sayfa">HexPulse</a>
            <CreditLink placement="header" />
          </div>
        </div>
        <a className="button" href={REPOSITORY_URL} rel="noopener noreferrer">GitHub</a>
      </header>

      <div className="dashboard">
        <section className="hero landing-hero">
          <div className="hero-copy">
            <p className="eyebrow"><span className="live-dot" /> WINDOWS İÇİN SİSTEM BAKIMI</p>
            <h1>Her şey güncel<br /><span>tek tuşla.</span></h1>
            <p className="hero-description">
              HexPulse; uygulamalarınızı, paket yöneticilerinizi ve geliştirici araçlarınızı tarar,
              bekleyen güncellemeleri tek listede gösterir ve seçtiklerinizi sırayla günceller.
            </p>
            <div className="landing-actions">
              <a className="button button-primary" href={DOWNLOAD_URL} rel="noopener noreferrer" data-testid="download-link">
                <span aria-hidden="true">↓</span> Windows için indir
              </a>
              <a className="button" href={REPOSITORY_URL} rel="noopener noreferrer">Kaynak kodu</a>
            </div>
            <p className="landing-note">
              Windows 10 veya 11 ve winget gerekir. Kurulum dosyası henüz imzalı olmadığı için
              Windows ilk açılışta bir uyarı gösterebilir.
            </p>
          </div>
        </section>

        <section className="landing-features" aria-label="Özellikler">
          {FEATURES.map((feature) => (
            <article className="overview-card landing-feature" key={feature.title}>
              <span className="overview-icon icon-green" aria-hidden="true">{feature.icon}</span>
              <div>
                <h2>{feature.title}</h2>
                <p>{feature.text}</p>
              </div>
            </article>
          ))}
        </section>

        <footer className="app-footer">
          <span>HexPulse · MIT lisanslı, açık kaynak</span>
          <CreditLink placement="footer" live />
        </footer>
      </div>
    </main>
  );
}
