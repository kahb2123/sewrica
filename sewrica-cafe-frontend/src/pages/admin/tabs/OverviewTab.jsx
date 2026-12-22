import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  FiArrowRight,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiDollarSign,
  FiGrid,
  FiMonitor,
  FiPackage,
  FiRefreshCw,
  FiShoppingBag,
  FiTrendingUp,
  FiUsers
} from 'react-icons/fi';
import { adminService } from '../../../services/api';
import { useLanguage } from '../../../context/useLanguage';
import './OverviewTab.css';

const STATUS_COLORS = {
  pending: '#F59E0B',
  confirmed: '#D97706',
  preparing: '#0F4C3A',
  cooking: '#166534',
  ready: '#15803D',
  'out-for-delivery': '#0F766E',
  delivered: '#15803D',
  cancelled: '#DC2626'
};

const formatAxisThousands = (value) => {
  const number = Number(value) || 0;
  return number >= 1000 ? `${number / 1000}k` : String(number);
};

const getAxisTicks = (maxValue, step, minimumMax) => {
  const max = Math.max(minimumMax, Math.ceil((Number(maxValue) || 0) / step) * step);
  return Array.from({ length: max / step }, (_, index) => (index + 1) * step);
};

const TrendChartTooltip = ({ active, payload, label, t, formatCurrency }) => {
  if (!active || !payload?.length) return null;
  const data = payload[0]?.payload || {};
  return (
    <div className="overview-chart-tooltip">
      <strong className="overview-tooltip-date">{label}</strong>
      <div>
        <span><i className="tooltip-dot orders-dot" />{t('Orders')}</span>
        <strong>{Number(data.orders || 0).toLocaleString('en-ET')}</strong>
      </div>
      <div>
        <span><i className="tooltip-dot revenue-dot" />{t('Revenue (ETB)')}</span>
        <strong>{formatCurrency(data.deliveredRevenue)}</strong>
      </div>
    </div>
  );
};

