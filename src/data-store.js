/**
 * Zero-backend local-first storage (IndexedDB + localStorage fallback)
 * and external public Google Sheet CSV sync.
 */

import { extractSheetId, parseCsv, rowsToTripsAndPlaces } from './parsers.js';

const DB_NAME = 'yatra_smriti_db';
const DB_VERSION = 1;
const SETTINGS_KEY = 'yatra_smriti_settings_v1';
const USERDATA_FALLBACK_KEY = 'yatra_smriti_userdata_v1';

const DEFAULT_SETTINGS = {
  fontScale: 'standard', // standard | large | xlarge
  highContrast: false,
  soundOn: false,
  guideLanguage: 'en-IN', // en-IN | hi-IN | ta-IN | kn-IN
  preferredVoiceUri: '',
  ambienceVolume: 0.55,
  autoplayOn: false,
  memoryRemindersOn: false,
  lastNotifiedDate: '',
  googleMapsApiKey: '',
  publicSheetId: '',
};

const DEFAULT_USER_DATA = {
  customTrips: [],
  customPlaces: [],
  syncedSheetSnapshot: null, // { trips, places, syncedAt, sheetId }
  memoryNotes: {}, // placeId -> string
  favorites: [], // placeId[]
  visitedOverrides: {}, // placeId -> boolean
};

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('userData')) {
        db.createObjectStore('userData');
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readStoreValue(storeName, key) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    const raw = localStorage.getItem(storeName === 'settings' ? SETTINGS_KEY : USERDATA_FALLBACK_KEY);
    return raw ? JSON.parse(raw) : null;
  }
}

async function writeStoreValue(storeName, key, value) {
  try {
    localStorage.setItem(storeName === 'settings' ? SETTINGS_KEY : USERDATA_FALLBACK_KEY, JSON.stringify(value));
  } catch {
    // ignore quota issues in fallback
  }
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // localStorage copy above already saved
  }
}

export async function getSettings() {
  const saved = await readStoreValue('settings', 'prefs');
  return { ...DEFAULT_SETTINGS, ...(saved || {}) };
}

export async function saveSettings(partial) {
  const current = await getSettings();
  const next = { ...current, ...partial };
  await writeStoreValue('settings', 'prefs', next);
  return next;
}

export async function getUserData() {
  const saved = await readStoreValue('userData', 'state');
  return { ...DEFAULT_USER_DATA, ...(saved || {}) };
}

async function saveUserData(next) {
  await writeStoreValue('userData', 'state', next);
  return next;
}

export async function loadInitialData() {
  const resp = await fetch('./data/yatra-data.json');
  if (!resp.ok) {
    throw new Error(`Unable to load built-in yatra archive (HTTP ${resp.status}).`);
  }
  const bundled = await resp.json();
  const userData = await getUserData();
  return mergeState(bundled, userData);
}

export function mergeState(bundled, userData) {
  const baseTrips = userData?.syncedSheetSnapshot?.trips?.length
    ? userData.syncedSheetSnapshot.trips
    : bundled.trips || [];
  const basePlaces = userData?.syncedSheetSnapshot?.places?.length
    ? userData.syncedSheetSnapshot.places
    : bundled.places || [];

  const trips = [...baseTrips, ...(userData.customTrips || [])];
  const places = [...basePlaces, ...(userData.customPlaces || [])];
  const favSet = new Set(userData.favorites || []);
  const notes = userData.memoryNotes || {};
  const overrides = userData.visitedOverrides || {};

  const enrichedPlaces = places.map((p) => {
    const baseVisited = p.visited !== false;
    const isVisited = Object.prototype.hasOwnProperty.call(overrides, p.id)
      ? Boolean(overrides[p.id])
      : baseVisited;
    return {
      ...p,
      visited: isVisited,
      personalNote: notes[p.id] || '',
      isFavorite: favSet.has(p.id),
    };
  });

  return {
    trips,
    places: enrichedPlaces,
    recommendations: bundled.recommendations || [],
    syncedAt: userData?.syncedSheetSnapshot?.syncedAt || null,
    syncedSheetId: userData?.syncedSheetSnapshot?.sheetId || null,
  };
}

export async function saveMemoryNote(placeId, noteText) {
  const userData = await getUserData();
  const nextNotes = { ...userData.memoryNotes };
  const trimmed = (noteText || '').trim();
  if (trimmed) nextNotes[placeId] = trimmed;
  else delete nextNotes[placeId];
  return saveUserData({ ...userData, memoryNotes: nextNotes });
}

