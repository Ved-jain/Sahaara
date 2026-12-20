import type { RelativeForecast } from '../../../../packages/core/src/index';
export type Language = 'hi' | 'en';
export type DataMode = 'live' | 'historical_replay' | 'simulated';
export type AdvisoryStatus = 'favourable' | 'caution' | 'consider_later' | 'uncertain';
export type ReasonSeverity = 'info' | 'caution' | 'adverse' | 'unknown';
export type VoiceTemplateId = AdvisoryStatus | 'zone_exit' | 'zone_uncertain';

export interface Coordinates {
  lat: number;
  lon: number;
}

export interface ComfortRange {
  minC: number;
  maxC: number;
}

export interface Preferences {
  version: number;
  language: Language;
  location: Coordinates | null;
  timeZone: string;
  start: string;
  end: string;
  durationMinutes: number;
  comfort: ComfortRange | null;
}

export type PreferencesPatch = Partial<Omit<Preferences, 'version'>>;

export interface DeviceSession {
  principalId: string;
  token: string;
  expiresAt: string;
}

export interface HourlyReading {
  validAt: string;
  temperatureC: number | null;
  humidityPct: number | null;
  dewPointC: number | null;
  windKmh: number | null;
  visibilityM: number | null;
  weatherCode: number | null;
  usAqi: number | null;
  pm25UgM3: number | null;
  pm10UgM3: number | null;
  daylight: boolean | null;
}

export interface EnvironmentSnapshot {
  mode: DataMode;
  locationLabel: string;
  cellKey: string;
  weatherFetchedAt: string | null;
  airFetchedAt: string | null;
  hours: HourlyReading[];
  sources: string[];
  limitations: string[];
}

export interface Reason {
  code: string;
  severity: ReasonSeverity;
  value?: number;
  unit?: string;
}

export interface AdvisoryResult {
  status: AdvisoryStatus;
  reasons: Reason[];
  validAt: string;
  mode: DataMode;
  ruleVersion: string;
}

export type WindowResult =
  | {
      status: 'FOUND';
      start: string;
      end: string;
      runStart: string;
      runEnd: string;
      evaluatedAt: string;
      mode: DataMode;
      ruleVersion: string;
      reasons: Reason[];
    }
  | {
      status: 'NO_FAVOURABLE_WINDOW';
      evaluatedAt: string;
      mode: DataMode;
      ruleVersion: string;
      reasons: Reason[];
    };

export interface EnvironmentResponse {
  snapshot: EnvironmentSnapshot;
  current: HourlyReading | null;
  advisory: AdvisoryResult;
  window: WindowResult;
  voiceTemplateId: VoiceTemplateId;
  relativeForecast?: RelativeForecast | null;
}

export interface VoiceResponse {
  status: 'available' | 'unavailable';
  text: string;
  audioUrl: string | null;
  expiresAt: string | null;
}

export interface ApiSuccessEnvelope<T> {
  data: T;
  requestId: string;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
  };
  requestId?: string;
}

export interface SavedLocationDisplay {
  labelEn: string;
  labelHi: string;
  lat: number;
  lon: number;
  source: 'preset' | 'gps' | 'custom';
}

export interface ApnapanVoiceOption {
  voiceId: string;
  name: string;
  category?: string;
}

export interface ApnapanStatusResponse {
  configured: boolean;
  canClone?: boolean;
  tier?: string | null;
  voices?: ApnapanVoiceOption[];
  sharedVoice?: {
    voiceId: string;
    speakerName: string;
    packClips?: string[];
  };
}

export interface ApnapanCloneResponse {
  voiceId: string;
  speakerName: string;
  shareCode?: string;
}

export interface ApnapanSpeakResponse {
  audioBase64?: string;
  audioUrl?: string;
  contentType: string;
}
