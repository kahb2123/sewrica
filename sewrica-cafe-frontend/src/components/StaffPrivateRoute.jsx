import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getStaffPortalPath, isStaffDomain } from '../utils/domainHelper';

const StaffPrivateRoute = ({ children, allowedRoles = [] }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>Loading...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to={isStaffDomain() ? getStaffPortalPath('/') : '/staff/login'} replace />;
  }

  // Check if user has allowed role
  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to={isStaffDomain() ? getStaffPortalPath('/') : '/staff/dashboard'} replace />;
  }

  // Check if user is staff (not customer)
  if (!['cook', 'chef', 'delivery', 'cashier', 'waiter', 'admin', 'supply_chain'].includes(user.role)) {
    return <Navigate to={isStaffDomain() ? getStaffPortalPath('/') : '/'} replace />;
  }

  return children;
};

export default StaffPrivateRoute;