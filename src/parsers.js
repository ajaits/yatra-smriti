/**
 * Pure client-side parsers, milestone calculators, and itinerary extractors
 * for Yatra Smriti (shared between the PWA and Node.js test suite).
 */

export const SACRED_GAZETTEER = [
  { key: 'badrinath', name: 'Badrinath Temple (Divya Desham)', location: 'Chamoli, Uttarakhand', deity: 'Vishnu (Badri Vishal)', lat: 30.7433, lng: 79.4938, use3DTerrain: true, elevationMeters: 3133 },
  { key: 'kedarnath', name: 'Kedarnath Jyotirlinga Temple', location: 'Rudraprayag, Uttarakhand', deity: 'Shiva Jyotirlinga', lat: 30.7352, lng: 79.0669, use3DTerrain: true, elevationMeters: 3583 },
  { key: 'haridwar', name: 'Haridwar — Har-Ki-Pauri & Ganga Arati', location: 'Haridwar, Uttarakhand', deity: 'Ganga Devi', lat: 29.9567, lng: 78.1710, use3DTerrain: false, elevationMeters: 314 },
  { key: 'rishikesh', name: 'Rishikesh — Bharata Temple & Ganga', location: 'Rishikesh, Uttarakhand', deity: 'Vishnu / Ganga', lat: 30.1079, lng: 78.2932, use3DTerrain: true, elevationMeters: 372 },
  { key: 'varanasi', alias: ['kashi', 'banaras'], name: 'Varanasi — Kashi Vishwanath & Ganga Ghats', location: 'Varanasi, Uttar Pradesh', deity: 'Shiva Jyotirlinga', lat: 25.3109, lng: 83.0107, use3DTerrain: false, elevationMeters: 80 },
  { key: 'ayodhya', name: 'Ayodhya — Sri Ram Janmabhoomi', location: 'Ayodhya, Uttar Pradesh', deity: 'Vishnu / Sri Rama', lat: 26.7956, lng: 82.1944, use3DTerrain: false, elevationMeters: 93 },
  { key: 'prayagraj', alias: ['allahabad', 'triveni'], name: 'Prayagraj — Triveni Sangam', location: 'Prayagraj, Uttar Pradesh', deity: 'Sacred Confluence', lat: 25.4358, lng: 81.8463, use3DTerrain: false, elevationMeters: 98 },
  { key: 'gaya', name: 'Gaya — Sri Vishnupad Temple', location: 'Gaya, Bihar', deity: 'Vishnu (Sri Vishnupad)', lat: 24.7779, lng: 85.0079, use3DTerrain: false, elevationMeters: 111 },
  { key: 'puri', alias: ['jagannath'], name: 'Shree Jagannath Temple', location: 'Puri, Odisha', deity: 'Vishnu / Jagannath (East Char Dham)', lat: 19.8049, lng: 85.8179, use3DTerrain: false, elevationMeters: 10 },
  { key: 'konark', name: 'Konark Sun Temple', location: 'Konark, Odisha', deity: 'Surya Dev', lat: 19.8876, lng: 86.0945, use3DTerrain: false, elevationMeters: 8 },
  { key: 'dwarka', alias: ['dwaraka'], name: 'Dwarka — Sri Dwarkadhish Temple', location: 'Dwarka, Gujarat', deity: 'Vishnu / Krishna (West Char Dham)', lat: 22.2376, lng: 68.9674, use3DTerrain: false, elevationMeters: 10 },
  { key: 'somnath', name: 'Somnath Jyotirlinga Temple', location: 'Prabhas Patan, Gujarat', deity: 'Shiva Jyotirlinga', lat: 20.8880, lng: 70.4013, use3DTerrain: false, elevationMeters: 12 },
  { key: 'rameswaram', alias: ['rameshwaram'], name: 'Rameswaram — Ramanathaswamy Jyotirlinga', location: 'Rameswaram Island, Tamil Nadu', deity: 'Shiva Jyotirlinga (South Char Dham)', lat: 9.2881, lng: 79.3174, use3DTerrain: false, elevationMeters: 10 },
  { key: 'madurai', name: 'Madurai Meenakshi Amman Temple', location: 'Madurai, Tamil Nadu', deity: 'Devi Meenakshi', lat: 9.9195, lng: 78.1193, use3DTerrain: false, elevationMeters: 134 },
  { key: 'srirangam', name: 'Srirangam Sri Ranganathaswamy Temple', location: 'Tiruchirappalli, Tamil Nadu', deity: 'Vishnu (Divya Desham #1)', lat: 10.8625, lng: 78.6897, use3DTerrain: false, elevationMeters: 85 },
  { key: 'kumbakonam', name: 'Kumbakonam — Sri Sarangapani Temple', location: 'Thanjavur, Tamil Nadu', deity: 'Vishnu (Divya Desham)', lat: 10.9596, lng: 79.3755, use3DTerrain: false, elevationMeters: 26 },
  { key: 'thanjavur', name: 'Thanjavur Brihadeeswarar Temple', location: 'Thanjavur, Tamil Nadu', deity: 'Shiva (UNESCO Heritage)', lat: 10.7828, lng: 79.1318, use3DTerrain: false, elevationMeters: 59 },
  { key: 'kanchipuram', name: 'Kanchipuram Ancient Temples', location: 'Kanchipuram, Tamil Nadu', deity: 'Shiva, Devi & Vishnu', lat: 12.8342, lng: 79.7036, use3DTerrain: false, elevationMeters: 83 },
  { key: 'kanyakumari', name: 'Kanyakumari — Vivekananda Rock & Amman Temple', location: 'Kanyakumari, Tamil Nadu', deity: 'Devi Kanyakumari', lat: 8.0780, lng: 77.5554, use3DTerrain: false, elevationMeters: 10 },
  { key: 'trivandrum', alias: ['thiruvananthapuram', 'padmanabhaswamy'], name: 'Sri Ananta Padmanabha Swamy Temple', location: 'Thiruvananthapuram, Kerala', deity: 'Vishnu (Divya Desham)', lat: 8.4828, lng: 76.9436, use3DTerrain: false, elevationMeters: 20 },
  { key: 'guruvayur', alias: ['guruvayoor'], name: 'Guruvayur Sri Krishna Temple', location: 'Guruvayur, Kerala', deity: 'Vishnu / Krishna', lat: 10.5945, lng: 76.0390, use3DTerrain: false, elevationMeters: 15 },
  { key: 'tirupati', alias: ['tirumala'], name: 'Tirumala Sri Venkateswara Temple', location: 'Tirumala, Andhra Pradesh', deity: 'Vishnu / Venkateswara (Divya Desham)', lat: 13.6833, lng: 79.3472, use3DTerrain: true, elevationMeters: 853 },
  { key: 'bhadrachalam', name: 'Bhadrachalam — Sri Vaikuntha Rama Temple', location: 'Bhadrachalam, Telangana', deity: 'Vishnu / Sri Rama', lat: 17.6688, lng: 80.8936, use3DTerrain: false, elevationMeters: 50 },
  { key: 'mangalagiri', name: 'Mangalagiri — Sri Panakala Narasimha Temple', location: 'Guntur, Andhra Pradesh', deity: 'Vishnu / Narasimha', lat: 16.4368, lng: 80.5681, use3DTerrain: true, elevationMeters: 250 },
  { key: 'vijayawada', alias: ['vijaywada'], name: 'Vijayawada — Sri Kanaka Durga Temple', location: 'Vijayawada, Andhra Pradesh', deity: 'Devi Kanaka Durga', lat: 16.5153, lng: 80.6061, use3DTerrain: true, elevationMeters: 180 },
  { key: 'ahobilam', name: 'Ahobilam — Nava Narasimha Kshetras', location: 'Nallamala Hills, Andhra Pradesh', deity: 'Vishnu / Narasimha (Divya Desham)', lat: 15.1342, lng: 78.7128, use3DTerrain: true, elevationMeters: 450 },
  { key: 'srisailam', name: 'Srisailam — Mallikarjuna Jyotirlinga', location: 'Nandyal, Andhra Pradesh', deity: 'Shiva Jyotirlinga', lat: 16.0733, lng: 78.8687, use3DTerrain: true, elevationMeters: 457 },
  { key: 'muktinath', alias: ['mukthinath', 'jomsom'], name: 'Muktinath Temple (Divya Desham #106)', location: 'Mustang, Nepal', deity: 'Vishnu (Sri Mukti Narayana)', lat: 28.8167, lng: 83.8713, use3DTerrain: true, elevationMeters: 3800 },
  { key: 'pashupatinath', alias: ['pashupathinath', 'kathmandu'], name: 'Pashupatinath Temple', location: 'Kathmandu, Nepal', deity: 'Shiva (Pashupatinath)', lat: 27.7104, lng: 85.3487, use3DTerrain: false, elevationMeters: 1300 },
  { key: 'manakamana', name: 'Manakamana Devi Temple', location: 'Gorkha, Nepal', deity: 'Devi Bhagawati', lat: 27.9058, lng: 84.5835, use3DTerrain: true, elevationMeters: 1302 },
  { key: 'vaishno devi', alias: ['vaishnodevi', 'katra'], name: 'Mata Vaishno Devi Bhawan', location: 'Katra, Jammu & Kashmir', deity: 'Devi Shakti', lat: 33.0308, lng: 74.9490, use3DTerrain: true, elevationMeters: 1585 },
  { key: 'amritsar', alias: ['golden temple', 'harmandir'], name: 'Sri Harmandir Sahib (Golden Temple)', location: 'Amritsar, Punjab', deity: 'Sikh Heritage', lat: 31.6200, lng: 74.8765, use3DTerrain: false, elevationMeters: 234 },
  { key: 'kurukshetra', name: 'Kurukshetra — Brahma Sarovar & Jyotisar', location: 'Kurukshetra, Haryana', deity: 'Bhagavad Gita Heritage', lat: 29.9695, lng: 76.8364, use3DTerrain: false, elevationMeters: 260 },
  { key: 'shimla', name: 'Shimla — Jakhoo Hanuman Temple & Ridge', location: 'Shimla, Himachal Pradesh', deity: 'Sri Hanuman', lat: 31.1048, lng: 77.1734, use3DTerrain: true, elevationMeters: 2276 },
  { key: 'manali', name: 'Manali — Hadimba Devi Temple', location: 'Manali, Himachal Pradesh', deity: 'Devi Hadimba', lat: 32.2484, lng: 77.1806, use3DTerrain: true, elevationMeters: 2050 },
  { key: 'tsomgo', alias: ['tshongu', 'changu'], name: 'Tsomgo (Changu) Glacial Lake', location: 'East Sikkim, Sikkim', deity: 'Sacred Glacial Lake', lat: 27.3742, lng: 88.7618, use3DTerrain: true, elevationMeters: 3753 },
  { key: 'darjeeling', alias: ['tiger hill'], name: 'Darjeeling & Tiger Hill Sunrise', location: 'Darjeeling, West Bengal', deity: 'Eastern Himalayas', lat: 26.9949, lng: 88.2847, use3DTerrain: true, elevationMeters: 2590 },
  { key: 'ujjain', name: 'Ujjain — Mahakaleshwar Jyotirlinga', location: 'Ujjain, Madhya Pradesh', deity: 'Shiva Jyotirlinga', lat: 23.1828, lng: 75.7682, use3DTerrain: false, elevationMeters: 494 },
  { key: 'kollur', alias: ['mookambika'], name: 'Kollur Mookambika Temple', location: 'Udupi, Karnataka', deity: 'Devi Mookambika', lat: 13.8644, lng: 74.8147, use3DTerrain: true, elevationMeters: 165 },
  { key: 'udupi', name: 'Udupi Sri Krishna Matha', location: 'Udupi, Karnataka', deity: 'Vishnu / Krishna', lat: 13.3409, lng: 74.7520, use3DTerrain: false, elevationMeters: 27 },
  { key: 'shirdi', name: 'Shirdi Sai Baba Samadhi Mandir', location: 'Shirdi, Maharashtra', deity: 'Sri Sai Baba', lat: 19.7668, lng: 74.4774, use3DTerrain: false, elevationMeters: 504 },
  { key: 'chidambaram', name: 'Chidambaram Thillai Nataraja & Govindaraja', location: 'Chidambaram, Tamil Nadu', deity: 'Shiva & Vishnu (Divya Desham #32)', lat: 11.3992, lng: 79.6935, use3DTerrain: false, elevationMeters: 10 },
  { key: 'hampi', name: 'Hampi — Virupaksha & Vittala Stone Chariot', location: 'Hampi, Karnataka', deity: 'Shiva & Vishnu', lat: 15.3350, lng: 76.4600, use3DTerrain: false, elevationMeters: 467 },
  { key: 'mathura', alias: ['vrindavan', 'banke bihari'], name: 'Mathura & Vrindavan — Banke Bihari & Prem Mandir', location: 'Mathura–Vrindavan, Uttar Pradesh', deity: 'Vishnu / Radha Krishna', lat: 27.5724, lng: 77.6719, use3DTerrain: false, elevationMeters: 174 },
  { key: 'kamakhya', name: 'Kamakhya Devi Temple (Nilachal Hill)', location: 'Guwahati, Assam', deity: 'Devi Kamakhya (Shakti Peetha)', lat: 26.1665, lng: 91.7055, use3DTerrain: true, elevationMeters: 230 },
  { key: 'statue of unity', alias: ['kevadia', 'ekta nagar'], name: 'Statue of Unity (Sardar Vallabhbhai Patel, 182m)', location: 'Ekta Nagar, Gujarat', deity: 'National Unity Memorial', lat: 21.8380, lng: 73.7191, use3DTerrain: false, elevationMeters: 182 },
  { key: 'kailash', alias: ['mansarovar'], name: 'Mount Kailash & Lake Mansarovar', location: 'Ngari Plateau, Western Tibet', deity: 'Shiva (Eternal Abode)', lat: 31.0675, lng: 81.3119, use3DTerrain: true, elevationMeters: 4590 },
];

