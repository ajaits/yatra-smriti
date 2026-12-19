import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  computeMilestones,
  extractSheetId,
  extractYouTubeId,
  parseCsv,
  parseItineraryOrEmailText,
  rowsToTripsAndPlaces,
} from '../src/parsers.js';
import { composeTourGuideBeats, GUIDE_LANGUAGES } from '../src/audio-engine.js';
import {
  buildAnniversaryIcsCalendar,
  findOnThisDayMemories,
  parseMonthDayFromText,
} from '../src/memories-notifier.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

test('parseCsv handles quoted fields, escaped quotes, and commas', () => {
  const csv = 'Name,Note,Year\n"Sri Ranganatha, Srirangam","Said ""Namaskaram"" cleanly",2021\nBadrinath,Snow peaks,2022\n';
  const rows = parseCsv(csv);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[1], ['Sri Ranganatha, Srirangam', 'Said "Namaskaram" cleanly', '2021']);
  assert.deepEqual(rows[2], ['Badrinath', 'Snow peaks', '2022']);
});

test('extractSheetId parses full Google Sheets URLs and raw IDs', () => {
  const id = '1KRSsDVaQ6Uj37H6RfgVN2NW-C2mjHdaaQBdFS9CI3io';
  assert.equal(extractSheetId(`https://docs.google.com/spreadsheets/d/${id}/edit#gid=0`), id);
  assert.equal(extractSheetId(id), id);
  assert.equal(extractSheetId('https://example.com/not-a-sheet'), null);
});

test('extractYouTubeId supports watch, shorts, youtu.be, and embed URLs', () => {
  assert.equal(extractYouTubeId('https://www.youtube.com/watch?v=B6O3G1g9F2c'), 'B6O3G1g9F2c');
  assert.equal(extractYouTubeId('https://www.youtube.com/shorts/uG4HG7gBj_k'), 'uG4HG7gBj_k');
  assert.equal(extractYouTubeId('https://youtu.be/KSBm6I5z75E'), 'KSBm6I5z75E');
  assert.equal(extractYouTubeId('https://www.youtube-nocookie.com/embed/RM9WyGXCd1A'), 'RM9WyGXCd1A');
  assert.equal(extractYouTubeId(''), '');
});

