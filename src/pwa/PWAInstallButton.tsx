import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from './usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [showInstallModal, setShowInstallModal] = useState(false);

  // Hide if already running inside installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowInstallModal(true);
    }
  };

  return (
    <>
      <button
        onClick={handleInstallClick}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-lg transition-colors duration-200 whitespace-nowrap cursor-pointer"
        title="Install PhoenixAtlas as an offline app"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install app</span>
      </button>

      {showInstallModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-xl bg-slate-900 border border-slate-800 p-6 text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-sky-400" />
                <h3 className="atlas-heading text-slate-100">Install PhoenixAtlas</h3>
              </div>
              <button
                onClick={() => setShowInstallModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors duration-150"
                aria-label="Close install instructions"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 divide-y divide-slate-800 text-[15px] text-slate-300 leading-relaxed">
              <div className="pb-4">
                <p className="font-semibold text-slate-100 mb-1">iPhone and iPad (Safari)</p>
                <p className="text-[13px] text-slate-400">
                  1. Tap the Share button at the bottom of Safari.<br />
                  2. Choose Add to Home Screen.
                </p>
              </div>
              <div className="pt-4">
                <p className="font-semibold text-slate-100 mb-1">Android (Chrome or Edge)</p>
                <p className="text-[13px] text-slate-400">
                  1. Tap the browser menu in the top-right corner.<br />
                  2. Choose Install app or Add to Home screen.
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowInstallModal(false)}
              className="mt-5 w-full py-2.5 rounded-lg bg-sky-600 text-white font-semibold text-[13px] hover:bg-sky-500 transition-colors duration-200 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};
