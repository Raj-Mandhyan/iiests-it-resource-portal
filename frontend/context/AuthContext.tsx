'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../lib/api';
import { UserSession } from '../types';

interface AuthContextValue {
  user: UserSession | null;
  loading: boolean;
  setUser: React.Dispatch<React.SetStateAction<UserSession | null>>;
  refreshSession: () => Promise<UserSession | null>;
  clearSession: () => void;
  logout: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Centralized authentication provider.
 * Fetches `/api/auth/me` ONCE on application initialization instead of polling on every route change,
 * eliminating duplicate session checks across NavbarClient, AdminLayout, and Admin pages.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const inFlightRef = useRef<Promise<UserSession | null> | null>(null);

  const refreshSession = useCallback(async (): Promise<UserSession | null> => {
    if (inFlightRef.current) {
      return inFlightRef.current;
    }

    const promise = (async () => {
      try {
        const res = await api.getMe();
        if (res.success && res.data) {
          setUser(res.data);
          return res.data;
        }
        setUser(null);
        return null;
      } catch {
        setUser(null);
        return null;
      } finally {
        setLoading(false);
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const clearSession = useCallback(() => {
    setUser(null);
    setLoading(false);
  }, []);

  const logout = useCallback(async (): Promise<boolean> => {
    try {
      const res = await api.logout();
      setUser(null);
      return res.success;
    } catch {
      setUser(null);
      return false;
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        setUser,
        refreshSession,
        clearSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
