import { useI18n } from '../i18n.js';

export default function ActivityLog({ logs }) {
  const { t } = useI18n();
  return (
    <section className="panel log-panel">
      <div className="section-heading">
        <div className="section-title">
          <span className="section-icon icon-amber" aria-hidden="true">≡</span>
          <div>
            <h2>{t('log.title')}</h2>
            <p>{t('log.description')}</p>
          </div>
        </div>
        <span className="log-indicator"><span /> {t('log.live')}</span>
      </div>
      <pre aria-live="polite" aria-relevant="additions text">
        {logs.length ? logs.join('\n') : t('log.empty')}
      </pre>
    </section>
  );
}
