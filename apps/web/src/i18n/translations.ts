import type { AdvisoryStatus, DataMode, Language, Reason } from '../api/types';
import { formatNumber, getWmoCondition } from '../utils/format';

export interface AdvisoryCopy {
  badge: string;
  headline: string;
  summary: string;
}

export interface Translations {
  appName: string;
  appSubtitle: string;
  skipToContent: string;
  languageSwitchLabel: string;
  hindiLabel: string;
  englishLabel: string;
  locationSectionLabel: string;
  changeLocation: string;
  closeLocationPicker: string;
  refreshData: string;
  refreshingData: string;
  chooseLocationTitle: string;
  chooseLocationIntro: string;
  useCurrentLocation: string;
  locatingGps: string;
  popularCitiesHeading: string;
  customCoordinatesHeading: string;
  latitudeLabel: string;
  longitudeLabel: string;
  applyCoordinates: string;
  invalidCoordinatesError: string;
  gpsUnsupportedError: string;
  gpsPermissionError: string;
  gpsUnavailableError: string;
  gridLabel: string;
  advisorySectionLabel: string;
  advisoryDisclaimer: string;
  advisories: Record<AdvisoryStatus, AdvisoryCopy>;
  voiceHeading: string;
  listenButton: string;
  pauseButton: string;
  resumeButton: string;
  replayButton: string;
  loadingVoice: string;
  voiceTextFallbackNote: string;
  voiceUnavailableNote: string;
  voicePlaybackFailed: string;
  voiceUrlExpiredNote: string;
  retryAudioButton: string;
  windowSectionTitle: string;
  windowFoundHeadline: string;
  windowAfterPrefix: (timeText: string) => string;
  windowDurationLabel: string;
  windowFullStretchLabel: string;
  windowHourlyCaution: string;
  windowNoneHeadline: string;
  windowNoneDetail: string;
  windowRelativeBest: (timeText: string, aqi: number, visText: string, advisory: import('../api/types').AdvisoryStatus) => string;
  adjustWalkTimes: string;
  baselineTitle: string;
  baselineAvgLabel: string;
  baselineSameHourLabel: string;
  baselineTodayAvgLabel: string;
  baselineRangeLabel: string;
  baselineBetterTag: string;
  baselineTypicalTag: string;
  baselineWorseTag: string;
  baselineBetterText: (delta: number, pct: number) => string;
  baselineWorseText: (delta: number, pct: number) => string;
  baselineTypicalText: string;
  baselineIndiaNote: string;
  outlookTitle: string;
  outlookSubtitle: string;
  outlookSuggestedTag: string;
  outlookDaylightOff: string;
  outlookStatusLabels: Record<AdvisoryStatus, string>;
  footerScopeNote: string;
  readingsSectionTitle: string;
  visibilityLabel: string;
  aqiLabel: string;
  aqiScaleHint: string;
  temperatureLabel: string;
  humidityLabel: string;
  skyLabel: string;
  windLabel: string;
  dewPointLabel: string;
  daylightLabel: string;
  pm25Label: string;
  yesLabel: string;
  noLabel: string;
  unavailableValue: string;
  aqiBands: {
    favourable: string;
    moderate: string;
    high: string;
  };
  visibilityBands: {
    favourable: string;
    limited: string;
    low: string;
  };
  reasonsHeading: string;
  freshnessHeading: string;
  forecastHourLabel: string;
  weatherSourceLabel: string;
  airSourceLabel: string;
  modeLabel: string;
  modes: Record<DataMode, string>;
  freshStatus: string;
  staleStatus: string;
  unavailableStatus: string;
  minutesAgo: (minutes: number) => string;
  justNow: string;
  staleWarningBanner: string;
  partialSourceBanner: string;
  sourcesHeading: string;
  limitationsHeading: string;
  preferencesToggleShow: string;
  preferencesToggleHide: string;
  preferencesTitle: string;
  prefStartTime: string;
  prefEndTime: string;
  prefDuration: string;
  prefTimeZone: string;
  prefComfortToggle: string;
  prefMinTemp: string;
  prefMaxTemp: string;
  prefSaveButton: string;
  prefSavingButton: string;
  prefSavedNote: string;
  prefValidationOrder: string;
  prefValidationTemp: string;
  loadingEnvironment: string;
  errorHeading: string;
  error503Message: string;
  error429Message: string;
  errorNetworkMessage: string;
  errorGenericMessage: string;
  tryAgainButton: string;
  minutesUnit: string;
}

