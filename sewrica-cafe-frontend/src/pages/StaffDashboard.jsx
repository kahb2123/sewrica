// src/pages/StaffDashboard.jsx
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authService, staffService, PERMISSIONS } from '../services/api';
import { useSocket } from '../context/SocketContext';
import { useLanguage } from '../context/useLanguage';
import StaffTaskCard from '../components/StaffTaskCard';
import Pagination from '../components/Pagination';
import usePagination from '../hooks/usePagination';
import KitchenDisplayTab from './admin/tabs/KitchenDisplayTab';
import StockTab from './admin/tabs/StockTab';
import ExpenseTab from './admin/tabs/ExpenseTab';
import StaffOrderEntry from './staff/StaffOrderEntry';
import { toast } from 'react-toastify';
import scrollToPageTop from '../utils/scrollToPageTop';
import './StaffDashboard.css';

const extractArray = (response, defaultArray = []) => {
  if (!response) return defaultArray;
  if (Array.isArray(response)) return response;
  if (response.orders && Array.isArray(response.orders)) return response.orders;
  if (response.deliveries && Array.isArray(response.deliveries)) return response.deliveries;
  if (response.data && Array.isArray(response.data)) return response.data;
  if (response.tasks && Array.isArray(response.tasks)) return response.tasks;
  return defaultArray;
};

const normalizeLocation = (value) => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
const getTaskDateKey = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Africa/Addis_Ababa',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date).reduce((result, part) => {
    if (part.type !== 'literal') result[part.type] = part.value;
    return result;
  }, {});
  return `${parts.year}-${parts.month}-${parts.day}`;
};

const getTaskLocationKey = (order) => {
  if (order.tableNumber) return `table:${normalizeLocation(order.tableNumber)}`;

  if (order.deliveryMethod === 'delivery' && order.deliveryAddress) {
    const address = typeof order.deliveryAddress === 'string'
      ? order.deliveryAddress
      : [
          order.deliveryAddress.street,
          order.deliveryAddress.area,
          order.deliveryAddress.building,
          order.deliveryAddress.floor,
          order.deliveryAddress.city,
          order.deliveryAddress.additionalInfo
        ].filter(Boolean).join(', ');
    const normalizedAddress = normalizeLocation(address);
    if (normalizedAddress) return `address:${normalizedAddress}`;
  }

  if (order.deliveryMethod === 'pickup') return 'pickup';
  return `order:${order._id}`;
};

const groupOrdersByLocation = (orders, role, completed = false) => {
  const groups = new Map();
  orders.forEach((order) => {
    const locationKey = getTaskLocationKey(order);
    const completedAt = role === 'waiter' ? order.waiterCompletedAt : order.deliveryCompletedAt;
    const cycleKey = completed
      ? `${locationKey}:completed:${completedAt ? new Date(completedAt).toISOString() : order._id}`
      : locationKey;
    const group = groups.get(cycleKey) || [];
    group.push(order);
    groups.set(cycleKey, group);
  });

  return [...groups.entries()].map(([key, sourceOrders]) => {
    const itemMap = new Map();
    sourceOrders.forEach((order) => {
      (order.items || []).forEach((item) => {
        const itemKey = `${item.name || item.menuItem}:${Number(item.price) || 0}`;
        const existing = itemMap.get(itemKey);
        if (existing) existing.quantity += Number(item.quantity) || 0;
        else itemMap.set(itemKey, { ...item, quantity: Number(item.quantity) || 0 });
      });
    });
    const statuses = [...new Set(sourceOrders.map((order) => order.status))];
    const orderNumbers = sourceOrders.map((order) => order.dailyOrderNumber || order.orderNumber);
    const oldestCreatedAt = sourceOrders.reduce((oldest, order) => (
      !oldest || new Date(order.createdAt) < new Date(oldest) ? order.createdAt : oldest
    ), null);

    return {
      ...sourceOrders[0],
      _id: `location-group:${key}`,
      orderNumber: orderNumbers.join(', '),
      orderCount: sourceOrders.length,
      sourceOrders,
      items: [...itemMap.values()],
      totalAmount: sourceOrders.reduce((total, order) => total + (Number(order.totalAmount) || 0), 0),
      paidAmount: sourceOrders.reduce(
        (total, order) => total + (order.paymentStatus === 'completed' ? Number(order.totalAmount) || 0 : 0),
        0
      ),
      customerPhone: [...new Set(sourceOrders.map((order) => order.customerPhone).filter(Boolean))].join(', ') || '',
      status: statuses.length === 1 ? statuses[0] : 'multiple',
      createdAt: oldestCreatedAt,
      waiterCompletedAt: completed && role === 'waiter' ? sourceOrders[0].waiterCompletedAt : null,
      deliveryCompletedAt: completed && role === 'delivery' ? sourceOrders[0].deliveryCompletedAt : null
    };
  }).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
};

