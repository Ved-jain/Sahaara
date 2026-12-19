import type { AdvisoryStatus } from '../api/types';
import { hasNumericValue } from '../utils/format';

interface MorningParkSceneProps {
  status: AdvisoryStatus;
  visibilityM: number | null | undefined;
  usAqi: number | null | undefined;
  daylight: boolean | null | undefined;
}

export function MorningParkScene({
  status,
  visibilityM,
  usAqi,
  daylight,
}: MorningParkSceneProps) {
  const isNight = daylight === false;
  const denseFog = hasNumericValue(visibilityM) && visibilityM < 500;
  const misty = hasNumericValue(visibilityM) && visibilityM < 1000 && visibilityM >= 500;
  const polluted = hasNumericValue(usAqi) && usAqi > 100;

  let skyTop = '#DCECE4';
  let skyBottom = '#F5E7CE';
  let groundLight = '#CFE3D3';
  let groundDark = '#A9C9B1';
  let treeBack = '#648F77';
  let treeFront = '#386A54';
  let sunColor = '#F2A93B';

  if (isNight) {
    skyTop = '#253543';
    skyBottom = '#415564';
    groundLight = '#4C6257';
    groundDark = '#374A41';
    treeBack = '#2A4036';
    treeFront = '#1E3129';
    sunColor = '#FCE6A8';
  } else if (status === 'consider_later' || denseFog) {
    skyTop = polluted && !denseFog ? '#EBDCD2' : '#DDE3E1';
    skyBottom = '#F4F1EC';
    groundLight = '#CBD5CE';
    groundDark = '#A6B6AD';
    treeBack = '#7E8F87';
    treeFront = '#566A61';
    sunColor = polluted ? '#DF8B68' : '#F2DEC0';
  } else if (status === 'caution' || misty) {
    skyTop = '#E8DFC9';
    skyBottom = '#FAF0D9';
    groundLight = '#D7DFCC';
    groundDark = '#B8C6AE';
    treeBack = '#7A967D';
    treeFront = '#4A6E57';
    sunColor = '#EAA746';
  } else if (status === 'uncertain') {
    skyTop = '#E1E0DB';
    skyBottom = '#F3F1EB';
    groundLight = '#D2D6CF';
    groundDark = '#B3B9B0';
    treeBack = '#7A837C';
    treeFront = '#545E57';
    sunColor = '#DFC48C';
  }

  const mistOpacity = denseFog ? 0.86 : misty ? 0.56 : polluted ? 0.34 : 0.12;

  return (
    <svg
      viewBox="0 0 360 118"
      preserveAspectRatio="xMidYMid slice"
      className="block h-[96px] w-full overflow-hidden rounded-xl border border-black/8"
      role="img"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sahaara-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skyTop} />
          <stop offset="100%" stopColor={skyBottom} />
        </linearGradient>
      </defs>

      {/* Sky */}
      <rect width="360" height="118" fill="url(#sahaara-sky)" />

      {/* Sun or soft moon */}
      <circle cx="288" cy="34" r={isNight ? 13 : 19} fill={sunColor} opacity={denseFog ? 0.45 : 0.92} />
      {!isNight && !denseFog ? (
        <circle cx="288" cy="34" r="28" fill={sunColor} opacity="0.18" />
      ) : null}
      {isNight ? (
        <g opacity="0.9">
          <line x1="68" y1="44" x2="68" y2="94" stroke="#2B3732" strokeWidth="3" />
          <circle cx="68" cy="42" r="5" fill="#FCE6A8" />
          <circle cx="68" cy="42" r="14" fill="#FCE6A8" opacity="0.22" />
        </g>
      ) : null}

      {/* Distant gentle park ridge */}
      <path d="M0 78 Q95 62 185 74 T360 70 L360 118 L0 118 Z" fill={groundLight} />

      {/* Background trees */}
      <g opacity={denseFog ? 0.42 : 0.85}>
        <circle cx="242" cy="59" r="18" fill={treeBack} />
        <circle cx="262" cy="63" r="14" fill={treeBack} />
        <rect x="249" y="70" width="4" height="14" rx="1.5" fill="#5D5144" />
        <circle cx="134" cy="63" r="15" fill={treeBack} />
        <rect x="132" y="72" width="4" height="12" rx="1.5" fill="#5D5144" />
      </g>

      {/* Foreground park lawn & paved morning walking path */}
      <path d="M0 86 Q125 76 230 84 T360 80 L360 118 L0 118 Z" fill={groundDark} />
      <path d="M104 118 C134 98 164 87 216 78 L234 78 C198 88 176 99 162 118 Z" fill="#EFE8DA" />

      {/* Foreground neem tree on left */}
      <g>
        <rect x="40" y="64" width="6" height="28" rx="2" fill="#5B4B3B" />
        <circle cx="43" cy="52" r="22" fill={treeFront} />
        <circle cx="58" cy="58" r="14" fill={treeFront} />
        <circle cx="28" cy="58" r="14" fill={treeBack} />
      </g>

      {/* Morning wooden park bench */}
      <g opacity={denseFog ? 0.72 : 1}>
        <rect x="206" y="83" width="38" height="4" rx="1.5" fill="#6F5139" />
        <rect x="204" y="89" width="42" height="4" rx="1.5" fill="#825F44" />
        <rect x="209" y="93" width="3.5" height="9" fill="#46372C" />
        <rect x="237" y="93" width="3.5" height="9" fill="#46372C" />
      </g>

      {/* Layered atmospheric mist veil scaled by real visibility */}
      <rect x="0" y="48" width="360" height="32" fill="#FFFFFF" opacity={mistOpacity * 0.65} />
      <ellipse cx="180" cy="78" rx="195" ry="18" fill="#FFFFFF" opacity={mistOpacity} />
      {denseFog ? (
        <ellipse cx="235" cy="96" rx="175" ry="16" fill="#FFFFFF" opacity="0.65" />
      ) : null}
    </svg>
  );
}

