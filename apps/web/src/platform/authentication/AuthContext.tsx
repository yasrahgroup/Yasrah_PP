import { useState, useEffect, useCallback, type ReactNode } from 'react';
import type { UserResponse } from '@yasrah/api-client';
import { authApi } from '../../shared/api/endpoints';
import { AuthContext } from './auth-context';

// Clear all session data on logout or token refresh failure
function clearSessionStorage(): void {
  sessionStorage.removeItem('access_token');
  sessionStorage.removeItem('refresh_token');
  sessionStorage.removeItem('user');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserResponse | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshPromise, setRefreshPromise] = useState<Promise<boolean> | null>(null);

  useEffect(() => {
    const savedToken = sessionStorage.getItem('access_token');
    const savedRefreshToken = sessionStorage.getItem('refresh_token');
    const savedUser = sessionStorage.getItem('user');

    if (savedToken && savedUser) {
      try {
        setUser(JSON.parse(savedUser) as UserResponse);
        setToken(savedToken);
        if (savedRefreshToken) {
          setRefreshToken(savedRefreshToken);
        }
      } catch {
        clearSessionStorage();
      }
    }
    setIsLoading(false);
  }, []);

  const logout = useCallback(() => {
    const currentRefresh = sessionStorage.getItem('refresh_token');
    if (sessionStorage.getItem('access_token')) {
      void authApi.logout(currentRefresh).catch(() => { });
    }
    clearSessionStorage();
    setToken(null);
    setRefreshToken(null);
    setUser(null);
  }, []);

  const refreshAccessToken = useCallback(async (): Promise<boolean> => {
    if (refreshPromise) {
      return refreshPromise;
    }

    const currentRefreshToken = sessionStorage.getItem('refresh_token');
    if (!currentRefreshToken) {
      return false;
    }

    const promise = (async () => {
      try {
        const response = await authApi.refresh(currentRefreshToken);
        const { access_token, refresh_token: rotatedRefresh } = response;

        sessionStorage.setItem('access_token', access_token);
        setToken(access_token);

        if (rotatedRefresh && rotatedRefresh !== currentRefreshToken) {
          sessionStorage.setItem('refresh_token', rotatedRefresh);
          setRefreshToken(rotatedRefresh);
        }

        return true;
      } catch {
        clearSessionStorage();
        setToken(null);
        setRefreshToken(null);
        setUser(null);
        return false;
      } finally {
        setRefreshPromise(null);
      }
    })();

    setRefreshPromise(promise);
    return promise;
  }, [refreshPromise]);

  const login = useCallback(async (username: string, password: string) => {
    const response = await authApi.login(username, password);
    const { access_token, refresh_token } = response;

    if (!access_token) {
      throw new Error('Authentication did not return an access token');
    }

    sessionStorage.setItem('access_token', access_token);
    if (refresh_token) {
      sessionStorage.setItem('refresh_token', refresh_token);
      setRefreshToken(refresh_token);
    }

    const userData = response.user ?? (await authApi.me());
    sessionStorage.setItem('user', JSON.stringify(userData));

    setToken(access_token);
    setUser(userData);
    return userData;
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, refreshToken, login, logout, isLoading, refreshAccessToken }}>
      {children}
    </AuthContext.Provider>
  );
}
