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
  const { canReadPage, logout } = useAuth();
  const { language, languages, setLanguage, t } = useLanguage();
  const languageCodes = Object.keys(languages);
  const currentLanguageIndex = languageCodes.indexOf(language);
  const nextLanguage = languageCodes[(currentLanguageIndex + 1) % languageCodes.length];

  const menuItems = [
    { id: 'overview', icon: '📊', label: 'Overview', page: 'adminDashboard' },
    { id: 'orders', icon: '📦', label: 'Orders', page: 'adminOrders' },
    { id: 'kitchen', icon: '🍳', label: 'Kitchen Display', page: 'staffOrdersCooking' },
    { id: 'staff', icon: '👨‍🍳', label: 'Staff', page: 'adminStaff' },
    { id: 'menu', icon: '🍽️', label: 'Menu Items', page: 'adminMenu' },
    { id: 'materials', icon: '📦', label: 'Materials', page: 'adminMaterials' },
    { id: 'stock', icon: '🔄', label: 'Inventory & Finance', page: 'adminIngredients' },
    { id: 'reports', icon: '📈', label: 'Reports', page: 'adminReports' },
    { id: 'users', icon: '👥', label: 'Users', page: 'adminUsers' },
    { id: 'lottery', icon: '🎲', label: 'Lottery' },
    { id: 'giveaway', icon: '🎁', label: 'Giveaway' },
    { id: 'permissions', icon: '🔐', label: 'Permissions' }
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
            {collapsed ? '›' : '‹'}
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
            type="button"
            className="sidebar-language-btn"
            onClick={() => setLanguage(nextLanguage)}
            aria-label={`${t('Language')}: ${languages[language].label}`}
            title={collapsed ? `${t('Language')}: ${languages[language].label}` : undefined}
          >
            <span aria-hidden="true">🌐</span>
            <span className="sidebar-language-label">{languages[language].nativeLabel}</span>
          </button>
          <button
            type="button"
            className="logout-btn"
            onClick={() => {
              logout();
              navigate('/staff-login');
            }}
            aria-label={t('Logout')}
            title={collapsed ? t('Logout') : undefined}
          >
            <span aria-hidden="true">↪</span>
            <span className="sidebar-logout-label">{t('Logout')}</span>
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