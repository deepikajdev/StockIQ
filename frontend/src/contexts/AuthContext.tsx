import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import type { User, TokenOut } from '../types';
import { api } from '../api/client';
import { queryClient } from '../lib/queryClient';
import { resetAuthQueryCache } from '../utils/authCache';
import {
  AUTH_EXPIRED_EVENT,
  AUTH_STORAGE_KEYS,
  clearAuthSession,
  readAuthSession,
  shouldVerifySession,
} from '../utils/authPolicy';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isStaff: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  changePassword: (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string,
  ) => Promise<void>;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [initialSession] = useState(() => readAuthSession(sessionStorage));
  const [user, setUser] = useState<User | null>(initialSession.user);
  const [token, setToken] = useState<string | null>(initialSession.token);
  const [isLoading, setIsLoading] = useState<boolean>(!!initialSession.token);
  const skipVerificationToken = useRef<string | null>(null);

  useEffect(() => {
    if (!shouldVerifySession(token, skipVerificationToken.current)) {
      if (skipVerificationToken.current === token) {
        skipVerificationToken.current = null;
      }
      setIsLoading(false);
      return;
    }

    let active = true;
    api
      .get<User>('/auth/me')
      .then((userData) => {
        if (!active) return;
        setUser(userData);
        sessionStorage.setItem(AUTH_STORAGE_KEYS.user, JSON.stringify(userData));
      })
      .catch(() => {
        if (!active) return;
        resetAuthQueryCache(queryClient, 'session_expired');
        clearAuthSession(sessionStorage);
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    const handleUnauthorized = () => {
      resetAuthQueryCache(queryClient, 'session_expired');
      clearAuthSession(sessionStorage);
      skipVerificationToken.current = null;
      setToken(null);
      setUser(null);
      setIsLoading(false);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleUnauthorized);
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.post<TokenOut>('/auth/login', { email, password });
    resetAuthQueryCache(queryClient, 'login_succeeded');
    sessionStorage.setItem(AUTH_STORAGE_KEYS.token, res.access_token);
    sessionStorage.setItem(AUTH_STORAGE_KEYS.user, JSON.stringify(res.user));
    skipVerificationToken.current = res.access_token;
    setToken(res.access_token);
    setUser(res.user);
    setIsLoading(false);
  };

  const logout = () => {
    resetAuthQueryCache(queryClient, 'logout');
    clearAuthSession(sessionStorage);
    skipVerificationToken.current = null;
    setToken(null);
    setUser(null);
    window.location.assign('/login');
  };

  const changePassword = async (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string,
  ) => {
    await api.post('/auth/change-password', {
      current_password: currentPassword,
      new_password: newPassword,
      confirm_password: confirmPassword,
    });
    // The backend invalidates the current token on password change.
    resetAuthQueryCache(queryClient, 'password_changed');
    clearAuthSession(sessionStorage);
    skipVerificationToken.current = null;
    setToken(null);
    setUser(null);
  };

  const isAdmin = user?.role === 'admin';
  const isStaff = user?.role === 'staff';

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token && !!user,
        isAdmin,
        isStaff,
        login,
        logout,
        changePassword,
        isLoading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
