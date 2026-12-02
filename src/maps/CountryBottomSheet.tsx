import React, { useEffect, useState } from 'react';
import {
  X,
  Layers,
  Users,
  MapPin,
  Globe,
  Compass,
  Phone,
  Flag,
  Sparkles,
  Building2,
  Navigation,
  Coins,
  ChevronRight
} from 'lucide-react';
import { CountryInfo } from '../data/countriesData';
import { CountryFlag } from '../components/CountryFlag';
import { SubdivisionQuizOption, getCountrySubdivisions } from '../data/countrySubdivisionCatalog';
import { getCitiesByScopeAndTier } from '../data/citiesDatabase';
import { db, QuizAttempt } from '../database/db';
import { computeOfficialCountryMasteryPct } from './WorldGlobeView';

const LEFT_DRIVING_COUNTRIES = new Set([
  'GB', 'IE', 'CY', 'MT', 'JP', 'IN', 'ID', 'TH', 'MY', 'SG', 'BN', 'TL', 'BD', 'PK', 'LK', 'NP', 'BT', 'MV',
  'HK', 'MO', 'AU', 'NZ', 'PG', 'FJ', 'SB', 'VU', 'WS', 'TO', 'TV', 'NR', 'KI', 'ZA', 'KE', 'TZ', 'UG', 'ZW',
  'ZM', 'BW', 'NA', 'MW', 'MZ', 'LS', 'SZ', 'MU', 'SC', 'JM', 'BS', 'BB', 'TT', 'LC', 'VC', 'GD', 'AG', 'DM',
  'KN', 'GY', 'SR'
]);

interface CountryBottomSheetProps {
  country: CountryInfo;
  onClose: () => void;
  onStartSubdivisionQuiz: (country: CountryInfo, option: SubdivisionQuizOption) => void;
  masteryPercentage?: number;
}