const hi: Translations = {
  appName: 'सहारा',
  appSubtitle: 'सर्दियों की सैर साथी',
  skipToContent: 'मुख्य जानकारी पर जाएं',
  languageSwitchLabel: 'भाषा चुनें',
  hindiLabel: 'हिंदी',
  englishLabel: 'English',
  locationSectionLabel: 'चुना हुआ स्थान',
  changeLocation: 'स्थान बदलें',
  closeLocationPicker: 'बंद करें',
  refreshData: 'ताज़ा करें',
  refreshingData: 'ताज़ा हो रहा है…',
  chooseLocationTitle: 'अपना सैर क्षेत्र चुनें',
  chooseLocationIntro:
    'मौसम, दृश्यता और हवा का अनुमान देखने के लिए अपना शहर चुनें या वर्तमान स्थान उपयोग करें।',
  useCurrentLocation: 'मेरा वर्तमान स्थान उपयोग करें',
  locatingGps: 'स्थान खोजा जा रहा है…',
  popularCitiesHeading: 'प्रमुख शहर',
  customCoordinatesHeading: 'निर्देशांक (अक्षांश / देशांतर) लिखें',
  latitudeLabel: 'अक्षांश (Latitude)',
  longitudeLabel: 'देशांतर (Longitude)',
  applyCoordinates: 'इन निर्देशांकों से देखें',
  invalidCoordinatesError: 'कृपया -90 से 90 अक्षांश और -180 से 180 देशांतर दर्ज करें।',
  gpsUnsupportedError: 'यह ब्राउज़र स्थान की जानकारी प्राप्त करने का समर्थन नहीं करता। कृपया नीचे से शहर चुनें।',
  gpsPermissionError: 'स्थान की अनुमति नहीं मिली। कृपया नीचे से अपना शहर चुनें।',
  gpsUnavailableError: 'अभी आपका स्थान प्राप्त नहीं हो सका। कृपया नीचे से शहर चुनें।',
  gridLabel: 'अनुमान क्षेत्र',
  advisorySectionLabel: 'सैर की वर्तमान सलाह',
  advisoryDisclaimer:
    'यह केवल मौसम व हवा के अनुमान पर आधारित योजना सहायता है, चिकित्सा या आपातकालीन सलाह नहीं।',
  advisories: {
    favourable: {
      badge: 'अनुकूल अनुमान',
      headline: 'अभी सैर पर जाएं',
      summary:
        'ताज़ा अनुमान के अनुसार दृश्यता साफ़ और क्षेत्रीय हवा बेहतर है। बाहर निकलने से पहले अपने आसपास की स्थिति ज़रूर देखें।',
    },
    caution: {
      badge: 'सावधानी बरतें',
      headline: 'सावधानी से जाएं',
      summary:
        'दृश्यता, हवा की गुणवत्ता या तापमान सबसे आरामदायक सीमा से बाहर है। बाहर जाने से पहले नीचे मुख्य कारण पढ़ें।',
    },
    consider_later: {
      badge: 'इंतज़ार बेहतर',
      headline: 'अभी रुकें, बाद में जाएं',
      summary:
        'इस समय कोहरे/कम दृश्यता या उच्च क्षेत्रीय वायु प्रदूषण का अनुमान है। बाद के साफ़ समय में सैर करना बेहतर हो सकता है।',
    },
    uncertain: {
      badge: 'जानकारी अधूरी',
      headline: 'अभी रुकें — जानकारी अधूरी है',
      summary:
        'मौसम या हवा की पूरी या ताज़ा जानकारी उपलब्ध नहीं है, इसलिए अभी अनुकूल स्थिति का सुझाव नहीं दिया जा सकता।',
    },
  },
  voiceHeading: 'हिंदी में बोलकर सलाह',
  listenButton: 'सलाह सुनें',
  pauseButton: 'रोकें',
  resumeButton: 'जारी रखें',
  replayButton: 'दोबारा सुनें',
  loadingVoice: 'आवाज़ तैयार हो रही है…',
  voiceTextFallbackNote:
    'लोकल मोड में ऑडियो उपलब्ध नहीं है (लाइव AWS पर Amazon Polly की आवाज़ चलती है)। पूरा संदेश ऊपर पढ़ें।',
  voiceUnavailableNote:
    'ऑडियो अभी उपलब्ध नहीं है। आप ऊपर दिया पूरा संदेश पढ़ सकते हैं।',
  voicePlaybackFailed: 'ऑडियो चल नहीं सका। कृपया दोबारा प्रयास करें या ऊपर संदेश पढ़ें।',
  voiceUrlExpiredNote: 'ऑडियो लिंक की समय-सीमा समाप्त हो गई थी, नया ऑडियो लाया जा रहा है…',
  retryAudioButton: 'ऑडियो फिर से चलाएं',
  windowSectionTitle: 'सैर के लिए बेहतर समय',
  windowFoundHeadline: 'सुझाया गया समय',
  windowAfterPrefix: timeText => `${timeText} के बाद सैर करें`,
  windowDurationLabel: 'चली जाने वाली अवधि',
  windowFullStretchLabel: 'पूरा अनुकूल दिन का समय',
  windowHourlyCaution:
    'प्रति-घंटे का अनुमान पूरी सैर के दौरान एक जैसी स्थिति सुनिश्चित नहीं कर सकता।',
  windowNoneHeadline: 'आज चुने हुए समय में अनुकूल अंतराल नहीं मिला',
  windowNoneDetail:
    'अगले 24 घंटों में आपकी चुनी हुई समय-सीमा के अंदर लगातार 2+ घंटे दिन के उजाले में साफ़ दृश्यता (≥ 1,000 मी) और बेहतर US AQI (≤ 50) नहीं मिला।',
  windowRelativeBest: (timeText, aqi, visText, advisory) =>
    `आगे तुलना के लिए बेहतर दिन का घंटा ${timeText} है (${aqi} US AQI, दृश्यता ${visText})। इस घंटे की स्थिति ${{ favourable: 'अनुकूल', caution: 'सावधानी', consider_later: 'बाद में विचार करें', uncertain: 'जानकारी अधूरी' }[advisory]} है। यह सैर की सिफारिश नहीं है।`,
  adjustWalkTimes: 'सैर का समय बदलें',
  baselineTitle: 'आज का AQI बनाम 14-दिन का स्थानीय औसत',
  baselineAvgLabel: '14-दिन का औसत',
  baselineSameHourLabel: 'इस समय का औसत',
  baselineTodayAvgLabel: 'आज का औसत',
  baselineRangeLabel: '14-दिन की सीमा',
  baselineBetterTag: 'सामान्य से बेहतर',
  baselineTypicalTag: 'सामान्य स्तर के आसपास',
  baselineWorseTag: 'सामान्य से अधिक प्रदूषण',
  baselineBetterText: (delta, pct) =>
    `14-दिन के औसत से ${Math.abs(delta)} अंक कम (${Math.abs(pct)}% साफ़)`,
  baselineWorseText: (delta, pct) => `14-दिन के औसत से +${delta} अंक अधिक (+${pct}%)`,
  baselineTypicalText: 'पिछले 14 दिनों के सामान्य स्तर के आसपास',
  baselineIndiaNote:
    'भारत के कई शहरों में सर्दियों में 120–150+ AQI सामान्य रहता है। प्रोटोटाइप नियम v1 (≤ 50 / > 100) कठोर मानक उपयोग करता है, इसलिए 14-दिन के औसत से तुलना करने पर आज की वास्तविक स्थिति बेहतर समझ आती है।',
  outlookTitle: 'आने वाले घंटों का अनुमान',
  outlookSubtitle: 'अगले कुछ घंटों में कोहरा, हवा और तापमान का बदलाव',
  outlookSuggestedTag: 'सुझाया समय',
  outlookDaylightOff: 'सूर्योदय से पहले / बाद',
  outlookStatusLabels: {
    favourable: 'अनुकूल',
    caution: 'सावधानी',
    consider_later: 'रुकें',
    uncertain: 'अधूरा',
  },
  footerScopeNote:
    'सहारा मौसम और हवा की जानकारी देता है और पेज दिखने पर सैर के क्षेत्र की सूचना देता है। यह चिकित्सा सलाह या आपातकालीन सेवा नहीं देता।',
  readingsSectionTitle: 'मौसम और हवा का अनुमान',
  visibilityLabel: 'दृश्यता',
  aqiLabel: 'क्षेत्रीय US AQI',
  aqiScaleHint: 'US AQI पैमाना भारत के CPCB पैमाने से अलग है',
  temperatureLabel: 'तापमान',
  humidityLabel: 'नमी',
  skyLabel: 'मौसम',
  windLabel: 'हवा की गति',
  dewPointLabel: 'ओस बिंदु',
  daylightLabel: 'दिन का उजाला',
  pm25Label: 'PM2.5',
  yesLabel: 'हाँ',
  noLabel: 'नहीं',
  unavailableValue: 'उपलब्ध नहीं',
  aqiBands: {
    favourable: 'अनुकूल (≤ 50)',
    moderate: 'मध्यम (51–100)',
    high: 'अधिक (> 100)',
  },
  visibilityBands: {
    favourable: 'साफ़ (≥ 1,000 मी)',
    limited: 'सीमित (500–999 मी)',
    low: 'कम (< 500 मी)',
  },
  reasonsHeading: 'इस सलाह के मुख्य कारण',
  freshnessHeading: 'डेटा का समय और स्रोत',
  forecastHourLabel: 'अनुमान का समय',
  weatherSourceLabel: 'मौसम डेटा प्राप्त हुआ',
  airSourceLabel: 'वायु गुणवत्ता डेटा प्राप्त हुआ',
  modeLabel: 'डेटा प्रकार',
  modes: {
    live: 'ताज़ा लाइव अनुमान',
    historical_replay: 'ऐतिहासिक डेटा पुनरावृत्ति',
    simulated: 'सिमुलेशन डेटा',
  },
  freshStatus: 'ताज़ा',
  staleStatus: 'पुराना (> 90 मिनट)',
  unavailableStatus: 'उपलब्ध नहीं',
  minutesAgo: minutes => `${minutes} मिनट पहले`,
  justNow: 'अभी-अभी',
  staleWarningBanner:
    'एक या अधिक डेटा स्रोत 90 मिनट से अधिक पुराने हैं, इसलिए सलाह अनिश्चित दिखाई गई है।',
  partialSourceBanner:
    'केवल एक डेटा स्रोत से जानकारी मिली है। दूसरा स्रोत अभी उपलब्ध नहीं है।',
  sourcesHeading: 'डेटा स्रोत',
  limitationsHeading: 'सीमाएं',
  preferencesToggleShow: 'सैर का समय और तापमान पसंद बदलें',
  preferencesToggleHide: 'सैर की प्राथमिकताएं छुपाएं',
  preferencesTitle: 'सैर की प्राथमिकताएं',
  prefStartTime: 'शुरुआती समय',
  prefEndTime: 'अंतिम समय',
  prefDuration: 'सैर की अवधि (मिनट)',
  prefTimeZone: 'समय क्षेत्र (Time Zone)',
  prefComfortToggle: 'आरामदायक तापमान सीमा तय करें',
  prefMinTemp: 'न्यूनतम (°C)',
  prefMaxTemp: 'अधिकतम (°C)',
  prefSaveButton: 'प्राथमिकताएं सहेजें',
  prefSavingButton: 'सहेजा जा रहा है…',
  prefSavedNote: 'प्राथमिकताएं सहेज ली गईं और अनुमान अपडेट किया गया।',
  prefValidationOrder: 'शुरुआती समय, अंतिम समय से पहले होना चाहिए।',
  prefValidationTemp: 'न्यूनतम तापमान, अधिकतम तापमान से कम या बराबर होना चाहिए।',
  loadingEnvironment: 'ताज़ा मौसम और हवा का अनुमान लाया जा रहा है…',
  errorHeading: 'जानकारी लोड नहीं हो सकी',
  error503Message:
    'मौसम और वायु गुणवत्ता दोनों स्रोत अभी अस्थायी रूप से उपलब्ध नहीं हैं। कृपया कुछ देर बाद फिर प्रयास करें।',
  error429Message:
    'अभी बहुत अधिक अनुरोध आए हैं। कृपया कुछ सेकंड रुककर फिर से प्रयास करें।',
  errorNetworkMessage:
    'सर्वर से संपर्क नहीं हो पा रहा है। कृपया इंटरनेट या बैकएंड कनेक्शन जांचें।',
  errorGenericMessage: 'अनुमान प्राप्त करते समय समस्या आई। कृपया पुनः प्रयास करें।',
  tryAgainButton: 'फिर से प्रयास करें',
  minutesUnit: 'मिनट',
};

