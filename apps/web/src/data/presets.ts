export interface CityPreset {
  id: string;
  nameEn: string;
  nameHi: string;
  regionEn: string;
  regionHi: string;
  lat: number;
  lon: number;
  timeZone: string;
}

export const CITY_PRESETS: readonly CityPreset[] = [
  {
    id: 'delhi',
    nameEn: 'New Delhi (Lodhi Road)',
    nameHi: 'नई दिल्ली (लोधी रोड)',
    regionEn: 'NCR · Pre-warmed demo cell',
    regionHi: 'एनसीआर · मुख्य क्षेत्र',
    lat: 28.6,
    lon: 77.2,
    timeZone: 'Asia/Kolkata',
  },
  {
    id: 'gurugram',
    nameEn: 'Gurugram',
    nameHi: 'गुरुग्राम',
    regionEn: 'Haryana',
    regionHi: 'हरियाणा',
    lat: 28.5,
    lon: 77.0,
    timeZone: 'Asia/Kolkata',
  },
  {
    id: 'noida',
    nameEn: 'Noida',
    nameHi: 'नोएडा',
    regionEn: 'Uttar Pradesh',
    regionHi: 'उत्तर प्रदेश',
    lat: 28.6,
    lon: 77.4,
    timeZone: 'Asia/Kolkata',
  },
  {
    id: 'chandigarh',
    nameEn: 'Chandigarh',
    nameHi: 'चंडीगढ़',
    regionEn: 'Punjab & Haryana',
    regionHi: 'पंजाब व हरियाणा',
    lat: 30.7,
    lon: 76.8,
    timeZone: 'Asia/Kolkata',
  },
  {
    id: 'lucknow',
    nameEn: 'Lucknow',
    nameHi: 'लखनऊ',
    regionEn: 'Uttar Pradesh',
    regionHi: 'उत्तर प्रदेश',
    lat: 26.8,
    lon: 80.9,
    timeZone: 'Asia/Kolkata',
  },
  {
    id: 'jaipur',
    nameEn: 'Jaipur',
    nameHi: 'जयपुर',
    regionEn: 'Rajasthan',
    regionHi: 'राजस्थान',
    lat: 26.9,
    lon: 75.8,
    timeZone: 'Asia/Kolkata',
  },
  {
    id: 'varanasi',
    nameEn: 'Varanasi',
    nameHi: 'वाराणसी',
    regionEn: 'Uttar Pradesh',
    regionHi: 'उत्तर प्रदेश',
    lat: 25.3,
    lon: 83.0,
    timeZone: 'Asia/Kolkata',
  },
  {
    id: 'kolkata',
    nameEn: 'Kolkata',
    nameHi: 'कोलकाता',
    regionEn: 'West Bengal',
    regionHi: 'पश्चिम बंगाल',
    lat: 22.6,
    lon: 88.4,
    timeZone: 'Asia/Kolkata',
  },
  {
    id: 'mumbai',
    nameEn: 'Mumbai',
    nameHi: 'मुंबई',
    regionEn: 'Maharashtra',
    regionHi: 'महाराष्ट्र',
    lat: 19.1,
    lon: 72.9,
    timeZone: 'Asia/Kolkata',
  },
  {
    id: 'bengaluru',
    nameEn: 'Bengaluru',
    nameHi: 'बेंगलुरु',
    regionEn: 'Karnataka',
    regionHi: 'कर्नाटक',
    lat: 13.0,
    lon: 77.6,
    timeZone: 'Asia/Kolkata',
  },
];

export const COMMON_TIMEZONES: readonly string[] = [
  'Asia/Kolkata',
  'Asia/Kathmandu',
  'Asia/Dubai',
  'Europe/London',
  'America/New_York',
  'Australia/Sydney',
  'UTC',
];
