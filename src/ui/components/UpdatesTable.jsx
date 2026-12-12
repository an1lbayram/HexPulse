const PROVIDER_NAMES = Object.freeze({
  winget: 'Winget',
  choco: 'Chocolatey',
  npm: 'npm',
  pip: 'pip',
});

export default function UpdatesTable({
  updates,
  selectedSet,
  busy,
  onToggle,
  onToggleAll,
  onUpdate,
}) {
  const allSelected = updates.length > 0 && updates.every((item) => selectedSet.has(item.id));

  return (
    <section className="panel updates-panel">
      <div className="section-heading">
        <div className="section-title">
          <span className="section-icon icon-green" aria-hidden="true">↻</span>
          <div>
            <h2>Güncellemeler</h2>
            <p>Winget, Chocolatey, npm ve pip için bulunan yeni sürümler. pip paketleri varsayılan olarak seçilmez.</p>
          </div>
        </div>
        <button className="button button-primary" onClick={onUpdate} disabled={!selectedSet.size || busy}>
          Seçilenleri güncelle <span className="button-count">{selectedSet.size}</span>
        </button>
      </div>

      {!updates.length ? (
        <div className="empty-state">
          <span className="empty-icon" aria-hidden="true">✓</span>
          <strong>Güncelleme listesi hazır</strong>
          <span>Tarama başlattığınızda bulunan paketler burada görüntülenir.</span>
        </div>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th className="check-column">
                  <input
                    aria-label={allSelected ? 'Tüm seçimleri kaldır' : 'Tümünü seç'}
                    type="checkbox"
                    checked={allSelected}
                    onChange={onToggleAll}
                    disabled={busy}
                  />
                </th>
                <th>UYGULAMA</th>
                <th>PAKET KİMLİĞİ</th>
                <th>KAYNAK</th>
                <th>KURULU SÜRÜM</th>
                <th>YENİ SÜRÜM</th>
              </tr>
            </thead>
            <tbody>
              {updates.map((item) => (
                <tr key={item.id}>
                  <td className="check-column">
                    <input
                      aria-label={`${item.name} seç`}
                      type="checkbox"
                      checked={selectedSet.has(item.id)}
                      onChange={() => onToggle(item.id)}
                      disabled={busy}
                    />
                  </td>
                  <td className="application-cell">
                    <span className="app-avatar" aria-hidden="true">{item.name?.charAt(0) || '?'}</span>
                    <strong>{item.name}</strong>
                  </td>
                  <td className="mono">{item.packageId}</td>
                  <td><span className="provider-badge">{PROVIDER_NAMES[item.provider] || item.provider}</span></td>
                  <td>{item.version}</td>
                  <td><span className="version-new">{item.available}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
