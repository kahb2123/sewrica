// src/App.jsx
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './themes/sewrica-theme.css';
// Import contexts
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';

// Import components
import Navbar from './components/Navbar';
import CartDrawer from './components/CartDrawer';
import Footer from './components/Footer';
import GiveawayBanner from './components/GiveawayBanner';
import PrivateRoute from './components/PrivateRoute';
import StaffPrivateRoute from './components/StaffPrivateRoute';

// Import pages
import Home from './pages/Home';
import Menu from './pages/Menu';
import Cart from './pages/Cart';
import PaymentConfirmation from './pages/PaymentConfirmation';
import Login from './pages/Login';
import Profile from './pages/Profile';
import Contact from './pages/Contact';
import Admin from './pages/admin/AdminDashboard';
import StaffDashboard from './pages/StaffDashboard';
import SupplyChainDashboard from './pages/SupplyChainDashboard';
import SupplyChainDemo from './pages/SupplyChainDemo';
import StaffLogin from './pages/StaffLogin';
import { getStaffPortalPath, isStaffDomain } from './utils/domainHelper';
import { useLanguage } from './context/useLanguage';
import { StripeProvider } from './context/StripeContext';
import scrollToPageTop from './utils/scrollToPageTop';

// Import CSS
import './App.css';

function ScrollToTop() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    scrollToPageTop();
  }, [pathname]);

  return null;
}

const STAFF_ROLES = ['cook', 'chef', 'delivery', 'cashier', 'waiter', 'admin', 'supply_chain'];

function StaffPortalEntry() {
  const { user, loading, canReadPage } = useAuth();

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>Loading...</p>
      </div>
    );
  }

  const role = user?.role?.toLowerCase();
  if (!STAFF_ROLES.includes(role)) return <StaffLogin />;

  let destination;
  if (role === 'supply_chain') {
    destination = '/supply-chain';
  } else if (role === 'admin' && canReadPage('adminDashboard')) {
    destination = '/admin';
  } else if (canReadPage('staffDashboard')) {
    destination = '/staff/dashboard';
  }

  if (!destination) return <StaffLogin />;

  return <Navigate to={getStaffPortalPath(destination)} replace />;
}

function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [staffPortalMode] = useState(isStaffDomain);
  const { t } = useLanguage();
  const isAdminPage = location.pathname.startsWith('/admin');
  const isKitchenTvMode = (location.pathname.startsWith('/admin') || location.pathname.startsWith('/staff'))
    && new URLSearchParams(location.search).get('mode') === 'tv';

  useEffect(() => {
    if (!staffPortalMode || window.location.hostname.startsWith('staff.')) return;
    const searchParams = new URLSearchParams(location.search);
    if (searchParams.get('portal') === 'staff') return;

    searchParams.set('portal', 'staff');
    navigate({
      pathname: location.pathname,
      search: `?${searchParams.toString()}`,
      hash: location.hash
    }, { replace: true });
  }, [staffPortalMode, location.pathname, location.search, location.hash, navigate]);

  return (
    <>
      <ScrollToTop />
      <AuthProvider>
        <SocketProvider>
          <div className="App">
            {!staffPortalMode && !isKitchenTvMode && (
              <>
                <Navbar />
                <CartDrawer />
                <GiveawayBanner />
              </>
            )}
            <main className="main-content">
              <Routes>
                {staffPortalMode ? (
                  <>
                    <Route path="/" element={<StaffPortalEntry />} />
                    <Route path="/admin/*" element={
                      <PrivateRoute adminOnly>
                        <Admin />
                      </PrivateRoute>
                    } />
                    <Route path="/staff/*" element={
                      <StaffPrivateRoute>
                        <StaffDashboard />
                      </StaffPrivateRoute>
                    } />
                    <Route path="/supply-chain" element={
                      <StaffPrivateRoute>
                        <SupplyChainDashboard />
                      </StaffPrivateRoute>
                    } />
                    <Route path="/staff-login" element={<Navigate to={getStaffPortalPath('/')} replace />} />
                    <Route path="/staff/login" element={<Navigate to={getStaffPortalPath('/')} replace />} />
                    <Route path="*" element={<Navigate to={getStaffPortalPath('/')} replace />} />
                  </>
                ) : (
                  <>
                    <Route path="/" element={<Menu />} />
                    <Route path="/menu" element={<Menu />} />
                    <Route path="/home" element={<Home />} />
                    <Route path="/cart" element={
                      <StripeProvider>
                        <Cart />
                      </StripeProvider>
                    } />
                    <Route path="/order-confirmation/:orderId" element={<PaymentConfirmation />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/contact" element={<Contact />} />
                    <Route path="/supply-chain-demo" element={<SupplyChainDemo />} />
                    <Route path="/profile" element={
                      <PrivateRoute>
                        <Profile />
                      </PrivateRoute>
                    } />
                    <Route path="/staff/*" element={<Navigate to="/" replace />} />
                    <Route path="/admin/*" element={<Navigate to="/" replace />} />
                    <Route path="/supply-chain" element={<Navigate to="/" replace />} />
                    <Route path="/staff-login" element={<Navigate to="/" replace />} />
                    <Route path="*" element={<div className="not-found">{t('Page Not Found')}</div>} />
                  </>
                )}
              </Routes>
            </main>
            {!staffPortalMode && !isKitchenTvMode && !isAdminPage && <Footer />}
          </div>
        </SocketProvider>
      </AuthProvider>
      <ToastContainer
        position="top-right"
        autoClose={2500}
        hideProgressBar={true}
        newestOnTop={false}
        closeOnClick
        pauseOnHover={false}
        pauseOnFocusLoss={false}
        draggable={false}
      />
    </>
  );
}

export default App;