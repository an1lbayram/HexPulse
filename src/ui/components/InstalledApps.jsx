import { useState } from 'react';
import { useI18n } from '../i18n.js';
import { PROVIDER_NAMES, matchesText } from './UpdatesTable.jsx';

export default function InstalledApps({
  list = null,
  busy = false,
  loading = false,
  removingKey = null,
  disabled = false,
  onLoad,
  onUninstall,
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const packages = list?.packages || [];
  const visible = packages.filter((item) => matchesText(item, query, ['name', 'id', 'source']));

  return (
    <section className="panel">
      <div className="section-heading">
        <div className="section-title">
          <span className="section-icon icon-blue" aria-hidden="true">▤</span>
          <div>
            <h2>{t('installed.title')}</h2>
            <p>{t('installed.description')}</p>
          </div>
        </div>
        <button className="button" type="button" onClick={onLoad} disabled={disabled || busy}>
          {loading ? t('installed.loading') : list ? t('installed.reload') : t('installed.load')}
        </button>
      </div>
      {!list ? (
        <p className="section-placeholder">{t('installed.empty')}</p>
      ) : (
        <>
          <div className="filter-bar">
            <input
              className="text-input"
              type="search"
              aria-label={t('filter.search')}
              placeholder={t('filter.placeholder')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <span className="subtle-count">{t('filter.shown', { shown: visible.length, total: packages.length })}</span>
          </div>
          {list.truncated > 0 && <p className="panel-note">{t('installed.truncated', { count: list.truncated })}</p>}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t('installed.colName')}</th>
                  <th>{t('installed.colId')}</th>
                  <th>{t('installed.colVersion')}</th>
                  <th>{t('installed.colSource')}</th>
                  <th aria-label={t('installed.uninstall')} />
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => (
                  <tr key={item.key}>
                    <td className="application-cell">
                      <span className="app-avatar" aria-hidden="true">{item.name?.charAt(0) || '?'}</span>
                      <strong>{item.name}</strong>
                    </td>
                    <td className="mono">{item.id}</td>
                    <td>
                      {item.version}
                      {item.available && <small className="version-new"> {t('installed.updateAvailable', { version: item.available })}</small>}
                    </td>
                    <td><span className="provider-badge">{PROVIDER_NAMES[item.source] || item.source || t('installed.local')}</span></td>
                    <td className="row-action">
                      <button className="button button-danger" type="button" onClick={() => onUninstall?.(item)} disabled={busy}>
                        {removingKey === item.key ? t('installed.uninstalling') : t('installed.uninstall')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visible.length && <p className="section-placeholder table-note">{t('installed.noMatch')}</p>}
          </div>
        </>
      )}
    </section>
  );
}
