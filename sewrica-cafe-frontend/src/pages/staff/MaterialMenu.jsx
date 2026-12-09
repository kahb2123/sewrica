// src/pages/staff/MaterialMenu.jsx
import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/useLanguage';
import { materialService, orderService } from '../../services/api';
import { toast } from 'react-toastify';
import './MaterialMenu.css';

const categoryLabels = {
  thermal_bag: 'Thermal Bag',
  packaging: 'Packaging',
  utensils: 'Utensils',
  container: 'Extra Container',
  other: 'Other',
};

const MaterialMenu = () => {
  const { hasRole } = useAuth();
  const { t } = useLanguage();
  const isDelivery = hasRole('delivery');
  const [materials, setMaterials] = useState([]);
  const [requests, setRequests] = useState([]);
  const [assignedOrders, setAssignedOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [requestLoading, setRequestLoading] = useState(false);
  const [notes, setNotes] = useState('');
  const [selections, setSelections] = useState({});
  const [activeSection, setActiveSection] = useState('menu');
  const [searchOrder, setSearchOrder] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  const loadMaterials = useCallback(async () => {
    try {
      const response = await materialService.getAll({ active: 'true' });
      const list = Array.isArray(response?.materials) ? response.materials : [];
      list.sort((a, b) => Number(b.quantityInStock || 0) - Number(a.quantityInStock || 0));
      setMaterials(list);
    } catch (error) {
      console.error('Error fetching materials:', error);
      toast.error(error.message || t('Failed to load material menu'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  const loadAssignedOrders = useCallback(async () => {
    try {
      const orders = await orderService.getMyDeliveryOrders();
      // Filter for active orders that are not yet delivered
      const activeOrders = orders.filter(o => 
        ['pending', 'confirmed', 'preparing', 'cooking', 'ready', 'out-for-delivery'].includes(o.status)
      );
      setAssignedOrders(activeOrders);
    } catch (error) {
      console.error('Error fetching assigned orders:', error);
    }
  }, []);

  const loadRequests = useCallback(async () => {
    try {
      const response = await materialService.getMyRequests({
        status: filterStatus !== 'all' ? filterStatus : undefined,
        orderNumber: searchOrder || undefined,
      });
      const list = Array.isArray(response?.requests) ? response.requests : [];
      setRequests(list);
    } catch (error) {
      console.error('Error fetching material requests:', error);
      toast.error(error.message || t('Failed to load material history'));
    }
  }, [filterStatus, searchOrder, t]);

  const stockStatus = (stock) => {
    const s = Number(stock || 0);
    if (s <= 0) return { label: t('Out of Stock'), class: 'out-of-stock' };
    if (s <= 5) return { label: t('Low Stock'), class: 'low-stock' };
    return { label: t('In Stock'), class: 'in-stock' };
  };

  useEffect(() => {
    if (!isDelivery) return;
    loadMaterials();
    loadRequests();
    loadAssignedOrders();
  }, [isDelivery, loadMaterials, loadRequests, loadAssignedOrders]);

  const changeQuantity = (materialId, delta) => {
    setSelections((current) => {
      const next = { ...current };
      const qty = (current[materialId] || 0) + delta;
      if (qty <= 0) {
        delete next[materialId];
      } else {
        next[materialId] = qty;
      }
      return next;
    });
  };

  const selectedItems = useCallback(() => {
    return Object.entries(selections).map(([materialId, quantity]) => {
      const material = materials.find((m) => m._id === materialId);
      return {
        materialId,
        materialName: material ? material.name : '',
        quantity,
      };
    });
  }, [selections, materials]);

  const totalItems = Object.values(selections).reduce((sum, q) => sum + q, 0);

  const placeRequest = async (e) => {
    e.preventDefault();
    if (!isDelivery) return;
    const items = selectedItems();
    if (!items.length) {
      toast.warning(t('Select at least one material'));
      return;
    }
    if (!selectedOrder) {
      toast.warning(t('Please select an order first'));
      return;
    }

    setRequestLoading(true);
    try {
      await materialService.createRequest({
        materialId: items[0].materialId,
        quantity: items[0].quantity,
        notes,
        orderNumber: selectedOrder.orderNumber || selectedOrder.dailyOrderNumber,
      });
      // If multiple materials, record each as its own request
      for (let i = 1; i < items.length; i += 1) {
        await materialService.createRequest({
          materialId: items[i].materialId,
          quantity: items[i].quantity,
          notes,
          orderNumber: selectedOrder.orderNumber || selectedOrder.dailyOrderNumber,
        });
      }
      toast.success(t('Material request recorded'));
      setNotes('');
      setSelections({});
      setActiveSection('history');
      loadRequests();
    } catch (error) {
      toast.error(error.response?.data?.message || t('Failed to record material request'));
    } finally {
      setRequestLoading(false);
    }
  };

  const cancelRequest = async (id) => {
    if (!window.confirm(t('Cancel this material request?'))) return;
    try {
      await materialService.cancelRequest(id);
      toast.success(t('Request cancelled'));
      loadRequests();
    } catch (error) {
      toast.error(error.response?.data?.message || t('Failed to cancel request'));
    }
  };

  const groupByOrder = (list) => {
    const groups = new Map();
    list.forEach((r) => {
      const key = r.orderNumber || 'ΓÇö';
      const group = groups.get(key) || [];
      group.push(r);
      groups.set(key, group);
    });
    return [...groups.entries()].map(([orderNumberKey, items]) => ({
      orderNumber: orderNumberKey,
      items: items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    }));
  };

  const statusLabel = (status) => {
    const labels = {
      pending: t('Pending'),
      fulfilled: t('Fulfilled'),
      returned: t('Returned'),
      cancelled: t('Cancelled'),
    };
    return labels[status] || status;
  };

  if (!isDelivery) {
    return null;
  }

  return (
    <div className="material-menu">
      <div className="material-header">
        <div>
          <h1 className="page-title">{t('Delivery Material Menu')}</h1>
          <p className="page-subtitle">
            {t('Request delivery materials. Every request is linked to your staff profile.')}
          </p>
        </div>
        <nav className="material-nav">
          <button
            className={`nav-tab ${activeSection === 'menu' ? 'active' : ''}`}
            onClick={() => setActiveSection('menu')}
          >
            ≡ƒôª {t('Material Menu')}
          </button>
          <button
            className={`nav-tab ${activeSection === 'history' ? 'active' : ''}`}
            onClick={() => setActiveSection('history')}
          >
            ≡ƒô£ {t('My Material History')}
          </button>
        </nav>
      </div>

      {activeSection === 'menu' && (
        <section className="material-menu-section">
          <div className="order-form-card">
            <h2>{t('Request Materials')}</h2>
            {loading ? (
              <div className="loading-state">{t('Loading material menu...')}</div>
            ) : materials.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">≡ƒôª</div>
                <h3>{t('No materials available')}</h3>
                <p>{t('No active delivery materials at the moment.')}</p>
              </div>
            ) : (
              <>
                <form onSubmit={placeRequest} className="request-form">
                  <div className="form-group">
                    <label>{t('Select Order *')}</label>
                    <select
                      value={selectedOrder ? (selectedOrder.orderNumber || selectedOrder.dailyOrderNumber || selectedOrder._id) : ''}
                      onChange={(e) => {
                        const selected = assignedOrders.find(o => (o.orderNumber || o.dailyOrderNumber || o._id) === e.target.value);
                        setSelectedOrder(selected || null);
                      }}
                      required
                    >
                      <option value="">{t('Select an assigned order...')}</option>
                      {assignedOrders.map((order) => (
                        <option key={order._id} value={order.orderNumber || order.dailyOrderNumber || order._id}>
                          #{order.orderNumber || order.dailyOrderNumber || order._id} - {order.customer?.name || order.orderName || t('No Customer')} - {order.status}
                        </option>
                      ))}
                    </select>
                    {assignedOrders.length === 0 && (
                      <small className="form-hint">{t('No active assigned orders. Please check your delivery dashboard.')}</small>
                    )}
                  </div>
                  <div className="form-group">
                    <label>{t('Notes (optional)')}</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={t('Add notes...')}
                    />
                  </div>
                  <h3>{t('Select Materials')}</h3>
                  <div className="material-table-wrap">
                    <table className="material-table">
                      <thead>
                        <tr>
                          <th>{t('Material')}</th>
                          <th>{t('Price (ETB)')}</th>
                          <th>{t('Stock')}</th>
                          <th>{t('Qty to Request')}</th>
                          <th>{t('Action')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {materials.map((material) => {
                          const stock = Number(material.quantityInStock || 0);
                          const status = stockStatus(stock);
                          const qty = selections[material._id] || 0;
                          const isOutOfStock = stock <= 0;
                          const atStockLimit = qty >= stock;
                          return (
                                <tr key={material._id} className={isOutOfStock ? 'out-of-stock-row' : ''}>
                                  <td>
                                    <strong>{material.name}</strong>
                                    <br />
                                    <span className="material-category">
                                      {material.category === 'other' && material.customCategory ? material.customCategory : categoryLabels[material.category] || material.category}
                                    </span>
                                  </td>
                                  <td>
                                    {material.price && material.price > 0 ? `ETB ${Number(material.price).toFixed(2)}` : t('Not set')}
                                  </td>
                                  <td>
                                <span className={`stock-badge ${status.class}`}>{status.label}</span>
                                <br />
                                <span>{stock}</span>
                              </td>
                              <td>
                                <div className="qty-controls">
                                  <button
                                    type="button"
                                    onClick={() => changeQuantity(material._id, -1)}
                                    disabled={qty <= 0 || requestLoading || isOutOfStock}
                                    aria-label={t('Remove one')}
                                  >
                                    ΓêÆ
                                  </button>
                                  <span className="qty-value">{qty}</span>
                                  <button
                                    type="button"
                                    onClick={() => changeQuantity(material._id, 1)}
                                    disabled={requestLoading || isOutOfStock || atStockLimit}
                                    aria-label={t('Add one')}
                                  >
                                    +
                                  </button>
                                </div>
                                {isOutOfStock && (
                                  <small className="out-of-stock-hint">{t('No stock available')}</small>
                                )}
                              </td>
                              <td>
                                {isOutOfStock ? (
                                  <span className="status-badge status-out">{t('Out of Stock')}</span>
                                ) : (
                                  <span className="status-badge status-available">{t('Available')}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="request-summary">
                    <span>{t('Selected')}: {totalItems} {t('items')}</span>
                    <button
                      type="submit"
                      className="btn-submit"
                      disabled={!totalItems || requestLoading}
                    >
                      {requestLoading ? t('RecordingΓÇª') : t('Request Materials')}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </section>
      )}

      {activeSection === 'history' && (
        <section className="material-history-section">
          <div className="history-toolbar">
            <div className="search-wrap">
              <label>{t('Filter by Order Number')}</label>
              <input
                type="text"
                value={searchOrder}
                onChange={(e) => setSearchOrder(e.target.value)}
                placeholder={t('Search order number...')}
              />
            </div>
            <div className="status-filter">
              <label>{t('Status')}</label>
              <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                <option value="all">{t('All')}</option>
                <option value="pending">{t('Pending')}</option>
                <option value="fulfilled">{t('Fulfilled')}</option>
                <option value="cancelled">{t('Cancelled')}</option>
                <option value="returned">{t('Returned')}</option>
              </select>
            </div>
            <button className="btn-refresh" onClick={loadRequests}>
              Γå╗
            </button>
          </div>

            {requests.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">≡ƒô¡</div>
                <h3>{t('No material requests yet')}</h3>
                <p>{t('Your material requests will appear here.')}</p>
              </div>
            ) : (
              <div className="order-groups">
                {groupByOrder(requests).map((group) => (
                  <div key={group.orderNumber} className="order-group">
                    <div className="order-group-header">
                      <span className="order-item-count">{group.items.length} {t('items')}</span>
                    </div>
                  <div className="material-table">
                    <table>
                      <thead>
                        <tr>
                          <th>{t('Material')}</th>
                          <th>{t('Qty')}</th>
                          <th>{t('Unit Price')}</th>
                          <th>{t('Requested At')}</th>
                          <th>{t('Status')}</th>
                          <th>{t('Action')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.items.map((r) => (
                          <tr key={r._id}>
                            <td>{r.materialName || r.name}</td>
                            <td>{r.quantity}</td>
                            <td>ETB {Number(r.unitPrice || 0).toFixed(2)}</td>
                            <td>{new Date(r.createdAt).toLocaleString()}</td>
                            <td>
                              <span className={`status-badge status-${r.status}`}>
                                {statusLabel(r.status)}
                              </span>
                            </td>
                            <td>
                              {r.status === 'pending' && (
                                <button
                                  className="btn-cancel-sm"
                                  onClick={() => cancelRequest(r._id)}
                                >
                                  {t('Cancel')}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default MaterialMenu;
