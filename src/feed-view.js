/**
 * Instagram Reels / YouTube Shorts Infinite Scroll Stories Feed.
 * - Full-viewport vertical scroll-snap (up/down) with endless batch appending
 * - Inside every slide: horizontal swipe (left/right) + tap arrows across Main Idol, Interiors, Exterior & Scenic Views
 * - Floating right-edge action rail (Guide, Virtual Tour, Story, Map, Video, Audio, Favorite, Prev/Next)
 * - Zero top clutter or textboxes; updates active place & soundscape smoothly via IntersectionObserver
 */

import {
  escapeHtml,
  getGalleryItems,
  getPlaceStatusBadge,
  wireImageFallbacks,
} from './dom-utils.js';
import {
  isGuideSpeaking,
  speakExpressiveGuide,
  stopGuideSpeech,
} from './audio-engine.js';
import { getScenicFallbackSvg } from './icons.js';

function getCategoryShortBadge(category) {
  switch (category) {
    case 'idol':
      return '🛕 Main Idol';
    case 'interior':
      return '🏛 Interiors';
    case 'scenic':
      return '🛣 Scenic View';
    case 'evening':
      return '🌙 Night & Dusk';
    case 'street':
      return '🏮 Streets & Bazaars';
    case 'festival':
      return '🎉 Annual Utsav';
    case 'prasad':
      return '🍯 Sacred Prasad';
    default:
      return '🌅 Exterior';
  }
}

