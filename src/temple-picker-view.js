/**
 * Visual Imagery-First Pics, Virtual Tour & Yatra Browser.
 */

import { DEITY_TILES } from './icons.js';
import { computeMilestones } from './parsers.js';
import {
  escapeHtml,
  getPlaceStatusBadge,
  renderVisualMediaHtml,
  wireImageFallbacks,
} from './dom-utils.js';

export function renderTemplePickerView(container, ctx) {
  const {
    state,
    picsFilter = 'all',
    onChangePicsFilter,
    selectedDeityId,
    onSelectDeityId,
    onPlayYatra,
    onJumpToMap,
    onOpenPlaceDetail,
    onOpenVirtualTour,
    onOpenVideo,
  } = ctx;

  const milestones = computeMilestones(state.trips, state.places);
  const activeTile = DEITY_TILES.find((t) => t.id === selectedDeityId) || DEITY_TILES[0];

  let matchingPlaces = state.places;
  if (picsFilter === 'visited') {
    matchingPlaces = state.places.filter((p) => p.visited !== false);
  } else if (picsFilter === 'virtual-wishlist') {
    matchingPlaces = state.places.filter((p) => p.visited === false);
  } else if (picsFilter === 'idols') {
    matchingPlaces = state.places.filter((p) => (p.gallery || []).some((g) => g.category === 'idol'));
  } else if (picsFilter === 'festival-prasad') {
    matchingPlaces = state.places.filter((p) => p.tags?.includes('festival-prasad') || p.prasad?.title);
  } else if (picsFilter === 'scenic-journeys') {
    matchingPlaces = state.places.filter((p) => p.isJourneyHighlight || p.tags?.includes('scenic-journey') || p.tags?.includes('cultural-event'));
  } else if (picsFilter === 'himalaya') {
    matchingPlaces = state.places.filter((p) => p.use3DTerrain);
  } else if (picsFilter === 'deity-tile') {
    matchingPlaces = state.places.filter((p) => activeTile.tagFilter.some((tag) => p.tags?.includes(tag)));
  }

  const sortedMatches = [
    ...matchingPlaces.filter((p) => p.isLandmark || p.visited === false || p.youtubeId),
    ...matchingPlaces.filter((p) => !p.isLandmark && p.visited !== false && !p.youtubeId),
  ];

  const datedTrips = state.trips.filter((t) => t.dated);
  const timelessTrips = state.trips.filter((t) => !t.dated);

  container.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:1.25rem;">
      <section class="card" style="padding:1rem 1.15rem; display:flex; flex-direction:column; gap:0.65rem;">
        <h2 class="story-title" style="font-size:1.3rem;">Pilgrimage Milestones &amp; Virtual Darshans</h2>
        <div class="milestone-strip">
          <span class="badge-pill">🏆 ${milestones.charDhamsVisited.count} / 4 India Char Dham</span>
          <span class="badge-pill">🛕 ${milestones.divyaDeshamsCount}+ Divya Deshams Visited</span>
          <span class="badge-pill">✓ ${milestones.visitedPlacesCount} Visited Stops (${milestones.totalTrips} Yatras)</span>
          <span class="badge-pill badge-virtual">✨ ${milestones.virtualPlacesCount} Virtual Tour Landmarks</span>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:0.45rem;">
          ${milestones.circuits.map((c) => `<span class="chip" style="min-height:36px; cursor:default;">✓ ${escapeHtml(c)}</span>`).join('')}
        </div>
      </section>

      <section style="display:flex; flex-direction:column; gap:0.75rem;">
        <div class="chip-strip" role="group" aria-label="Quick photo gallery filters">
          <button type="button" class="chip ${picsFilter === 'all' ? 'is-active' : ''}" data-pics-filter="all">All (${state.places.length})</button>
          <button type="button" class="chip ${picsFilter === 'visited' ? 'is-active' : ''}" data-pics-filter="visited">✓ Visited (${milestones.visitedPlacesCount})</button>
          <button type="button" class="chip ${picsFilter === 'virtual-wishlist' ? 'is-active' : ''}" data-pics-filter="virtual-wishlist">✨ Not Visited · Virtual Tour (${milestones.virtualPlacesCount})</button>
          <button type="button" class="chip ${picsFilter === 'idols' ? 'is-active' : ''}" data-pics-filter="idols">🛕 Sacred Idols</button>
          <button type="button" class="chip ${picsFilter === 'festival-prasad' ? 'is-active' : ''}" data-pics-filter="festival-prasad">🍯 Prasad &amp; Festivals</button>
          <button type="button" class="chip ${picsFilter === 'scenic-journeys' ? 'is-active' : ''}" data-pics-filter="scenic-journeys">🛣 Doli, Pony, Boat &amp; Events</button>
          <button type="button" class="chip ${picsFilter === 'himalaya' ? 'is-active' : ''}" data-pics-filter="himalaya">🏔 3D Himalayas</button>
        </div>

        <div class="tiles-grid">
          ${DEITY_TILES.map(
            (tile) => `
            <button type="button" class="deity-tile ${picsFilter === 'deity-tile' && tile.id === activeTile.id ? 'is-selected' : ''}" data-tile-id="${escapeHtml(tile.id)}" aria-pressed="${String(picsFilter === 'deity-tile' && tile.id === activeTile.id)}">
              ${tile.iconSvg}
              <strong style="font-family:var(--font-display); font-size:1.02rem;">${escapeHtml(tile.title)}</strong>
              <span class="story-meta" style="font-size:0.8rem;">${escapeHtml(tile.subtitle)}</span>
            </button>
          `,
          ).join('')}
        </div>

        <h3 class="story-meta" style="margin-top:0.25rem;">
          Showing ${sortedMatches.length} Shrines, Idols &amp; Scenic Highlights
        </h3>
        <div class="shrine-cards-grid">
          ${sortedMatches
            .slice(0, 36)
            .map((p) => {
              const badge = getPlaceStatusBadge(p);
              return `
              <article class="card ${badge.isVirtual ? 'card-virtual' : ''}" style="padding:0.85rem; display:flex; flex-direction:column; gap:0.55rem;">
                ${renderVisualMediaHtml(p, p.dayLabel)}
                <span class="badge-pill ${badge.isVirtual ? 'badge-virtual' : ''}">${escapeHtml(badge.label)}</span>
                <h4 class="story-title" style="font-size:1.08rem;">${escapeHtml(p.name)}</h4>
                <p class="story-meta" style="font-size:0.82rem;">${escapeHtml(p.location)}</p>
                ${
                  p.prasad?.title || p.history?.ageApprox
                    ? `<p class="card-heritage-meta">
                        ${p.prasad?.title ? `<span>🍯 ${escapeHtml(p.prasad.title.split(',')[0])}</span>` : ''}
                        ${p.history?.ageApprox ? `<span>⏳ ${escapeHtml(p.history.ageApprox.split('(')[0].trim())}</span>` : ''}
                      </p>`
                    : ''
                }
                <div style="display:flex; gap:0.4rem; flex-wrap:wrap; margin-top:auto;">
                  <button type="button" class="btn btn-compact btn-primary" data-tour-place="${escapeHtml(p.id)}" aria-haspopup="dialog">🧭 Virtual Tour</button>
                  <button type="button" class="btn btn-compact btn-soft" data-open-place="${escapeHtml(p.id)}" aria-haspopup="dialog">📖 Story</button>
                  <button type="button" class="btn btn-compact" data-map-place="${escapeHtml(p.id)}">🗺 Map</button>
                  ${
                    p.videoUrl
                      ? `<button type="button" class="btn btn-compact" data-vid-place="${escapeHtml(p.id)}" aria-haspopup="dialog">🎬</button>`
                      : ''
                  }
                </div>
              </article>
            `;
            })
            .join('')}
        </div>
      </section>

      <section style="display:flex; flex-direction:column; gap:0.85rem;">
        <div>
          <h2 class="story-title" style="font-size:1.3rem;">Your ${state.trips.length} Completed Yatras (${datedTrips.length} Dated · ${timelessTrips.length} Earlier)</h2>
          <p class="story-meta">Tap any yatra to play its full-screen Reels stream or view its route on the Map.</p>
        </div>
        <div class="yatra-summary-grid">
          ${[...datedTrips, ...timelessTrips].map((t) => renderTripCardHtml(t)).join('')}
        </div>
      </section>
    </div>
  `;

  wireImageFallbacks(container);

  container.querySelectorAll('[data-pics-filter]').forEach((btn) => {
    btn.addEventListener('click', () => onChangePicsFilter(btn.dataset.picsFilter));
  });

  container.querySelectorAll('[data-tile-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onSelectDeityId(btn.dataset.tileId);
      onChangePicsFilter('deity-tile');
    });
  });

  container.querySelectorAll('[data-tour-place]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const p = state.places.find((x) => x.id === btn.dataset.tourPlace);
      if (p) onOpenVirtualTour(p, e.currentTarget);
    });
  });

  container.querySelectorAll('[data-open-place]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const p = state.places.find((x) => x.id === btn.dataset.openPlace);
      if (p) onOpenPlaceDetail(p, e.currentTarget);
    });
  });

  container.querySelectorAll('[data-map-place]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = state.places.find((x) => x.id === btn.dataset.mapPlace);
      if (p) onJumpToMap(p);
    });
  });

  container.querySelectorAll('[data-vid-place]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const p = state.places.find((x) => x.id === btn.dataset.vidPlace);
      if (p) onOpenVideo(p, e.currentTarget);
    });
  });

  container.querySelectorAll('[data-play-yatra]').forEach((btn) => {
    btn.addEventListener('click', () => onPlayYatra(btn.dataset.playYatra));
  });

  container.querySelectorAll('[data-map-yatra]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const firstPlace = state.places.find((p) => p.yatraId === btn.dataset.mapYatra);
      if (firstPlace) onJumpToMap(firstPlace, btn.dataset.mapYatra);
    });
  });
}

function renderTripCardHtml(trip) {
  const dateBadge = trip.dateRangeLabel || (trip.dated
    ? trip.endDate
      ? `${trip.startDate || trip.yearMonth} to ${trip.endDate}`
      : trip.startDate || trip.yearMonth
    : 'Earlier Memory');
  return `
    <article class="card" style="padding:0.9rem; display:flex; flex-direction:column; gap:0.65rem;">
      ${renderVisualMediaHtml({ name: trip.name, location: trip.region, photoUrl: trip.heroPhotoUrl, tags: trip.has3DTerrain ? ['himalaya'] : ['temple'], use3DTerrain: trip.has3DTerrain })}
      <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
        <span class="legend-swatch" style="background:${escapeHtml(trip.color || '#9a3412')};" aria-hidden="true"></span>
        <span class="badge-pill">${escapeHtml(dateBadge)} · ${trip.placeCount} stops</span>
      </div>
      <h3 class="story-title" style="font-size:1.14rem;">${escapeHtml(trip.name)}</h3>
      <p class="story-meta" style="font-size:0.84rem;">${escapeHtml(trip.region)} · ${escapeHtml(trip.operator)}</p>
      <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-top:auto;">
        <button type="button" class="btn btn-compact btn-primary" data-play-yatra="${escapeHtml(trip.id)}">🎞 Play Reels</button>
        <button type="button" class="btn btn-compact" data-map-yatra="${escapeHtml(trip.id)}">🗺 2D Map</button>
      </div>
    </article>
  `;
}