/**
 * Parse RFC-4180 CSV text into an array of row arrays.
 * @param {string} text
 * @returns {string[][]}
 */
export function parseCsv(text) {
  if (!text) return [];
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

/**
 * Extract Google Sheets ID from a full URL or validate a raw ID string.
 * @param {string} input
 * @returns {string|null}
 */
export function extractSheetId(input) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{20,})/);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{25,}$/.test(trimmed)) return trimmed;
  return null;
}

/**
 * Extract an 11-character YouTube video ID from watch/shorts/youtu.be/embed URLs.
 * @param {string} url
 * @returns {string}
 */
export function extractYouTubeId(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  const patterns = [
    /[?&]v=([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})/,
    /youtube-nocookie\.com\/embed\/([A-Za-z0-9_-]{11})/,
  ];
  for (const pat of patterns) {
    const m = trimmed.match(pat);
    if (m) return m[1];
  }
  return '';
}

/**
 * Compute spiritual milestones & statistics from the current trips and places.
 * @param {Array} trips
 * @param {Array} places
 */
export function computeMilestones(trips = [], places = []) {
  const visitedPlaces = places.filter((p) => p.visited !== false);
  const charDhams = new Set();
  const uniqueDivyaDeshams = new Set();
  let himalayan3DPlaces = 0;

  for (const p of visitedPlaces) {
    const lower = `${p.name || ''} ${p.deity || ''} ${p.location || ''}`.toLowerCase();
    if (p.use3DTerrain) himalayan3DPlaces += 1;

    if (lower.includes('badrinath temple') || (lower.includes('badrinath') && lower.includes('char dham'))) {
      charDhams.add('Badrinath');
    }
    if (lower.includes('jagannath') && lower.includes('puri')) {
      charDhams.add('Puri Jagannath');
    }
    if (lower.includes('rameswaram') || lower.includes('ramanathaswamy')) {
      charDhams.add('Rameswaram');
    }
    if (lower.includes('dwarkadhish') || (lower.includes('dwarka') && lower.includes('char dham'))) {
      charDhams.add('Dwarka');
    }

    if (lower.includes('divya desham')) {
      // Canonical shrine key so Padmanabhaswamy or Srirangam are not double-counted
      const base = (p.name || '')
        .toLowerCase()
        .replace(/\(.*?\)/g, '')
        .split('—')[0]
        .trim();
      const canonical = base.includes('padmanabha')
        ? 'padmanabhaswamy'
        : base.includes('srirangam')
          ? 'srirangam'
          : base.includes('thirumittakode')
            ? 'thirumittakode'
            : base.includes('thiruvananthapuram')
              ? 'padmanabhaswamy'
              : base;
      uniqueDivyaDeshams.add(canonical);
    }
  }

  const datedTrips = trips.filter((t) => t.dated !== false && t.yearMonth && t.yearMonth.toLowerCase() !== 'date tbd').length;
  const timelessTrips = trips.length - datedTrips;

  const circuits = [];
  if (charDhams.size === 4) circuits.push('4/4 India Char Dham Complete');
  const namesBlob = visitedPlaces.map((p) => (p.name || '').toLowerCase()).join(' | ');
  if (namesBlob.includes('kedarnath') && namesBlob.includes('doleshwor')) {
    circuits.push('Kedarnath ↔ Doleshwor Link');
  }
  if (namesBlob.includes('thirunavaya') && namesBlob.includes('tirupatisaram')) {
    circuits.push('13/13 Malainadu Divya Deshams');
  }
  if (namesBlob.includes('srirangapatna') && namesBlob.includes('indalur')) {
    circuits.push('Pancha Ranga Kshetras');
  }
  if (namesBlob.includes('mangalagiri') && namesBlob.includes('vadapalli') && namesBlob.includes('matapalli')) {
    circuits.push('Pancha Narasimha Kshetras');
  }
  if (namesBlob.includes('triprayar') && namesBlob.includes('koodalmanikyam')) {
    circuits.push('4/4 Nalambalam Shrines');
  }

  return {
    totalTrips: trips.length,
    datedTrips,
    timelessTrips,
    totalPlaces: places.length,
    visitedPlacesCount: visitedPlaces.length,
    virtualPlacesCount: places.length - visitedPlaces.length,
    himalayan3DPlaces,
    charDhamsVisited: {
      count: charDhams.size,
      total: 4,
      names: Array.from(charDhams),
    },
    divyaDeshamsCount: uniqueDivyaDeshams.size,
    circuits,
  };
}

