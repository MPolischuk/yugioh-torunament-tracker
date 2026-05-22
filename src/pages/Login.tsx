import { useState } from 'react';
import { Swords, LogIn, AlertCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface LoginProps {
  onBack: () => void;
  onSuccess: () => void;
}

export default function Login({ onBack, onSuccess }: LoginProps) {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const { error: signInError, isAdmin } = await signIn(email.trim(), password);
    setSubmitting(false);
    if (signInError || !isAdmin) {
      setError(signInError ?? 'Acceso denegado');
      return;
    }
    onSuccess();
  }

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-16">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8 shadow-xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-amber-500 flex items-center justify-center">
            <Swords className="w-6 h-6 text-gray-950" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">Acceso administrador</h1>
            <p className="text-gray-400 text-sm">Solo cuentas con rol admin pueden editar datos</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-gray-400 text-xs font-medium block mb-1.5">Email</label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 focus:outline-none focus:border-amber-500 text-sm"
            />
          </div>
          <div>
            <label className="text-gray-400 text-xs font-medium block mb-1.5">Contraseña</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 focus:outline-none focus:border-amber-500 text-sm"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-gray-950 font-semibold py-2.5 rounded-lg transition-colors"
          >
            <LogIn className="w-4 h-4" />
            {submitting ? 'Entrando...' : 'Iniciar sesión'}
          </button>
        </form>

        <button
          type="button"
          onClick={onBack}
          className="w-full mt-4 text-gray-400 hover:text-white text-sm transition-colors"
        >
          Volver sin iniciar sesión
        </button>
      </div>
    </div>
  );
}
