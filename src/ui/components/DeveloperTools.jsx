import { useState } from 'react';
import { useI18n } from '../i18n.js';
import { matchesText } from './UpdatesTable.jsx';

// Main checks the same list before it runs anything.
export const SELF_UPDATABLE_TOOLS = Object.freeze(['npm', 'yarn', 'pip', 'pipx']);

function toolStatus(tool, latest) {
  if (!tool.installed) return 'missing';
  return latest?.[tool.id]?.outdated ? 'outdated' : 'installed';
}

export default function DeveloperTools({
  tools,
  latest = null,
  checking = false,
  busy = false,
  activeToolId = null,
  onCheckLatest,
  onSelfUpdate,
  onOpenDownload,
}) {
  const { lang, t } = useI18n();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const results = latest?.results || null;
  const visible = tools.filter((tool) => (status === 'all' || toolStatus(tool, results) === status
    || (status === 'installed' && toolStatus(tool, results) === 'outdated'))
    && matchesText(tool, query, ['name', 'id', 'version']));
  const checkedAt = latest?.checkedAt
    ? new Date(latest.checkedAt).toLocaleTimeString(lang === 'en' ? 'en-US' : 'tr-TR', { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <section className="panel">
      <div className="section-heading">
        <div className="section-title">
          <span className="section-icon icon-blue" aria-hidden="true">⌘</span>
          <div>
            <h2>{t('tools.title')}</h2>
            <p>{t('tools.description')}</p>
          </div>
        </div>
        <div className="heading-actions">
          {checkedAt && <span className="subtle-count">{t('tools.checkedAt', { time: checkedAt })}</span>}
          {onCheckLatest && (
            <button className="button" type="button" onClick={onCheckLatest} disabled={checking || !tools.length}>
              {checking ? t('tools.checking') : t('tools.checkLatest')}
            </button>
          )}
          <span className="subtle-count">{t('tools.detected', { count: tools.filter((tool) => tool.installed).length })}</span>
        </div>
      </div>
      {tools.length ? (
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
              aria-label={t('filter.status')}
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">{t('filter.allTools')}</option>
              <option value="installed">{t('filter.installed')}</option>
              <option value="outdated">{t('filter.outdated')}</option>
              <option value="missing">{t('filter.missing')}</option>
            </select>
          </div>
          <div className="tool-grid">
            {visible.map((tool) => {
              const info = results?.[tool.id];
              const state = toolStatus(tool, results);
              const canUpdate = tool.installed && SELF_UPDATABLE_TOOLS.includes(tool.id) && info?.outdated !== false;
              return (
                <article className={`tool-card${state === 'outdated' ? ' is-outdated' : ''}`} key={tool.id}>
                  <span className={`tool-status ${tool.installed ? 'is-installed' : ''}`} aria-hidden="true" />
                  <div className="tool-info">
                    <strong>{tool.name}</strong>
                    <span>{tool.installed ? tool.version : t('tools.notInstalled')}</span>
                    {info && (
                      <small className={state === 'outdated' ? 'tool-latest is-outdated' : 'tool-latest'}>
                        {!info.latest
                          ? t('tools.latestUnknown')
                          : state === 'outdated'
                            ? t('tools.outdated', { version: info.latest })
                            : tool.installed && info.outdated === false
                              ? `${t('tools.upToDate')} · ${info.latest}`
                              : t('tools.latest', { version: info.latest })}
                      </small>
                    )}
                    <span className="tool-actions">
                      {canUpdate && onSelfUpdate && (
                        <button className="link-button" type="button" onClick={() => onSelfUpdate(tool)} disabled={busy}>
                          {activeToolId === tool.id ? t('tools.updating') : t('tools.selfUpdate')}
                        </button>
                      )}
                      {onOpenDownload && (!tool.installed || state === 'outdated') && !canUpdate && (
                        <button className="link-button" type="button" onClick={() => onOpenDownload(tool)}>
                          {t('tools.download')} ↗
                        </button>
                      )}
                    </span>
                  </div>
                  <span className={`tool-badge ${tool.installed ? 'is-installed' : ''}`}>
                    {tool.installed ? t('tools.installed') : t('tools.missing')}
                  </span>
                </article>
              );
            })}
          </div>
          {!visible.length && <p className="section-placeholder">{t('tools.noMatch')}</p>}
        </>
      ) : (
        <p className="section-placeholder">{t('tools.placeholder')}</p>
      )}
    </section>
  );
}
