import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm active:scale-95 transition-transform"
        aria-label={isIOS ? 'Install on iOS' : 'Install Mobile App'}
      >
        {isInstallable ? <Download className="w-3.5 h-3.5" /> : <Smartphone className="w-3.5 h-3.5" />}
        <span className="hidden xs:inline sm:inline">{isIOS ? 'Get iOS App' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 pb-safe space-y-4 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-indigo-500" />
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Install as Mobile App
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                <p>Install directly on your iPhone or iPad for fullscreen standalone gameplay and offline play:</p>
                <ol className="list-decimal list-inside space-y-1.5 font-medium text-slate-800 dark:text-slate-100">
                  <li className="flex items-center gap-1.5">
                    <span>1. Tap the</span>
                    <Share className="w-4 h-4 text-sky-500 inline" />
                    <strong>Share</strong>
                    <span>button in Safari.</span>
                  </li>
                  <li>2. Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  <li>3. Launch <strong>Aurelia 3D</strong> from your Home Screen.</li>
                </ol>
              </div>
            ) : (
              <div className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                <p>Add <strong>Aurelia 3D</strong> to your phone&apos;s home screen for full-screen standalone play and offline caching:</p>
                <ol className="list-decimal list-inside space-y-1.5 font-medium text-slate-800 dark:text-slate-100">
                  <li>Open the browser menu (<strong>⋮</strong> in Chrome/Android).</li>
                  <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                  <li>Launch from your app drawer anytime, even offline.</li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[48px] rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
