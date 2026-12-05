import React from 'react';
import { Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { getStoredToken } from '../services/api';

const ProtectedRoute = ({ children, redirectTo = '/login' }) => {
  const { user, token } = useSelector((state) => state.auth);
  const effectiveToken = (token && token !== 'null' && token !== 'undefined' ? token : null) || getStoredToken();

  if (!effectiveToken || !user) {
    return <Navigate to={redirectTo} replace />;
  }

  return children;
};

export default ProtectedRoute;
