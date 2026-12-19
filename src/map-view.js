/**
 * Full-Height Whole-Country 2D Map (All Places + Travel Dates + Virtual Wishlist)
 * + 3D Himalayan Terrain & Mountain Flight Explorer.
 * - Taller viewport-filling map canvas so all of India & Nepal is visible together
 * - Distinct Teal dashed-star markers for Not-Yet-Visited Virtual Tour places
 * - Floating translucent top controls, collapsible Trips & Virtual legend drawer, and sleek bottom preview pill
 */

import {
  escapeHtml,
  getPlaceStatusBadge,
  renderVisualMediaHtml,
  wireImageFallbacks,
} from './dom-utils.js';
import {
  isGuideSpeaking,
  speakExpressiveGuide,
  stopGuideSpeech,
} from './audio-engine.js';

let activeMapInstance = null;
let orbitFrameId = null;

function buildMapLibreStyle(basemapMode, enable3DTerrain) {
  const tileSource =
    basemapMode === 'satellite'
      ? {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          attribution: 'Imagery &copy; Esri',
          maxzoom: 18,
        }
      : {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: '&copy; OpenStreetMap contributors',
          maxzoom: 19,
        };

  const style = {
    version: 8,
    sources: {
      baseTiles: tileSource,
    },
    layers: [
      {
        id: 'base-layer',
        type: 'raster',
        source: 'baseTiles',
        minzoom: 0,
        maxzoom: 20,
      },
    ],
  };

  if (enable3DTerrain) {
    style.sources.terrariumDem = {
      type: 'raster-dem',
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 15,
      encoding: 'terrarium',
    };
    style.terrain = {
      source: 'terrariumDem',
      exaggeration: 1.65,
    };
  }

  return style;
}

