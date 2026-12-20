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
    heading: 'वॉकिंग ज़ोन', setup: 'वॉक के लिए पार्क का सेंटर और दायरा चुनें। यह सिर्फ़ इसी फ़ोन पर सेव रहेगा।',
    latitude: 'Latitude (अक्षांश)', longitude: 'Longitude (देशांतर)', radius: 'दायरा मीटर में (50–2,000)',
    current: 'मेरी करंट लोकेशन चुनें', locating: 'लोकेशन ढूँढ़ रहे हैं…', save: 'ज़ोन सेव करें',
    saved: 'ज़ोन सेव हो गया', invalid: 'सही Latitude, Longitude और 50 से 2,000 मीटर का दायरा डालें।',
    localOnly: 'असली वॉक के समय पेज खुला होने पर ही GPS यूज़ होता है। लोकेशन डेटा इसी फ़ोन पर रहता है।',
    start: 'असली वॉक शुरू करें', end: 'वॉक खत्म करें', simulate: 'अभ्यास सैर शुरू करें',
    demo: 'डेमो वॉक · सिमुलेशन', live: 'लाइव वॉक', next: 'अगला अभ्यास GPS बिंदु',
    demoHint: 'इसमें डेमो रूट चलता है — आपका असली GPS इस्तेमाल नहीं होता।',
    awake: 'स्क्रीन ऑन (Wake lock) चालू है', awakeOff: 'स्क्रीन ऑन रखने की सुविधा चालू नहीं है',
    permission: 'लोकेशन की परमिशन नहीं मिली। ब्राउज़र में अलाउ करके फिर शुरू करें।',
    unsupported: 'लोकेशन के लिए HTTPS पेज और सपोर्टेड ब्राउज़र ज़रूरी है।',
    unavailable: 'लोकेशन नहीं मिल सकी। GPS सिग्नल का इंतज़ार है।',
    distance: 'सेंटर से दूरी', accuracy: 'GPS सटीकता', update: 'आखिरी GPS अपडेट',
    elapsed: 'टाइम', reminders: 'बाहर जाने के अलर्ट', voice: 'बाहर जाने पर आवाज़ में अलर्ट दें',
    listen: 'अलर्ट सुनें', testVoice: 'आवाज़ टेस्ट करें',
    audioUnavailable: 'ब्राउज़र की आवाज़ उपलब्ध नहीं है या ब्लॉक है। स्क्रीन पर मैसेज पढ़ें।',
    status: {
      STOPPED: 'वॉक खत्म', UNKNOWN: 'सही GPS सिग्नल का इंतज़ार', INSIDE: 'आप अपने पार्क ज़ोन के अंदर हैं',
      PENDING_EXIT: 'चेक कर रहे हैं कि आप ज़ोन से बाहर हैं या नहीं', OUTSIDE: 'आप अपने ज़ोन से बाहर हैं',
      PENDING_RETURN: 'वापसी की जाँच हो रही है',
    },
    reason: { waiting: '', boundary: 'बाउंड्री के पास GPS सिग्नल थोड़ा अनक्लियर है।', inaccurate: 'GPS सटीकता कम है।',
      stale: 'लोकेशन का नया अपडेट नहीं मिला है।', paused: 'लोकेशन अपडेट अभी रुके हैं।' },
  },
} satisfies Record<Language, unknown>;
