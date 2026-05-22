import { Eye } from 'lucide-react';

export default function ReadOnlyBanner() {
  return (
    <div className="bg-gray-900/80 border-b border-gray-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-center gap-2 text-gray-400 text-xs sm:text-sm">
        <Eye className="w-3.5 h-3.5 flex-shrink-0" />
        <span>Modo solo lectura. Inicia sesión como administrador para crear o modificar datos.</span>
      </div>
    </div>
  );
}
