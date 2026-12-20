import { Clock3, Home, MapPin, SlidersHorizontal } from 'lucide-react';
import type { RelativeForecast } from '../../../../packages/core/src/index';
import type { AdvisoryStatus, Coordinates, Language, WindowResult } from '../api/types';
import type { ColonySuggestion } from '../data/delhiColonies';
import type { Translations } from '../i18n/translations';
import { formatTimeInZone, formatVisibility, roundCoarseCoordinate } from '../utils/format';

interface WhereAndWhenCardProps {
  windowResult: WindowResult;
  advisoryStatus: AdvisoryStatus;
  comparison: RelativeForecast | null;
  colonies: ColonySuggestion[];
  selectedCoords?: Coordinates | null;
  visibilityM: number | null | undefined;
  weatherFresh: boolean;
  timeZone: string;
  durationMinutes: number;
  language: Language;
  t: Translations;
  onSelectColony: (coords: Coordinates, labelEn: string, labelHi: string) => void;
  onOpenPreferences: () => void;
}

export function WhereAndWhenCard({
  windowResult,
  advisoryStatus,
  comparison,
  colonies,
  selectedCoords = null,
  visibilityM,
  weatherFresh,
  timeZone,
  durationMinutes,
  language,
  t,
  onSelectColony,
  onOpenPreferences,
}: WhereAndWhenCardProps) {
  const hi = language === 'hi';
  const foggyNow =
    weatherFresh && visibilityM !== null && visibilityM !== undefined && visibilityM < 1000;

  let timeHeadline: string;
  let timeDetail: string;

  if (windowResult.status === 'FOUND') {
    const startText = formatTimeInZone(windowResult.start, timeZone, language);
    const endText = formatTimeInZone(windowResult.end, timeZone, language);
    timeHeadline =
      advisoryStatus === 'favourable' ? `${startText} – ${endText}` : t.windowAfterPrefix(startText);
    timeDetail = hi
      ? `${durationMinutes} मिनट की सैर के लिए बेहतर समय (${startText} से ${endText})`
      : `Best ${durationMinutes}-minute walk window (${startText} – ${endText})`;
  } else if (comparison) {
    const bestTime = formatTimeInZone(comparison.validAt, timeZone, language);
    timeHeadline = hi ? `${bestTime} के आसपास तुलनात्मक बेहतर` : `Better around ${bestTime}`;
    timeDetail = t.windowRelativeBest(
      bestTime,
      Math.round(comparison.usAqi),
      formatVisibility(comparison.visibilityM, language).primary,
      comparison.advisory,
    );
  } else {
    timeHeadline = t.windowNoneHeadline;
    timeDetail = t.windowNoneDetail;
  }

  return (
    <section
      aria-label={t.windowSectionTitle}
      className="divide-y divide-border rounded-2xl border border-border bg-surface"
    >
      {/* 1. Best time to go + gentle indoor alternative when air stays heavy */}
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-subtle text-ink"
            >
              <Clock3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink-muted">{t.windowSectionTitle}</h2>
              <p className="mt-0.5 text-2xl font-bold leading-snug text-ink">{timeHeadline}</p>
              <p className="mt-1 text-base leading-relaxed text-ink-muted">{timeDetail}</p>
            </div>
          </div>
        </div>

        {windowResult.status === 'NO_FAVOURABLE_WINDOW' ? (
          <div className="mt-3.5 flex items-start gap-2.5 rounded-xl bg-surface-subtle px-4 py-3 text-base text-ink">
            <Home className="mt-0.5 h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
            <p className="font-medium leading-relaxed">{t.indoorPlanItems[0]}</p>
          </div>
        ) : null}

        <button
          type="button"
          onClick={onOpenPreferences}
          className="mt-3.5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-base font-bold text-ink hover:bg-surface-subtle"
        >
          <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t.adjustWalkTimes}</span>
        </button>
      </div>

      {/* 2. Where to walk — Delhi colony & sheltered lane alternatives */}
      <div className="p-5">
        <div className="flex items-start gap-2.5">
          <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
          <div>
            <h3 className="text-lg font-bold text-ink">
              {foggyNow
                ? hi
                  ? 'कोहरे में साफ़ व सुरक्षित कॉलोनी विकल्प'
                  : 'Clearer colonies & sheltered parks'
                : hi
                  ? 'सैर के लिए दिल्ली की नज़दीकी कॉलोनी जगहें'
                  : 'Nearby Delhi colony walking spots'}
            </h3>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-muted">
              {hi
                ? 'अनुमान ~10 किमी ग्रिड का है; घने कोहरे में ऊँची रिज व अंदरूनी कॉलोनी पार्क बेहतर रहते हैं।'
                : 'Weather grids span ~10 km; elevated ridge and lit inner residential parks handle fog better.'}
            </p>
          </div>
        </div>

        <ul className="mt-3 space-y-2">
          {colonies.map(item => {
            const sameCell =
              selectedCoords != null &&
              roundCoarseCoordinate(selectedCoords.lat) === roundCoarseCoordinate(item.colony.lat) &&
              roundCoarseCoordinate(selectedCoords.lon) === roundCoarseCoordinate(item.colony.lon);
            return (
              <li
                key={item.colony.id}
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-surface-subtle px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-base font-bold text-ink">{item.title}</p>
                  <p className="mt-0.5 text-sm leading-snug text-ink-muted">{item.guidance}</p>
                </div>
                {sameCell ? (
                  <span className="shrink-0 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-ink-muted">
                    {hi ? 'यही मौसम क्षेत्र' : 'Same weather area'}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectColony(
                        { lat: item.colony.lat, lon: item.colony.lon },
                        item.colony.nameEn,
                        item.colony.nameHi,
                      )
                    }
                    className="min-h-11 shrink-0 rounded-xl bg-black px-3.5 py-2 text-sm font-bold text-white hover:bg-brand-hover"
                  >
                    {hi ? 'चुनें' : 'Select'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
