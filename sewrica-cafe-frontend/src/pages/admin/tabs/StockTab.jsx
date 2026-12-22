import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '../../../context/AuthContext';
import { ingredientService } from '../../../services/api';
import {
  createDemoId,
  getDemoSupplyChainData,
  resetDemoSupplyChainData,
  updateDemoSupplyChainData
} from '../../../services/supplyChainDemo';
import Pagination from '../../../components/Pagination';
import usePagination from '../../../hooks/usePagination';
import RecipeTab from './RecipeTab';
import PurchaseOrderTab from './PurchaseOrderTab';
import InventoryTab from './InventoryTab';
import ExpenseTab from './ExpenseTab';
import FinancialTab from './FinancialTab';
import TaxTab from './TaxTab';
import './StockTab.css';

const currency = new Intl.NumberFormat('en-ET', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const UNITS = ['piece', 'kg', 'g', 'liter', 'ml', 'pack', 'box'];
const NEW_INGREDIENT = '__new__';

const REASONS = [
  { value: 'consumption', label: 'Used in cooking' },
  { value: 'waste', label: 'Wasted / spoiled' },
  { value: 'damage', label: 'Damaged' },
  { value: 'correction', label: 'Stock correction' },
  { value: 'other', label: 'Other' }
];

const REASON_LABELS = Object.fromEntries(REASONS.map((reason) => [reason.value, reason.label]));

const toInputDate = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getPeriodRange = (period) => {
  const today = new Date();
  const end = toInputDate(today);
  if (period === 'daily') return { start: end, end };
  if (period === 'weekly') {
    const startDate = new Date(today);
    startDate.setDate(startDate.getDate() - 6);
    return { start: toInputDate(startDate), end };
  }
  const startDate = new Date(today.getFullYear(), today.getMonth(), 1);
  return { start: toInputDate(startDate), end };
};

const emptyPurchase = { ingredientId: '', quantity: '', unitCost: '' };
const emptyWithdrawal = { ingredientId: '', quantity: '', reason: 'consumption', note: '' };
const emptyNewIngredient = { name: '', unit: 'piece', quantity: '', unitPrice: '', reorderLevel: '0' };

const lineValue = (item) => (Number(item.unitPrice) || 0) * (Number(item.quantity) || 0);
const isValidAmount = (value) => Number.isFinite(Number(value)) && Number(value) >= 0;

const formatDateTime = (value) => {
  if (!value) return '--';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--';
  return new Intl.DateTimeFormat('en-ET', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Addis_Ababa',
    timeZoneName: 'short'
  }).format(date);
};

