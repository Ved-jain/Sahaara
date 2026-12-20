import { useEffect, useState, type FormEvent } from 'react';
import { LocateFixed, MapPin, RefreshCw, X } from 'lucide-react';
import type { Coordinates, Language, SavedLocationDisplay } from '../api/types';
import { DELHI_COLONY_SPOTS } from '../data/delhiColonies';
import { CITY_PRESETS, type CityPreset } from '../data/presets';
import type { Translations } from '../i18n/translations';
import { roundCoarseCoordinate } from '../utils/format';

interface LocationPanelProps {
  language: Language;
  t: Translations;
  selectedLocation: SavedLocationDisplay | null;
  pickerOpen: boolean;
  isLoadingEnvironment: boolean;
  onTogglePicker: () => void;
  onSelectPreset: (preset: CityPreset) => void;
  onSelectCoordinates: (coords: Coordinates, source: 'gps' | 'custom') => void;
  onRefresh: () => void;
}

export function LocationPanel({
  language,
  t,
  selectedLocation,
  pickerOpen,
  isLoadingEnvironment,
  onTogglePicker,
  onSelectPreset,
  onSelectCoordinates,
  onRefresh,
}: LocationPanelProps) {
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [latInput, setLatInput] = useState(
    selectedLocation ? String(selectedLocation.lat) : '',
  );
  const [lonInput, setLonInput] = useState(
    selectedLocation ? String(selectedLocation.lon) : '',
  );
  const [customError, setCustomError] = useState<string | null>(null);

  useEffect(() => {
    setLatInput(selectedLocation ? String(selectedLocation.lat) : '');
    setLonInput(selectedLocation ? String(selectedLocation.lon) : '');
  }, [selectedLocation?.lat, selectedLocation?.lon]);

  const displayName = selectedLocation
    ? language === 'hi'
      ? selectedLocation.labelHi
      : selectedLocation.labelEn
    : null;

  function handleGpsLookup() {
    setGpsError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError(t.gpsUnsupportedError);
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      position => {
        setLocatingGps(false);
        onSelectCoordinates(
          {
            lat: roundCoarseCoordinate(position.coords.latitude),
            lon: roundCoarseCoordinate(position.coords.longitude),
          },
          'gps',
        );
      },
      error => {
        setLocatingGps(false);
        if (error.code === error.PERMISSION_DENIED) {
          setGpsError(t.gpsPermissionError);
        } else {
          setGpsError(t.gpsUnavailableError);
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 10_000,
        maximumAge: 300_000,
      },
    );
  }

  function handleCustomSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCustomError(null);
    const lat = Number(latInput.trim());
    const lon = Number(lonInput.trim());
    if (
      !latInput.trim() ||
      !lonInput.trim() ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      setCustomError(t.invalidCoordinatesError);
      return;
    }
    onSelectCoordinates({ lat, lon }, 'custom');
  }

  const showSelectionUi = !selectedLocation || pickerOpen;

  return (
    <section aria-label={t.locationSectionLabel} className="space-y-3">
      {selectedLocation ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"
              aria-hidden="true"
            >
              <MapPin className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <p className="min-w-0 break-words text-lg font-bold leading-snug text-ink">
              {displayName}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoadingEnvironment}
              aria-busy={isLoadingEnvironment}
              className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 text-base font-semibold text-ink transition-colors hover:bg-surface-subtle disabled:opacity-60"
            >
              <RefreshCw
                className={`h-5 w-5 ${isLoadingEnvironment ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isLoadingEnvironment ? t.refreshingData : t.refreshData}</span>
            </button>

            <button
              type="button"
              aria-expanded={pickerOpen}
              onClick={onTogglePicker}
              className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-brand-soft px-3.5 text-base font-semibold text-brand transition-colors hover:bg-[#E5E5E5]"
            >
              {pickerOpen ? (
                <>
                  <X className="h-5 w-5" aria-hidden="true" />
                  <span>{t.closeLocationPicker}</span>
                </>
              ) : (
                <span>{t.changeLocation}</span>
              )}
            </button>
          </div>
        </div>
      ) : null}

      {showSelectionUi ? (
        <div className="rounded-2xl border border-border bg-surface p-5">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold text-ink">{t.chooseLocationTitle}</h2>
            <p className="text-base text-ink-muted">{t.chooseLocationIntro}</p>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={handleGpsLookup}
              disabled={locatingGps}
              aria-busy={locatingGps}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-brand px-6 py-3 text-lg font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-70 sm:w-auto"
            >
              <LocateFixed className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{locatingGps ? t.locatingGps : t.useCurrentLocation}</span>
            </button>

            {gpsError ? (
              <p
                role="alert"
                className="mt-2.5 rounded-xl border border-consider-border bg-consider-bg px-3.5 py-2.5 text-base font-medium text-consider-ink"
              >
                {gpsError}
              </p>
            ) : null}
          </div>

          <div className="mt-5">
            <h3 className="text-base font-bold text-ink">{t.popularCitiesHeading}</h3>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {CITY_PRESETS.map(preset => {
                const isSelected =
                  selectedLocation?.source === 'preset' &&
                  Math.abs(selectedLocation.lat - preset.lat) < 0.05 &&
                  Math.abs(selectedLocation.lon - preset.lon) < 0.05;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectPreset(preset)}
                    className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-4 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-border bg-canvas text-ink hover:bg-surface-subtle'
                    }`}
                  >
                    <span className="text-base font-bold leading-snug">
                      {language === 'hi' ? preset.nameHi : preset.nameEn}
                    </span>
                    <span className="text-sm text-ink-muted">
                      {language === 'hi' ? preset.regionHi : preset.regionEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5">
            <h3 className="text-base font-bold text-ink">
              {language === 'hi' ? 'दिल्ली की कॉलोनियाँ व पार्क' : 'Delhi colonies & parks'}
            </h3>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {DELHI_COLONY_SPOTS.map(spot => (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() =>
                    onSelectPreset({
                      id: `colony-${spot.id}`,
                      nameEn: spot.nameEn,
                      nameHi: spot.nameHi,
                      regionEn: 'Delhi NCR',
                      regionHi: 'दिल्ली एनसीआर',
                      lat: spot.lat,
                      lon: spot.lon,
                      timeZone: 'Asia/Kolkata',
                    })
                  }
                  className="min-h-11 rounded-full border border-border bg-surface-subtle px-3.5 py-1.5 text-sm font-semibold text-ink hover:bg-brand-soft"
                >
                  {language === 'hi' ? spot.nameHi : spot.nameEn}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 border-t border-border pt-4">
            <button
              type="button"
              aria-expanded={showCustomForm}
              onClick={() => setShowCustomForm(open => !open)}
              className="inline-flex min-h-12 items-center text-base font-semibold text-brand underline underline-offset-4"
            >
              {t.customCoordinatesHeading}
            </button>

            {showCustomForm ? (
              <form onSubmit={handleCustomSubmit} noValidate className="mt-3 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="custom-lat"
                      className="mb-1.5 block text-base font-semibold text-ink"
                    >
                      {t.latitudeLabel}
                    </label>
                    <input
                      id="custom-lat"
                      name="latitude"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="28.6…"
                      value={latInput}
                      onChange={event => setLatInput(event.target.value)}
                      className="min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base text-ink"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="custom-lon"
                      className="mb-1.5 block text-base font-semibold text-ink"
                    >
                      {t.longitudeLabel}
                    </label>
                    <input
                      id="custom-lon"
                      name="longitude"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="77.2…"
                      value={lonInput}
                      onChange={event => setLonInput(event.target.value)}
                      className="min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base text-ink"
                    />
                  </div>
                </div>

                {customError ? (
                  <p
                    role="alert"
                    className="rounded-xl border border-consider-border bg-consider-bg px-3.5 py-2.5 text-base font-medium text-consider-ink"
                  >
                    {customError}
                  </p>
                ) : null}

                <button
                  type="submit"
                  className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-brand bg-brand-soft px-4 text-base font-bold text-brand hover:bg-[#CFE6DD]"
                >
                  {t.applyCoordinates}
                </button>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
