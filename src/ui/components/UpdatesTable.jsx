import { useMemo, useState } from 'react';
import { useI18n } from '../i18n.js';

export const PROVIDER_NAMES = Object.freeze({
  winget: 'Winget',
  choco: 'Chocolatey',
  npm: 'npm',
  pip: 'pip',
  msstore: 'Microsoft Store',
});

export function matchesText(item, text, fields) {
  const needle = text.trim().toLocaleLowerCase();
  if (!needle) return true;
  return fields.some((field) => String(item[field] || '').toLocaleLowerCase().includes(needle));
}

export default function UpdatesTable({
  updates,
  selectedSet,
  busy,
  onToggle,
  onToggleAll,
  onUpdate,
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState('all');
  const providers = useMemo(() => [...new Set(updates.map((item) => item.provider))], [updates]);
  const visible = updates.filter((item) => (provider === 'all' || item.provider === provider)
    && matchesText(item, query, ['name', 'packageId', 'provider']));
  const allSelected = visible.length > 0 && visible.every((item) => selectedSet.has(item.id));
  const isFiltered = visible.length !== updates.length;

  return (
    <section className="panel updates-panel">
      <div className="section-heading">
        <div className="section-title">
          <span className="section-icon icon-green" aria-hidden="true">↻</span>
          <div>
            <h2>{t('updates.title')}</h2>
            <p>{t('updates.description')}</p>
          </div>
        </div>
        <button className="button button-primary" onClick={onUpdate} disabled={!selectedSet.size || busy}>
          {t('updates.updateSelected')} <span className="button-count">{selectedSet.size}</span>
        </button>
      </div>

      {!updates.length ? (
        <div className="empty-state">
          <span className="empty-icon" aria-hidden="true">✓</span>
          <strong>{t('updates.emptyTitle')}</strong>
          <span>{t('updates.emptyText')}</span>
        </div>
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
            <select
              className="select-input"
              aria-label={t('filter.source')}
              value={provider}
              onChange={(event) => setProvider(event.target.value)}
            >
              <option value="all">{t('filter.allSources')}</option>
              {providers.map((id) => <option key={id} value={id}>{PROVIDER_NAMES[id] || id}</option>)}
            </select>
            {isFiltered && <span className="subtle-count">{t('filter.shown', { shown: visible.length, total: updates.length })}</span>}
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th className="check-column">
                    <input
                      aria-label={allSelected ? t('updates.clearAll') : t('updates.selectAll')}
                      type="checkbox"
                      checked={allSelected}
                      onChange={() => onToggleAll(visible.map((item) => item.id))}
                      disabled={busy || !visible.length}
                    />
                  </th>
                  <th>{t('updates.colApp')}</th>
                  <th>{t('updates.colId')}</th>
                  <th>{t('updates.colSource')}</th>
                  <th>{t('updates.colInstalled')}</th>
                  <th>{t('updates.colNew')}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => (
                  <tr key={item.id}>
                    <td className="check-column">
                      <input
                        aria-label={t('updates.select', { name: item.name })}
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
            {!visible.length && <p className="section-placeholder table-note">{t('updates.noMatch')}</p>}
          </div>
        </>
      )}
    </section>
  );
}