test('bundled data/yatra-data.json has 11 trips, 144 places (125 visited + 19 virtual), zero duplicate images, and complete metadata', () => {
  const raw = fs.readFileSync(path.join(APP_ROOT, 'data/yatra-data.json'), 'utf8');
  const dataset = JSON.parse(raw);

  assert.equal(dataset.trips.length, 11);
  assert.equal(dataset.places.length, 144);

  const visitedPlaces = dataset.places.filter((p) => p.visited === true);
  const virtualPlaces = dataset.places.filter((p) => p.visited === false);
  assert.equal(visitedPlaces.length, 125);
  assert.equal(virtualPlaces.length, 19);

  for (const trip of dataset.trips) {
    assert.ok(trip.color && /^#[0-9a-fA-F]{6}$/.test(trip.color), `Missing hex color for trip ${trip.id}`);
    assert.ok(trip.dateBadge && trip.dateBadge.trim().length > 0, `Missing dateBadge for trip ${trip.id}`);
    assert.ok(trip.dateRangeLabel && trip.dateRangeLabel.trim().length > 0, `Missing dateRangeLabel for trip ${trip.id}`);
  }

  const seenPrimaries = new Set();
  const seenPhotoUrls = new Set();

  for (const place of dataset.places) {
    assert.equal(typeof place.lat, 'number');
    assert.equal(typeof place.lng, 'number');
    assert.ok(!Number.isNaN(place.lat) && place.lat >= 7 && place.lat <= 36, `Invalid lat for ${place.name}: ${place.lat}`);
    assert.ok(!Number.isNaN(place.lng) && place.lng >= 68 && place.lng <= 97.5, `Invalid lng for ${place.name}: ${place.lng}`);
    if (place.youtubeId) {
      assert.match(place.youtubeId, /^[A-Za-z0-9_-]{11}$/);
    }
    assert.ok(Array.isArray(place.gallery) && place.gallery.length >= 3, `Expected >= 3 gallery images for ${place.id}`);
    const intraUrls = new Set();
    for (const g of place.gallery) {
      assert.ok(typeof g.url === 'string' && g.url.startsWith('https://'), `Invalid gallery URL in ${place.id}: ${g.url}`);
      assert.ok(g.label && g.category && g.caption, `Incomplete gallery item metadata in ${place.id}`);
      assert.ok(!intraUrls.has(g.url), `Duplicate image ${g.url} inside gallery of ${place.id}`);
      intraUrls.add(g.url);
    }
    seenPrimaries.add(place.gallery[0].url);
    seenPhotoUrls.add(place.photoUrl);

    assert.ok(place.tourGuide && typeof place.tourGuide === 'object', `Missing tourGuide for ${place.id}`);
    assert.ok(place.tourGuide.idolAndSanctum?.trim().length > 10, `Missing idolAndSanctum in ${place.id}`);
    assert.ok(place.tourGuide.popularLegends?.trim().length > 10, `Missing popularLegends in ${place.id}`);
    assert.ok(place.tourGuide.historicalDetails?.trim().length > 10, `Missing historicalDetails in ${place.id}`);
    assert.ok(place.tourGuide.mythologyRefs?.trim().length > 10, `Missing mythologyRefs in ${place.id}`);

    assert.ok(place.ambientProfile && place.ambientLabel, `Missing ambient soundscape profile for ${place.id}`);
    assert.ok(Array.isArray(place.audioLinks) && place.audioLinks.length >= 2, `Expected >= 2 audio links for ${place.id}`);
  }

  // Strictly 100% unique primary images across all 144 places
  assert.equal(seenPrimaries.size, 144, `Expected 144 unique primary gallery[0] URLs, got ${seenPrimaries.size}`);
  assert.equal(seenPhotoUrls.size, 144, `Expected 144 unique photoUrl values, got ${seenPhotoUrls.size}`);

  const namesBlob = dataset.places.map((p) => p.name.toLowerCase()).join(' | ');
  for (const needle of [
    'statue of unity',
    'boat ride',
    'ganga aarti',
    'doli',
    'pony',
    'tirumala',
    'ayodhya',
    'somnath',
    'kailash',
    'jomsom',
    'budhi gandaki',
  ]) {
    assert.ok(namesBlob.includes(needle), `Expected requested highlight "${needle}" in archive`);
  }

  const milestones = computeMilestones(dataset.trips, dataset.places);
  assert.equal(milestones.totalTrips, 11);
  assert.equal(milestones.datedTrips, 6);
  assert.equal(milestones.timelessTrips, 5);
  assert.equal(milestones.visitedPlacesCount, 125);
  assert.equal(milestones.virtualPlacesCount, 19);
  assert.equal(milestones.charDhamsVisited.count, 4);
  assert.ok(milestones.divyaDeshamsCount >= 22, `Expected >= 22 Divya Deshams, got ${milestones.divyaDeshamsCount}`);
  assert.ok(milestones.circuits.includes('4/4 India Char Dham Complete'));
  assert.ok(milestones.circuits.includes('Kedarnath ↔ Doleshwor Link'));
});

test('composeTourGuideBeats builds expressive modulated narration across en-IN, hi-IN, ta-IN, and kn-IN', () => {
  const dataset = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'data/yatra-data.json'), 'utf8'));
  const visitedKedarnath = dataset.places.find((p) => p.id === 'dodham-2022-10-6');
  const virtualDoli = dataset.places.find((p) => p.id === 'virtual-kedarnath-doli');
  assert.ok(visitedKedarnath && virtualDoli);
  assert.equal(GUIDE_LANGUAGES.length, 4);

  for (const sample of [visitedKedarnath, virtualDoli]) {
    const enBeats = composeTourGuideBeats(sample, 'en-IN');
    assert.ok(enBeats.length >= 3);
    assert.ok(enBeats.some((b) => b.pauseMs >= 350));
    const uniqueRates = new Set(enBeats.map((b) => b.rate));
    assert.ok(uniqueRates.size >= 2, 'Expected modulated speaking rates across en-IN beats');

    const hiBeats = composeTourGuideBeats(sample, 'hi-IN');
    assert.ok(hiBeats.length >= 3);
    assert.match(hiBeats.map((b) => b.text).join(' '), /[\u0900-\u097F]/);

    const taBeats = composeTourGuideBeats(sample, 'ta-IN');
    assert.ok(taBeats.length >= 3);
    assert.match(taBeats.map((b) => b.text).join(' '), /[\u0B80-\u0BFF]/);

    const knBeats = composeTourGuideBeats(sample, 'kn-IN');
    assert.ok(knBeats.length >= 3);
    assert.match(knBeats.map((b) => b.text).join(' '), /[\u0C80-\u0CFF]/);
  }
});

