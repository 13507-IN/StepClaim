import axios, { AxiosRequestConfig } from 'axios';
import { useUserStore } from '../store/useUserStore';

const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:5000';
const baseURL = `${backendUrl}/api/v1`;

export const apiClient = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Single-flight refresh promise so concurrent 401s only trigger one /auth/refresh call
let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    const storedRefreshToken = useUserStore.getState().refreshToken;
    refreshPromise = axios
      .post<{ success: boolean; data?: { accessToken: string; refreshToken?: string } }>(
        `${baseURL}/auth/refresh`,
        storedRefreshToken ? { refreshToken: storedRefreshToken } : {},
        { withCredentials: true }
      )
      .then((res) => {
        const newToken = res.data?.data?.accessToken ?? null;
        const newRefreshToken = res.data?.data?.refreshToken;
        if (newToken) {
          useUserStore.getState().setToken(newToken, newRefreshToken);
        }
        return newToken;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

// Request interceptor to attach JWT token
apiClient.interceptors.request.use((config) => {
  const token = useUserStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor to silently refresh expired access tokens on 401 and retry once
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config as (AxiosRequestConfig & { _retry?: boolean }) | undefined;
    const requestUrl = originalRequest?.url ?? '';
    const isAuthEndpoint =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/refresh');

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthEndpoint
    ) {
      originalRequest._retry = true;
      const newToken = await refreshAccessToken();
      if (newToken) {
        originalRequest.headers = {
          ...originalRequest.headers,
          Authorization: `Bearer ${newToken}`,
        };
        return apiClient.request(originalRequest);
      }
      useUserStore.getState().clearAuth();
    } else if (error.response?.status === 401 && isAuthEndpoint && requestUrl.includes('/auth/refresh')) {
      useUserStore.getState().clearAuth();
    }

    return Promise.reject(error);
  }
);