function loadGoogleMaps3DApi(apiKey) {
  if (!apiKey) return Promise.reject(new Error('No Google Maps API key provided.'));
  if (window.google?.maps?.importLibrary) {
    return window.google.maps.importLibrary('maps3d');
  }
  return new Promise((resolve, reject) => {
    const existing = document.getElementById('gmaps-3d-script');
    if (existing) {
      existing.addEventListener('load', () => window.google.maps.importLibrary('maps3d').then(resolve, reject));
      return;
    }
    const script = document.createElement('script');
    script.id = 'gmaps-3d-script';
    script.async = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=alpha&libraries=maps3d`;
    script.onload = () => window.google.maps.importLibrary('maps3d').then(resolve, reject);
    script.onerror = () => reject(new Error('Unable to load Google Maps 3D script.'));
    document.head.appendChild(script);
  });
}

function stopOrbit() {
  if (orbitFrameId) {
    cancelAnimationFrame(orbitFrameId);
    orbitFrameId = null;
  }
}

function getBoundsFromPlaces(places) {
  if (!places || places.length === 0) {
    return [
      [68.0, 7.5],
      [92.5, 34.0],
    ];
  }
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const p of places) {
    if (p.lng < minLng) minLng = p.lng;
    if (p.lat < minLat) minLat = p.lat;
    if (p.lng > maxLng) maxLng = p.lng;
    if (p.lat > maxLat) maxLat = p.lat;
  }
  if (minLng === maxLng && minLat === maxLat) {
    return [
      [minLng - 1.2, minLat - 1.2],
      [maxLng + 1.2, maxLat + 1.2],
    ];
  }
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

function shortenLabel(name) {
  return String(name || '')
    .split('—')[0]
    .split('(')[0]
    .trim()
    .slice(0, 22);
}

export function renderMapView(container, ctx) {
  const {
    state,
    settings,
    selectedPlaceId,
    onSelectPlaceId,
    mapTripFilter,
    onChangeMapTripFilter,
    mapViewMode = '2d-all',
    onChangeMapViewMode,
    mapColorMode = 'status',
    onChangeMapColorMode,
    onToggleVisited,
    onOpenPlaceDetail,
    onOpenVirtualTour,
    onOpenVideo,
    onNotify,
  } = ctx;

  stopOrbit();
  if (activeMapInstance) {
    try {
      activeMapInstance.remove();
    } catch {
      // ignore cleanup errors
    }
    activeMapInstance = null;
  }

  const is3DMode = mapViewMode === '3d-himalaya';

  let places = state.places;
  if (mapTripFilter === 'visited') {
    places = state.places.filter((p) => p.visited !== false);
  } else if (mapTripFilter === 'virtual-wishlist') {
    places = state.places.filter((p) => p.visited === false);
  } else if (mapTripFilter === 'himalayas-3d') {
    places = state.places.filter((p) => p.use3DTerrain);
  } else if (mapTripFilter === 'scenic-journeys') {
    places = state.places.filter((p) => p.isJourneyHighlight || p.tags?.includes('scenic-journey') || p.tags?.includes('cultural-event'));
  } else if (mapTripFilter !== 'all') {
    places = state.places.filter((p) => p.yatraId === mapTripFilter);
  } else if (is3DMode) {
    const mountainSet = state.places.filter((p) => p.use3DTerrain);
    if (mountainSet.length > 0) places = mountainSet;
  }

  if (places.length === 0) places = state.places;

  const selected =
    places.find((p) => p.id === selectedPlaceId) ||
    state.places.find((p) => p.id === selectedPlaceId) ||
    places.find((p) => p.name.toLowerCase().includes('muktinath')) ||
    places[0];

  const virtualCount = state.places.filter((p) => p.visited === false).length;
  const visitedCount = state.places.length - virtualCount;

  const mountainChips = state.places.filter(
    (p) =>
      p.use3DTerrain &&
      [
        'muktinath',
        'jomsom',
        'budhi gandaki',
        'kedarnath',
        'badrinath',
        'kailash',
        'doli',
        'pony',
        'tsomgo',
        'vaishno',
      ].some((k) => p.name.toLowerCase().includes(k)),
  );

  let basemapMode = is3DMode ? 'satellite' : 'streets';
  let useGoogle3D = false;
  let is3DTilt = is3DMode;
  let isOrbiting = false;
  let showAllDates = mapTripFilter !== 'all';
  let legendOpen = false;
  let previewCardOpen = Boolean(selectedPlaceId && state.places.some((p) => p.id === selectedPlaceId));

  container.innerHTML = `
    <div class="map-layout">
      <div class="map-stage" aria-label="${is3DMode ? 'Interactive 3D Himalayan map' : 'Interactive 2D All India and Nepal pilgrimage map'}">
        <div id="maplibre-canvas" class="map-canvas"></div>
        <div id="google-3d-host" class="map-3d-host" hidden></div>
        <div id="offline-svg-map" class="map-canvas" hidden style="padding:1rem; background:var(--bg-warm); overflow:auto;"></div>

        <!-- Floating Top Bar Inside Tall Map -->
        <div class="map-floating-top">
          <div class="map-pill-bar" role="group" aria-label="Switch between 2D All India Map and 3D Himalayas">
            <button type="button" class="btn btn-compact ${!is3DMode ? 'btn-primary' : 'btn-soft'}" id="mode-2d-btn" aria-pressed="${String(!is3DMode)}">
              🗺 2D All India
            </button>
            <button type="button" class="btn btn-compact ${is3DMode ? 'btn-primary' : 'btn-soft'}" id="mode-3d-btn" aria-pressed="${String(is3DMode)}">
              🏔 3D Himalayas
            </button>
            <button type="button" class="btn btn-compact" id="toggle-legend-btn" aria-expanded="false">
              🗓 Trips &amp; Virtual ▾
            </button>
          </div>

          <div class="map-status-bar" role="group" aria-label="Filter visited and not yet visited places">
            <button type="button" class="map-status-pill ${mapTripFilter === 'all' ? 'is-active' : ''}" data-map-quick-filter="all">
              All (${state.places.length})
            </button>
            <button type="button" class="map-status-pill is-visited-pill ${mapTripFilter === 'visited' ? 'is-active' : ''}" data-map-quick-filter="visited">
              <span class="legend-swatch is-visited-swatch" aria-hidden="true"></span>✓ Visited (${visitedCount})
            </button>
            <button type="button" class="map-status-pill is-unvisited-pill ${mapTripFilter === 'virtual-wishlist' ? 'is-active' : ''}" data-map-quick-filter="virtual-wishlist">
              <span class="legend-swatch is-unvisited-swatch" aria-hidden="true"></span>✨ Not Visited (${virtualCount})
            </button>
            <button type="button" class="map-status-pill" id="map-color-mode-btn" aria-pressed="${String(mapColorMode === 'status')}" title="Switch between 2-color Visited/Unvisited pins and per-trip colors">
              ${mapColorMode === 'status' ? '🎨 2-Color' : '🎨 By Trip'}
            </button>
          </div>

          ${
            is3DMode
              ? `
            <div class="map-fly-chips">
              ${mountainChips
                .slice(0, 8)
                .map(
                  (m) => `
                <button type="button" class="chip ${selected?.id === m.id ? 'is-active' : ''}" data-fly-place="${escapeHtml(m.id)}">
                  ${m.visited === false ? '✨' : '🏔'} ${escapeHtml(shortenLabel(m.name))} (${m.elevationMeters}m)
                </button>
              `,
                )
                .join('')}
            </div>
          `
              : ''
          }
        </div>

        <!-- Collapsible Trips & Virtual Tour Legend Drawer -->
        <div class="map-legend-popover card" id="map-legend-popover" hidden>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
            <strong style="font-size:0.9rem;">Trips, Dates &amp; Virtual Tours (${places.length} shown)</strong>
            <button type="button" class="btn-icon-close" id="close-legend-btn" aria-label="Close map trips filter">✕</button>
          </div>
          <div class="trip-date-legend">
            <button type="button" class="legend-pill ${mapTripFilter === 'all' ? 'is-active' : ''}" data-legend-trip="all">
              <span>All Places (${state.places.length})</span>
            </button>
            <button type="button" class="legend-pill ${mapTripFilter === 'visited' ? 'is-active' : ''}" data-legend-trip="visited">
              <span class="legend-swatch" style="background:#9a3412;" aria-hidden="true"></span>
              <span>✓ Visited (${visitedCount})</span>
            </button>
            <button type="button" class="legend-pill is-virtual-legend ${mapTripFilter === 'virtual-wishlist' ? 'is-active' : ''}" data-legend-trip="virtual-wishlist">
              <span class="legend-swatch is-unvisited-swatch" aria-hidden="true"></span>
              <span>✨ Not Yet Visited · Virtual Tour (${virtualCount})</span>
            </button>
            <button type="button" class="legend-pill ${mapTripFilter === 'scenic-journeys' ? 'is-active' : ''}" data-legend-trip="scenic-journeys">
              <span>🛣 Doli, Pony, Boat &amp; Drives</span>
            </button>
            ${state.trips
              .map(
                (t) => `
              <button type="button" class="legend-pill ${mapTripFilter === t.id ? 'is-active' : ''}" data-legend-trip="${escapeHtml(t.id)}">
                <span class="legend-swatch" style="background:${escapeHtml(t.color || '#9a3412')};" aria-hidden="true"></span>
                <span><strong>${escapeHtml(t.dateBadge || 'Earlier')}</strong> · ${escapeHtml(shortenLabel(t.name))}</span>
              </button>
            `,
              )
              .join('')}
          </div>
        </div>

        <!-- Right-Edge Compact Map Controls -->
        <div class="map-overlay-controls">
          <button type="button" class="btn btn-compact btn-soft" id="map-basemap-btn">
            ${basemapMode === 'satellite' ? '🛰 Satellite' : '🗺 Streets'}
          </button>
          ${
            !is3DMode
              ? `<button type="button" class="btn btn-compact ${showAllDates ? 'btn-primary' : ''}" id="map-dates-btn" aria-pressed="${String(showAllDates)}">🏷 ${showAllDates ? 'Dates On' : 'Dates'}</button>`
              : `<button type="button" class="btn btn-compact btn-primary" id="map-tilt-btn">${is3DTilt ? '🏔 65° Tilt' : '🗺 0° Flat'}</button>
                 <button type="button" class="btn btn-compact" id="map-orbit-btn">↻ Orbit</button>`
          }
          ${
            is3DMode && settings.googleMapsApiKey
              ? `<button type="button" class="btn btn-compact btn-soft" id="map-google3d-btn">🌍 Google 3D</button>`
              : ''
          }
          <button type="button" class="btn btn-compact" id="map-zoom-in" aria-label="Zoom in">+</button>
          <button type="button" class="btn btn-compact" id="map-zoom-out" aria-label="Zoom out">−</button>
          <button type="button" class="btn btn-compact" id="map-overview-btn" aria-label="Fit entire country on map">🌏 Fit All</button>
        </div>

        <!-- Always-Visible Bottom-Left Color Key -->
        <div class="map-color-key" role="group" aria-label="Map pin color key">
          <button type="button" class="map-key-item" data-map-quick-filter="visited" data-key-toggle="true">
            <span class="legend-swatch is-visited-swatch" aria-hidden="true"></span>
            <span>Visited (${visitedCount})</span>
          </button>
          <button type="button" class="map-key-item" data-map-quick-filter="virtual-wishlist" data-key-toggle="true">
            <span class="legend-swatch is-unvisited-swatch" aria-hidden="true"></span>
            <span>Not Visited (${virtualCount})</span>
          </button>
        </div>

        <!-- Floating Compact Preview Card (Replaces bulky detail box) -->
        <section class="card map-floating-card" id="map-floating-card" ${previewCardOpen ? '' : 'hidden'} aria-live="polite"></section>
      </div>
    </div>
  `;

  const floatingCard = container.querySelector('#map-floating-card');
  const legendPopover = container.querySelector('#map-legend-popover');
  const legendBtn = container.querySelector('#toggle-legend-btn');

  function renderFloatingPreview(place) {
    if (!place || !floatingCard) return;
    floatingCard.hidden = false;
    const badge = getPlaceStatusBadge(place);
    floatingCard.classList.toggle('card-virtual', badge.isVirtual);

    floatingCard.innerHTML = `
      <div class="map-fc-thumb">
        ${renderVisualMediaHtml(place)}
      </div>
      <div class="map-fc-body">
        <div style="display:flex; justify-content:space-between; align-items:start; gap:0.5rem;">
          <span class="badge-pill ${badge.isVirtual ? 'badge-virtual' : ''}" style="font-size:0.75rem;">${escapeHtml(badge.label)}</span>
          <button type="button" class="btn-icon-close" id="map-fc-close" aria-label="Close place preview">✕</button>
        </div>
        <h3 class="story-title" style="font-size:1.08rem;">${escapeHtml(place.name)}</h3>
        <p class="story-meta" style="font-size:0.8rem;">${escapeHtml(place.location)}${place.use3DTerrain ? ` · 🏔 ${place.elevationMeters || 1500}m` : ''}</p>
        <div style="display:flex; gap:0.4rem; flex-wrap:wrap; margin-top:0.2rem;">
          <button type="button" class="btn btn-compact btn-primary" id="map-fc-tour">🧭 Virtual Tour</button>
          <button type="button" class="btn btn-compact btn-soft" id="map-fc-story">📖 Story &amp; Pics</button>
          <button type="button" class="btn btn-compact" id="map-fc-guide">
            ${isGuideSpeaking() ? '⏹ Stop' : '🎙 Guide'}
          </button>
          ${
            !is3DMode && place.use3DTerrain
              ? `<button type="button" class="btn btn-compact btn-soft" id="map-fc-3d">🏔 3D</button>`
              : ''
          }
          ${
            place.videoUrl
              ? `<button type="button" class="btn btn-compact" id="map-fc-vid">🎬 Video</button>`
              : ''
          }
          <button type="button" class="btn btn-compact ${place.visited === false ? 'btn-virtual-outline' : ''}" id="map-fc-visited">
            ${place.visited === false ? '✓ Mark Visited' : '✓ Visited'}
          </button>
        </div>
      </div>
    `;
    wireImageFallbacks(floatingCard);

    floatingCard.querySelector('#map-fc-close')?.addEventListener('click', () => {
      floatingCard.hidden = true;
      previewCardOpen = false;
      markers.forEach(({ wrapEl }) => wrapEl.classList.remove('is-selected'));
    });
    floatingCard.querySelector('#map-fc-tour')?.addEventListener('click', (e) => {
      onOpenVirtualTour(place, e.currentTarget);
    });
    floatingCard.querySelector('#map-fc-story')?.addEventListener('click', (e) => {
      onOpenPlaceDetail(place, e.currentTarget);
    });
    const guideBtn = floatingCard.querySelector('#map-fc-guide');
    guideBtn?.addEventListener('click', () => {
      if (isGuideSpeaking()) {
        stopGuideSpeech();
        guideBtn.textContent = '🎙 Guide';
      } else {
        speakExpressiveGuide(place, {
          lang: settings?.guideLanguage || 'en-IN',
          preferredVoiceUri: settings?.preferredVoiceUri,
          onStateChange: (sp) => {
            if (guideBtn) guideBtn.textContent = sp ? '⏹ Stop' : '🎙 Guide';
          },
        });
      }
    });
    floatingCard.querySelector('#map-fc-3d')?.addEventListener('click', () => {
      onSelectPlaceId(place.id);
      onChangeMapViewMode('3d-himalaya');
    });
    floatingCard.querySelector('#map-fc-vid')?.addEventListener('click', (e) => {
      onOpenVideo(place, e.currentTarget);
    });
    floatingCard.querySelector('#map-fc-visited')?.addEventListener('click', async () => {
      const nextVisited = place.visited === false;
      await onToggleVisited?.(place.id, nextVisited);
      onNotify?.(`${place.name} marked as ${nextVisited ? 'Visited' : 'Not Yet Visited'}.`);
    });
  }

  if (previewCardOpen && selected) {
    renderFloatingPreview(selected);
  }

  legendBtn?.addEventListener('click', () => {
    legendOpen = !legendOpen;
    legendPopover.hidden = !legendOpen;
    legendBtn.setAttribute('aria-expanded', String(legendOpen));
  });
  container.querySelector('#close-legend-btn')?.addEventListener('click', () => {
    legendOpen = false;
    legendPopover.hidden = true;
    legendBtn?.setAttribute('aria-expanded', 'false');
  });

  container.querySelector('#mode-2d-btn')?.addEventListener('click', () => {
    if (is3DMode) onChangeMapViewMode('2d-all');
  });
  container.querySelector('#mode-3d-btn')?.addEventListener('click', () => {
    if (!is3DMode) onChangeMapViewMode('3d-himalaya');
  });

  container.querySelectorAll('[data-legend-trip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.legendTrip;
      onChangeMapTripFilter(tid === mapTripFilter && tid !== 'all' ? 'all' : tid);
    });
  });

  container.querySelectorAll('[data-map-quick-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.mapQuickFilter;
      if (btn.dataset.keyToggle === 'true' && val === mapTripFilter && val !== 'all') {
        onChangeMapTripFilter('all');
      } else {
        onChangeMapTripFilter(val);
      }
    });
  });

  container.querySelector('#map-color-mode-btn')?.addEventListener('click', () => {
    onChangeMapColorMode?.(mapColorMode === 'status' ? 'trip' : 'status');
  });

  container.querySelectorAll('[data-fly-place]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.places.find((p) => p.id === btn.dataset.flyPlace);
      if (target) focusPlaceOnMap(target, true);
    });
  });

  const mlCanvas = container.querySelector('#maplibre-canvas');
  const g3dHost = container.querySelector('#google-3d-host');
  const offlineFallback = container.querySelector('#offline-svg-map');
  const basemapBtn = container.querySelector('#map-basemap-btn');
  const datesBtn = container.querySelector('#map-dates-btn');
  const tiltBtn = container.querySelector('#map-tilt-btn');
  const orbitBtn = container.querySelector('#map-orbit-btn');
  const g3dBtn = container.querySelector('#map-google3d-btn');

  let currentPlace = selected;
  const markers = [];

  function refreshMarkerLabels(zoomLevel = 4.6) {
    markers.forEach(({ place, wrapEl }) => {
      const selectedNow = place.id === currentPlace?.id;
      wrapEl.classList.toggle('is-selected', selectedNow);
      const showTag =
        !is3DMode &&
        (selectedNow ||
          showAllDates ||
          zoomLevel >= 6.4 ||
          place.isLandmark ||
          place.visited === false ||
          place.isJourneyHighlight);
      const tag = wrapEl.querySelector('.pin-date-tag');
      if (tag) tag.classList.toggle('hide-label', !showTag);
    });
  }

  async function focusPlaceOnMap(place, zoomCloser = true) {
    currentPlace = place;
    onSelectPlaceId(place.id);
    renderFloatingPreview(place);

    if (useGoogle3D && g3dHost.firstElementChild) {
      const el3d = g3dHost.firstElementChild;
      el3d.center = { lat: place.lat, lng: place.lng, altitude: place.elevationMeters || 1200 };
      el3d.range = place.use3DTerrain ? 3500 : 1800;
      el3d.tilt = place.use3DTerrain ? 65 : 42;
      return;
    }

    if (activeMapInstance) {
      refreshMarkerLabels(zoomCloser ? 11.5 : activeMapInstance.getZoom());
      if (zoomCloser) {
        const pitch = is3DMode ? (place.use3DTerrain ? 64 : 45) : 0;
        is3DTilt = pitch > 0;
        if (tiltBtn) tiltBtn.textContent = is3DTilt ? '🏔 65° Tilt' : '🗺 0° Flat';
        activeMapInstance.flyTo({
          center: [place.lng, place.lat],
          zoom: is3DMode ? (place.use3DTerrain ? 12.6 : 11.2) : 9.8,
          pitch,
          bearing: is3DMode && place.use3DTerrain ? 20 : 0,
          duration: 1100,
        });
      }
    }
  }

  function renderOfflineSvgFallback() {
    mlCanvas.hidden = true;
    offlineFallback.hidden = false;
    const virtualGroup = places.filter((p) => p.visited === false);
    const grouped = state.trips.map((t) => ({
      trip: t,
      stops: places.filter((p) => p.yatraId === t.id && p.visited !== false),
    })).filter((g) => g.stops.length > 0);

    offlineFallback.innerHTML = `
      <div style="max-width:720px; margin:3.5rem auto 5rem;">
        <p class="story-meta" style="margin-bottom:0.75rem;">Offline Chronological &amp; Virtual Tour Map — tap any pin:</p>
        ${
          virtualGroup.length > 0
            ? `
          <div style="margin-bottom:0.9rem; padding:0.75rem; border-radius:0.85rem; background:var(--bg-surface); border:2px dashed #0d9488;">
            <div style="display:flex; align-items:center; gap:0.45rem; margin-bottom:0.45rem;">
              <span class="legend-swatch is-unvisited-swatch"></span>
              <strong>✨ Not Yet Visited · Virtual Tour Highlights (${virtualGroup.length})</strong>
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:0.4rem;">
              ${virtualGroup
                .map(
                  (p) => `<button type="button" class="btn btn-compact btn-virtual-outline" data-offline-place="${escapeHtml(p.id)}">✨ ${escapeHtml(shortenLabel(p.name))}</button>`,
                )
                .join('')}
            </div>
          </div>
        `
            : ''
        }
        ${grouped
          .map(
            (g) => `
          <div style="margin-bottom:0.9rem; padding:0.65rem; border-radius:0.85rem; background:var(--bg-surface); border:2px solid var(--border-subtle);">
            <div style="display:flex; align-items:center; gap:0.45rem; margin-bottom:0.45rem;">
              <span class="legend-swatch" style="background:${escapeHtml(g.trip.color || '#9a3412')};"></span>
              <strong>${escapeHtml(g.trip.dateRangeLabel || g.trip.yearMonth)} · ${escapeHtml(g.trip.name)}</strong>
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:0.4rem;">
              ${g.stops
                .map(
                  (p) => `
                <button type="button" class="btn btn-compact ${p.id === currentPlace?.id ? 'btn-primary' : ''}" data-offline-place="${escapeHtml(p.id)}">
                  ${p.isJourneyHighlight ? '🛣' : p.use3DTerrain ? '🏔' : '🛕'} ${escapeHtml(shortenLabel(p.name))}
                </button>
              `,
                )
                .join('')}
            </div>
          </div>
        `,
          )
          .join('')}
      </div>
    `;
    offlineFallback.querySelectorAll('[data-offline-place]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = places.find((x) => x.id === btn.dataset.offlinePlace);
        if (p) {
          currentPlace = p;
          onSelectPlaceId(p.id);
          renderFloatingPreview(p);
        }
      });
    });
  }

  function addRouteLayers(map) {
    // Only connect chronological VISITED yatras — do NOT connect wishlist/virtual destinations with a line
    const byTrip = new Map();
    for (const p of places) {
      if (p.visited === false || p.yatraId === 'virtual-wishlist') continue;
      if (!byTrip.has(p.yatraId)) byTrip.set(p.yatraId, []);
      byTrip.get(p.yatraId).push(p);
    }
    const routeFeatures = [];
    for (const [yatraId, tripStops] of byTrip) {
      const sorted = [...tripStops].sort((a, b) => a.stopNumber - b.stopNumber);
      if (sorted.length >= 2) {
        routeFeatures.push({
          type: 'Feature',
          properties: {
            yatraId,
            color: sorted[0].tripColor || '#b45309',
          },
          geometry: {
            type: 'LineString',
            coordinates: sorted.map((s) => [s.lng, s.lat]),
          },
        });
      }
    }
    if (routeFeatures.length === 0) return;

    const geojson = { type: 'FeatureCollection', features: routeFeatures };
    if (map.getSource('pilgrimage-routes')) {
      map.getSource('pilgrimage-routes').setData(geojson);
    } else {
      map.addSource('pilgrimage-routes', {
        type: 'geojson',
        data: geojson,
      });
    }

    if (!map.getLayer('pilgrimage-routes-line')) {
      map.addLayer({
        id: 'pilgrimage-routes-line',
        type: 'line',
        source: 'pilgrimage-routes',
        paint: {
          'line-color': ['coalesce', ['get', 'color'], '#b45309'],
          'line-width': is3DMode ? 3.5 : 3,
          'line-dasharray': [2, 1.5],
          'line-opacity': 0.85,
        },
      });
    }
  }

  if (typeof window.maplibregl !== 'undefined') {
    try {
      const initialStyle = buildMapLibreStyle(basemapMode, is3DMode);
      const map = new window.maplibregl.Map({
        container: mlCanvas,
        center: is3DMode
          ? [currentPlace?.lng ?? 79.0669, currentPlace?.lat ?? 30.7352]
          : [79.5, 22.0],
        zoom: is3DMode ? 12.2 : 4.2,
        pitch: is3DMode ? 64 : 0,
        bearing: is3DMode ? 20 : 0,
        maxPitch: is3DMode ? 75 : 30,
        style: initialStyle,
      });
      activeMapInstance = map;

      map.on('style.load', () => {
        if (!is3DMode && typeof map.setTerrain === 'function') {
          try {
            map.setTerrain(null);
          } catch {
            // ignore
          }
        }
        addRouteLayers(map);
      });

      map.on('load', () => {
        if (map.isStyleLoaded()) addRouteLayers(map);
        if (!is3DMode) {
          map.fitBounds(getBoundsFromPlaces(places), {
            padding: { top: 68, bottom: 56, left: 36, right: 64 },
            maxZoom: 10.5,
            duration: 500,
          });
        }
      });

      map.on('zoomend', () => {
        refreshMarkerLabels(map.getZoom());
      });

      // Clickable pins: distinct Teal dashed star pin for Not-Yet-Visited Virtual Tour places!
      for (const p of places) {
        const isUnvisited = p.visited === false;
        const wrap = document.createElement('button');
        wrap.type = 'button';
        wrap.className = `shrine-pin-wrap ${p.id === currentPlace?.id ? 'is-selected' : ''} ${isUnvisited ? 'is-unvisited-wrap' : ''}`;
        wrap.setAttribute('aria-label', `${p.name} in ${p.location} (${isUnvisited ? 'Not Yet Visited · Virtual Tour' : p.travelDateBadge || p.dayLabel})`);
        wrap.title = `${p.name} · ${isUnvisited ? 'Not Yet Visited · Virtual Tour' : p.travelDateBadge || p.dayLabel}`;

        const pinIcon = isUnvisited ? '✨' : p.isJourneyHighlight ? '🛣' : p.use3DTerrain ? '🏔' : '🛕';
        const showTag =
          !is3DMode &&
          (p.id === currentPlace?.id || showAllDates || p.isLandmark || isUnvisited || p.isJourneyHighlight);

        const isSingleYatra = !['all', 'visited', 'virtual-wishlist', 'himalayas-3d', 'scenic-journeys'].includes(mapTripFilter);
        const useStatusColors = mapColorMode === 'status' && !isSingleYatra;

        const pinClasses = [
          'shrine-pin',
          p.use3DTerrain ? 'is-mountain' : '',
          p.isJourneyHighlight ? 'is-journey' : '',
          isUnvisited ? 'is-unvisited' : useStatusColors ? 'is-visited-status' : '',
        ]
          .filter(Boolean)
          .join(' ');

        const pinBg = isUnvisited ? '#0d9488' : useStatusColors ? '#b45309' : p.tripColor || '#9a3412';
        const tagSuffix = isUnvisited ? 'Virtual Tour' : p.travelDateBadge || p.dayLabel;

        wrap.innerHTML = `
          <span class="${pinClasses}" style="background:${escapeHtml(pinBg)};">
            ${pinIcon}
          </span>
          <span class="pin-date-tag ${isUnvisited ? 'is-virtual-tag' : ''} ${showTag ? '' : 'hide-label'}">
            ${escapeHtml(shortenLabel(p.name))} · ${escapeHtml(tagSuffix)}
          </span>
        `;

        wrap.addEventListener('click', () => focusPlaceOnMap(p, true));

        new window.maplibregl.Marker({ element: wrap, anchor: 'center' })
          .setLngLat([p.lng, p.lat])
          .addTo(map);
        markers.push({ place: p, wrapEl: wrap });
      }
    } catch {
      renderOfflineSvgFallback();
    }
  } else {
    renderOfflineSvgFallback();
  }

  basemapBtn?.addEventListener('click', () => {
    basemapMode = basemapMode === 'satellite' ? 'streets' : 'satellite';
    basemapBtn.textContent = basemapMode === 'satellite' ? '🛰 Satellite' : '🗺 Streets';
    if (activeMapInstance) {
      activeMapInstance.setStyle(buildMapLibreStyle(basemapMode, is3DMode));
    }
  });

  datesBtn?.addEventListener('click', () => {
    showAllDates = !showAllDates;
    datesBtn.classList.toggle('btn-primary', showAllDates);
    datesBtn.setAttribute('aria-pressed', String(showAllDates));
    datesBtn.textContent = showAllDates ? '🏷 Dates On' : '🏷 Dates';
    refreshMarkerLabels(activeMapInstance ? activeMapInstance.getZoom() : 5);
  });

  tiltBtn?.addEventListener('click', () => {
    is3DTilt = !is3DTilt;
    tiltBtn.textContent = is3DTilt ? '🏔 65° Tilt' : '🗺 0° Flat';
    if (useGoogle3D && g3dHost.firstElementChild) {
      g3dHost.firstElementChild.tilt = is3DTilt ? 65 : 10;
    } else if (activeMapInstance) {
      activeMapInstance.easeTo({ pitch: is3DTilt ? 65 : 0, duration: 700 });
    }
  });

  orbitBtn?.addEventListener('click', () => {
    isOrbiting = !isOrbiting;
    orbitBtn.textContent = isOrbiting ? '⏹ Stop' : '↻ Orbit';
    if (!isOrbiting) {
      stopOrbit();
      return;
    }
    const stepOrbit = () => {
      if (!isOrbiting) return;
      if (useGoogle3D && g3dHost.firstElementChild) {
        g3dHost.firstElementChild.heading = ((g3dHost.firstElementChild.heading || 0) + 0.25) % 360;
      } else if (activeMapInstance) {
        activeMapInstance.setBearing((activeMapInstance.getBearing() + 0.2) % 360);
      }
      orbitFrameId = requestAnimationFrame(stepOrbit);
    };
    orbitFrameId = requestAnimationFrame(stepOrbit);
  });

  container.querySelector('#map-zoom-in')?.addEventListener('click', () => {
    if (activeMapInstance) activeMapInstance.zoomIn({ duration: 300 });
  });

  container.querySelector('#map-zoom-out')?.addEventListener('click', () => {
    if (activeMapInstance) activeMapInstance.zoomOut({ duration: 300 });
  });

  container.querySelector('#map-overview-btn')?.addEventListener('click', () => {
    stopOrbit();
    isOrbiting = false;
    if (orbitBtn) orbitBtn.textContent = '↻ Orbit';
    if (activeMapInstance) {
      activeMapInstance.fitBounds(getBoundsFromPlaces(places), {
        padding: { top: 68, bottom: 56, left: 36, right: 64 },
        maxZoom: 10.5,
        duration: 850,
      });
    }
  });

  g3dBtn?.addEventListener('click', async () => {
    if (useGoogle3D) {
      useGoogle3D = false;
      g3dHost.hidden = true;
      mlCanvas.hidden = false;
      g3dBtn.textContent = '🌍 Google 3D';
      return;
    }
    try {
      const { Map3DElement } = await loadGoogleMaps3DApi(settings.googleMapsApiKey);
      useGoogle3D = true;
      mlCanvas.hidden = true;
      g3dHost.hidden = false;
      g3dHost.innerHTML = '';
      const map3d = new Map3DElement({
        center: {
          lat: currentPlace?.lat || 28.8167,
          lng: currentPlace?.lng || 83.8713,
          altitude: currentPlace?.elevationMeters || 3800,
        },
        range: 3200,
        tilt: 65,
        heading: 20,
        mode: 'HYBRID',
      });
      map3d.style.width = '100%';
      map3d.style.height = '100%';
      g3dHost.appendChild(map3d);
      g3dBtn.textContent = '🏔 Terrarium 3D';
    } catch (err) {
      onNotify(err.message || 'Could not start Google Photorealistic 3D.');
    }
  });

  return () => {
    stopOrbit();
    if (activeMapInstance) {
      try {
        activeMapInstance.remove();
      } catch {
        // ignore
      }
      activeMapInstance = null;
    }
  };
}