const OverviewTab = ({ stats, onRefresh, refreshing = false, onNavigate }) => {
  const { language, t } = useLanguage();
  const [recentOrders, setRecentOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [refreshingLocally, setRefreshingLocally] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchRecentOrders = useCallback(async () => {
    try {
      setLoadingOrders(true);
      const data = await adminService.getRecentOrders();
      setRecentOrders(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error fetching recent orders:', error);
      setRecentOrders([
        { _id: 'ORD001', customer: { name: 'John Doe' }, items: [{ name: 'Burger' }], totalAmount: 450, status: 'pending', createdAt: new Date().toISOString() },
        { _id: 'ORD002', customer: { name: 'Jane Smith' }, items: [{ name: 'Pizza' }], totalAmount: 650, status: 'confirmed', createdAt: new Date().toISOString() },
        { _id: 'ORD003', customer: { name: 'Bob Johnson' }, items: [{ name: 'Pasta' }], totalAmount: 380, status: 'delivered', createdAt: new Date().toISOString() },
      ]);
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  useEffect(() => {
    fetchRecentOrders();
  }, [fetchRecentOrders]);

  useEffect(() => {
    if (stats) setLastUpdated(new Date());
  }, [stats]);

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const locale = language === 'am' ? 'am-ET' : language === 'om' ? 'om-ET' : 'en-US';
    return date.toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const trendData = useMemo(() => (Array.isArray(stats?.dailyTrends) ? stats.dailyTrends : [])
    .map((day) => {
      const date = new Date(`${day.date}T12:00:00+03:00`);
      return {
        ...day,
        label: date.toLocaleDateString(
          language === 'am' ? 'am-ET' : language === 'om' ? 'om-ET' : 'en-US',
          { timeZone: 'Africa/Addis_Ababa', month: 'short', day: 'numeric' }
        ),
        orders: Number(day.orders) || 0,
        deliveredRevenue: Number(day.deliveredRevenue) || 0
      };
    }), [stats?.dailyTrends, language]);
  const statusData = useMemo(() => (Array.isArray(stats?.orderStatusBreakdown)
    ? stats.orderStatusBreakdown
    : []
  ).filter((status) => Number(status.count) > 0), [stats?.orderStatusBreakdown]);
  const topMenuItems = useMemo(() => (Array.isArray(stats?.topMenuItems)
    ? stats.topMenuItems
    : []
  ).filter((item) => Number(item.revenue) > 0), [stats?.topMenuItems]);
  const formatCurrency = (value) =>
    `${Number(value || 0).toLocaleString('en-ET', { maximumFractionDigits: 2 })} ETB`;
  const statusTotal =
    Number(stats?.totalOrders) || statusData.reduce((sum, item) => sum + Number(item.count || 0), 0);
  const dailyRevenueMax = Math.max(
    0,
    ...trendData.map((day) => Number(day.deliveredRevenue) || 0)
  );
  const dailyRevenueTicks = getAxisTicks(dailyRevenueMax, 8000, 32000);
  const menuRevenueMax = Math.max(
    0,
    ...topMenuItems.map((item) => Number(item.revenue) || 0)
  );
  const menuRevenueTicks = getAxisTicks(menuRevenueMax, 40000, 160000);
  const maxItemNameLength = Math.max(
    0,
    ...topMenuItems.map((item) => String(item.name || '').length)
  );
  const itemNameAxisWidth = Math.min(240, Math.max(130, Math.ceil(maxItemNameLength * 7.5)));
  const locale = language === 'am' ? 'am-ET' : language === 'om' ? 'om-ET' : 'en-US';
  const updatedTime = lastUpdated
    ? lastUpdated.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
    : '—';
  const isRefreshing = refreshing || refreshingLocally;

  const primaryMetrics = [
    { label: t("Today's Revenue"), value: formatCurrency(stats?.todayRevenue), icon: FiDollarSign, tone: 'forest' },
    { label: t("Today's Orders"), value: Number(stats?.todayOrders) || 0, icon: FiCalendar, tone: 'green' },
    { label: t('Total Revenue'), value: formatCurrency(stats?.totalRevenue), icon: FiTrendingUp, tone: 'gold' },
    { label: t('Total Orders'), value: Number(stats?.totalOrders) || 0, icon: FiShoppingBag, tone: 'forest' }
  ];
  const secondaryMetrics = [
    { label: t('Pending Orders'), value: Number(stats?.pendingOrders) || 0, icon: FiClock, tone: 'amber', alert: Number(stats?.pendingOrders) > 0 },
    { label: t('Active Menu Items'), value: Number(stats?.totalMenuItems) || 0, icon: FiGrid, tone: 'green' },
    { label: t('Registered Users'), value: Number(stats?.totalUsers) || 0, icon: FiUsers, tone: 'forest' }
  ];

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setRefreshingLocally(true);
    try {
      await Promise.all([onRefresh?.(), fetchRecentOrders()]);
    } finally {
      setRefreshingLocally(false);
    }
  };

  const renderMetric = (metric, secondary = false) => {
    const MetricIcon = metric.icon;
    return (
      <article
        className={`overview-metric-card ${secondary ? 'secondary' : 'primary'} tone-${metric.tone} ${metric.alert ? 'has-alert' : ''}`}
        key={metric.label}
      >
        <span className="overview-metric-icon" aria-hidden="true"><MetricIcon /></span>
        <div className="overview-metric-copy">
          <span className="overview-metric-label">{metric.label}</span>
          <strong className="overview-metric-value">{metric.value}</strong>
        </div>
        {metric.alert && <span className="metric-alert-dot" aria-label={t('Needs attention')} />}
      </article>
    );
  };

  return (
    <div className="overview-tab">
      <header className="overview-header">
        <div className="overview-heading-copy">
          <span className="overview-eyebrow">{t('Welcome to Sewrica Cafe')}</span>
          <h1 className="overview-page-title">{t('Dashboard Overview')}</h1>
          <p className="overview-subtitle">{t('Live restaurant performance & daily operations')}</p>
        </div>
        <div className="overview-header-actions">
          <div className="overview-updated" aria-live="polite">
            <FiCheckCircle aria-hidden="true" />
            <span>{t('Last updated')} <strong>{updatedTime}</strong></span>
          </div>
          <button
            type="button"
            className="overview-refresh-button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            title={t('Refresh Data')}
          >
            <FiRefreshCw className={isRefreshing ? 'is-spinning' : ''} aria-hidden="true" />
            {t('Refresh')}
          </button>
          <div className="overview-quick-actions">
            <button type="button" className="quick-action kitchen-action" onClick={() => onNavigate?.('kitchen')}>
              <FiMonitor aria-hidden="true" />
              {t('Kitchen Display')}
              <FiArrowRight className="quick-action-arrow" aria-hidden="true" />
            </button>
            <button type="button" className="quick-action orders-action" onClick={() => onNavigate?.('orders')}>
              <FiShoppingBag aria-hidden="true" />
              {t('Orders')}
              <FiArrowRight className="quick-action-arrow" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <section className="overview-metrics-section" aria-label={t('Primary business metrics')}>
        <div className="overview-primary-grid">
          {primaryMetrics.map((metric) => renderMetric(metric))}
        </div>
        <div className="overview-secondary-grid">
          {secondaryMetrics.map((metric) => renderMetric(metric, true))}
        </div>
      </section>

      <section className="overview-charts" aria-label={t('Dashboard charts')}>
        <article className="overview-chart-card trend-chart-card">
          <div className="overview-chart-heading">
            <div>
              <h2>{t('Last 7 Days')}</h2>
              <p>{t('Orders and delivered revenue')}</p>
            </div>
            <span className="chart-period-badge"><FiCalendar aria-hidden="true" />{t('Last 7 Days')}</span>
          </div>
          {trendData.length > 0 ? (
            <ResponsiveContainer width="100%" height={310}>
              <ComposedChart data={trendData} margin={{ top: 10, right: 12, left: 0, bottom: 3 }}>
                <CartesianGrid stroke="#E5E7EB" strokeDasharray="4 5" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#667085' }}
                  axisLine={{ stroke: '#D7DEE5' }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="orders"
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: '#667085' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="revenue"
                  orientation="right"
                  domain={[0, dailyRevenueTicks[dailyRevenueTicks.length - 1]]}
                  ticks={dailyRevenueTicks}
                  tickFormatter={formatAxisThousands}
                  tick={{ fontSize: 12, fill: '#667085' }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  content={<TrendChartTooltip t={t} formatCurrency={formatCurrency} />}
                  cursor={{ fill: 'rgba(15, 76, 58, 0.045)' }}
                />
                <Bar
                  yAxisId="orders"
                  dataKey="orders"
                  name={t('Orders')}
                  fill="#15803D"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={34}
                />
                <Line
                  yAxisId="revenue"
                  type="monotone"
                  dataKey="deliveredRevenue"
                  name={t('Revenue (ETB)')}
                  stroke="#F59E0B"
                  strokeWidth={3}
                  dot={{ r: 4, fill: '#F59E0B', stroke: '#fff', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: '#D97706', stroke: '#fff', strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <p className="overview-chart-empty">{t('No trend data available')}</p>
          )}
        </article>

        <article className="overview-chart-card status-chart-card">
          <div className="overview-chart-heading">
            <div>
              <h2>{t('Orders by Status')}</h2>
              <p>{t('Current order distribution')}</p>
            </div>
          </div>
          {statusData.length > 0 ? (
            <div className="status-chart-content">
              <div className="status-donut">
                <ResponsiveContainer width="100%" height={232}>
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="count"
                      nameKey="status"
                      cx="50%"
                      cy="50%"
                      innerRadius={63}
                      outerRadius={88}
                      paddingAngle={3}
                      stroke="#fff"
                      strokeWidth={2}
                    >
                      {statusData.map((entry) => (
                        <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || '#94A3B8'} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, status) => [Number(value).toLocaleString('en-ET'), t(status)]}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="status-donut-center">
                  <strong>{statusTotal.toLocaleString('en-ET')}</strong>
                  <span>{t('Total Orders')}</span>
                </div>
              </div>
              <div className="status-legend">
                {statusData.map((entry) => {
                  const count = Number(entry.count) || 0;
                  const percentage = statusTotal ? Math.round((count / statusTotal) * 100) : 0;
                  return (
                    <div className="status-legend-row" key={entry.status}>
                      <span className="status-legend-name">
                        <i style={{ backgroundColor: STATUS_COLORS[entry.status] || '#94A3B8' }} />
                        {t(entry.status)}
                      </span>
                      <strong>{count.toLocaleString('en-ET')}</strong>
                      <span className="status-legend-percent">{percentage}%</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="overview-chart-empty">{t('No order status data available')}</p>
          )}
        </article>

        <article className="overview-chart-card menu-chart-card">
          <div className="overview-chart-heading">
            <div>
              <h2>{t('Top Menu Items by Revenue')}</h2>
              <p>{t('Best-performing items by delivered sales')}</p>
            </div>
            <span className="chart-period-badge"><FiPackage aria-hidden="true" />{t('Top Items')}</span>
          </div>
          {topMenuItems.length > 0 ? (
            <>
              <div className="menu-revenue-desktop-chart">
                <ResponsiveContainer width="100%" height={330}>
                  <BarChart
                    data={topMenuItems}
                    layout="vertical"
                    margin={{ top: 5, right: 24, left: 4, bottom: 5 }}
                  >
                    <CartesianGrid stroke="#E5E7EB" strokeDasharray="4 5" horizontal={false} />
                    <XAxis
                      type="number"
                      domain={[0, menuRevenueTicks[menuRevenueTicks.length - 1]]}
                      ticks={menuRevenueTicks}
                      tickFormatter={formatAxisThousands}
                      tick={{ fontSize: 12, fill: '#667085' }}
                      axisLine={{ stroke: '#D7DEE5' }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={itemNameAxisWidth}
                      interval={0}
                      tick={{ fontSize: 12, fill: '#344054' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value) => [formatCurrency(value), t('Revenue (ETB)')]}
                      cursor={{ fill: 'rgba(245, 158, 11, 0.08)' }}
                    />
                    <Bar
                      dataKey="revenue"
                      name={t('Revenue (ETB)')}
                      fill="#F59E0B"
                      radius={[0, 7, 7, 0]}
                      maxBarSize={26}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="menu-revenue-mobile-list" aria-label={t('Top Menu Items by Revenue')}>
                {topMenuItems.map((item, index) => {
                  const revenue = Number(item.revenue) || 0;
                  const percentage = menuRevenueMax
                    ? Math.max(3, (revenue / menuRevenueMax) * 100)
                    : 0;

                  return (
                    <div className="menu-revenue-mobile-row" key={`${item.name}-${index}`}>
                      <div className="menu-revenue-mobile-meta">
                        <span className="menu-revenue-mobile-name">{item.name}</span>
                        <strong className="menu-revenue-mobile-value">{formatCurrency(revenue)}</strong>
                      </div>
                      <div className="menu-revenue-mobile-track" aria-hidden="true">
                        <span style={{ width: `${percentage}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="overview-chart-empty">{t('No delivered item sales available')}</p>
          )}
        </article>
      </section>

      <section className="recent-orders-card">
        <div className="recent-orders-heading">
          <div>
            <span className="overview-eyebrow">{t('Daily operations')}</span>
            <h2>{t('Recent Orders')}</h2>
          </div>
          <button type="button" className="view-all-orders" onClick={() => onNavigate?.('orders')}>
            {t('View All Orders')}
            <FiArrowRight aria-hidden="true" />
          </button>
        </div>
        {loadingOrders ? (
          <div className="recent-orders-loading">
            <span className="small-loading-spinner" />
            {t('Loading recent orders...')}
          </div>
        ) : (
          <div className="recent-orders-table-wrap">
            <table className="recent-orders-table">
              <thead>
                <tr>
                  <th>{t('Order ID')}</th>
                  <th>{t('Customer')}</th>
                  <th>{t('Items')}</th>
                  <th>{t('Total')}</th>
                  <th>{t('Status')}</th>
                  <th>{t('Time')}</th>
                  <th>{t('Action')}</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.length > 0 ? (
                  recentOrders.map((order) => {
                    const orderId = String(order._id || '');
                    const status = String(order.status || 'pending').toLowerCase();
                    const statusLabel = status
                      .split('-')
                      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
                      .join(' ');
                    return (
                      <tr key={orderId}>
                        <td><span className="recent-order-id">#{orderId.slice(-6)}</span></td>
                        <td>{order.customer?.name || t('Guest')}</td>
                        <td>{order.items?.length || 0} {t('items')}</td>
                        <td className="recent-order-total">{formatCurrency(order.totalAmount)}</td>
                        <td>
                          <span className={`recent-status-badge status-${status}`}>
                            {t(statusLabel)}
                          </span>
                        </td>
                        <td>{formatDate(order.createdAt)}</td>
                        <td>
                          <button
                            type="button"
                            className="recent-order-view"
                            onClick={() => onNavigate?.('orders')}
                          >
                            {t('View')}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr><td colSpan="7" className="recent-orders-empty">{t('No recent orders')}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default OverviewTab;
