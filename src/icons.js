/**
 * Crisp inline SVG artwork, visual deity tiles, and offline scenic fallbacks.
 */

export function getAppEmblemSvg() {
  return `
    <svg viewBox="0 0 36 36" width="28" height="28" aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="currentColor" opacity="0.12"/>
      <path d="M18 4L14.5 10H21.5L18 4ZM11 12L8.5 16H27.5L25 12H11ZM7 18V30H14V22H22V30H29V18H7Z" fill="currentColor"/>
    </svg>
  `;
}

export const DEITY_TILES = [
  {
    id: 'char-dham-vishnu',
    title: '4/4 Char Dham & 22+ Divya Deshams',
    subtitle: 'Badrinath · Puri · Dwarka · Muktinath · Kerala · Srirangam',
    tagFilter: ['char-dham', 'divya-desham', 'vishnu'],
    iconSvg: `
      <svg viewBox="0 0 80 80" class="tile-svg" aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="#fef3c7"/>
        <path d="M25 22V48Q40 62 55 48V22" stroke="#92400e" stroke-width="5" fill="none" stroke-linecap="round"/>
        <path d="M40 22V50" stroke="#b91c1c" stroke-width="5" stroke-linecap="round"/>
      </svg>
    `,
  },
  {
    id: 'shiva-jyotirlinga',
    title: 'Shiva, Jyotirlingas & Kedarnath Link',
    subtitle: 'Kedarnath · Doleshwor · Pashupatinath · Kashi · Rameswaram',
    tagFilter: ['shiva'],
    iconSvg: `
      <svg viewBox="0 0 80 80" class="tile-svg" aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="#ffedd5"/>
        <path d="M40 16V62M30 24C30 33 50 33 50 24M26 60H54" stroke="#9a3412" stroke-width="4.5" stroke-linecap="round" fill="none"/>
        <ellipse cx="40" cy="47" rx="11" ry="13" fill="#7c2d12"/>
      </svg>
    `,
  },
  {
    id: 'devi-shakti',
    title: 'Devi & Shakti Peethas',
    subtitle: 'Vaishno Devi · Manakamana · Kalighat · Dakshineswar · Meenakshi',
    tagFilter: ['devi'],
    iconSvg: `
      <svg viewBox="0 0 80 80" class="tile-svg" aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="#fce7f3"/>
        <path d="M40 18C48 30 48 44 40 56C32 44 32 30 40 18ZM22 36C32 38 38 46 40 56C30 52 24 44 22 36ZM58 36C48 38 42 46 40 56C50 52 56 44 58 36Z" fill="#be185d"/>
      </svg>
    `,
  },
  {
    id: 'himalaya-rivers',
    title: '3D Himalayan Peaks, Lakes & Rivers',
    subtitle: 'Muktinath 3,800m · Tsomgo 3,753m · Tiger Hill · Ganga · Godavari',
    tagFilter: ['himalaya', 'river-sea'],
    iconSvg: `
      <svg viewBox="0 0 80 80" class="tile-svg" aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="#e0f2fe"/>
        <path d="M14 54L30 26L42 40L54 22L66 54Z" fill="#0369a1"/>
        <path d="M16 62Q28 56 40 62T64 62" stroke="#0284c7" stroke-width="4" fill="none" stroke-linecap="round"/>
      </svg>
    `,
  },
  {
    id: 'scenic-journeys',
    title: 'Scenic Drives, River Gorges & Mountain Flights',
    subtitle: 'Budhi Gandaki · Jomsom Flight · Pamban Bridge · Beas · Teesta',
    tagFilter: ['scenic-journey'],
    iconSvg: `
      <svg viewBox="0 0 80 80" class="tile-svg" aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="#dcfce7"/>
        <path d="M16 58C26 42 46 50 64 28" stroke="#15803d" stroke-width="5" fill="none" stroke-linecap="round"/>
        <path d="M22 24L44 26L56 18L46 31L54 36L40 32L24 36Z" fill="#0369a1"/>
      </svg>
    `,
  },
];

/**
 * Illustrated fallback scene rendered when offline or when a place lacks a direct photo.
 */
export function getScenicFallbackSvg(place) {
  const tags = place?.tags || [];
  const label = (place?.location || 'Sacred India & Nepal').slice(0, 42);

  if (tags.includes('himalaya') || place?.use3DTerrain) {
    return `
      <svg viewBox="0 0 640 360" class="scenic-svg" role="img" aria-label="Himalayan peak sanctuary illustration">
        <defs>
          <linearGradient id="himSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0f295c"/>
            <stop offset="100%" stop-color="#93c5fd"/>
          </linearGradient>
        </defs>
        <rect width="640" height="360" fill="url(#himSky)"/>
        <path d="M0 265L110 95L215 170L335 48L455 162L555 88L640 205V360H0Z" fill="#f8fafc"/>
        <path d="M0 285L140 165L270 245L400 152L535 235L640 190V360H0Z" fill="#475569"/>
        <path d="M312 248L322 194H354L364 248Z" fill="#9a3412"/>
        <path d="M332 194L338 178L344 194Z" fill="#f59e0b"/>
        <rect x="24" y="22" width="265" height="30" rx="15" fill="#0f172a" opacity="0.82"/>
        <text x="156" y="42" text-anchor="middle" fill="#ffffff" font-size="13" font-weight="bold">3D Himalayan Elevation · ${place?.elevationMeters || 3100}m</text>
      </svg>
    `;
  }

  if (tags.includes('river-sea')) {
    return `
      <svg viewBox="0 0 640 360" class="scenic-svg" role="img" aria-label="Sacred river lamps at twilight illustration">
        <defs>
          <linearGradient id="rivSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#1e1b4b"/>
            <stop offset="65%" stop-color="#7c2d12"/>
            <stop offset="100%" stop-color="#f59e0b"/>
          </linearGradient>
        </defs>
        <rect width="640" height="230" fill="url(#rivSky)"/>
        <rect y="230" width="640" height="130" fill="#0e7490"/>
        <path d="M240 230L272 108H368L400 230Z" fill="#b45309"/>
        <circle cx="170" cy="215" r="9" fill="#fde047"/>
        <circle cx="470" cy="215" r="9" fill="#fde047"/>
        <rect x="24" y="22" width="265" height="30" rx="15" fill="#0f172a" opacity="0.8"/>
        <text x="156" y="42" text-anchor="middle" fill="#fef3c7" font-size="13" font-weight="bold">${label}</text>
      </svg>
    `;
  }

  return `
    <svg viewBox="0 0 640 360" class="scenic-svg" role="img" aria-label="Heritage temple gopuram illustration">
      <defs>
        <linearGradient id="tmpSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#7c2d12"/>
          <stop offset="100%" stop-color="#fed7aa"/>
        </linearGradient>
      </defs>
      <rect width="640" height="250" fill="url(#tmpSky)"/>
      <rect y="250" width="640" height="110" fill="#451a03"/>
      <path d="M235 250L270 72H370L405 250Z" fill="#d97706" stroke="#78350f" stroke-width="3"/>
      <rect x="262" y="114" width="116" height="18" fill="#fef3c7"/>
      <rect x="255" y="152" width="130" height="18" fill="#fef3c7"/>
      <rect x="292" y="196" width="56" height="54" fill="#451a03"/>
      <rect x="24" y="22" width="265" height="30" rx="15" fill="#451a03" opacity="0.85"/>
      <text x="156" y="42" text-anchor="middle" fill="#fef3c7" font-size="13" font-weight="bold">${label}</text>
    </svg>
  `;
}
