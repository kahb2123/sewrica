import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { taxService } from '../../../services/api';
import {
  createDemoId,
  getDemoSupplyChainData,
  updateDemoSupplyChainData
} from '../../../services/supplyChainDemo';
import './ExpenseTab.css';

const CURRENCY = new Intl.NumberFormat('en-ET', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatDate = (value) => {
  if (!value) return '--';
  const d = new Date(value);
  return d.toLocaleDateString();
};

const TaxTab = ({ readOnly = false, demoMode = false }) => {
  const [settings, setSettings] = useState(null);
  const [periods, setPeriods] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [taxSummary, setTaxSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsForm, setSettingsForm] = useState({
    businessName: '', tin: '', vatRegistrationStatus: 'not_registered',
    vatRegistrationNumber: '', vatRate: '15', taxPeriod: 'monthly',
    taxpayerCategory: '', priceIncludesTax: true, withholdingTaxRate: '0', notes: ''
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      if (demoMode) {
        const demoData = getDemoSupplyChainData();
        setSettings(demoData.taxSettings);
        setPeriods(demoData.taxPeriods);
        setTransactions(demoData.taxTransactions);
        setSelectedPeriod((current) => current || demoData.taxPeriods[0]?._id || null);
        setSettingsForm({
          businessName: demoData.taxSettings.businessName,
          tin: demoData.taxSettings.tin,
          vatRegistrationStatus: demoData.taxSettings.vatRegistrationStatus,
          vatRegistrationNumber: demoData.taxSettings.vatRegistrationNumber,
          vatRate: String(demoData.taxSettings.vatRate),
          taxPeriod: demoData.taxSettings.taxPeriod,
          taxpayerCategory: demoData.taxSettings.taxpayerCategory,
          priceIncludesTax: demoData.taxSettings.priceIncludesTax,
          withholdingTaxRate: String(demoData.taxSettings.withholdingTaxRate),
          notes: demoData.taxSettings.notes
        });
        setLoading(false);
        return;
      }
      const [settingsRes, periodsRes] = await Promise.all([
        taxService.getSettings().catch(() => ({ data: null })),
        taxService.getPeriods()
      ]);
      setSettings(settingsRes?.data || null);
      setPeriods(periodsRes.data || []);
      if (settingsRes?.data) {
        setSettingsForm({
          businessName: settingsRes.data.businessName || '',
          tin: settingsRes.data.tin || '',
          vatRegistrationStatus: settingsRes.data.vatRegistrationStatus || 'not_registered',
          vatRegistrationNumber: settingsRes.data.vatRegistrationNumber || '',
          vatRate: String(settingsRes.data.vatRate || 15),
          taxPeriod: settingsRes.data.taxPeriod || 'monthly',
          taxpayerCategory: settingsRes.data.taxpayerCategory || '',
          priceIncludesTax: settingsRes.data.priceIncludesTax !== false,
          withholdingTaxRate: String(settingsRes.data.withholdingTaxRate || 0),
          notes: settingsRes.data.notes || ''
        });
      }
    } catch (error) {
      toast.error(error.message || 'Failed to load tax data');
    } finally {
      setLoading(false);
    }
  }, [demoMode]);

  useEffect(() => { loadData(); }, [loadData]);

  const loadPeriodSummary = useCallback(async (periodId) => {
    try {
      if (demoMode) {
        const demoData = getDemoSupplyChainData();
        setTaxSummary(periodId ? demoData.taxSummary : null);
        return;
      }
      const res = await taxService.getSummary(periodId);
      setTaxSummary(res.data || null);
    } catch (error) {
      toast.error(error.message || 'Failed to load tax summary');
    }
  }, [demoMode]);

  useEffect(() => {
    if (selectedPeriod) loadPeriodSummary(selectedPeriod);
  }, [selectedPeriod, loadPeriodSummary]);

  const saveSettings = async (event) => {
    event.preventDefault();
    if (readOnly) return;
    try {
      setSavingSettings(true);
      if (demoMode) {
        const demoData = updateDemoSupplyChainData((data) => {
          data.taxSettings = {
            ...settingsForm,
            vatRate: Number(settingsForm.vatRate),
            withholdingTaxRate: Number(settingsForm.withholdingTaxRate)
          };
          return data;
        });
        setSettings(demoData.taxSettings);
        toast.success('Demo tax settings updated locally');
        return;
      }
      await taxService.saveSettings({
        businessName: settingsForm.businessName,
        tin: settingsForm.tin,
        vatRegistrationStatus: settingsForm.vatRegistrationStatus,
        vatRegistrationNumber: settingsForm.vatRegistrationNumber,
        vatRate: Number(settingsForm.vatRate),
        taxPeriod: settingsForm.taxPeriod,
        taxpayerCategory: settingsForm.taxpayerCategory,
        priceIncludesTax: settingsForm.priceIncludesTax,
        withholdingTaxRate: Number(settingsForm.withholdingTaxRate),
        notes: settingsForm.notes
      });
      toast.success('Tax settings saved');
      loadData();
    } catch (error) {
      toast.error(error.message || 'Failed to save tax settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const createPeriod = async (event) => {
    event.preventDefault();
    if (readOnly) return;
    const periodKey = window.prompt('Period key (e.g. 2026-12):');
    if (!periodKey) return;
    const startDate = window.prompt('Start date (YYYY-MM-DD):');
    const endDate = window.prompt('End date (YYYY-MM-DD):');
    if (!startDate || !endDate) return;
    try {
      if (demoMode) {
        const newPeriod = {
          _id: createDemoId('tax-period'),
          periodKey,
          status: 'open',
          startDate,
          endDate
        };
        const demoData = updateDemoSupplyChainData((data) => {
          data.taxPeriods.unshift(newPeriod);
          return data;
        });
        setPeriods(demoData.taxPeriods);
        toast.success('Demo tax period created locally');
        return;
      }
      await taxService.createPeriod({ periodKey, periodType: 'monthly', startDate, endDate });
      toast.success('Tax period created');
      loadData();
    } catch (error) {
      toast.error(error.message || 'Failed to create tax period');
    }
  };

  if (loading) return <div className="expense-tab expense-loading">Loading tax data...</div>;

  return (
    <section className="expense-tab">
      <div className="expense-header">
        <div>
          <p className="expense-eyebrow">Ethiopian tax</p>
          <h1>Tax reporting</h1>
          <p>VAT and income tax reporting per Ethiopian tax regulations (VAT Proclamation 1341/2024).</p>
        </div>
        <button className="expense-refresh" onClick={() => loadData(false)} type="button">Refresh</button>
      </div>

      <div className="expense-form-card">
        <h2>Tax settings</h2>
        <form onSubmit={saveSettings}>
          <div className="expense-form-row">
            <div className="expense-form-group">
              <label>Business name</label>
              <input value={settingsForm.businessName} onChange={e => setSettingsForm({ ...settingsForm, businessName: e.target.value })} />
            </div>
            <div className="expense-form-group">
              <label>TIN</label>
              <input value={settingsForm.tin} onChange={e => setSettingsForm({ ...settingsForm, tin: e.target.value })} />
            </div>
          </div>
          <div className="expense-form-row">
            <div className="expense-form-group">
              <label>VAT registration status</label>
              <select value={settingsForm.vatRegistrationStatus} onChange={e => setSettingsForm({ ...settingsForm, vatRegistrationStatus: e.target.value })}>
                <option value="not_registered">Not registered</option>
                <option value="registered">Registered</option>
                <option value="exempt">Exempt</option>
              </select>
            </div>
            <div className="expense-form-group">
              <label>VAT rate (%)</label>
              <input type="number" min="0" max="100" step="0.01" value={settingsForm.vatRate} onChange={e => setSettingsForm({ ...settingsForm, vatRate: e.target.value })} />
            </div>
          </div>
          <div className="expense-form-row">
            <div className="expense-form-group">
              <label>Tax period</label>
              <select value={settingsForm.taxPeriod} onChange={e => setSettingsForm({ ...settingsForm, taxPeriod: e.target.value })}>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div className="expense-form-group">
              <label>Withholding tax rate (%)</label>
              <input type="number" min="0" max="100" step="0.01" value={settingsForm.withholdingTaxRate} onChange={e => setSettingsForm({ ...settingsForm, withholdingTaxRate: e.target.value })} />
            </div>
          </div>
          <div className="expense-form-group expense-full-width">
            <label>Notes</label>
            <textarea value={settingsForm.notes} onChange={e => setSettingsForm({ ...settingsForm, notes: e.target.value })} rows="2" />
          </div>
          <button type="submit" disabled={savingSettings}>{savingSettings ? 'Saving...' : 'Save tax settings'}</button>
        </form>
      </div>

      <div className="expense-stats">
        <div><span>VAT rate</span><strong>{settings?.vatRate || 15}%</strong></div>
        <div><span>Registration</span><strong>{settings?.vatRegistrationStatus || 'not_registered'}</strong></div>
        <div><span>Periods</span><strong>{periods.length}</strong></div>
      </div>

      <div className="expense-filters">
        <div className="filter-group">
          <label>Tax periods</label>
          <select value={selectedPeriod || ''} onChange={e => setSelectedPeriod(e.target.value || null)}>
            <option value="">Select a period</option>
            {periods.map(p => (
              <option key={p._id} value={p._id}>{p.periodKey} ({p.status})</option>
            ))}
          </select>
          {!readOnly && (
            <button className="expense-refresh" type="button" onClick={createPeriod} style={{ marginLeft: 8 }}>+ New period</button>
          )}
        </div>
      </div>

      {taxSummary && (
        <div className="expense-breakdown">
          <h3>Tax summary ΓÇö {taxSummary.period?.periodKey || selectedPeriod}</h3>
          <div className="breakdown-list">
            <div className="breakdown-item">
              <div className="breakdown-header">
                <span className="breakdown-name">Taxable sales</span>
                <span className="breakdown-stats">ETB {CURRENCY.format(taxSummary.totalTaxableSales || 0)}</span>
              </div>
            </div>
            <div className="breakdown-item">
              <div className="breakdown-header">
                <span className="breakdown-name">VAT output</span>
                <span className="breakdown-stats">ETB {CURRENCY.format(taxSummary.totalVatOutput || 0)}</span>
              </div>
            </div>
            <div className="breakdown-item">
              <div className="breakdown-header">
                <span className="breakdown-name">VAT input</span>
                <span className="breakdown-stats">ETB {CURRENCY.format(taxSummary.totalVatInput || 0)}</span>
              </div>
            </div>
            <div className="breakdown-item">
              <div className="breakdown-header">
                <span className="breakdown-name">VAT payable</span>
                <span className="breakdown-stats">ETB {CURRENCY.format(taxSummary.vatPayable || 0)}</span>
              </div>
            </div>
            <div className="breakdown-item">
              <div className="breakdown-header">
                <span className="breakdown-name">Exempt sales</span>
                <span className="breakdown-stats">ETB {CURRENCY.format(taxSummary.totalExemptSales || 0)}</span>
              </div>
            </div>
            <div className="breakdown-item">
              <div className="breakdown-header">
                <span className="breakdown-name">Zero-rated sales</span>
                <span className="breakdown-stats">ETB {CURRENCY.format(taxSummary.totalZeroRatedSales || 0)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {!taxSummary && selectedPeriod && (
        <div className="expense-empty">No tax transactions for this period yet.</div>
      )}

      <div className="expense-table-wrap">
        <table className="expense-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Taxable amount</th>
              <th>VAT rate</th>
              <th>VAT amount</th>
              <th>Reference</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {(transactions || []).map(tx => (
              <tr key={tx._id}>
                <td>{formatDate(tx.transactionDate)}</td>
                <td>{tx.transactionType}</td>
                <td>ETB {CURRENCY.format(tx.taxableAmount)}</td>
                <td>{tx.vatRate}%</td>
                <td>ETB {CURRENCY.format(tx.vatAmount)}</td>
                <td>{tx.referenceNumber || '-'}</td>
                <td>{tx.isExempt ? 'Exempt' : tx.isZeroRated ? 'Zero-rated' : 'Standard'}</td>
              </tr>
            ))}
            {transactions.length === 0 && <tr><td colSpan={7} className="expense-empty">No tax transactions.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default TaxTab;