export function renderFeedView(container, ctx) {
  const {
    state,
    settings,
    activePlaceId,
    activeTripFilter,
    onClearFilter,
    onActivePlaceChange,
    onOpenMenu,
    onOpenVirtualTour,
    onOpenPlaceDetail,
    onOpenVideo,
    onOpenAudio,
    onJumpToMap,
    onToggleFavorite,
  } = ctx;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const effectiveAutoplay = Boolean(settings?.autoplayOn) && !prefersReducedMotion;

  let pool = state.places || [];
  if (activeTripFilter === 'visited') {
    pool = pool.filter((p) => p.visited !== false);
  } else if (activeTripFilter === 'virtual-wishlist') {
    pool = pool.filter((p) => p.visited === false);
  } else if (activeTripFilter === 'himalayas-3d') {
    pool = pool.filter((p) => p.use3DTerrain);
  } else if (activeTripFilter === 'scenic-journeys') {
    pool = pool.filter((p) => p.isJourneyHighlight || p.tags?.includes('scenic-journey') || p.tags?.includes('cultural-event'));
  } else if (activeTripFilter === 'char-dham') {
    pool = pool.filter((p) => p.tags?.includes('char-dham'));
  } else if (activeTripFilter === 'festival-prasad') {
    pool = pool.filter((p) => p.tags?.includes('festival-prasad') || p.prasad?.title);
  } else if (activeTripFilter === 'favorites') {
    pool = pool.filter((p) => p.isFavorite);
  } else if (activeTripFilter !== 'all') {
    pool = pool.filter((p) => p.yatraId === activeTripFilter);
  }

  // Interleave landmarks, virtual highlights & scenic journeys toward the top while keeping everything accessible
  const stream =
    activeTripFilter === 'all'
      ? [
          ...pool.filter((p) => p.visited === false && (p.id === 'virtual-statue-of-unity' || p.id === 'virtual-ganga-boat-ride' || p.id === 'virtual-kedarnath-doli' || p.id === 'virtual-kedarnath-pony' || p.id === 'virtual-ayodhya-ram')),
          ...pool.filter((p) => p.youtubeId || p.isJourneyHighlight || p.isLandmark),
          ...pool.filter((p) => !p.youtubeId && !p.isJourneyHighlight && !p.isLandmark && p.visited !== false),
        ].filter((item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx)
      : pool;

  if (stream.length === 0) {
    container.innerHTML = `
      <div class="card sync-panel" style="max-width:600px; margin:2rem auto;">
        <h2 class="story-title">No places match this filter yet</h2>
        <p class="story-copy">Tap below to return to all ${state.places.length} temples, river drives &amp; virtual tours.</p>
        <button type="button" class="btn btn-primary" id="reels-reset-filter">Show All Stories</button>
      </div>
    `;
    container.querySelector('#reels-reset-filter')?.addEventListener('click', onClearFilter);
    return () => {};
  }

  container.innerHTML = `
    <div class="reels-scroller" id="reels-scroller" role="region" aria-label="Endless pilgrimage video and photo reels">
      <div class="reel-sentinel" id="reel-sentinel" aria-hidden="true"></div>
    </div>
  `;

  const scroller = container.querySelector('#reels-scroller');
  const sentinel = container.querySelector('#reel-sentinel');

  let renderedCount = 0;
  let speakingPlaceId = null;
  let activeSlideEl = null;
  let autoplayTimer = null;
  let slideObserver = null;
  let sentinelObserver = null;

  const updateGuideIcons = () => {
    scroller.querySelectorAll('.reel-guide-btn').forEach((btn) => {
      const isSp = speakingPlaceId && btn.dataset.placeId === speakingPlaceId && isGuideSpeaking();
      btn.classList.toggle('is-speaking', Boolean(isSp));
      btn.querySelector('.rail-icon').textContent = isSp ? '⏹' : '🎙';
    });
  };

  const buildSlideElement = (place, loopIndex) => {
    const photos = getGalleryItems(place);
    const badge = getPlaceStatusBadge(place);
    const slide = document.createElement('section');
    slide.className = 'reel-slide';
    slide.dataset.placeId = place.id;
    slide.dataset.loopIdx = String(loopIndex);
    slide.setAttribute('aria-label', `${place.name} in ${place.location}`);

    const filterBanner =
      activeTripFilter !== 'all'
        ? `<button type="button" class="reel-filter-chip" data-clear-filter>Filter: ${escapeHtml(activeTripFilter)} ✕</button>`
        : `<button type="button" class="reel-filter-chip" data-open-menu>Filter · ☰ Menu</button>`;

    const slidesHtml = photos
      .map((ph, i) => {
        const isIdol = ph.category === 'idol';
        const fallbackSvg = getScenicFallbackSvg(place);
        return `
          <div class="reel-h-slide" data-photo-idx="${i}">
            <img
              src="${escapeHtml(ph.url)}"
              alt="${escapeHtml(place.name)} — ${escapeHtml(ph.label || ph.caption || 'View')}"
              class="media-photo reel-h-img ${isIdol ? 'is-portrait-idol' : ''}"
              loading="${loopIndex < 3 ? 'eager' : 'lazy'}"
              referrerpolicy="no-referrer"
            />
            <div class="media-fallback" hidden>${fallbackSvg}</div>
            <span class="reel-photo-kind">${escapeHtml(getCategoryShortBadge(ph.category))}</span>
          </div>
        `;
      })
      .join('');

    const dotsHtml =
      photos.length > 1
        ? `
      <div class="reel-h-dots" aria-hidden="true">
        ${photos.map((_, i) => `<span class="reel-h-dot ${i === 0 ? 'is-active' : ''}" data-dot-idx="${i}"></span>`).join('')}
      </div>
    `
        : '';

    const shortDesc = place.story || '';

    slide.innerHTML = `
      <div class="reel-h-track" tabindex="0" aria-label="Swipe left or right across photos of ${escapeHtml(place.name)}">
        ${slidesHtml}
      </div>

      ${
        photos.length > 1
          ? `
        <button type="button" class="reel-h-arrow reel-h-prev" aria-label="Previous view of ${escapeHtml(place.name)}">◀</button>
        <button type="button" class="reel-h-arrow reel-h-next" aria-label="Next view of ${escapeHtml(place.name)}">▶</button>
      `
          : ''
      }

      <div class="reel-top-strip">
        <span class="badge-pill ${badge.isVirtual ? 'badge-virtual' : ''}">${escapeHtml(badge.label)}</span>
        ${filterBanner}
      </div>

      ${dotsHtml}

      <aside class="reel-rail" aria-label="Actions for ${escapeHtml(place.name)}">
        <button type="button" class="reel-rail-btn reel-guide-btn" data-place-id="${escapeHtml(place.id)}" aria-label="Listen to Indian English Tour Guide">
          <span class="rail-icon" aria-hidden="true">🎙</span>
          <span class="rail-label">Guide</span>
        </button>
        <button type="button" class="reel-rail-btn reel-tour-btn" aria-label="Open Guided Virtual Tour">
          <span class="rail-icon" aria-hidden="true">🧭</span>
          <span class="rail-label">Tour</span>
        </button>
        <button type="button" class="reel-rail-btn reel-story-btn" aria-label="Read full story, idol details and legends">
          <span class="rail-icon" aria-hidden="true">📖</span>
          <span class="rail-label">Story</span>
        </button>
        <button type="button" class="reel-rail-btn reel-map-btn" aria-label="${place.use3DTerrain ? 'Open in 3D Himalayas map' : 'Open on 2D all India map'}">
          <span class="rail-icon" aria-hidden="true">${place.use3DTerrain ? '🏔' : '🗺'}</span>
          <span class="rail-label">${place.use3DTerrain ? '3D Map' : 'Map'}</span>
        </button>
        ${
          place.videoUrl
            ? `
          <button type="button" class="reel-rail-btn reel-video-btn" aria-label="Watch YouTube travel video">
            <span class="rail-icon" aria-hidden="true">🎬</span>
            <span class="rail-label">Video</span>
          </button>
        `
            : ''
        }
        <button type="button" class="reel-rail-btn reel-audio-btn" aria-label="Open podcasts and temple music">
          <span class="rail-icon" aria-hidden="true">🎧</span>
          <span class="rail-label">Music</span>
        </button>
        <button type="button" class="reel-rail-btn reel-fav-btn ${place.isFavorite ? 'is-favorited' : ''}" data-fav-place="${escapeHtml(place.id)}" aria-pressed="${String(Boolean(place.isFavorite))}" aria-label="Favorite place">
          <span class="rail-icon" aria-hidden="true">${place.isFavorite ? '💛' : '🤍'}</span>
          <span class="rail-label">Save</span>
        </button>
        <div class="reel-step-pair">
          <button type="button" class="reel-step-btn reel-up-btn" aria-label="Previous place">↑</button>
          <button type="button" class="reel-step-btn reel-down-btn" aria-label="Next place">↓</button>
        </div>
      </aside>

      <div class="reel-overlay-bottom">
        <div class="reel-meta-line">
          <span>${escapeHtml(place.location)} · <strong class="reel-photo-counter">📷 1 / ${photos.length}</strong>${place.use3DTerrain ? ` · 🏔 ${place.elevationMeters || 1500}m` : ''}</span>
        </div>
        <h2 class="reel-title">${escapeHtml(place.name)}</h2>
        ${
          place.prasad?.title || place.mythology?.epicSource
            ? `<div class="reel-heritage-strip">
                ${place.prasad?.title ? `<span class="reel-prasad-pill">🍯 ${escapeHtml(place.prasad.title.split('(')[0].trim())}</span>` : ''}
                ${place.mythology?.epicSource ? `<span class="reel-epic-pill">📖 ${escapeHtml(place.mythology.epicSource.split(',')[0].trim())}</span>` : ''}
              </div>`
            : ''
        }
        <p class="reel-caption-line">${escapeHtml(shortDesc)}</p>
        ${settings?.soundOn ? `<button type="button" class="reel-ambient-pill" data-open-audio-pill="${escapeHtml(place.id)}">🎵 ${escapeHtml(place.ambientLabel || 'Raga Score & Temple Bhajans')}</button>` : ''}
      </div>
    `;

    wireImageFallbacks(slide);

    const track = slide.querySelector('.reel-h-track');
    const dots = Array.from(slide.querySelectorAll('.reel-h-dot'));
    const captionLine = slide.querySelector('.reel-caption-line');
    const counterEl = slide.querySelector('.reel-photo-counter');
    let curPhotoIdx = 0;

    const scrollPhoto = (idx) => {
      if (!track || photos.length === 0) return;
      curPhotoIdx = ((idx % photos.length) + photos.length) % photos.length;
      track.scrollTo({
        left: curPhotoIdx * track.clientWidth,
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    };

    track?.addEventListener('scroll', () => {
      if (!track.clientWidth) return;
      const idx = Math.round(track.scrollLeft / track.clientWidth);
      if (idx !== curPhotoIdx && idx >= 0 && idx < photos.length) {
        curPhotoIdx = idx;
        dots.forEach((d, di) => d.classList.toggle('is-active', di === idx));
        if (counterEl) {
          counterEl.textContent = `📷 ${idx + 1} / ${photos.length}`;
        }
        if (captionLine && photos[idx]?.caption) {
          captionLine.textContent = photos[idx].caption;
        }
      }
    }, { passive: true });

    slide.querySelector('.reel-h-prev')?.addEventListener('click', () => scrollPhoto(curPhotoIdx - 1));
    slide.querySelector('.reel-h-next')?.addEventListener('click', () => scrollPhoto(curPhotoIdx + 1));
    slide.querySelector('[data-clear-filter]')?.addEventListener('click', onClearFilter);
    slide.querySelector('[data-open-menu]')?.addEventListener('click', (e) => onOpenMenu(e.currentTarget));

    slide.querySelector('.reel-guide-btn')?.addEventListener('click', () => {
      if (speakingPlaceId === place.id && isGuideSpeaking()) {
        stopGuideSpeech();
        speakingPlaceId = null;
        updateGuideIcons();
      } else {
        speakingPlaceId = place.id;
        updateGuideIcons();
        speakExpressiveGuide(place, {
          lang: settings?.guideLanguage || 'en-IN',
          preferredVoiceUri: settings?.preferredVoiceUri,
          onStateChange: (sp) => {
            if (!sp) speakingPlaceId = null;
            updateGuideIcons();
          },
        });
      }
    });

    slide.querySelector('.reel-tour-btn')?.addEventListener('click', (e) => {
      onOpenVirtualTour(place, e.currentTarget, stream);
    });

    slide.querySelector('.reel-story-btn')?.addEventListener('click', (e) => {
      onOpenPlaceDetail(place, e.currentTarget);
    });

    slide.querySelector('.reel-map-btn')?.addEventListener('click', () => {
      onJumpToMap(place, place.use3DTerrain ? '3d-himalaya' : '2d-all');
    });

    slide.querySelector('.reel-video-btn')?.addEventListener('click', (e) => {
      onOpenVideo(place, e.currentTarget);
    });

    slide.querySelector('.reel-audio-btn')?.addEventListener('click', (e) => {
      onOpenAudio(place, e.currentTarget);
    });

    slide.querySelector('[data-open-audio-pill]')?.addEventListener('click', (e) => {
      onOpenAudio(place, e.currentTarget);
    });

    slide.querySelector('.reel-fav-btn')?.addEventListener('click', async () => {
      const nextFav = await onToggleFavorite(place.id);
      // Sync heart buttons in-place across any looped duplicates without re-rendering DOM!
      scroller.querySelectorAll(`[data-fav-place="${CSS.escape(place.id)}"]`).forEach((btn) => {
        btn.classList.toggle('is-favorited', nextFav);
        btn.setAttribute('aria-pressed', String(nextFav));
        const iconEl = btn.querySelector('.rail-icon');
        if (iconEl) iconEl.textContent = nextFav ? '💛' : '🤍';
      });
    });

    slide.querySelector('.reel-up-btn')?.addEventListener('click', () => {
      const prev = slide.previousElementSibling;
      if (prev && prev.classList.contains('reel-slide')) {
        prev.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      }
    });

    slide.querySelector('.reel-down-btn')?.addEventListener('click', () => {
      const next = slide.nextElementSibling;
      if (next && next.classList.contains('reel-slide')) {
        next.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      }
    });

    return slide;
  };

  const appendBatch = (count = 10) => {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i += 1) {
      const item = stream[renderedCount % stream.length];
      const slideEl = buildSlideElement(item, renderedCount);
      frag.appendChild(slideEl);
      slideObserver?.observe(slideEl);
      renderedCount += 1;
    }
    scroller.insertBefore(frag, sentinel);
  };

  slideObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
          activeSlideEl = entry.target;
          const pid = entry.target.dataset.placeId;
          const place = stream.find((p) => p.id === pid);
          if (place) {
            onActivePlaceChange(place);
          }
        }
      }
    },
    { root: scroller, threshold: 0.65 },
  );

  // Start stream focused on requested activePlaceId if present in current stream
  const startIdx = Math.max(0, stream.findIndex((p) => p.id === activePlaceId));
  renderedCount = startIdx;
  appendBatch(12);

  sentinelObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        appendBatch(8);
      }
    },
    { root: scroller, rootMargin: '600px' },
  );
  sentinelObserver.observe(sentinel);

  // Notify initial visible place cleanly
  const firstVisible = stream[startIdx % stream.length];
  if (firstVisible) {
    activeSlideEl = scroller.querySelector('.reel-slide');
    onActivePlaceChange(firstVisible);
  }

  if (effectiveAutoplay) {
    autoplayTimer = setInterval(() => {
      if (isGuideSpeaking() || !activeSlideEl) return;
      const next = activeSlideEl.nextElementSibling;
      if (next && next.classList.contains('reel-slide')) {
        next.scrollIntoView({ behavior: 'smooth' });
      }
    }, 9500);
  }

  return () => {
    if (autoplayTimer) clearInterval(autoplayTimer);
    slideObserver?.disconnect();
    sentinelObserver?.disconnect();
  };
}