/**
 * Compute normalized tags for a place row.
 */
export function computePlaceTags(name = '', deity = '', location = '', use3D = false) {
  const blob = `${name} ${deity} ${location}`.toLowerCase();
  const tags = [];
  if (['char dham', 'badrinath temple', 'jagannath', 'dwarkadhish', 'rameswaram'].some((k) => blob.includes(k))) {
    tags.push('char-dham');
  }
  if (blob.includes('divya desham')) tags.push('divya-desham');
  if (['shiva', 'jyotirlinga', 'kedarnath', 'doleshwor', 'pashupatinath', 'kashi vishwanath', 'lingaraj', 'mahadeva', 'vadakkunnathan', 'brihadeeswarar', 'rameswaram'].some((k) => blob.includes(k))) {
    tags.push('shiva');
  }
  if (['vishnu', 'krishna', 'rama', 'narasimha', 'ranganatha', 'sarangapani', 'padmanabha', 'guruvayur', 'muktinath', 'badrinath', 'dwarka', 'jagannath', 'vishnupad', 'budhanilkantha'].some((k) => blob.includes(k))) {
    tags.push('vishnu');
  }
  if (['devi', 'kali', 'durga', 'bhagavathy', 'meenakshi', 'vaishno', 'manakamana', 'bindhyabasini', 'chottanikkara', 'hadimba', 'kanyakumari'].some((k) => blob.includes(k))) {
    tags.push('devi');
  }
  if (use3D || ['himalaya', 'mustang', 'kedarnath', 'badrinath', 'tsomgo', 'tiger hill', 'manali', 'shimla', 'pokhara', 'sikkim'].some((k) => blob.includes(k))) {
    tags.push('himalaya');
  }
  if (['ganga', 'godavari', 'pamban', 'triveni', 'phewa', 'lake', 'sangam', 'har-ki-pauri', 'sarovar'].some((k) => blob.includes(k))) {
    tags.push('river-sea');
  }
  if (['flight', 'rail loop', 'gorge drive', 'budhi gandaki', 'jomsom', 'pamban sea', 'island trail', 'riverbank', 'doli', 'pony', 'palki', 'boat ride', 'ganga aarti', 'statue of unity'].some((k) => blob.includes(k))) {
    tags.push('scenic-journey');
  }
  return tags.length > 0 ? tags : ['heritage'];
}

