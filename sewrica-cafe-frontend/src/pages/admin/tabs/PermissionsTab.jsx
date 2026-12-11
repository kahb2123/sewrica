import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FiBookOpen,
  FiBox,
  FiCheck,
  FiChevronDown,
  FiCoffee,
  FiDollarSign,
  FiEdit2,
  FiGrid,
  FiLock,
  FiSearch,
  FiShield,
  FiTruck,
  FiUser,
  FiUsers,
  FiX,
} from 'react-icons/fi';
import { adminService, PAGE_ACCESS, PERMISSIONS } from '../../../services/api';
import { toast } from 'react-toastify';
import { useLanguage } from '../../../context/useLanguage';
import './PermissionsTab.css';

const ROLE_LABELS = {
  admin: 'Administrator',
  cashier: 'Cashier',
  chef: 'Chef',
  cook: 'Cook',
  customer: 'Customer',
  delivery: 'Delivery',
  supply_chain: 'Supply Chain',
  waiter: 'Waiter',
};

const ROLE_ICONS = {
  admin: FiShield,
  cashier: FiDollarSign,
  chef: FiCoffee,
  cook: FiCoffee,
  customer: FiUser,
  delivery: FiTruck,
  supply_chain: FiBox,
  waiter: FiCoffee,
};

const PAGE_LABELS = {
  adminDashboard: 'Admin - Dashboard',
  adminExpenses: 'Admin - Expenses',
  adminFinancials: 'Admin - Financials',
  adminIngredients: 'Admin - Ingredients',
  adminMaterials: 'Admin - Materials',
  adminMenu: 'Admin - Menu',
  adminOrders: 'Admin - Orders',
  adminPurchaseOrders: 'Admin - Purchase Orders',
  adminRecipes: 'Admin - Recipes',
  adminReports: 'Admin - Reports',
  adminStaff: 'Admin - Staff',
  adminStockAdjustments: 'Admin - Stock Adjustments',
  adminSuppliers: 'Admin - Suppliers',
  adminTax: 'Admin - Tax',
  adminUsers: 'Admin - Users',
  adminUom: 'Admin - Units of Measure',
  adminWasteRecords: 'Admin - Waste Records',
  staffDashboard: 'Staff - Dashboard',
  staffMaterials: 'Staff - Materials',
  staffOrderEntry: 'Staff - Order Entry',
  staffOrdersCooking: 'Staff - Cooking Orders',
  staffOrdersDelivery: 'Staff - Delivery Orders',
  staffProfile: 'Staff - Profile',
  staffStats: 'Staff - Statistics',
};

const PERMISSION_LABELS = {
  'expenses:manage': 'Manage Expenses',
  'financials:manage': 'Manage Financials',
  'financials:view': 'View Financials',
  'ingredients:manage': 'Manage Ingredients',
  'materials:manage': 'Manage Materials',
  'materials:request': 'Request Materials',
  'materials:view_all': 'View All Material Requests',
  'menu:manage': 'Manage Menu',
  'orders:accept': 'Accept Orders',
  'orders:all': 'Manage All Orders',
  'orders:assign_chef': 'Assign Chefs',
  'orders:assign_delivery': 'Assign Delivery',
  'orders:complete_cooking': 'Complete Cooking',
  'orders:complete_delivery': 'Complete Deliveries',
  'orders:create': 'Create Orders',
  'orders:reject': 'Reject Orders',
  'orders:start_cooking': 'Start Cooking',
  'orders:start_delivery': 'Start Deliveries',
  'orders:update_status': 'Update Order Status',
  'orders:view': 'View Orders',
  'orders:view_assigned': 'View Assigned Orders',
  'payments:process': 'Process Payments',
  'payments:view': 'View Payments',
  'purchase_orders:manage': 'Manage Purchase Orders',
  'recipes:manage': 'Manage Recipes',
  'reports:export': 'Export Reports',
  'reports:view': 'View Reports',
  'staff:create': 'Create Staff',
  'staff:delete': 'Delete Staff',
  'staff:task_complete': 'Complete Staff Tasks',
  'staff:tasks_view': 'View Staff Tasks',
  'staff:update': 'Update Staff',
  'staff:view': 'View Staff',
  'stock_adjustments:manage': 'Manage Stock Adjustments',
  'suppliers:manage': 'Manage Suppliers',
  'tax:manage': 'Manage Tax',
  'uom:manage': 'Manage Units of Measure',
  'waste_records:manage': 'Manage Waste Records',
};

