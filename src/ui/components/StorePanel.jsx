import { useState } from 'react';
import { useI18n } from '../i18n.js';
import { PROVIDER_NAMES } from './UpdatesTable.jsx';

export default function StorePanel({
  results = null,
  busy = false,
  searching = false,
  installingKey = null,
  disabled = false,
  onSearch,
  onInstall,
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');

  function submit(event) {
    event.preventDefault();
    if (query.trim()) onSearch?.(query.trim());
  }

  return (
    <section className="panel">
      <div className="section-heading">
        <div className="section-title">
          <span className="section-icon icon-green" aria-hidden="true">⬇</span>
          <div>
            <h2>{t('store.title')}</h2>
            <p>{t('store.description')}</p>
          </div>
        </div>
      </div>
      <form className="filter-bar" onSubmit={submit} role="search">
        <input
          className="text-input is-wide"
          type="search"
          aria-label={t('store.search')}
          placeholder={t('store.placeholder')}
          value={query}
          maxLength={100}
          onChange={(event) => setQuery(event.target.value)}
          disabled={disabled}
        />
        <button className="button button-primary" type="submit" disabled={disabled || busy || query.trim().length < 2}>
          {searching ? t('store.searching') : t('store.search')}
        </button>
      </form>
      <p className="panel-note">{t('store.note')}</p>
      {results === null ? (
        <p className="section-placeholder">{t('store.empty')}</p>
      ) : !results.length ? (
        <p className="section-placeholder">{t('store.noResults')}</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{t('store.colName')}</th>
                <th>{t('store.colId')}</th>
                <th>{t('store.colVersion')}</th>
                <th>{t('store.colSource')}</th>
                <th aria-label={t('store.install')} />
              </tr>
            </thead>
            <tbody>
              {results.map((item) => (
                <tr key={item.key}>
                  <td className="application-cell">
                    <span className="app-avatar" aria-hidden="true">{item.name?.charAt(0) || '?'}</span>
                    <strong>{item.name}</strong>
                  </td>
                  <td className="mono">{item.id}</td>
                  <td>{item.version}</td>
                  <td><span className="provider-badge">{PROVIDER_NAMES[item.source] || item.source || '—'}</span></td>
                  <td className="row-action">
                    <button className="button" type="button" onClick={() => onInstall?.(item)} disabled={busy}>
                      {installingKey === item.key ? t('store.installing') : t('store.install')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
