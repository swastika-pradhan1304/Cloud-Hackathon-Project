import { useCallback, useEffect, useState } from 'react';
import { api } from './api/client.js';
import AuthPage from './components/AuthPage.jsx';
import TenantSetupPage from './components/TenantSetupPage.jsx';
import Sidebar from './components/Sidebar.jsx';
import StorageQuotaCard from './components/StorageQuotaCard.jsx';
import FileUploadCard from './components/FileUploadCard.jsx';
import FileTable from './components/FileTable.jsx';
import ActivityList from './components/ActivityList.jsx';
import ShareModal from './components/ShareModal.jsx';
import VersionsModal from './components/VersionsModal.jsx';
import TenantMembersView from './components/TenantMembersView.jsx';

const TOKEN_KEY = 'campusdrive_token';
const TENANT_KEY = 'campusdrive_tenant_id';

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [user, setUser] = useState(null);
  const [tenants, setTenants] = useState([]);
  const [activeTenantId, setActiveTenantId] = useState(
    () => localStorage.getItem(TENANT_KEY) || ''
  );
  const [initializing, setInitializing] = useState(Boolean(token));
  const [showTenantSetup, setShowTenantSetup] = useState(false);

  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [usage, setUsage] = useState(null);
  const [files, setFiles] = useState([]);
  const [activities, setActivities] = useState([]);
  const [members, setMembers] = useState([]);
  const [memberTenantDetails, setMemberTenantDetails] = useState(null);

  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyFileId, setBusyFileId] = useState('');
  const [banner, setBanner] = useState({ type: '', text: '' });

  const [shareState, setShareState] = useState(null);
  const [versionsState, setVersionsState] = useState(null);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [restoringVersionId, setRestoringVersionId] = useState('');

  const activeTenant =
    tenants.find((t) => t.id === activeTenantId) || tenants[0] || null;

  const handleLogout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TENANT_KEY);
    setToken('');
    setUser(null);
    setTenants([]);
    setActiveTenantId('');
    setFiles([]);
    setActivities([]);
    setUsage(null);
    setMembers([]);
    setBanner({ type: '', text: '' });
  }, []);

  // Restore session on initial load
  useEffect(() => {
    if (!token) {
      setInitializing(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await api.getMe(token);
        if (cancelled) return;
        setUser(res.user);
        setTenants(res.tenants || []);
        if (res.tenants?.length > 0) {
          const saved = localStorage.getItem(TENANT_KEY);
          const validSaved = res.tenants.find((t) => t.id === saved);
          const nextId = validSaved ? validSaved.id : res.tenants[0].id;
          setActiveTenantId(nextId);
          localStorage.setItem(TENANT_KEY, nextId);
        }
      } catch {
        if (!cancelled) handleLogout();
      } finally {
        if (!cancelled) setInitializing(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token, handleLogout]);

  const loadWorkspaceData = useCallback(async () => {
    if (!token || !activeTenant?.id) return;
    setLoadingWorkspace(true);

    try {
      const [usageRes, filesRes, activitiesRes, membersRes] = await Promise.all([
        api.getTenantUsage(token, activeTenant.id),
        api.listFiles(token, activeTenant.id),
        api.listActivities(token, activeTenant.id, 30),
        api.getTenantMembers(token, activeTenant.id),
      ]);

      setUsage(usageRes.usage);
      setFiles(filesRes.files || []);
      setActivities(activitiesRes.activities || []);
      setMembers(membersRes.members || []);
      setMemberTenantDetails(membersRes.tenant || activeTenant);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoadingWorkspace(false);
    }
  }, [token, activeTenant]);

  useEffect(() => {
    if (token && activeTenant?.id && !showTenantSetup) {
      loadWorkspaceData();
    }
  }, [token, activeTenant?.id, showTenantSetup, loadWorkspaceData]);

  function handleAuthSuccess(res) {
    localStorage.setItem(TOKEN_KEY, res.token);
    setToken(res.token);
    setUser(res.user);
    setTenants(res.tenants || []);
    if (res.tenants?.length > 0) {
      setActiveTenantId(res.tenants[0].id);
      localStorage.setItem(TENANT_KEY, res.tenants[0].id);
    }
    setShowTenantSetup(false);
    setBanner({ type: '', text: '' });
  }

  function handleTenantReady(newTenant) {
    setTenants((prev) => {
      const exists = prev.some((t) => t.id === newTenant.id);
      return exists ? prev : [...prev, newTenant];
    });
    setActiveTenantId(newTenant.id);
    localStorage.setItem(TENANT_KEY, newTenant.id);
    setShowTenantSetup(false);
    setActiveTab('dashboard');
    setBanner({
      type: 'success',
      text: `Switched to workspace: ${newTenant.name}.`,
    });
  }

  function handleSelectTenant(tenantId) {
    setActiveTenantId(tenantId);
    localStorage.setItem(TENANT_KEY, tenantId);
    setBanner({ type: '', text: '' });
  }

  async function handleUpload(file) {
    if (!activeTenant) return false;
    setUploading(true);
    setBanner({ type: '', text: '' });

    try {
      const res = await api.uploadFile(token, activeTenant.id, file);
      setBanner({ type: 'success', text: res.message });
      await loadWorkspaceData();
      return true;
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
      return false;
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(file, versionId = null, versionNumber = null) {
    if (!activeTenant) return;
    setBusyFileId(file.id);
    setBanner({ type: '', text: '' });

    try {
      await api.downloadFile(token, activeTenant.id, file.id, file.name, versionId);
      setBanner({
        type: 'success',
        text: versionNumber
          ? `Downloaded ${file.name} (v${versionNumber}).`
          : `Downloaded ${file.name}.`,
      });
      await loadWorkspaceData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusyFileId('');
    }
  }

  async function handleDelete(file) {
    if (!activeTenant) return;
    const confirmed = window.confirm(
      `Delete "${file.name}" and all of its retained versions? This will immediately free storage.`
    );
    if (!confirmed) return;

    setBusyFileId(file.id);
    setBanner({ type: '', text: '' });

    try {
      const res = await api.deleteFile(token, activeTenant.id, file.id);
      setBanner({ type: 'success', text: res.message });
      await loadWorkspaceData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusyFileId('');
    }
  }

  async function handleShare(file) {
    if (!activeTenant) return;
    setBusyFileId(file.id);
    setBanner({ type: '', text: '' });

    try {
      const res = await api.createShareLink(token, activeTenant.id, file.id);
      setShareState({ fileName: file.name, shareInfo: res.share });
      await loadWorkspaceData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusyFileId('');
    }
  }

  async function handleViewVersions(file) {
    if (!activeTenant) return;
    setVersionsLoading(true);
    setVersionsState(null);
    setBanner({ type: '', text: '' });

    try {
      const res = await api.listVersions(token, activeTenant.id, file.id);
      setVersionsState(res);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setVersionsLoading(false);
    }
  }

  async function handleRestoreVersion(fileId, versionId) {
    if (!activeTenant) return;
    setRestoringVersionId(versionId);
    setBanner({ type: '', text: '' });

    try {
      const res = await api.restoreVersion(token, activeTenant.id, fileId, versionId);
      setBanner({ type: 'success', text: res.message });
      const refreshed = await api.listVersions(token, activeTenant.id, fileId);
      setVersionsState(refreshed);
      await loadWorkspaceData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setRestoringVersionId('');
    }
  }

  if (initializing) {
    return (
      <div className="center-page">
        <div className="card">Loading CampusDrive...</div>
      </div>
    );
  }

  if (!token || !user) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />;
  }

  if (tenants.length === 0 || showTenantSetup) {
    return (
      <TenantSetupPage
        token={token}
        user={user}
        hasExistingTenants={tenants.length > 0}
        onTenantReady={handleTenantReady}
        onCancel={() => setShowTenantSetup(false)}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="app-layout">
      <Sidebar
        user={user}
        tenants={tenants}
        activeTenant={activeTenant}
        activeTab={activeTab}
        isOpen={sidebarOpen}
        onSelectTab={setActiveTab}
        onSelectTenant={handleSelectTenant}
        onOpenTenantSetup={() => setShowTenantSetup(true)}
        onCloseMobile={() => setSidebarOpen(false)}
        onLogout={handleLogout}
      />

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-outline btn-sm mobile-menu-btn"
              onClick={() => setSidebarOpen((open) => !open)}
            >
              Menu
            </button>
            <div>
              <strong style={{ fontSize: '1rem' }}>{activeTenant?.name}</strong>
              <span className="muted-text" style={{ marginLeft: '8px' }}>
                {activeTenant?.type}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadWorkspaceData}
            disabled={loadingWorkspace}
          >
            {loadingWorkspace ? 'Refreshing...' : 'Refresh'}
          </button>
        </header>

        <main className="main-content">
          {banner.text && (
            <div
              className={`alert ${
                banner.type === 'error' ? 'alert-error' : 'alert-success'
              }`}
            >
              {banner.text}
            </div>
          )}

          {activeTab === 'dashboard' && (
            <>
              <StorageQuotaCard tenant={activeTenant} usage={usage} />
              <FileUploadCard onUpload={handleUpload} uploading={uploading} />
              <FileTable
                files={files}
                currentUser={user}
                userRole={activeTenant?.role}
                busyFileId={busyFileId}
                onDownload={(file) => handleDownload(file)}
                onShare={handleShare}
                onViewVersions={handleViewVersions}
                onDelete={handleDelete}
              />
              <ActivityList
                activities={activities.slice(0, 10)}
                title="Recent Activities"
              />
            </>
          )}

          {activeTab === 'files' && (
            <>
              <FileUploadCard onUpload={handleUpload} uploading={uploading} />
              <FileTable
                files={files}
                currentUser={user}
                userRole={activeTenant?.role}
                busyFileId={busyFileId}
                onDownload={(file) => handleDownload(file)}
                onShare={handleShare}
                onViewVersions={handleViewVersions}
                onDelete={handleDelete}
              />
            </>
          )}

          {activeTab === 'activities' && (
            <ActivityList activities={activities} title="Workspace Activity Logs" />
          )}

          {activeTab === 'members' && (
            <TenantMembersView
              tenant={memberTenantDetails || activeTenant}
              members={members}
            />
          )}
        </main>
      </div>

      <ShareModal
        shareInfo={shareState?.shareInfo}
        fileName={shareState?.fileName}
        onClose={() => setShareState(null)}
      />

      <VersionsModal
        data={versionsState}
        loading={versionsLoading}
        restoringId={restoringVersionId}
        onDownloadVersion={(file, versionId, versionNumber) =>
          handleDownload(file, versionId, versionNumber)
        }
        onRestoreVersion={handleRestoreVersion}
        onClose={() => setVersionsState(null)}
      />
    </div>
  );
}
