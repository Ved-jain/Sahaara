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
  voiceUrlExpiredNote: string;
  retryAudioButton: string;
  voiceDeviceNote: string;
  demoModeLabel: string;
  demoLiveOption: string;
  demoFogOption: string;
  demoClearOption: string;
  demoActiveBanner: string;
  demoExitButton: string;
  wearCapScarf: string;
  wearSweater: string;
  wearComfortable: string;
  wearWarmHydrate: string;
  wearMaskNote: string;
  dewPointAlertTitle: string;
  dewPointAlertBody: (spreadC: string) => string;
  sightlineHeading: string;
  sightlineLabels: [string, string, string, string];
  indoorPlanTitle: string;
  indoorPlanSubtitle: string;
  indoorPlanItems: [string, string, string];
  groundTruthTitle: string;
  groundTruthSubtitle: string;
  groundTruthOptions: { clear: string; misty: string; dense: string };
  groundTruthLogged: (label: string, timeText: string) => string;
  windowSectionTitle: string;
  windowFoundHeadline: string;
  windowAfterPrefix: (timeText: string) => string;
  windowDurationLabel: string;
  windowFullStretchLabel: string;
  windowHourlyCaution: string;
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
  appSubtitle: 'सर्दियों की सैर साथी',
  skipToContent: 'मुख्य सलाह पर जाएं',
  mainTabsLabel: 'मुख्य नेविगेशन',
  tabToday: 'आज',
  tabWalk: 'मेरी सैर',
  tabFamily: 'परिवार',
  tabSettings: 'सेटिंग्स',
  languageSwitchLabel: 'भाषा चुनें',
  hindiLabel: 'हिंदी',
  englishLabel: 'English',
  locationSectionLabel: 'चुना हुआ क्षेत्र',
  changeLocation: 'शहर बदलें',
  closeLocationPicker: 'बंद करें',
  refreshData: 'ताज़ा करें',
  refreshingData: 'ताज़ा हो रहा है…',
  chooseLocationTitle: 'अपना शहर या इलाका चुनें',
  chooseLocationIntro:
    'कोहरा, हवा और सैर का सही समय जानने के लिए अपना शहर चुनें या वर्तमान स्थान उपयोग करें।',
  useCurrentLocation: 'मेरा वर्तमान स्थान उपयोग करें',
  locatingGps: 'स्थान खोजा जा रहा है…',
  popularCitiesHeading: 'प्रमुख शहर',
  customCoordinatesHeading: 'अक्षांश / देशांतर से चुनें',
  latitudeLabel: 'अक्षांश (Latitude)',
  longitudeLabel: 'देशांतर (Longitude)',
  applyCoordinates: 'इन निर्देशांकों से देखें',
  invalidCoordinatesError: 'कृपया -90 से 90 अक्षांश और -180 से 180 देशांतर दर्ज करें।',
  gpsUnsupportedError: 'यह ब्राउज़र स्थान की जानकारी प्राप्त करने का समर्थन नहीं करता। कृपया नीचे से शहर चुनें।',
  gpsPermissionError: 'स्थान की अनुमति नहीं मिली। कृपया नीचे से अपना शहर चुनें।',
  gpsUnavailableError: 'अभी आपका स्थान प्राप्त नहीं हो सका। कृपया नीचे से शहर चुनें।',
  advisorySectionLabel: 'सैर की वर्तमान सलाह',
  advisoryDisclaimer:
    'यह केवल मौसम व हवा के अनुमान पर आधारित मार्गदर्शन है, चिकित्सा या आपातकालीन सलाह नहीं।',
  advisories: {
    favourable: {
      badge: 'अनुकूल समय',
      headline: 'अभी सैर पर जाएं',
      summary:
        'कोहरा साफ़ है और हवा तुलनात्मक रूप से बेहतर है। बाहर निकलते समय अपने आसपास ट्रैफ़िक और रास्ता ज़रूर देखें।',
    },
    caution: {
      badge: 'सावधानी बरतें',
      headline: 'सावधानी से जाएं',
      summary:
        'बाहर हल्का कोहरा, मध्यम प्रदूषण या ठंड थोड़ी अधिक हो सकती है। आराम से चलें और थकान होने पर रुक जाएं।',
    },
    consider_later: {
      badge: 'इंतज़ार बेहतर',
      headline: 'अभी रुकें, बाद में जाएं',
      summary:
        'घने कोहरे से रास्ता साफ़ न दिखने या भारी वायु प्रदूषण से सांस पर ज़ोर पड़ने का अनुमान है। बाद के समय टहलना बेहतर रहेगा।',
    },
    uncertain: {
      badge: 'जानकारी अधूरी',
      headline: 'अभी रुकें — जानकारी अधूरी है',
      summary:
        'मौसम या हवा की पूरी ताज़ा जानकारी नहीं मिल सकी है। बाहर की स्थिति खुद देखकर ही निकलें।',
    },
  },
  voiceHeading: 'सुनकर समझें',
  listenButton: 'सलाह सुनें',
  pauseButton: 'रोकें',
  resumeButton: 'जारी रखें',
  replayButton: 'दोबारा सुनें',
  loadingVoice: 'आवाज़ तैयार हो रही है…',
  voiceTextFallbackNote:
    'इस समय ऑडियो उपलब्ध नहीं है — पूरा संदेश ऊपर स्पष्ट लिखा है।',
  voiceUnavailableNote:
    'इस समय ऑडियो उपलब्ध नहीं है — आप ऊपर पूरा संदेश पढ़ सकते हैं।',
  voicePlaybackFailed: 'ऑडियो चल नहीं सका। कृपया दोबारा प्रयास करें या ऊपर संदेश पढ़ें।',
  voiceUrlExpiredNote: 'ऑडियो लिंक की समय-सीमा समाप्त हो गई थी, नया ऑडियो लाया जा रहा है…',
  retryAudioButton: 'ऑडियो फिर से चलाएं',
  voiceDeviceNote: 'फ़ोन की हिंदी आवाज़ में सलाह सुनाई जा रही है।',
  demoModeLabel: 'डेमो उदाहरण देखें',
  demoLiveOption: 'लाइव मौसम',
  demoFogOption: 'सुबह 6:30 · घना कोहरा',
  demoClearOption: 'सुबह 10:00 · खिली धूप',
  demoActiveBanner: 'यह केवल उदाहरण (सिमुलेशन) है — वास्तविक ताज़ा मौसम नहीं।',
  demoExitButton: 'लाइव मौसम देखें',
  wearCapScarf: 'टोपी व मफलर पहनें',
  wearSweater: 'हल्का स्वेटर रखें',
  wearComfortable: 'सामान्य आरामदायक कपड़े',
  wearWarmHydrate: 'पानी साथ रखें',
  wearMaskNote: 'संवेदनशील हैं तो हल्का मास्क पहनें',
  dewPointAlertTitle: 'पार्क व खुले मैदान में तेज़ कोहरा बनने की संभावना',
  dewPointAlertBody: spreadC =>
    `हवा और ओस का अंतर सिर्फ ${spreadC} °C है और हवा धीमी है — ज़मीन के पास कोहरा जल्दी घना हो सकता है।`,
  sightlineHeading: 'सामने रास्ते पर आप कितनी दूर देख पाएंगे',
  sightlineLabels: ['आप (0मी)', 'बेंच (50मी)', 'गेट (200मी)', 'मोड़ (500मी+)'],
  indoorPlanTitle: 'बाहर हवा भारी हो तो आज का सरल विकल्प',
  indoorPlanSubtitle: 'रोज़ की हल्की चाल बनाए रखने के लिए घर के अंदर सुरक्षित तरीका चुनें',
  indoorPlanItems: [
    'कमरे, बरामदे या बालकनी में 15 मिनट धीरे-धीरे टहलें',
    'कुर्सी या दीवार के सहारे हाथ-पैर की हल्की स्ट्रेचिंग करें',
    'ऊपर दिखाए सबसे कम धुंध वाले समय में छोटी (10–15 मिनट) सैर ही रखें',
  ],
  groundTruthTitle: 'आपके घर के बाहर अभी कैसा दिख रहा है?',
  groundTruthSubtitle: 'सैटेलाइट अनुमान 10 किमी क्षेत्र का होता है — बाहर की असल स्थिति यहाँ चुनें',
  groundTruthOptions: { clear: 'साफ़ रास्ता', misty: 'हल्की धुंध', dense: 'घना कोहरा' },
  groundTruthLogged: (label, timeText) => `आपने ${timeText} पर "${label}" देखा — उसी अनुसार ध्यान रखें।`,
  windowSectionTitle: 'आज सैर का बेहतर समय',
  windowFoundHeadline: 'सुझाया गया समय',
  windowAfterPrefix: timeText => `${timeText} के बाद सैर करें`,
  windowDurationLabel: 'सुझाई गई अवधि',
  windowFullStretchLabel: 'अनुकूल दिन का पूरा समय',
  windowHourlyCaution:
    'प्रति-घंटे का अनुमान पूरी सैर के दौरान एक जैसी स्थिति सुनिश्चित नहीं कर सकता।',
  windowNoneHeadline: 'आपके चुने समय में पूरी तरह साफ़ अंतराल नहीं मिला',
  windowNoneDetail:
    'सुबह की चुनी हुई समय-सीमा में कोहरा और हवा दोनों एक साथ पूरी तरह साफ़ नहीं मिले।',
  windowRelativeBest: (timeText, aqi, visText) =>
    `आगे का बेहतर विकल्प: ${timeText} के आसपास हवा और रोशनी तुलनात्मक रूप से बेहतर रहेगी (${aqi} US AQI, दृश्यता ${visText})।`,
  adjustWalkTimes: 'अपना सैर समय बदलें',
  outlookTitle: 'आने वाले घंटों में बदलाव',
  outlookSubtitle: 'आगे कब निकलना बेहतर रहेगा, एक नज़र में देखें',
  outlookSuggestedTag: 'बेहतर',
  outlookDaylightOff: 'अंधेरा',
  outlookStatusLabels: {
    favourable: 'सैर करें',
    caution: 'सावधानी',
    consider_later: 'रुकें',
    uncertain: 'अस्पष्ट',
  },
  readingsSectionTitle: 'कोहरा और हवा की गहराई से समझ',
  fogCardTitle: 'कोहरा और दिखने की दूरी',
  fogScaleLabels: ['घना कोहरा', 'हल्की धुंध', 'साफ़ रास्ता'],
  fogMeaningDense: 'घना कोहरा — सड़क के पार या गड्ढे देख पाना मुश्किल हो सकता है।',
  fogMeaningMisty: 'हल्की धुंध — दूर आते वाहन और सीढ़ियाँ देर से दिख सकती हैं।',
  fogMeaningClear: 'रास्ता साफ़ दिख रहा है — चलने में दृश्यता की बाधा नहीं है।',
  airCardTitle: 'हवा और सांस की स्थिति',
  airScaleLabels: ['साफ़ हवा', 'मध्यम', 'भारी प्रदूषण'],
  airMeaningClean: 'हवा साफ़ है — खुली हवा में सांस लेना आरामदायक रहेगा।',
  airMeaningModerate: 'मध्यम हवा — भारतीय शहरों में आम है, सांस भारी लगे तो रुकें।',
  airMeaningHeavy: 'भारी प्रदूषण / धुंध — दिल और फेफड़ों पर ज़ोर पड़ सकता है, धीमे चलें या टालें।',
  airMeaningSevere: 'बहुत खराब हवा — बाहर चलने से सांस फूल सकती है, घर में रहना बेहतर।',
  aqiLabel: 'हवा सूचकांक (AQI)',
  aqiScaleHint: 'US AQI पैमाना भारत के CPCB पैमाने से थोड़ा अलग दिखता है',
  temperatureLabel: 'तापमान',
  humidityLabel: 'नमी',
  tempColdHint: 'काफ़ी ठंड — टोपी, मफलर और गर्म कपड़े ज़रूर पहनें',
  tempCoolHint: 'हल्की ठंड — गर्म स्वेटर या जैकेट साथ रखें',
  tempPleasantHint: 'सैर के लिए आरामदायक तापमान',
  tempWarmHint: 'मौसम थोड़ा गर्म है — पानी साथ रखें',
  skyLabel: 'आसमान',
  windLabel: 'हवा की गति',
  dewPointLabel: 'ओस बिंदु',
  daylightLabel: 'दिन का उजाला',
  pm25Label: 'PM2.5',
  yesLabel: 'हाँ',
  noLabel: 'नहीं',
  unavailableValue: 'उपलब्ध नहीं',
  aqiBands: {
    favourable: 'साफ़',
    moderate: 'मध्यम',
    high: 'प्रदूषित',
  },
  visibilityBands: {
    favourable: 'साफ़',
    limited: 'धुंध',
    low: 'घना कोहरा',
  },
  reasonsHeading: 'अतिरिक्त कारण',
  technicalDetailsToggleShow: 'तकनीकी डेटा, समय और स्रोत देखें',
  technicalDetailsToggleHide: 'तकनीकी विवरण छुपाएं',
  freshnessHeading: 'डेटा का समय और स्रोत',
  forecastHourLabel: 'अनुमान का समय',
  weatherSourceLabel: 'मौसम डेटा प्राप्त हुआ',
  airSourceLabel: 'वायु गुणवत्ता डेटा प्राप्त हुआ',
  modeLabel: 'डेटा प्रकार',
  modes: {
    live: 'लाइव अनुमान',
    historical_replay: 'ऐतिहासिक डेटा',
    simulated: 'सिमुलेशन डेटा',
  },
  freshStatus: 'ताज़ा',
  staleStatus: 'पुराना (> 90 मिनट)',
  unavailableStatus: 'उपलब्ध नहीं',
  minutesAgo: minutes => `${minutes} मिनट पहले`,
  justNow: 'अभी-अभी',
  staleWarningBanner:
    'एक या अधिक डेटा स्रोत 90 मिनट से अधिक पुराने हैं, इसलिए सलाह अनिश्चित मानी गई है।',
  partialSourceBanner:
    'केवल एक डेटा स्रोत से जानकारी मिली है; दूसरा स्रोत अभी उपलब्ध नहीं है।',
  sourcesHeading: 'डेटा स्रोत',
  limitationsHeading: 'महत्वपूर्ण सीमाएं',
  baselineTitle: 'पिछले 14 दिनों के स्थानीय औसत से तुलना',
  baselineAvgLabel: '14-दिन का औसत',
  baselineSameHourLabel: 'इस समय का औसत',
  baselineTodayAvgLabel: 'आज का औसत',
  baselineRangeLabel: '14-दिन की सीमा',
  baselineBetterTag: 'सामान्य से साफ़',
  baselineTypicalTag: 'इस शहर के सामान्य स्तर पर',
  baselineWorseTag: 'सामान्य से अधिक धुंध',
  baselineBetterText: (delta, pct) =>
    `पिछले 14 दिनों के औसत से ${Math.abs(delta)} कम (${Math.abs(pct)}% बेहतर)`,
  baselineWorseText: (delta, pct) =>
    `पिछले 14 दिनों के औसत से +${delta} अधिक (+${pct}%)`,
  baselineTypicalText: avg => `इस शहर के पिछले 14 दिनों के औसत (${avg}) के आसपास`,
  baselineIndiaNote:
    'भारत के कई शहरों में सर्दियों में 120–150+ AQI सामान्य रहता है। प्रोटोटाइप नियम v1 में ≤ 50 को ही पूरी तरह अनुकूल माना जाता है।',
  preferencesToggleShow: 'सैर का समय और तापमान पसंद बदलें',
  preferencesToggleHide: 'सैर की प्राथमिकताएं छुपाएं',
  preferencesTitle: 'सैर की प्राथमिकताएं',
  prefStartTime: 'शुरुआती समय',
  prefEndTime: 'अंतिम समय',
  prefDuration: 'सैर की अवधि (मिनट)',
  prefTimeZone: 'समय क्षेत्र',
  prefComfortToggle: 'आरामदायक तापमान सीमा तय करें',
  prefMinTemp: 'न्यूनतम (°C)',
  prefMaxTemp: 'अधिकतम (°C)',
  prefSaveButton: 'प्राथमिकताएं सहेजें',
  prefSavingButton: 'सहेजा जा रहा है…',
  prefSavedNote: 'प्राथमिकताएं सहेज ली गईं और अनुमान अपडेट किया गया।',
  prefValidationOrder: 'शुरुआती समय, अंतिम समय से पहले होना चाहिए।',
  prefValidationTemp: 'न्यूनतम तापमान, अधिकतम तापमान से कम या बराबर होना चाहिए।',
  loadingEnvironment: 'ताज़ा कोहरा और हवा का अनुमान लाया जा रहा है…',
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
  footerScopeNote:
    'सहारा केवल मौसम व हवा के अनुमान पर आधारित मार्गदर्शन देता है — कोई चिकित्सा, आपातकालीन या बैकग्राउंड ट्रैकिंग नहीं।',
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
  voiceUrlExpiredNote: 'The audio link expired; fetching a fresh clip…',
  retryAudioButton: 'Retry audio',
  voiceDeviceNote: 'Spoken aloud using your device voice.',
  demoModeLabel: 'Demo morning view',
  demoLiveOption: 'Live weather',
  demoFogOption: '6:30 AM · Dense fog',
  demoClearOption: '10:00 AM · Clear sun',
  demoActiveBanner: 'Simulated demo morning preview — not current live weather.',
  demoExitButton: 'Back to live weather',
  wearCapScarf: 'Cap & warm muffler',
  wearSweater: 'Light sweater / jacket',
  wearComfortable: 'Comfortable layers',
  wearWarmHydrate: 'Carry drinking water',
  wearMaskNote: 'Consider a light mask if sensitive',
  dewPointAlertTitle: 'Ground fog can thicken rapidly nearby',
  dewPointAlertBody: spreadC =>
    `Temperature is only ${spreadC} °C above dew point in calm air — mist near parks and open lanes may grow denser quickly.`,
  sightlineHeading: 'How far down the park lane you can see',
  sightlineLabels: ['You (0m)', 'Bench (50m)', 'Gate (200m)', 'Corner (500m+)'],
  indoorPlanTitle: 'Gentle option if outdoor air stays heavy',
  indoorPlanSubtitle: 'Keep your daily movement habit safe when outdoor air stays polluted',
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
  windowFoundHeadline: 'Suggested window',
  windowAfterPrefix: timeText => `Walk after ${timeText}`,
  windowDurationLabel: 'Walk duration',
  windowFullStretchLabel: 'Full favourable daylight stretch',
  windowHourlyCaution:
    'Hourly forecast sampling cannot establish conditions throughout the walk.',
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
