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
  mainTabsLabel: string;
  tabToday: string;
  tabWalk: string;
  tabFamily: string;
  tabSettings: string;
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
  retryAudioButton: string;
  voiceDeviceNote: string;
  demoModeLabel: string;
  demoLiveOption: string;
  demoFogOption: string;
  demoClearOption: string;
  demoActiveBanner: string;
  demoExitButton: string;
  dewPointAlertTitle: string;
  dewPointAlertBody: (spreadC: string) => string;
  indoorPlanItems: [string, string, string];
  groundTruthTitle: string;
  groundTruthSubtitle: string;
  groundTruthOptions: { clear: string; misty: string; dense: string };
  groundTruthLogged: (label: string, timeText: string) => string;
  windowSectionTitle: string;
  windowAfterPrefix: (timeText: string) => string;
  windowNoneHeadline: string;
  windowNoneDetail: string;
  windowRelativeBest: (timeText: string, aqi: number, visText: string, advisory: string) => string;
  adjustWalkTimes: string;
  outlookTitle: string;
  outlookSubtitle: string;
  outlookSuggestedTag: string;
  outlookDaylightOff: string;
  outlookStatusLabels: Record<AdvisoryStatus, string>;
  readingsSectionTitle: string;
  fogCardTitle: string;
  fogScaleLabels: [string, string, string];
  fogMeaningDense: string;
  fogMeaningMisty: string;
  fogMeaningClear: string;
  airCardTitle: string;
  airScaleLabels: [string, string, string];
  airMeaningClean: string;
  airMeaningModerate: string;
  airMeaningHeavy: string;
  airMeaningSevere: string;
  aqiLabel: string;
  aqiScaleHint: string;
  temperatureLabel: string;
  humidityLabel: string;
  tempColdHint: string;
  tempCoolHint: string;
  tempPleasantHint: string;
  tempWarmHint: string;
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
  technicalDetailsToggleShow: string;
  technicalDetailsToggleHide: string;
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
  baselineTypicalText: (avg: number) => string;
  baselineIndiaNote: string;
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
  footerScopeNote: string;
}

