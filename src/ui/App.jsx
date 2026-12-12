import { useEffect, useMemo, useState } from 'react';
import ActivityLog from './components/ActivityLog.jsx';
import DeveloperTools from './components/DeveloperTools.jsx';
import OperationStatus from './components/OperationStatus.jsx';
import UpdatesTable from './components/UpdatesTable.jsx';
import CreditLink from './components/CreditLink.jsx';

// pip upgrades run in the global Python environment one package at a time and
// can break other packages' pinned dependencies, so they start unselected.
function isSelectedByDefault(item) {
  return item.provider !== 'pip';
}

function getErrorMessage(error) {
  return error instanceof Error ? error.message : 'Beklenmeyen bir hata oluştu.';
}

export default function App() {
  const desktopApi = typeof window === 'undefined' ? null : window.hexpulse;
  const [version, setVersion] = useState(desktopApi ? '…' : '—');
  const [tools, setTools] = useState([]);
  const [updates, setUpdates] = useState([]);
  const [selected, setSelected] = useState([]);
  const [logs, setLogs] = useState([]);
  const [warning, setWarning] = useState(desktopApi
    ? ''
    : 'Tarama ve güncelleme işlemleri yalnızca Windows masaüstü uygulamasında kullanılabilir.');
  const [summary, setSummary] = useState(null);
  const [busy, setBusy] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [progress, setProgress] = useState(null);
  const [completedUpdates, setCompletedUpdates] = useState([]);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [adminStatus, setAdminStatus] = useState(null);
  const [relaunching, setRelaunching] = useState(false);
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const needsAdminNotice = adminStatus?.isAdmin === false
    && updates.some((item) => item.provider === 'choco' && selectedSet.has(item.id));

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
      } else if (event?.phase?.startsWith('update')) {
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

  async function scan() {
    if (!desktopApi) return;
    setBusy(true);
    setSummary(null);
    setWarning('');
    setLogs([]);
    setCompletedUpdates([]);
    setProgress({ phase: 'scan', message: 'Tarama başlatılıyor…' });
    try {
      const result = await desktopApi.tools.scan();
      const foundUpdates = result.updates || [];
      setTools(result.tools || []);
      setUpdates(foundUpdates);
      setSelected(foundUpdates.filter(isSelectedByDefault).map((item) => item.id));
      setWarning(result.warning || '');
      setProgress(null);
    } catch (error) {
      setWarning(getErrorMessage(error));
      setProgress(null);
    } finally {
      setBusy(false);
    }
  }

  async function update(ids) {
    if (!desktopApi || !ids.length) return;
    setBusy(true);
    setUpdating(true);
    setCancelling(false);
    setSummary(null);
    setWarning('');
    setCompletedUpdates([]);
    setProgress({
      phase: 'update-start',
      current: 0,
      completed: 0,
      total: ids.length,
      packagePercent: null,
      startedAt: Date.now(),
    });
    try {
      setSummary(await desktopApi.tools.update(ids));
    } catch (error) {
      setWarning(getErrorMessage(error));
      setProgress(null);
    } finally {
      setBusy(false);
      setUpdating(false);
      setCancelling(false);
    }
  }

  async function cancelUpdate() {
    if (!desktopApi?.tools?.cancel || cancelling) return;
    setCancelling(true);
    try {
      await desktopApi.tools.cancel();
    } catch (error) {
      setWarning(getErrorMessage(error));
      setCancelling(false);
    }
  }

  async function relaunchAsAdmin() {
    if (!desktopApi?.app?.relaunchAsAdmin || relaunching) return;
    setRelaunching(true);
    try {
      const result = await desktopApi.app.relaunchAsAdmin();
      if (!result?.relaunched) setWarning(result?.reason || 'Yönetici izni verilmedi.');
    } catch (error) {
      setWarning(getErrorMessage(error));
    } finally {
      setRelaunching(false);
    }
  }

  function toggle(id) {
    setSelected((items) => items.includes(id)
      ? items.filter((item) => item !== id)
      : [...items, id]);
  }

  function toggleAll() {
    const allSelected = updates.length > 0 && updates.every((item) => selectedSet.has(item.id));
    setSelected(allSelected ? [] : updates.map((item) => item.id));
  }

  function scrollToTop() {
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    window.scrollTo({ top: 0, behavior });
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">H</span>
          <div className="brand-copy">
            <a className="brand-name" href="#" aria-label="HexPulse ana sayfa">HexPulse</a>
            <CreditLink placement="header" />
          </div>
        </div>
        <div className="topbar-actions">
          {adminStatus?.isAdmin && <span className="admin-pill">Yönetici</span>}
          {adminStatus?.canRelaunch && (
            <button
              className="button admin-button"
              type="button"
              onClick={relaunchAsAdmin}
              disabled={busy || relaunching}
              title="Yönetici izni isteyen güncellemeler için HexPulse'u tek bir UAC onayıyla yeniden başlatır"
            >
              <span aria-hidden="true">⛨</span>
              {relaunching ? 'Onay bekleniyor…' : 'Yönetici olarak başlat'}
            </button>
          )}
          <span className="version-pill">Sürüm {version}</span>
        </div>
      </header>

      <div className="dashboard">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow"><span className="live-dot" /> SİSTEM BAKIMI</p>
            <h1>Her şey güncel<br /><span>ve kontrol altında.</span></h1>
            <p className="hero-description">
              Uygulamalarınızı tarayın, bekleyen güncellemeleri görün ve tek tıkla yükleyin.
            </p>
          </div>
          <button className="button button-primary scan-button" onClick={scan} disabled={!desktopApi || busy}>
            <span aria-hidden="true">{busy ? '◌' : '↻'}</span>
            {busy ? 'İşlem sürüyor…' : 'Şimdi tara'}
          </button>
        </section>

        {warning && <div className="notice" role="alert">{warning}</div>}
        {needsAdminNotice && (
          <div className="notice notice-info" role="status">
            Seçili Chocolatey güncellemeleri yönetici izni ister.
            {adminStatus.canRelaunch
              ? ' Başlamadan önce "Yönetici olarak başlat" ile HexPulse\'u yeniden açın; tek bir UAC onayı yeterli olur.'
              : ' HexPulse\'u yönetici olarak açın, yoksa bu güncellemeler başarısız olabilir.'}
          </div>
        )}

        <div className="overview">
          <article className="overview-card">
            <span className="overview-icon icon-green" aria-hidden="true">↻</span>
            <div><span className="overview-label">Güncelleme bekliyor</span><strong>{updates.length}</strong></div>
          </article>
          <article className="overview-card">
            <span className="overview-icon icon-blue" aria-hidden="true">⌘</span>
            <div><span className="overview-label">Geliştirici aracı</span><strong>{tools.filter((tool) => tool.installed).length}{tools.length > 0 && <small> / {tools.length}</small>}</strong></div>
          </article>
          <article className="overview-card">
            <span className="overview-icon icon-violet" aria-hidden="true">✓</span>
            <div><span className="overview-label">Seçili güncelleme</span><strong>{selected.length}</strong></div>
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
        <DeveloperTools tools={tools} />
        <OperationStatus
          busy={busy}
          progress={progress}
          summary={summary}
          completedUpdates={completedUpdates}
          onCancel={updating ? cancelUpdate : undefined}
          cancelling={cancelling}
        />
        <ActivityLog logs={logs} />

        <footer className="app-footer">
          <span>HexPulse · Yerel sistem bakım aracı</span>
          <span>Winget yönetici onayı gerektirebilir</span>
          <CreditLink placement="footer" live />
        </footer>
      </div>
      <button
        className={`scroll-up-button${showScrollTop ? ' is-visible' : ''}`}
        type="button"
        aria-label="Sayfanın başına dön"
        aria-hidden={!showScrollTop}
        tabIndex={showScrollTop ? 0 : -1}
        onClick={scrollToTop}
      >
        <span aria-hidden="true">↑</span>
      </button>
    </main>
  );
}
