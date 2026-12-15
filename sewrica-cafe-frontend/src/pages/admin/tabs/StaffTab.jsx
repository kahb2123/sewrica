// src/pages/admin/tabs/StaffTab.jsx
import React, { useState, useEffect, useCallback } from 'react';
import { FiSearch, FiX } from 'react-icons/fi';
import { adminService, ROLE_PERMISSIONS, PERMISSIONS, resolveMediaUrl } from '../../../services/api';
import { toast } from 'react-toastify';
import { useLanguage } from '../../../context/useLanguage';
import { getPermissionLabel } from '../../../utils/permissionLabels';
import Pagination from '../../../components/Pagination';
import usePagination from '../../../hooks/usePagination';
import PermissionGate from '../../../components/PermissionGate';
import AddStaffModal from '../../../components/AddStaffModal';
import './StaffTab.css';

const getMemberStatus = (member) =>
  String(member.status || (member.isActive ? 'active' : 'offline')).toLowerCase();

const getStaffInitials = (name = '') => {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    return `${words[0].charAt(0)}${words[words.length - 1].charAt(0)}`.toUpperCase();
  }
  return (words[0] || '?').slice(0, 2).toUpperCase();
};

const StaffAvatar = ({ name, imageUrl }) => {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <div className="staff-avatar">
      {imageUrl && !imageFailed ? (
        <img src={resolveMediaUrl(imageUrl)} alt="" onError={() => setImageFailed(true)} />
      ) : (
        <span>{getStaffInitials(name)}</span>
      )}
    </div>
  );
};

const PermissionBadgeList = ({ permissions, t }) => {
  const [expanded, setExpanded] = useState(false);
  const visiblePermissions = expanded ? permissions : permissions.slice(0, 4);
  const remainingCount = permissions.length - 4;

  return (
    <div className="permission-badges">
      {visiblePermissions.map((permission) => (
        <span key={permission.key} className="permission-badge" title={permission.label}>
          {permission.label}
        </span>
      ))}
      {remainingCount > 0 && (
        <button
          type="button"
          className="permission-more"
          aria-expanded={expanded}
          onClick={() => setExpanded((isExpanded) => !isExpanded)}
        >
          {expanded ? t('Show less') : `+${remainingCount} ${t('more')}`}
        </button>
      )}
    </div>
  );
};