const hi: Translations = {
  appName: 'सहारा',
  appSubtitle: 'मॉर्निंग वॉक साथी',
  skipToContent: 'मुख्य सलाह पर जाएं',
  mainTabsLabel: 'मुख्य नेविगेशन',
  tabToday: 'आज',
  tabWalk: 'मेरी वॉक',
  tabFamily: 'परिवार',
  tabSettings: 'सेटिंग्स',
  languageSwitchLabel: 'भाषा चुनें',
  hindiLabel: 'हिंदी',
  englishLabel: 'English',
  locationSectionLabel: 'चुना हुआ इलाका',
  changeLocation: 'शहर बदलें',
  closeLocationPicker: 'बंद करें',
  refreshData: 'Refresh करें',
  refreshingData: 'ताज़ा हो रहा है…',
  chooseLocationTitle: 'अपना शहर या इलाका चुनें',
  chooseLocationIntro:
    'कोहरा, AQI और वॉक का सही टाइम जानने के लिए अपना शहर चुनें या करंट लोकेशन यूज़ करें।',
  useCurrentLocation: 'मेरी करंट लोकेशन लें',
  locatingGps: 'लोकेशन ढूँढ़ रहे हैं…',
  popularCitiesHeading: 'प्रमुख शहर',
  customCoordinatesHeading: 'Latitude / Longitude से चुनें',
  latitudeLabel: 'Latitude (अक्षांश)',
  longitudeLabel: 'Longitude (देशांतर)',
  applyCoordinates: 'इन लोकेशन पॉइंट्स से देखें',
  invalidCoordinatesError: 'कृपया सही Latitude (-90 से 90) और Longitude (-180 से 180) डालें।',
  gpsUnsupportedError: 'इस ब्राउज़र में GPS लोकेशन सपोर्ट नहीं है। नीचे से अपना शहर चुनें।',
  gpsPermissionError: 'लोकेशन की परमिशन नहीं मिली। नीचे से अपना शहर चुनें।',
  gpsUnavailableError: 'अभी लोकेशन नहीं मिल सकी। नीचे से अपना शहर चुनें।',
  advisorySectionLabel: 'वॉक की ताज़ा सलाह',
  advisoryDisclaimer:
    'यह केवल मौसम व AQI के अनुमान पर आधारित मदद है — कोई मेडिकल या इमरजेंसी सलाह नहीं।',
  advisories: {
    favourable: {
      badge: 'बढ़िया समय',
      headline: 'अभी सैर पर जाएं',
      summary:
        'कोहरा साफ़ है और हवा पहले से बेहतर है। बाहर निकलते समय आसपास ट्रैफ़िक और रास्ता ज़रूर देखें।',
    },
    caution: {
      badge: 'ध्यान से जाएं',
      headline: 'थोड़ा संभलकर वॉक करें',
      summary:
        'बाहर हल्का कोहरा, थोड़ा प्रदूषण या ठंड ज़्यादा हो सकती है। आराम से चलें और थकान लगे तो रुक जाएं।',
    },
    consider_later: {
      badge: 'रुकना बेहतर',
      headline: 'अभी रुकें, बाद में जाएं',
      summary:
        'घने कोहरे से विज़िबिलिटी कम है या AQI ज़्यादा है। थोड़ी देर रुककर धूप निकलने पर वॉक करना बेहतर रहेगा।',
    },
    uncertain: {
      badge: 'डेटा अधूरा',
      headline: 'अभी रुकें — बाहर चेक करें',
      summary:
        'मौसम या हवा का पूरा ताज़ा डेटा नहीं मिल सका है। बाहर का हाल खुद देखकर ही निकलें।',
    },
  },
  voiceHeading: 'सुनकर समझें',
  listenButton: 'सलाह सुनें',
  pauseButton: 'रोकें',
  resumeButton: 'फिर चलाएं',
  replayButton: 'दोबारा सुनें',
  loadingVoice: 'आवाज़ तैयार हो रही है…',
  voiceTextFallbackNote:
    'अभी ऑडियो उपलब्ध नहीं है — पूरा मैसेज ऊपर साफ़ लिखा है।',
  voiceUnavailableNote:
    'अभी ऑडियो उपलब्ध नहीं है — आप ऊपर पूरा मैसेज पढ़ सकते हैं।',
  voicePlaybackFailed: 'ऑडियो चल नहीं सका। कृपया दोबारा ट्राई करें या ऊपर मैसेज पढ़ें।',
  retryAudioButton: 'ऑडियो फिर से चलाएं',
  voiceDeviceNote: 'फ़ोन की हिंदी आवाज़ में सलाह सुनाई जा रही है।',
  demoModeLabel: 'डेमो उदाहरण देखें',
  demoLiveOption: 'लाइव मौसम',
  demoFogOption: 'सुबह 6:30 · घना कोहरा',
  demoClearOption: 'सुबह 10:00 · खिली धूप',
  demoActiveBanner: 'यह केवल डेमो उदाहरण (सिमुलेशन) है — असली लाइव मौसम नहीं।',
  demoExitButton: 'लाइव मौसम देखें',
  dewPointAlertTitle: 'पार्क व खुले मैदान में तेज़ कोहरा बनने का चांस',
  dewPointAlertBody: spreadC =>
    `हवा और ओस (Dew point) में सिर्फ़ ${spreadC} °C का फ़र्क है और हवा धीमी है — ज़मीन के पास कोहरा जल्दी घना हो सकता है।`,
  indoorPlanItems: [
    'घर के अंदर, बरामदे या बालकनी में 15 मिनट धीरे-धीरे टहलें',
    'कुर्सी या दीवार के सहारे हाथ-पैर की हल्की स्ट्रेचिंग करें',
    'ऊपर दिखाए सबसे साफ़ टाइम में 10–15 मिनट की छोटी वॉक रखें',
  ],
  groundTruthTitle: 'आपके घर के बाहर अभी कैसा दिख रहा है?',
  groundTruthSubtitle: 'सैटेलाइट अनुमान 10 किमी एरिया का होता है — बाहर का असली हाल यहाँ चुनें',
  groundTruthOptions: { clear: 'साफ़ रास्ता', misty: 'हल्की धुंध', dense: 'घना कोहरा' },
  groundTruthLogged: (label, timeText) => `आपने ${timeText} पर "${label}" लॉग किया — उसी हिसाब से ध्यान रखें।`,
  windowSectionTitle: 'आज सैर का बेहतर समय',
  windowAfterPrefix: timeText => `${timeText} के बाद वॉक करें`,
  windowNoneHeadline: 'आपके चुने टाइम में पूरी तरह साफ़ स्लॉट नहीं मिला',
  windowNoneDetail:
    'सुबह की चुनी हुई टाइमिंग में कोहरा और हवा दोनों एक साथ पूरी तरह साफ़ नहीं मिले।',
  windowRelativeBest: (timeText, aqi, visText) =>
    `बेहतर ऑप्शन: ${timeText} के आसपास हवा और रोशनी थोड़ी बेहतर रहेगी (${aqi} US AQI, विज़िबिलिटी ${visText})।`,
  adjustWalkTimes: 'अपना वॉक टाइम बदलें',
  outlookTitle: 'आने वाले घंटों का हाल',
  outlookSubtitle: 'आगे कब निकलना बेहतर रहेगा, एक नज़र में देखें',
  outlookSuggestedTag: 'बेहतर',
  outlookDaylightOff: 'अंधेरा',
  outlookStatusLabels: {
    favourable: 'वॉक करें',
    caution: 'ध्यान से',
    consider_later: 'रुकें',
    uncertain: 'अधूरा',
  },
  readingsSectionTitle: 'कोहरा और हवा की पूरी जानकारी',
  fogCardTitle: 'कोहरा और विज़िबिलिटी',
  fogScaleLabels: ['घना कोहरा', 'हल्की धुंध', 'साफ़ रास्ता'],
  fogMeaningDense: 'घना कोहरा — सड़क के पार या गड्ढे देख पाना मुश्किल हो सकता है।',
  fogMeaningMisty: 'हल्की धुंध — दूर से आती गाड़ियाँ और सीढ़ियाँ देर से दिख सकती हैं।',
  fogMeaningClear: 'रास्ता साफ़ दिख रहा है — चलने में कोई दिक्कत नहीं है।',
  airCardTitle: 'एयर क्वालिटी (AQI) और सांस',
  airScaleLabels: ['साफ़ हवा', 'मध्यम', 'भारी प्रदूषण'],
  airMeaningClean: 'हवा साफ़ है — खुली हवा में सांस लेना आरामदायक रहेगा।',
  airMeaningModerate: 'ठीक-ठाक हवा — भारतीय शहरों में आम है, सांस भारी लगे तो रुकें।',
  airMeaningHeavy: 'भारी प्रदूषण / धुंध — दिल और फेफड़ों पर ज़ोर पड़ सकता है, आराम से चलें या रुकें।',
  airMeaningSevere: 'बहुत खराब हवा — बाहर चलने से सांस फूल सकती है, घर में रहना बेहतर।',
  aqiLabel: 'एयर क्वालिटी (US AQI)',
  aqiScaleHint: 'US AQI स्केल भारत के CPCB स्केल से थोड़ा अलग दिखता है',
  temperatureLabel: 'तापमान',
  humidityLabel: 'नमी (Humidity)',
  tempColdHint: 'काफ़ी ठंड — टोपी, मफलर और गर्म जैकेट ज़रूर पहनें',
  tempCoolHint: 'हल्की ठंड — गर्म स्वेटर या जैकेट साथ रखें',
  tempPleasantHint: 'वॉक के लिए आरामदायक मौसम',
  tempWarmHint: 'मौसम थोड़ा गर्म है — पानी साथ रखें',
  skyLabel: 'आसमान',
  windLabel: 'हवा की स्पीड',
  dewPointLabel: 'ओस बिंदु (Dew point)',
  daylightLabel: 'दिन की रोशनी',
  pm25Label: 'PM2.5',
  yesLabel: 'हाँ',
  noLabel: 'नहीं',
  unavailableValue: 'उपलब्ध नहीं',
  aqiBands: {
    favourable: 'साफ़',
    moderate: 'मध्यम',
    high: 'खराब',
  },
  visibilityBands: {
    favourable: 'साफ़',
    limited: 'धुंध',
    low: 'घना कोहरा',
  },
  reasonsHeading: 'बाकी कारण',
  technicalDetailsToggleShow: 'अधिक मौसम डेटा व सोर्स देखें',
  technicalDetailsToggleHide: 'अधिक डेटा छुपाएं',
  freshnessHeading: 'डेटा का टाइम और सोर्स',
  forecastHourLabel: 'अनुमान का टाइम',
  weatherSourceLabel: 'मौसम डेटा मिला',
  airSourceLabel: 'AQI डेटा मिला',
  modeLabel: 'डेटा मोड',
  modes: {
    live: 'लाइव डेटा',
    historical_replay: 'पुराना डेटा',
    simulated: 'डेमो सिमुलेशन',
  },
  freshStatus: 'ताज़ा',
  staleStatus: 'पुराना (> 90 मिनट)',
  unavailableStatus: 'उपलब्ध नहीं',
  minutesAgo: minutes => `${minutes} मिनट पहले`,
  justNow: 'अभी-अभी',
  staleWarningBanner:
    'एक या अधिक डेटा सोर्स 90 मिनट से पुराने हैं, इसलिए सलाह अधूरी मानी गई है।',
  partialSourceBanner:
    'सिर्फ़ एक डेटा सोर्स मिला है; दूसरा सोर्स अभी उपलब्ध नहीं है।',
  sourcesHeading: 'डेटा सोर्स',
  limitationsHeading: 'ज़रूरी बातें',
  baselineTitle: 'पिछले 14 दिनों के औसत से तुलना',
  baselineAvgLabel: '14-दिन का औसत',
  baselineSameHourLabel: 'इस टाइम का औसत',
  baselineTodayAvgLabel: 'आज का औसत',
  baselineRangeLabel: '14-दिन की रेंज',
  baselineBetterTag: 'सामान्य से साफ़',
  baselineTypicalTag: 'इस शहर के नॉर्मल लेवल पर',
  baselineWorseTag: 'सामान्य से ज़्यादा धुंध',
  baselineBetterText: (delta, pct) =>
    `पिछले 14 दिनों के औसत से ${Math.abs(delta)} कम (${Math.abs(pct)}% बेहतर)`,
  baselineWorseText: (delta, pct) =>
    `पिछले 14 दिनों के औसत से +${delta} ज़्यादा (+${pct}%)`,
  baselineTypicalText: avg => `इस शहर के पिछले 14 दिनों के औसत (${avg}) के आसपास`,
  baselineIndiaNote:
    'भारत के कई शहरों में सर्दियों में 120–150+ AQI नॉर्मल रहता है। नियम v1 में ≤ 50 को ही पूरी तरह फ़ेवरेबल माना जाता है।',
  preferencesToggleShow: 'वॉक टाइम और तापमान की पसंद बदलें',
  preferencesToggleHide: 'सेटिंग्स छुपाएं',
  preferencesTitle: 'वॉक सेटिंग्स',
  prefStartTime: 'शुरू करने का समय',
  prefEndTime: 'खत्म करने का समय',
  prefDuration: 'वॉक का समय (मिनट)',
  prefTimeZone: 'टाइम ज़ोन',
  prefComfortToggle: 'आरामदायक तापमान रेंज सेट करें',
  prefMinTemp: 'न्यूनतम (°C)',
  prefMaxTemp: 'अधिकतम (°C)',
  prefSaveButton: 'सेटिंग्स सेव करें',
  prefSavingButton: 'सेव हो रहा है…',
  prefSavedNote: 'सेटिंग्स सेव हो गईं और मौसम अपडेट हो गया।',
  prefValidationOrder: 'शुरू करने का समय, खत्म होने से पहले का होना चाहिए।',
  prefValidationTemp: 'न्यूनतम तापमान, अधिकतम तापमान से कम या बराबर होना चाहिए।',
  loadingEnvironment: 'ताज़ा कोहरा और AQI डेटा लोड हो रहा है…',
  errorHeading: 'डेटा लोड नहीं हो सका',
  error503Message:
    'मौसम और AQI दोनों सोर्स अभी अस्थायी रूप से डाउन हैं। कृपया थोड़ी देर बाद ट्राई करें।',
  error429Message:
    'अभी बहुत ज़्यादा रिक्वेस्ट आई हैं। कृपया कुछ सेकंड रुककर फिर ट्राई करें।',
  errorNetworkMessage:
    'सर्वर से कनेक्शन नहीं हो पा रहा है। कृपया इंटरनेट चेक करें।',
  errorGenericMessage: 'डेटा लाने में दिक्कत आई। कृपया दोबारा ट्राई करें।',
  tryAgainButton: 'फिर से ट्राई करें',
  minutesUnit: 'मिनट',
  footerScopeNote:
    'सहारा सिर्फ़ मौसम और हवा के आधार पर गाइडेंस देता है — कोई मेडिकल, इमरजेंसी या बैकग्राउंड ट्रैकिंग नहीं।',
};

