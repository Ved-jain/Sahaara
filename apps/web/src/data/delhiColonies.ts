import type { Coordinates, Language } from '../api/types';

export interface DelhiColonySpot {
  id: string;
  nameEn: string;
  nameHi: string;
  walkingSpotEn: string;
  walkingSpotHi: string;
  terrain: 'ridge_drier' | 'park_sheltered' | 'open_river';
  lat: number;
  lon: number;
}

/**
 * Reference Delhi NCR colonies with realistic open-space / fog-drainage characteristics
 * mapped to coarse Open-Meteo grid cells. Nearby colonies share macro grid weather while
 * terrain guidance prioritizes drier elevated lanes or tree-sheltered inner parks in fog.
 */
export const DELHI_COLONY_SPOTS: readonly DelhiColonySpot[] = [
  {
    id: 'lodhi',
    nameEn: 'Lodhi Colony',
    nameHi: 'लोधी कॉलोनी',
    walkingSpotEn: 'Lodhi Gardens main paved loop or Sundar Nagar tree lanes',
    walkingSpotHi: 'लोधी गार्डन मुख्य पक्का रास्ता या सुंदर नगर पेड़ वाली गलियाँ',
    terrain: 'park_sheltered',
    lat: 28.6,
    lon: 77.2,
  },
  {
    id: 'defcol',
    nameEn: 'Defence Colony',
    nameHi: 'डिफेंस कॉलोनी',
    walkingSpotEn: 'Inner residential block parks (lit paths, slow morning traffic)',
    walkingSpotHi: 'कॉलोनी के अंदरूनी ब्लॉक पार्क (अच्छी रोशनी, कम ट्रैफिक)',
    terrain: 'park_sheltered',
    lat: 28.57,
    lon: 77.23,
  },
  {
    id: 'vasant-vihar',
    nameEn: 'Vasant Vihar / Ridge',
    nameHi: 'वसंत विहार / रिज',
    walkingSpotEn: 'Slightly elevated ridge park lanes (usually lifts fog earlier)',
    walkingSpotHi: 'रिज से सटी ऊँची व सूखी पार्क लेन (अक्सर कोहरा जल्दी छँटता है)',
    terrain: 'ridge_drier',
    lat: 28.56,
    lon: 77.16,
  },
  {
    id: 'gk1',
    nameEn: 'Greater Kailash I',
    nameHi: 'ग्रेटर कैलाश 1',
    walkingSpotEn: 'M/N-Block enclosed colony parks with boundary paths',
    walkingSpotHi: 'M/N ब्लॉक बंद कॉलोनी पार्क व पक्की पटरी',
    terrain: 'park_sheltered',
    lat: 28.55,
    lon: 77.24,
  },
  {
    id: 'dwarka',
    nameEn: 'Dwarka Sector 11',
    nameHi: 'द्वारका सेक्टर 11',
    walkingSpotEn: 'Sector park inner paved track (avoid open wide highway edges)',
    walkingSpotHi: 'सेक्टर पार्क की अंदरूनी पक्की पटरी (खुले चौराहों से बचें)',
    terrain: 'park_sheltered',
    lat: 28.59,
    lon: 77.05,
  },
  {
    id: 'rohini',
    nameEn: 'Rohini Sector 10',
    nameHi: 'रोहिणी सेक्टर 10',
    walkingSpotEn: 'Japanese Park paved walk loop after morning sun rises',
    walkingSpotHi: 'जापानी पार्क का मुख्य पक्का रास्ता (धूप निकलने पर बेहतर)',
    terrain: 'park_sheltered',
    lat: 28.72,
    lon: 77.11,
  },
  {
    id: 'mayur-vihar',
    nameEn: 'Mayur Vihar Phase 1',
    nameHi: 'मयूर विहार फेज़ 1',
    walkingSpotEn: 'Low riverfront belt traps thick early fog — stay inside society lanes',
    walkingSpotHi: 'यमुना पास होने से सुबह घना कोहरा रहता है — सोसायटी के अंदर ही टहलें',
    terrain: 'open_river',
    lat: 28.61,
    lon: 77.29,
  },
  {
    id: 'chanakyapuri',
    nameEn: 'Chanakyapuri / Nehru Park',
    nameHi: 'चाणक्यपुरी / नेहरू पार्क',
    walkingSpotEn: 'Slightly higher leafy avenues around Nehru Park perimeter',
    walkingSpotHi: 'नेहरू पार्क के आसपास ऊँचे व छायादार रास्ते',
    terrain: 'ridge_drier',
    lat: 28.59,
    lon: 77.19,
  },
];

function approxDistanceKm(a: Coordinates, b: { lat: number; lon: number }): number {
  const dLat = (a.lat - b.lat) * 111;
  const dLon = (a.lon - b.lon) * 97;
  return Math.round(Math.hypot(dLat, dLon));
}

export interface ColonySuggestion {
  colony: DelhiColonySpot;
  distanceKm: number;
  title: string;
  guidance: string;
}

/**
 * Recommends practical nearby Delhi colonies and safer inner-park spots using terrain
 * characteristics when fog visibility is low or outdoor conditions require care.
 */
export function suggestSaferDelhiColonies(
  current: Coordinates | null,
  language: Language,
  limit = 3,
): ColonySuggestion[] {
  const origin = current ?? { lat: 28.6, lon: 77.2 };
  const isHi = language === 'hi';

  const ranked = [...DELHI_COLONY_SPOTS]
    .map(colony => {
      const distanceKm = approxDistanceKm(origin, colony);
      const terrainWeight =
        colony.terrain === 'ridge_drier' ? 0 : colony.terrain === 'park_sheltered' ? 4 : 18;
      return {
        colony,
        distanceKm,
        score: terrainWeight + distanceKm * 0.5,
      };
    })
    .filter(item => item.colony.terrain !== 'open_river')
    .sort((a, b) => a.score - b.score)
    .slice(0, limit);

  return ranked.map(item => ({
    colony: item.colony,
    distanceKm: item.distanceKm,
    title: isHi ? item.colony.nameHi : item.colony.nameEn,
    guidance: isHi ? item.colony.walkingSpotHi : item.colony.walkingSpotEn,
  }));
}
