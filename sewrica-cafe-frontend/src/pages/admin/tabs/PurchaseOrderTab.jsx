import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '../../../context/AuthContext';
import {
  purchaseOrderService,
  supplierService,
  ingredientService,
  uomService
} from '../../../services/api';
import {
  createDemoId,
  getDemoSupplyChainData,
  updateDemoSupplyChainData
} from '../../../services/supplyChainDemo';
import './StockTab.css';

const currency = new Intl.NumberFormat('en-ET', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatDateTime = (value) => {
  if (!value) return '--';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--';
  return new Intl.DateTimeFormat('en-ET', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
    timeZone: 'Africa/Addis_Ababa', timeZoneName: 'short'
  }).format(date);
};

const STATUS_LABELS = {
  draft: 'Draft', ordered: 'Ordered', partial: 'Partial', received: 'Received', cancelled: 'Cancelled'
};
const PAYMENT_LABELS = { pending: 'Pending', partial: 'Partial', paid: 'Paid' };

const PurchaseOrderTab = ({ readOnly = false, demoMode = false }) => {
  const { user } = useAuth();
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [, setUoms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [activeView, setActiveView] = useState('list');
  const [newPO, setNewPO] = useState({
    supplier: '', items: [], invoiceNumber: '', expectedDeliveryDate: '', notes: ''
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      if (demoMode) {
        const demoData = getDemoSupplyChainData();
        setPurchaseOrders(demoData.purchaseOrders);
        setSuppliers(demoData.suppliers);
        setIngredients(demoData.ingredients);
        setUoms(demoData.uoms);
        setLoading(false);
        return;
      }
      const [poRes, supplierRes, ingredientRes, uomRes] = await Promise.all([
        purchaseOrderService.getAll(),
        supplierService.getAll(),
        ingredientService.getAll(),
        uomService.getAll()
      ]);
      setPurchaseOrders(poRes.data || []);
      setSuppliers(supplierRes.data || []);
      setIngredients(ingredientRes.data || []);
      setUoms(uomRes.data || []);
    } catch (error) {
      toast.error(error.message || 'Failed to load purchase orders');
    } finally {
      setLoading(false);
    }
  }, [demoMode]);

  useEffect(() => { loadData(); }, [loadData]);

  const supplierById = useMemo(
    () => Object.fromEntries(suppliers.map(s => [s._id, s])),
    [suppliers]
  );

  const addPOItem = () => {
    setNewPO(prev => ({
      ...prev,
      items: [...prev.items, { ingredient: '', ingredientName: '', unit: '', orderedQuantity: '', unitCost: '', notes: '' }]
    }));
  };

  const removePOItem = (index) => {
    setNewPO(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index)
    }));
  };

  const updatePOItemField = (index, field, value) => {
    setNewPO(prev => ({
      ...prev,
      items: prev.items.map((item, i) => i === index ? { ...item, [field]: value } : item)
    }));
  };

  const createPurchaseOrder = async (event) => {
    event.preventDefault();
    if (readOnly) return;

    if (!newPO.supplier) {
      toast.error('Select a supplier');
      return;
    }
    if (!newPO.items || newPO.items.length === 0) {
      toast.error('Add at least one item');
      return;
    }

    const poItems = [];
    for (const item of newPO.items) {
      if (!item.ingredient || !item.orderedQuantity || !item.unitCost) {
        toast.error('Complete all item fields');
        return;
      }
      poItems.push({
        ingredient: item.ingredient,
        ingredientName: item.ingredientName,
        unit: item.unit,
        orderedQuantity: Number(item.orderedQuantity),
        unitCost: Number(item.unitCost),
        notes: item.notes || ''
      });
    }

    try {
      setSubmitting(true);
      if (demoMode) {
        const demoData = updateDemoSupplyChainData((data) => {
          const supplier = data.suppliers.find((item) => item._id === newPO.supplier);
          const order = {
            _id: createDemoId('po'),
            purchaseOrderNumber: `DEMO-PO-${String(data.purchaseOrders.length + 1).padStart(3, '0')}`,
            supplier: newPO.supplier,
            supplierName: supplier?.name || 'Demo supplier',
            status: 'draft',
            paymentStatus: 'pending',
            totalAmount: poItems.reduce((sum, item) => sum + item.orderedQuantity * item.unitCost, 0),
            orderDate: new Date().toISOString(),
            expectedDeliveryDate: newPO.expectedDeliveryDate,
            invoiceNumber: newPO.invoiceNumber,
            notes: newPO.notes,
            items: poItems.map((item) => ({
              ...item,
              _id: createDemoId('po-item'),
              receivedQuantity: 0
            }))
          };
          data.purchaseOrders.unshift(order);
          return data;
        });
        setPurchaseOrders(demoData.purchaseOrders);
        setNewPO({ supplier: '', items: [], invoiceNumber: '', expectedDeliveryDate: '', notes: '' });
        setActiveView('list');
        toast.success('Demo purchase order created locally');
        return;
      }
      const response = await purchaseOrderService.create({
        supplier: newPO.supplier,
        items: poItems,
        invoiceNumber: newPO.invoiceNumber,
        expectedDeliveryDate: newPO.expectedDeliveryDate,
        notes: newPO.notes
      });
      setPurchaseOrders(current => [response.data, ...current]);
      setNewPO({ supplier: '', items: [], invoiceNumber: '', expectedDeliveryDate: '', notes: '' });
      setActiveView('list');
      toast.success('Purchase order created');
      loadData();
    } catch (error) {
      toast.error(error.message || 'Failed to create purchase order');
    } finally {
      setSubmitting(false);
    }
  };

  const receivePO = async (id) => {
    if (readOnly) return;
    const po = purchaseOrders.find(p => p._id === id);
    if (!po) return;

    const receivedItems = po.items.map(item => ({
      itemId: item._id,
      quantity: item.orderedQuantity - (item.receivedQuantity || 0)
    })).filter(r => r.quantity > 0);

    if (receivedItems.length === 0) {
      toast.error('No items to receive');
      return;
    }

    try {
      setSubmitting(true);
      if (demoMode) {
        const demoData = updateDemoSupplyChainData((data) => {
          const order = data.purchaseOrders.find((item) => item._id === id);
          if (!order) return data;
          order.items.forEach((item) => {
            const quantity = Number(item.orderedQuantity) - Number(item.receivedQuantity || 0);
            if (quantity <= 0) return;
            const ingredient = data.ingredients.find((entry) => entry._id === item.ingredient);
            if (!ingredient) return;
            ingredient.quantity = Number(ingredient.quantity) + quantity;
            ingredient.unitPrice = Number(item.unitCost) || ingredient.unitPrice;
            ingredient.updatedAt = new Date().toISOString();
            item.receivedQuantity = Number(item.orderedQuantity);
            data.movementReport.stockIn.unshift({
              _id: createDemoId('stock-in'),
              ingredientId: ingredient._id,
              ingredientName: ingredient.name,
              quantity,
              unit: ingredient.unit,
              unitCost: Number(item.unitCost) || 0,
              totalValue: quantity * (Number(item.unitCost) || 0),
              supplier: order.supplierName,
              performedByName: user?.name || 'Demo Staff',
              createdAt: new Date().toISOString()
            });
          });
          order.status = 'received';
          return data;
        });
        setPurchaseOrders(demoData.purchaseOrders);
        setIngredients(demoData.ingredients);
        toast.success('Demo purchase order received locally');
        return;
      }
      await purchaseOrderService.receive(id, { receivedItems, receivedByName: user?.name || '' });
      setPurchaseOrders(current => current.map(p =>
        p._id === id ? { ...p, status: 'received' } : p
      ));
      toast.success('Purchase order received - stock updated');
      loadData();
    } catch (error) {
      toast.error(error.message || 'Failed to receive purchase order');
    } finally {
      setSubmitting(false);
    }
  };

  const cancelPO = async (id) => {
    if (readOnly) return;
    if (!window.confirm('Cancel this purchase order?')) return;
    try {
      if (demoMode) {
        const demoData = updateDemoSupplyChainData((data) => {
          data.purchaseOrders = data.purchaseOrders.map((order) => (
            order._id === id ? { ...order, status: 'cancelled' } : order
          ));
          return data;
        });
        setPurchaseOrders(demoData.purchaseOrders);
        toast.success('Demo purchase order cancelled locally');
        return;
      }
      await purchaseOrderService.cancel(id);
      setPurchaseOrders(current => current.map(p =>
        p._id === id ? { ...p, status: 'cancelled' } : p
      ));
      toast.success('Purchase order cancelled');
    } catch (error) {
      toast.error(error.message || 'Failed to cancel purchase order');
    }
  };

  if (loading) return <div className="stock-tab stock-loading">Loading purchase orders...</div>;

  return (
    <section className="stock-tab">
      <div className="stock-header">
        <div>
          <p className="stock-eyebrow">Purchasing</p>
          <h1>Purchase orders</h1>
          <p>Create purchase orders for suppliers and receive stock into inventory.</p>
        </div>
        {!readOnly && (
          <button className="stock-refresh" onClick={() => setActiveView('new')} type="button">
            + New purchase order
          </button>
        )}
      </div>

      {activeView === 'new' ? (
        <div className="stock-form-card">
          <h2>Create purchase order</h2>
          <form onSubmit={createPurchaseOrder}>
            <label htmlFor="po-supplier">Supplier</label>
            <select
              id="po-supplier"
              value={newPO.supplier}
              onChange={e => setNewPO({ ...newPO, supplier: e.target.value })}
            >
              <option value="">Select supplier</option>
              {suppliers.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>

            <label htmlFor="po-invoice">Invoice number</label>
            <input
              id="po-invoice"
              value={newPO.invoiceNumber}
              onChange={e => setNewPO({ ...newPO, invoiceNumber: e.target.value })}
              placeholder="Supplier invoice number"
            />

            <label htmlFor="po-expected">Expected delivery date</label>
            <input
              id="po-expected"
              type="date"
              value={newPO.expectedDeliveryDate}
              onChange={e => setNewPO({ ...newPO, expectedDeliveryDate: e.target.value })}
            />

            <h3>Items</h3>
            {newPO.items.map((item, index) => {
              return (
                <div key={index} className="stock-form-row">
                  <select
                    value={item.ingredient}
                    onChange={e => {
                      const ing = ingredients.find(i => i._id === e.target.value);
                      updatePOItemField(index, 'ingredient', e.target.value);
                      updatePOItemField(index, 'ingredientName', ing ? ing.name : '');
                      updatePOItemField(index, 'unit', ing ? ing.unit : '');
                    }}
                  >
                    <option value="">Select ingredient</option>
                    {ingredients.map(ing => (
                      <option key={ing._id} value={ing._id}>{ing.name} ({ing.unit})</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={item.orderedQuantity}
                    onChange={e => updatePOItemField(index, 'orderedQuantity', e.target.value)}
                    placeholder="Qty"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.unitCost}
                    onChange={e => updatePOItemField(index, 'unitCost', e.target.value)}
                    placeholder="Unit cost"
                  />
                  <button type="button" onClick={() => removePOItem(index)}>Remove</button>
                </div>
              );
            })}
            <button type="button" onClick={addPOItem}>+ Add item</button>

            <label htmlFor="po-notes">Notes (optional)</label>
            <textarea
              id="po-notes"
              value={newPO.notes}
              onChange={e => setNewPO({ ...newPO, notes: e.target.value })}
              rows={2}
            />

            <button type="submit" disabled={submitting}>Create purchase order</button>
            <button type="button" onClick={() => setActiveView('list')} className="stock-delete">Cancel</button>
          </form>
        </div>
      ) : (
        <>
          <div className="stock-stats">
            <div><span>Total POs</span><strong>{purchaseOrders.length}</strong></div>
            <div><span>Pending</span><strong>{purchaseOrders.filter(p => p.status === 'draft' || p.status === 'ordered').length}</strong></div>
            <div><span>Received</span><strong>{purchaseOrders.filter(p => p.status === 'received').length}</strong></div>
          </div>

          <div className="stock-table-wrap">
            <table className="stock-table">
              <thead>
                <tr>
                  <th>PO number</th>
                  <th>Supplier</th>
                  <th>Status</th>
                  <th>Total amount</th>
                  <th>Payment</th>
                  <th>Order date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {purchaseOrders.map(po => {
                  const supplier = supplierById[po.supplier];
                  return (
                    <tr key={po._id}>
                      <td><strong>{po.purchaseOrderNumber}</strong></td>
                      <td>{supplier ? supplier.name : po.supplierName}</td>
                      <td>
                        <span className={`po-status po-status-${po.status}`}>
                          {STATUS_LABELS[po.status] || po.status}
                        </span>
                      </td>
                      <td>ETB {currency.format(po.totalAmount || 0)}</td>
                      <td>{PAYMENT_LABELS[po.paymentStatus] || po.paymentStatus}</td>
                      <td>{formatDateTime(po.orderDate)}</td>
                      <td>
                        {!readOnly && po.status === 'draft' && (
                          <button className="stock-delete" onClick={() => cancelPO(po._id)}>
                            Cancel
                          </button>
                        )}
                        {!readOnly && (po.status === 'draft' || po.status === 'ordered' || po.status === 'partial') && (
                          <button className="stock-save" onClick={() => receivePO(po._id)}>
                            Receive
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};

export default PurchaseOrderTab;
