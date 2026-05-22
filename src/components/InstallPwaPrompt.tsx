import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { t } from '../lib/i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function InstallPwaPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    if (sessionStorage.getItem('pwa-install-dismissed') === '1') {
      setDismissed(true);
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  async function handleInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  }

  function handleDismiss() {
    sessionStorage.setItem('pwa-install-dismissed', '1');
    setDismissed(true);
    setDeferredPrompt(null);
  }

  if (isStandalone || dismissed || !deferredPrompt) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 max-w-lg mx-auto sm:left-auto sm:right-4 sm:mx-0">
      <div className="bg-gray-900 border border-amber-500/40 rounded-xl shadow-xl shadow-black/50 p-4 flex items-start gap-3">
        <div className="w-10 h-10 rounded-lg bg-amber-500 flex items-center justify-center flex-shrink-0">
          <Download className="w-5 h-5 text-gray-950" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-white font-semibold text-sm">{t.pwa.installTitle}</p>
          <p className="text-gray-400 text-xs mt-0.5">{t.pwa.installDescription}</p>
          <div className="flex gap-2 mt-3">
            <button
              onClick={handleInstall}
              className="bg-amber-500 hover:bg-amber-400 text-gray-950 font-semibold text-xs px-3 py-1.5 rounded-lg transition-colors"
            >
              {t.pwa.installAction}
            </button>
            <button
              onClick={handleDismiss}
              className="text-gray-400 hover:text-white text-xs px-3 py-1.5 rounded-lg hover:bg-gray-800 transition-colors"
            >
              {t.pwa.installLater}
            </button>
          </div>
        </div>
        <button
          onClick={handleDismiss}
          className="text-gray-500 hover:text-white p-1 rounded-lg hover:bg-gray-800 transition-colors flex-shrink-0"
          aria-label={t.common.cancel}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
