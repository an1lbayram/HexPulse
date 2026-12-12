import { useEffect, useState } from 'react';

function formatDuration(milliseconds) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  if (seconds < 60) return `${seconds} sn`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  if (minutes < 60) return remainingSeconds ? `${minutes} dk ${remainingSeconds} sn` : `${minutes} dk`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours} sa ${remainingMinutes} dk` : `${hours} sa`;
}

export default function OperationStatus({
  busy,
  progress,
  summary,
  completedUpdates = [],
  onCancel,
  cancelling = false,
}) {
  const [now, setNow] = useState(Date.now());
  const isUpdate = Boolean(progress?.phase?.startsWith('update'));

  useEffect(() => {
    if (!busy || !isUpdate) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [busy, isUpdate]);

  if (!busy && !progress && !summary) return null;

  const total = Number.isFinite(progress?.total) ? progress.total : 0;
  const completed = Number.isFinite(progress?.completed) ? Math.min(total, progress.completed) : 0;
  const packagePercent = Number.isFinite(progress?.packagePercent)
    ? Math.max(0, Math.min(100, progress.packagePercent))
    : null;
  const isActivePackage = isUpdate && ['update-start', 'update'].includes(progress?.phase) && progress.packageId;
  const completedWork = Math.min(total, completed + (isActivePackage && packagePercent !== null ? packagePercent / 100 : 0));
  const hasProgress = isUpdate && total > 0;
  const percent = hasProgress
    ? Math.round((completedWork / total) * 100)
    : Number.isFinite(progress?.current) && Number.isFinite(progress?.total) && progress.total > 0
      ? Math.min(100, Math.round((progress.current / progress.total) * 100))
      : null;
  const startedAt = Number.isFinite(progress?.startedAt) ? progress.startedAt : null;
  const elapsed = startedAt === null ? 0 : Math.max(0, now - startedAt);
  const remainingWork = Math.max(0, total - completedWork);
  const estimatedRemaining = hasProgress && elapsed > 0 && completedWork > 0
    ? elapsed * (remainingWork / completedWork)
    : null;
  const estimatedFinish = estimatedRemaining === null
    ? null
    : new Date(now + estimatedRemaining).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const heading = progress?.phase === 'scan-tools'
    ? 'Geliştirici araçları taranıyor'
    : progress?.phase === 'scan-updates'
      ? 'Güncellemeler aranıyor'
      : progress?.phase === 'scan'
        ? 'Sistem taranıyor'
        : summary
          ? 'Güncelleme tamamlandı'
          : 'Güncelleme yapılıyor';
  const statusMessage = progress?.phase === 'update'
    ? 'Paket indiriliyor veya kuruluyor…'
    : progress?.message || 'İşlem durumu hazırlanıyor…';

  return (
    <section className="panel operation-panel" aria-live="polite">
      <div className="section-heading">
        <div className="section-title">
          <span className="section-icon icon-violet" aria-hidden="true">◷</span>
          <div>
            <h2>{heading}</h2>
            <p>{statusMessage}</p>
          </div>
        </div>
        <div className="operation-actions">
          {percent !== null && <span className="progress-number">{percent}%</span>}
          {busy && onCancel && (
            <button className="button button-danger" type="button" onClick={onCancel} disabled={cancelling}>
              {cancelling ? 'İptal ediliyor…' : 'İptal et'}
            </button>
          )}
        </div>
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
      {hasProgress && (
        <div className="update-progress-details">
          <span>{completed}/{total} paket tamamlandı</span>
          {isActivePackage && (
            <span className="current-package">
              Güncelleniyor: <strong>{progress.packageName || progress.packageId}</strong>
              <small>{[progress.packageId, progress.provider].filter(Boolean).join(' · ')}</small>
            </span>
          )}
          {isActivePackage && packagePercent !== null && (
            <span>Bu paket: {packagePercent}%</span>
          )}
          <span>
            {estimatedRemaining === null
              ? 'Tahmini süre hesaplanıyor…'
              : `Tahmini bitiş ${estimatedFinish} · ${formatDuration(estimatedRemaining)} kaldı`}
          </span>
        </div>
      )}
      {completedUpdates.length > 0 && (
        <ul className="completed-update-list" aria-label="Tamamlanan paketler">
          {completedUpdates.map((item) => (
            <li className={item.success ? 'is-success' : 'is-failed'} key={item.packageId}>
              <span aria-hidden="true">{item.success ? '✓' : '!'}</span>
              <strong>{item.packageName || item.packageId}</strong>
              <small>{item.success ? 'Güncellendi' : 'Başarısız'}{item.provider ? ` · ${item.provider}` : ''}</small>
            </li>
          ))}
        </ul>
      )}
      {summary && (
        <div className={`result-summary ${summary.failed ? 'has-errors' : ''}`}>
          <strong>{summary.succeeded} başarılı</strong>
          <span>{summary.failed} başarısız</span>
          {summary.cancelled > 0 && <span>{summary.cancelled} iptal edildi</span>}
          {summary.errors?.map((item) => (
            <p key={item.packageId}>{item.packageId}: {item.error}</p>
          ))}
        </div>
      )}
    </section>
  );
}
