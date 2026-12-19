/**
 * External Google Sheet Sync, On-Device Gmail / Itinerary Importer,
 * Optional Google 3D Maps API Key, and Portable Backup.
 */

import {
  addCustomTrip,
  exportJsonBackup,
  importCsvFiles,
  importJsonBackup,
  resetToBuiltInArchive,
  saveSettings,
  syncFromPublicGoogleSheet,
} from './data-store.js';
import { escapeHtml } from './dom-utils.js';
import { parseItineraryOrEmailText } from './parsers.js';

export function renderSyncView(container, ctx) {
  const { state, settings, onDataChanged, onSettingsChanged, onNotify, onNavigate } = ctx;

  container.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:1rem;">
      <div>
        <h2 class="story-title" style="font-size:1.35rem;">Google Sheet Sync, Gmail Import &amp; Sharing</h2>
        <p class="story-meta">
          100% browser-only &amp; open source — works anywhere outside google.com with zero backend server.
        </p>
      </div>

      <div class="sync-grid">
        <!-- 1. Live Public Google Sheet Sync -->
        <section class="card sync-panel">
          <span class="badge-pill">📊 Live Personal Google Sheet Sync</span>
          <h3 class="story-title" style="font-size:1.15rem;">Connect an Externally Shared Google Sheet</h3>
          <p class="story-copy" style="font-size:0.9rem;">
            To let parents or relatives receive automatic updates from a sheet on any phone outside google.com,
            set your personal Google Sheet’s sharing to <strong>Anyone with the link → Viewer</strong> and paste its URL here:
          </p>
          <label for="sheet-url-input" class="story-meta">Google Sheet URL or ID:</label>
          <input id="sheet-url-input" type="text" class="text-input" value="${escapeHtml(settings.publicSheetId || '')}" placeholder="https://docs.google.com/spreadsheets/d/..." />
          <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="sync-sheet-btn">Sync Sheet Now</button>
            <button type="button" class="btn" id="reset-archive-btn">Restore Built-in Archive</button>
          </div>
          ${
            state.syncedAt
              ? `<p class="story-meta">Last synced: ${escapeHtml(new Date(state.syncedAt).toLocaleString())}</p>`
              : ''
          }
          <details>
            <summary class="story-meta" style="cursor:pointer;">Or upload exported Yatras.csv &amp; Places Extracted.csv</summary>
            <div style="display:flex; flex-direction:column; gap:0.5rem; padding-top:0.5rem;">
              <label class="story-meta">Yatras.csv: <input type="file" id="csv-yatras-file" accept=".csv" /></label>
              <label class="story-meta">Places Extracted.csv: <input type="file" id="csv-places-file" accept=".csv" /></label>
              <button type="button" class="btn btn-compact btn-soft" id="import-csv-btn">Load CSV Files</button>
            </div>
          </details>
        </section>

        <!-- 2. Gmail & Itinerary On-Device Importer -->
        <section class="card sync-panel">
          <span class="badge-pill">✉ On-Device Gmail &amp; Itinerary Extractor</span>
          <h3 class="story-title" style="font-size:1.15rem;">Add Past Trips Privately in the Browser</h3>
          <p class="story-copy" style="font-size:0.9rem;">
            Search Gmail with this query, then paste any confirmation email, tour itinerary, or upload a Takeout <code>.mbox</code> excerpt. Nothing ever leaves this device.
          </p>
          <pre class="code-snippet">from:(bookmyyatra@tirthayatra.org OR tours@adigasyatra.com OR nirmalatravels.com OR irctc.co.in OR goindigo.in) (yatra OR PNR OR itinerary OR darshan)</pre>
          <label for="paste-itinerary-input" class="story-meta">Paste Email / Tour Itinerary Text:</label>
          <textarea id="paste-itinerary-input" rows="4" class="note-textarea" placeholder="Example: Tirupati & Srisailam Yatra Oct 12, 2023 covering Tirumala, Srisailam, Ahobilam..."></textarea>
          <div style="display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center;">
            <button type="button" class="btn btn-primary" id="extract-itinerary-btn">Extract Shrines &amp; Add Trip</button>
            <label class="btn btn-compact" style="cursor:pointer;">
              Upload .mbox / .txt
              <input type="file" id="mbox-file-input" accept=".mbox,.txt,.eml" class="sr-only" />
            </label>
          </div>
        </section>

        <!-- 3. Share Externally & Backup -->
        <section class="card sync-panel">
          <span class="badge-pill">🔗 External Sharing &amp; Portable Backup</span>
          <h3 class="story-title" style="font-size:1.15rem;">Send to Any Phone (No Login Required)</h3>
          <p class="story-copy" style="font-size:0.9rem;">
            Once hosted on GitHub Pages, Netlify Drop, or Cloudflare Pages, anyone with the link can open Yatra Smriti on their phone and tap <strong>Add to Home Screen</strong>.
          </p>
          <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="copy-link-btn">Copy App Link</button>
            <button type="button" class="btn" id="export-backup-btn">Download Backup (.json)</button>
            <label class="btn" style="cursor:pointer;">
              Restore Backup
              <input type="file" id="restore-backup-input" accept=".json,application/json" class="sr-only" />
            </label>
          </div>
        </section>

        <!-- 4. Optional Google Maps Photorealistic 3D Key -->
        <section class="card sync-panel">
          <span class="badge-pill">🏔 Optional Google Photorealistic 3D Tiles</span>
          <h3 class="story-title" style="font-size:1.15rem;">3D Himalayan Terrain Settings</h3>
          <p class="story-copy" style="font-size:0.9rem;">
            Free 3D Satellite Terrain works out of the box via MapLibre + AWS Terrarium. Optionally paste a browser-restricted Google Maps API key below (saved strictly on this device) to unlock Google’s photorealistic 3D mesh in the 3D Map tab.
          </p>
          <label for="gmaps-key-input" class="story-meta">Google Maps JS API Key (optional):</label>
          <input id="gmaps-key-input" type="password" class="text-input" value="${escapeHtml(settings.googleMapsApiKey || '')}" placeholder="AIza..." autocomplete="off" />
          <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
            <button type="button" class="btn btn-soft" id="save-gmaps-key-btn">Save Key Locally</button>
            <button type="button" class="btn" id="clear-gmaps-key-btn">Remove Key</button>
          </div>
        </section>
      </div>
    </div>
  `;

  container.querySelector('#sync-sheet-btn')?.addEventListener('click', async () => {
    const val = container.querySelector('#sheet-url-input')?.value || '';
    try {
      onNotify('Syncing from public Google Sheet...');
      const res = await syncFromPublicGoogleSheet(val);
      onNotify(`Synced ${res.tripsCount} yatras and ${res.placesCount} places!`);
      await onDataChanged();
    } catch (err) {
      onNotify(err.message);
    }
  });

  container.querySelector('#reset-archive-btn')?.addEventListener('click', async () => {
    await resetToBuiltInArchive();
    onNotify('Restored built-in 10 yatras and 129 places.');
    await onDataChanged();
  });

  container.querySelector('#import-csv-btn')?.addEventListener('click', async () => {
    const yFile = container.querySelector('#csv-yatras-file')?.files?.[0];
    const pFile = container.querySelector('#csv-places-file')?.files?.[0];
    if (!yFile || !pFile) {
      onNotify('Please choose both Yatras.csv and Places Extracted.csv.');
      return;
    }
    try {
      const [yText, pText] = await Promise.all([yFile.text(), pFile.text()]);
      const res = await importCsvFiles(yText, pText);
      onNotify(`Loaded ${res.tripsCount} trips and ${res.placesCount} places from CSV!`);
      await onDataChanged();
    } catch (err) {
      onNotify(err.message);
    }
  });

  container.querySelector('#mbox-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const box = container.querySelector('#paste-itinerary-input');
    if (box) box.value = text.slice(0, 60000);
    onNotify(`Loaded "${file.name}" into text box — tap Extract Shrines & Add Trip.`);
  });

  container.querySelector('#extract-itinerary-btn')?.addEventListener('click', async () => {
    const raw = container.querySelector('#paste-itinerary-input')?.value || '';
    try {
      const { trip, places } = parseItineraryOrEmailText(raw);
      await addCustomTrip(trip, places);
      onNotify(`Added "${trip.name}" with ${places.length} matched sacred places!`);
      await onDataChanged();
      if (places.length > 0) onNavigate('feed', { tripFilter: trip.id, feedIndex: 0 });
    } catch (err) {
      onNotify(err.message);
    }
  });

  container.querySelector('#copy-link-btn')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      onNotify('Copied link to clipboard! Share this URL with family.');
    } catch {
      onNotify(`Share this URL: ${window.location.href}`);
    }
  });

  container.querySelector('#export-backup-btn')?.addEventListener('click', async () => {
    const json = await exportJsonBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yatra-smriti-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Downloaded portable JSON backup.');
  });

  container.querySelector('#restore-backup-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importJsonBackup(text);
      onNotify('Backup restored cleanly!');
      await onDataChanged();
    } catch (err) {
      onNotify(err.message);
    }
  });

  container.querySelector('#save-gmaps-key-btn')?.addEventListener('click', async () => {
    const key = (container.querySelector('#gmaps-key-input')?.value || '').trim();
    const next = await saveSettings({ googleMapsApiKey: key });
    onSettingsChanged(next);
    onNotify(key ? 'Saved Google Maps 3D key locally in this browser.' : 'Cleared Google Maps key.');
  });

  container.querySelector('#clear-gmaps-key-btn')?.addEventListener('click', async () => {
    const input = container.querySelector('#gmaps-key-input');
    if (input) input.value = '';
    const next = await saveSettings({ googleMapsApiKey: '' });
    onSettingsChanged(next);
    onNotify('Removed Google Maps key.');
  });
}