const PERMISSION_DESCRIPTIONS = {
  'orders:create': 'Allows creating new orders.',
  'orders:view': 'Allows viewing orders.',
  'orders:all': 'Allows managing all orders.',
  'orders:assign_chef': 'Allows assigning chefs to orders.',
  'orders:assign_delivery': 'Allows assigning delivery staff.',
  'orders:update_status': 'Allows changing order status.',
  'orders:accept': 'Allows accepting assigned work.',
  'orders:reject': 'Allows rejecting assigned work.',
  'orders:start_cooking': 'Allows starting order preparation.',
  'orders:complete_cooking': 'Allows marking preparation complete.',
  'orders:start_delivery': 'Allows starting a delivery.',
  'orders:complete_delivery': 'Allows completing a delivery.',
  'orders:view_assigned': 'Allows viewing assigned orders.',
  'staff:task_complete': 'Allows completing staff tasks.',
  'staff:tasks_view': 'Allows viewing staff tasks.',
};

const PAGE_DOMAIN = {
  adminDashboard: 'staff',
  adminExpenses: 'finance',
  adminFinancials: 'finance',
  adminIngredients: 'inventory',
  adminMaterials: 'inventory',
  adminMenu: 'menu',
  adminOrders: 'orders',
  adminPurchaseOrders: 'inventory',
  adminRecipes: 'menu',
  adminReports: 'finance',
  adminStaff: 'staff',
  adminStockAdjustments: 'inventory',
  adminSuppliers: 'inventory',
  adminTax: 'finance',
  adminUsers: 'staff',
  adminUom: 'inventory',
  adminWasteRecords: 'inventory',
  staffDashboard: 'staff',
  staffMaterials: 'inventory',
  staffOrderEntry: 'orders',
  staffOrdersCooking: 'orders',
  staffOrdersDelivery: 'orders',
  staffProfile: 'staff',
  staffStats: 'staff',
};

const DOMAINS = [
  { id: 'orders', label: 'Orders & Kitchen', icon: FiCoffee },
  { id: 'menu', label: 'Menu & Recipes', icon: FiBookOpen },
  { id: 'inventory', label: 'Inventory & Supply Chain', icon: FiBox },
  { id: 'finance', label: 'Finance, Expenses & Tax', icon: FiDollarSign },
  { id: 'staff', label: 'Staff & Admin', icon: FiUsers },
];

const formatIdentifier = (value = '') =>
  value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_:-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

const getRoleLabel = (role) => ROLE_LABELS[role] || formatIdentifier(role);
const getPageLabel = (page) => PAGE_LABELS[page] || formatIdentifier(page);

const getPermissionLabel = (permission) => {
  if (PERMISSION_LABELS[permission]) return PERMISSION_LABELS[permission];
  const [domain, action] = permission.split(':');
  return `${formatIdentifier(action || permission)} ${formatIdentifier(domain || '')}`.trim();
};

const getPermissionDescription = (permission) =>
  PERMISSION_DESCRIPTIONS[permission] || `${getPermissionLabel(permission)} access.`;

const getPermissionDomain = (permission) => {
  if (permission.startsWith('orders:') || permission.startsWith('staff:task')) return 'orders';
  if (permission.startsWith('menu:') || permission.startsWith('recipes:')) return 'menu';
  if (
    /^(ingredients|materials|purchase_orders|stock_adjustments|waste_records|suppliers|uom):/.test(
      permission
    )
  ) {
    return 'inventory';
  }
  if (/^(expenses|financials|tax|reports|payments):/.test(permission)) return 'finance';
  return 'staff';
};

const getPageAccessCount = (pageAccess = {}) =>
  Object.values(pageAccess).reduce(
    (count, access) => count + Number(Boolean(access.canRead)) + Number(Boolean(access.canWrite)),
    0
  );