interface SightlineDiagramProps {
  visibilityM: number | null | undefined;
  fresh: boolean;
  labels: [string, string, string, string];
}

export function SightlineDiagram({ visibilityM, fresh, labels }: SightlineDiagramProps) {
  const validVis = fresh && hasNumericValue(visibilityM) && visibilityM >= 0 ? visibilityM : null;

  // Map real metres (0 -> 1000+) onto clear sightline stop percentage along the park lane.
  let clearEndPct = 100;
  if (validVis === null) clearEndPct = 28;
  else if (validVis < 150) clearEndPct = 22;
  else if (validVis < 500) clearEndPct = 44;
  else if (validVis < 1000) clearEndPct = 70;

  return (
    <div className="mt-3 rounded-xl border border-border bg-surface p-3">
      <div className="relative overflow-hidden rounded-lg bg-[#EAF1EC] px-2 pt-2 pb-2">
        <svg viewBox="0 0 320 56" className="h-14 w-full" aria-hidden="true">
          <defs>
            <linearGradient id="sahaara-sight-fog" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset={`${Math.max(10, clearEndPct - 18)}%`} stopColor="#FFFFFF" stopOpacity="0.06" />
              <stop offset={`${Math.min(100, clearEndPct + 8)}%`} stopColor="#F4F5F3" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#ECEFEE" stopOpacity="0.96" />
            </linearGradient>
          </defs>

          {/* Lane horizon */}
          <line x1="16" y1="44" x2="304" y2="44" stroke="#8CA697" strokeWidth="3" strokeLinecap="round" />

          {/* Stop 1: Person (0m) */}
          <circle cx="32" cy="21" r="4.5" fill="#1B5E4A" />
          <path d="M26 42 L32 27 L38 42" stroke="#1B5E4A" strokeWidth="3" strokeLinecap="round" fill="none" />

          {/* Stop 2: Bench (50m) */}
          <rect x="104" y="31" width="22" height="3.5" rx="1" fill="#6F5139" />
          <rect x="107" y="34.5" width="2.5" height="7" fill="#46372C" />
          <rect x="120" y="34.5" width="2.5" height="7" fill="#46372C" />

          {/* Stop 3: Park gate (200m) */}
          <path d="M192 42 L192 22 C192 15 212 15 212 22 L212 42" stroke="#4D685A" strokeWidth="3" fill="none" />
          <line x1="196" y1="26" x2="208" y2="26" stroke="#4D685A" strokeWidth="2" />

          {/* Stop 4: Far street tree/turn (500m+) */}
          <rect x="285" y="30" width="4" height="12" fill="#5D4B3B" />
          <circle cx="287" cy="23" r="10" fill="#4B7B62" />

          {/* Distance mist veil */}
          {clearEndPct < 98 ? (
            <rect x="0" y="0" width="320" height="56" fill="url(#sahaara-sight-fog)" />
          ) : null}
        </svg>
      </div>

      <div className="mt-2 grid grid-cols-4 gap-1 text-center text-sm font-semibold leading-snug text-ink">
        {labels.map((label, index) => {
          const dimmed =
            (index === 1 && clearEndPct < 36) ||
            (index === 2 && clearEndPct < 60) ||
            (index === 3 && clearEndPct < 88);
          return (
            <span key={label} className={dimmed ? 'text-ink-muted/75' : 'text-ink'}>
              {label}
            </span>
          );
        })}
      </div>
    </div>
  );
}
