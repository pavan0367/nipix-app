import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';

const PublicRoute = ({ children }) => {
  const { user, token } = useSelector((state) => state.auth);
  const location = useLocation();

  if (token && user) {
    const redirect = new URLSearchParams(location.search).get('redirect');
    if (redirect === 'hidden-chat') {
      return <Navigate to="/chat?view=hidden" replace />;
    }
    if (redirect) {
      let safeRedirect = redirect;
      try {
        safeRedirect = decodeURIComponent(redirect);
      } catch {}
      if (safeRedirect.startsWith('/') && !safeRedirect.startsWith('//')) {
        return <Navigate to={safeRedirect} replace />;
      }
    }
    if (user.role === 'admin' || user.role === 'ADMIN') {
      return <Navigate to="/admin" replace />;
    }
    return <Navigate to="/home" replace />;
  }

  return children;
};

export default PublicRoute;
