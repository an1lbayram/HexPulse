import { useEffect, useMemo, useRef, useState } from 'react';
import ActivityLog from './components/ActivityLog.jsx';
import BackupPanel from './components/BackupPanel.jsx';
import DeveloperTools from './components/DeveloperTools.jsx';
import InstalledApps from './components/InstalledApps.jsx';
import OperationStatus from './components/OperationStatus.jsx';
import StorePanel from './components/StorePanel.jsx';
import UpdatesTable from './components/UpdatesTable.jsx';
import CreditLink from './components/CreditLink.jsx';
import {
  LanguageContext, readStoredLanguage, storeLanguage, useI18n,
} from './i18n.js';

const TABS = Object.freeze(['updates', 'store', 'installed', 'backup']);
const CANCELLABLE = new Set(['selfUpdate', 'install', 'uninstall', 'import']);

// pip upgrades run in the global Python environment one package at a time and
// can break other packages' pinned dependencies, so they start unselected.
function isSelectedByDefault(item) {
  return item.provider !== 'pip';
}

function Dashboard() {
  const { lang, setLang, t } = useI18n();
  const desktopApi = typeof window === 'undefined' ? null : window.hexpulse;
  const [tab, setTab] = useState('updates');
  const [version, setVersion] = useState(desktopApi ? '…' : '—');
  const [tools, setTools] = useState([]);
  const [updates, setUpdates] = useState([]);
  const [selected, setSelected] = useState([]);
  const [logs, setLogs] = useState([]);
  const [warning, setWarning] = useState('');
  const [info, setInfo] = useState('');
  const [summary, setSummary] = useState(null);
  const [activeOperation, setActiveOperationState] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [progress, setProgress] = useState(null);
  const [completedUpdates, setCompletedUpdates] = useState([]);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [adminStatus, setAdminStatus] = useState(null);
  const [relaunching, setRelaunching] = useState(false);
  const [latest, setLatest] = useState(null);
  const [checkingLatest, setCheckingLatest] = useState(false);
  const [activeKey, setActiveKey] = useState(null);
  const [storeResults, setStoreResults] = useState(null);
  const [installedList, setInstalledList] = useState(null);
  const operationRef = useRef(null);
  const busy = activeOperation !== null;
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const needsAdminNotice = adminStatus?.isAdmin === false
    && updates.some((item) => item.provider === 'choco' && selectedSet.has(item.id));
  const errorText = (error) => (error instanceof Error ? error.message : t('app.unexpectedError'));

  function setActiveOperation(kind) {
    operationRef.current = kind;
    setActiveOperationState(kind);
  }

  useEffect(() => {
    if (!desktopApi) return undefined;

    desktopApi.app.getVersion()
      .then(setVersion)
      .catch(() => setVersion('—'));
    desktopApi.app.getAdminStatus?.()
      .then(setAdminStatus)
      .catch(() => setAdminStatus(null));

    return desktopApi.tools.onProgress((event) => {
      if (typeof event?.message === 'string') {
        setLogs((items) => [...items.slice(-249), event.message.trimEnd()].filter(Boolean));
      }
      if (event?.phase === 'update-item-complete') {
        setCompletedUpdates((items) => [
          ...items,
          {
            packageId: event.packageId,
            packageName: event.packageName,
            provider: event.provider,
            success: event.success,
          },
        ]);
      }
      if (event?.phase?.startsWith('scan')) {
        setProgress(event);
      } else if (event?.phase?.startsWith('update') && operationRef.current === 'update') {
        setProgress((current) => ({ ...current, ...event }));
      }
    });
  }, [desktopApi]);

  useEffect(() => {
    const updateScrollButton = () => setShowScrollTop(window.scrollY > 320);
    updateScrollButton();
    window.addEventListener('scroll', updateScrollButton, { passive: true });
    return () => window.removeEventListener('scroll', updateScrollButton);
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') document.documentElement.lang = lang;
  }, [lang]);

  // Runs one main-process operation at a time and reports its error.
  async function run(kind, task) {
    if (!desktopApi || operationRef.current) return undefined;
    setActiveOperation(kind);
    setWarning('');
    setInfo('');
    try {
      return await task();
    } catch (error) {
      setWarning(errorText(error));
      return undefined;
    } finally {
      setActiveOperation(null);
      setCancelling(false);
      setActiveKey(null);
    }
  }

  async function checkLatest(force = false) {
    if (!desktopApi?.devTools?.checkLatest) return;
    setCheckingLatest(true);
    try {
      setLatest(await desktopApi.devTools.checkLatest({ force }));
    } catch (error) {
      setWarning(errorText(error));
    } finally {
      setCheckingLatest(false);
    }
  }

  async function scan() {
    setSummary(null);
    setLogs([]);
    setCompletedUpdates([]);
    setProgress({ phase: 'scan', message: t('operation.starting') });
    const result = await run('scan', () => desktopApi.tools.scan());
    setProgress(null);
    if (!result) return;
    const foundUpdates = result.updates || [];
    setTools(result.tools || []);
    setUpdates(foundUpdates);
    setSelected(foundUpdates.filter(isSelectedByDefault).map((item) => item.id));
    setWarning(result.warning || '');
    checkLatest(false);
  }

  async function update(ids) {
    if (!ids.length) return;
    setSummary(null);
    setCompletedUpdates([]);
    setProgress({
      phase: 'update-start',
      current: 0,
      completed: 0,
      total: ids.length,
      packagePercent: null,
      startedAt: Date.now(),
    });
    const result = await run('update', () => desktopApi.tools.update(ids));
    if (result) setSummary(result);
    else setProgress(null);
  }

  async function cancelOperation() {
    if (!desktopApi?.tools?.cancel || cancelling) return;
    setCancelling(true);
    try {
      await desktopApi.tools.cancel();
    } catch (error) {
      setWarning(errorText(error));
      setCancelling(false);
    }
  }

  async function relaunchAsAdmin() {
    if (!desktopApi?.app?.relaunchAsAdmin || relaunching) return;
    setRelaunching(true);
    try {
      const result = await desktopApi.app.relaunchAsAdmin();
      if (!result?.relaunched) setWarning(result?.reason || t('app.adminDenied'));
    } catch (error) {
      setWarning(errorText(error));
    } finally {
      setRelaunching(false);
    }
  }

  async function selfUpdateTool(tool) {
    setActiveKey(tool.id);
    const result = await run('selfUpdate', () => desktopApi.devTools.selfUpdate(tool.id));
    if (result?.success) setInfo(t('tools.selfUpdated', { name: tool.name }));
  }

  async function openDownload(tool) {
    try {
      await desktopApi?.devTools?.openDownload(tool.id);
    } catch (error) {
      setWarning(errorText(error));
    }
  }

  async function searchStore(query) {
    const result = await run('search', () => desktopApi.store.search(query));
    if (result) setStoreResults(result.packages || []);
  }

  async function installPackage(item) {
    setActiveKey(item.key);
    const result = await run('install', () => desktopApi.store.install(item.key));
    if (result?.success) setInfo(t('store.installed', { name: item.name }));
  }

  async function loadInstalled() {
    const result = await run('list', () => desktopApi.installed.list());
    if (result) setInstalledList(result);
  }

  async function uninstallPackage(item) {
    setActiveKey(item.key);
    const result = await run('uninstall', () => desktopApi.installed.uninstall(item.key, lang));
    if (result?.success) {
      setInfo(t('installed.uninstalled', { name: item.name }));
      setInstalledList((list) => (list
        ? { ...list, packages: list.packages.filter((entry) => entry.key !== item.key) }
        : list));
    }
  }

  async function exportBackup() {
    const result = await run('export', () => desktopApi.backup.exportPackages(lang));
    if (result?.success) setInfo(t('backup.exported', { path: result.filePath }));
  }

  async function importBackup() {
    const result = await run('import', () => desktopApi.backup.importPackages(lang));
    if (result?.success) setInfo(t('backup.imported', { count: result.count }));
  }

  function toggle(id) {
    setSelected((items) => items.includes(id)
      ? items.filter((item) => item !== id)
      : [...items, id]);
  }

  function toggleAll(visibleIds = updates.map((item) => item.id)) {
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedSet.has(id));
    setSelected((items) => (allSelected
      ? items.filter((id) => !visibleIds.includes(id))
      : [...new Set([...items, ...visibleIds])]));
  }

  function scrollToTop() {
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    window.scrollTo({ top: 0, behavior });
  }

  const shownWarning = warning || (desktopApi ? '' : t('app.desktopOnly'));

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">H</span>
          <div className="brand-copy">
            <a className="brand-name" href="#" aria-label={t('app.homeLabel')}>HexPulse</a>
            <CreditLink placement="header" />
          </div>
        </div>
        <div className="topbar-actions">
          {adminStatus?.isAdmin && <span className="admin-pill">{t('app.admin')}</span>}
          {adminStatus?.canRelaunch && (
            <button
              className="button admin-button"
              type="button"
              onClick={relaunchAsAdmin}
              disabled={busy || relaunching}
              title={t('app.relaunchTitle')}
            >
              <span aria-hidden="true">⛨</span>
              {relaunching ? t('app.relaunchWaiting') : t('app.relaunch')}
            </button>
          )}
          <button
            className="button language-button"
            type="button"
            aria-label={`${t('app.language')}: ${t('app.languageSwitch')}`}
            onClick={() => setLang(lang === 'tr' ? 'en' : 'tr')}
          >
            {lang === 'tr' ? 'EN' : 'TR'}
          </button>
          <span className="version-pill">{t('app.version', { version })}</span>
        </div>
      </header>

      <div className="dashboard">
        <nav className="tabs" role="tablist" aria-label={t('tabs.label')}>
          {TABS.map((id) => (
            <button
              key={id}
              id={`tab-${id}`}
              className={`tab${tab === id ? ' is-active' : ''}`}
              type="button"
              role="tab"
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              onClick={() => setTab(id)}
            >
              {t(`tabs.${id}`)}
            </button>
          ))}
        </nav>

        {shownWarning && <div className="notice" role="alert">{shownWarning}</div>}
        {info && <div className="notice notice-success" role="status">{info}</div>}
        {CANCELLABLE.has(activeOperation) && (
          <div className="notice notice-info running-bar" role="status">
            <span>{t('hero.busy')}</span>
            <button className="button button-danger" type="button" onClick={cancelOperation} disabled={cancelling}>
              {cancelling ? t('operation.cancelling') : t('operation.cancel')}
            </button>
          </div>
        )}

        <div id="panel-updates" role="tabpanel" aria-labelledby="tab-updates" hidden={tab !== 'updates'}>
          <section className="hero">
            <div className="hero-copy">
              <p className="eyebrow"><span className="live-dot" /> {t('hero.eyebrow')}</p>
              <h1>{t('hero.title')}<br /><span>{t('hero.titleAccent')}</span></h1>
              <p className="hero-description">{t('hero.description')}</p>
            </div>
            <button className="button button-primary scan-button" onClick={scan} disabled={!desktopApi || busy}>
              <span aria-hidden="true">{busy ? '◌' : '↻'}</span>
              {busy ? t('hero.busy') : t('hero.scan')}
            </button>
          </section>

          {needsAdminNotice && (
            <div className="notice notice-info" role="status">
              {t('app.chocoNotice')}
              {adminStatus.canRelaunch ? t('app.chocoRelaunch') : t('app.chocoManual')}
            </div>
          )}

          <div className="overview">
            <article className="overview-card">
              <span className="overview-icon icon-green" aria-hidden="true">↻</span>
              <div><span className="overview-label">{t('overview.pending')}</span><strong>{updates.length}</strong></div>
            </article>
            <article className="overview-card">
              <span className="overview-icon icon-blue" aria-hidden="true">⌘</span>
              <div><span className="overview-label">{t('overview.tools')}</span><strong>{tools.filter((tool) => tool.installed).length}{tools.length > 0 && <small> / {tools.length}</small>}</strong></div>
            </article>
            <article className="overview-card">
              <span className="overview-icon icon-violet" aria-hidden="true">✓</span>
              <div><span className="overview-label">{t('overview.selected')}</span><strong>{selected.length}</strong></div>
            </article>
          </div>

          <UpdatesTable
            updates={updates}
            selectedSet={selectedSet}
            busy={busy}
            onToggle={toggle}
            onToggleAll={toggleAll}
            onUpdate={() => update(selected)}
          />
          <DeveloperTools
            tools={tools}
            latest={latest}
            checking={checkingLatest}
            busy={busy}
            activeToolId={activeOperation === 'selfUpdate' ? activeKey : null}
            onCheckLatest={desktopApi ? () => checkLatest(true) : undefined}
            onSelfUpdate={desktopApi ? selfUpdateTool : undefined}
            onOpenDownload={desktopApi ? openDownload : undefined}
          />
          <OperationStatus
            busy={activeOperation === 'scan' || activeOperation === 'update'}
            progress={progress}
            summary={summary}
            completedUpdates={completedUpdates}
            onCancel={activeOperation === 'update' ? cancelOperation : undefined}
            cancelling={cancelling}
          />
        </div>

        <div id="panel-store" role="tabpanel" aria-labelledby="tab-store" hidden={tab !== 'store'}>
          <StorePanel
            results={storeResults}
            busy={busy}
            searching={activeOperation === 'search'}
            installingKey={activeOperation === 'install' ? activeKey : null}
            disabled={!desktopApi}
            onSearch={searchStore}
            onInstall={installPackage}
          />
        </div>

        <div id="panel-installed" role="tabpanel" aria-labelledby="tab-installed" hidden={tab !== 'installed'}>
          <InstalledApps
            list={installedList}
            busy={busy}
            loading={activeOperation === 'list'}
            removingKey={activeOperation === 'uninstall' ? activeKey : null}
            disabled={!desktopApi}
            onLoad={loadInstalled}
            onUninstall={uninstallPackage}
          />
        </div>

        <div id="panel-backup" role="tabpanel" aria-labelledby="tab-backup" hidden={tab !== 'backup'}>
          <BackupPanel
            busy={busy}
            running={['export', 'import'].includes(activeOperation) ? activeOperation : null}
            disabled={!desktopApi}
            onExport={exportBackup}
            onImport={importBackup}
          />
        </div>

        <ActivityLog logs={logs} />

        <footer className="app-footer">
          <span>{t('app.footerTool')}</span>
          <span>{t('app.footerWinget')}</span>
          <CreditLink placement="footer" live />
        </footer>
      </div>
      <button
        className={`scroll-up-button${showScrollTop ? ' is-visible' : ''}`}
        type="button"
        aria-label={t('app.scrollTop')}
        aria-hidden={!showScrollTop}
        tabIndex={showScrollTop ? 0 : -1}
        onClick={scrollToTop}
      >
        <span aria-hidden="true">↑</span>
      </button>
    </main>
  );
}

export default function App() {
  const [lang, setLangState] = useState(() => (typeof window === 'undefined' ? 'tr' : readStoredLanguage()));
  const value = useMemo(() => ({
    lang,
    setLang: (next) => {
      setLangState(next);
      storeLanguage(next);
    },
  }), [lang]);
  return (
    <LanguageContext.Provider value={value}>
      <Dashboard />
    </LanguageContext.Provider>
  );
}