const StockTab = ({ readOnly = false, initialDemoMode = false, lockDemoMode = false }) => {
  const { user } = useAuth();
  const [demoMode, setDemoMode] = useState(initialDemoMode);
  const [demoVersion, setDemoVersion] = useState(0);
  const [ingredients, setIngredients] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [editingStockId, setEditingStockId] = useState(null);
  const [editingStockOriginal, setEditingStockOriginal] = useState(null);
  const [purchase, setPurchase] = useState(emptyPurchase);
  const [withdrawal, setWithdrawal] = useState(emptyWithdrawal);
  const [newIngredient, setNewIngredient] = useState(emptyNewIngredient);
  const [activeView, setActiveView] = useState('manage');
  const [activeSubTab, setActiveSubTab] = useState('manage');
  const [reportPeriod, setReportPeriod] = useState('monthly');
  const [reportRange, setReportRange] = useState(() => getPeriodRange('monthly'));
  const [movementReport, setMovementReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [editingMovement, setEditingMovement] = useState(null);
  const [savingMovement, setSavingMovement] = useState(false);
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryFilter, setInventoryFilter] = useState('all');
  const stockFormsRef = useRef(null);

  const creatingNew = purchase.ingredientId === NEW_INGREDIENT;

  const loadData = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      if (demoMode) {
        const demoData = getDemoSupplyChainData();
        setIngredients(demoData.ingredients);
        setWithdrawals(demoData.withdrawals);
        setLoading(false);
        return;
      }
      const [ingredientResponse, withdrawalResponse] = await Promise.all([
        ingredientService.getAll(),
        ingredientService.getWithdrawals(50)
      ]);
      setIngredients(ingredientResponse.data || []);
      setWithdrawals(withdrawalResponse.data || []);
    } catch (error) {
      toast.error(error.message || 'Failed to load stock data');
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [demoMode]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    if (activeView !== 'report') return undefined;

    if (demoMode) {
      setReportLoading(true);
      const demoData = getDemoSupplyChainData();
      setMovementReport({
        stockIn: demoData.movementReport.stockIn.filter((entry) => (
          entry.createdAt.slice(0, 10) >= reportRange.start
          && entry.createdAt.slice(0, 10) <= reportRange.end
        )),
        stockOut: demoData.movementReport.stockOut.filter((entry) => (
          entry.createdAt.slice(0, 10) >= reportRange.start
          && entry.createdAt.slice(0, 10) <= reportRange.end
        )),
        period: reportRange
      });
      setReportLoading(false);
      return undefined;
    }

    let cancelled = false;
    setReportLoading(true);
    ingredientService.getMovementReport(reportRange)
      .then((response) => {
        if (!cancelled) setMovementReport(response.data);
      })
      .catch((error) => {
        if (!cancelled) {
          toast.error(error.message || 'Failed to load stock movement report');
          setMovementReport(null);
        }
      })
      .finally(() => {
        if (!cancelled) setReportLoading(false);
      });

    return () => { cancelled = true; };
  }, [activeView, demoMode, reportRange]);

  const ingredientById = useMemo(
    () => Object.fromEntries(ingredients.map((item) => [item._id, item])),
    [ingredients]
  );

  const purchaseIngredient = creatingNew ? null : ingredientById[purchase.ingredientId] || null;
  const withdrawalIngredient = withdrawal.ingredientId ? ingredientById[withdrawal.ingredientId] : null;
  const purchaseQuantity = Number(purchase.quantity);
  const withdrawalQuantity = Number(withdrawal.quantity);
  const stockInBalance = purchaseIngredient
    && Number.isFinite(purchaseQuantity)
    && purchaseQuantity > 0
    ? Number(purchaseIngredient.quantity || 0) + purchaseQuantity
    : null;
  const newIngredientBalance = creatingNew
    && Number.isFinite(Number(newIngredient.quantity))
    && Number(newIngredient.quantity) > 0
    ? Number(newIngredient.quantity)
    : null;
  const stockOutBalance = withdrawalIngredient
    && Number.isFinite(withdrawalQuantity)
    && withdrawalQuantity > 0
    ? Number(withdrawalIngredient.quantity || 0) - withdrawalQuantity
    : null;

  const stats = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    return {
      total: ingredients.length,
      totalPrice: ingredients.reduce((sum, item) => sum + lineValue(item), 0),
      low: ingredients.filter((item) => Number(item.quantity) <= Number(item.reorderLevel)).length,
      todayOut: withdrawals.filter((item) => new Date(item.createdAt) >= startOfDay).length
    };
  }, [ingredients, withdrawals]);

  const movementRows = useMemo(() => {
    const stockIn = movementReport?.stockIn || [];
    const stockOut = movementReport?.stockOut || [];
    const sumQuantities = (entries) => entries.reduce((totals, entry) => {
      const unit = entry.unit || 'unit';
      totals[unit] = (totals[unit] || 0) + (Number(entry.quantity) || 0);
      return totals;
    }, {});
    const sumValue = (entries) => entries.reduce((total, entry) => total + (Number(entry.totalValue) || 0), 0);
    const byReason = Object.fromEntries(REASONS.map(({ value }) => [
      value,
      stockOut.filter((entry) => entry.reason === value)
    ]));
    return {
      stockIn,
      stockOut,
      totalIn: sumQuantities(stockIn),
      totalOut: sumQuantities(stockOut),
      outByReason: Object.fromEntries(Object.entries(byReason).map(([reason, entries]) => [
        reason,
        { quantities: sumQuantities(entries), value: sumValue(entries), count: entries.length }
      ])),
      stockInValue: sumValue(stockIn),
      stockOutValue: sumValue(stockOut)
    };
  }, [movementReport]);
  const filteredIngredients = useMemo(() => ingredients.filter((item) => {
    const matchesSearch = String(item.name || '').toLowerCase().includes(inventorySearch.trim().toLowerCase());
    const quantity = Number(item.quantity);
    const reorderLevel = Number(item.reorderLevel);
    const matchesFilter = inventoryFilter === 'low'
      ? quantity > 0 && quantity <= reorderLevel
      : inventoryFilter === 'out'
        ? quantity <= 0
        : true;
    return matchesSearch && matchesFilter;
  }), [ingredients, inventoryFilter, inventorySearch]);
  const ingredientPagination = usePagination(
    filteredIngredients,
    10,
    `${inventorySearch}|${inventoryFilter}`
  );
  const withdrawalPagination = usePagination(withdrawals);
  const stockInPagination = usePagination(
    movementRows.stockIn,
    10,
    `${reportRange.start}|${reportRange.end}`
  );
  const stockOutPagination = usePagination(
    movementRows.stockOut,
    10,
    `${reportRange.start}|${reportRange.end}`
  );

  const formatQuantities = (quantities) => {
    const entries = Object.entries(quantities || {});
    return entries.length
      ? entries.map(([unit, quantity]) => `${Number(quantity.toFixed(2))} ${unit}`).join(' · ')
      : '0';
  };

  const setPeriod = (period) => {
    setReportPeriod(period);
    if (period !== 'custom') setReportRange(getPeriodRange(period));
  };

  const applyDemoSnapshot = (demoData) => {
    setIngredients(demoData.ingredients);
    setWithdrawals(demoData.withdrawals);
    setMovementReport(demoData.movementReport);
    setPurchase(emptyPurchase);
    setWithdrawal(emptyWithdrawal);
    setNewIngredient(emptyNewIngredient);
    setEditingStockId(null);
    setEditingStockOriginal(null);
    setEditingMovement(null);
  };

  const startDemo = () => {
    const demoData = resetDemoSupplyChainData();
    applyDemoSnapshot(demoData);
    setDemoMode(true);
    setActiveSubTab('manage');
    setActiveView('manage');
    setDemoVersion((version) => version + 1);
  };

  const resetDemo = () => {
    const demoData = resetDemoSupplyChainData();
    applyDemoSnapshot(demoData);
    setActiveSubTab('manage');
    setActiveView('manage');
    setDemoVersion((version) => version + 1);
    loadData(false);
  };

  const exitDemo = () => {
    if (lockDemoMode) return;
    setDemoMode(false);
    setActiveSubTab('manage');
    setActiveView('manage');
  };

  const backToStock = () => {
    setActiveSubTab('manage');
    setActiveView('manage');
    loadData(false);
  };

  const demoNotice = demoMode && (
    <aside className="stock-demo-notice" role="status">
      <strong>Demo mode</strong>
      <span>Sample data only. Changes stay in memory and are never sent to the live system.</span>
    </aside>
  );

  const beginMovementEdit = (entry, kind) => {
    setEditingMovement({
      id: entry._id,
      ingredientId: entry.ingredientId,
      kind,
      quantity: String(entry.quantity),
      unitCost: String(entry.unitCost ?? 0),
      reason: entry.reason || 'consumption',
      note: entry.note || ''
    });
  };

  const saveMovementEdit = async () => {
    const quantity = Number(editingMovement.quantity);
    const unitCost = Number(editingMovement.unitCost);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      toast.error('Amount must be greater than 0');
      return;
    }
    if (editingMovement.kind === 'stock_in' && (!Number.isFinite(unitCost) || unitCost < 0)) {
      toast.error('Unit cost cannot be negative');
      return;
    }

    try {
      setSavingMovement(true);
      if (demoMode) {
        const demoData = updateDemoSupplyChainData((data) => {
          if (editingMovement.kind === 'stock_in') {
            const movement = data.movementReport.stockIn.find((entry) => entry._id === editingMovement.id);
            if (!movement) return data;
            const ingredient = data.ingredients.find((item) => item._id === movement.ingredientId);
            if (ingredient) {
              ingredient.quantity = Number(ingredient.quantity) + quantity - Number(movement.quantity);
              ingredient.unitPrice = unitCost;
              ingredient.updatedAt = new Date().toISOString();
            }
            movement.quantity = quantity;
            movement.unitCost = unitCost;
            movement.totalValue = quantity * unitCost;
          } else {
            const movement = data.movementReport.stockOut.find((entry) => entry._id === editingMovement.id);
            if (!movement) return data;
            const ingredient = data.ingredients.find((item) => item._id === movement.ingredientId);
            if (ingredient) {
              ingredient.quantity = Number(ingredient.quantity) + Number(movement.quantity) - quantity;
              ingredient.updatedAt = new Date().toISOString();
              movement.remainingAfter = ingredient.quantity;
            }
            movement.quantity = quantity;
            movement.reason = editingMovement.reason;
            movement.note = editingMovement.note;
            movement.totalValue = quantity * (Number(ingredient?.unitPrice) || 0);
            data.withdrawals = data.movementReport.stockOut;
          }
          return data;
        });
        setMovementReport(demoData.movementReport);
        setEditingMovement(null);
        toast.success('Demo stock movement updated locally');
        loadData(false);
        return;
      }
      if (editingMovement.kind === 'stock_in') {
        await ingredientService.updatePurchase(
          editingMovement.ingredientId,
          editingMovement.id,
          { quantity, unitCost }
        );
        setMovementReport((current) => ({
          ...current,
          stockIn: current.stockIn.map((entry) => entry._id === editingMovement.id
            ? {
              ...entry,
              quantity,
              unitCost,
              totalValue: quantity * unitCost
            }
            : entry)
        }));
        toast.success('Stock-in record updated');
      } else {
        const response = await ingredientService.updateWithdrawal(editingMovement.id, {
          quantity,
          reason: editingMovement.reason,
          note: editingMovement.note
        });
        setMovementReport((current) => ({
          ...current,
          stockOut: current.stockOut.map((entry) => entry._id === editingMovement.id
            ? { ...entry, ...response.data }
            : entry)
        }));
        toast.success('Stock-out record updated');
      }
      setEditingMovement(null);
      loadData(false);
    } catch (error) {
      toast.error(error.message || 'Failed to update stock movement');
    } finally {
      setSavingMovement(false);
    }
  };

  const recordStockIn = async (event) => {
    event.preventDefault();
    if (readOnly) return;

    if (creatingNew) {
      if (!newIngredient.name.trim()) {
        toast.error('Enter a name for the new ingredient');
        return;
      }
      if (!isValidAmount(newIngredient.quantity) || !isValidAmount(newIngredient.unitPrice) || !isValidAmount(newIngredient.reorderLevel)) {
        toast.error('Enter valid quantity, price and reorder level values');
        return;
      }
      try {
        setSubmitting(true);
        if (demoMode) {
          const demoData = updateDemoSupplyChainData((data) => {
            const ingredient = {
              _id: createDemoId('ingredient'),
              name: newIngredient.name.trim(),
              unit: newIngredient.unit,
              quantity: Number(newIngredient.quantity || 0),
              unitPrice: Number(newIngredient.unitPrice || 0),
              reorderLevel: Number(newIngredient.reorderLevel || 0),
              supplier: user?.name || 'Demo Staff',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            };
            data.ingredients.push(ingredient);
            data.ingredients.sort((a, b) => a.name.localeCompare(b.name));
            if (ingredient.quantity > 0) {
              data.movementReport.stockIn.unshift({
                _id: createDemoId('stock-in'),
                ingredientId: ingredient._id,
                ingredientName: ingredient.name,
                quantity: ingredient.quantity,
                unit: ingredient.unit,
                unitCost: ingredient.unitPrice,
                totalValue: ingredient.quantity * ingredient.unitPrice,
                supplier: ingredient.supplier,
                performedByName: user?.name || 'Demo Staff',
                createdAt: new Date().toISOString()
              });
            }
            return data;
          });
          setIngredients(demoData.ingredients);
          setNewIngredient(emptyNewIngredient);
          setPurchase(emptyPurchase);
          toast.success(`${newIngredient.name.trim()} added to demo stock`);
          return;
        }
        const response = await ingredientService.create({
          name: newIngredient.name.trim(),
          unit: newIngredient.unit,
          quantity: Number(newIngredient.quantity || 0),
          unitPrice: Number(newIngredient.unitPrice || 0),
          reorderLevel: Number(newIngredient.reorderLevel || 0),
          supplier: user?.name || ''
        });
        setIngredients((current) => [...current, response.data].sort((a, b) => a.name.localeCompare(b.name)));
        setNewIngredient(emptyNewIngredient);
        setPurchase(emptyPurchase);
        toast.success(response.message || `${response.data.name} added to stock`);
        loadData(false);
      } catch (error) {
        toast.error(error.message || 'Failed to add the ingredient');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const quantity = Number(purchase.quantity);
    if (!purchase.ingredientId) {
      toast.error('Select an ingredient');
      return;
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      toast.error('Enter an amount greater than 0');
      return;
    }
    const unitCost = Number(purchase.unitCost);
    if (!Number.isFinite(unitCost) || unitCost < 0) {
      toast.error('Unit cost must be 0 or more');
      return;
    }

    try {
      setSubmitting(true);
      if (demoMode) {
        const demoData = updateDemoSupplyChainData((data) => {
          const ingredient = data.ingredients.find((item) => item._id === purchase.ingredientId);
          if (!ingredient) return data;
          const oldQuantity = Number(ingredient.quantity) || 0;
          const nextQuantity = oldQuantity + quantity;
          ingredient.unitPrice = nextQuantity > 0
            ? ((oldQuantity * Number(ingredient.unitPrice || 0)) + (quantity * unitCost)) / nextQuantity
            : unitCost;
          ingredient.quantity = nextQuantity;
          ingredient.updatedAt = new Date().toISOString();
          data.movementReport.stockIn.unshift({
            _id: createDemoId('stock-in'),
            ingredientId: ingredient._id,
            ingredientName: ingredient.name,
            quantity,
            unit: ingredient.unit,
            unitCost,
            totalValue: quantity * unitCost,
            supplier: user?.name || 'Demo Staff',
            performedByName: user?.name || 'Demo Staff',
            createdAt: new Date().toISOString()
          });
          return data;
        });
        setIngredients(demoData.ingredients);
        setPurchase((current) => ({ ...emptyPurchase, ingredientId: current.ingredientId }));
        toast.success('Demo stock-in recorded locally');
        return;
      }
      const response = await ingredientService.recordPurchase(purchase.ingredientId, {
        quantity,
        unitCost,
        supplier: user?.name || ''
      });
      setIngredients((current) => current.map((item) => (item._id === response.data._id ? response.data : item)));
      setPurchase((current) => ({ ...emptyPurchase, ingredientId: current.ingredientId }));
      toast.success(`${response.data.name} stock increased by ${quantity} ${response.data.unit}`);
      loadData(false);
    } catch (error) {
      toast.error(error.message || 'Failed to record stock in');
    } finally {
      setSubmitting(false);
    }
  };

  const recordStockOut = async (event) => {
    event.preventDefault();
    if (readOnly) return;
    const quantity = Number(withdrawal.quantity);

    if (!withdrawal.ingredientId) {
      toast.error('Select an ingredient');
      return;
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      toast.error('Enter an amount greater than 0');
      return;
    }
    if (withdrawalIngredient && quantity > Number(withdrawalIngredient.quantity)) {
      toast.error(`Only ${withdrawalIngredient.quantity} ${withdrawalIngredient.unit} is available`);
      return;
    }

    try {
      setSubmitting(true);
      if (demoMode) {
        const demoData = updateDemoSupplyChainData((data) => {
          const ingredient = data.ingredients.find((item) => item._id === withdrawal.ingredientId);
          if (!ingredient) return data;
          ingredient.quantity = Number(ingredient.quantity) - quantity;
          ingredient.updatedAt = new Date().toISOString();
          const movement = {
            _id: createDemoId('stock-out'),
            ingredientId: ingredient._id,
            ingredientName: ingredient.name,
            quantity,
            unit: ingredient.unit,
            reason: withdrawal.reason,
            note: withdrawal.note,
            totalValue: quantity * Number(ingredient.unitPrice || 0),
            remainingAfter: ingredient.quantity,
            performedByName: user?.name || 'Demo Staff',
            createdAt: new Date().toISOString()
          };
          data.withdrawals.unshift(movement);
          data.movementReport.stockOut.unshift(movement);
          return data;
        });
        setIngredients(demoData.ingredients);
        setWithdrawals(demoData.withdrawals);
        setWithdrawal((current) => ({ ...emptyWithdrawal, ingredientId: current.ingredientId }));
        toast.success('Demo stock-out recorded locally');
        return;
      }
      const response = await ingredientService.withdraw({
        ingredientId: withdrawal.ingredientId,
        quantity,
        reason: withdrawal.reason,
        note: withdrawal.note
      });
      setWithdrawal((current) => ({ ...emptyWithdrawal, ingredientId: current.ingredientId }));
      toast.success(`${quantity} ${response.data.unit} of ${response.data.ingredientName} taken out of stock`);
      loadData(false);
    } catch (error) {
      toast.error(error.message || 'Failed to record stock out');
    } finally {
      setSubmitting(false);
    }
  };

  const patchIngredientLocal = (id, field, value) => {
    setIngredients((current) => current.map((item) => (item._id === id ? { ...item, [field]: value } : item)));
  };

  const saveIngredient = async (item) => {
    if (readOnly) return;
    const name = String(item.name || '').trim();
    const quantity = Number(item.quantity ?? 0);
    const unitPrice = Number(item.unitPrice ?? 0);
    const reorderLevel = Number(item.reorderLevel ?? 0);
    if (!name) {
      toast.error('Ingredient name is required');
      return;
    }
    if (!UNITS.includes(item.unit)) {
      toast.error('Select a valid unit');
      return;
    }
    if (![quantity, unitPrice, reorderLevel].every(isValidAmount)) {
      toast.error('Quantity, price, and reorder level must be 0 or more');
      return;
    }
    try {
      setSavingId(item._id);
      if (demoMode) {
        const demoData = updateDemoSupplyChainData((data) => {
          data.ingredients = data.ingredients.map((entry) => (
            entry._id === item._id
              ? { ...entry, name, unit: item.unit, quantity, unitPrice, reorderLevel, updatedAt: new Date().toISOString() }
              : entry
          ));
          return data;
        });
        setIngredients(demoData.ingredients);
        setEditingStockId(null);
        setEditingStockOriginal(null);
        toast.success(`${name} updated in demo data`);
        return;
      }
      const response = await ingredientService.update(item._id, {
        name,
        unit: item.unit,
        quantity,
        unitPrice,
        reorderLevel
      });
      setIngredients((current) => current.map((entry) => (entry._id === item._id ? response.data : entry)));
      setEditingStockId(null);
      setEditingStockOriginal(null);
      toast.success(`${name} updated`);
    } catch (error) {
      toast.error(error.message || 'Failed to update ingredient');
    } finally {
      setSavingId(null);
    }
  };

  const beginStockEdit = (item) => {
    setEditingStockId(item._id);
    setEditingStockOriginal({
      name: item.name,
      unit: item.unit,
      quantity: item.quantity ?? 0,
      unitPrice: item.unitPrice ?? 0,
      reorderLevel: item.reorderLevel ?? 0
    });
  };

  const cancelStockEdit = (item) => {
    setIngredients((current) => current.map((entry) => (
      entry._id === item._id ? { ...entry, ...editingStockOriginal } : entry
    )));
    setEditingStockId(null);
    setEditingStockOriginal(null);
  };

  const deleteIngredient = async (item) => {
    if (readOnly) return;
    const confirmed = window.confirm(
      `Delete ${item.name}? It will be removed from available stock, but its history will be kept.`
    );
    if (!confirmed) return;

    const reason = window.prompt(`Why are you deleting ${item.name}?`);
    if (reason === null) return;
    if (!reason.trim()) {
      toast.error('Enter a reason to delete this ingredient');
      return;
    }

    try {
      setSavingId(item._id);
      if (demoMode) {
        const demoData = updateDemoSupplyChainData((data) => {
          data.ingredients = data.ingredients.filter((entry) => entry._id !== item._id);
          return data;
        });
        setIngredients(demoData.ingredients);
        toast.success(`${item.name} removed from demo data`);
        return;
      }
      await ingredientService.delete(item._id, reason.trim());
      setIngredients((current) => current.filter((entry) => entry._id !== item._id));
      toast.success(`${item.name} deleted`);
    } catch (error) {
      toast.error(error.message || 'Failed to delete ingredient');
    } finally {
      setSavingId(null);
    }
  };

  const addStockForIngredient = (item) => {
    setActiveSubTab('manage');
    setActiveView('manage');
    setPurchase({ ...emptyPurchase, ingredientId: item._id });
    stockFormsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const stockHeader = (
    <div className="stock-header">
      <div>
        <p className="stock-eyebrow">Supply chain</p>
        <h1>Inventory &amp; Finance</h1>
        <p>{readOnly
          ? 'Review stock, expenses, purchasing, and financial reports.'
          : 'Manage stock, purchasing, expenses, and financial records in one place.'}</p>
      </div>
      <div className="stock-header-actions">
        {demoMode ? (
          <>
            <button className="stock-refresh" onClick={resetDemo} type="button" disabled={loading}>Reset demo data</button>
            {!lockDemoMode && (
              <button className="stock-refresh" onClick={exitDemo} type="button">Exit demo mode</button>
            )}
          </>
        ) : !readOnly && (
          <button className="stock-refresh" onClick={startDemo} type="button" disabled={loading}>Try demo data</button>
        )}
        <button className="stock-refresh" onClick={() => loadData(false)} type="button" disabled={loading}>Refresh</button>
        <button className="stock-report-open" onClick={() => { setActiveView('report'); setActiveSubTab('manage'); }} type="button">
          View stock report
        </button>
      </div>

      <div className="stock-sub-nav">
        <button
          className={activeSubTab === 'manage' ? 'stock-sub-tab active' : 'stock-sub-tab'}
          onClick={() => { setActiveSubTab('manage'); setActiveView('manage'); }}
          type="button"
        >
          🔄 Stock In / Out
        </button>
        <button
          className={activeSubTab === 'recipes' ? 'stock-sub-tab active' : 'stock-sub-tab'}
          onClick={() => setActiveSubTab('recipes')}
          type="button"
        >
          🧾 Recipes
        </button>
        <button
          className={activeSubTab === 'purchase-orders' ? 'stock-sub-tab active' : 'stock-sub-tab'}
          onClick={() => setActiveSubTab('purchase-orders')}
          type="button"
        >
          📋 Purchase Orders
        </button>
        <button
          className={activeSubTab === 'inventory' ? 'stock-sub-tab active' : 'stock-sub-tab'}
          onClick={() => setActiveSubTab('inventory')}
          type="button"
        >
          ♻️ Waste & Adjustments
        </button>
        <button
          className={activeSubTab === 'financials' ? 'stock-sub-tab active' : 'stock-sub-tab'}
          onClick={() => setActiveSubTab('financials')}
          type="button"
        >
          💰 Financials
        </button>
        <button
          className={activeSubTab === 'expenses' ? 'stock-sub-tab active' : 'stock-sub-tab'}
          onClick={() => setActiveSubTab('expenses')}
          type="button"
        >
          🧾 Expenses
        </button>
        <button
          className={activeSubTab === 'tax' ? 'stock-sub-tab active' : 'stock-sub-tab'}
          onClick={() => setActiveSubTab('tax')}
          type="button"
        >
          🧾 Tax
        </button>
      </div>
    </div>
  );

  // Sub-tab views: Recipes, Purchase Orders, Waste & Adjustments, Financials, Tax
  if (activeSubTab === 'recipes') {
    return (
      <>
        {demoNotice}
        <button className="stock-refresh stock-sub-back" onClick={backToStock} type="button">
          ← Back to Inventory & Finance
        </button>
        <RecipeTab key={`recipes-${demoVersion}`} readOnly={readOnly} demoMode={demoMode} />
      </>
    );
  }
  if (activeSubTab === 'purchase-orders') {
    return (
      <>
        {demoNotice}
        <button className="stock-refresh stock-sub-back" onClick={backToStock} type="button">
          ← Back to Inventory & Finance
        </button>
        <PurchaseOrderTab key={`purchase-orders-${demoVersion}`} readOnly={readOnly} demoMode={demoMode} />
      </>
    );
  }
  if (activeSubTab === 'inventory') {
    return (
      <>
        {demoNotice}
        <button className="stock-refresh stock-sub-back" onClick={backToStock} type="button">
          ← Back to Inventory & Finance
        </button>
        <InventoryTab key={`inventory-${demoVersion}`} readOnly={readOnly} demoMode={demoMode} />
      </>
    );
  }
  if (activeSubTab === 'financials') {
    return (
      <>
        {demoNotice}
        <button className="stock-refresh stock-sub-back" onClick={backToStock} type="button">
          ← Back to Inventory & Finance
        </button>
        <FinancialTab key={`financials-${demoVersion}`} readOnly={readOnly} demoMode={demoMode} />
      </>
    );
  }
  if (activeSubTab === 'expenses') {
    return (
      <>
        {demoNotice}
        <button className="stock-refresh stock-sub-back" onClick={backToStock} type="button">
          ← Back to Inventory & Finance
        </button>
        <ExpenseTab key={`expenses-${demoVersion}`} readOnly={readOnly} demoMode={demoMode} />
      </>
    );
  }
  if (activeSubTab === 'tax') {
    return (
      <>
        {demoNotice}
        <button className="stock-refresh stock-sub-back" onClick={backToStock} type="button">
          ← Back to Inventory & Finance
        </button>
        <TaxTab key={`tax-${demoVersion}`} readOnly={readOnly} demoMode={demoMode} />
      </>
    );
  }

  if (loading) {
    return (
      <section className="stock-tab" aria-busy="true">
        {demoNotice}
        {stockHeader}
        <div className="stock-loading" role="status">Loading stock data...</div>
      </section>
    );
  }

  if (activeView === 'report') {
    const reasonCards = [
      { key: 'consumption', label: 'Used for cooking' },
      { key: 'waste', label: 'Wasted / spoiled' },
      { key: 'damage', label: 'Damaged' },
      { key: 'correction', label: 'Stock correction' },
      { key: 'other', label: 'Other stock out' }
    ];

    return (
      <section className="stock-tab stock-report-page">
        {demoNotice}
        <div className="stock-header">
          <div>
            <p className="stock-eyebrow">Supply chain analytics</p>
            <h1>Stock movement report</h1>
            <p>Review stock received and stock removed, grouped by period and reason.</p>
          </div>
          <button className="stock-refresh" onClick={() => setActiveView('manage')} type="button">
            Back to stock management
          </button>
        </div>

        <div className="stock-report-toolbar">
          <div className="stock-period-switch" role="group" aria-label="Report period">
            {[
              { value: 'daily', label: 'Daily' },
              { value: 'weekly', label: 'Weekly' },
              { value: 'monthly', label: 'Monthly' },
              { value: 'custom', label: 'Custom' }
            ].map((period) => (
              <button
                key={period.value}
                type="button"
                className={reportPeriod === period.value ? 'active' : ''}
                onClick={() => setPeriod(period.value)}
              >
                {period.label}
              </button>
            ))}
          </div>
          <div className="stock-report-dates">
            <label>
              From
              <input
                type="date"
                value={reportRange.start}
                max={reportRange.end}
                onChange={(event) => {
                  setReportPeriod('custom');
                  setReportRange((current) => ({ ...current, start: event.target.value }));
                }}
              />
            </label>
            <label>
              To
              <input
                type="date"
                value={reportRange.end}
                min={reportRange.start}
                onChange={(event) => {
                  setReportPeriod('custom');
                  setReportRange((current) => ({ ...current, end: event.target.value }));
                }}
              />
            </label>
          </div>
        </div>

        {reportLoading ? (
          <div className="stock-report-state">Loading stock movement report...</div>
        ) : (
          <>
            <div className="stock-report-period-label">
              Showing {movementReport?.period?.start || reportRange.start} to {movementReport?.period?.end || reportRange.end}
            </div>

            <div className="stock-report-summary">
              <article className="stock-report-metric stock-in-metric">
                <span>Total stock in</span>
                <strong>{formatQuantities(movementRows.totalIn)}</strong>
                <small>ETB {currency.format(movementRows.stockInValue)}</small>
              </article>
              <article className="stock-report-metric stock-out-metric">
                <span>Total stock out</span>
                <strong>{formatQuantities(movementRows.totalOut)}</strong>
                <small>ETB {currency.format(movementRows.stockOutValue)}</small>
              </article>
              {reasonCards.map((reason) => {
                const totals = movementRows.outByReason[reason.key];
                return (
                  <article className="stock-report-metric" key={reason.key}>
                    <span>{reason.label}</span>
                    <strong>{formatQuantities(totals?.quantities)}</strong>
                    <small>{totals?.count || 0} movement{totals?.count === 1 ? '' : 's'} · ETB {currency.format(totals?.value || 0)}</small>
                  </article>
                );
              })}
            </div>

            <div className="stock-report-note">
              Opening stock created from now on is recorded as stock in. Older opening balances without purchase history are not included in historical movement totals.
            </div>

            <div className="stock-report-tables">
              <section className="stock-report-section">
                <div className="stock-section-title">
                  <h2>Stock received</h2>
                  <p>{movementRows.stockIn.length} recorded stock-in movements</p>
                </div>
                <div className="stock-table-wrap">
                  <table className="stock-table stock-report-table">
                    <thead>
                      <tr>
                        <th>Recorded at (Addis Ababa)</th><th>Ingredient</th><th>Quantity</th>
                        <th>Unit cost</th><th>Total value</th><th>Supply name</th><th>Recorded by</th>
                        {!readOnly && <th>Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {stockInPagination.pageItems.map((entry) => (
                        <tr key={entry._id}>
                          <td>{formatDateTime(entry.createdAt)}</td>
                          <td>{entry.ingredientName}</td>
                          <td>{editingMovement?.id === entry._id ? (
                            <input
                              className="stock-inline-input"
                              aria-label="Stock-in quantity"
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={editingMovement.quantity}
                              onChange={(event) => setEditingMovement({ ...editingMovement, quantity: event.target.value })}
                            />
                          ) : `${entry.quantity} ${entry.unit}`}</td>
                          <td>{editingMovement?.id === entry._id ? (
                            <input
                              className="stock-inline-input"
                              aria-label="Stock-in unit cost"
                              type="number"
                              min="0"
                              step="0.01"
                              value={editingMovement.unitCost}
                              onChange={(event) => setEditingMovement({ ...editingMovement, unitCost: event.target.value })}
                            />
                          ) : `ETB ${currency.format(entry.unitCost)}`}</td>
                          <td>ETB {currency.format(entry.totalValue)}</td>
                          <td>{entry.supplier || '--'}</td>
                          <td>{entry.performedByName || '--'}</td>
                          {!readOnly && <td>
                            {editingMovement?.id === entry._id ? (
                              <div className="stock-row-actions">
                                <button className="stock-save" type="button" disabled={savingMovement} onClick={saveMovementEdit}>
                                  {savingMovement ? 'Saving...' : 'Save'}
                                </button>
                                <button className="stock-delete" type="button" disabled={savingMovement} onClick={() => setEditingMovement(null)}>
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button className="stock-save" type="button" onClick={() => beginMovementEdit(entry, 'stock_in')}>
                                Edit
                              </button>
                            )}
                          </td>}
                        </tr>
                      ))}
                      {movementRows.stockIn.length === 0 && (
                        <tr><td colSpan={readOnly ? 7 : 8} className="stock-report-empty">No stock received in this period.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  currentPage={stockInPagination.currentPage}
                  pageSize={stockInPagination.pageSize}
                  totalItems={stockInPagination.totalItems}
                  onPageChange={stockInPagination.setPage}
                />
              </section>

              <section className="stock-report-section">
                <div className="stock-section-title">
                  <h2>Stock taken out</h2>
                  <p>{movementRows.stockOut.length} recorded stock-out movements</p>
                </div>
                <div className="stock-table-wrap">
                  <table className="stock-table stock-report-table">
                    <thead>
                      <tr>
                        <th>Recorded at (Addis Ababa)</th><th>Ingredient</th><th>Quantity</th>
                        <th>Reason</th><th>Total value</th><th>Recorded by</th><th>Note</th>
                        {!readOnly && <th>Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {stockOutPagination.pageItems.map((entry) => (
                        <tr key={entry._id}>
                          <td>{formatDateTime(entry.createdAt)}</td>
                          <td>{entry.ingredientName}</td>
                          <td>{editingMovement?.id === entry._id ? (
                            <input
                              className="stock-inline-input"
                              aria-label="Stock-out quantity"
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={editingMovement.quantity}
                              onChange={(event) => setEditingMovement({ ...editingMovement, quantity: event.target.value })}
                            />
                          ) : `${entry.quantity} ${entry.unit}`}</td>
                          <td>{editingMovement?.id === entry._id ? (
                            <select
                              className="stock-inline-input"
                              aria-label="Stock-out reason"
                              value={editingMovement.reason}
                              onChange={(event) => setEditingMovement({ ...editingMovement, reason: event.target.value })}
                            >
                              {REASONS.map((reason) => <option key={reason.value} value={reason.value}>{reason.label}</option>)}
                            </select>
                          ) : REASON_LABELS[entry.reason] || 'Other'}</td>
                          <td>ETB {currency.format(entry.totalValue)}</td>
                          <td>{entry.performedByName || '--'}</td>
                          <td>{editingMovement?.id === entry._id ? (
                            <input
                              className="stock-inline-input"
                              aria-label="Stock-out note"
                              value={editingMovement.note}
                              onChange={(event) => setEditingMovement({ ...editingMovement, note: event.target.value })}
                            />
                          ) : entry.note || '--'}</td>
                          {!readOnly && <td>
                            {editingMovement?.id === entry._id ? (
                              <div className="stock-row-actions">
                                <button className="stock-save" type="button" disabled={savingMovement} onClick={saveMovementEdit}>
                                  {savingMovement ? 'Saving...' : 'Save'}
                                </button>
                                <button className="stock-delete" type="button" disabled={savingMovement} onClick={() => setEditingMovement(null)}>
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button className="stock-save" type="button" onClick={() => beginMovementEdit(entry, 'stock_out')}>
                                Edit
                              </button>
                            )}
                          </td>}
                        </tr>
                      ))}
                      {movementRows.stockOut.length === 0 && (
                        <tr><td colSpan={readOnly ? 7 : 8} className="stock-report-empty">No stock taken out in this period.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  currentPage={stockOutPagination.currentPage}
                  pageSize={stockOutPagination.pageSize}
                  totalItems={stockOutPagination.totalItems}
                  onPageChange={stockOutPagination.setPage}
                />
              </section>
            </div>
          </>
        )}
      </section>
    );
  }

  return (
    <section className="stock-tab">
      {demoNotice}
      {stockHeader}

      <div className="stock-stats">
        <div><span>Ingredients</span><strong>{stats.total}</strong></div>
        <div><span>Total price</span><strong>ETB {currency.format(stats.totalPrice)}</strong></div>
        <div className="stock-stat-warning"><span>Reorder soon</span><strong>{stats.low}</strong></div>
        <div><span>Withdrawn today</span><strong>{stats.todayOut}</strong></div>
      </div>

      {!readOnly && <div className="stock-forms" ref={stockFormsRef}>
        <div className="stock-form-card">
          <h2>Stock in</h2>
          <p>Pick an existing ingredient to add stock, or add a new ingredient with its opening stock.</p>
          <form onSubmit={recordStockIn}>
            <label htmlFor="stock-in-ingredient">Ingredient</label>
            <select
              id="stock-in-ingredient"
              value={purchase.ingredientId}
              onChange={(e) => setPurchase({ ...purchase, ingredientId: e.target.value })}
            >
              <option value="">Select ingredient</option>
              {ingredients.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name} ({item.quantity} {item.unit} available)
                </option>
              ))}
              <option value={NEW_INGREDIENT}>+ Add new ingredient</option>
            </select>

            {creatingNew ? (
              <>
                <label htmlFor="new-ingredient-name">New ingredient name</label>
                <input
                  id="new-ingredient-name"
                  value={newIngredient.name}
                  onChange={(e) => setNewIngredient({ ...newIngredient, name: e.target.value })}
                  placeholder="e.g. Berbere spice"
                />

                <label htmlFor="new-ingredient-unit">Unit</label>
                <select
                  id="new-ingredient-unit"
                  value={newIngredient.unit}
                  onChange={(e) => setNewIngredient({ ...newIngredient, unit: e.target.value })}
                >
                  {UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                </select>

                <label htmlFor="new-ingredient-quantity">
                  Opening quantity <small className="stock-unit-inline">({newIngredient.unit})</small>
                </label>
                <input
                  id="new-ingredient-quantity"
                  type="number"
                  min="0"
                  step="0.01"
                  value={newIngredient.quantity}
                  onChange={(e) => setNewIngredient({ ...newIngredient, quantity: e.target.value })}
                />

                <label htmlFor="new-ingredient-price">Unit price (ETB)</label>
                <input
                  id="new-ingredient-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={newIngredient.unitPrice}
                  onChange={(e) => setNewIngredient({ ...newIngredient, unitPrice: e.target.value })}
                />

                <label htmlFor="new-ingredient-reorder">Reorder level</label>
                <input
                  id="new-ingredient-reorder"
                  type="number"
                  min="0"
                  step="0.01"
                  value={newIngredient.reorderLevel}
                  onChange={(e) => setNewIngredient({ ...newIngredient, reorderLevel: e.target.value })}
                />

                <div className="stock-available">
                  <span>Recorded by</span>
                  <strong>{user?.name || '--'}</strong>
                </div>

                {newIngredientBalance !== null && (
                  <div className="stock-balance-preview" role="status">
                    New balance preview: {newIngredientBalance} {newIngredient.unit}
                  </div>
                )}

                <button type="submit" disabled={submitting}>Add ingredient to stock</button>
              </>
            ) : (
              <>
                {purchaseIngredient && (
                  <div className="stock-available">
                    <span>Currently in stock</span>
                    <strong>{purchaseIngredient.quantity} {purchaseIngredient.unit}</strong>
                  </div>
                )}

                <label htmlFor="stock-in-quantity">
                  Amount received {purchaseIngredient && (
                    <small className="stock-unit-inline">({purchaseIngredient.unit})</small>
                  )}
                </label>
                <input
                  id="stock-in-quantity"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={purchase.quantity}
                  onChange={(e) => setPurchase({ ...purchase, quantity: e.target.value })}
                />

                {stockInBalance !== null && (
                  <div className="stock-balance-preview" role="status">
                    New balance preview: {stockInBalance} {purchaseIngredient.unit}
                  </div>
                )}

                <label htmlFor="stock-in-cost">Unit cost (ETB)</label>
                <input
                  id="stock-in-cost"
                  type="number"
                  min="0"
                  step="0.01"
                  value={purchase.unitCost}
                  onChange={(e) => setPurchase({ ...purchase, unitCost: e.target.value })}
                />

                <div className="stock-available">
                  <span>Recorded by</span>
                  <strong>{user?.name || '--'}</strong>
                </div>

                <button type="submit" disabled={submitting}>Add to stock</button>
              </>
            )}
          </form>
        </div>

        <div className="stock-form-card stock-out-card">
          <h2>Stock out</h2>
          <p>Write the amount taken from stock. It is removed from the available quantity.</p>
          <form onSubmit={recordStockOut}>
            <label htmlFor="stock-out-ingredient">Ingredient</label>
            <select
              id="stock-out-ingredient"
              value={withdrawal.ingredientId}
              onChange={(e) => setWithdrawal({ ...withdrawal, ingredientId: e.target.value })}
            >
              <option value="">Select ingredient</option>
              {ingredients.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name} ({item.quantity} {item.unit} available)
                </option>
              ))}
            </select>

            {withdrawalIngredient && (
              <div className="stock-available">
                <span>Available now</span>
                <strong>{withdrawalIngredient.quantity} {withdrawalIngredient.unit}</strong>
              </div>
            )}

            <label htmlFor="stock-out-quantity">
              Amount to take out {withdrawalIngredient && (
                <small className="stock-unit-inline">({withdrawalIngredient.unit})</small>
              )}
            </label>
            <input
              id="stock-out-quantity"
              type="number"
              min="0.01"
              step="0.01"
              max={withdrawalIngredient ? Number(withdrawalIngredient.quantity) : undefined}
              value={withdrawal.quantity}
              onChange={(e) => setWithdrawal({ ...withdrawal, quantity: e.target.value })}
            />

            {stockOutBalance !== null && (
              <div className="stock-balance-preview" role="status">
                New balance preview: {stockOutBalance} {withdrawalIngredient.unit}
              </div>
            )}

            <label htmlFor="stock-out-reason">Reason</label>
            <select
              id="stock-out-reason"
              value={withdrawal.reason}
              onChange={(e) => setWithdrawal({ ...withdrawal, reason: e.target.value })}
            >
              {REASONS.map((reason) => (
                <option key={reason.value} value={reason.value}>{reason.label}</option>
              ))}
            </select>

            <label htmlFor="stock-out-note">Note (optional)</label>
            <input
              id="stock-out-note"
              value={withdrawal.note}
              onChange={(e) => setWithdrawal({ ...withdrawal, note: e.target.value })}
            />

            <div className="stock-available">
              <span>Recorded by</span>
              <strong>{user?.name || '--'}</strong>
            </div>

            <button
              type="submit"
              disabled={submitting || Boolean(
                withdrawalIngredient
                && withdrawalQuantity > Number(withdrawalIngredient.quantity)
              )}
            >
              Take out of stock
            </button>
          </form>
        </div>
      </div>}

      <div className="stock-section-title stock-available-heading">
        <div>
          <h2>Available stock</h2>
          <p>{readOnly
            ? 'What is currently in the store room.'
            : 'Edit the ingredient name, unit, available quantity, unit price, and reorder level here.'}</p>
        </div>
        <div className="stock-inventory-tools">
          <label className="stock-inventory-search">
            <span className="sr-only">Search ingredient</span>
            <input
              type="search"
              value={inventorySearch}
              onChange={(event) => setInventorySearch(event.target.value)}
              placeholder="Search ingredient"
              aria-label="Search ingredient"
            />
          </label>
          <div className="stock-inventory-filters" role="group" aria-label="Filter available stock">
            {[
              ['all', 'All'],
              ['low', 'Low Stock'],
              ['out', 'Out of Stock']
            ].map(([filter, label]) => (
              <button
                type="button"
                key={filter}
                className={inventoryFilter === filter ? 'active' : ''}
                aria-pressed={inventoryFilter === filter}
                onClick={() => setInventoryFilter(filter)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="stock-table-wrap">
        <table className="stock-table">
          <thead>
            <tr>
              <th>Ingredient</th>
              <th>Recorded by</th>
              <th>Available</th>
              <th>Recorded at (Addis Ababa)</th>
              <th>Reorder level</th>
              <th>Unit price (ETB)</th>
              <th>Total price (ETB)</th>
              {!readOnly && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {ingredientPagination.pageItems.map((item) => {
              const quantity = Number(item.quantity);
              const reorderLevel = Number(item.reorderLevel);
              const low = quantity <= reorderLevel;
              const stockStatus = quantity <= 0 ? 'out' : low ? 'low' : 'healthy';
              return (
                <tr key={item._id} className={low ? 'low-stock' : ''}>
                  <td>
                    {!readOnly && editingStockId === item._id ? (
                      <input
                        className="stock-inline-input stock-inline-name"
                        aria-label="Ingredient name"
                        type="text"
                        value={item.name}
                        onChange={(e) => patchIngredientLocal(item._id, 'name', e.target.value)}
                      />
                    ) : <strong>{item.name}</strong>}
                    <small className="stock-unit">{item.unit}</small>
                  </td>
                  <td>{item.supplier || '--'}</td>
                  <td>{!readOnly && editingStockId === item._id ? (
                    <div className="stock-edit-quantity">
                      <input
                        className="stock-inline-input"
                        aria-label={`${item.name} available quantity`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.quantity}
                        onChange={(e) => patchIngredientLocal(item._id, 'quantity', e.target.value)}
                      />
                      <select
                        className="stock-inline-select"
                        aria-label={`${item.name} unit`}
                        value={item.unit}
                        onChange={(e) => patchIngredientLocal(item._id, 'unit', e.target.value)}
                      >
                        {UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                      </select>
                    </div>
                  ) : (
                    <span className={`stock-quantity stock-status ${stockStatus}`}>
                      {item.quantity} {item.unit}
                    </span>
                  )}</td>
                  <td>
                    <small className="stock-recorded-time">
                      {formatDateTime(item.updatedAt || item.createdAt)}
                    </small>
                  </td>
                  <td>{!readOnly && editingStockId === item._id ? (
                    <input
                      className="stock-inline-input"
                      aria-label={`${item.name} reorder level`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.reorderLevel ?? 0}
                      onChange={(e) => patchIngredientLocal(item._id, 'reorderLevel', e.target.value)}
                    />
                  ) : (item.reorderLevel ?? 0)}</td>
                  <td>{readOnly || editingStockId !== item._id ? (item.unitPrice ?? 0) : (
                    <input
                      className="stock-inline-input"
                      aria-label={`${item.name} unit price`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.unitPrice ?? 0}
                      onChange={(e) => patchIngredientLocal(item._id, 'unitPrice', e.target.value)}
                    />
                  )}</td>
                  <td><span className="stock-line-total">ETB {currency.format(lineValue(item))}</span></td>
                  {!readOnly && <td>
                    <div className="stock-row-actions">
                      {editingStockId === item._id ? (
                        <>
                          <button
                            className="stock-save"
                            type="button"
                            disabled={savingId === item._id}
                            onClick={() => saveIngredient(item)}
                          >
                            {savingId === item._id ? 'Saving...' : 'Save'}
                          </button>
                          <button
                            className="stock-save"
                            type="button"
                            disabled={savingId === item._id}
                            onClick={() => cancelStockEdit(item)}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          className="stock-save"
                          type="button"
                          disabled={Boolean(editingStockId) || savingId === item._id}
                          onClick={() => beginStockEdit(item)}
                        >
                          Edit
                        </button>
                      )}
                      <button
                        className="stock-add-stock"
                        type="button"
                        disabled={Boolean(editingStockId) || savingId === item._id}
                        onClick={() => addStockForIngredient(item)}
                      >
                        + Stock
                      </button>
                      <button
                        className="stock-delete"
                        type="button"
                        disabled={savingId === item._id || editingStockId === item._id}
                        onClick={() => deleteIngredient(item)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>}
                </tr>
              );
            })}
          </tbody>
          {ingredients.length > 0 && (
            <tfoot>
              <tr className="stock-total-row">
                <td colSpan={6}>Total price of all stock</td>
                <td><span className="stock-line-total">ETB {currency.format(stats.totalPrice)}</span></td>
                {!readOnly && <td />}
              </tr>
            </tfoot>
          )}
        </table>
        {ingredients.length === 0 && (
          <div className="stock-empty">{readOnly
            ? 'No ingredients found.'
            : 'No ingredients yet. Use the Stock in form above to add your first one.'}</div>
        )}
        {ingredients.length > 0 && filteredIngredients.length === 0 && (
          <div className="stock-empty">No ingredients match this search or filter.</div>
        )}
      </div>
      <Pagination
        currentPage={ingredientPagination.currentPage}
        pageSize={ingredientPagination.pageSize}
        totalItems={ingredientPagination.totalItems}
        onPageChange={ingredientPagination.setPage}
      />

      <div className="stock-section-title">
        <h2>Recent stock out</h2>
        <p>Latest ingredients taken out of stock.</p>
      </div>
      <div className="stock-table-wrap">
        <table className="stock-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Ingredient</th>
              <th>Amount</th>
              <th>Reason</th>
              <th>Value</th>
              <th>Left after</th>
              <th>By</th>
            </tr>
          </thead>
          <tbody>
            {withdrawalPagination.pageItems.map((item) => (
              <tr key={item._id}>
                <td>{formatDateTime(item.createdAt)}</td>
                <td>
                  <strong>{item.ingredientName}</strong>
                  {item.note && <small className="stock-note">{item.note}</small>}
                </td>
                <td><span className="stock-quantity out">-{item.quantity} {item.unit}</span></td>
                <td>{REASON_LABELS[item.reason] || item.reason}</td>
                <td>ETB {currency.format(Number(item.totalValue) || 0)}</td>
                <td>{item.remainingAfter} {item.unit}</td>
                <td>{item.performedByName || 'Unknown'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {withdrawals.length === 0 && <div className="stock-empty">Nothing has been taken out of stock yet.</div>}
      </div>
      <Pagination
        currentPage={withdrawalPagination.currentPage}
        pageSize={withdrawalPagination.pageSize}
        totalItems={withdrawalPagination.totalItems}
        onPageChange={withdrawalPagination.setPage}
      />
    </section>
  );
};

export default StockTab;