/**
 * Convert raw CSV rows from Yatras + Places Extracted tabs into clean trip/place objects.
 * @param {string[][]} yatrasRows
 * @param {string[][]} placesRows
 */
export function rowsToTripsAndPlaces(yatrasRows, placesRows) {
  if (!yatrasRows?.length || !placesRows?.length) {
    throw new Error('Both Yatras and Places Extracted sheets need a header row and at least one entry.');
  }

  const normalizeHeader = (arr) => arr.map((h) => h.trim().toLowerCase());
  const yHdr = normalizeHeader(yatrasRows[0]);
  const pHdr = normalizeHeader(placesRows[0]);

  const yIdx = {
    id: yHdr.findIndex((h) => h.includes('yatra id')),
    name: yHdr.findIndex((h) => h.includes('yatra name')),
    yearMonth: yHdr.findIndex((h) => h.includes('year-month')),
    startDate: yHdr.findIndex((h) => h.includes('start date')),
    endDate: yHdr.findIndex((h) => h.includes('end date')),
    operator: yHdr.findIndex((h) => h.includes('operator')),
    websiteUrl: yHdr.findIndex((h) => h.includes('website') || h.includes('url')),
    region: yHdr.findIndex((h) => h.includes('region')),
    notes: yHdr.findIndex((h) => h.includes('notes')),
  };

  const pIdx = {
    yatraId: pHdr.findIndex((h) => h.includes('yatra id')),
    dayLabel: pHdr.findIndex((h) => h.includes('day') || h.includes('visit date')),
    stopNumber: pHdr.findIndex((h) => h.includes('stop')),
    name: pHdr.findIndex((h) => h.includes('sacred place')),
    location: pHdr.findIndex((h) => h.includes('city') || h.includes('district') || h.includes('state')),
    deity: pHdr.findIndex((h) => h.includes('deity')),
    lat: pHdr.findIndex((h) => h.includes('latitude')),
    lng: pHdr.findIndex((h) => h.includes('longitude')),
    use3d: pHdr.findIndex((h) => h.includes('3d')),
    season: pHdr.findIndex((h) => h.includes('season')),
    story: pHdr.findIndex((h) => h.includes('story') || h.includes('purana')),
    photo: pHdr.findIndex((h) => h.includes('photo')),
    video: pHdr.findIndex((h) => h.includes('youtube') || h.includes('video')),
  };

  const getCell = (row, idx) => (idx >= 0 && idx < row.length ? (row[idx] || '').trim() : '');

  const placesByTrip = new Map();
  const places = [];
  for (const row of placesRows.slice(1)) {
    const yatraId = getCell(row, pIdx.yatraId);
    const placeName = getCell(row, pIdx.name);
    if (!yatraId || !placeName) continue;
    const stopNumber = Number.parseInt(getCell(row, pIdx.stopNumber) || '1', 10) || 1;
    const lat = Number.parseFloat(getCell(row, pIdx.lat));
    const lng = Number.parseFloat(getCell(row, pIdx.lng));
    if (Number.isNaN(lat) || Number.isNaN(lng)) continue;
    const use3DTerrain = getCell(row, pIdx.use3d).toLowerCase() === 'yes';
    const deity = getCell(row, pIdx.deity);
    const location = getCell(row, pIdx.location);
    const videoUrl = getCell(row, pIdx.video);
    const photoUrl = getCell(row, pIdx.photo);

    const place = {
      id: `${yatraId}-${stopNumber}`,
      yatraId,
      dayLabel: getCell(row, pIdx.dayLabel),
      stopNumber,
      name: placeName,
      location,
      deity,
      lat,
      lng,
      use3DTerrain,
      elevationMeters: use3DTerrain ? 1500 : 50,
      seasonContext: getCell(row, pIdx.season),
      story: getCell(row, pIdx.story),
      photoUrl,
      videoUrl,
      youtubeId: extractYouTubeId(videoUrl),
      tags: computePlaceTags(placeName, deity, location, use3DTerrain),
    };
    places.push(place);
    if (!placesByTrip.has(yatraId)) placesByTrip.set(yatraId, []);
    placesByTrip.get(yatraId).push(place);
  }

  const trips = [];
  for (const row of yatrasRows.slice(1)) {
    const yatraId = getCell(row, yIdx.id);
    const tripName = getCell(row, yIdx.name);
    if (!yatraId || !tripName || tripName.toLowerCase().startsWith('add your next yatra')) continue;
    const tripPlaces = placesByTrip.get(yatraId) || [];
    const yearMonth = getCell(row, yIdx.yearMonth) || 'Date TBD';
    const heroPhotoUrl = tripPlaces.find((p) => p.photoUrl)?.photoUrl || '';
    const featuredVideoUrl = tripPlaces.find((p) => p.videoUrl)?.videoUrl || '';

    trips.push({
      id: yatraId,
      name: tripName,
      yearMonth,
      startDate: getCell(row, yIdx.startDate),
      endDate: getCell(row, yIdx.endDate),
      dated: yearMonth.toLowerCase() !== 'date tbd',
      operator: getCell(row, yIdx.operator),
      websiteUrl: getCell(row, yIdx.websiteUrl),
      region: getCell(row, yIdx.region),
      notes: getCell(row, yIdx.notes),
      placeCount: tripPlaces.length,
      has3DTerrain: tripPlaces.some((p) => p.use3DTerrain),
      heroPhotoUrl,
      featuredVideoUrl,
      badges: [],
    });
  }

  const tripMap = new Map(trips.map((t) => [t.id, t]));
  for (const p of places) {
    const parent = tripMap.get(p.yatraId);
    if (parent) {
      p.yatraName = parent.name;
      if (!p.photoUrl && parent.heroPhotoUrl) {
        p.fallbackPhotoUrl = parent.heroPhotoUrl;
      }
    }
  }

  return { trips, places };
}

