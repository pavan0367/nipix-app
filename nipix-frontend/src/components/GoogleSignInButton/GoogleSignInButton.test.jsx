import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

jest.mock('../../services/api', () => {
  const actual = jest.requireActual('../../services/api');
  return {
    __esModule: true,
    ...actual,
    default: {
      ...actual.default,
      post: jest.fn(),
      get: jest.fn(),
      interceptors: actual.default.interceptors
    }
  };
});

import api from '../../services/api';
import authReducer from '../../store/slices/authSlice';
import PublicRoute from '../../routes/PublicRoute';
import GoogleSignInButton from './GoogleSignInButton';

const RouteProbe = () => {
  const loc = useLocation();
  return <div data-testid="route-probe">ROUTE:{loc.pathname}{loc.search}</div>;
};

describe('GoogleSignInButton FedCM Compatibility Tests', () => {
  let container;
  let root;
  const origClientId = process.env.REACT_APP_GOOGLE_CLIENT_ID;

  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
    process.env.REACT_APP_GOOGLE_CLIENT_ID = '1234567890-test.apps.googleusercontent.com';
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    delete window.google;
    localStorage.clear();
    process.env.REACT_APP_GOOGLE_CLIENT_ID = origClientId;
  });

  test('1. Initializes GIS once, calls renderButton(), and never invokes legacy prompt() or status methods', () => {
    const initMock = jest.fn();
    const renderBtnMock = jest.fn((el) => {
      const btn = document.createElement('button');
      btn.textContent = 'Google Official Button';
      el.appendChild(btn);
    });
    const promptMock = jest.fn();

    window.google = {
      accounts: {
        id: {
          initialize: initMock,
          renderButton: renderBtnMock,
          prompt: promptMock
        }
      }
    };

    const store = configureStore({ reducer: { auth: authReducer } });

    act(() => {
      root.render(
        <Provider store={store}>
          <MemoryRouter initialEntries={['/login']}>
            <GoogleSignInButton buttonText="Sign in with Google" />
          </MemoryRouter>
        </Provider>
      );
    });

    expect(initMock).toHaveBeenCalledTimes(1);
    expect(renderBtnMock).toHaveBeenCalledTimes(1);
    expect(promptMock).not.toHaveBeenCalled();

    // Toggling buttonText (Log In <-> Create Account) must re-render button WITHOUT duplicate GIS initialize()
    act(() => {
      root.render(
        <Provider store={store}>
          <MemoryRouter initialEntries={['/login']}>
            <GoogleSignInButton buttonText="Sign up with Google" />
          </MemoryRouter>
        </Provider>
      );
    });

    expect(initMock).toHaveBeenCalledTimes(1);
    expect(renderBtnMock).toHaveBeenCalledTimes(2);
    expect(promptMock).not.toHaveBeenCalled();
  });

  test('2. Handles FedCM AbortError gracefully without crashing', () => {
    const abortErr = new Error('signal is aborted without reason');
    abortErr.name = 'AbortError';

    window.google = {
      accounts: {
        id: {
          initialize: jest.fn(),
          renderButton: jest.fn(() => {
            throw abortErr;
          }),
          prompt: jest.fn()
        }
      }
    };

    const store = configureStore({ reducer: { auth: authReducer } });

    expect(() => {
      act(() => {
        root.render(
          <Provider store={store}>
            <MemoryRouter initialEntries={['/login']}>
              <GoogleSignInButton buttonText="Sign in with Google" />
            </MemoryRouter>
          </Provider>
        );
      });
    }).not.toThrow();
  });

  test('3. Credential callback authenticates with /auth/google, stores session, and preserves redirect=hidden-chat inside PublicRoute', async () => {
    let capturedCallback = null;
    window.google = {
      accounts: {
        id: {
          initialize: jest.fn((cfg) => {
            capturedCallback = cfg.callback;
          }),
          renderButton: jest.fn(),
          prompt: jest.fn()
        }
      }
    };

    api.post.mockResolvedValueOnce({
      data: {
        success: true,
        token: 'issued-jwt-token',
        user: { id: 42, username: 'scholar_google', role: 'user' }
      }
    });

    const store = configureStore({ reducer: { auth: authReducer } });

    act(() => {
      root.render(
        <Provider store={store}>
          <MemoryRouter initialEntries={['/login?redirect=hidden-chat']}>
            <Routes>
              <Route
                path="/login"
                element={
                  <PublicRoute>
                    <GoogleSignInButton redirectTarget="hidden-chat" buttonText="Sign in with Google" />
                  </PublicRoute>
                }
              />
              <Route path="/chat" element={<RouteProbe />} />
              <Route path="/home" element={<RouteProbe />} />
            </Routes>
          </MemoryRouter>
        </Provider>
      );
    });

    expect(typeof capturedCallback).toBe('function');

    await act(async () => {
      await capturedCallback({ credential: 'mock.google.id_token' });
    });

    expect(api.post).toHaveBeenCalledWith('/auth/google', { credential: 'mock.google.id_token' });
    expect(localStorage.getItem('nipix_token')).toBe('issued-jwt-token');
    expect(JSON.parse(localStorage.getItem('nipix_user')).username).toBe('scholar_google');
    expect(container.textContent).toContain('ROUTE:/chat?view=hidden');
  });
});
