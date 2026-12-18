import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { 
  FaShoppingCart, FaUser, FaBars, FaTimes, 
  FaPhone, FaMapMarkerAlt, FaSignOutAlt,
  FaTachometerAlt, FaUsers
} from 'react-icons/fa';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/useLanguage';
import { resolveMediaUrl } from '../services/api';
import './Navbar.css';

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const { language, setLanguage, t, languages } = useLanguage();
  const profileImage = user?.profileImageUrl
    || user?.profile_image_url
    || user?.profilePicture
    || user?.avatar;

  const languageSelector = (className) => (
    <label className={className}>
      <span className="sr-only">{t('Language')}</span>
      <select
        value={language}
        onChange={(event) => setLanguage(event.target.value)}
        aria-label={t('Select language')}
      >
        {Object.entries(languages).map(([code, option]) => (
          <option value={code} key={code}>{option.nativeLabel}</option>
        ))}
      </select>
    </label>
  );

  useEffect(() => {
    // Load cart count from localStorage
    const updateCartCount = () => {
      try {
        const cart = localStorage.getItem('cart');
        if (cart) {
          const parsedCart = JSON.parse(cart);
          if (Array.isArray(parsedCart)) {
            const count = parsedCart.reduce((total, item) => {
              return total + (item?.quantity || 1);
            }, 0);
            setCartCount(count);
          } else {
            setCartCount(0);
          }
        } else {
          setCartCount(0);
        }
      } catch (error) {
        console.error('Error reading cart:', error);
        setCartCount(0);
      }
    };

    updateCartCount();

    // Listen for storage events (for multi-tab support)
    const handleStorageChange = (e) => {
      if (e.key === 'cart') {
        updateCartCount();
      }
    };

    window.addEventListener('storage', handleStorageChange);

    // Custom event for cart updates (for same-tab updates)
    const handleCartUpdate = () => {
      updateCartCount();
    };

    window.addEventListener('cartUpdated', handleCartUpdate);

    // Scroll effect
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };

    window.addEventListener('scroll', handleScroll);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('cartUpdated', handleCartUpdate);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  const toggleMenu = () => {
    setIsOpen(!isOpen);
    // Prevent body scroll when menu is open
    if (!isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
  };

  const handleLogout = () => {
    try {
      logout();
      navigate('/');
      setIsOpen(false);
      document.body.style.overflow = 'unset';
      
      toast.success('Logged out successfully!');
    } catch (error) {
      console.error('Error during logout:', error);
      toast.error('Logout failed');
    }
  };

  const closeMenu = () => {
    setIsOpen(false);
    document.body.style.overflow = 'unset';
  };

  const openCartDrawer = () => {
    window.dispatchEvent(new Event('openCartDrawer'));
  };

  const isActive = (path) => {
    return location.pathname === path ? 'active' : '';
  };

  // Helper to check if user is staff
  const isStaff = () => {
    return user && ['cook', 'delivery', 'cashier', 'waiter', 'admin'].includes(user.role);
  };

  // Get staff dashboard link based on role
  const getStaffDashboardLink = () => {
    switch(user?.role) {
      case 'cook': return '/staff/dashboard';
      case 'delivery': return '/staff/delivery';
      case 'cashier': return '/staff/cashier';
      case 'admin': return '/admin';
      default: return '/staff/dashboard';
    }
  };

  return (
    <>
      {/* Top Bar with Address and Phone */}
      <div className="top-bar">
        <div className="top-bar-container">
          <div className="top-bar-info">
            <FaMapMarkerAlt className="top-bar-icon" />
            <span>{t('Megenagna, Metebaber Building, 2nd Floor')}</span>
          </div>
          <div className="top-bar-info">
            <FaPhone className="top-bar-icon" />
            <span>+251911060930</span>
          </div>
        </div>
      </div>

      {/* Main Navigation */}
      <nav className={`navbar ${scrolled ? 'scrolled' : ''}`}>
        <div className="navbar-container">
          {/* Logo Section - Left Aligned with Image from Public Folder */}
          <Link to="/" className="navbar-logo" onClick={closeMenu}>
            <div className="logo-image-container">
              <img 
                src="/images/sewrica-logo.jpg" 
                alt="Sewrica Restaurant" 
                className="logo-image"
              />
            </div>
            <div className="logo-text">
              <span className="restaurant-name">SEWRICA</span>
              <span className="restaurant-cuisine">{t('Cafe & Restaurant')}</span>
            </div>
          </Link>

          {/* Desktop Navigation - Centered */}
          <ul className="nav-menu-desktop">
            <li className="nav-item">
              <Link to="/" className={`nav-link ${isActive('/')}`}>
                {t('Home')}
              </Link>
            </li>
            <li className="nav-item">
              <Link to="/menu" className={`nav-link ${isActive('/menu')}`}>
                {t('Menu')}
              </Link>
            </li>
            <li className="nav-item">
              <Link to="/contact" className={`nav-link ${isActive('/contact')}`}>
                {t('Contact')}
              </Link>
            </li>
          </ul>

          {/* Right Side Icons */}
          <div className="nav-right">
            {languageSelector('language-selector desktop-language-selector')}
            {/* Cart Icon */}
            <button type="button" onClick={openCartDrawer} className="nav-icon cart-icon-nav" title={t('Shopping Cart')} aria-label={t('Shopping Cart')}>
              <FaShoppingCart />
              {cartCount > 0 && <span className="cart-badge-nav">{cartCount}</span>}
            </button>

            {/* User Menu */}
            {user ? (
              <div className="user-menu">
                <button className="user-menu-btn" title={t('User Menu')}>
                  {profileImage
                    ? <img className="user-avatar-image" src={resolveMediaUrl(profileImage)} alt="" />
                    : <FaUser className="user-icon" />}
                  <span className="user-name">{user?.name?.split(' ')[0] || 'User'}</span>
                </button>
                <div className="user-dropdown">
                  <Link to="/profile" className="dropdown-item" onClick={closeMenu}>
                    <FaUser /> {t('My Profile')}
                  </Link>
                  
                  {/* Staff Portal Link */}
                  {isStaff() && (
                    <Link 
                      to={getStaffDashboardLink()} 
                      className="dropdown-item staff-dropdown-item" 
                      onClick={closeMenu}
                    >
                      <FaUsers /> 
                      {t(user.role === 'admin' ? 'Admin Dashboard' : 'My Staff Dashboard')}
                    </Link>
                  )}
                  
                  <Link to="/orders" className="dropdown-item" onClick={closeMenu}>
                    <FaShoppingCart /> {t('My Orders')}
                  </Link>
                  <button onClick={handleLogout} className="dropdown-item logout-item">
                    <FaSignOutAlt /> {t('Logout')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="auth-links">
                <Link to="/login" className="nav-icon user-icon-nav" title={t('Customer Login')}>
                  <FaUser />
                </Link>
                <Link to="/staff/login" className="nav-icon staff-icon-nav" title={t('Staff Login')}>
                  <FaUsers />
                </Link>
              </div>
            )}

            {/* Mobile Menu Toggle */}
            <div className="menu-icon" onClick={toggleMenu}>
              {isOpen ? <FaTimes /> : <FaBars />}
            </div>
          </div>
        </div>

        {/* Mobile Menu Overlay */}
        <div className={`mobile-menu-overlay ${isOpen ? 'active' : ''}`}>
          <ul className="nav-menu-mobile">
            <li className="mobile-nav-item" style={{ '--i': 1 }}>
              <Link to="/" className="mobile-nav-link" onClick={closeMenu}>
                {t('Home')}
              </Link>
            </li>
            <li className="mobile-nav-item" style={{ '--i': 2 }}>
              <Link to="/menu" className="mobile-nav-link" onClick={closeMenu}>
                {t('Menu')}
              </Link>
            </li>
            <li className="mobile-nav-item" style={{ '--i': 3 }}>
              <Link to="/contact" className="mobile-nav-link" onClick={closeMenu}>
                {t('Contact')}
              </Link>
            </li>
            
            {user && (
              <>
                <li className="mobile-nav-item" style={{ '--i': 4 }}>
                  <Link to="/profile" className="mobile-nav-link" onClick={closeMenu}>
                    {t('My Profile')}
                  </Link>
                </li>
                <li className="mobile-nav-item" style={{ '--i': 5 }}>
                  <Link to="/orders" className="mobile-nav-link" onClick={closeMenu}>
                    {t('My Orders')}
                  </Link>
                </li>
              </>
            )}
            
            {/* Staff Portal Link in Mobile Menu */}
            {isStaff() && (
              <li className="mobile-nav-item" style={{ '--i': 6 }}>
                <Link 
                  to={getStaffDashboardLink()} 
                  className="mobile-nav-link staff-mobile-link" 
                  onClick={closeMenu}
                >
                  <FaUsers /> 
                  {t(user.role === 'admin' ? 'Admin Dashboard' : 'My Staff Dashboard')}
                </Link>
              </li>
            )}
            
            <li className="mobile-nav-item" style={{ '--i': 7 }}>
              <button type="button" className="mobile-nav-link" onClick={() => { closeMenu(); openCartDrawer(); }}>
                {t('Cart')} {cartCount > 0 && `(${cartCount})`}
              </button>
            </li>
            
            {!user && (
              <>
                <li className="mobile-nav-item" style={{ '--i': 8 }}>
                  <Link to="/login" className="mobile-nav-link" onClick={closeMenu}>
                    {t('Customer Login')}
                  </Link>
                </li>
                <li className="mobile-nav-item" style={{ '--i': 9 }}>
                  <Link to="/staff/login" className="mobile-nav-link" onClick={closeMenu}>
                    👨‍🍳 {t('Staff Login')}
                  </Link>
                </li>
              </>
            )}
            
            {user && (
              <li className="mobile-nav-item" style={{ '--i': 10 }}>
                <button onClick={handleLogout} className="mobile-nav-link logout-mobile">
                  {t('Logout')}
                </button>
              </li>
            )}
          </ul>
          
          {languageSelector('language-selector mobile-language-selector')}

          {/* Mobile Address */}
          <div className="mobile-menu-address">
            <div className="mobile-address-item">
              <FaMapMarkerAlt className="mobile-address-icon" />
              <span>{t('Megenagna, Metebaber Building, 2nd Floor')}</span>
            </div>
            <div className="mobile-address-item">
              <FaPhone className="mobile-address-icon" />
              <span>+251 911 234 567</span>
            </div>
            {user && (
              <div className="mobile-address-item user-info">
                <FaUser className="mobile-address-icon" />
                <span>Logged in as {user?.name} ({user?.role})</span>
              </div>
            )}
          </div>
        </div>
      </nav>
    </>
  );
};

export default Navbar;