export const CountryBottomSheet: React.FC<CountryBottomSheetProps> = ({
  country,
  onClose,
  onStartSubdivisionQuiz,
  masteryPercentage = 0
}) => {
  const [countryAttempts, setCountryAttempts] = useState<QuizAttempt[]>([]);
  const [computedMastery, setComputedMastery] = useState<number>(masteryPercentage);

  useEffect(() => {
    let cancelled = false;
    const cCode = country.id.toUpperCase();
    db.quizAttempts
      .where('countryCode')
      .equals(cCode)
      .toArray()
      .then((attempts) => {
        if (cancelled) return;
        setCountryAttempts(attempts);
        setComputedMastery(computeOfficialCountryMasteryPct(country, attempts));
      })
      .catch(() => {
        if (!cancelled) setComputedMastery(masteryPercentage);
      });
    return () => {
      cancelled = true;
    };
  }, [country, masteryPercentage]);

  const subdivisionQuizzes = getCountrySubdivisions(country);
  const countryCities = getCitiesByScopeAndTier({ type: 'country', value: country.id }, 'hard');

  const isLeftDrive = LEFT_DRIVING_COUNTRIES.has(country.id.toUpperCase());
  const rawCurrency = country.currencies?.[0] || 'USD';
  const currencyCodeMatch = rawCurrency.match(/\(([A-Z]{3})\)/);
  const currencyCode = currencyCodeMatch ? currencyCodeMatch[1] : rawCurrency.slice(0, 12);

  // Inject Country Cities Quiz option and sort strictly: Subdivisions -> Area Codes -> Cities -> Others
  const citiesQuizOption: SubdivisionQuizOption | null =
    countryCities.length >= 1
      ? {
          id: `${country.id.toLowerCase()}-cities`,
          title: 'Cities',
          description: `Pinpoint ${countryCities.length} cities and towns in ${country.name} on the 3D globe.`,
          category: 'cities',
          geojsonFile: country.subdivisionFile || `/maps/subdivisions/${country.iso3?.toLowerCase() || 'bel'}_adm1.geojson`,
          levelKey: 'CITY_PIN',
          targetCount: countryCities.length,
          badge: 'Cities',
          color: 'amber'
        }
      : null;

  const getCategoryRank = (q: SubdivisionQuizOption): number => {
    if (q.levelKey === 'CITY_PIN' || q.category === 'cities') return 3;
    if (q.category === 'areacodes') return 2;
    if (q.category === 'extra' || q.category === 'flags') return 4;
    return 1;
  };

  const allQuizzes = (citiesQuizOption ? [...subdivisionQuizzes, citiesQuizOption] : [...subdivisionQuizzes]).sort(
    (a, b) => getCategoryRank(a) - getCategoryRank(b)
  );

  const getBestAccuracyForQuiz = (qOpt: SubdivisionQuizOption): number | null => {
    const cCode = country.id.toUpperCase();
    const valid = countryAttempts.filter((a) => {
      if (a.isPartialRun) return false;
      const qIdLower = (a.quizId || '').toLowerCase();
      if (qIdLower.includes('-practice') || qIdLower.includes('-lvl1') || qIdLower.includes('-lvl2')) return false;
      return a.countryCode?.toUpperCase() === cCode;
    });
    if (valid.length === 0) return null;

    const candidateIds = new Set<string>([qOpt.id.toLowerCase()]);
    const candidateTitles = new Set<string>([
      qOpt.title.toLowerCase(),
      `${country.name} — ${qOpt.title}`.toLowerCase()
    ]);

    const matching = valid.filter((att) => {
      const aId = (att.quizId || '').toLowerCase();
      const aTitle = (att.quizTitle || '').toLowerCase();
      if (qOpt.category === 'areacodes' && qOpt.targetCount > 15 && att.maxScore <= 10) return false;
      if (candidateIds.has(aId) || candidateTitles.has(aTitle)) return true;
      if (qOpt.category === 'adm1') {
        return (
          aId.startsWith(`${cCode.toLowerCase()}-adm1`) ||
          aId.startsWith(`${cCode.toLowerCase()}-subdivisions`) ||
          aId.includes('provinces') ||
          aId.includes('subdivision') ||
          aTitle.includes('subdivision') ||
          aTitle.includes('level 1:')
        );
      }
      if (qOpt.category === 'areacodes') {
        return (
          aId.includes('areacode') ||
          aTitle.includes('area code') ||
          Boolean(att.category?.toLowerCase().includes('area'))
        );
      }
      if (qOpt.category === 'cities' || qOpt.levelKey === 'CITY_PIN') {
        return (
          aId.includes('-cities') ||
          aTitle.includes('cities') ||
          att.category?.toLowerCase() === 'cities'
        );
      }
      return false;
    });

    if (matching.length === 0) return null;
    return matching.reduce((max, cur) => {
      const trueAcc =
        cur.maxScore > 0
          ? Math.max(0, Math.min(100, Math.round((Math.min(cur.score, cur.maxScore) / cur.maxScore) * 100)))
          : Math.max(0, Math.min(100, cur.accuracy || 0));
      return Math.max(max, trueAcc);
    }, 0);
  };

  const clampedMastery = Math.max(0, Math.min(100, Math.round(computedMastery)));
  const coreQuizCount = allQuizzes.filter((q) => q.category !== 'adm2' && q.category !== 'adm3').length;

  return (
    <div className="fixed inset-x-0 bottom-16 md:bottom-auto md:top-16 md:right-4 md:left-auto md:w-[440px] z-40 bg-slate-900/95 backdrop-blur-xl border border-slate-800 rounded-t-2xl md:rounded-xl overflow-hidden max-h-[80dvh] md:max-h-[calc(100dvh-5rem)] flex flex-col text-slate-100">
      {/* Mobile Drag Handle */}
      <div className="md:hidden pt-2.5 pb-1 flex justify-center">
        <div className="w-10 h-1 bg-slate-700 rounded-full" />
      </div>

      {/* Header with National Flag & Country Identity */}
      <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <CountryFlag countryCode={country.id} size="lg" className="border border-slate-700 shrink-0" />
          <div className="min-w-0">
            <h2 className="atlas-heading text-slate-100 truncate">
              {country.name}{' '}
              <span className="text-[13px] font-medium text-slate-400 tabular-nums">
                {country.id}
              </span>
            </h2>
            {country.nativeName && country.nativeName !== country.name && (
              <p className="atlas-sm text-slate-400 truncate mt-0.5">{country.nativeName}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors duration-150 shrink-0 cursor-pointer"
          aria-label="Close country overview"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Country Details */}
      <div className="overflow-y-auto divide-y divide-slate-800">
        {/* Clean Key-Value Grid (No nested card boxes) */}
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 px-5 py-4">
          <div className="min-w-0">
            <dt className="atlas-sm text-slate-400 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Capital</span>
            </dt>
            <dd className="atlas-body font-semibold text-slate-100 truncate mt-0.5">
              {country.capital}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="atlas-sm text-slate-400 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Continent</span>
            </dt>
            <dd className="atlas-body font-semibold text-slate-100 truncate mt-0.5">
              {country.continent}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="atlas-sm text-slate-400 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Population</span>
            </dt>
            <dd className="atlas-body font-semibold text-slate-100 tabular-nums mt-0.5">
              {(country.population / 1_000_000).toFixed(1)}M
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="atlas-sm text-slate-400 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Area</span>
            </dt>
            <dd className="atlas-body font-semibold text-slate-100 tabular-nums truncate mt-0.5">
              {country.areaKm2.toLocaleString()} km²
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="atlas-sm text-slate-400 flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Driving side</span>
            </dt>
            <dd className="atlas-body font-semibold text-slate-100 truncate mt-0.5">
              {isLeftDrive ? 'Left' : 'Right'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="atlas-sm text-slate-400 flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Currency</span>
            </dt>
            <dd className="atlas-body font-semibold text-slate-100 tabular-nums truncate mt-0.5">
              {currencyCode}
            </dd>
          </div>
        </dl>

        {/* Mastery Progress Bar */}
        <div className="px-5 py-3.5">
          <div className="flex items-center justify-between atlas-sm mb-2">
            <span className="font-medium text-slate-300">
              Country mastery ({coreQuizCount} core quizzes)
            </span>
            <span className="font-semibold text-sky-400 tabular-nums">{clampedMastery}%</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-sky-400 rounded-full transition-[width] duration-300"
              style={{ width: `${clampedMastery}%` }}
            />
          </div>
        </div>

        {/* Regional Quizzes List */}
        <div className="px-5 py-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="atlas-heading text-slate-100">
              Quizzes in {country.name}
            </h3>
            <span className="atlas-sm text-slate-400 tabular-nums">
              {allQuizzes.length} available
            </span>
          </div>

          <div className="divide-y divide-slate-800/80">
            {allQuizzes.map((quizOpt) => {
              const isAreaCode = quizOpt.category === 'areacodes';
              const isFlag = quizOpt.category === 'flags';
              const isCity = quizOpt.levelKey === 'CITY_PIN';
              const isExtra = quizOpt.category === 'extra' && !isCity;
              const bestPct = getBestAccuracyForQuiz(quizOpt);

              return (
                <button
                  key={quizOpt.id}
                  type="button"
                  onClick={() => onStartSubdivisionQuiz(country, quizOpt)}
                  className="w-full flex items-center justify-between py-3 px-2 -mx-2 rounded-lg hover:bg-slate-800/60 text-left transition-colors duration-150 group cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0 pr-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-800/80 flex items-center justify-center shrink-0 text-sky-400">
                      {isCity ? (
                        <Building2 className="w-4 h-4 text-amber-400" />
                      ) : isAreaCode ? (
                        <Phone className="w-4 h-4 text-emerald-400" />
                      ) : isFlag ? (
                        <Flag className="w-4 h-4 text-amber-400" />
                      ) : isExtra ? (
                        <Sparkles className="w-4 h-4 text-sky-400" />
                      ) : (
                        <Layers className="w-4 h-4 text-sky-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="atlas-body font-semibold text-slate-100 group-hover:text-sky-400 transition-colors duration-150 truncate">
                        {quizOpt.title}
                      </p>
                      <p className="atlas-sm text-slate-400 truncate">
                        {quizOpt.badge} · {quizOpt.targetCount} questions
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {bestPct !== null && (
                      <span
                        className={`atlas-sm font-semibold tabular-nums ${
                          bestPct === 100 ? 'text-emerald-400' : 'text-sky-400'
                        }`}
                      >
                        {bestPct}%
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-slate-200 transition-colors duration-150" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Geographic Notes */}
        {country.facts && country.facts.length > 0 && (
          <div className="px-5 py-4 space-y-2.5">
            <h3 className="atlas-heading text-slate-100">Geographic notes</h3>
            <ul className="space-y-2 atlas-body text-slate-300 max-w-[65ch]">
              {country.facts.map((fact, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-semibold mt-0.5 shrink-0">·</span>
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