const StaffTab = () => {
  const { t } = useLanguage();
  const [staff, setStaff] = useState({
    cooks: [],
    delivery: [],
    waiters: [],
    cashiers: [],
    supplyChain: [],
    admins: []
  });
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState('cooks');
  const [staffSearch, setStaffSearch] = useState('');
  const [staffStatusFilter, setStaffStatusFilter] = useState('all');
   const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [showPerformanceModal, setShowPerformanceModal] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [staffPerformance, setStaffPerformance] = useState(null);
  const currentStaff = staff[activeSection] || [];
  const normalizedSearch = staffSearch.trim().toLowerCase();
  const filteredStaff = currentStaff.filter((member) => {
    const searchableText = [member.name, member.email, member.phone]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    const status = getMemberStatus(member);
    const matchesSearch = !normalizedSearch || searchableText.includes(normalizedSearch);
    const matchesStatus =
      staffStatusFilter === 'all' ||
      (staffStatusFilter === 'available' && status === 'active') ||
      (staffStatusFilter === 'inactive' &&
        (member.isActive === false || status === 'offline' || status === 'inactive'));
    return matchesSearch && matchesStatus;
  });
  const staffPagination = usePagination(
    filteredStaff,
    10,
    `${activeSection}:${normalizedSearch}:${staffStatusFilter}`
  );
  const performanceItemRows = Object.entries(staffPerformance?.itemsBreakdown || {});
  const performanceDailyRows = Object.entries(staffPerformance?.dailyBreakdown || {});
  const performanceItemsPagination = usePagination(
    performanceItemRows,
    10,
    selectedStaff?.id || ''
  );
  const performanceDailyPagination = usePagination(
    performanceDailyRows,
    10,
    selectedStaff?.id || ''
  );

  const fetchStaff = useCallback(async () => {
    try {
      setLoading(true);
      
      const response = await adminService.getAllStaff();
      const members = Array.isArray(response?.staff) ? response.staff : [];
      setStaff({
        cooks: members.filter((member) => ['cook', 'chef'].includes(member.role?.toLowerCase())),
        delivery: members.filter((member) => member.role?.toLowerCase() === 'delivery'),
        waiters: members.filter((member) => member.role?.toLowerCase() === 'waiter'),
        cashiers: members.filter((member) => member.role?.toLowerCase() === 'cashier'),
        supplyChain: members.filter((member) => member.role?.toLowerCase() === 'supply_chain'),
        admins: members.filter((member) => member.role?.toLowerCase() === 'admin')
      });
    } catch (error) {
      console.error('Error fetching staff:', error);
      toast.error(t('Failed to load staff data'));
      setStaff({
        cooks: [],
        delivery: [],
        waiters: [],
        cashiers: [],
        supplyChain: [],
        admins: []
      });
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  const handleStaffAdded = (role) => {
    if (role?.toLowerCase() === 'waiter') {
      setActiveSection('waiters');
    }
    fetchStaff();
  };

  const handleViewPerformance = async (staffId, role) => {
    try {
      setLoading(true);
      const response = await adminService.getUnifiedReport({ staffId });
      const detail = response?.data?.staffDetail;

      if (!detail) {
        toast.info(t('No activity recorded for this staff member yet'));
        setStaffPerformance(null);
        setSelectedStaff({ id: staffId, role });
        setShowPerformanceModal(true);
        return;
      }

      setStaffPerformance(detail);
      setSelectedStaff({ id: staffId, role });
      setShowPerformanceModal(true);
    } catch (error) {
      console.error('Error fetching performance:', error);
      toast.error(error.message || t('Failed to load performance'));
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteStaff = async (staffId) => {
    if (!window.confirm(t('Are you sure you want to remove this staff member?'))) return;
    
    try {
      await adminService.deleteStaff(staffId);
      toast.success(t('Staff member removed'));
      fetchStaff();
    } catch (error) {
      console.error('Error deleting staff:', error);
      toast.error(error.message || t('Failed to remove staff'));
    }
  };

  const handleEditStaff = async (staffMember) => {
    try {
      const data = await adminService.getStaffPermissions(staffMember._id);
      setEditingStaff({
        ...staffMember,
        extraPermissions: data.extraPermissions || [],
        deniedPermissions: data.deniedPermissions || [],
        pageAccessOverrides: data.pageAccessOverrides || {}
      });
      setShowEditModal(true);
    } catch (error) {
      toast.error(error.message || t('Failed to load staff permissions'));
    }
  };

  const getStatusColor = (status) => {
    const colors = {
      active: '#27ae60',
      busy: '#f39c12',
      on_delivery: '#3498db',
      offline: '#95a5a6'
    };
    return colors[status] || '#95a5a6';
  };

  const getStatusText = (status) => {
    const texts = {
      active: 'Available',
      busy: 'Busy',
      on_delivery: 'On Delivery',
      offline: 'Offline'
    };
    return texts[status] || status;
  };

  const renderStars = (rating) => {
    const stars = [];
    for (let i = 1; i <= 5; i++) {
      if (i <= rating) {
        stars.push('★');
      } else if (i - 0.5 <= rating) {
        stars.push('½');
      } else {
        stars.push('☆');
      }
    }
    return stars.join('');
  };

  const getRolePermissionList = (role) => {
    const perms = ROLE_PERMISSIONS[role] || [];
    return perms.map(perm => ({
      key: perm,
      label: t(getPermissionLabel(perm)),
    }));
  };

  const renderPermissionBadges = (role) => {
    const perms = getRolePermissionList(role);
    return (
      <div className="staff-permissions">
        <span className="permissions-label">{t('Permissions')} ({perms.length}):</span>
        <PermissionBadgeList permissions={perms} t={t} />
      </div>
    );
  };

  const renderStaffCard = (staffMember, role, statsConfig) => {
    return (
      <div key={staffMember._id} className="staff-card" data-role={role}>
        <div className="staff-card-header">
          <StaffAvatar name={staffMember.name} imageUrl={staffMember.profileImageUrl} />
          <div className="staff-info">
            <h3>{staffMember.name}</h3>
            <span className="staff-status" style={{ backgroundColor: getStatusColor(staffMember.status || (staffMember.isActive ? 'active' : 'offline')) }}>
              {t(getStatusText(staffMember.status || (staffMember.isActive ? 'active' : 'offline')))}
            </span>
          </div>
        </div>

        <div className="staff-card-body">
          <div className="staff-detail">
            <span className="detail-label">{t('Email')}:</span>
            <span className="detail-value">{staffMember.email}</span>
          </div>
          <div className="staff-detail">
            <span className="detail-label">{t('Phone')}:</span>
            <span className="detail-value">{staffMember.phone}</span>
          </div>
          {staffMember.rating && (
            <div className="staff-detail">
              <span className="detail-label">{t('Performance')}:</span>
              <span className="detail-value rating">
                {renderStars(staffMember.rating)} ({staffMember.rating})
              </span>
            </div>
          )}
          {statsConfig && (
            <div className="staff-stats">
              {statsConfig.map(stat => (
                <div key={stat.label} className="stat">
                  <span className="stat-value">{staffMember[stat.field] || 0}</span>
                  <span className="stat-label">{t(stat.label)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {renderPermissionBadges(role)}

        <div className="staff-card-footer">
          {statsConfig && (
            <PermissionGate permission={PERMISSIONS.REPORTS_VIEW} fallback={null}>
              <button className="btn-view" onClick={() => handleViewPerformance(staffMember._id, role)}>
                {t('View Report')}
              </button>
            </PermissionGate>
          )}
          <PermissionGate permission={PERMISSIONS.STAFF_UPDATE} fallback={null}>
            <button className="btn-edit" onClick={() => handleEditStaff(staffMember)}>
              {t('Edit')}
            </button>
          </PermissionGate>
          <PermissionGate permission={PERMISSIONS.STAFF_DELETE} fallback={null}>
            <button className="btn-delete" onClick={() => handleDeleteStaff(staffMember._id)}>
              {t('Delete')}
            </button>
          </PermissionGate>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="loading-container staff-tab-loading">
        <div className="loading-spinner"></div>
        <p>{t('Loading staff data...')}</p>
      </div>
    );
  }

  return (
    <div className="staff-tab">
      <AddStaffModal 
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onStaffAdded={handleStaffAdded}
      />

      {showEditModal && editingStaff && (
        <AddStaffModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          onStaffAdded={handleStaffAdded}
          editMode={true}
          staffData={editingStaff}
        />
      )}

      {showPerformanceModal && staffPerformance && (
        <div className="modal-overlay" onClick={() => setShowPerformanceModal(false)}>
          <div className="modal-content performance-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{t('Staff Performance Report')}</h2>
              <button className="modal-close-btn" onClick={() => setShowPerformanceModal(false)}>x</button>
            </div>
            
            {selectedStaff?.role === 'cook' && (
              <div className="performance-data">
                <div className="summary-cards">
                  <div className="summary-card">
                    <span className="label">{t('Total Orders')}</span>
                    <span className="value">{staffPerformance.summary?.totalOrders || 0}</span>
                  </div>
                  <div className="summary-card">
                    <span className="label">{t('Items Cooked')}</span>
                    <span className="value">{staffPerformance.summary?.totalItemsCooked || 0}</span>
                  </div>
                  <div className="summary-card">
                    <span className="label">{t('Total Time')}</span>
                    <span className="value">{staffPerformance.summary?.totalCookingTime || 0} min</span>
                  </div>
                  <div className="summary-card">
                    <span className="label">{t('Avg. Time')}</span>
                    <span className="value">{staffPerformance.summary?.averageCookingTime || 0} min</span>
                  </div>
                </div>

                <h3 className="section-title">{t('Items Cooked Breakdown')}</h3>
                <div className="table-responsive">
                  <table className="report-table">
                    <thead>
                      <tr>
                        <th>{t('Menu Item')}</th>
                        <th>{t('Quantity')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {performanceItemsPagination.pageItems.map(([item, qty]) => (
                        <tr key={item}>
                          <td>{item}</td>
                          <td>{qty}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  currentPage={performanceItemsPagination.currentPage}
                  pageSize={performanceItemsPagination.pageSize}
                  totalItems={performanceItemsPagination.totalItems}
                  onPageChange={performanceItemsPagination.setPage}
                />
              </div>
            )}

            {selectedStaff?.role === 'delivery' && (
              <div className="performance-data">
                <div className="summary-cards">
                  <div className="summary-card">
                    <span className="label">{t('Total Deliveries')}</span>
                    <span className="value">{staffPerformance.summary?.totalDeliveries || 0}</span>
                  </div>
                  <div className="summary-card">
                    <span className="label">{t('Total Amount')}</span>
                    <span className="value">ETB {staffPerformance.summary?.totalAmount?.toLocaleString() || 0}</span>
                  </div>
                  <div className="summary-card">
                    <span className="label">{t('Total Time')}</span>
                    <span className="value">{staffPerformance.summary?.totalDeliveryTime || 0} min</span>
                  </div>
                  <div className="summary-card">
                    <span className="label">{t('Avg. Time')}</span>
                    <span className="value">{staffPerformance.summary?.averageDeliveryTime || 0} min</span>
                  </div>
                </div>

                <h3 className="section-title">{t('Daily Performance')}</h3>
                <div className="table-responsive">
                  <table className="report-table">
                    <thead>
                      <tr>
                        <th>{t('Date')}</th>
                        <th>{t('Deliveries')}</th>
                        <th>{t('Total Amount')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {performanceDailyPagination.pageItems.map(([date, data]) => (
                        <tr key={date}>
                          <td>{date}</td>
                          <td>{data.count}</td>
                          <td>ETB {data.totalAmount?.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  currentPage={performanceDailyPagination.currentPage}
                  pageSize={performanceDailyPagination.pageSize}
                  totalItems={performanceDailyPagination.totalItems}
                  onPageChange={performanceDailyPagination.setPage}
                />
              </div>
            )}
          </div>
        </div>
      )}

      <div className="staff-tab-header">
        <h1 className="page-title">{t('Staff Management')}</h1>
        <PermissionGate permission={PERMISSIONS.STAFF_CREATE} fallback={null}>
          <button className="btn-primary" onClick={() => setShowAddModal(true)}>
            + {t('Add New Staff')}
          </button>
        </PermissionGate>
      </div>

      <div className="staff-tabs">
        <button 
          className={`staff-tab-btn ${activeSection === 'cooks' ? 'active' : ''}`}
          onClick={() => setActiveSection('cooks')}
        >
          {t('Chefs')} ({staff.cooks.length})
        </button>
        <button 
          className={`staff-tab-btn ${activeSection === 'delivery' ? 'active' : ''}`}
          onClick={() => setActiveSection('delivery')}
        >
          {t('Delivery')} ({staff.delivery.length})
        </button>
        <button 
          className={`staff-tab-btn ${activeSection === 'cashiers' ? 'active' : ''}`}
          onClick={() => setActiveSection('cashiers')}
        >
          {t('Cashiers')} ({staff.cashiers.length})
        </button>
        <button
          className={`staff-tab-btn ${activeSection === 'waiters' ? 'active' : ''}`}
          onClick={() => setActiveSection('waiters')}
        >
          {t('Waiters')} ({staff.waiters.length})
        </button>
        <button
          className={`staff-tab-btn ${activeSection === 'supplyChain' ? 'active' : ''}`}
          onClick={() => setActiveSection('supplyChain')}
        >
          {t('Supply Chain')} ({staff.supplyChain.length})
        </button>
        <button
          className={`staff-tab-btn ${activeSection === 'admins' ? 'active' : ''}`}
          onClick={() => setActiveSection('admins')}
        >
          {t('Admins')} ({staff.admins.length})
        </button>
      </div>

      <div className="staff-filters">
        <label className="staff-search">
          <FiSearch aria-hidden="true" />
          <input
            type="search"
            value={staffSearch}
            onChange={(event) => setStaffSearch(event.target.value)}
            placeholder={t('Search name, email, or phone...')}
            aria-label={t('Search name, email, or phone...')}
          />
          {staffSearch && (
            <button type="button" aria-label={t('Clear search')} onClick={() => setStaffSearch('')}>
              <FiX aria-hidden="true" />
            </button>
          )}
        </label>
        <label className="staff-status-filter">
          <span>{t('Status')}</span>
          <select
            value={staffStatusFilter}
            onChange={(event) => setStaffStatusFilter(event.target.value)}
            aria-label={t('Filter staff by status')}
          >
            <option value="all">{t('All')}</option>
            <option value="available">{t('Available')}</option>
            <option value="inactive">{t('Inactive')}</option>
          </select>
        </label>
        <span className="staff-filter-count">
          {filteredStaff.length} {t('staff members')}
        </span>
      </div>

      <div className="staff-grid">
        {activeSection === 'cooks' && staffPagination.pageItems.map(member =>
          renderStaffCard(member, 'cook', [
            { field: 'assignedOrders', label: 'Active Orders' },
            { field: 'completedOrders', label: 'Completed' },
          ])
        )}

        {activeSection === 'delivery' && staffPagination.pageItems.map(member =>
          renderStaffCard(member, 'delivery', [
            { field: 'assignedOrders', label: 'Assigned' },
            { field: 'completedOrders', label: 'Delivered' },
          ])
        )}

        {activeSection === 'cashiers' && staffPagination.pageItems.map(member =>
          renderStaffCard(member, 'cashier')
        )}

        {activeSection === 'waiters' && staffPagination.pageItems.map(member =>
          renderStaffCard(member, 'waiter')
        )}

        {activeSection === 'supplyChain' && staffPagination.pageItems.map(member =>
          renderStaffCard(member, 'supply_chain')
        )}

        {activeSection === 'admins' && staffPagination.pageItems.map(member =>
          renderStaffCard(member, 'admin')
        )}
      </div>
      {staffPagination.totalItems > 0 && (
        <Pagination
          currentPage={staffPagination.currentPage}
          pageSize={staffPagination.pageSize}
          totalItems={staffPagination.totalItems}
          onPageChange={staffPagination.setPage}
        />
      )}

      {filteredStaff.length === 0 && (
        <div className="empty-state">
          <div className="empty-icon">
            {activeSection === 'cooks' ? 'Chef'
              : activeSection === 'delivery' ? 'Delivery'
                : activeSection === 'cashiers' ? 'Cashier'
                  : activeSection === 'waiters' ? 'Waiter'
                    : activeSection === 'supplyChain' ? 'Supply Chain'
                      : 'Admin'}
          </div>
          <h3>
            {currentStaff.length === 0
              ? t('No staff members found')
              : t('No staff match your search and status filters')}
          </h3>
          <p>
            {currentStaff.length === 0
              ? t('Click "Add New Staff" to add a staff member.')
              : t('Try changing your search or status filter.')}
          </p>
        </div>
      )}
    </div>
  );
};

export default StaffTab;
