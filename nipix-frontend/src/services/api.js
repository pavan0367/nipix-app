import axios from 'axios';
import { API_BASE } from '../utils/constants';

export const getBaseApiUrl = () => {
  return API_BASE;
};

export const getStoredToken = () => {
  try {
    const raw = localStorage.getItem('nipix_token') || localStorage.getItem('token');
    if (!raw) return null;
    const trimmed = String(raw).trim();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;
    return trimmed;
  } catch (e) {
    return null;
  }
};

const api = axios.create({
  baseURL: API_BASE,
});

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
    config.headers['x-auth-token'] = token;
  } else {
    delete config.headers.Authorization;
    delete config.headers['x-auth-token'];
  }
  return config;
});

export default api;