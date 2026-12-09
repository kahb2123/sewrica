// src/pages/admin/tabs/MaterialTab.jsx
import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useLanguage } from '../../../context/useLanguage';
import { materialService, PERMISSIONS } from '../../../services/api';
import { toast } from 'react-toastify';
import Pagination from '../../../components/Pagination';
import usePagination from '../../../hooks/usePagination';
import PermissionGate from '../../../components/PermissionGate';
import './MaterialTab.css';

const categoryLabels = {
  thermal_bag: 'Thermal Bag',
  packaging: 'Packaging',
  utensils: 'Utensils',
  container: 'Extra Container',
  other: 'Other',
};

const MaterialTab = ({ readOnly = false }) => {
  const { user, isAuthenticated, canReadPage } = useAuth();
  const { t } = useLanguage();
  const isCashier = user?.role?.toLowerCase() === 'cashier';
  const canDeleteRequests = user?.role?.toLowerCase() === 'admin' || isCashier;
  const [materials, setMaterials] = useState([]);
  const [materialRequests, setMaterialRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category: 'other',
    customCategory: '',
    price: '',
    quantityInStock: '',
    isActive: true,
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [activeSubTab, setActiveSubTab] = useState(readOnly ? 'display' : 'manage');
  const [submittingRequest, setSubmittingRequest] = useState(null);
  const [deletingRequestId, setDeletingRequestId] = useState(null);
  const [materialReport, setMaterialReport] = useState([]);
  const [reportLoading, setReportLoading] = useState(false);

  const categoryOptions = [
    { value: 'thermal_bag', label: t(categoryLabels.thermal_bag) },
    { value: 'packaging', label: t(categoryLabels.packaging) },
    { value: 'utensils', label: t(categoryLabels.utensils) },
    { value: 'container', label: t(categoryLabels.container) },
    { value: 'other', label: t(categoryLabels.other) },
  ];

  const fetchMaterials = useCallback(async () => {
    try {
      setLoading(true);
      const response = await materialService.getAll({ search: activeSearch || undefined });
      const list = Array.isArray(response?.materials) ? response.materials : [];
      setMaterials(list);
    } catch (error) {
      console.error('Error fetching materials:', error);
      toast.error(error.message || t('Failed to load materials'));
      setMaterials([]);
    } finally {
      setLoading(false);
    }
  }, [t, activeSearch]);

  const fetchMaterialRequests = useCallback(async () => {
    try {
      const response = await materialService.getAllRequests({});
      const list = Array.isArray(response?.requests) ? response.requests : [];
      setMaterialRequests(list);
    } catch (error) {
      console.error('Error fetching material requests:', error);
      toast.error(error.message || t('Failed to load material requests'));
    }
  }, [t]);

  const fetchMaterialReport = useCallback(async () => {
    setReportLoading(true);
    try {
      const response = await materialService.getUsageReport({});
      const list = Array.isArray(response?.requests) ? response.requests : [];
      const staffMap = new Map();
      list.forEach((r) => {
        const key = r.requestedBy?.name || r.requestedByName || 'Unknown';
        const existing = staffMap.get(key) || { staffName: key, totalQuantity: 0, totalValue: 0, requests: 0 };
        existing.totalQuantity += Number(r.quantity || 0);
        existing.totalValue += Number(r.unitPrice || 0) * Number(r.quantity || 0);
        existing.requests += 1;
        staffMap.set(key, existing);
      });
      setMaterialReport(Array.from(staffMap.values()).sort((a, b) => b.totalQuantity - a.totalQuantity));
    } catch (error) {
      console.error('Error fetching material report:', error);
      toast.error(error.message || t('Failed to load material report'));
    } finally {
      setReportLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (!user || (user.role !== 'admin' && (!readOnly || (!isCashier && !canReadPage('adminMaterials'))))) {
      toast.error(t('Access denied'));
      return;
    }
    if (readOnly) {
      setLoading(false);
    } else {
      fetchMaterials();
    }
    if (activeSubTab === 'display') {
      fetchMaterialRequests();
    }
    if (activeSubTab === 'report') {
      fetchMaterialReport();
    }
  }, [isAuthenticated, user, isCashier, readOnly, canReadPage, fetchMaterials, t, activeSubTab, fetchMaterialRequests, fetchMaterialReport]);

  const resetForm = () => {
    setEditing(null);
    setFormData({
      name: '',
      description: '',
      category: 'other',
      customCategory: '',
      price: '',
      quantityInStock: '',
      isActive: true,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error(t('Enter a material name'));
      return;
    }
    const price = formData.price.trim() === '' ? 0 : Number(formData.price);
    const quantity = Number(formData.quantityInStock);
    if (Number.isNaN(price) || price < 0) {
      toast.error(t('Enter a valid price'));
      return;
    }
    if (Number.isNaN(quantity) || quantity < 0) {
      toast.error(t('Enter a valid quantity'));
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        description: formData.description.trim(),
        category: formData.category,
        customCategory: formData.category === 'other' ? formData.customCategory.trim() : '',
        price,
        quantityInStock: quantity,
        isActive: formData.isActive,
      };

      if (editing) {
        await materialService.update(editing._id, payload);
        toast.success(t('Material updated successfully'));
      } else {
        await materialService.create(payload);
        toast.success(t('Material created successfully'));
      }
      setShowForm(false);
      resetForm();
      fetchMaterials();
    } catch (error) {
      toast.error(error.response?.data?.message || t('Failed to save material'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggle = async (material) => {
    try {
      await materialService.toggle(material._id);
      toast.success(
        t(`Material ${material.isActive ? 'disabled' : 'enabled'}`)
      );
      fetchMaterials();
    } catch (error) {
      toast.error(error.response?.data?.message || t('Failed to toggle material'));
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm(t('Are you sure you want to delete this material?'))) return;
    setDeletingId(id);
    try {
      await materialService.delete(id);
      toast.success(t('Material deleted successfully'));
      fetchMaterials();
    } catch (error) {
      toast.error(error.response?.data?.message || t('Failed to delete material'));
    } finally {
      setDeletingId(null);
    }
  };

  const fulfillRequest = async (requestId) => {
    setSubmittingRequest(requestId);
    try {
      await materialService.fulfillRequest(requestId);
      toast.success(t('Material fulfilled - stock decreased'));
      setMaterialRequests((current) => current.map((r) => r._id === requestId ? { ...r, status: 'fulfilled' } : r));
    } catch (error) {
      toast.error(error.response?.data?.message || t('Failed to fulfil material request'));
    } finally {
      setSubmittingRequest(null);
    }
  };

  const deleteRequest = async (requestId) => {
    if (!window.confirm(t('Delete this request from history? Inventory will not be changed.'))) return;
    setDeletingRequestId(requestId);
    try {
      await materialService.deleteRequest(requestId);
      setMaterialRequests((current) => current.filter((request) => request._id !== requestId));
      toast.success(t('Material request deleted'));
    } catch (error) {
      toast.error(error.response?.data?.message || t('Failed to delete material request'));
    } finally {
      setDeletingRequestId(null);
    }
  };

  const returnRequest = async (requestId) => {
    setSubmittingRequest(requestId);
    try {
      await materialService.returnRequest(requestId);
      toast.success(t('Material returned - stock increased'));
      setMaterialRequests((current) => current.map((r) => r._id === requestId ? { ...r, status: 'returned' } : r));
    } catch (error) {
      toast.error(error.response?.data?.message || t('Failed to return material request'));
    } finally {
      setSubmittingRequest(null);
    }
  };

  const handleEdit = (material) => {
    setEditing(material);
    setFormData({
      name: material.name || '',
      description: material.description || '',
      category: material.category || 'other',
      customCategory: material.customCategory || '',
      price: material.price != null ? material.price : '',
      quantityInStock: material.quantityInStock != null ? material.quantityInStock : '',
      isActive: material.isActive !== undefined ? material.isActive : true,
    });
    setShowForm(true);
  };

  const filteredMaterials = materials.filter((m) => {
    const text = [m.name, m.description, m.category]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return text.includes(activeSearch.toLowerCase());
  });
  const materialPagination = usePagination(filteredMaterials, 10, activeSearch);

  const handleSearch = (e) => {
    e.preventDefault();
    setActiveSearch(searchTerm.trim());
  };

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>{t('Loading materials...')}</p>
      </div>
    );
  }

  if (!user || (user.role !== 'admin' && (!readOnly || (!isCashier && !canReadPage('adminMaterials'))))) {
    return null;
  }

  return (
    <div className="material-tab">
      <div className="tab-header">
        <div>
          <p className="eyebrow">{t('Delivery materials')}</p>
          <h1 className="page-title">{t(readOnly ? 'Material Display' : 'Material Management')}</h1>
          <p className="page-subtitle">
            {t(readOnly
              ? 'View delivery staff material requests and their current status.'
              : 'Manage delivery bags, packaging, utensils, and containers staff can request for orders.')}
          </p>
        </div>
        <PermissionGate permission={PERMISSIONS.MATERIALS_MANAGE} fallback={null}>
          <button className="btn-primary" onClick={() => { resetForm(); setShowForm(true); }}>
            <span aria-hidden="true">+</span> {t('Add Material')}
          </button>
        </PermissionGate>
      </div>

      <div className="material-sub-nav">
        {!readOnly && (
          <button
            className={`material-sub-tab ${activeSubTab === 'manage' ? 'active' : ''}`}
            onClick={() => setActiveSubTab('manage')}
            type="button"
          >
            📦 {t('Manage Materials')}
          </button>
        )}
        <button
          className={`material-sub-tab ${activeSubTab === 'display' ? 'active' : ''}`}
          onClick={() => { setActiveSubTab('display'); fetchMaterialRequests(); }}
          type="button"
        >
          📋 {t('Material Display')}
        </button>
        {!readOnly && (
          <button
            className={`material-sub-tab ${activeSubTab === 'report' ? 'active' : ''}`}
            onClick={() => { setActiveSubTab('report'); fetchMaterialReport(); }}
            type="button"
          >
            📊 {t('Material Report')}
          </button>
        )}
      </div>

      <div className="material-toolbar">
        <form className="menu-search" onSubmit={handleSearch} role="search">
          <label htmlFor="material-search-input">{t('Search materials')}</label>
          <div className="search-input-wrap">
            <span className="search-icon" aria-hidden="true">⌕</span>
            <input
              id="material-search-input"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t('Search by name, description, or category')}
            />
            {searchTerm && (
              <button
                type="button"
                className="clear-search"
                onClick={() => { setSearchTerm(''); setActiveSearch(''); }}
                aria-label={t('Clear search')}
              >
                ×
              </button>
            )}
          </div>
          <button className="search-button" type="submit">{t('Search')}</button>
        </form>
        <span className="menu-count">
          {activeSearch
            ? `${filteredMaterials.length} ${t(filteredMaterials.length === 1 ? 'result' : 'results')}`
            : `${materials.length} ${t('materials')}`}
        </span>
      </div>

      {showForm && (
        <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) { setShowForm(false); resetForm(); } }}>
          <div className="modal-content menu-form-modal">
            <h2>{t(editing ? 'Edit Material' : 'Add New Material')}</h2>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>{t('Material Name *')}</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                  placeholder={t('e.g., Thermal Delivery Bag')}
                />
              </div>

              <div className="form-group">
                <label>{t('Description')}</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows="3"
                  placeholder={t('Describe the material...')}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>{t('Category *')}</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    required
                  >
                    <option value="">{t('Select Category')}</option>
                    {categoryOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                {formData.category === 'other' && (
                  <div className="form-group">
                    <label>{t('Custom Category Name *')}</label>
                    <input
                      type="text"
                      value={formData.customCategory}
                      onChange={(e) => setFormData({ ...formData, customCategory: e.target.value })}
                      placeholder={t('Enter custom category...')}
                    />
                  </div>
                )}
                <div className="form-group">
                  <label>{t('Price per unit (ETB)')}</label>
                  <input
                    type="number"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>{t('Quantity in Stock *')}</label>
                <input
                  type="number"
                  value={formData.quantityInStock}
                  onChange={(e) => setFormData({ ...formData, quantityInStock: e.target.value })}
                  required
                  min="0"
                  placeholder="0"
                />
              </div>

              <div className="checkbox-group">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  />
                  {t(formData.isActive ? 'Active' : 'Disabled')}
                </label>
              </div>

              <div className="modal-actions">
                <button type="submit" className="btn-save" disabled={isSubmitting}>
                  {isSubmitting ? t('Saving...') : (editing ? t('Update') : t('Create'))}
                </button>
                <button type="button" className="btn-cancel" onClick={() => { setShowForm(false); resetForm(); }}>
                  {t('Cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeSubTab === 'display' && (
        <div className="material-display-section">
          <div className="tab-header">
            <div>
              <p className="eyebrow">{t('Material Display')}</p>
              <h1 className="page-title">{t('Material Requests')}</h1>
              <p className="page-subtitle">
                {t('View all delivery staff material requests. Fulfil pending requests to decrease stock, complete returned requests to increase stock.')}
              </p>
            </div>
            <button className="btn-refresh" onClick={fetchMaterialRequests} type="button">
              ↻ {t('Refresh')}
            </button>
          </div>

          {materialRequests.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">📭</div>
              <h3>          {t('No Material Requests')}</h3>
              <p>{t('Delivery staff material requests will appear here.')}</p>
            </div>
          ) : (
            <div className="material-requests-table-wrap">
              <table className="material-requests-table">
                <thead>
                  <tr>
                    <th>{t('Delivery Staff')}</th>
                    <th>{t('Material')}</th>
                    <th>{t('Qty')}</th>
                    <th>{t('Status')}</th>
                    <th>{t('Requested At')}</th>
                    {canDeleteRequests && <th>{t('Action')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {materialRequests.map((r) => (
                    <tr key={r._id}>
                      <td>
                        <strong>{r.requestedByName || 'Unknown'}</strong>
                      </td>
                      <td>{r.materialName}</td>
                      <td>{r.quantity}</td>
                      <td>
                        <span className={`status-badge status-${r.status}`}>
                          {r.status === 'pending' ? t('Pending') : r.status === 'fulfilled' ? t('Fulfilled') : r.status === 'returned' ? t('Returned') : t('Cancelled')}
                        </span>
                      </td>
                      <td>{new Date(r.createdAt).toLocaleString()}</td>
                      {canDeleteRequests && (
                        <td>
                          <div className="material-request-actions">
                            {!readOnly && r.status === 'pending' && (
                              <button
                                className="btn-fulfill"
                                onClick={() => fulfillRequest(r._id)}
                                disabled={submittingRequest === r._id || deletingRequestId === r._id}
                              >
                                {submittingRequest === r._id ? t('Fulfilling…') : t('Fulfill')}
                              </button>
                            )}
                            {!readOnly && r.status === 'fulfilled' && (
                              <button
                                className="btn-return"
                                onClick={() => returnRequest(r._id)}
                                disabled={submittingRequest === r._id || deletingRequestId === r._id}
                              >
                                {submittingRequest === r._id ? t('Returning…') : t('Complete')}
                              </button>
                            )}
                            <button
                              className="btn-delete-request"
                              onClick={() => deleteRequest(r._id)}
                              disabled={deletingRequestId === r._id || submittingRequest === r._id}
                            >
                              {deletingRequestId === r._id ? t('Deleting…') : t('Delete')}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'report' && (
        <div className="material-report-section">
          <div className="tab-header">
            <div>
              <p className="eyebrow">{t('Material Report')}</p>
              <h1 className="page-title">{t('Material Usage by Staff')}</h1>
              <p className="page-subtitle">
                {t('Total material quantity requested by each delivery staff member.')}
              </p>
            </div>
            <button className="btn-refresh" onClick={fetchMaterialReport} type="button">
              ↻ {t('Refresh')}
            </button>
          </div>

          {reportLoading ? (
            <div className="loading-container">
              <div className="loading-spinner"></div>
              <p>{t('Loading material report...')}</p>
            </div>
          ) : materialReport.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">📊</div>
              <h3>{t('No Material Usage Yet')}</h3>
              <p>{t('Delivery staff material requests will appear in this report.')}</p>
            </div>
          ) : (
            <div className="material-report-table-wrap">
              <table className="material-report-table">
                <thead>
                  <tr>
                    <th>{t('Delivery Staff')}</th>
                    <th>{t('Total Requests')}</th>
                    <th>{t('Total Quantity')}</th>
                    <th>{t('Total Value (ETB)')}</th>
                  </tr>
                </thead>
                <tbody>
                  {materialReport.map((r) => (
                    <tr key={r.staffName}>
                      <td><strong>{r.staffName}</strong></td>
                      <td>{r.requests}</td>
                      <td>{r.totalQuantity}</td>
                      <td>ETB {Number(r.totalValue || 0).toFixed(2)}</td>
                    </tr>
                  ))}
                  <tr className="report-total-row">
                    <td><strong>{t('Total')}</strong></td>
                    <td><strong>{materialReport.reduce((sum, r) => sum + r.requests, 0)}</strong></td>
                    <td><strong>{materialReport.reduce((sum, r) => sum + r.totalQuantity, 0)}</strong></td>
                    <td><strong>ETB {Number(materialReport.reduce((sum, r) => sum + r.totalValue, 0) || 0).toFixed(2)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {!materials.length && activeSubTab === 'manage' ? (
        <div className="empty-state">
          <div className="empty-icon">📦</div>
          <h3>{t('No Materials Yet')}</h3>
          <p>{t('Add your first delivery material.')}</p>
          <PermissionGate permission={PERMISSIONS.MATERIALS_MANAGE} fallback={null}>
            <button className="btn-primary" onClick={() => { resetForm(); setShowForm(true); }}>
              + {t('Add Your First Material')}
            </button>
          </PermissionGate>
        </div>
      ) : activeSubTab === 'manage' && !filteredMaterials.length ? (
        <div className="empty-state search-empty-state">
          <div className="empty-icon">⌕</div>
          <h3>{t('No matching materials')}</h3>
          <p>{t('Try a different name, description, or category.')}</p>
          <button className="btn-secondary" onClick={() => { setSearchTerm(''); setActiveSearch(''); }}>
            {t('Clear Search')}
          </button>
        </div>
      ) : activeSubTab === 'manage' ? (
        <div className="material-table-wrap">
          <table className="material-table">
            <thead>
              <tr>
                <th>{t('Material Name')}</th>
                <th>{t('Description')}</th>
                <th>{t('Price (ETB)')}</th>
                <th>{t('Stock')}</th>
                <th>{t('Status')}</th>
                <th>{t('Actions')}</th>
              </tr>
            </thead>
            <tbody>
                {materialPagination.pageItems.map((material) => (
              <tr key={material._id}>
                <td>
                  <strong>{material.name}</strong>
                </td>
                <td>
                  {material.description ? (
                    <span className="material-description-small">{material.description}</span>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
                <td>
                  {material.price && material.price > 0 ? `ETB ${Number(material.price).toFixed(2)}` : t('Not set')}
                </td>
                <td>{material.quantityInStock}</td>
                <td>
                  <span className={`material-badge ${material.isActive ? 'active' : 'disabled'}`}>
                    {material.isActive ? t('Active') : t('Disabled')}
                  </span>
                </td>
                  <td>
                    <PermissionGate permission={PERMISSIONS.MATERIALS_MANAGE} fallback={null}>
                      <div className="material-table-actions">
                        <button
                          className={`btn-toggle ${material.isActive ? 'disable' : 'enable'}`}
                          onClick={() => handleToggle(material)}
                          disabled={isSubmitting || deletingId === material._id}
                        >
                          {material.isActive ? t('Disable') : t('Enable')}
                        </button>
                        <button className="btn-edit" onClick={() => handleEdit(material)}>
                          {t('Edit')}
                        </button>
                        <button className="btn-delete" onClick={() => handleDelete(material._id)} disabled={deletingId === material._id}>
                          {t('Delete')}
                        </button>
                      </div>
                    </PermissionGate>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {activeSubTab === 'manage' && (
        <Pagination
          currentPage={materialPagination.currentPage}
          pageSize={materialPagination.pageSize}
          totalItems={materialPagination.totalItems}
          onPageChange={materialPagination.setPage}
        />
      )}
    </div>
  );
};

export default MaterialTab;