const en: Translations = {
  appName: 'Sahaara',
  appSubtitle: 'Winter walking companion',
  skipToContent: 'Skip to main advisory',
  mainTabsLabel: 'Main navigation',
  tabToday: 'Today',
  tabWalk: 'My Walk',
  tabFamily: 'Family',
  tabSettings: 'Settings',
  languageSwitchLabel: 'Choose language',
  hindiLabel: 'हिंदी',
  englishLabel: 'English',
  locationSectionLabel: 'Selected area',
  changeLocation: 'Change city',
  closeLocationPicker: 'Close',
  refreshData: 'Refresh',
  refreshingData: 'Refreshing…',
  chooseLocationTitle: 'Choose your city or area',
  chooseLocationIntro:
    'Pick a city or use your current location to check fog visibility, air quality, and the best time for a walk.',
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
  advisorySectionLabel: 'Current walking advisory',
  advisoryDisclaimer:
    'Environmental planning aid only — does not guarantee safety or provide medical or emergency advice.',
  advisories: {
    favourable: {
      badge: 'Favourable',
      headline: 'Walk now',
      summary:
        'Sight distance is clear and regional air pollution is lower right now. Still check traffic and footing around you before stepping out.',
    },
    caution: {
      badge: 'Use caution',
      headline: 'Be careful',
      summary:
        'There may be light mist, moderate air haze, or cooler temperatures outside. Walk gently and rest if anything feels uncomfortable.',
    },
    consider_later: {
      badge: 'Wait suggested',
      headline: 'Wait for later',
      summary:
        'Dense fog may limit how far you can see, or air pollution is heavy right now. Stepping out later in the day may feel easier.',
    },
    uncertain: {
      badge: 'Data incomplete',
      headline: 'Wait — check outside first',
      summary:
        'Recent weather or air-quality data is missing or outdated, so we cannot suggest that conditions are favourable.',
    },
  },
  voiceHeading: 'Spoken guidance',
  listenButton: 'Listen to advisory',
  pauseButton: 'Pause',
  resumeButton: 'Resume',
  replayButton: 'Play again',
  loadingVoice: 'Preparing audio…',
  voiceTextFallbackNote:
    'Audio playback isn’t available right now — the full guidance is written above.',
  voiceUnavailableNote:
    'Audio playback isn’t available right now — you can read the full guidance above.',
  voicePlaybackFailed: 'Audio could not play. Try again or read the guidance above.',
  retryAudioButton: 'Retry audio',
  voiceDeviceNote: 'Spoken aloud using your device voice.',
  demoModeLabel: 'Demo morning view',
  demoLiveOption: 'Live weather',
  demoFogOption: '6:30 AM · Dense fog',
  demoClearOption: '10:00 AM · Clear sun',
  demoActiveBanner: 'Simulated demo morning preview — not current live weather.',
  demoExitButton: 'Back to live weather',
  dewPointAlertTitle: 'Ground fog can thicken rapidly nearby',
  dewPointAlertBody: spreadC =>
    `Temperature is only ${spreadC} °C above dew point in calm air — mist near parks and open lanes may grow denser quickly.`,
  indoorPlanItems: [
    'Take a gentle 15-minute walk inside your home, courtyard, or veranda',
    'Do light seated or wall-supported calf and shoulder stretches',
    'If stepping out, keep it short (10–15 min) during the cleaner hour above',
  ],
  groundTruthTitle: 'What do you see right outside your gate?',
  groundTruthSubtitle: 'Forecast grids span ~10 km; log your street view here',
  groundTruthOptions: { clear: 'Clear path', misty: 'Light mist', dense: 'Dense fog' },
  groundTruthLogged: (label, timeText) => `You noted "${label}" at ${timeText}.`,
  windowSectionTitle: 'Best time to walk today',
  windowAfterPrefix: timeText => `Walk after ${timeText}`,
  windowNoneHeadline: 'No completely clear window in your chosen hours',
  windowNoneDetail:
    'Within your selected morning hours, fog visibility and air quality did not both stay clear together.',
  windowRelativeBest: (timeText, aqi, visText) =>
    `Cleaner option later: around ${timeText}, daylight visibility and air look better (${aqi} US AQI, ${visText} view).`,
  adjustWalkTimes: 'Change walking hours',
  outlookTitle: 'Next hours ahead',
  outlookSubtitle: 'Quick glance at how fog and air change over the next few hours',
  outlookSuggestedTag: 'Best',
  outlookDaylightOff: 'Dark',
  outlookStatusLabels: {
    favourable: 'Walk now',
    caution: 'Be careful',
    consider_later: 'Wait',
    uncertain: 'Uncertain',
  },
  readingsSectionTitle: 'Understanding today’s fog and air',
  fogCardTitle: 'Fog & how far you can see',
  fogScaleLabels: ['Dense fog', 'Misty', 'Clear view'],
  fogMeaningDense: 'Dense fog — hard to see across a street, curbs, or uneven ground.',
  fogMeaningMisty: 'Misty air — oncoming scooters and steps can appear suddenly.',
  fogMeaningClear: 'Clear view ahead — fog is not blocking sightlines.',
  airCardTitle: 'Air quality & breathing',
  airScaleLabels: ['Clean air', 'Moderate', 'Heavy pollution'],
  airMeaningClean: 'Clean air — comfortable for easy outdoor breathing.',
  airMeaningModerate: 'Moderate haze — common in Indian winters; slow down if breathless.',
  airMeaningHeavy: 'Heavy winter pollution — harder on lungs and heart; best to wait or keep short.',
  airMeaningSevere: 'Very polluted air — staying indoors or light movement inside is gentler.',
  aqiLabel: 'US AQI',
  aqiScaleHint: 'US AQI scale reads differently from India’s CPCB AQI',
  temperatureLabel: 'Temperature',
  humidityLabel: 'Humidity',
  tempColdHint: 'Cold outside — wear a cap, scarf, and warm layers',
  tempCoolHint: 'Cool morning air — carry a light sweater or jacket',
  tempPleasantHint: 'Comfortable temperature for walking',
  tempWarmHint: 'Warm outdoors — carry drinking water',
  skyLabel: 'Sky',
  windLabel: 'Wind',
  dewPointLabel: 'Dew point',
  daylightLabel: 'Daylight',
  pm25Label: 'PM2.5',
  yesLabel: 'Yes',
  noLabel: 'No',
  unavailableValue: 'Unavailable',
  aqiBands: {
    favourable: 'Clean',
    moderate: 'Moderate',
    high: 'Polluted',
  },
  visibilityBands: {
    favourable: 'Clear',
    limited: 'Misty',
    low: 'Dense fog',
  },
  reasonsHeading: 'Additional reasons',
  technicalDetailsToggleShow: 'View data sources & technical details',
  technicalDetailsToggleHide: 'Hide technical details',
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
  baselineTitle: '14-day local AQI baseline',
  baselineAvgLabel: '14-day avg',
  baselineSameHourLabel: 'Typical at this hour',
  baselineTodayAvgLabel: 'Today’s avg',
  baselineRangeLabel: '14-day range',
  baselineBetterTag: 'Cleaner than usual',
  baselineTypicalTag: 'Near typical level',
  baselineWorseTag: 'Worse than usual',
  baselineBetterText: (delta, pct) =>
    `${Math.abs(delta)} points cleaner than 14-day average (${Math.abs(pct)}% lower)`,
  baselineWorseText: (delta, pct) =>
    `+${delta} points higher than 14-day average (+${pct}%)`,
  baselineTypicalText: avg => `Near this city’s 14-day winter average (${avg})`,
  baselineIndiaNote:
    'In many Indian winter cities, 120–150+ US AQI is typical. Prototype rule v1 treats ≤ 50 as favourable.',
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
  loadingEnvironment: 'Loading fog visibility and air quality…',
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
  footerScopeNote:
    'Sahaara provides environmental guidance and foreground walking-zone reminders only — no medical advice, emergency detection, or background tracking.',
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
        ? `घना कोहरा: दृश्यता केवल ${valueText ?? '—'} मी है (500 मी से कम)।`
        : `Dense fog: visibility is only ${valueText ?? '—'} m (below 500 m).`;
    case 'LIMITED_VISIBILITY':
      return isHi
        ? `हल्का कोहरा / धुंध: दृश्यता ${valueText ?? '—'} मी है (साफ़ स्थिति के लिए 1,000 मी ज़रूरी)।`
        : `Misty visibility: ${valueText ?? '—'} m (at least 1,000 m is clearer).`;
    case 'FAVOURABLE_VISIBILITY':
      return isHi
        ? `दृश्यता साफ़ है (${valueText ?? '—'} मी)।`
        : `Clear sight distance (${valueText ?? '—'} m).`;
    case 'VISIBILITY_STALE':
      return isHi
        ? 'कोहरे और मौसम की जानकारी 90 मिनट से अधिक पुरानी हो चुकी है।'
        : 'Visibility and weather data is more than 90 minutes old.';
    case 'VISIBILITY_UNAVAILABLE':
      return isHi
        ? 'अभी दृश्यता की जानकारी उपलब्ध नहीं है।'
        : 'Visibility data is unavailable right now.';
    case 'HIGH_AQI':
      return isHi
        ? `हवा में प्रदूषण अधिक है (${valueText ?? '—'} US AQI; 100 से ऊपर सांस के लिए भारी)।`
        : `Heavy air pollution (${valueText ?? '—'} US AQI; above 100 can strain breathing).`;
    case 'MODERATE_AQI':
      return isHi
        ? `हवा मध्यम स्तर पर है (${valueText ?? '—'} US AQI; 50 से नीचे सबसे साफ़ मानी जाती है)।`
        : `Moderate air quality (${valueText ?? '—'} US AQI; 50 or lower is cleanest).`;
    case 'FAVOURABLE_AQI':
      return isHi
        ? `हवा साफ़ श्रेणी में है (${valueText ?? '—'} US AQI)।`
        : `Air quality is in the cleaner range (${valueText ?? '—'} US AQI).`;
    case 'AQI_STALE':
      return isHi
        ? 'हवा की गुणवत्ता का डेटा 90 मिनट से अधिक पुराना हो चुका है।'
        : 'Air-quality data is more than 90 minutes old.';
    case 'AQI_UNAVAILABLE':
      return isHi
        ? 'अभी हवा की गुणवत्ता का डेटा उपलब्ध नहीं है।'
        : 'Air-quality data is unavailable right now.';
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
