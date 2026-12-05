import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

jest.mock('./MarkdownMessage', () => () => null);
jest.mock('socket.io-client', () => ({
  io: jest.fn(() => ({
    on: jest.fn(),
    off: jest.fn(),
    emit: jest.fn(),
    disconnect: jest.fn(),
    connected: false
  }))
}));

jest.mock('../../services/vaultApi', () => ({
  __esModule: true,
  default: {
    getStatus: jest.fn().mockResolvedValue({ hasPin: false, recoveryMethod: null, isLocked: false }),
    setup: jest.fn(),
    unlock: jest.fn(),
    getConversations: jest.fn().mockResolvedValue({ conversations: [] }),
    getCallLogs: jest.fn().mockResolvedValue({ callLogs: [] })
  }
}));

import api, { getStoredToken } from '../../services/api';
import vaultApi from '../../services/vaultApi';
import authReducer, { logout } from '../../store/slices/authSlice';
import ProtectedRoute from '../../routes/ProtectedRoute';
import SecretVault from './SecretVault';
import Chat from '../../pages/Chat';

const LoginLocationProbe = () => {
  const loc = useLocation();
  return <div data-testid="login-screen">LOGIN_REDIRECT_SCREEN:{loc.pathname}{loc.search}</div>;
};

describe('Authentication & Secret Vault Gating Tests', () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    localStorage.clear();
  });

  test('1. getStoredToken rejects empty, null, and undefined string tokens', () => {
    expect(getStoredToken()).toBeNull();
    localStorage.setItem('nipix_token', 'null');
    expect(getStoredToken()).toBeNull();
    localStorage.setItem('nipix_token', 'undefined');
    expect(getStoredToken()).toBeNull();
    localStorage.setItem('nipix_token', '  valid.jwt.token  ');
    expect(getStoredToken()).toBe('valid.jwt.token');
  });

  test('2. api request interceptor attaches Authorization Bearer and x-auth-token only when valid token exists', async () => {
    const requestHandler = api.interceptors.request.handlers[0].fulfilled;

    const noAuthConfig = await requestHandler({ headers: { Authorization: 'Bearer stale', 'x-auth-token': 'stale' } });
    expect(noAuthConfig.headers.Authorization).toBeUndefined();
    expect(noAuthConfig.headers['x-auth-token']).toBeUndefined();

    localStorage.setItem('nipix_token', 'jwt-abc-123');
    const authConfig = await requestHandler({ headers: {} });
    expect(authConfig.headers.Authorization).toBe('Bearer jwt-abc-123');
    expect(authConfig.headers['x-auth-token']).toBe('jwt-abc-123');
  });

  test('3. authSlice logout clears Redux state and all localStorage auth keys', () => {
    localStorage.setItem('nipix_token', 'jwt-abc-123');
    localStorage.setItem('token', 'jwt-abc-123');
    localStorage.setItem('nipix_user', JSON.stringify({ id: 1, username: 'alice' }));

    const state = authReducer(
      { user: { id: 1, username: 'alice' }, token: 'jwt-abc-123', loading: false, error: null },
      logout()
    );

    expect(state.user).toBeNull();
    expect(state.token).toBeNull();
    expect(localStorage.getItem('nipix_token')).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('nipix_user')).toBeNull();
  });

  test('4. ProtectedRoute redirects to login when user exists in state without a valid token', () => {
    const store = configureStore({
      reducer: { auth: authReducer },
      preloadedState: {
        auth: { user: { id: 1, username: 'stale_user' }, token: null, loading: false, error: null }
      }
    });

    act(() => {
      root.render(
        <Provider store={store}>
          <MemoryRouter initialEntries={['/hidden-chat']}>
            <Routes>
              <Route
                path="/hidden-chat"
                element={
                  <ProtectedRoute redirectTo="/login?redirect=hidden-chat">
                    <div>SECRET_VAULT_CONTENT</div>
                  </ProtectedRoute>
                }
              />
              <Route path="/login" element={<LoginLocationProbe />} />
            </Routes>
          </MemoryRouter>
        </Provider>
      );
    });

    expect(container.textContent).not.toContain('SECRET_VAULT_CONTENT');
    expect(container.textContent).toContain('LOGIN_REDIRECT_SCREEN:/login?redirect=hidden-chat');
  });

  test('5. SecretVault renders AUTH_REQUIRED instead of PIN setup when unauthenticated and does not call vaultApi', () => {
    const onRequireAuth = jest.fn();

    act(() => {
      root.render(
        <SecretVault currentUser={null} onClose={jest.fn()} onRequireAuth={onRequireAuth} />
      );
    });

    expect(vaultApi.getStatus).not.toHaveBeenCalled();
    expect(onRequireAuth).toHaveBeenCalled();
    expect(container.textContent).toContain('Sign In Required for Secret Vault');
    expect(container.textContent).not.toContain('Create Secret Vault PIN');
  });

  test('6. SecretVault redirects and clears stale auth on 401 from /vault/status instead of showing PIN setup', async () => {
    localStorage.setItem('nipix_token', 'expired.jwt.token');
    localStorage.setItem('nipix_user', JSON.stringify({ id: 1, username: 'alice' }));
    vaultApi.getStatus.mockRejectedValueOnce({ response: { status: 401 } });
    const onRequireAuth = jest.fn();

    await act(async () => {
      root.render(
        <SecretVault currentUser={{ id: 1, username: 'alice' }} onClose={jest.fn()} onRequireAuth={onRequireAuth} />
      );
    });

    expect(vaultApi.getStatus).toHaveBeenCalledTimes(1);
    expect(onRequireAuth).toHaveBeenCalled();
    expect(localStorage.getItem('nipix_token')).toBeNull();
    expect(localStorage.getItem('nipix_user')).toBeNull();
    expect(container.textContent).not.toContain('Create Secret Vault PIN');
  });

  test('7. Chat with ?view=hidden redirects unauthenticated user to /login?redirect=hidden-chat', () => {
    const store = configureStore({
      reducer: { auth: authReducer },
      preloadedState: {
        auth: { user: null, token: null, loading: false, error: null }
      }
    });

    act(() => {
      root.render(
        <Provider store={store}>
          <MemoryRouter initialEntries={['/chat?view=hidden']}>
            <Routes>
              <Route path="/chat" element={<Chat />} />
              <Route path="/login" element={<LoginLocationProbe />} />
            </Routes>
          </MemoryRouter>
        </Provider>
      );
    });

    expect(vaultApi.getStatus).not.toHaveBeenCalled();
    expect(container.textContent).toContain('LOGIN_REDIRECT_SCREEN:/login?redirect=hidden-chat');
    expect(container.textContent).not.toContain('Create Secret Vault PIN');
  });
});
