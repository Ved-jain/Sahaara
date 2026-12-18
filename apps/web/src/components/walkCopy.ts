import type { Language } from '../api/types';

export const departureText = {
  hi: 'आप अपने चुने हुए सैर के क्षेत्र से बाहर हैं। कृपया आसपास ध्यान दें।',
  en: 'You are outside your chosen walking area. Please check your surroundings.',
};

export const walkCopy = {
  en: {
    heading: 'Walking zone', setup: 'Choose the centre and radius for your walk. Your zone is saved on this device.',
    latitude: 'Zone latitude', longitude: 'Zone longitude', radius: 'Radius in metres (50–2,000)',
    current: 'Use my current position', locating: 'Finding your position…', save: 'Save zone',
    saved: 'Zone saved', invalid: 'Enter valid coordinates and a radius from 50 to 2,000 metres.',
    localOnly: 'GPS is used while this page is visible during a live walk. Location samples stay on this device.',
    start: 'Start live walk', end: 'End walk', simulate: 'Start simulated walk',
    demo: 'Simulated walk', live: 'Live walk', next: 'Next simulated GPS sample',
    demoHint: 'Uses a scripted route. It does not access your GPS.',
    awake: 'Screen wake lock active', awakeOff: 'Screen wake lock unavailable or inactive',
    permission: 'Location permission was denied. Allow location in your browser and start again.',
    unsupported: 'Location needs a supported browser and a secure page.',
    unavailable: 'Could not get a location fix. Waiting for GPS.',
    distance: 'Distance from centre', accuracy: 'GPS accuracy estimate', update: 'Last GPS fix',
    elapsed: 'Elapsed', reminders: 'Departure reminders', voice: 'Speak departure reminders',
    listen: 'Play departure reminder', testVoice: 'Test reminder voice',
    audioUnavailable: 'A matching device voice is unavailable or playback was blocked. Read the reminder on screen.',
    status: {
      STOPPED: 'Walk ended', UNKNOWN: 'Waiting for a reliable GPS fix', INSIDE: 'Inside your zone',
      PENDING_EXIT: 'Checking a possible departure', OUTSIDE: 'Outside your zone',
      PENDING_RETURN: 'Checking your return',
    },
    reason: { waiting: '', boundary: 'GPS is uncertain near the boundary.', inaccurate: 'GPS accuracy is too low.',
      stale: 'Location updates are stale.', paused: 'Location updates paused.' },
  },
  hi: {
    heading: 'सैर का क्षेत्र', setup: 'सैर के लिए केंद्र और त्रिज्या चुनें। क्षेत्र इसी डिवाइस पर सहेजा जाएगा।',
    latitude: 'क्षेत्र का अक्षांश', longitude: 'क्षेत्र का देशांतर', radius: 'त्रिज्या मीटर में (50–2,000)',
    current: 'मेरी वर्तमान जगह चुनें', locating: 'आपकी जगह ढूँढ़ रहे हैं…', save: 'क्षेत्र सहेजें',
    saved: 'क्षेत्र सहेजा गया', invalid: 'सही अक्षांश और देशांतर तथा 50 से 2,000 मीटर की त्रिज्या दर्ज करें।',
    localOnly: 'असली सैर के दौरान पेज खुला और दिख रहा हो, तभी GPS का इस्तेमाल होता है। स्थान की जानकारी इसी डिवाइस पर रहती है।',
    start: 'असली सैर शुरू करें', end: 'सैर समाप्त करें', simulate: 'अभ्यास सैर शुरू करें',
    demo: 'अभ्यास सैर · सिमुलेशन', live: 'असली सैर', next: 'अगला अभ्यास GPS बिंदु',
    demoHint: 'इसमें पहले से तय रास्ता इस्तेमाल होता है। आपका GPS इस्तेमाल नहीं होता।',
    awake: 'स्क्रीन चालू रखने की सुविधा सक्रिय है', awakeOff: 'स्क्रीन चालू रखने की सुविधा उपलब्ध या सक्रिय नहीं है',
    permission: 'स्थान की अनुमति नहीं मिली। ब्राउज़र में अनुमति दें और फिर शुरू करें।',
    unsupported: 'स्थान जानने के लिए समर्थित ब्राउज़र और सुरक्षित पेज ज़रूरी हैं।',
    unavailable: 'स्थान नहीं मिला। GPS का इंतज़ार है।',
    distance: 'केंद्र से दूरी', accuracy: 'GPS की अनुमानित सटीकता', update: 'आखिरी GPS अपडेट',
    elapsed: 'बीता समय', reminders: 'क्षेत्र छोड़ने की सूचनाएँ', voice: 'क्षेत्र छोड़ने पर आवाज़ में सूचना',
    listen: 'सूचना सुनें', testVoice: 'आवाज़ जाँचें',
    audioUnavailable: 'इस भाषा की आवाज़ उपलब्ध नहीं है या चल नहीं सकी। स्क्रीन पर सूचना पढ़ें।',
    status: {
      STOPPED: 'सैर समाप्त', UNKNOWN: 'सटीक GPS जानकारी का इंतज़ार', INSIDE: 'आप अपने क्षेत्र में हैं',
      PENDING_EXIT: 'जाँच रहे हैं कि आप क्षेत्र से बाहर हैं या नहीं', OUTSIDE: 'आप अपने क्षेत्र के बाहर हैं',
      PENDING_RETURN: 'आपकी वापसी की जाँच हो रही है',
    },
    reason: { waiting: '', boundary: 'सीमा के पास GPS की जानकारी स्पष्ट नहीं है।', inaccurate: 'GPS की सटीकता कम है।',
      stale: 'स्थान की नई जानकारी नहीं मिली है।', paused: 'स्थान के अपडेट रुके हैं।' },
  },
} satisfies Record<Language, unknown>;
