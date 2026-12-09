import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
  wasteRecordService,
  ingredientService,
  stockAdjustmentService
} from '../../../services/api';
import { getDemoSupplyChainData } from '../../../services/supplyChainDemo';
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

const REASON_LABELS = {
  expired: 'Expired', damaged: 'Damaged', waste: 'Waste',
  preparation_loss: 'Prep loss', stock_discrepancy: 'Stock discrepancy', other: 'Other'
};
const ADJUST_TYPE_LABELS = { increase: 'Stock in', decrease: 'Stock out' };
const ADJUST_REASON_LABELS = { physical_count: 'Physical count', correction: 'Correction', found: 'Found', other: 'Other' };

const InventoryTab = ({ demoMode = false }) => {
  const [wasteRecords, setWasteRecords] = useState([]);
  const [stockAdjustments, setStockAdjustments] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState('waste');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      if (demoMode) {
        const demoData = getDemoSupplyChainData();
        setWasteRecords(demoData.wasteRecords);
        setStockAdjustments(demoData.stockAdjustments);
        setIngredients(demoData.ingredients);
        setLoading(false);
        return;
      }
      const [wasteRes, adjustRes, ingredientRes] = await Promise.all([
        wasteRecordService.getAll(),
        stockAdjustmentService.getAll(),
        ingredientService.getAll()
      ]);
      setWasteRecords(wasteRes.data || []);
      setStockAdjustments(adjustRes.data || []);
      setIngredients(ingredientRes.data || []);
    } catch (error) {
      toast.error(error.message || 'Failed to load inventory records');
    } finally {
      setLoading(false);
    }
  }, [demoMode]);

  useEffect(() => { loadData(); }, [loadData]);

  const ingredientById = useMemo(
    () => Object.fromEntries(ingredients.map(i => [i._id, i])),
    [ingredients]
  );

  if (loading) return <div className="stock-tab stock-loading">Loading inventory records...</div>;

  return (
    <section className="stock-tab">
      <div className="stock-header">
        <div>
          <p className="stock-eyebrow">Inventory control</p>
          <h1>Waste &amp; stock adjustments</h1>
          <p>Record waste, spoilage, and manual stock adjustments. Stock is automatically deducted when orders are delivered.</p>
        </div>
        <div className="stock-header-actions">
          <button className="stock-refresh" onClick={() => setActiveView('waste')} type="button">Waste records</button>
          <button className="stock-refresh" onClick={() => setActiveView('adjustments')} type="button">Stock adjustments</button>
        </div>
      </div>

      {activeView === 'waste' ? (
        <>
          <div className="stock-stats">
            <div><span>Waste records</span><strong>{wasteRecords.length}</strong></div>
            <div><span>Total loss value</span><strong>ETB {currency.format(wasteRecords.reduce((sum, w) => sum + (Number(w.totalLossValue) || 0), 0))}</strong></div>
          </div>

          <div className="stock-table-wrap">
            <table className="stock-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Ingredient</th>
                  <th>Quantity</th>
                  <th>Reason</th>
                  <th>Loss value</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {wasteRecords.map(w => {
                  const ing = ingredientById[w.ingredient];
                  return (
                    <tr key={w._id}>
                      <td>{formatDateTime(w.date)}</td>
                      <td><strong>{w.ingredientName || (ing ? ing.name : 'Unknown')}</strong></td>
                      <td>{w.quantity} {w.unitAbbreviation || ''}</td>
                      <td>{REASON_LABELS[w.reason] || w.reason}</td>
                      <td>ETB {currency.format(w.totalLossValue || 0)}</td>
                      <td>{w.responsibleEmployeeName || 'Unknown'}</td>
                    </tr>
                  );
                })}
                {wasteRecords.length === 0 && (
                  <tr><td colSpan={6} className="stock-report-empty">No waste records yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <div className="stock-stats">
            <div><span>Adjustments</span><strong>{stockAdjustments.length}</strong></div>
          </div>

          <div className="stock-table-wrap">
            <table className="stock-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Ingredient</th>
                  <th>Type</th>
                  <th>Quantity</th>
                  <th>Reason</th>
                  <th>Value</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {stockAdjustments.map(a => {
                  const ing = ingredientById[a.ingredient];
                  return (
                    <tr key={a._id}>
                      <td>{formatDateTime(a.date)}</td>
                      <td><strong>{a.ingredientName || (ing ? ing.name : 'Unknown')}</strong></td>
                      <td>{ADJUST_TYPE_LABELS[a.adjustmentType] || a.adjustmentType}</td>
                      <td>{a.quantity} {a.unitAbbreviation || ''}</td>
                      <td>{ADJUST_REASON_LABELS[a.reason] || a.reason}</td>
                      <td>ETB {currency.format(a.totalValue || 0)}</td>
                      <td>{a.performedByName || 'Unknown'}</td>
                    </tr>
                  );
                })}
                {stockAdjustments.length === 0 && (
                  <tr><td colSpan={7} className="stock-report-empty">No stock adjustments yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};

export default InventoryTab;