test('findOnThisDayMemories and buildAnniversaryIcsCalendar match historical dates and export recurring reminders', () => {
  const dataset = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'data/yatra-data.json'), 'utf8'));
  assert.deepEqual(parseMonthDayFromText('Day 2 (Jan 26, 2020 · 05:00)'), {
    month: 1, day: 26, endDay: 26, year: 2020,
  });

  const jan26 = findOnThisDayMemories(dataset.trips, dataset.places, new Date('2026-01-26T10:00:00Z'));
  assert.equal(jan26.exactMatches.length, 1);
  assert.equal(jan26.exactMatches[0].trip.id, 'kerala-2020-01');
  assert.equal(jan26.exactMatches[0].yearsAgo, 6);
  assert.ok(jan26.exactMatches[0].place.name.includes('Padmanabha'));

  const oct16 = findOnThisDayMemories(dataset.trips, dataset.places, new Date('2026-10-16T10:00:00Z'));
  assert.equal(oct16.exactMatches.length, 1);
  assert.equal(oct16.exactMatches[0].trip.id, 'dodham-2022-10');
  assert.equal(oct16.exactMatches[0].yearsAgo, 4);

  const dec18 = findOnThisDayMemories(dataset.trips, dataset.places, new Date('2026-12-18T10:00:00Z'));
  assert.equal(dec18.exactMatches.length, 0);
  assert.equal(dec18.upcomingAnniversaries[0].trip.id, 'pancha-ranga-2021-01');
  assert.equal(dec18.upcomingAnniversaries[0].daysUntil, 22);

  const ics = buildAnniversaryIcsCalendar(dataset.trips, dataset.places, 'https://example.org/yatra-smriti/');
  assert.ok(ics.startsWith('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('RRULE:FREQ=YEARLY'));
  const veventCount = (ics.match(/BEGIN:VEVENT/g) || []).length;
  assert.equal(veventCount, 6);
});

test('parseItineraryOrEmailText extracts trips and matches known temples locally', () => {
  const sample = `
    Ahobilam & Srisailam Yatra
    Departure: Nov 12, 2023 from Bengaluru
    Covering Tirumala, Ahobilam, and Srisailam Mallikarjuna Jyotirlinga.
    Contact: bookmyyatra@tirthayatra.org
  `;
  const { trip, places } = parseItineraryOrEmailText(sample);
  assert.equal(trip.yearMonth, '2023-11');
  assert.equal(trip.operator, 'bookmyyatra@tirthayatra.org');
  assert.equal(places.length, 3);
  assert.ok(places.some((p) => p.name.includes('Tirumala')));
  assert.ok(places.some((p) => p.name.includes('Ahobilam')));
  assert.ok(places.some((p) => p.name.includes('Srisailam')));
});

test('rowsToTripsAndPlaces converts CSV row matrices and skips blank template rows', () => {
  const yatrasRows = [
    ['Yatra ID', 'Yatra Name', 'Year-Month (YYYY-MM)', 'Start Date', 'End Date', 'Operator / Booking Email', 'Trip Website / Itinerary URL', 'Region / State', 'Who Went', 'Memories', 'Photos', 'Sync Status', 'Notes'],
    ['dwarka-test', 'Dwarka Visit', '2018-04', '', '', 'Local', '', 'Gujarat', '', '', '', 'Places Extracted', 'Sample'],
    ['', 'Add your next yatra here', 'YYYY-MM', '', '', '', '', '', '', '', '', 'Needs Lookup', ''],
  ];
  const placesRows = [
    ['Yatra ID', 'Day / Visit Date', 'Stop #', 'Sacred Place Name', 'City / State', 'Deity / Tradition', 'Latitude', 'Longitude', 'Use 3D Terrain?', 'Season', 'Short Story', 'Verified Photo URL', 'YouTube Travel Video URL'],
    ['dwarka-test', 'Apr 2018', '1', 'Dwarkadhish Temple', 'Dwarka, Gujarat', 'Vishnu / Krishna', '22.2376', '68.9674', 'No', 'Spring', 'West Char Dham', '', 'https://www.youtube.com/shorts/Tu0UcGKBC1U'],
  ];
  const { trips, places } = rowsToTripsAndPlaces(yatrasRows, placesRows);
  assert.equal(trips.length, 1);
  assert.equal(places.length, 1);
  assert.equal(places[0].youtubeId, 'Tu0UcGKBC1U');
  assert.equal(trips[0].heroPhotoUrl, '');
});

test('zero-PII audit: no personal traveler names, PNRs, tickets, or corp links in app files', () => {
  const forbidden = [
    /alamelu/i,
    /padmini/i,
    /seetharam/i,
    /jxjef/i,
    /326fa6fe/i,
    /2859570736/i,
    /9844700850/,
    /7022259002/,
    /googlers\.com/i,
    /corp\.google\.com/i,
  ];

  const scanDir = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'tests' || entry.name === '.git' || entry.name === 'node_modules') continue;
        scanDir(full);
      } else {
        const text = fs.readFileSync(full, 'utf8');
        for (const pattern of forbidden) {
          assert.ok(!pattern.test(text), `Forbidden PII/internal string ${pattern} found in ${full}`);
        }
      }
    }
  };

  scanDir(APP_ROOT);
});

