export default function Sidebar({
  user,
  tenants,
  activeTenant,
  activeTab,
  isOpen,
  onSelectTab,
  onSelectTenant,
  onOpenTenantSetup,
  onCloseMobile,
  onLogout,
}) {
  const navItems = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'files', label: 'Files' },
    { id: 'activities', label: 'Activity Logs' },
    { id: 'members', label: 'Members & Invite' },
  ];

  return (
    <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
      <div className="brand-header">
        <span className="brand-badge">CD</span>
        <div>
          <h1 className="brand-title">CampusDrive</h1>
        </div>
      </div>

      <div className="sidebar-section">
        <label className="sidebar-label" htmlFor="tenant-switcher">
          Active Workspace
        </label>
        <select
          id="tenant-switcher"
          className="form-select"
          value={activeTenant?.id || ''}
          onChange={(e) => {
            onSelectTenant(e.target.value);
            onCloseMobile();
          }}
        >
          {tenants.map((tenant) => (
            <option key={tenant.id} value={tenant.id}>
              {tenant.name} ({tenant.role})
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          style={{ width: '100%', marginTop: '8px' }}
          onClick={() => {
            onOpenTenantSetup();
            onCloseMobile();
          }}
        >
          + Create or Join Tenant
        </button>
      </div>

      <div className="sidebar-section">
        <span className="sidebar-label">Navigation</span>
        <nav className="nav-list">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-button ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>

      <div className="sidebar-footer">
        <div style={{ marginBottom: '10px' }}>
          <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{user?.name}</div>
          <div className="muted-text" style={{ fontSize: '0.8rem' }}>
            {user?.email}
          </div>
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          style={{ width: '100%' }}
          onClick={onLogout}
        >
          Log Out
        </button>
      </div>
    </aside>
  );
}
