// src/pages/StaffLogin.jsx (updated redirect logic)
import React, { useState } from 'react';
import { toast } from 'react-toastify';
import { useLanguage } from '../context/useLanguage';
import { useAuth } from '../context/AuthContext';
import { getStaffPortalPath } from '../utils/domainHelper';
import './StaffLogin.css';

const StaffLogin = () => {
  const { t } = useLanguage();
  const { login, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      console.log('Attempting login with:', email);
      
      const result = await login(email, password, 'staff');
      console.log('Login result:', result);
      
      if (result && result.success) {
        const user = result.user;
        const role = user?.role?.toLowerCase();
        console.log('Logged in user:', user);
        console.log('User role:', role);
        
         // Check if user is staff (not customer)
         if (user && ['cook', 'chef', 'delivery', 'cashier', 'waiter', 'admin', 'supply_chain'].includes(role)) {
          toast.success(`Welcome back, ${user.name}!`);
          
          let redirectPath = '/staff/dashboard';
          
           if (role === 'admin') {
             redirectPath = '/admin';
           } else if (role === 'supply_chain') {
             redirectPath = '/supply-chain';
          }
          
          console.log('Redirecting to:', redirectPath);
          window.location.href = getStaffPortalPath(redirectPath);
          
        } else {
          toast.error('This portal is for staff only. Please use customer login.');
          logout();
        }
      } else {
        toast.error(result?.error || 'Login failed');
      }
    } catch (error) {
      console.error('Login error details:', error);
      toast.error(error.response?.data?.message || 'An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="staff-login-container">
      <div className="staff-login-card">
        <div className="login-header">
          <div className="staff-icon">👨‍🍳</div>
          <h1>{t('Staff Portal')}</h1>
          <p>SEWRICA Cafe - {t('Employee Login')}</p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label>
              <span className="input-icon">📧</span>
              {t('Email Address')}
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('Enter your work email')}
              required
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label>
              <span className="input-icon">🔒</span>
              {t('Password')}
            </label>
            <div className="password-input">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('Enter your password')}
                required
                disabled={loading}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? '👁️' : '👁️‍🗨️'}
              </button>
            </div>
          </div>

          <button 
            type="submit" 
            className="login-button"
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="spinner"></span>
                {t('Logging in...')}
              </>
            ) : (
              t('Login to Staff Portal')
            )}
          </button>
        </form>

        <div className="login-footer">
          <p>{t('Authorized personnel only')}</p>
          <div className="login-links">
            <a href="https://sewrica.com">← {t('Back to Customer Site')}</a>
          </div>
        </div>
      </div>

      <div className="role-icons">
        <div className="role-icon">
          <span>👨‍🍳</span>
          <small>{t('Chefs')}</small>
        </div>
        <div className="role-icon">
          <span>🚚</span>
          <small>{t('Delivery')}</small>
        </div>
        <div className="role-icon">
          <span>💰</span>
          <small>{t('Cashiers')}</small>
        </div>
      </div>
    </div>
  );
};

export default StaffLogin;