test('yatra-data.json has 10 unique photos per place, 144/144 unique primaries, rich prasad/mythology/history & categorized media', async () => {
  const dataPath = path.join(APP_ROOT, 'data', 'yatra-data.json');
  const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  const places = data.places;
  assert.equal(places.length, 144);

  const primarySet = new Set(places.map((p) => p.photoUrl));
  assert.equal(primarySet.size, 144, 'All 144 places must have unique primary photos');

  const validKinds = new Set(['temple-bhajan', 'deity-hymn', 'dance-culture', 'podcast']);
  for (const p of places) {
    assert.equal(p.gallery.length, 10, `${p.id} must have exactly 10 gallery views`);
    const gUrls = new Set(p.gallery.map((g) => g.url));
    assert.equal(gUrls.size, 10, `${p.id} must have zero intra-place duplicate URLs`);
    assert.ok(p.prasad?.title && p.prasad?.details, `${p.id} missing prasad details`);
    assert.ok(p.rituals && p.annualFestivals && p.culturalPractice, `${p.id} missing rituals/festivals/culture`);
    assert.ok(p.mythology?.epicSource && p.mythology?.deityForm && p.mythology?.episode, `${p.id} missing mythology`);
    assert.ok(p.history?.ageApprox && p.history?.builtBy && p.history?.historicalEvents, `${p.id} missing history`);
    assert.ok(Array.isArray(p.audioLinks) && p.audioLinks.length >= 3, `${p.id} must have >= 3 audioLinks`);
    for (const a of p.audioLinks) {
      assert.ok(validKinds.has(a.kind), `Unexpected audioLink kind ${a.kind} in ${p.id}`);
      assert.ok(a.youtubeId && a.url, `Missing youtubeId/url in ${p.id}`);
    }
  }

  // Flagship content checks
  const puri = places.find((p) => p.id === 'mystic-east-2016-11-5');
  assert.match(puri.prasad.title, /Abhada|Kudua|Sal-Leaf/i);
  assert.match(puri.prasad.details, /Khaja/i);
  assert.match(puri.annualFestivals, /Rath Yatra/i);
  assert.match(puri.history.builtBy, /Anantavarman Chodaganga/i);
  assert.match(puri.mythology.epicSource, /Skanda Purana/i);

  const bhadrachalam = places.find((p) => p.id === 'bhadrachalam-2022-02-3');
  assert.match(bhadrachalam.culturalPractice, /Ramadasu/i);
  assert.match(bhadrachalam.history.builtBy, /Gopanna|Ramadasu/i);

  // Spot-checks across all 17 added Karnataka/Tirupati/Wayanad local temples
  const expectedLocalIds = [
    'karnataka-local-tbd-1', // Tirupati
    'karnataka-local-tbd-2', // Udupi
    'karnataka-local-tbd-3', // Karkala
    'karnataka-local-tbd-4', // Sringeri
    'karnataka-local-tbd-5', // Horanadu
    'karnataka-local-tbd-6', // Belur
    'karnataka-local-tbd-7', // Halebidu
    'karnataka-local-tbd-8', // Shravanabelagola
    'karnataka-local-tbd-9', // Gopalaswamy Betta
    'karnataka-local-tbd-10', // Ranganathittu
    'karnataka-local-tbd-11', // Lepakshi
    'karnataka-local-tbd-12', // Kukke Subramanya
    'karnataka-local-tbd-13', // Dharmasthala
    'karnataka-local-tbd-14', // Chikkamagaluru
    'karnataka-local-tbd-15', // Talacauvery
    'karnataka-local-tbd-16', // Bylakuppe Golden Temple
    'karnataka-local-tbd-17', // Wayanad Glass Temple & Thirunelli
  ];
  for (const id of expectedLocalIds) {
    const found = places.find((p) => p.id === id);
    assert.ok(found && found.visited === true, `Expected visited local temple ${id}`);
  }

  const { composeTourGuideBeats } = await import('../src/audio-engine.js');
  const beats = composeTourGuideBeats(puri, 'en-IN');
  const joined = beats.map((b) => b.text).join(' ');
  assert.match(joined, /prasad/i);
  assert.match(joined, /Rath Yatra/i);
  assert.match(joined, /Chodaganga/i);
});
