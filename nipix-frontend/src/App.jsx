import React, { useEffect } from 'react';
import { BrowserRouter as Router, useNavigate, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import axios from 'axios';
import { logout, loadUser } from './store/slices/authSlice';
import Sidebar from './components/Sidebar';
import Navbar from './components/Navbar';
import AppRoutes from './routes/AppRoutes';
import { ThemeProvider } from './context/ThemeContext';
import { CallProvider } from './context/CallContext';
import { API_BASE } from './utils/constants';
import './index.css';
import './App.css';

axios.defaults.baseURL = API_BASE;

function AppContent() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, token } = useSelector((state) => state.auth);

  const isChatRoute = location.pathname.startsWith('/chat') || location.pathname === '/hidden-chat';

  // Strict zero-page-scroll lock on Chat routes
  useEffect(() => {
    if (isChatRoute) {
      document.documentElement.classList.add('chat-route-active');
      document.body.classList.add('chat-route-active');
      return () => {
        document.documentElement.classList.remove('chat-route-active');
        document.body.classList.remove('chat-route-active');
      };
    }
  }, [isChatRoute]);

  useEffect(() => {
    const validToken = token && token !== 'null' && token !== 'undefined' ? token : null;
    if (validToken) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${validToken}`;
      axios.defaults.headers.common['x-auth-token'] = validToken;
      dispatch(loadUser());
    } else {
      delete axios.defaults.headers.common['Authorization'];
      delete axios.defaults.headers.common['x-auth-token'];
    }
  }, [token, dispatch]);

  const handleLogout = () => {
    dispatch(logout());
    navigate('/login');
  };

  return (
    <div className={`app-container ${isChatRoute ? 'app-container-chat' : ''}`} style={{ background: 'var(--bg-primary)', minHeight: isChatRoute ? '100vh' : '100vh', height: isChatRoute ? '100vh' : 'auto', maxHeight: isChatRoute ? '100vh' : 'none', overflow: isChatRoute ? 'hidden' : 'visible', color: 'var(--text-main)' }}>
      {/* Persistent Top Navigation with Prominent Top-Right Chat Option */}
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: isChatRoute ? '100vh' : 'auto', maxHeight: isChatRoute ? '100vh' : 'none', overflow: isChatRoute ? 'hidden' : 'visible' }}>
        <Navbar currentUser={user} onLogout={handleLogout} />

        <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: isChatRoute ? 'hidden' : 'visible' }}>
          {/* Persistent Academic Sidebar */}
          <Sidebar currentUser={user} onLogout={handleLogout} />

          {/* Main App Workspace (Strictly isolated on Chat route to prevent page scroll and keep composer fixed) */}
          <main
            className={`main-content ${isChatRoute ? 'main-content-chat' : ''}`}
            style={{
              flex: 1,
              width: '100%',
              minHeight: 0,
              height: isChatRoute ? '100%' : 'auto',
              maxHeight: isChatRoute ? '100%' : 'none',
              overflow: isChatRoute ? 'hidden' : 'visible',
              paddingBottom: isChatRoute ? 0 : undefined,
              display: isChatRoute ? 'flex' : 'block',
              flexDirection: isChatRoute ? 'column' : undefined
            }}
          >
            <AppRoutes />
          </main>
        </div>
      </div>
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <Router>
        <CallProvider>
          <AppContent />
        </CallProvider>
      </Router>
    </ThemeProvider>
  );
}

export default App;
