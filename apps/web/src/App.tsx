import { compareUpcomingHour } from '../../../packages/core/src/index';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { fetchAirQualityBaseline, type AirBaseline } from './api/baseline';
import {
  ApiClientError,
  createApiClient,
  type SahaaraApiClient,
} from './api/client';
import type {
  Coordinates,
  EnvironmentResponse,
  Language,
  Preferences,
  PreferencesPatch,
  SavedLocationDisplay,
  VoiceResponse,
  VoiceTemplateId,
} from './api/types';
import { AdvisoryCard } from './components/AdvisoryCard';
import { ApnapanStudio } from './components/ApnapanStudio';
import { BottomTabs, type AppTab } from './components/BottomTabs';
import { DemoActiveBanner, DemoPreviewBar } from './components/DemoPreviewBar';
import { EnvironmentDepthCard } from './components/EnvironmentDepthCard';
import { FamilyPanel, type FamilyLink } from './components/FamilyPanel';
import { GroundTruthCheck } from './components/GroundTruthCheck';
import { HeaderBar } from './components/HeaderBar';
import { HistoricalReplayPanel } from './components/HistoricalReplayPanel';
import { HourlyOutlook } from './components/HourlyOutlook';
import { LocationPanel } from './components/LocationPanel';
import { PreferencesPanel } from './components/PreferencesPanel';
import { DashboardSkeleton, ErrorBanner } from './components/StatusFeedback';
import { TechnicalDetailsDrawer } from './components/TechnicalDetailsDrawer';
import { WalkingZone } from './components/WalkingZone';
import { WhereAndWhenCard } from './components/WhereAndWhenCard';
import { buildDemoScenario, type DemoScenarioId } from './data/demoScenarios';
import { suggestSaferDelhiColonies } from './data/delhiColonies';
import { CITY_PRESETS, type CityPreset } from './data/presets';
import { TRANSLATIONS, type Translations } from './i18n/translations';
import {
  buildSpokenGuidanceText,
  deriveElderPrecautions,
  loadApnapanProfile,
  type ApnapanProfile,
} from './utils/apnapanVoice';
import { isSourceFresh, roundCoarseCoordinate } from './utils/format';
import { reverseGeocodeLabel } from './utils/reverseGeocode';
import {
  loadSavedLocationDisplay,
  loadStoredLanguage,
  saveLocationDisplay,
  saveStoredLanguage,
} from './utils/storage';

const DEFAULT_PREFERENCES: Preferences = {
  version: 0,
  language: 'hi',
  location: null,
  timeZone: 'Asia/Kolkata',
  start: '06:00',
  end: '12:00',
  durationMinutes: 30,
  comfort: null,
};

function formatApiError(error: unknown, t: Translations): string {
  if (error instanceof ApiClientError) {
    if (error.status === 503 || error.code === 'FORECAST_UNAVAILABLE') return t.error503Message;
    if (error.status === 429 || error.code === 'RATE_LIMITED') return t.error429Message;
    if (error.status === 0 || error.code === 'NETWORK_ERROR') return t.errorNetworkMessage;
    return error.message || t.errorGenericMessage;
  }
  return t.errorGenericMessage;
}

function findMatchingPreset(coords: Coordinates): CityPreset | undefined {
  return CITY_PRESETS.find(
    preset =>
      Math.abs(preset.lat - coords.lat) < 0.06 && Math.abs(preset.lon - coords.lon) < 0.06,
  );
}

function displayForCoordinates(
  coords: Coordinates,
  source: 'gps' | 'custom',
): SavedLocationDisplay {
  const coarseLat = roundCoarseCoordinate(coords.lat);
  const coarseLon = roundCoarseCoordinate(coords.lon);
  const preset = findMatchingPreset({ lat: coarseLat, lon: coarseLon });
  if (preset && source === 'gps') {
    return {
      labelEn: `Near ${preset.nameEn}`,
      labelHi: `${preset.nameHi} के पास`,
      lat: coarseLat,
      lon: coarseLon,
      source,
    };
  }
  const coordText = `${coarseLat.toFixed(1)}, ${coarseLon.toFixed(1)}`;
  return {
    labelEn: source === 'gps' ? `Current area (${coordText})` : `Custom area (${coordText})`,
    labelHi: source === 'gps' ? `वर्तमान क्षेत्र (${coordText})` : `चुना गया क्षेत्र (${coordText})`,
    lat: coarseLat,
    lon: coarseLon,
    source,
  };
}