const en: Translations = {
  appName: 'Sahaara',
  appSubtitle: 'Winter walking companion',
  skipToContent: 'Skip to main advisory',
  languageSwitchLabel: 'Choose language',
  hindiLabel: 'हिंदी',
  englishLabel: 'English',
  locationSectionLabel: 'Selected area',
  changeLocation: 'Change area',
  closeLocationPicker: 'Close',
  refreshData: 'Refresh',
  refreshingData: 'Refreshing…',
  chooseLocationTitle: 'Choose your walking area',
  chooseLocationIntro:
    'Pick a city or use your current location to see forecast visibility, weather, and regional air quality.',
  useCurrentLocation: 'Use my current location',
  locatingGps: 'Finding location…',
  popularCitiesHeading: 'Cities',
  customCoordinatesHeading: 'Enter coordinates',
  latitudeLabel: 'Latitude',
  longitudeLabel: 'Longitude',
  applyCoordinates: 'Use these coordinates',
  invalidCoordinatesError: 'Enter latitude between -90 and 90, and longitude between -180 and 180.',
  gpsUnsupportedError: 'Location lookup is not available in this browser. Please select a city below.',
  gpsPermissionError: 'Location permission was not granted. Please select a city below.',
  gpsUnavailableError: 'Could not read your current location. Please select a city below.',
  gridLabel: 'Forecast grid',
  advisorySectionLabel: 'Current walking advisory',
  advisoryDisclaimer:
    'Environmental planning aid only — does not guarantee safety or provide medical or emergency advice.',
  advisories: {
    favourable: {
      badge: 'Favourable forecast',
      headline: 'Walk now',
      summary:
        'Forecast visibility is clear and regional air quality is lower right now. Still check the streets and sky around you before stepping out.',
    },
    caution: {
      badge: 'Use caution',
      headline: 'Be careful',
      summary:
        'Visibility, regional air quality, or temperature falls outside the most comfortable range. Check the details below before deciding when to walk.',
    },
    consider_later: {
      badge: 'Less favourable',
      headline: 'Wait for later',
      summary:
        'Forecast visibility is low or regional air pollution is high right now. Waiting for a clearer period later may be more comfortable.',
    },
    uncertain: {
      badge: 'Uncertain data',
      headline: 'Wait — data incomplete',
      summary:
        'Required weather or air-quality data is missing or outdated, so we cannot suggest that conditions are favourable.',
    },
  },
  voiceHeading: 'Spoken guidance',
  listenButton: 'Listen to advisory',
  pauseButton: 'Pause',
  resumeButton: 'Resume',
  replayButton: 'Play again',
  loadingVoice: 'Preparing audio…',
  voiceTextFallbackNote:
    'Audio playback is unavailable in local mode (Amazon Polly plays on the hosted AWS API). The full guidance text is shown above.',
  voiceUnavailableNote:
    'Audio is unavailable right now. You can read the full guidance text above.',
  voicePlaybackFailed: 'Audio could not play. Try again or read the guidance above.',
  voiceUrlExpiredNote: 'The audio link expired; fetching a fresh clip…',
  retryAudioButton: 'Retry audio',
  windowSectionTitle: 'Best time to walk',
  windowFoundHeadline: 'Suggested window',
  windowAfterPrefix: timeText => `Walk after ${timeText}`,
  windowDurationLabel: 'Walk duration',
  windowFullStretchLabel: 'Full favourable daylight stretch',
  windowHourlyCaution:
    'Hourly forecast sampling cannot establish conditions throughout the walk.',
  windowNoneHeadline: 'No favourable window found in your hours',
  windowNoneDetail:
    'Over the next 24 hours, no continuous 2+ hour daylight stretch within your chosen schedule meets clear visibility (≥ 1,000 m), regional US AQI (≤ 50), and temperature comfort.',
  windowRelativeBest: (timeText, aqi, visText, advisory) =>
    `For comparison, the clearest daylight hour ahead is ${timeText} (${aqi} US AQI, visibility ${visText}). Rule v1 rates that hour ${advisory.replaceAll("_", " ")}. This is a forecast comparison only.`,
  adjustWalkTimes: 'Adjust walking hours',
  baselineTitle: 'Today vs 14-day local AQI average',
  baselineAvgLabel: '14-day avg',
  baselineSameHourLabel: 'Typical at this hour',
  baselineTodayAvgLabel: 'Today’s avg',
  baselineRangeLabel: '14-day range',
  baselineBetterTag: 'Cleaner than usual',
  baselineTypicalTag: 'Near typical level',
  baselineWorseTag: 'Higher than usual',
  baselineBetterText: (delta, pct) =>
    `${Math.abs(delta)} points below 14-day average (${Math.abs(pct)}% cleaner)`,
  baselineWorseText: (delta, pct) =>
    `+${delta} points above 14-day average (+${pct}%)`,
  baselineTypicalText: 'Within the area’s usual 14-day AQI range',
  baselineIndiaNote:
    'In many Indian winter cities, 120–150+ US AQI is common. Prototype rule v1 uses strict ≤ 50 / > 100 cutoffs; comparing with the 14-day local average shows whether today is cleaner or worse than usual.',
  outlookTitle: 'Next hours outlook',
  outlookSubtitle: 'Upcoming fog visibility, air quality, and temperature',
  outlookSuggestedTag: 'Suggested',
  outlookDaylightOff: 'Dark hours',
  outlookStatusLabels: {
    favourable: 'Walk now',
    caution: 'Be careful',
    consider_later: 'Wait',
    uncertain: 'Uncertain',
  },
  footerScopeNote:
    'Sahaara provides environmental guidance and foreground walking-zone reminders. It offers no medical advice or emergency detection.',
  readingsSectionTitle: 'Forecast conditions',
  visibilityLabel: 'Visibility',
  aqiLabel: 'Regional US AQI',
  aqiScaleHint: 'US AQI scale differs from India’s CPCB AQI',
  temperatureLabel: 'Temperature',
  humidityLabel: 'Humidity',
  skyLabel: 'Sky',
  windLabel: 'Wind',
  dewPointLabel: 'Dew point',
  daylightLabel: 'Daylight',
  pm25Label: 'PM2.5',
  yesLabel: 'Yes',
  noLabel: 'No',
  unavailableValue: 'Unavailable',
  aqiBands: {
    favourable: 'Favourable (≤ 50)',
    moderate: 'Moderate (51–100)',
    high: 'High (> 100)',
  },
  visibilityBands: {
    favourable: 'Clear (≥ 1,000 m)',
    limited: 'Limited (500–999 m)',
    low: 'Low (< 500 m)',
  },
  reasonsHeading: 'Why this advisory is shown',
  freshnessHeading: 'Forecast timing and sources',
  forecastHourLabel: 'Forecast hour',
  weatherSourceLabel: 'Weather retrieved',
  airSourceLabel: 'Air quality retrieved',
  modeLabel: 'Data mode',
  modes: {
    live: 'Live forecast',
    historical_replay: 'Historical replay',
    simulated: 'Simulated data',
  },
  freshStatus: 'Fresh',
  staleStatus: 'Stale (> 90 min)',
  unavailableStatus: 'Unavailable',
  minutesAgo: minutes => `${minutes} min ago`,
  justNow: 'Just now',
  staleWarningBanner:
    'One or more sources are over 90 minutes old, so conditions are treated as uncertain unless adverse data is present.',
  partialSourceBanner:
    'Only one environmental source responded; the other source is currently unavailable.',
  sourcesHeading: 'Data sources',
  limitationsHeading: 'Important notes',
  preferencesToggleShow: 'Customize walking hours & temperature comfort',
  preferencesToggleHide: 'Hide walking preferences',
  preferencesTitle: 'Walking preferences',
  prefStartTime: 'Earliest start',
  prefEndTime: 'Latest end',
  prefDuration: 'Walk duration (minutes)',
  prefTimeZone: 'Time zone',
  prefComfortToggle: 'Set preferred temperature range',
  prefMinTemp: 'Minimum (°C)',
  prefMaxTemp: 'Maximum (°C)',
  prefSaveButton: 'Save preferences',
  prefSavingButton: 'Saving…',
  prefSavedNote: 'Preferences saved and forecast updated.',
  prefValidationOrder: 'Earliest start time must be earlier than latest end time.',
  prefValidationTemp: 'Minimum temperature must be less than or equal to maximum temperature.',
  loadingEnvironment: 'Loading forecast weather and air quality…',
  errorHeading: 'Could not load forecast',
  error503Message:
    'Weather and air-quality sources are temporarily unavailable with no cached data. Please try again shortly.',
  error429Message:
    'Too many requests right now. Please wait a few seconds and try again.',
  errorNetworkMessage:
    'Unable to reach the forecast service. Check your connection and try again.',
  errorGenericMessage: 'Something went wrong loading the forecast. Please try again.',
  tryAgainButton: 'Try again',
  minutesUnit: 'min',
};

