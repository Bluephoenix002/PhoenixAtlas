import React, { useState, useEffect } from 'react';
import {
  Volume2,
  VolumeX,
  Download,
  Upload,
  CheckCircle2,
  Vibrate,
  Sun,
  Moon,
  WifiOff,
  RefreshCw,
  Smartphone,
  Share2
} from 'lucide-react';
import { db } from '../database/db';
import { sounds } from '../utils/soundEngine';
import {
  useOfflineSyncStatus,
  startBackgroundOfflineSync,
  checkAndApplyAppUpdate
} from '../utils/offlineSync';

export type UIThemeId = 'slate' | 'tactical' | 'emerald' | 'crimson' | 'amethyst' | 'neon';

export const QUICK_ACCENT_SWATCHES = [
  { hex: '#2fa8cc', label: 'Marine Teal' },
  { hex: '#0d6e8a', label: 'Deep Ocean' },
  { hex: '#10b981', label: 'Emerald' },
  { hex: '#d99b38', label: 'Meridian Gold' },
  { hex: '#e11d48', label: 'Crimson' },
  { hex: '#6366f1', label: 'Indigo' }
];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface SettingsViewProps {
  currentTheme?: string;
  onThemeChange?: (theme: string) => void;
  uiTheme?: UIThemeId;
  onUiThemeChange?: (uiTheme: UIThemeId) => void;
  uiAccentColor?: string;
  onUiAccentColorChange?: (hex: string) => void;
  appTheme?: 'dark' | 'light';
  onToggleAppTheme?: (mode: 'dark' | 'light') => void;
  globeSensitivity?: number;
  onGlobeSensitivityChange?: (val: number) => void;
  playerName?: string;
  onPlayerNameChange?: (name: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  appTheme: externalAppTheme = 'dark',
  onToggleAppTheme,
  globeSensitivity = 1.0,
  onGlobeSensitivityChange,
  playerName: externalPlayerName,
  onPlayerNameChange
}) => {
  const [playerName, setPlayerName] = useState(externalPlayerName || 'Alex');
  const [appTheme, setAppTheme] = useState<'dark' | 'light'>(externalAppTheme);
  const [soundOn, setSoundOn] = useState(true);
  const [hapticsOn, setHapticsOn] = useState(true);
  const [sensitivity, setSensitivity] = useState(globeSensitivity);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);

  const offlineState = useOfflineSyncStatus();

  useEffect(() => {
    startBackgroundOfflineSync();
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    db.settings.get('current').then((s) => {
      if (s) {
        setPlayerName(s.playerName || 'Alex');
        if (s.theme === 'light' || s.theme === 'dark') setAppTheme(s.theme);
        setSoundOn(s.soundEnabled);
        setHapticsOn(s.hapticsEnabled ?? true);
        setSensitivity(s.globeSensitivity ?? 1.0);
      }
    });

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const handleModeSelect = async (nextMode: 'dark' | 'light') => {
    sounds.playTap();
    setAppTheme(nextMode);
    onToggleAppTheme?.(nextMode);
    await db.settings.update('current', { theme: nextMode });
  };

  const handlePlayerNameSave = async (val: string) => {
    setPlayerName(val);
    onPlayerNameChange?.(val);
    await db.settings.update('current', { playerName: val });
  };

  const handleToggleSound = async () => {
    const next = !soundOn;
    setSoundOn(next);
    sounds.setEnabled(next);
    if (next) sounds.playTap();
    await db.settings.update('current', { soundEnabled: next });
  };

  const handleToggleHaptics = async () => {
    const next = !hapticsOn;
    setHapticsOn(next);
    sounds.setHapticsEnabled(next);
    sounds.playTap();
    await db.settings.update('current', { hapticsEnabled: next });
  };

  const handleSensitivityChange = async (val: number) => {
    setSensitivity(val);
    onGlobeSensitivityChange?.(val);
    await db.settings.update('current', { globeSensitivity: val });
  };

  const handleExportFullBackup = async () => {
    sounds.playTap();
    const attempts = await db.quizAttempts.toArray();
    const flashcards = await db.flashcards.toArray();
    const decks = await db.decks.toArray();
    const customQuizzes = await db.customQuizzes.toArray();
    const stats = await db.userStats.get('current');
    const userSettings = await db.settings.get('current');

    const backupData = {
      app: 'PhoenixAtlas',
      version: '2.2.0',
      exportedAt: new Date().toISOString(),
      attempts,
      flashcards,
      decks,
      customQuizzes,
      stats,
      settings: userSettings
    };

    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phoenixatlas_progress_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupStatus('Progress backup exported as JSON.');
    setTimeout(() => setBackupStatus(null), 3000);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        if (data.app === 'PhoenixAtlas' || data.app === 'ATLAS' || data.userStats || data.attempts) {
          if (data.attempts) await db.quizAttempts.bulkPut(data.attempts);
          if (data.quizAttempts) await db.quizAttempts.bulkPut(data.quizAttempts);
          if (data.decks) await db.decks.bulkPut(data.decks);
          if (data.flashcards) await db.flashcards.bulkPut(data.flashcards);
          if (data.customQuizzes) await db.customQuizzes.bulkPut(data.customQuizzes);
          if (data.stats) await db.userStats.put({ ...data.stats, id: 'current' });
          if (data.userStats) await db.userStats.put({ ...data.userStats, id: 'current' });
          sounds.playSuccess();
          setBackupStatus('Progress and mastery restored.');
          setTimeout(() => setBackupStatus(null), 3000);
        }
      } catch (err) {
        console.error('Failed to restore backup:', err);
      }
    };
    reader.readAsText(file);
  };

  const syncPct =
    offlineState.totalCount > 0
      ? Math.min(100, Math.round((offlineState.cachedCount / offlineState.totalCount) * 100))
      : 100;

  return (
    <div className="w-full h-full flex flex-col bg-slate-950 text-slate-100 select-none overflow-hidden">
      <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-8 sm:py-8">
        <div className="max-w-3xl mx-auto pb-24 space-y-8">
          {/* Page Header */}
          <header className="space-y-1.5 pb-6 border-b border-slate-800">
            <h1 className="atlas-h1 text-slate-100">Settings</h1>
            <p className="atlas-body text-slate-400 max-w-[65ch]">
              Adjust appearance, 3D globe sensitivity, audio feedback, offline map storage, and local backups.
            </p>
          </header>

          {/* Preferences List (Clean 1px dividers, no nested card cages) */}
          <section className="divide-y divide-slate-800">
            {/* Appearance */}
            <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-0.5 max-w-[52ch]">
                <h2 className="atlas-heading text-slate-100">Appearance</h2>
                <p className="atlas-sm text-slate-400">
                  Switch between dark marine observatory and light cartographic gallery modes.
                </p>
              </div>

              <div
                role="radiogroup"
                aria-label="Appearance mode"
                className="inline-flex items-center p-1 rounded-lg bg-slate-900 border border-slate-800 self-start sm:self-auto shrink-0"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={appTheme === 'light'}
                  onClick={() => handleModeSelect('light')}
                  className={`px-3.5 py-1.5 rounded-md atlas-sm font-semibold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                    appTheme === 'light'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={appTheme === 'dark'}
                  onClick={() => handleModeSelect('dark')}
                  className={`px-3.5 py-1.5 rounded-md atlas-sm font-semibold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                    appTheme === 'dark'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark</span>
                </button>
              </div>
            </div>

            {/* Player Profile */}
            <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-0.5 max-w-[52ch]">
                <h2 className="atlas-heading text-slate-100">Player display name</h2>
                <p className="atlas-sm text-slate-400">
                  Shown on your personal best times and daily challenge scorecards.
                </p>
              </div>
              <input
                type="text"
                value={playerName}
                onChange={(e) => handlePlayerNameSave(e.target.value)}
                placeholder="Alex"
                maxLength={24}
                className="w-full sm:w-56 px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-800 atlas-body font-medium text-slate-100 focus:border-sky-400 transition-colors duration-150"
              />
            </div>

            {/* 3D Globe Sensitivity */}
            <div className="py-5 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-0.5 max-w-[52ch]">
                  <h2 className="atlas-heading text-slate-100">Globe rotation speed</h2>
                  <p className="atlas-sm text-slate-400">
                    Controls drag sensitivity on the 3D globe and scales down automatically when zoomed in.
                  </p>
                </div>
                <span className="atlas-body font-semibold text-sky-400 tabular-nums shrink-0">
                  {sensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min="0.4"
                max="2.0"
                step="0.1"
                value={sensitivity}
                onChange={(e) => handleSensitivityChange(parseFloat(e.target.value))}
                className="w-full accent-sky-500 cursor-pointer"
              />
            </div>

            {/* Audio & Haptics */}
            <div className="py-5 space-y-4">
              <h2 className="atlas-heading text-slate-100">Audio and haptics</h2>

              <div className="flex items-center justify-between gap-4">
                <div className="space-y-0.5 max-w-[52ch]">
                  <p className="atlas-body font-medium text-slate-100">Sound effects</p>
                  <p className="atlas-sm text-slate-400">
                    Built-in WebAudio tones for taps, correct answers, and flyovers.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {soundOn && (
                    <button
                      type="button"
                      onClick={() => sounds.playSuccess()}
                      className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 atlas-sm font-medium transition-colors duration-150 cursor-pointer"
                    >
                      Test
                    </button>
                  )}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={soundOn}
                    onClick={handleToggleSound}
                    className={`px-3 py-1.5 rounded-lg border atlas-sm font-semibold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                      soundOn
                        ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-slate-900 text-slate-400 border-slate-800'
                    }`}
                  >
                    {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    <span>{soundOn ? 'On' : 'Off'}</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 pt-2">
                <div className="space-y-0.5 max-w-[52ch]">
                  <p className="atlas-body font-medium text-slate-100">Vibration feedback</p>
                  <p className="atlas-sm text-slate-400">
                    Subtle touch haptics on Android devices.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hapticsOn}
                  onClick={handleToggleHaptics}
                  className={`px-3 py-1.5 rounded-lg border atlas-sm font-semibold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0 ${
                    hapticsOn
                      ? 'bg-sky-600/20 text-sky-300 border-sky-500/40'
                      : 'bg-slate-900 text-slate-400 border-slate-800'
                  }`}
                >
                  <Vibrate className="w-4 h-4" />
                  <span>{hapticsOn ? 'On' : 'Off'}</span>
                </button>
              </div>
            </div>

            {/* Offline Maps & Updates */}
            <div className="py-5 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="space-y-0.5 max-w-[56ch]">
                  <h2 className="atlas-heading text-slate-100">Offline maps and updates</h2>
                  <p className="atlas-sm text-slate-400">
                    All 503 offline map, city, and script files stay cached locally so every quiz works in airplane mode.
                  </p>
                </div>
                <span
                  className={`atlas-sm font-semibold tabular-nums ${
                    syncPct >= 100 ? 'text-emerald-400' : 'text-sky-400'
                  }`}
                >
                  {syncPct >= 100 ? 'Ready offline (100%)' : `Caching (${syncPct}%)`}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between atlas-sm text-slate-400 tabular-nums">
                  <span>
                    {offlineState.cachedCount} of {offlineState.totalCount} files cached
                  </span>
                  <span className="font-semibold text-slate-200">{syncPct}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-[width] duration-300 ${
                      syncPct >= 100 ? 'bg-emerald-400' : 'bg-sky-400'
                    }`}
                    style={{ width: `${syncPct}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {syncPct < 100 && (
                  <button
                    type="button"
                    onClick={() => {
                      sounds.playTap();
                      startBackgroundOfflineSync(true);
                    }}
                    className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white atlas-sm font-semibold flex items-center gap-2 transition-colors duration-150 cursor-pointer"
                  >
                    <WifiOff className="w-4 h-4" />
                    <span>Download all offline maps</span>
                  </button>
                )}

                {!isStandalone && (
                  <button
                    type="button"
                    onClick={async () => {
                      sounds.playTap();
                      if (deferredInstallPrompt) {
                        await deferredInstallPrompt.prompt();
                        setDeferredInstallPrompt(null);
                      } else {
                        setUpdateMessage(
                          'On iPhone or iPad (Safari): tap Share, then Add to Home Screen. On Android (Chrome): tap the browser menu, then Install app.'
                        );
                      }
                    }}
                    className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white atlas-sm font-semibold flex items-center gap-2 transition-colors duration-150 cursor-pointer"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>Install on phone</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    sounds.playTap();
                    const msg = await checkAndApplyAppUpdate();
                    setUpdateMessage(msg);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 atlas-sm font-medium flex items-center gap-2 transition-colors duration-150 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                  <span>Check for updates</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    sounds.playTap();
                    const shareUrl = window.location.origin;
                    try {
                      if (navigator.share) {
                        await navigator.share({
                          title: 'PhoenixAtlas',
                          text: 'Explore the 3D globe, countries, cities, flags, area codes, and scripts offline:',
                          url: shareUrl
                        });
                      } else {
                        await navigator.clipboard.writeText(shareUrl);
                        setUpdateMessage(`App link copied to clipboard (${shareUrl}).`);
                      }
                    } catch {
                      await navigator.clipboard.writeText(shareUrl).catch(() => {});
                      setUpdateMessage(`App link: ${shareUrl}`);
                    }
                  }}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 atlas-sm font-medium flex items-center gap-2 transition-colors duration-150 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>Share app link</span>
                </button>
              </div>

              {updateMessage && (
                <p className="atlas-sm text-sky-400 max-w-[65ch]">{updateMessage}</p>
              )}
            </div>

            {/* Local Progress Backup */}
            <div className="py-5 space-y-4">
              <div className="space-y-1 max-w-[65ch]">
                <h2 className="atlas-heading text-slate-100">Progress backup</h2>
                <p className="atlas-body text-slate-400">
                  PhoenixAtlas stores your scores, mastery percentages, and revision queue locally in this browser without an account. Export a JSON file anytime to save a backup or transfer your progress to another device.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleExportFullBackup}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-100 atlas-sm font-semibold transition-colors duration-150 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-sky-400" />
                  <span>Export progress (.json)</span>
                </button>

                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-100 atlas-sm font-semibold cursor-pointer transition-colors duration-150">
                  <Upload className="w-4 h-4 text-emerald-400" />
                  <span>Import progress (.json)</span>
                  <input type="file" accept=".json" onChange={handleImportBackup} className="hidden" />
                </label>
              </div>

              {backupStatus && (
                <p className="atlas-sm text-emerald-400 flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{backupStatus}</span>
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
