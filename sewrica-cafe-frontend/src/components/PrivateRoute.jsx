import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getStaffPortalPath, isStaffDomain } from '../utils/domainHelper';

const PrivateRoute = ({ children, adminOnly = false }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="loading-container">
      <div className="loader"></div>
      <p>Loading...</p>
    </div>;
  }

  if (!user) {
    return <Navigate to={isStaffDomain() ? getStaffPortalPath('/') : '/login'} replace />;
  }

  if (adminOnly && !['admin', 'supply_chain'].includes(user.role)) {
    return <Navigate to={isStaffDomain() ? getStaffPortalPath('/') : '/'} replace />;
  }

  return children;
};

export default PrivateRoute; // ✅ Default export