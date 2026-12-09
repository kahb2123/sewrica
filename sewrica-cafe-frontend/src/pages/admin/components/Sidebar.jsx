// src/pages/admin/components/Sidebar.jsx
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { useLanguage } from '../../../context/useLanguage';
import './Sidebar.css';

const Sidebar = ({
  activeTab,
  onMenuClick,
  mobileMenuOpen,
  collapsed,
  onToggleCollapse,
  user,
  onClose
}) => {
  const navigate = useNavigate();
  const { canReadPage } = useAuth();
  const { t } = useLanguage();

  const menuItems = [
    { id: 'overview', icon: '≡ƒôè', label: 'Overview', page: 'adminDashboard' },
    { id: 'orders', icon: '≡ƒôª', label: 'Orders', page: 'adminOrders' },
    { id: 'kitchen', icon: '≡ƒì│', label: 'Kitchen Display', page: 'staffOrdersCooking' },
    { id: 'staff', icon: '≡ƒæ¿ΓÇì≡ƒì│', label: 'Staff', page: 'adminStaff' },
    { id: 'menu', icon: '≡ƒì╜∩╕Å', label: 'Menu Items', page: 'adminMenu' },
    { id: 'materials', icon: '≡ƒôª', label: 'Materials', page: 'adminMaterials' },
    { id: 'stock', icon: '≡ƒöä', label: 'Inventory & Finance', page: 'adminIngredients' },
    { id: 'reports', icon: '≡ƒôê', label: 'Reports', page: 'adminReports' },
    { id: 'users', icon: '≡ƒæÑ', label: 'Users', page: 'adminUsers' },
    { id: 'lottery', icon: '≡ƒÄ▓', label: 'Lottery' },
    { id: 'giveaway', icon: '≡ƒÄü', label: 'Giveaway' },
    { id: 'permissions', icon: '≡ƒöÉ', label: 'Permissions' }
  ];

  const visibleMenuItems = menuItems.filter(item => {
    if (!item.page) {
      // Tabs without a page key (lottery, giveaway, permissions) are admin-only
      return user?.role === 'admin';
    }
    return canReadPage(item.page);
  });

  return (
    <>
      <div className={`admin-sidebar ${mobileMenuOpen ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-header">
          <h2>
            <span className="sidebar-brand-full">Sewrica Cafe</span>
            <span className="sidebar-brand-short" aria-hidden="true">SC</span>
          </h2>
          <p>{t('Admin Panel')}</p>
          <button
            type="button"
            className="sidebar-collapse-toggle"
            onClick={onToggleCollapse}
            aria-label={t(collapsed ? 'Expand sidebar' : 'Collapse sidebar')}
            aria-expanded={!collapsed}
            title={t(collapsed ? 'Expand sidebar' : 'Collapse sidebar')}
          >
            {collapsed ? 'ΓÇ║' : 'ΓÇ╣'}
          </button>
        </div>
        
        <ul className="sidebar-menu">
          {visibleMenuItems.map(item => (
            <li 
              key={item.id}
              className={activeTab === item.id ? 'active' : ''} 
              onClick={() => onMenuClick(item.id)}
              title={collapsed ? t(item.label) : undefined}
            >
              <span className="menu-icon">{item.icon}</span>
              <span className="menu-text">{t(item.label)}</span>
            </li>
          ))}
        </ul>

        <div className="sidebar-footer">
          <div className="user-info">
            <span className="user-name">{user?.name || 'Admin'}</span>
            <span className="user-role">{user?.role || 'admin'}</span>
          </div>
          <button
            className="logout-btn"
            onClick={() => navigate('/')}
            aria-label={t('Back to Site')}
            title={collapsed ? t('Back to Site') : undefined}
          >
            <span aria-hidden="true">ΓåÉ</span>
            <span className="sidebar-logout-label">{t('Back to Site')}</span>
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="sidebar-overlay" onClick={onClose}></div>
      )}
    </>
  );
};

export default Sidebar;
