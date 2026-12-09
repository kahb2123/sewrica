import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { financialService } from '../../../services/api';
import { getDemoSupplyChainData, updateDemoSupplyChainData } from '../../../services/supplyChainDemo';
import './ExpenseTab.css';

const CURRENCY = new Intl.NumberFormat('en-ET', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const TYPE_LABELS = {
  sale: 'Sale', cogs: 'COGS', expense: 'Expense', purchase: 'Purchase',
  payment_received: 'Payment received', payment_made: 'Payment made',
  adjustment: 'Adjustment', tax_payment: 'Tax payment', refund: 'Refund'
};
const TYPE_COLORS = {
  sale: 'fin-type-sale', cogs: 'fin-type-cogs', expense: 'fin-type-expense',
  purchase: 'fin-type-purchase', payment_received: 'fin-type-payment-received',
  payment_made: 'fin-type-payment-made', adjustment: 'fin-type-adjustment',
  tax_payment: 'fin-type-tax-payment', refund: 'fin-type-refund'
};

const formatDate = (value) => {
  if (!value) return '--';
  const d = new Date(value);
  return d.toLocaleDateString();
};

const FinancialTab = ({ readOnly = false, demoMode = false }) => {
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState({ byType: [], totals: { totalAmount: 0, count: 0 } });
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ start: '', end: '', type: '', category: '' });
  const [page, setPage] = useState(1);
  const [, setTotalItems] = useState(0);

  const loadData = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      if (demoMode) {
        const demoData = getDemoSupplyChainData();
        const filtered = demoData.transactions.filter((transaction) => (
          (!filters.type || transaction.type === filters.type)
          && (!filters.category || transaction.category === filters.category)
          && (!filters.start || transaction.date.slice(0, 10) >= filters.start)
          && (!filters.end || transaction.date.slice(0, 10) <= filters.end)
        ));
        setTransactions(filtered.slice((page - 1) * 20, page * 20));
        setTotalItems(filtered.length);
        setSummary(demoData.financialSummary);
        setLoading(false);
        return;
      }
      const [txRes, summaryRes] = await Promise.all([
        financialService.getAll({ ...filters, page, limit: 20 }),
        financialService.getSummary({ start: filters.start, end: filters.end })
      ]);
      const nextTotalItems = txRes.pagination?.total || 0;
      const lastPage = Math.max(1, Math.ceil(nextTotalItems / 20));
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }
      setTransactions(txRes.data || []);
      setTotalItems(nextTotalItems);
      setSummary(summaryRes.data || { byType: [], totals: { totalAmount: 0, count: 0 } });
    } catch (error) {
      toast.error(error.message || 'Failed to load financial transactions');
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [demoMode, filters, page]);

  useEffect(() => { loadData(); }, [loadData]);

  const byTypeMap = useMemo(() => {
    const map = {};
    (summary.byType || []).forEach(row => { map[row._id] = row; });
    return map;
  }, [summary.byType]);

  const salesTotal = (byTypeMap.sale && byTypeMap.sale.total) || 0;
  const cogsTotal = (byTypeMap.cogs && byTypeMap.cogs.total) || 0;
  const expenseTotal = (byTypeMap.expense && byTypeMap.expense.total) || 0;
  const purchaseTotal = (byTypeMap.purchase && byTypeMap.purchase.total) || 0;
  const grossProfit = salesTotal - cogsTotal;
  const netProfit = grossProfit - expenseTotal - purchaseTotal;

  const reverseTransaction = async (transaction) => {
    if (!window.confirm('Reverse this transaction?')) return;
    if (demoMode) {
      const demoData = updateDemoSupplyChainData((data) => {
        data.transactions = data.transactions.map((item) => (
          item._id === transaction._id ? { ...item, isReversed: true } : item
        ));
        const activeTransactions = data.transactions.filter((item) => !item.isReversed);
        data.financialSummary.byType = [...new Set(activeTransactions.map((item) => item.type))].map((type) => {
          const rows = activeTransactions.filter((item) => item.type === type);
          return {
            _id: type,
            count: rows.length,
            total: rows.reduce((sum, item) => sum + item.amount, 0)
          };
        });
        data.financialSummary.totals = {
          totalAmount: activeTransactions.reduce((sum, item) => sum + item.amount, 0),
          count: activeTransactions.length
        };
        return data;
      });
      setTransactions(demoData.transactions);
      setSummary(demoData.financialSummary);
      toast.success('Demo transaction reversed locally');
      return;
    }

    try {
      await financialService.reverse(transaction._id, 'Manual reversal');
      loadData(false);
    } catch (error) {
      toast.error(error.message || 'Failed to reverse transaction');
    }
  };

  if (loading) return <div className="expense-tab expense-loading">Loading financial transactions...</div>;

  return (
    <section className="expense-tab">
      <div className="expense-header">
        <div>
          <p className="expense-eyebrow">Financials</p>
          <h1>Profit &amp; Loss</h1>
          <p>View all financial transactions ΓÇö sales, COGS, expenses, purchases, and payments.</p>
        </div>
        <button className="expense-refresh" onClick={() => loadData(false)} type="button">Refresh</button>
      </div>

      <div className="expense-stats">
        <div className="expense-stat-success"><span>Gross sales</span><strong>ETB {CURRENCY.format(salesTotal)}</strong></div>
        <div className="expense-stat-warning"><span>COGS</span><strong>ETB {CURRENCY.format(cogsTotal)}</strong></div>
        <div><span>Gross profit</span><strong>ETB {CURRENCY.format(grossProfit)}</strong></div>
        <div><span>Expenses</span><strong>ETB {CURRENCY.format(expenseTotal)}</strong></div>
        <div className={netProfit >= 0 ? 'expense-stat-success' : 'expense-stat-warning'}>
          <span>Net profit</span><strong>ETB {CURRENCY.format(netProfit)}</strong>
        </div>
      </div>

      <div className="expense-filters">
        <div className="filter-group">
          <label>Type</label>
          <select value={filters.type} onChange={(e) => { setPage(1); setFilters({ ...filters, type: e.target.value }); }}>
            <option value="">All types</option>
            {Object.entries(TYPE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </div>
        <div className="filter-group">
          <label>Category</label>
          <select value={filters.category} onChange={(e) => { setPage(1); setFilters({ ...filters, category: e.target.value }); }}>
            <option value="">All categories</option>
            <option value="ingredients">Ingredients</option>
            <option value="utilities">Utilities</option>
            <option value="rent">Rent</option>
            <option value="supplies">Supplies</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div className="filter-group">
          <label>From</label>
          <input type="date" value={filters.start} onChange={(e) => setFilters({ ...filters, start: e.target.value })} />
        </div>
        <div className="filter-group">
          <label>To</label>
          <input type="date" value={filters.end} onChange={(e) => setFilters({ ...filters, end: e.target.value })} />
        </div>
      </div>

      <div className="expense-table-wrap">
        <table className="expense-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Category</th>
              <th>Description</th>
              <th>Amount</th>
              <th>Payment</th>
              <th>Reference</th>
              <th>By</th>
              {!readOnly && <th><span className="sr-only">Actions</span></th>}
            </tr>
          </thead>
          <tbody>
            {transactions.map(tx => (
              <tr key={tx._id}>
                <td>{formatDate(tx.date)}</td>
                <td><span className={`fin-type ${TYPE_COLORS[tx.type] || ''}`}>{TYPE_LABELS[tx.type] || tx.type}</span></td>
                <td>{tx.category}</td>
                <td><strong>{tx.description}</strong></td>
                <td className="expense-amount">ETB {CURRENCY.format(tx.amount)}</td>
                <td>{tx.paymentMethod}</td>
                <td>{tx.referenceNumber || '-'}</td>
                <td>{tx.recordedByName || 'Unknown'}</td>
                {!readOnly && <td>
                  <div className="expense-actions">
                    {!tx.isReversed && (
                      <button className="btn-delete" onClick={() => reverseTransaction(tx)}>
                        Reverse
                      </button>
                    )}
                  </div>
                </td>}
              </tr>
            ))}
            {transactions.length === 0 && (
              <tr><td colSpan={readOnly ? 8 : 9} className="expense-empty">No financial transactions yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="expense-breakdown">
        <h3>Transactions by Type</h3>
        <div className="breakdown-list">
          {Object.entries(TYPE_LABELS).map(([key, label]) => {
            const row = byTypeMap[key];
            if (!row) return null;
            return (
              <div key={key} className="breakdown-item">
                <div className="breakdown-header">
                  <span className="breakdown-name">{label}</span>
                  <span className="breakdown-stats"><strong>{row.count}</strong> entries ┬╖ ETB {CURRENCY.format(row.total)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default FinancialTab;
