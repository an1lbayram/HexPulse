export default function OperationStatus({ busy, progress, summary }) {
  if (!busy && !progress && !summary) return null;

  const hasProgress = Number.isFinite(progress?.current) && Number.isFinite(progress?.total) && progress.total > 0;
  const percent = hasProgress ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : null;
  const heading = progress?.phase === 'scan'
    ? 'Sistem taranıyor'
    : summary
      ? 'Güncelleme tamamlandı'
      : 'Güncelleme yapılıyor';

  return (
    <section className="panel operation-panel" aria-live="polite">
      <div className="section-heading">
        <div className="section-title">
          <span className="section-icon icon-violet" aria-hidden="true">◷</span>
          <div>
            <h2>{heading}</h2>
            <p>{progress?.message || 'İşlem durumu hazırlanıyor…'}</p>
          </div>
        </div>
        {percent !== null && <span className="progress-number">{percent}%</span>}
      </div>
      {busy && (
        <div
          className={`progress-track ${percent === null ? 'is-indeterminate' : ''}`}
          role="progressbar"
          aria-label={heading}
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={percent === null ? undefined : percent}
        >
          <span style={percent === null ? undefined : { width: `${percent}%` }} />
        </div>
      )}
      {summary && (
        <div className={`result-summary ${summary.failed ? 'has-errors' : ''}`}>
          <strong>{summary.succeeded} başarılı</strong>
          <span>{summary.failed} başarısız</span>
          {summary.errors?.map((item) => (
            <p key={item.packageId}>{item.packageId}: {item.error}</p>
          ))}
        </div>
      )}
    </section>
  );
}
