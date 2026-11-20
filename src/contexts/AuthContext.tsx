import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

interface AuthUser {
  email: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isAdmin: boolean;
  canEdit: boolean;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null; isAdmin: boolean }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const INVALID_LOGIN = 'Email o contraseña incorrectos';

async function readEmail(response: Response): Promise<string | null> {
  if (!response.ok) return null;
  const body = (await response.json().catch(() => null)) as { email?: unknown } | null;
  return typeof body?.email === 'string' ? body.email : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        const email = await readEmail(response);
        if (!active) return;
        if (!email) {
          setUser(null);
          setIsAdmin(false);
          return;
        }
        setUser({ email });
        setIsAdmin(true);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setIsAdmin(false);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function signIn(email: string, password: string) {
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        cache: 'no-store',
        body: JSON.stringify({ email, password }),
      });
      if (response.status === 401) return { error: INVALID_LOGIN, isAdmin: false };
      const signedInEmail = await readEmail(response);
      if (!signedInEmail) return { error: 'No se pudo iniciar sesión', isAdmin: false };
      setUser({ email: signedInEmail });
      setIsAdmin(true);
      return { error: null, isAdmin: true };
    } catch {
      return { error: 'No se pudo contactar al servidor', isAdmin: false };
    }
  }

  async function signOut() {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include', cache: 'no-store' });
    } finally {
      setUser(null);
      setIsAdmin(false);
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAdmin,
        canEdit: isAdmin,
        loading,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