/**
 * Parse a pasted Gmail booking email, itinerary, or .mbox snippet completely
 * offline in the browser, matching sacred destinations without storing PNRs.
 * @param {string} rawText
 */
export function parseItineraryOrEmailText(rawText) {
  if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Please paste an email confirmation, tour itinerary, or .mbox snippet.');
  }

  const clean = rawText.trim();
  const lower = clean.toLowerCase();

  // Try to detect dates (YYYY-MM-DD, DD.MM.YYYY, DD-Mon-YYYY, or Month DD, YYYY)
  let yearMonth = 'Date TBD';
  let startDate = '';
  const isoMatch = clean.match(/\b(20\d{2}|19\d{2})-(\d{2})-(\d{2})\b/);
  const dotMatch = clean.match(/\b(\d{2})\.(\d{2})\.(20\d{2})\b/);
  const monthNames = {
    jan: '01', january: '01', feb: '02', february: '02', mar: '03', march: '03',
    apr: '04', april: '04', may: '05', jun: '06', june: '06', jul: '07', july: '07',
    aug: '08', august: '08', sep: '09', sept: '09', september: '09',
    oct: '10', october: '10', nov: '11', november: '11', dec: '12', december: '12',
  };
  const namedDate = clean.match(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(20\d{2}|19\d{2})\b/i,
  );

  if (isoMatch) {
    startDate = isoMatch[0];
    yearMonth = `${isoMatch[1]}-${isoMatch[2]}`;
  } else if (dotMatch) {
    startDate = `${dotMatch[3]}-${dotMatch[2]}-${dotMatch[1]}`;
    yearMonth = `${dotMatch[3]}-${dotMatch[2]}`;
  } else if (namedDate) {
    const mm = monthNames[namedDate[1].toLowerCase()] || '01';
    const dd = namedDate[2].padStart(2, '0');
    startDate = `${namedDate[3]}-${mm}-${dd}`;
    yearMonth = `${namedDate[3]}-${mm}`;
  }

  // Extract operator email/domain without storing personal PNRs or phone numbers
  const emailMatch = clean.match(/\b[a-zA-Z0-9._%+-]+@(tirthayatra\.org|adigasyatra\.com|nirmalatravels\.com|irctc\.co\.in|makemytrip\.com)\b/i);
  let operator = emailMatch ? emailMatch[0] : 'Imported Local Itinerary';
  if (!emailMatch) {
    if (lower.includes('tirtha yatra')) operator = 'Tirtha Yatra';
    else if (lower.includes('adigas')) operator = 'Adigas Yatra';
    else if (lower.includes('nirmala travels')) operator = 'Nirmala Travels';
    else if (lower.includes('irctc')) operator = 'IRCTC Rail';
  }

  // Match known shrines from gazetteer in order of first appearance in text
  const found = [];
  for (const entry of SACRED_GAZETTEER) {
    const keys = [entry.key, ...(entry.alias || [])];
    let bestPos = Infinity;
    for (const k of keys) {
      const idx = lower.indexOf(k);
      if (idx !== -1 && idx < bestPos) bestPos = idx;
    }
    if (bestPos < Infinity) {
      found.push({ pos: bestPos, entry });
    }
  }
  found.sort((a, b) => a.pos - b.pos);

  // Derive a clean trip title from the first non-empty line or matched places
  const firstLine = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 4 && !l.startsWith('From ') && !l.includes('@'));
  const titleBase = firstLine && firstLine.length <= 72
    ? firstLine
    : found.length > 0
      ? `${found.slice(0, 3).map((f) => f.entry.name.split('—')[0].trim()).join(' · ')} Yatra`
      : 'Personal Pilgrimage Import';

  const slug = titleBase
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32) || 'custom-yatra';
  const yatraId = `${slug}-${Date.now().toString(36)}`;

  const places = found.map((item, i) => ({
    id: `${yatraId}-${i + 1}`,
    yatraId,
    yatraName: titleBase,
    dayLabel: startDate ? `Imported · ${startDate}` : 'Imported Stop',
    stopNumber: i + 1,
    name: item.entry.name,
    location: item.entry.location,
    deity: item.entry.deity,
    lat: item.entry.lat,
    lng: item.entry.lng,
    use3DTerrain: item.entry.use3DTerrain,
    elevationMeters: item.entry.elevationMeters,
    seasonContext: yearMonth !== 'Date TBD' ? `${yearMonth} · Imported Local Memory` : 'Imported Local Memory',
    story: `Extracted privately in your browser from pasted booking/itinerary notes (${item.entry.deity}).`,
    photoUrl: '',
    videoUrl: '',
    youtubeId: '',
    tags: computePlaceTags(item.entry.name, item.entry.deity, item.entry.location, item.entry.use3DTerrain),
  }));

  const trip = {
    id: yatraId,
    name: titleBase,
    yearMonth,
    startDate,
    endDate: '',
    dated: yearMonth !== 'Date TBD',
    operator,
    websiteUrl: '',
    region: found.length > 0 ? Array.from(new Set(found.map((f) => f.entry.location.split(',').pop().trim()))).slice(0, 3).join(', ') : 'India',
    notes: `Imported on device (${places.length} sacred sites matched).`,
    placeCount: places.length,
    has3DTerrain: places.some((p) => p.use3DTerrain),
    heroPhotoUrl: '',
    featuredVideoUrl: '',
    badges: ['Imported on Device'],
    isCustom: true,
  };

  return { trip, places };
}