const getPageActions = (current = {}, target = {}) => {
  let canRead = Boolean(current.canRead);
  let canWrite = Boolean(current.canWrite);
  const nextRead = Boolean(target.canRead || target.canWrite);
  const nextWrite = Boolean(target.canWrite);
  const actions = [];

  if (!nextRead && canWrite) {
    actions.push('revoke_write');
    canWrite = false;
  }
  if (nextRead !== canRead) {
    actions.push(nextRead ? 'grant_read' : 'revoke_read');
    canRead = nextRead;
  }
  if (nextWrite !== canWrite) {
    actions.push(nextWrite ? 'grant_write' : 'revoke_write');
  }

  return actions;
};

const PermissionsTab = () => {
  const { t } = useLanguage();
  const [roleMap, setRoleMap] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedRoleName, setSelectedRoleName] = useState('');
  const [activeView, setActiveView] = useState('editor');
  const [permissionSearch, setPermissionSearch] = useState('');
  const [matrixSearch, setMatrixSearch] = useState('');
  const [matrixDomain, setMatrixDomain] = useState('all');
  const [permissionFilter, setPermissionFilter] = useState('all');
  const [expandedDomains, setExpandedDomains] = useState(
    () => new Set(DOMAINS.map((domain) => domain.id))
  );
  const [savingPages, setSavingPages] = useState(() => new Set());
  const [savingDomains, setSavingDomains] = useState(() => new Set());

  const fetchRoleMap = useCallback(async () => {
    try {
      setLoading(true);
      const data = await adminService.getRoleMap();
      setRoleMap(data);
      setSelectedRoleName((currentRole) =>
        data?.roles?.some((role) => role.role === currentRole)
          ? currentRole
          : data?.roles?.find((role) => role.role !== 'admin')?.role || data?.roles?.[0]?.role || ''
      );
    } catch (error) {
      console.error('Error fetching role map:', error);
      toast.error(error.message || t('Failed to load role map'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchRoleMap();
  }, [fetchRoleMap]);

  const selectedRole = roleMap?.roles?.find((role) => role.role === selectedRoleName);
  const pageKeys = useMemo(
    () => Object.keys(roleMap?.pageAccess || PAGE_ACCESS),
    [roleMap]
  );
  const permissionKeys = useMemo(
    () => [...new Set(Object.values(roleMap?.permissions || PERMISSIONS))].sort((a, b) => a.localeCompare(b)),
    [roleMap]
  );
  const sortedRoles = useMemo(
    () => [...(roleMap?.roles || [])].sort((a, b) => b.level - a.level || a.role.localeCompare(b.role)),
    [roleMap]
  );

  const refreshRoleMap = async () => {
    try {
      setRoleMap(await adminService.getRoleMap());
    } catch (error) {
      console.error('Error refreshing role map after a failed update:', error);
    }
  };

  const updateRoleAccessFromResponse = (roleName, page, response) => {
    const readRoles = response.pageAccess?.read;
    const writeRoles = response.pageAccess?.write;
    if (!Array.isArray(readRoles) || !Array.isArray(writeRoles)) return;

    setRoleMap((current) => {
      if (!current) return current;
      return {
        ...current,
        roles: current.roles.map((role) =>
          role.role === roleName
            ? {
                ...role,
                pageAccess: {
                  ...role.pageAccess,
                  [page]: {
                    canRead: readRoles.includes(roleName),
                    canWrite: writeRoles.includes(roleName),
                  },
                },
              }
            : role
        ),
      };
    });
  };

  const persistPageAccess = async (roleName, page, current, target) => {
    const actions = getPageActions(current, target);
    let response;
    for (const action of actions) {
      response = await adminService.updatePageAccess(roleName, page, action);
      if (!response?.success) {
        throw new Error(response?.message || t('Failed to update page access'));
      }
      updateRoleAccessFromResponse(roleName, page, response);
    }
  };

  const handlePageAccessToggle = async (page, type) => {
    if (!selectedRole || selectedRole.role === 'admin') return;

    const current = selectedRole.pageAccess?.[page] || {};
    const canRead = Boolean(current.canRead);
    const canWrite = Boolean(current.canWrite);
    const target =
      type === 'read'
        ? { canRead: !canRead, canWrite: canRead ? false : canWrite }
        : { canRead: canWrite ? canRead : true, canWrite: !canWrite };
    const pageKey = `${selectedRole.role}:${page}`;

    setSavingPages((currentPages) => new Set(currentPages).add(pageKey));
    try {
      await persistPageAccess(selectedRole.role, page, current, target);
      toast.success(t('Page access updated'));
    } catch (error) {
      toast.error(error.message || t('Failed to update page access'));
      await refreshRoleMap();
    } finally {
      setSavingPages((currentPages) => {
        const next = new Set(currentPages);
        next.delete(pageKey);
        return next;
      });
    }
  };

  const handleDomainAccess = async (domainId, pages, enable) => {
    if (!selectedRole || selectedRole.role === 'admin' || pages.length === 0) return;
    setSavingDomains((currentDomains) => new Set(currentDomains).add(domainId));
    try {
      for (const page of pages) {
        const current = selectedRole.pageAccess?.[page] || {};
        await persistPageAccess(selectedRole.role, page, current, {
          canRead: enable,
          canWrite: enable,
        });
      }
      toast.success(t(enable ? 'Category page access enabled' : 'Category page access cleared'));
    } catch (error) {
      toast.error(error.message || t('Failed to update category page access'));
      await refreshRoleMap();
    } finally {
      setSavingDomains((currentDomains) => {
        const next = new Set(currentDomains);
        next.delete(domainId);
        return next;
      });
    }
  };

  const allPermissions = selectedRole?.permissions || [];
  const grantedPermissions = new Set(allPermissions);
  const normalizedSearch = permissionSearch.trim().toLowerCase();
  const visibleDomains = DOMAINS.map((domain) => {
    const pages = pageKeys
      .filter((page) => (PAGE_DOMAIN[page] || 'staff') === domain.id)
      .filter((page) => {
        const access = selectedRole?.pageAccess?.[page] || {};
        if (permissionFilter === 'actions') return false;
        if (permissionFilter === 'granted' && !access.canRead && !access.canWrite) return false;
        return (
          !normalizedSearch ||
          getPageLabel(page).toLowerCase().includes(normalizedSearch) ||
          page.toLowerCase().includes(normalizedSearch)
        );
      });
    const permissions = permissionKeys
      .filter((permission) => getPermissionDomain(permission) === domain.id)
      .filter((permission) => {
        if (permissionFilter === 'pages') return false;
        if (permissionFilter === 'granted' && !grantedPermissions.has(permission)) return false;
        return (
          !normalizedSearch ||
          getPermissionLabel(permission).toLowerCase().includes(normalizedSearch) ||
          permission.toLowerCase().includes(normalizedSearch) ||
          getPermissionDescription(permission).toLowerCase().includes(normalizedSearch)
        );
      });
    return { ...domain, pages, permissions };
  }).filter((domain) => domain.pages.length > 0 || domain.permissions.length > 0);

  const matrixPermissions = permissionKeys.filter((permission) => {
    const matchesDomain = matrixDomain === 'all' || getPermissionDomain(permission) === matrixDomain;
    const search = matrixSearch.trim().toLowerCase();
    const matchesSearch =
      !search ||
      getPermissionLabel(permission).toLowerCase().includes(search) ||
      permission.toLowerCase().includes(search);
    return matchesDomain && matchesSearch;
  });
  const isAdminProtected = selectedRole?.role === 'admin';

  const toggleDomainExpanded = (domainId, isOpen) => {
    setExpandedDomains((current) => {
      const next = new Set(current);
      if (isOpen) next.add(domainId);
      else next.delete(domainId);
      return next;
    });
  };

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner" />
        <p>{t('Loading role map...')}</p>
      </div>
    );
  }

  if (!roleMap?.roles?.length) {
    return (
      <div className="permissions-tab">
        <div className="permissions-empty-state">
          <FiShield aria-hidden="true" />
          <h2>{t('Role permissions are unavailable')}</h2>
          <p>{t('The role map could not be loaded. Try again.')}</p>
          <button type="button" className="permissions-button" onClick={fetchRoleMap}>
            {t('Retry')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="permissions-tab">
      <header className="permissions-header">
        <div>
          <span className="permissions-eyebrow">{t('Access control')}</span>
          <h1 className="permissions-title">{t('Role Permissions')}</h1>
          <p className="permissions-subtitle">
            {t('Review role access and manage page permissions across your team.')}
          </p>
        </div>
        <div className="permissions-view-switch" role="tablist" aria-label={t('Permission views')}>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'editor'}
            className={activeView === 'editor' ? 'active' : ''}
            onClick={() => setActiveView('editor')}
          >
            <FiEdit2 aria-hidden="true" />
            {t('Role Editor')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'matrix'}
            className={activeView === 'matrix' ? 'active' : ''}
            onClick={() => setActiveView('matrix')}
          >
            <FiGrid aria-hidden="true" />
            {t('Comparison Matrix')}
          </button>
        </div>
      </header>

      {activeView === 'editor' ? (
        <div className="permissions-editor-layout">
          <aside className="permissions-sidebar">
            <div className="permissions-sidebar-heading">
              <div>
                <h2>{t('Roles')}</h2>
                <p>{t('Select a role to review access')}</p>
              </div>
              <span className="role-total">{sortedRoles.length}</span>
            </div>
            <div className="role-list">
              {sortedRoles.map((roleInfo) => {
                const RoleIcon = ROLE_ICONS[roleInfo.role] || FiUser;
                const permissionCount =
                  (roleInfo.permissions?.length || 0) + getPageAccessCount(roleInfo.pageAccess);
                return (
                  <button
                    type="button"
                    key={roleInfo.role}
                    className={`role-item ${selectedRoleName === roleInfo.role ? 'active' : ''}`}
                    aria-current={selectedRoleName === roleInfo.role ? 'true' : undefined}
                    onClick={() => setSelectedRoleName(roleInfo.role)}
                  >
                    <span className="role-avatar">
                      <RoleIcon aria-hidden="true" />
                    </span>
                    <span className="role-item-copy">
                      <span className="role-name">{t(getRoleLabel(roleInfo.role))}</span>
                      <span className="role-item-meta">
                        <span className="level-badge">{t('Level')} {roleInfo.level}</span>
                        <span>{permissionCount} {t('access grants')}</span>
                      </span>
                    </span>
                    {roleInfo.role === 'admin' && <FiLock className="role-lock" aria-label={t('Protected')} />}
                  </button>
                );
              })}
            </div>
          </aside>

          <main className="permissions-main">
            {selectedRole ? (
              <>
                <div className="role-detail-header">
                  <div className="role-detail-identity">
                    {React.createElement(ROLE_ICONS[selectedRole.role] || FiUser, {
                      className: 'role-detail-icon',
                      'aria-hidden': true,
                    })}
                    <div>
                      <span className="permissions-eyebrow">{t('Role configuration')}</span>
                      <h2>{t(getRoleLabel(selectedRole.role))}</h2>
                    </div>
                  </div>
                  <span className="role-detail-level">
                    {t('Hierarchy level')} <strong>{selectedRole.level}</strong>
                  </span>
                </div>

                <div className="permissions-toolbar">
                  <label className="permission-search">
                    <FiSearch aria-hidden="true" />
                    <input
                      type="search"
                      value={permissionSearch}
                      onChange={(event) => setPermissionSearch(event.target.value)}
                      placeholder={t('Search permissions or pages')}
                      aria-label={t('Search permissions or pages')}
                    />
                    {permissionSearch && (
                      <button
                        type="button"
                        aria-label={t('Clear search')}
                        onClick={() => setPermissionSearch('')}
                      >
                        <FiX aria-hidden="true" />
                      </button>
                    )}
                  </label>
                  <div className="permission-filters" role="group" aria-label={t('Permission filters')}>
                    {[
                      ['all', 'All'],
                      ['granted', 'Granted Only'],
                      ['pages', 'Page Access'],
                      ['actions', 'Action Permissions'],
                    ].map(([filter, label]) => (
                      <button
                        type="button"
                        key={filter}
                        className={permissionFilter === filter ? 'active' : ''}
                        aria-pressed={permissionFilter === filter}
                        onClick={() => setPermissionFilter(filter)}
                      >
                        {t(label)}
                      </button>
                    ))}
                  </div>
                </div>

                {isAdminProtected && (
                  <div className="protected-notice" role="note">
                    <FiLock aria-hidden="true" />
                    <span>{t('Administrator access is protected and cannot be changed here.')}</span>
                  </div>
                )}

                <div className="permissions-domain-list">
                  {visibleDomains.map((domain) => {
                    const DomainIcon = domain.icon;
                    const pageState = domain.pages.map((page) => selectedRole.pageAccess?.[page] || {});
                    const hasAnyPageAccess = pageState.some((access) => access.canRead || access.canWrite);
                    const saving = savingDomains.has(domain.id);
                    return (
                      <section className="permission-domain-card" key={domain.id}>
                        <div className="permission-domain-summary">
                          <button
                            type="button"
                            className="domain-collapse-trigger"
                            aria-expanded={expandedDomains.has(domain.id)}
                            onClick={() => toggleDomainExpanded(domain.id, !expandedDomains.has(domain.id))}
                          >
                            <span className="domain-icon"><DomainIcon aria-hidden="true" /></span>
                            <span className="domain-summary-copy">
                              <strong>{t(domain.label)}</strong>
                              <span>
                                {domain.pages.length} {t('pages')} · {domain.permissions.length} {t('action permissions')}
                              </span>
                            </span>
                            <FiChevronDown
                              className={`domain-chevron ${expandedDomains.has(domain.id) ? 'expanded' : ''}`}
                              aria-hidden="true"
                            />
                          </button>
                          {domain.pages.length > 0 && (
                            <button
                              type="button"
                              className="domain-bulk-button"
                              disabled={isAdminProtected || saving}
                              title={
                                isAdminProtected
                                  ? t('Administrator page access is protected')
                                  : t(hasAnyPageAccess ? 'Clear page access for this category' : 'Enable page access for this category')
                              }
                              onClick={() => handleDomainAccess(domain.id, domain.pages, !hasAnyPageAccess)}
                            >
                              {saving ? <span className="mini-spinner" /> : hasAnyPageAccess ? <FiX /> : <FiCheck />}
                              {t(hasAnyPageAccess ? 'Clear' : 'Select All')}
                            </button>
                          )}
                        </div>
                        {expandedDomains.has(domain.id) && <div className="permission-domain-content">
                          {domain.pages.length > 0 && (
                            <section className="domain-section">
                              <div className="domain-section-heading">
                                <div>
                                  <h3>{t('Page Access')}</h3>
                                  <p>{t('Write access includes Read. Turning off Read also turns off Write.')}</p>
                                </div>
                              </div>
                              <div className="page-permission-list">
                                {domain.pages.map((page) => {
                                  const access = selectedRole.pageAccess?.[page] || {};
                                  const pageKey = `${selectedRole.role}:${page}`;
                                  const isSaving = savingPages.has(pageKey);
                                  return (
                                    <div className="page-permission-row" key={page}>
                                      <div className="page-permission-name">
                                        <strong>{t(getPageLabel(page))}</strong>
                                        <span>{t('Page access')}</span>
                                      </div>
                                      <div className="page-permission-controls">
                                        <PermissionSwitch
                                          label={t('Read')}
                                          checked={Boolean(access.canRead)}
                                          loading={isSaving}
                                          onLabel={t('On')}
                                          offLabel={t('Off')}
                                          disabled={isAdminProtected || isSaving}
                                          onChange={() => handlePageAccessToggle(page, 'read')}
                                        />
                                        <PermissionSwitch
                                          label={t('Write')}
                                          checked={Boolean(access.canWrite)}
                                          loading={isSaving}
                                          onLabel={t('On')}
                                          offLabel={t('Off')}
                                          disabled={isAdminProtected || isSaving}
                                          onChange={() => handlePageAccessToggle(page, 'write')}
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </section>
                          )}

                          {domain.permissions.length > 0 && (
                            <section className="domain-section action-permissions-section">
                              <div className="domain-section-heading">
                                <div>
                                  <h3>{t('Action Permissions')}</h3>
                                  <p>{t('Action permissions follow backend role defaults and are read-only here.')}</p>
                                </div>
                              </div>
                              <div className="action-permission-list">
                                {domain.permissions.map((permission) => {
                                  const granted = grantedPermissions.has(permission);
                                  return (
                                    <div
                                      className={`action-permission-row ${granted ? 'granted' : ''}`}
                                      key={permission}
                                    >
                                      <span className={`permission-state-icon ${granted ? 'enabled' : ''}`}>
                                        {granted ? <FiCheck aria-hidden="true" /> : <FiLock aria-hidden="true" />}
                                      </span>
                                      <span className="action-permission-copy">
                                        <strong>{t(getPermissionLabel(permission))}</strong>
                                        <span>{t(getPermissionDescription(permission))}</span>
                                        <code>{permission}</code>
                                      </span>
                                      <span className={`permission-state-label ${granted ? 'enabled' : ''}`}>
                                        {t(granted ? 'Granted' : 'Not granted')}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </section>
                          )}
                        </div>}
                      </section>
                    );
                  })}
                  {visibleDomains.length === 0 && (
                    <div className="permissions-empty-state compact">
                      <FiSearch aria-hidden="true" />
                      <p>{t('No permissions match your search and filters.')}</p>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="permissions-empty-state compact">
                <FiUsers aria-hidden="true" />
                <p>{t('Select a role to view its permissions.')}</p>
              </div>
            )}
          </main>
        </div>
      ) : (
        <section className="permission-matrix">
          <div className="matrix-heading">
            <div>
              <span className="permissions-eyebrow">{t('Cross-role overview')}</span>
              <h2>{t('Comparison Matrix')}</h2>
              <p>{t('Compare action permissions across roles. Page access can be managed in Role Editor.')}</p>
            </div>
            <div className="matrix-controls">
              <label className="permission-search matrix-search">
                <FiSearch aria-hidden="true" />
                <input
                  type="search"
                  value={matrixSearch}
                  onChange={(event) => setMatrixSearch(event.target.value)}
                  placeholder={t('Search permissions')}
                  aria-label={t('Search permissions')}
                />
              </label>
              <label className="matrix-domain-filter">
                <span>{t('Category')}</span>
                <select value={matrixDomain} onChange={(event) => setMatrixDomain(event.target.value)}>
                  <option value="all">{t('All categories')}</option>
                  {DOMAINS.map((domain) => (
                    <option key={domain.id} value={domain.id}>{t(domain.label)}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {matrixPermissions.length > 0 ? (
            <div className="matrix-scroll">
              <table className="matrix-table">
                <thead>
                  <tr>
                    <th className="sticky-col matrix-role-column">{t('Role')}</th>
                    {matrixPermissions.map((permission) => (
                      <th key={permission} title={`${getPermissionDescription(permission)} (${permission})`}>
                        <span className="matrix-permission-label">{t(getPermissionLabel(permission))}</span>
                        <code>{permission}</code>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedRoles.map((role) => {
                    const RoleIcon = ROLE_ICONS[role.role] || FiUser;
                    const permissions = new Set(role.permissions || []);
                    return (
                      <tr key={role.role}>
                        <th scope="row" className="sticky-col matrix-role-column">
                          <span className="matrix-role-name">
                            <RoleIcon aria-hidden="true" />
                            {t(getRoleLabel(role.role))}
                          </span>
                          <span className="matrix-role-level">{t('Level')} {role.level}</span>
                        </th>
                        {matrixPermissions.map((permission) => {
                          const granted = permissions.has(permission);
                          return (
                            <td key={permission} className="matrix-cell">
                              {granted ? (
                                <span className="matrix-granted" aria-label={t('Granted')}><FiCheck /></span>
                              ) : (
                                <span className="matrix-not-granted" aria-label={t('Not granted')}>—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="permissions-empty-state compact">
              <FiSearch aria-hidden="true" />
              <p>{t('No permissions match your search and category.')}</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

const PermissionSwitch = ({ label, checked, loading, onLabel, offLabel, disabled, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    className={`permission-switch ${checked ? 'checked' : ''}`}
    disabled={disabled}
    onClick={onChange}
  >
    <span className="permission-switch-label">{label}</span>
    <span className="permission-switch-control">
      {loading ? <span className="mini-spinner" /> : <span className="permission-switch-thumb" />}
    </span>
    <span className="permission-switch-state">{loading ? '' : checked ? onLabel : offLabel}</span>
  </button>
);

export default PermissionsTab;