export async function toggleFavorite(placeId) {
  const userData = await getUserData();
  const favs = new Set(userData.favorites || []);
  if (favs.has(placeId)) favs.delete(placeId);
  else favs.add(placeId);
  return saveUserData({ ...userData, favorites: Array.from(favs) });
}

export async function toggleVisited(placeId, nextVisited) {
  const userData = await getUserData();
  const overrides = { ...(userData.visitedOverrides || {}), [placeId]: Boolean(nextVisited) };
  return saveUserData({ ...userData, visitedOverrides: overrides });
}

export async function addCustomTrip(parsedTrip, parsedPlaces) {
  const userData = await getUserData();
  return saveUserData({
    ...userData,
    customTrips: [parsedTrip, ...(userData.customTrips || [])],
    customPlaces: [...parsedPlaces, ...(userData.customPlaces || [])],
  });
}

/**
 * Sync directly from an externally accessible ("Anyone with the link -> Viewer") Google Sheet.
 */
export async function syncFromPublicGoogleSheet(sheetInput) {
  const sheetId = extractSheetId(sheetInput);
  if (!sheetId) {
    throw new Error('Please enter a valid Google Sheets URL or Spreadsheet ID.');
  }

  const yatrasUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=Yatras`;
  const placesUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=Places%20Extracted`;

  const [yResp, pResp] = await Promise.all([fetch(yatrasUrl), fetch(placesUrl)]);
  if (!yResp.ok || !pResp.ok) {
    throw new Error(
      'Could not read that Google Sheet publicly. Make sure Share is set to "Anyone with the link (Viewer)" on a personal Google Sheet, or export Yatras.csv and Places Extracted.csv and import them below.',
    );
  }

  const [yCsv, pCsv] = await Promise.all([yResp.text(), pResp.text()]);
  if (yCsv.trim().startsWith('<!DOCTYPE') || pCsv.trim().startsWith('<!DOCTYPE')) {
    throw new Error(
      'Google Sheets returned a sign-in page instead of CSV data. Please set Sheet sharing to "Anyone with the link (Viewer)" (external Gmail account) or import exported CSV files directly.',
    );
  }

  const { trips, places } = rowsToTripsAndPlaces(parseCsv(yCsv), parseCsv(pCsv));
  if (trips.length === 0) {
    throw new Error('No trips found in the synced Yatras tab.');
  }

  const userData = await getUserData();
  await saveUserData({
    ...userData,
    syncedSheetSnapshot: {
      sheetId,
      trips,
      places,
      syncedAt: new Date().toISOString(),
    },
  });
  await saveSettings({ publicSheetId: sheetId });

  return { tripsCount: trips.length, placesCount: places.length, sheetId };
}

export async function importCsvFiles(yatrasCsvText, placesCsvText) {
  const { trips, places } = rowsToTripsAndPlaces(parseCsv(yatrasCsvText), parseCsv(placesCsvText));
  const userData = await getUserData();
  await saveUserData({
    ...userData,
    syncedSheetSnapshot: {
      sheetId: 'csv-import',
      trips,
      places,
      syncedAt: new Date().toISOString(),
    },
  });
  return { tripsCount: trips.length, placesCount: places.length };
}

export async function resetToBuiltInArchive() {
  const userData = await getUserData();
  await saveUserData({
    ...userData,
    syncedSheetSnapshot: null,
    customTrips: [],
    customPlaces: [],
  });
}

export async function exportJsonBackup() {
  const userData = await getUserData();
  const settings = await getSettings();
  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      userData,
      settings: {
        fontScale: settings.fontScale,
        highContrast: settings.highContrast,
        soundOn: settings.soundOn,
        guideLanguage: settings.guideLanguage || 'en-IN',
        memoryRemindersOn: settings.memoryRemindersOn,
        publicSheetId: settings.publicSheetId,
      },
    },
    null,
    2,
  );
}

export async function importJsonBackup(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object' || !parsed.userData) {
    throw new Error('Invalid Yatra Smriti backup JSON file.');
  }
  await saveUserData({ ...DEFAULT_USER_DATA, ...parsed.userData });
  if (parsed.settings) {
    await saveSettings(parsed.settings);
  }
}