export interface AppProps {
  apiClient?: SahaaraApiClient;
  fetchBaseline?: (coords: Coordinates, timeZone: string) => Promise<AirBaseline | null>;
}

export function App({ apiClient: injectedClient, fetchBaseline }: AppProps = {}) {
  const client = useMemo(() => injectedClient ?? createApiClient(), [injectedClient]);
  const familyClient = useMemo(
    () => createApiClient({ baseUrl: client.baseUrl, role: 'family' }),
    [client.baseUrl],
  );
  const [familyLinks, setFamilyLinks] = useState<FamilyLink[]>([]);
  const loadBaselineFn = useMemo(
    () =>
      fetchBaseline ??
      ((coords: Coordinates, timeZone: string) => fetchAirQualityBaseline(coords, timeZone)),
    [fetchBaseline],
  );

  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [language, setLanguage] = useState<Language>(() => loadStoredLanguage() ?? 'hi');
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [selectedLocation, setSelectedLocation] = useState<SavedLocationDisplay | null>(() =>
    loadSavedLocationDisplay(),
  );
  const [pickerOpen, setPickerOpen] = useState(false);

  const [environment, setEnvironment] = useState<EnvironmentResponse | null>(null);
  const [loadingEnv, setLoadingEnv] = useState(false);
  const [envError, setEnvError] = useState<string | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);

  const [voice, setVoice] = useState<VoiceResponse | null>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceFetchError, setVoiceFetchError] = useState<string | null>(null);
  const [baseline, setBaseline] = useState<AirBaseline | null>(null);

  const [prefsOpen, setPrefsOpen] = useState(false);
  const [moreDetailsOpen, setMoreDetailsOpen] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSavedMessage, setPrefsSavedMessage] = useState<string | null>(null);
  const [prefsSaveError, setPrefsSaveError] = useState<string | null>(null);
  const [demoScenario, setDemoScenario] = useState<DemoScenarioId>('live');
  const [apnapanProfile, setApnapanProfile] = useState<ApnapanProfile | null>(() =>
    loadApnapanProfile(),
  );

  const [nowMs, setNowMs] = useState(() => Date.now());

  const envSeqRef = useRef(0);
  const voiceSeqRef = useRef(0);
  const baselineSeqRef = useRef(0);
  const scrollToPrefsRef = useRef(false);
  const prefsRef = useRef(preferences);
  prefsRef.current = preferences;
  const languageRef = useRef(language);
  languageRef.current = language;

  const t = TRANSLATIONS[language];

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const fetchVoice = useCallback(
    async (templateId: VoiceTemplateId, targetLanguage: Language): Promise<VoiceResponse | null> => {
      const seq = ++voiceSeqRef.current;
      setVoiceLoading(true);
      setVoiceFetchError(null);
      try {
        const result = await client.getVoice(templateId, targetLanguage);
        if (seq !== voiceSeqRef.current) return null;
        setVoice(result);
        return result;
      } catch (error) {
        if (seq !== voiceSeqRef.current) return null;
        setVoice(null);
        setVoiceFetchError(formatApiError(error, TRANSLATIONS[targetLanguage]));
        return null;
      } finally {
        if (seq === voiceSeqRef.current) {
          setVoiceLoading(false);
        }
      }
    },
    [client],
  );

  const refreshBaseline = useCallback(
    async (coords: Coordinates, timeZone: string) => {
      const seq = ++baselineSeqRef.current;
      const result = await loadBaselineFn(coords, timeZone).catch(() => null);
      if (seq === baselineSeqRef.current) {
        setBaseline(result);
      }
    },
    [loadBaselineFn],
  );

  const loadEnvironment = useCallback(
    async (coords?: Coordinates | null, forceRefresh = false) => {
      const seq = ++envSeqRef.current;
      setLoadingEnv(true);
      setEnvError(null);
      try {
        const result = await client.getEnvironment(
          coords,
          forceRefresh ? { refresh: true } : undefined,
        );
        if (seq !== envSeqRef.current) return;
        setEnvironment(result);
        setNowMs(Date.now());
        void fetchVoice(result.voiceTemplateId, languageRef.current);
        const baselineCoords = coords ?? prefsRef.current.location;
        if (baselineCoords) {
          void refreshBaseline(baselineCoords, prefsRef.current.timeZone);
        }
      } catch (error) {
        if (seq !== envSeqRef.current) return;
        setEnvError(formatApiError(error, TRANSLATIONS[languageRef.current]));
      } finally {
        if (seq === envSeqRef.current) {
          setLoadingEnv(false);
        }
      }
    },
    [client, fetchVoice, refreshBaseline],
  );

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        const serverPrefs = await client.getPreferences();
        if (!active) return;

        const storedLang = loadStoredLanguage();
        const initialLang = storedLang ?? serverPrefs.language;
        setLanguage(initialLang);
        languageRef.current = initialLang;

        const storedLocation = loadSavedLocationDisplay();
        if (serverPrefs.location) {
          setPreferences(serverPrefs);
          prefsRef.current = serverPrefs;
          if (!storedLocation) {
            const preset = findMatchingPreset(serverPrefs.location);
            const fallbackDisplay: SavedLocationDisplay = preset
              ? {
                  labelEn: preset.nameEn,
                  labelHi: preset.nameHi,
                  lat: preset.lat,
                  lon: preset.lon,
                  source: 'preset',
                }
              : displayForCoordinates(serverPrefs.location, 'custom');
            setSelectedLocation(fallbackDisplay);
            saveLocationDisplay(fallbackDisplay);
          }
          await loadEnvironment();
        } else if (storedLocation) {
          const updated = await client.updatePreferences(
            {
              language: initialLang,
              location: { lat: storedLocation.lat, lon: storedLocation.lon },
            },
            serverPrefs.version,
          );
          if (!active) return;
          setPreferences(updated);
          prefsRef.current = updated;
          await loadEnvironment();
        } else {
          setPreferences(serverPrefs);
          prefsRef.current = serverPrefs;
        }

        // Automatically sync live GPS on open when permission is already granted and location uses GPS/unset.
        if (
          active &&
          (!storedLocation || storedLocation.source === 'gps') &&
          typeof navigator !== 'undefined' &&
          navigator.geolocation &&
          navigator.permissions?.query
        ) {
          void navigator.permissions
            .query({ name: 'geolocation' })
            .then(status => {
              if (!active || status.state !== 'granted') return;
              navigator.geolocation.getCurrentPosition(
                pos => {
                  if (!active) return;
                  handleSelectCoordinates(
                    {
                      lat: roundCoarseCoordinate(pos.coords.latitude),
                      lon: roundCoarseCoordinate(pos.coords.longitude),
                    },
                    'gps',
                  );
                },
                () => undefined,
                { enableHighAccuracy: false, timeout: 8_000, maximumAge: 120_000 },
              );
            })
            .catch(() => undefined);
        }
      } catch (error) {
        if (!active) return;
        if (loadSavedLocationDisplay()) {
          setEnvError(formatApiError(error, TRANSLATIONS[languageRef.current]));
        }
      } finally {
        if (active) {
          setBootstrapping(false);
        }
      }
    }

    void bootstrap();
    return () => {
      active = false;
    };
  }, [client, loadEnvironment]);

  async function applyLocation(display: SavedLocationDisplay, nextTimeZone?: string) {
    setDemoScenario('live');
    setSelectedLocation(display);
    saveLocationDisplay(display);
    setPickerOpen(false);
    setEnvError(null);
    setEnvironment(null);
    setBaseline(null);
    setLoadingEnv(true);
    setVoice(null);

    try {
      const currentPrefs = prefsRef.current;
      const patch: PreferencesPatch = {
        location: { lat: display.lat, lon: display.lon },
        language: languageRef.current,
      };
      if (nextTimeZone && currentPrefs.version === 0) {
        patch.timeZone = nextTimeZone;
      }
      const updated = await client.updatePreferences(patch, currentPrefs.version);
      setPreferences(updated);
      prefsRef.current = updated;
      await loadEnvironment();
    } catch (error) {
      setLoadingEnv(false);
      setEnvError(formatApiError(error, TRANSLATIONS[languageRef.current]));
    }
  }

  function handleSelectPreset(preset: CityPreset) {
    void applyLocation(
      {
        labelEn: preset.nameEn,
        labelHi: preset.nameHi,
        lat: preset.lat,
        lon: preset.lon,
        source: 'preset',
      },
      preset.timeZone,
    );
  }

  function handleSelectCoordinates(coords: Coordinates, source: 'gps' | 'custom') {
    const display = displayForCoordinates(coords, source);
    void applyLocation(display);
    if (source === 'gps') {
      void reverseGeocodeLabel(coords, languageRef.current).then(place => {
        if (!place) return;
        setSelectedLocation(prev => {
          if (!prev || prev.source !== 'gps' || prev.lat !== display.lat || prev.lon !== display.lon) {
            return prev;
          }
          const updated: SavedLocationDisplay = {
            ...prev,
            labelEn: place,
            labelHi: place,
          };
          saveLocationDisplay(updated);
          return updated;
        });
      });
    }
  }

  async function handleLanguageChange(nextLanguage: Language) {
    if (nextLanguage === language) return;
    setLanguage(nextLanguage);
    languageRef.current = nextLanguage;
    saveStoredLanguage(nextLanguage);
    setPrefsSavedMessage(null);

    if (environment?.voiceTemplateId) {
      void fetchVoice(environment.voiceTemplateId, nextLanguage);
    }

    try {
      const updated = await client.updatePreferences(
        { language: nextLanguage },
        prefsRef.current.version,
      );
      setPreferences(updated);
      prefsRef.current = updated;
    } catch {
      // Keep UI language switched locally even if preference sync fails transiently
    }
  }

  async function handleSavePreferences(patch: PreferencesPatch) {
    setSavingPrefs(true);
    setPrefsSaveError(null);
    setPrefsSavedMessage(null);
    try {
      const updated = await client.updatePreferences(patch, prefsRef.current.version);
      setPreferences(updated);
      prefsRef.current = updated;
      setPrefsSavedMessage(TRANSLATIONS[languageRef.current].prefSavedNote);
      if (selectedLocation) {
        await loadEnvironment();
      }
    } catch (error) {
      setPrefsSaveError(formatApiError(error, TRANSLATIONS[languageRef.current]));
    } finally {
      setSavingPrefs(false);
    }
  }

  function handleRefresh() {
    setDemoScenario('live');
    if (!selectedLocation) return;
    void loadEnvironment(undefined, true);
  }

  useEffect(() => {
    if (demoScenario !== 'live' || !selectedLocation) return;
    const interval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void loadEnvironment(undefined, false);
      }
    }, 120_000);
    return () => window.clearInterval(interval);
  }, [demoScenario, selectedLocation, loadEnvironment]);

  useEffect(() => {
    if (activeTab === 'settings' && prefsOpen && scrollToPrefsRef.current) {
      scrollToPrefsRef.current = false;
      document.getElementById('walk-preferences-section')?.scrollIntoView?.({ behavior: 'smooth' });
    }
  }, [activeTab, prefsOpen]);

  function handleOpenPreferencesFromWindow() {
    scrollToPrefsRef.current = true;
    setActiveTab('settings');
    setPrefsOpen(true);
  }

  function handleSelectColony(coords: Coordinates, labelEn: string, labelHi: string) {
    void applyLocation(
      {
        labelEn,
        labelHi,
        lat: roundCoarseCoordinate(coords.lat),
        lon: roundCoarseCoordinate(coords.lon),
        source: 'preset',
      },
      'Asia/Kolkata',
    );
  }

  const demoBundle = useMemo(
    () => (demoScenario === 'live' ? null : buildDemoScenario(demoScenario, language, nowMs)),
    [demoScenario, language, nowMs],
  );
  const displayedEnv = demoBundle ? demoBundle.environment : environment;
  const displayedVoice = demoBundle ? demoBundle.voice : voice;
  const displayedBaseline = demoBundle ? demoBundle.baseline : baseline;
  const displayedNowMs = demoBundle ? demoBundle.demoNowMs : nowMs;

  const weatherFresh = displayedEnv
    ? isSourceFresh(displayedEnv.snapshot.weatherFetchedAt, displayedNowMs, displayedEnv.snapshot.mode)
    : false;
  const airFresh = displayedEnv
    ? isSourceFresh(displayedEnv.snapshot.airFetchedAt, displayedNowMs, displayedEnv.snapshot.mode)
    : false;

  const weatherStale = Boolean(
    displayedEnv &&
      displayedEnv.snapshot.weatherFetchedAt !== null &&
      !isSourceFresh(displayedEnv.snapshot.weatherFetchedAt, displayedNowMs, displayedEnv.snapshot.mode),
  );
  const airStale = Boolean(
    displayedEnv &&
      displayedEnv.snapshot.airFetchedAt !== null &&
      !isSourceFresh(displayedEnv.snapshot.airFetchedAt, displayedNowMs, displayedEnv.snapshot.mode),
  );
  const partialSource = Boolean(
    displayedEnv &&
      (displayedEnv.snapshot.weatherFetchedAt === null) !==
        (displayedEnv.snapshot.airFetchedAt === null),
  );

  const colonySuggestions = useMemo(
    () =>
      suggestSaferDelhiColonies(
        selectedLocation ? { lat: selectedLocation.lat, lon: selectedLocation.lon } : null,
        language,
        3,
      ),
    [selectedLocation, language],
  );

  const precautions = useMemo(
    () =>
      displayedEnv
        ? deriveElderPrecautions(displayedEnv, weatherFresh, airFresh, colonySuggestions, language)
        : [],
    [displayedEnv, weatherFresh, airFresh, colonySuggestions, language],
  );

  const spokenCommandText = useMemo(
    () =>
      displayedVoice?.text
        ? buildSpokenGuidanceText(displayedVoice.text, apnapanProfile, precautions, language)
        : null,
    [displayedVoice?.text, apnapanProfile, precautions, language],
  );

  const comparison = useMemo(() => {
    if (!displayedEnv) return null;
    return displayedEnv.relativeForecast === undefined
      ? compareUpcomingHour(
          displayedEnv.snapshot,
          displayedEnv.current,
          displayedNowMs,
          preferences.comfort,
        )
      : displayedEnv.relativeForecast;
  }, [displayedEnv, displayedNowMs, preferences.comfort]);

  const moreDetailsLabel =
    language === 'hi'
      ? moreDetailsOpen
        ? 'अतिरिक्त मौसम डेटा छुपाएं'
        : 'अधिक मौसम डेटा व घंटेवार अनुमान देखें'
      : moreDetailsOpen
        ? 'Hide detailed weather data & sources'
        : 'More weather details & hourly view';

  return (
    <div className="min-h-dvh bg-canvas pb-24 text-ink md:pb-10">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-brand focus:px-4 focus:py-3 focus:text-base focus:font-bold focus:text-white"
      >
        {t.skipToContent}
      </a>

      <HeaderBar language={language} t={t} onLanguageChange={handleLanguageChange} />

      <BottomTabs activeTab={activeTab} t={t} onSelectTab={setActiveTab} />

      <main id="main-content" className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6 lg:px-8">
        {activeTab === 'today' ? (
          <>
            <LocationPanel
              language={language}
              t={t}
              selectedLocation={selectedLocation}
              pickerOpen={pickerOpen}
              isLoadingEnvironment={loadingEnv || bootstrapping}
              onTogglePicker={() => setPickerOpen(open => !open)}
              onSelectPreset={handleSelectPreset}
              onSelectCoordinates={handleSelectCoordinates}
              onRefresh={handleRefresh}
            />

            {envError && demoScenario === 'live' ? (
              <ErrorBanner message={envError} t={t} onRetry={handleRefresh} />
            ) : null}

            {(bootstrapping || (loadingEnv && !environment)) &&
            selectedLocation &&
            !envError &&
            demoScenario === 'live' ? (
              <DashboardSkeleton message={t.loadingEnvironment} />
            ) : null}

            {displayedEnv ? (
              <>
                {demoScenario !== 'live' ? (
                  <DemoActiveBanner
                    t={t}
                    onExit={() => {
                      setDemoScenario('live');
                      setNowMs(Date.now());
                    }}
                  />
                ) : null}

                {weatherStale || airStale ? (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-xl border border-caution-border bg-caution-bg px-4 py-3 text-base font-medium text-caution-ink"
                  >
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>{t.staleWarningBanner}</span>
                  </div>
                ) : null}

                {partialSource ? (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-xl border border-uncertain-border bg-uncertain-bg px-4 py-3 text-base font-medium text-uncertain-ink"
                  >
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>{t.partialSourceBanner}</span>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
                  <div className="lg:col-span-7">
                    <AdvisoryCard
                      advisory={displayedEnv.advisory}
                      current={displayedEnv.current}
                      weatherFresh={weatherFresh}
                      airFresh={airFresh}
                      timeZone={preferences.timeZone}
                      precautions={precautions}
                      spokenCommandText={spokenCommandText}
                      apnapan={apnapanProfile}
                      onOpenApnapan={() => setActiveTab('family')}
                      client={client}
                      language={language}
                      t={t}
                      voice={displayedVoice}
                      voiceLoading={demoScenario === 'live' ? voiceLoading : false}
                      voiceFetchError={demoScenario === 'live' ? voiceFetchError : null}
                      onRefreshVoice={() => fetchVoice(displayedEnv.voiceTemplateId, language)}
                    />
                  </div>

                  <div className="lg:col-span-5">
                    <WhereAndWhenCard
                      windowResult={displayedEnv.window}
                      advisoryStatus={displayedEnv.advisory.status}
                      comparison={comparison}
                      colonies={colonySuggestions}
                      selectedCoords={selectedLocation}
                      visibilityM={displayedEnv.current?.visibilityM}
                      weatherFresh={weatherFresh}
                      timeZone={preferences.timeZone}
                      durationMinutes={preferences.durationMinutes}
                      language={language}
                      t={t}
                      onSelectColony={handleSelectColony}
                      onOpenPreferences={handleOpenPreferencesFromWindow}
                    />
                  </div>
                </div>

                <section className="rounded-2xl border border-border bg-surface p-4 lg:p-5">
                  <button
                    type="button"
                    aria-expanded={moreDetailsOpen}
                    onClick={() => setMoreDetailsOpen(open => !open)}
                    className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-2 text-left text-base font-bold text-ink hover:bg-surface-subtle"
                  >
                    <span>{moreDetailsLabel}</span>
                    {moreDetailsOpen ? (
                      <ChevronUp className="h-5 w-5 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-5 w-5 shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  {moreDetailsOpen ? (
                    <div className="mt-4 grid grid-cols-1 gap-4 border-t border-border pt-4 lg:grid-cols-2 lg:items-start">
                      <EnvironmentDepthCard
                        current={displayedEnv.current}
                        baseline={displayedBaseline}
                        comfort={preferences.comfort}
                        weatherFresh={weatherFresh}
                        airFresh={airFresh}
                        language={language}
                        t={t}
                      />

                      <HourlyOutlook
                        hours={displayedEnv.snapshot.hours}
                        validAt={displayedEnv.advisory.validAt}
                        windowResult={displayedEnv.window}
                        comfort={preferences.comfort}
                        weatherFresh={weatherFresh}
                        airFresh={airFresh}
                        timeZone={preferences.timeZone}
                        language={language}
                        t={t}
                      />

                      <GroundTruthCheck timeZone={preferences.timeZone} language={language} t={t} />

                      <TechnicalDetailsDrawer
                        snapshot={displayedEnv.snapshot}
                        current={displayedEnv.current}
                        advisory={displayedEnv.advisory}
                        baseline={displayedBaseline}
                        timeZone={preferences.timeZone}
                        language={language}
                        t={t}
                        nowMs={displayedNowMs}
                      />
                    </div>
                  ) : null}
                </section>
              </>
            ) : null}
          </>
        ) : null}

        {activeTab === 'walk' ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7">
              <WalkingZone
                language={language}
                client={client}
                familyLinks={familyLinks}
                current={displayedEnv?.current ?? null}
                weatherFresh={weatherFresh}
                apnapan={apnapanProfile}
              />
            </div>
            <div className="lg:col-span-5">
              <HistoricalReplayPanel client={client} language={language} />
            </div>
          </div>
        ) : null}

        {activeTab === 'family' ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7">
              <ApnapanStudio
                language={language}
                client={client}
                mode="onboarding"
                onOpenSettings={() => setActiveTab('settings')}
                onProfileChange={setApnapanProfile}
              />
            </div>
            <div className="lg:col-span-5">
              <FamilyPanel
                language={language}
                adult={client}
                family={familyClient}
                onAdultLinks={setFamilyLinks}
              />
            </div>
          </div>
        ) : null}

        {activeTab === 'settings' ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7">
              <ApnapanStudio
                language={language}
                client={client}
                mode="settings"
                onProfileChange={setApnapanProfile}
              />
            </div>

            <div className="space-y-5 lg:col-span-5">
              <DemoPreviewBar
                scenario={demoScenario}
                t={t}
                onChange={next => {
                  setDemoScenario(next);
                  setNowMs(Date.now());
                  setActiveTab('today');
                }}
              />

              {selectedLocation ? (
                <PreferencesPanel
                  preferences={preferences}
                  t={t}
                  open={prefsOpen}
                  saving={savingPrefs}
                  savedMessage={prefsSavedMessage}
                  saveError={prefsSaveError}
                  onToggleOpen={() => {
                    setPrefsOpen(open => !open);
                    setPrefsSavedMessage(null);
                    setPrefsSaveError(null);
                  }}
                  onSave={handleSavePreferences}
                />
              ) : null}
            </div>
          </div>
        ) : null}
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-6 pt-3 text-center text-sm text-ink-muted sm:px-6 lg:px-8">
        <p>{t.footerScopeNote}</p>
      </footer>
    </div>
  );
}

export default App;
