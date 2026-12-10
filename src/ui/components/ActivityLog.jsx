export default function ActivityLog({ logs }) {
  return (
    <section className="panel log-panel">
      <div className="section-heading">
        <div className="section-title">
          <span className="section-icon icon-amber" aria-hidden="true">≡</span>
          <div>
            <h2>İşlem günlüğü</h2>
            <p>Tarama ve güncelleme çıktısı</p>
          </div>
        </div>
        <span className="log-indicator">{logs.length ? `${logs.length} satır` : 'Bekleniyor'}</span>
      </div>
      <pre aria-live="polite" aria-relevant="additions text">
        {logs.length ? logs.join('\n') : 'Henüz işlem çıktısı yok. Başlamak için bir tarama çalıştırın.'}
      </pre>
    </section>
  );
}