export const TRANSLATIONS: Record<Language, Translations> = { hi, en };

const KNOWN_LIMITATION_HI: Record<string, string> = {
  'Forecasts for an approximate area.': 'यह अनुमान एक बड़े क्षेत्रीय हिस्से (लगभग 0.1° ग्रिड) के लिए है।',
  'Regional US AQI is a model estimate.': 'क्षेत्रीय US AQI मॉडल आधारित अनुमान है (गली-मोहल्ले के स्तर का माप नहीं)।',
  'Hourly estimates cannot establish conditions throughout a walk.':
    'प्रति-घंटे का अनुमान पूरी सैर के दौरान एक जैसी स्थिति की पुष्टि नहीं कर सकता।',
};

export function translateLimitation(text: string, language: Language): string {
  if (language === 'hi') {
    return KNOWN_LIMITATION_HI[text] ?? text;
  }
  return text;
}

export function describeReason(reason: Reason, language: Language): string {
  const isHi = language === 'hi';
  const valueText =
    reason.value !== undefined && Number.isFinite(reason.value)
      ? formatNumber(reason.value, Number.isInteger(reason.value) ? 0 : 1)
      : null;

  switch (reason.code) {
    case 'LOW_VISIBILITY':
      return isHi
        ? `दृश्यता बहुत कम है (${valueText ?? '—'} मी; 500 मी से कम को कमज़ोर माना जाता है)।`
        : `Visibility is low (${valueText ?? '—'} m; below the 500 m threshold).`;
    case 'LIMITED_VISIBILITY':
      return isHi
        ? `दृश्यता सीमित है (${valueText ?? '—'} मी; स्पष्ट स्थिति के लिए कम से कम 1,000 मी अपेक्षित है)।`
        : `Visibility is limited (${valueText ?? '—'} m; at least 1,000 m is needed for favourable conditions).`;
    case 'FAVOURABLE_VISIBILITY':
      return isHi
        ? `दृश्यता साफ़ रहने का अनुमान है (${valueText ?? '—'} मी)।`
        : `Visibility is forecast to be clear (${valueText ?? '—'} m).`;
    case 'VISIBILITY_STALE':
      return isHi
        ? 'मौसम और दृश्यता का डेटा 90 मिनट से अधिक पुराना हो चुका है।'
        : 'Weather and visibility data is more than 90 minutes old.';
    case 'VISIBILITY_UNAVAILABLE':
      return isHi
        ? 'इस घंटे के लिए दृश्यता का डेटा उपलब्ध नहीं है।'
        : 'Visibility data is unavailable for this forecast hour.';
    case 'HIGH_AQI':
      return isHi
        ? `क्षेत्रीय वायु प्रदूषण अधिक है (${valueText ?? '—'} US AQI; 100 से ऊपर प्रतिकूल माना जाता है)।`
        : `Regional air pollution is high (${valueText ?? '—'} US AQI; above 100 is adverse).`;
    case 'MODERATE_AQI':
      return isHi
        ? `क्षेत्रीय वायु गुणवत्ता मध्यम है (${valueText ?? '—'} US AQI; अनुकूल स्तर 50 या उससे कम है)।`
        : `Regional air quality is moderate (${valueText ?? '—'} US AQI; favourable is 50 or lower).`;
    case 'FAVOURABLE_AQI':
      return isHi
        ? `क्षेत्रीय वायु गुणवत्ता कम प्रदूषण स्तर में है (${valueText ?? '—'} US AQI)।`
        : `Regional air quality is in the lower range (${valueText ?? '—'} US AQI).`;
    case 'AQI_STALE':
      return isHi
        ? 'वायु गुणवत्ता डेटा 90 मिनट से अधिक पुराना हो चुका है।'
        : 'Air-quality data is more than 90 minutes old.';
    case 'AQI_UNAVAILABLE':
      return isHi
        ? 'इस घंटे के लिए क्षेत्रीय US AQI डेटा उपलब्ध नहीं है।'
        : 'Regional US AQI data is unavailable for this forecast hour.';
    case 'OUTSIDE_COMFORT_RANGE':
      return isHi
        ? `तापमान (${valueText ?? '—'} °C) आपकी चुनी हुई आरामदायक सीमा से बाहर है।`
        : `Temperature (${valueText ?? '—'} °C) is outside your chosen comfort range.`;
    case 'FORECAST_WEATHER_CODE': {
      const sky = getWmoCondition(reason.value, language);
      return isHi
        ? `मौसम स्थिति: ${sky ?? `कोड ${valueText ?? '—'}`}`
        : `Forecast sky condition: ${sky ?? `code ${valueText ?? '—'}`}.`;
    }
    default:
      return valueText
        ? `${reason.code.replaceAll('_', ' ')}: ${valueText}${reason.unit ? ` ${reason.unit}` : ''}`
        : reason.code.replaceAll('_', ' ');
  }
}
