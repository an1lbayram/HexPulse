export default function DeveloperTools({ tools }) {
  return (
    <section className="panel">
      <div className="section-heading">
        <div className="section-title">
          <span className="section-icon icon-blue" aria-hidden="true">⌘</span>
          <div>
            <h2>Geliştirici araçları</h2>
            <p>Kurulu araçlar ve algılanan sürümler</p>
          </div>
        </div>
        <span className="subtle-count">{tools.filter((tool) => tool.installed).length} algılandı</span>
      </div>
      {tools.length ? (
        <div className="tool-grid">
          {tools.map((tool) => (
            <article className="tool-card" key={tool.id}>
              <span className={`tool-status ${tool.installed ? 'is-installed' : ''}`} aria-hidden="true" />
              <div className="tool-info">
                <strong>{tool.name}</strong>
                <span>{tool.installed ? tool.version : 'Kurulu değil'}</span>
              </div>
              <span className={`tool-badge ${tool.installed ? 'is-installed' : ''}`}>
                {tool.installed ? 'Kurulu' : 'Bulunamadı'}
              </span>
            </article>
          ))}
        </div>
      ) : (
        <p className="section-placeholder">Araç durumlarını görmek için önce sistem taraması yapın.</p>
      )}
    </section>
  );
}
