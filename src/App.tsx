import React, { useState, useEffect } from 'react';
import {
  Globe2,
  Compass,
  BookOpen,
  BarChart3,
  Settings
} from 'lucide-react';
import { WorldGlobeView, ActiveGlobeQuizConfig } from './maps/WorldGlobeView';
import { RegionSelectorModal } from './maps/RegionSelectorModal';
import { CountryBottomSheet } from './maps/CountryBottomSheet';
import { QuizCatalog } from './quiz-engine/QuizCatalog';
import { QuizPlayer } from './quiz-engine/QuizPlayer';
import { LanguageHub } from './language-learning/LanguageHub';
import { ProgressDashboard } from './statistics/ProgressDashboard';
import { SettingsView, UIThemeId } from './settings/SettingsView';
import { PWAInstallButton } from './pwa/PWAInstallButton';
import { CountryInfo, COUNTRIES_DATABASE } from './data/countriesData';
import { QuizDefinition } from './quiz-engine/quizTypes';
import { db, initDatabaseDefaults, UserStats } from './database/db';
import { sounds } from './utils/soundEngine';
import { SubdivisionQuizOption, COUNTRY_SUBDIVISION_REGISTRY } from './data/countrySubdivisionCatalog';

type NavTab = 'map' | 'quizzes' | 'languages' | 'progress' | 'settings';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'map', label: 'Globe', icon: Globe2 },
  { id: 'quizzes', label: 'Quizzes', icon: Compass },
  { id: 'languages', label: 'Alphabets', icon: BookOpen },
  { id: 'progress', label: 'Progress', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings }
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('map');
  const [selectedCountry, setSelectedCountry] = useState<CountryInfo | null>(null);
  const [globeSensitivity, setGlobeSensitivity] = useState<number>(1.0);
  const [playerName, setPlayerName] = useState<string>('Alex');
  const [uiTheme, setUiTheme] = useState<UIThemeId>('slate');
  const [appTheme, setAppTheme] = useState<'dark' | 'light'>('dark');
  const [uiAccentColor, setUiAccentColor] = useState<string>('#2fa8cc');

  // Active Quiz State (for any text deck)
  const [activeQuiz, setActiveQuiz] = useState<QuizDefinition | null>(null);

  // Active 3D Globe Projected Quiz Config (Subdivisions, Area Codes, Cities, Metas, World/Continents/Custom)
  const [activeGlobeQuizConfig, setActiveGlobeQuizConfig] =
    useState<ActiveGlobeQuizConfig | null>(null);

  // Pre-quiz region/prefix selection modal state (for Country, World, Continent, and Custom quizzes)
  const [regionSelectorCountry, setRegionSelectorCountry] = useState<CountryInfo | null>(null);
  const [regionSelectorOption, setRegionSelectorOption] =
    useState<SubdivisionQuizOption | null>(null);
  const [pendingGlobeQuizBaseConfig, setPendingGlobeQuizBaseConfig] =
    useState<Partial<ActiveGlobeQuizConfig> | null>(null);
  const [preQuizTab, setPreQuizTab] = useState<NavTab>('map');

  // User Stats
  const [userStats, setUserStats] = useState<UserStats | null>(null);

  const refreshStats = async () => {
    const stats = await db.userStats.get('current');
    if (stats) setUserStats(stats);
  };

  // Initialize DB and start background offline sync immediately on boot
  useEffect(() => {
    initDatabaseDefaults().then(async () => {
      await refreshStats();
      const settings = await db.settings.get('current');
      if (settings) {
        setGlobeSensitivity(settings.globeSensitivity ?? 1.0);
        setPlayerName(settings.playerName || 'Alex');
        if (settings.uiTheme) setUiTheme(settings.uiTheme);
        if (settings.theme === 'light' || settings.theme === 'dark') {
          setAppTheme(settings.theme);
        }
        if (settings.uiAccentColor) {
          setUiAccentColor(settings.uiAccentColor);
        }
        sounds.setEnabled(settings.soundEnabled);
        sounds.setHapticsEnabled(settings.hapticsEnabled ?? true);
      }

      import('./utils/offlineSync').then((m) => m.startBackgroundOfflineSync());

      // Deep-linking support: ?country=BE&quiz=be-ac-all&category=areacodes
      try {
        const params = new URLSearchParams(window.location.search);
        const countryIso = (params.get('country') || '').toUpperCase().trim();
        const quizId = (params.get('quiz') || '').trim();
        const category = (params.get('category') || '').toLowerCase().trim();

        if (countryIso && COUNTRIES_DATABASE[countryIso]) {
          const targetCountry = COUNTRIES_DATABASE[countryIso];
          const regEntry = COUNTRY_SUBDIVISION_REGISTRY[countryIso];
          const quizzes = regEntry?.quizzes || [];
          let targetOption: SubdivisionQuizOption | undefined;

          if (quizId) {
            targetOption = quizzes.find((q) => q.id.toLowerCase() === quizId.toLowerCase());
          }
          if (!targetOption && category) {
            targetOption = quizzes.find((q) => q.category.toLowerCase() === category);
          }
          if (!targetOption && quizzes.length > 0) {
            targetOption = quizzes[0];
          }

          const autoStart = params.get('autostart') === '1' || params.get('autostart') === 'true';
          if (targetOption && autoStart) {
            setActiveGlobeQuizConfig({
              country: targetCountry,
              quizOption: targetOption,
              selectedGroups: [],
              initialMode: 'quiz',
              quizLangMode: 'english',
              quizDifficulty: 'easy',
              endlessRetry: false,
              isPartialRun: false
            });
            setActiveTab('map');
          } else if (targetOption) {
            setRegionSelectorCountry(targetCountry);
            setRegionSelectorOption(targetOption);
          } else {
            setSelectedCountry(targetCountry);
          }
        }
      } catch (e) {
        console.warn('Deep-link query parse warning:', e);
      }
    });
  }, []);

  // Sync light/dark theme class on root
  useEffect(() => {
    const root = document.documentElement;
    if (appTheme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
    root.style.removeProperty('--color-slate-950');
    root.style.removeProperty('--color-slate-900');
    root.style.removeProperty('--color-slate-800');
    root.style.removeProperty('--color-slate-700');
    root.style.removeProperty('--color-sky-500');
    root.style.removeProperty('--color-sky-600');
    root.style.removeProperty('--color-sky-400');
    root.style.removeProperty('--color-sky-300');
  }, [appTheme]);

  // Open pre-quiz setup & custom region selector modal before starting any country quiz
  const handleStartSubdivisionQuiz = (
    country: CountryInfo,
    option: SubdivisionQuizOption,
    baseConfig?: Partial<ActiveGlobeQuizConfig>
  ) => {
    sounds.playTap();
    setPreQuizTab(activeTab);
    setSelectedCountry(null);
    setPendingGlobeQuizBaseConfig(baseConfig || null);
    setRegionSelectorCountry(country);
    setRegionSelectorOption(option);
  };

  // Launch combined / world / continent / custom / daily quiz directly onto the 3D Globe
  const handleStartGlobeQuiz = (config: ActiveGlobeQuizConfig) => {
    sounds.playTap();
    setPreQuizTab(activeTab);
    setSelectedCountry(null);
    setActiveGlobeQuizConfig(config);
    setActiveTab('map');
  };

  const handleNavClick = (tab: NavTab) => {
    sounds.playTap();
    if (regionSelectorCountry) {
      setRegionSelectorCountry(null);
      setRegionSelectorOption(null);
      setPendingGlobeQuizBaseConfig(null);
    }
    if (tab === 'map' && (activeGlobeQuizConfig || activeQuiz)) {
      setActiveGlobeQuizConfig(null);
      setActiveQuiz(null);
      setSelectedCountry(null);
      setActiveTab('map');
      refreshStats();
      return;
    }
    setActiveTab(tab);
    if (selectedCountry) setSelectedCountry(null);
    requestAnimationFrame(() => {
      document.querySelectorAll('main .overflow-y-auto').forEach((el) => {
        el.scrollTo({ top: 0, behavior: 'auto' });
      });
    });
  };

  const isImmersiveQuiz = Boolean(activeQuiz || activeGlobeQuizConfig);
  const isGlobeView = activeTab === 'map' && !isImmersiveQuiz;

  // Pause 3D WebGL render loop only when not on the 3D Globe tab or when region modal is open
  const isGlobePaused =
    activeTab !== 'map' ||
    !!activeQuiz ||
    !!regionSelectorCountry;

  return (
    <div
      data-ui-theme={uiTheme}
      data-theme-mode={appTheme}
      className="w-full h-[100dvh] overflow-hidden flex flex-col bg-slate-950 text-slate-100"
    >
      {/* Desktop Single-Line Top Navigation Bar (Bleeds borderless over 3D Globe; crisp surface on content views) */}
      {!isImmersiveQuiz && (
        <header
          className={`hidden md:flex items-center justify-between h-14 px-6 shrink-0 z-[125] select-none transition-colors duration-200 ${
            isGlobeView
              ? 'fixed top-0 inset-x-0 bg-gradient-to-b from-slate-950/85 via-slate-950/45 to-transparent'
              : 'relative bg-slate-900 border-b border-slate-800'
          }`}
        >
          {/* Prominent Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNavClick('map')}
            className="flex items-center gap-2.5 cursor-pointer group shrink-0"
          >
            <img
              src="/phoenix-logo.png"
              alt=""
              className="w-7 h-7 object-contain"
            />
            <span className="font-display text-[19px] font-bold tracking-[-0.03em] text-slate-100">
              Phoenix<span className="text-sky-400">Atlas</span>
            </span>
          </button>

          {/* Single-Line Navigation Links */}
          <nav aria-label="Primary navigation" className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`relative px-3.5 py-2 rounded-lg text-[14px] font-medium flex items-center gap-2 transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'text-slate-100 font-semibold bg-slate-800/75'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-sky-400' : ''}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Action */}
          <div className="flex items-center shrink-0">
            <PWAInstallButton />
          </div>
        </header>
      )}

      {/* Main View Area */}
      <main className="flex-1 relative overflow-hidden">
        {/* Mobile-only Install App button on non-quiz Globe view */}
        {!isImmersiveQuiz && (
          <div className="md:hidden fixed top-3 right-3 z-[130]">
            <PWAInstallButton />
          </div>
        )}

        {/* FULL-SCREEN OVERLAY: ACTIVE TEXT QUIZ PLAYER */}
        {activeQuiz && (
          <div className="absolute inset-0 z-50">
            <QuizPlayer
              quiz={activeQuiz}
              onExit={() => setActiveQuiz(null)}
              onComplete={refreshStats}
            />
          </div>
        )}

        {/* PRE-QUIZ SETUP & REGION / PREFIX SELECTOR MODAL */}
        {regionSelectorCountry && regionSelectorOption && (
          <RegionSelectorModal
            country={regionSelectorCountry}
            quizOption={regionSelectorOption}
            onClose={() => {
              setRegionSelectorCountry(null);
              setRegionSelectorOption(null);
              setPendingGlobeQuizBaseConfig(null);
            }}
            onStart={(
              selectedGroups,
              mode,
              quizLangMode,
              quizDifficulty,
              endlessRetry,
              chosenOption,
              isPartialRun
            ) => {
              setActiveGlobeQuizConfig({
                ...(pendingGlobeQuizBaseConfig || {}),
                country: regionSelectorCountry,
                quizOption: chosenOption || regionSelectorOption,
                selectedGroups,
                initialMode: mode,
                quizLangMode,
                quizDifficulty,
                endlessRetry,
                isPartialRun
              });
              setRegionSelectorCountry(null);
              setRegionSelectorOption(null);
              setPendingGlobeQuizBaseConfig(null);
              setActiveTab('map');
            }}
          />
        )}

        {/* TAB 1: 3D EARTH GLOBE & 3D PROJECTED QUIZ ENGINE (KEPT MOUNTED FOR INSTANT TRANSITIONS) */}
        <div
          className={`w-full h-full relative ${
            activeTab === 'map' ? 'block' : 'hidden'
          }`}
        >
          <WorldGlobeView
            selectedCountry={selectedCountry}
            onSelectCountry={(c) => setSelectedCountry(c)}
            isPaused={isGlobePaused}
            sensitivity={globeSensitivity}
            appTheme={appTheme}
            activeQuizConfig={activeGlobeQuizConfig}
            onExitQuiz={() => {
              setActiveGlobeQuizConfig(null);
              refreshStats();
            }}
            onOpenQuizSettings={() => {
              if (!activeGlobeQuizConfig) return;
              const cfg = activeGlobeQuizConfig;
              setActiveGlobeQuizConfig(null);
              refreshStats();
              if (preQuizTab && preQuizTab !== 'map') {
                setActiveTab(preQuizTab);
              }
              setPendingGlobeQuizBaseConfig({
                multiCountries: cfg.multiCountries,
                customCitiesPool: cfg.customCitiesPool,
                languageSamplesPool: cfg.languageSamplesPool,
                areaCodeDepth: cfg.areaCodeDepth,
                areaCodeDepthByCountry: cfg.areaCodeDepthByCountry,
                questionLimit: cfg.questionLimit,
                countrySubdivisionOverrides: cfg.countrySubdivisionOverrides
              });
              setRegionSelectorCountry(cfg.country);
              setRegionSelectorOption(cfg.quizOption);
            }}
          />

          {/* Country Information Sheet (Only when no active quiz is running) */}
          {selectedCountry && !activeGlobeQuizConfig && (
            <CountryBottomSheet
              country={selectedCountry}
              onClose={() => setSelectedCountry(null)}
              onStartSubdivisionQuiz={handleStartSubdivisionQuiz}
              masteryPercentage={userStats?.countryMastery[selectedCountry.id] ?? 0}
            />
          )}
        </div>

        {/* TAB 2: UNIVERSAL QUIZ EXPLORER */}
        {activeTab === 'quizzes' && (
          <QuizCatalog
            onStartQuiz={(quiz) => setActiveQuiz(quiz)}
            onStartSubdivisionQuiz={handleStartSubdivisionQuiz}
            onStartGlobeQuiz={handleStartGlobeQuiz}
          />
        )}

        {/* TAB 3: ALPHABETS, SCRIPTS & WORLD LANGUAGES */}
        {activeTab === 'languages' && (
          <LanguageHub onStartGlobeQuiz={handleStartGlobeQuiz} />
        )}

        {/* TAB 4: PROGRESS & MASTERY */}
        {activeTab === 'progress' && (
          <ProgressDashboard
            onStartSubdivisionQuiz={handleStartSubdivisionQuiz}
            onStartQuiz={(quiz) => setActiveQuiz(quiz)}
          />
        )}

        {/* TAB 5: SETTINGS & PROFILE */}
        {activeTab === 'settings' && (
          <SettingsView
            uiTheme={uiTheme}
            onUiThemeChange={(nextTheme) => setUiTheme(nextTheme)}
            appTheme={appTheme}
            onToggleAppTheme={(nextMode) => setAppTheme(nextMode)}
            uiAccentColor={uiAccentColor}
            onUiAccentColorChange={(hex) => setUiAccentColor(hex)}
            globeSensitivity={globeSensitivity}
            onGlobeSensitivityChange={(val) => setGlobeSensitivity(val)}
            playerName={playerName}
            onPlayerNameChange={(name) => setPlayerName(name)}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (Hidden on desktop where top nav bar handles navigation) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden h-16 px-2 border-t border-slate-800 bg-slate-900 flex items-center justify-around shrink-0 z-[120] relative select-none w-full pb-[max(0.25rem,env(safe-area-inset-bottom))]"
      >
        {[
          { id: 'quizzes' as NavTab, label: 'Quizzes', icon: Compass },
          { id: 'languages' as NavTab, label: 'Alphabets', icon: BookOpen },
          { id: 'map' as NavTab, label: 'Globe', icon: Globe2 },
          { id: 'progress' as NavTab, label: 'Progress', icon: BarChart3 },
          { id: 'settings' as NavTab, label: 'Settings', icon: Settings }
        ].map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`flex-1 flex flex-col items-center justify-center min-w-[54px] py-1.5 rounded-lg transition-colors duration-150 ${
                isActive
                  ? 'text-sky-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span className="text-[13px] leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
