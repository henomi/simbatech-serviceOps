import React, {createContext, useContext, useState} from 'react';
import {
  CurrencyCode,
  ModuleKey,
  PermissionAction,
  PermissionMatrix,
  RoleKey,
  UserAccount,
} from '../types/domain';
import {INITIAL_PERMISSION_MATRIX, ROLE_METADATA, SEED_USERS} from '../data/seedData';

const AUTH_STORAGE_KEY = 'simbatech_session_user_id';
const CURRENCY_STORAGE_KEY = 'simbatech_currency';
const ETB_PER_USD = 122;

interface AuthContextValue {
  currentUser: UserAccount | null;
  isAuthenticated: boolean;
  currency: CurrencyCode;
  activeBranch: string;
  permissionMatrix: PermissionMatrix;
  setCurrency: (currency: CurrencyCode) => void;
  setActiveBranch: (branch: string) => void;
  formatCurrency: (amountEtb: number) => string;
  signInWithCredentials: (email: string, password: string) => {ok: boolean; error?: string; user?: UserAccount};
  signInAsRole: (role: RoleKey) => UserAccount;
  setSessionUser: (user: UserAccount) => void;
  signOut: () => void;
  hasPermission: (module: ModuleKey, action?: PermissionAction) => boolean;
  togglePermission: (role: RoleKey, module: ModuleKey, action: PermissionAction) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    try {
      const savedId = localStorage.getItem(AUTH_STORAGE_KEY);
      if (savedId) {
        return SEED_USERS.find((u) => u.id === savedId) ?? SEED_USERS[1];
      }
    } catch {
      // Ignore storage failures
    }
    return SEED_USERS[1]; // Default active session: Abebe Tadesse (Organization Owner)
  });

  const [currency, setCurrencyState] = useState<CurrencyCode>(() => {
    try {
      const saved = localStorage.getItem(CURRENCY_STORAGE_KEY);
      if (saved === 'USD' || saved === 'ETB') {
        return saved;
      }
    } catch {
      // Ignore
    }
    return 'ETB';
  });

  const [activeBranch, setActiveBranch] = useState<string>('Simbatech Trading PLC — Addis Ababa HQ');
  const [permissionMatrix, setPermissionMatrix] = useState<PermissionMatrix>(INITIAL_PERMISSION_MATRIX);

  const persistUser = (user: UserAccount | null) => {
    setCurrentUser(user);
    try {
      if (user) {
        localStorage.setItem(AUTH_STORAGE_KEY, user.id);
      } else {
        localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch {
      // Ignore
    }
  };

  const setCurrency = (next: CurrencyCode) => {
    setCurrencyState(next);
    try {
      localStorage.setItem(CURRENCY_STORAGE_KEY, next);
    } catch {
      // Ignore
    }
  };

  const formatCurrency = (amountEtb: number): string => {
    if (currency === 'USD') {
      const usd = amountEtb / ETB_PER_USD;
      return `$${usd.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
    }
    return `ETB ${amountEtb.toLocaleString('en-US', {maximumFractionDigits: 0})}`;
  };

  const signInWithCredentials = (
    email: string,
    password: string,
  ): {ok: boolean; error?: string; user?: UserAccount} => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password.trim()) {
      return {ok: false, error: 'Please enter both work email and password.'};
    }
    const matched = SEED_USERS.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!matched) {
      return {
        ok: false,
        error: 'Account not found. Try a demo email or use one of the 7 Role Quick-Sign-In options.',
      };
    }
    if (matched.status === 'Suspended') {
      return {ok: false, error: 'This user account is suspended by your Organization Owner.'};
    }
    persistUser(matched);
    return {ok: true, user: matched};
  };

  const signInAsRole = (role: RoleKey): UserAccount => {
    const matched =
      SEED_USERS.find((u) => u.role === role && u.status === 'Active') ??
      SEED_USERS.find((u) => u.email === ROLE_METADATA[role].demoEmail) ??
      SEED_USERS[1];
    persistUser(matched);
    return matched;
  };

  const setSessionUser = (user: UserAccount) => {
    persistUser(user);
  };

  const signOut = () => {
    persistUser(null);
  };

  const hasPermission = (module: ModuleKey, action: PermissionAction = 'view'): boolean => {
    if (!currentUser) {
      return false;
    }
    return Boolean(permissionMatrix[currentUser.role]?.[module]?.[action]);
  };

  const togglePermission = (role: RoleKey, module: ModuleKey, action: PermissionAction) => {
    setPermissionMatrix((prev) => ({
      ...prev,
      [role]: {
        ...prev[role],
        [module]: {
          ...prev[role][module],
          [action]: !prev[role][module][action],
        },
      },
    }));
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isAuthenticated: Boolean(currentUser),
        currency,
        activeBranch,
        permissionMatrix,
        setCurrency,
        setActiveBranch,
        formatCurrency,
        signInWithCredentials,
        signInAsRole,
        setSessionUser,
        signOut,
        hasPermission,
        togglePermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
