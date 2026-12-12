import { useI18n } from '../i18n.js';

export default function BackupPanel({
  busy = false,
  running = null,
  disabled = false,
  onExport,
  onImport,
}) {
  const { t } = useI18n();
  return (
    <section className="panel">
      <div className="section-heading">
        <div className="section-title">
          <span className="section-icon icon-violet" aria-hidden="true">⇅</span>
          <div>
            <h2>{t('backup.title')}</h2>
            <p>{t('backup.description')}</p>
          </div>
        </div>
      </div>
      <div className="backup-grid">
        <article className="backup-card">
          <strong>{t('backup.exportTitle')}</strong>
          <span>{t('backup.exportText')}</span>
          <button className="button button-primary" type="button" onClick={onExport} disabled={disabled || busy}>
            {running === 'export' ? t('backup.exporting') : t('backup.export')}
          </button>
        </article>
        <article className="backup-card">
          <strong>{t('backup.importTitle')}</strong>
          <span>{t('backup.importText')}</span>
          <button className="button" type="button" onClick={onImport} disabled={disabled || busy}>
            {running === 'import' ? t('backup.importing') : t('backup.import')}
          </button>
        </article>
      </div>
    </section>
  );
}
