import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from '../api/client';
import { User } from '../types';

const SAVED_ACCOUNTS_KEY = 'sun_organics_saved_logins';
const LAST_EMAIL_KEY = 'sun_organics_last_email';

export interface SavedLoginAccount {
  email: string;
  name: string;
  role: string;
  token: string;
  savedAt: string;
}

interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  company_name?: string;
  phone?: string;
  address?: string;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  savedAccounts: SavedLoginAccount[];
  lastEmail: string;
  login: (email: string, password: string, autoSave?: boolean) => Promise<void>;
  register: (payload: RegisterPayload, autoSave?: boolean) => Promise<void>;
  quickSignInSaved: (email: string) => Promise<boolean>;
  removeSavedAccount: (email: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readSavedAccounts(): SavedLoginAccount[] {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSavedAccounts(list: SavedLoginAccount[]) {
  try {
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(list.slice(0, 6)));
  } catch {
    // ignore storage quota error
  }
}

async function storeBrowserCredential(email: string, password: string, name: string) {
  try {
    const win = window as any;
    if (win?.PasswordCredential && navigator.credentials?.store) {
      const cred = new win.PasswordCredential({
        id: email,
        password,
        name,
      });
      await navigator.credentials.store(cred);
    }
  } catch {
    // browser may restrict Credential Management API on non-HTTPS or unsupported hosts
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedAccounts, setSavedAccounts] = useState<SavedLoginAccount[]>(() => readSavedAccounts());
  const [lastEmail, setLastEmail] = useState<string>(() => localStorage.getItem(LAST_EMAIL_KEY) || '');

  function persistSavedLogin(loggedUser: User, token: string) {
    const entry: SavedLoginAccount = {
      email: loggedUser.email,
      name: loggedUser.name,
      role: loggedUser.role,
      token,
      savedAt: new Date().toISOString(),
    };
    setSavedAccounts((prev) => {
      const filtered = prev.filter((a) => a.email.toLowerCase() !== loggedUser.email.toLowerCase());
      const next = [entry, ...filtered].slice(0, 6);
      writeSavedAccounts(next);
      return next;
    });
    setLastEmail(loggedUser.email);
    try {
      localStorage.setItem(LAST_EMAIL_KEY, loggedUser.email);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    api<{ user: User }>('/auth/me')
      .then((res) => {
        setUser(res.user);
        persistSavedLogin(res.user, token);
      })
      .catch(() => setStoredToken(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(email: string, password: string, autoSave = true) {
    const res = await api<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setStoredToken(res.token);
    setUser(res.user);
    if (autoSave) {
      persistSavedLogin(res.user, res.token);
      storeBrowserCredential(res.user.email, password, res.user.name);
    }
  }

  async function register(payload: RegisterPayload, autoSave = true) {
    const res = await api<{ token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: payload,
    });
    setStoredToken(res.token);
    setUser(res.user);
    if (autoSave) {
      persistSavedLogin(res.user, res.token);
      storeBrowserCredential(res.user.email, payload.password, res.user.name);
    }
  }

  async function quickSignInSaved(email: string): Promise<boolean> {
    const target = savedAccounts.find((a) => a.email.toLowerCase() === email.toLowerCase());
    if (!target?.token) return false;
    setStoredToken(target.token);
    try {
      const res = await api<{ user: User }>('/auth/me');
      setUser(res.user);
      persistSavedLogin(res.user, target.token);
      return true;
    } catch {
      setStoredToken(null);
      setSavedAccounts((prev) => {
        const next = prev.map((a) =>
          a.email.toLowerCase() === email.toLowerCase() ? { ...a, token: '' } : a
        );
        writeSavedAccounts(next);
        return next;
      });
      return false;
    }
  }

  function removeSavedAccount(email: string) {
    setSavedAccounts((prev) => {
      const next = prev.filter((a) => a.email.toLowerCase() !== email.toLowerCase());
      writeSavedAccounts(next);
      return next;
    });
    if (lastEmail.toLowerCase() === email.toLowerCase()) {
      setLastEmail('');
      try {
        localStorage.removeItem(LAST_EMAIL_KEY);
      } catch {
        // ignore
      }
    }
  }

  function logout() {
    setStoredToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        savedAccounts,
        lastEmail,
        login,
        register,
        quickSignInSaved,
        removeSavedAccount,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