const StaffDashboard = () => {
  const { user, logout, updateUser, hasRole, canReadPage, canWritePage } = useAuth();
  const { t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const isTvMode = new URLSearchParams(location.search).get('mode') === 'tv';
  const { connected, onOrderAssigned, onOrderReady } = useSocket();
  const [activeTab, setActiveTab] = useState(isTvMode ? 'kitchen' : user?.role?.toLowerCase() === 'waiter' ? 'order-entry' : 'tasks');
  const [activeSubTab, setActiveSubTab] = useState('tasks');
  const [tasks, setTasks] = useState([]);
  const [completedTasks, setCompletedTasks] = useState([]);
  const [completedDate, setCompletedDate] = useState(() => getTaskDateKey());
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    todayTasks: 0,
    completedToday: 0,
    pendingTasks: 0
  });
  const [dailySummary, setDailySummary] = useState(null);
  const [showAccountSettings, setShowAccountSettings] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [uploadingProfileImage, setUploadingProfileImage] = useState(false);
  const profileImageInput = useRef(null);

  const handleProfileImageChange = async (event) => {
    const image = event.target.files?.[0];
    event.target.value = '';
    if (!image) return;

    if (!image.type.startsWith('image/')) {
      toast.error(t('Please select an image file'));
      return;
    }
    if (image.size > 5 * 1024 * 1024) {
      toast.error(t('Profile image must be 5MB or smaller'));
      return;
    }

    setUploadingProfileImage(true);
    try {
      const response = await authService.uploadProfileImage(image);
      updateUser({ profileImageUrl: response.profileImageUrl });
      toast.success(t('Profile picture updated'));
    } catch (error) {
      toast.error(error.message || t('Failed to upload profile picture'));
    } finally {
      setUploadingProfileImage(false);
    }
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();
    if (newPassword !== confirmNewPassword) {
      toast.error(t('New passwords do not match'));
      return;
    }
    if (newPassword.length < 8) {
      toast.error(t('New password must be at least 8 characters long'));
      return;
    }

    setSavingPassword(true);
    try {
      const response = await authService.changePassword(currentPassword, newPassword);
      toast.success(response.message || t('Password changed successfully'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowAccountSettings(false);
    } catch (error) {
      toast.error(error.message || t('Failed to change password'));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleTabChange = (tab) => {
    if (tab !== activeTab) {
      scrollToPageTop();
    }
    setActiveTab(tab);
    if (tab === 'tasks') fetchTasks();
  };

  const handleSubTabChange = (tab) => {
    if (tab !== activeSubTab) {
      scrollToPageTop();
      setActiveSubTab(tab);
    }
  };

  // ========== CHEF ACTION HANDLERS ==========
  const handleChefAccept = async (orderId) => {
    try {
      await staffService.chefAcceptOrder(orderId);
      await fetchTasks();
    } catch (error) {
      console.error('Error accepting order:', error);
      toast.error(error.response?.data?.message || 'Failed to accept order');
    }
  };

  const handleChefReject = async (orderId, reason) => {
    try {
      await staffService.chefRejectOrder(orderId, reason);
      await fetchTasks();
    } catch (error) {
      console.error('Error rejecting order:', error);
      toast.error(error.response?.data?.message || 'Failed to reject order');
    }
  };

  const handleStartPreparing = async (orderId) => {
    try {
      await staffService.startCooking(orderId);
      await fetchTasks();
    } catch (error) {
      console.error('Error starting preparation:', error);
      toast.error(error.response?.data?.message || 'Failed to start preparing');
    }
  };

  const handleMarkReady = async (orderId) => {
    try {
      await staffService.completeCooking(orderId);
      await fetchTasks();
    } catch (error) {
      console.error('Error marking ready:', error);
      toast.error(error.response?.data?.message || 'Failed to mark ready');
    }
  };

  const handleCompleteDelivery = async (orderId) => {
    try {
      if (Array.isArray(orderId)) await staffService.completeDeliveryGroup(orderId);
      else await staffService.completeDelivery(orderId);
      await fetchTasks();
    } catch (error) {
      console.error('Error completing delivery:', error);
      throw error;
    }
  };

  const handleCompleteWaiterTask = async (orderId) => {
    if (Array.isArray(orderId)) await staffService.completeWaiterTasks(orderId);
    else await staffService.completeWaiterTask(orderId);
    await fetchTasks();
  };

  // ========== CASHIER ACTION HANDLERS ==========
  const handleProcessPayment = async (orderId, amount) => {
    try {
      await staffService.processCashPayment(orderId, amount);
      await fetchTasks();
    } catch (error) {
      console.error('Error processing payment:', error);
      toast.error(error.response?.data?.message || 'Failed to process payment');
    }
  };

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    try {
      const userRole = user?.role?.toLowerCase();
      console.log('Fetching tasks for role:', userRole);
      
      let activeTasks = [];
      let completed = [];
      
      if (userRole === 'cashier') {
        const response = await staffService.getCashierTasks();
        const tasksArray = extractArray(response, []);

        activeTasks = tasksArray.filter(t =>
          t.paymentStatus === 'pending' || t.status === 'pending'
        );
        completed = tasksArray.filter(t =>
          t.paymentStatus === 'completed' || t.status === 'completed'
        );
      } else if (canReadPage('staffOrdersCooking')) {
        const response = await staffService.getMyCookingOrders();
        const orders = extractArray(response, []);
        
        activeTasks = orders.filter(o => 
          o.status === 'confirmed' || o.status === 'preparing' || o.status === 'cooking'
        );
        completed = orders.filter(o => 
          o.status === 'ready' || o.status === 'delivered'
        );
        
      } else if (canReadPage('staffOrdersDelivery')) {
        const response = await staffService.getMyDeliveryOrders();
        const deliveries = extractArray(response, []);
        const completedResponse = await staffService.getMyCompletedDeliveryOrders();

        const activeOrders = deliveries.filter(d => 
          ['pending', 'confirmed', 'preparing', 'cooking', 'ready', 'out-for-delivery'].includes(d.status)
        );
        const completedOrders = extractArray(completedResponse, []).filter(d => 
          d.status === 'delivered'
        );
        activeTasks = groupOrdersByLocation(activeOrders, 'delivery');
        completed = groupOrdersByLocation(completedOrders, 'delivery', true);
        
      } else if (userRole === 'waiter') {
        const response = await staffService.getMyWaiterOrders();
        const orders = extractArray(response, []);

        const activeOrders = orders.filter(order =>
          !order.waiterCompletedAt &&
          ['pending', 'confirmed', 'preparing', 'cooking', 'ready', 'out-for-delivery', 'delivered'].includes(order.status)
        );
        const completedOrders = orders.filter(order =>
          order.waiterCompletedAt || order.status === 'cancelled'
        );
        activeTasks = groupOrdersByLocation(activeOrders, 'waiter');
        completed = groupOrdersByLocation(completedOrders, 'waiter', true);

      }

      if (userRole === 'waiter' || userRole === 'delivery') {
        try {
          const response = await staffService.getDailyTaskSummary();
          setDailySummary(response.summary || null);
        } catch (summaryError) {
          console.error('Error fetching daily task summary:', summaryError);
          setDailySummary(null);
          toast.warning(summaryError.message || 'Failed to load today’s completed order totals');
        }
      } else {
        setDailySummary(null);
      }

      setTasks(activeTasks);
      setCompletedTasks(completed);

      const today = new Date().toDateString();
      const todayTasksCount = activeTasks.filter(t => {
        const date = new Date(t.createdAt || t.orderDate);
        return date.toDateString() === today;
      }).length;

      const completedTodayCount = completed.filter(t => {
        const date = new Date(t.updatedAt || t.completedAt || t.createdAt);
        return date.toDateString() === today;
      }).length;

      setStats({
        todayTasks: todayTasksCount,
        completedToday: completedTodayCount,
        pendingTasks: activeTasks.length
      });

    } catch (error) {
      console.error('Error fetching tasks:', error);
      
      if (error.response?.status === 401) {
        toast.error('Session expired. Please login again.');
        logout();
        navigate('/staff-login');
      } else {
        toast.error(error.response?.data?.message || 'Failed to load tasks');
        setTasks([]);
        setCompletedTasks([]);
      }
    } finally {
      setLoading(false);
    }
  }, [user, canReadPage, logout, navigate]);

  useEffect(() => {
    if (!user) {
      navigate('/staff-login');
      return;
    }

    if (!canReadPage('staffDashboard')) {
      toast.error('Unauthorized access. Staff only.');
      navigate('/');
      return;
    }

    if (isTvMode) {
      setLoading(false);
      return;
    }

    fetchTasks();
  }, [user, canReadPage, fetchTasks, navigate, isTvMode]);

  useEffect(() => {
    if (connected) {
      const unsubscribeAssigned = onOrderAssigned?.(() => fetchTasks());
      const unsubscribeReady = onOrderReady?.(() => fetchTasks());
      return () => {
        unsubscribeAssigned?.();
        unsubscribeReady?.();
      };
    }
  }, [connected, onOrderAssigned, onOrderReady, fetchTasks]);

  const handleTaskUpdate = () => {
    fetchTasks();
  };

  const getRoleIcon = () => {
    const role = user?.role?.toLowerCase();
    switch(role) {
      case 'cook':
      case 'chef':
        return '👨‍🍳';
      case 'delivery':
        return '🚚';
      case 'cashier':
        return '💰';
      case 'waiter':
        return '🧑‍🍽️';
      default:
        return '👤';
    }
  };

  const getRoleTitle = () => {
    const role = user?.role?.toLowerCase();
    switch(role) {
      case 'cook':
      case 'chef':
        return t('Kitchen Staff');
      case 'delivery':
        return t('Delivery Personnel');
      case 'cashier':
        return t('Cashier');
      case 'waiter':
        return t('Waiter');
      default:
        return t('Staff');
    }
  };

  const getRoleSpecificMessage = () => {
    if (hasRole('cashier')) {
      return t('Pending payments will appear here');
    }
    if (canReadPage('staffOrdersCooking')) {
      return t('Orders ready for preparation will appear here');
    }
    if (canReadPage('staffOrdersDelivery')) {
      return t('Orders ready for delivery will appear here');
    }
    return t('Your tasks will appear here');
  };

  const getTaskType = () => {
    if (hasRole('cashier')) return 'cashier';
    if (canReadPage('staffOrdersCooking')) return 'cook';
    if (canReadPage('staffOrdersDelivery')) return 'delivery';
    return user?.role?.toLowerCase() || 'staff';
  };

  const getNavTabs = () => {
    const tabs = [];
    if (canReadPage('staffOrderEntry')) {
      tabs.push({ id: 'order-entry', label: t('New Order'), icon: '🧾' });
    }
    if (canReadPage('staffDashboard')) {
      tabs.push({ id: 'tasks', label: t('My Tasks'), icon: '📋' });
    }
    if (canReadPage('staffOrdersCooking')) {
      tabs.push({ id: 'kitchen', label: t('Kitchen Display'), icon: '🍳' });
    }
    if (canReadPage('adminIngredients')) {
      tabs.push({ id: 'stock', label: t('Stock In/Out'), icon: '🔄' });
    }
    if (canReadPage('adminExpenses')) {
      tabs.push({ id: 'expenses', label: t('Expenses'), icon: '💸' });
    }
    return tabs;
  };

  const navTabs = getNavTabs();
  const taskType = getTaskType();
  const visibleCompletedTasks = ['waiter', 'delivery'].includes(taskType)
    ? completedTasks.filter((task) => {
        const completedAt = taskType === 'waiter'
          ? task.waiterCompletedAt
          : task.deliveryCompletedAt;
        return completedAt && getTaskDateKey(new Date(completedAt)) === completedDate;
      })
    : completedTasks;
  const completedItemsByName = new Map();
  visibleCompletedTasks.forEach((task) => {
    (task.items || []).forEach((item) => {
      const itemName = String(item.name || item.menuItem?.name || 'Unknown item').trim() || 'Unknown item';
      const itemKey = itemName.toLocaleLowerCase();
      const quantity = Number(item.quantity) || 0;
      const unitPrice = Number(item.price) || 0;
      const existing = completedItemsByName.get(itemKey);

      if (existing) {
        existing.quantity += quantity;
        existing.totalRevenue += quantity * unitPrice;
      } else {
        completedItemsByName.set(itemKey, {
          key: itemKey,
          item: itemName,
          quantity,
          totalRevenue: quantity * unitPrice
        });
      }
    });
  });
  const completedTaskRows = [...completedItemsByName.values()].map((row) => ({
    ...row,
    unitPrice: row.quantity ? row.totalRevenue / row.quantity : 0
  }));
  const completedRowsPagination = usePagination(completedTaskRows, 10, completedDate);
  const completedItemQuantity = completedTaskRows.reduce((total, row) => total + row.quantity, 0);
  const completedItemRevenue = completedTaskRows.reduce((total, row) => total + row.totalRevenue, 0);
  const canWriteTasks = canWritePage('staffDashboard') && (
    taskType === 'cook'
      ? canWritePage('staffOrdersCooking')
      : taskType === 'delivery'
        ? canWritePage('staffOrdersDelivery')
        : taskType === 'waiter' || taskType === 'cashier'
  );

  return (
    <div className={`staff-dashboard ${isTvMode ? 'tv-mode' : ''}`}>
      {!isTvMode && <div className="dashboard-header">
        <div className="header-left">
          <button
            type="button"
            className="staff-avatar-large"
            onClick={() => profileImageInput.current?.click()}
            disabled={uploadingProfileImage}
            aria-label={t('Upload profile picture')}
            title={t('Upload profile picture')}
          >
            {user?.profileImageUrl
              ? <img src={user.profileImageUrl} alt="" />
              : getRoleIcon()}
            <span className="staff-avatar-edit">{uploadingProfileImage ? '…' : '📷'}</span>
          </button>
          <input
            ref={profileImageInput}
            className="staff-profile-image-input"
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            onChange={handleProfileImageChange}
          />
          <div className="staff-info">
            <h1>{t('Welcome')}, {user?.name || t('Staff')}!</h1>
            <p className="role-badge">{getRoleTitle()}</p>
            <p className="staff-email">{user?.email}</p>
          </div>
        </div>
        <div className="header-right">
          <button className="account-settings-btn" onClick={() => setShowAccountSettings(true)}>
            ⚙️ {t('Account settings')}
          </button>
          <button className="logout-btn" onClick={logout}>
            🚪 {t('Logout')}
          </button>
        </div>
      </div>}

      {!isTvMode && navTabs.length > 1 && (
        <div className="staff-nav">
          {navTabs.map(tab => (
            <button
              key={tab.id}
              className={`nav-tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => handleTabChange(tab.id)}
            >
              <span className="nav-icon">{tab.icon}</span>
              <span className="nav-label">{tab.label}</span>
            </button>
          ))}
        </div>
      )}

      <div className="staff-content">
        {activeTab === 'order-entry' && canReadPage('staffOrderEntry') && (
          <StaffOrderEntry />
        )}

        {activeTab === 'tasks' && (
          <>
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon">📋</div>
                <div className="stat-details">
                  <h3>{t("Today's Tasks")}</h3>
                  <p className="stat-number">{stats.todayTasks}</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">✅</div>
                <div className="stat-details">
                  <h3>{t('Completed Today')}</h3>
                  <p className="stat-number">{stats.completedToday}</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">⏳</div>
                <div className="stat-details">
                  <h3>{t('Pending')}</h3>
                  <p className="stat-number">{stats.pendingTasks}</p>
                </div>
              </div>
              {(user?.role?.toLowerCase() === 'waiter' || user?.role?.toLowerCase() === 'delivery') && (
                <>
                  <div className="stat-card">
                    <div className="stat-icon">🧾</div>
                    <div className="stat-details">
                      <h3>{t('Completed orders today')}</h3>
                      <p className="stat-number">{dailySummary?.completedOrders || 0}</p>
                    </div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-icon">💵</div>
                    <div className="stat-details">
                      <h3>{t('Order revenue today')}</h3>
                      <p className="stat-number">ETB {Number(dailySummary?.totalRevenue || 0).toFixed(2)}</p>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="tasks-tabs">
              <button 
                className={`tab-btn ${activeSubTab === 'tasks' ? 'active' : ''}`}
                onClick={() => handleSubTabChange('tasks')}
              >
                {t('Active Tasks')} ({tasks.length})
              </button>
              <button 
                className={`tab-btn ${activeSubTab === 'completed' ? 'active' : ''}`}
                onClick={() => handleSubTabChange('completed')}
              >
                {t('Completed')} ({visibleCompletedTasks.length})
              </button>
            </div>

            <div className="tasks-container">
              {['waiter', 'delivery'].includes(taskType) && activeSubTab === 'completed' && (
                <div className="completed-task-filter">
                  <label htmlFor="completed-task-date">{t('Completed date')}</label>
                  <button
                    type="button"
                    className="today-filter-btn"
                    onClick={() => setCompletedDate(getTaskDateKey())}
                  >
                    {t('Today')}
                  </button>
                  <input
                    id="completed-task-date"
                    type="date"
                    value={completedDate}
                    onChange={(event) => setCompletedDate(event.target.value)}
                  />
                </div>
              )}
              {loading ? (
                <div className="loading-state">
                  <div className="spinner"></div>
                  <p>{t('Loading your tasks...')}</p>
                </div>
              ) : (
                <>
                  {activeSubTab === 'tasks' && (
                    <>
                      {tasks.length > 0 ? (
                        tasks.map(task => (
                          <StaffTaskCard
                            key={task._id}
                            task={task}
                            type={taskType}
                            canWrite={canWriteTasks}
                            onTaskUpdate={handleTaskUpdate}
                            onChefAccept={handleChefAccept}
                            onChefReject={handleChefReject}
                            onStartPreparing={handleStartPreparing}
                            onMarkReady={handleMarkReady}
                            onCompleteDelivery={handleCompleteDelivery}
                            onCompleteWaiterTask={handleCompleteWaiterTask}
                            onProcessPayment={handleProcessPayment}
                          />
                        ))
                      ) : (
                        <div className="empty-state">
                          <div className="empty-icon">🎉</div>
                          <h3>{t('No Active Tasks')}</h3>
                          <p>{getRoleSpecificMessage()}</p>
                        </div>
                      )}
                    </>
                  )}

                  {activeSubTab === 'completed' && (
                    <>
                      {visibleCompletedTasks.length > 0 ? (
                        <div className="completed-task-table-wrap">
                          <table className="completed-task-table">
                            <thead>
                              <tr>
                                <th>Item</th>
                                <th>Quantity</th>
                                <th>Unit Price</th>
                                <th>Total Revenue</th>
                              </tr>
                            </thead>
                            <tbody>
                              {completedTaskRows.length ? completedRowsPagination.pageItems.map((row) => (
                                <tr key={row.key}>
                                  <td>{row.item}</td>
                                  <td className="completed-task-number">{row.quantity}</td>
                                  <td className="completed-task-number">ETB {row.unitPrice.toFixed(2)}</td>
                                  <td className="completed-task-number">ETB {row.totalRevenue.toFixed(2)}</td>
                                </tr>
                              )) : (
                                <tr>
                                  <td colSpan="4">No item details are available for completed tasks.</td>
                                </tr>
                              )}
                            </tbody>
                            {completedTaskRows.length > 0 && (
                              <tfoot>
                                <tr>
                                  <th>Total</th>
                                  <th className="completed-task-number">{completedItemQuantity}</th>
                                  <th aria-label="Average unit price"></th>
                                  <th className="completed-task-number">ETB {completedItemRevenue.toFixed(2)}</th>
                                </tr>
                              </tfoot>
                            )}
                          </table>
                          <Pagination
                            currentPage={completedRowsPagination.currentPage}
                            pageSize={completedRowsPagination.pageSize}
                            totalItems={completedRowsPagination.totalItems}
                            onPageChange={completedRowsPagination.setPage}
                          />
                        </div>
                      ) : (
                        <div className="empty-state">
                          <div className="empty-icon">📭</div>
                          <h3>{t('No Completed Tasks')}</h3>
                          <p>{t('Your completed tasks will appear here')}</p>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          </>
        )}

        {activeTab === 'kitchen' && canReadPage('staffOrdersCooking') && (
          <div className="page-wrapper">
            <KitchenDisplayTab
              readOnly={isTvMode || !canWritePage('staffDashboard') || !canWritePage('staffOrdersCooking')}
              tvMode={isTvMode}
            />
          </div>
        )}

        {activeTab === 'stock' && canReadPage('adminIngredients') && (
          <div className="page-wrapper">
            <StockTab readOnly={!canWritePage('adminIngredients')} />
          </div>
        )}

        {activeTab === 'expenses' && canReadPage('adminExpenses') && (
          <div className="page-wrapper">
            <ExpenseTab readOnly={!canWritePage('adminExpenses')} />
          </div>
        )}

      </div>

      {!isTvMode && (
        <div className={`connection-status ${connected ? 'connected' : 'disconnected'}`}>
          {connected ? '🟢 Connected' : '🔴 Reconnecting...'}
        </div>
      )}

      {showAccountSettings && (
        <div className="account-settings-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !savingPassword) setShowAccountSettings(false);
        }}>
          <section
            className="account-settings-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-settings-title"
          >
            <div className="account-settings-heading">
              <h2 id="account-settings-title">{t('Account settings')}</h2>
              <button
                type="button"
                className="account-settings-close"
                onClick={() => setShowAccountSettings(false)}
                aria-label={t('Close')}
                disabled={savingPassword}
              >
                ×
              </button>
            </div>

            <div className="profile-picture-setting">
              {user?.profileImageUrl
                ? <img src={user.profileImageUrl} alt={t('Profile')} />
                : <span>{getRoleIcon()}</span>}
              <div>
                <strong>{t('Profile picture')}</strong>
                <p>{t('Upload a JPG, PNG, GIF, or WebP image up to 5MB.')}</p>
                <button
                  type="button"
                  className="account-settings-secondary"
                  onClick={() => profileImageInput.current?.click()}
                  disabled={uploadingProfileImage}
                >
                  {uploadingProfileImage ? t('Uploading...') : t('Choose image')}
                </button>
              </div>
            </div>

            <form className="change-password-form" onSubmit={handleChangePassword}>
              <h3>{t('Change password')}</h3>
              <label>
                {t('Current password')}
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
              </label>
              <label>
                {t('New password')}
                <input
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </label>
              <label>
                {t('Confirm new password')}
                <input
                  type="password"
                  value={confirmNewPassword}
                  onChange={(event) => setConfirmNewPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </label>
              <button type="submit" className="account-settings-submit" disabled={savingPassword}>
                {savingPassword ? t('Saving...') : t('Update password')}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
};

export default StaffDashboard;