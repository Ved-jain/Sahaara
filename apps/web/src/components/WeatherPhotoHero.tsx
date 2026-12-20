import type { AdvisoryStatus, HourlyReading, Language } from '../api/types';
import { formatNumber, hasNumericValue } from '../utils/format';

interface WeatherPhotoHeroProps {
  status: AdvisoryStatus;
  current: HourlyReading | null;
  weatherFresh: boolean;
  airFresh: boolean;
  language: Language;
}

export function WeatherPhotoHero({
  status,
  current,
  weatherFresh,
  airFresh,
  language,
}: WeatherPhotoHeroProps) {
  const hi = language === 'hi';
  const vis = current?.visibilityM;
  const aqi = current?.usAqi;
  const temp = current?.temperatureC;
  const isNight = current?.daylight === false;

  const isFoggy = weatherFresh && hasNumericValue(vis) && vis >= 0 && vis < 1000;
  const isPolluted = airFresh && hasNumericValue(aqi) && aqi > 100;

  let photoSrc = '/weather/clear.jpg';
  let conditionLabel = hi ? 'साफ़ सुबह' : 'Clear morning';
  let altText = hi ? 'साफ़ और धूप वाली सुबह का पार्क' : 'Clear sunlit morning park';

  if (isFoggy || status === 'uncertain') {
    photoSrc = '/weather/fog.jpg';
    conditionLabel =
      hasNumericValue(vis) && vis < 500
        ? hi
          ? 'घना कोहरा'
          : 'Dense fog'
        : hi
          ? 'हल्की धुंध'
          : 'Morning mist';
    altText = hi ? 'कोहरे और धुंध से ढका पार्क' : 'Foggy morning park view';
  } else if (isPolluted) {
    photoSrc = '/weather/haze.jpg';
    conditionLabel = hi ? 'भारी धुंध व प्रदूषण' : 'Hazy polluted air';
    altText = hi ? 'दिल्ली में धुंध और प्रदूषण भरा आसमान' : 'Hazy polluted skyline in Delhi';
  } else if (isNight) {
    photoSrc = '/weather/night.jpg';
    conditionLabel = hi ? 'सूरज ढलने के बाद' : 'Evening sky';
    altText = hi ? 'शाम और रात का शांत आसमान' : 'Calm evening twilight sky';
  }

  const tempText = hasNumericValue(temp)
    ? `${formatNumber(temp, Number.isInteger(temp) ? 0 : 1)} °C`
    : null;

  return (
    <div className="relative h-44 w-full overflow-hidden rounded-2xl bg-black sm:h-52 lg:h-56">
      <img
        src={photoSrc}
        alt={altText}
        className={`h-full w-full object-cover ${photoSrc === '/weather/night.jpg' ? 'object-top' : 'object-center'}`}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent"
      />
      <div className="absolute inset-x-5 bottom-4 flex items-end justify-between gap-2 text-white">
        <p className="text-xl font-bold tracking-tight drop-shadow-sm lg:text-2xl">{conditionLabel}</p>
        {tempText ? (
          <p className="tabular-nums text-3xl font-bold leading-none drop-shadow-sm lg:text-4xl">{tempText}</p>
        ) : null}
      </div>
    </div>
  );
}
