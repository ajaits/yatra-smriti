/**
 * Shared DOM sanitization, multi-photo galleries, tour-guide cards, and calm Speech Synthesis helpers.
 */

import { getScenicFallbackSvg } from './icons.js';
import {
  isGuideSpeaking,
  speakExpressiveGuide,
  stopGuideSpeech,
} from './audio-engine.js';

export function getPlaceStatusBadge(place) {
  if (place?.visited === false) {
    return {
      isVirtual: true,
      label: '✨ Not Visited · Virtual Tour',
    };
  }
  const datePart = place?.travelDateBadge || place?.travelDateLabel || place?.yatraName || 'Visited';
  return {
    isVirtual: false,
    label: `✓ Visited · ${datePart}`,
  };
}

export function getAudioKindBadge(kind) {
  switch (kind) {
    case 'temple-bhajan':
      return '🛕 Temple Song / Bhajan';
    case 'deity-hymn':
      return '🙏 Deity Rendition';
    case 'dance-culture':
      return '💃 Dance & Temple Arts';
    case 'podcast':
      return '🎙 Heritage Podcast';
    default:
      return '🎵 Temple Music';
  }
}

export function renderAudioLinksHtml(place) {
  const links = Array.isArray(place?.audioLinks) ? place.audioLinks : [];
  if (!links.length && !place?.ambientLabel) return '';
  return `
    <section class="tour-guide-card" aria-label="Temple Music, Dance and Podcasts">
      <div class="tour-guide-banner">
        <strong>🎧 Temple Bhajans, Dance &amp; Podcasts</strong>
        <span>${escapeHtml(place.ambientLabel || 'Devotional Soundscape')}</span>
      </div>
      <div class="audio-links-list">
        ${links
          .map((a) => {
            const ytId = a.youtubeId || '';
            const thumbUrl = ytId ? `https://img.youtube.com/vi/${escapeHtml(ytId)}/hqdefault.jpg` : '';
            return `
          <div class="audio-link-row">
            ${
              ytId
                ? `<button type="button" class="yt-mini-thumb-btn" data-play-audio-yt="${escapeHtml(ytId)}" data-audio-title="${escapeHtml(a.title)}" data-audio-url="${escapeHtml(a.url)}" aria-label="Play ${escapeHtml(a.title)}">
                    <img class="yt-mini-thumb" src="${thumbUrl}" alt="${escapeHtml(a.title)}" loading="lazy" />
                    <span class="yt-mini-play" aria-hidden="true">▶</span>
                  </button>`
                : ''
            }
            <div class="audio-link-meta">
              <div class="audio-link-badges">
                <span class="badge-pill">${getAudioKindBadge(a.kind)} · ${escapeHtml(a.durationHint || '')}</span>
                ${a.deityTag ? `<span class="deity-media-pill">🪔 ${escapeHtml(a.deityTag)}</span>` : ''}
              </div>
              <p class="tour-guide-text audio-link-title">${escapeHtml(a.title)}</p>
              <div class="audio-link-actions">
                ${
                  ytId
                    ? `<button type="button" class="btn btn-compact btn-primary" data-play-audio-yt="${escapeHtml(ytId)}" data-audio-title="${escapeHtml(a.title)}" data-audio-url="${escapeHtml(a.url)}">▶ Listen Here</button>`
                    : ''
                }
                <a href="${escapeHtml(a.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-compact btn-soft">YouTube ↗</a>
              </div>
            </div>
          </div>
        `;
          })
          .join('')}
      </div>
    </section>
  `;
}

export function renderPrasadAndFestivalsHtml(place) {
  if (!place) return '';
  const prasad = place.prasad;
  const hasAny = prasad?.title || place.rituals || place.annualFestivals || place.culturalPractice;
  if (!hasAny) return '';
  return `
    <section class="prasad-highlight-card" aria-label="Special Prasad, Rituals and Annual Celebrations">
      <div class="tour-guide-banner">
        <strong>🍯 Sacred Prasad, Rituals &amp; Annual Utsavs</strong>
        <span>Living Temple Traditions</span>
      </div>
      <div class="tour-guide-grid">
        ${
          prasad?.title
            ? `<div class="tour-guide-item">
                <h4 class="tour-guide-heading">🍯 Special Prasad &amp; Sacred Offerings</h4>
                <p class="tour-guide-text"><strong>${escapeHtml(prasad.title)}:</strong> ${escapeHtml(prasad.details || '')}</p>
              </div>`
            : ''
        }
        ${
          place.rituals
            ? `<div class="tour-guide-item">
                <h4 class="tour-guide-heading">🪔 Daily Rituals &amp; Ceremonies</h4>
                <p class="tour-guide-text">${escapeHtml(place.rituals)}</p>
              </div>`
            : ''
        }
        ${
          place.annualFestivals
            ? `<div class="tour-guide-item">
                <h4 class="tour-guide-heading">🎉 Annual Festivals &amp; Celebrations</h4>
                <p class="tour-guide-text">${escapeHtml(place.annualFestivals)}</p>
              </div>`
            : ''
        }
        ${
          place.culturalPractice
            ? `<div class="tour-guide-item">
                <h4 class="tour-guide-heading">💃 Cultural Music, Dance &amp; Arts</h4>
                <p class="tour-guide-text">${escapeHtml(place.culturalPractice)}</p>
              </div>`
            : ''
        }
      </div>
    </section>
  `;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getCategoryBadgeLabel(category) {
  switch (category) {
    case 'idol':
      return '🛕 Main Idol';
    case 'interior':
      return '🏛 Interiors';
    case 'scenic':
      return '🛣 Scenic Journey';
    case 'evening':
      return '🌙 Evening & Night Lights';
    case 'street':
      return '🏮 Streets & Bazaars';
    case 'festival':
      return '🎉 Festival Crowd';
    case 'prasad':
      return '🍯 Sacred Prasad';
    default:
      return '🌅 Exterior View';
  }
}

export function getGalleryItems(place) {
  let items = [];
  if (Array.isArray(place?.gallery) && place.gallery.length > 0) {
    items = place.gallery.filter((g) => g && g.url);
  } else {
    const url = place?.photoUrl || place?.fallbackPhotoUrl || '';
    if (url) {
      items = [
        {
          url,
          label: place?.isJourneyHighlight ? 'Scenic Vista' : 'Temple View',
          category: place?.isJourneyHighlight ? 'scenic' : 'exterior',
          caption: `${place?.name || 'Sacred Shrine'}${place?.location ? ` — ${place.location}` : ''}`,
        },
      ];
    }
  }
  const seenUrls = new Set();
  return items.filter((item) => {
    if (seenUrls.has(item.url)) return false;
    seenUrls.add(item.url);
    return true;
  });
}

export function renderVisualMediaHtml(place, altSuffix = '') {
  const photos = getGalleryItems(place);
  const first = photos[0];
  const fallbackSvg = getScenicFallbackSvg(place);
  if (!first) {
    return `<div class="media-frame">${fallbackSvg}</div>`;
  }
  const safeAlt = escapeHtml(`${place?.name || 'Sacred Shrine'}${altSuffix ? ` — ${altSuffix}` : ''}`);
  const isIdol = first.category === 'idol';
  return `
    <div class="media-frame">
      <img
        src="${escapeHtml(first.url)}"
        alt="${safeAlt}"
        class="media-photo ${isIdol ? 'is-portrait-idol' : ''}"
        loading="lazy"
        referrerpolicy="no-referrer"
      />
      ${
        photos.length > 1
          ? `<span class="gallery-count-badge" aria-hidden="true">📷 ${photos.length} Views</span>`
          : ''
      }
      <div class="media-fallback" hidden>${fallbackSvg}</div>
    </div>
  `;
}

export function renderPhotoGalleryHtml(place, opts = {}) {
  const photos = getGalleryItems(place);
  const fallbackSvg = getScenicFallbackSvg(place);
  if (photos.length === 0) {
    return `<div class="media-frame">${fallbackSvg}</div>`;
  }

  const initialIdx = Math.max(0, Math.min(opts.initialIndex || 0, photos.length - 1));
  const active = photos[initialIdx];
  const serializedPhotos = escapeHtml(JSON.stringify(photos));
  const placeTitle = escapeHtml(place?.name || 'Sacred Shrine');
  const isIdol = active.category === 'idol';

  return `
    <div class="gallery-viewer" data-photos="${serializedPhotos}" data-active-index="${initialIdx}" data-place-title="${placeTitle}">
      <div class="media-frame">
        <img
          src="${escapeHtml(active.url)}"
          alt="${placeTitle} — ${escapeHtml(active.label || active.caption || 'View')}"
          class="media-photo gallery-main-img ${isIdol ? 'is-portrait-idol' : ''}"
          loading="lazy"
          referrerpolicy="no-referrer"
        />
        <span class="gallery-badge-top">${escapeHtml(getCategoryBadgeLabel(active.category))}</span>
        ${
          photos.length > 1
            ? `<span class="gallery-count-badge">${initialIdx + 1} / ${photos.length}</span>`
            : ''
        }
        <div class="media-fallback" hidden>${fallbackSvg}</div>
      </div>

      <p class="gallery-caption">${escapeHtml(active.caption || `${place?.name || ''} — ${active.label || ''}`)}</p>

      ${
        photos.length > 1
          ? `
        <div class="gallery-controls">
          <button type="button" class="btn btn-compact gallery-prev-btn" aria-label="Previous photo">◀ Prev Photo</button>
          <div class="gallery-thumbs" role="group" aria-label="Select shrine photo view">
            ${photos
              .map(
                (p, i) => `
              <button type="button" class="gallery-thumb-btn ${i === initialIdx ? 'is-active' : ''}" data-thumb-idx="${i}" aria-pressed="${String(i === initialIdx)}">
                <img src="${escapeHtml(p.url)}" alt="" class="gallery-thumb-img" loading="lazy" referrerpolicy="no-referrer" aria-hidden="true" />
                <span class="gallery-thumb-label">${escapeHtml(p.label || `View ${i + 1}`)}</span>
              </button>
            `,
              )
              .join('')}
          </div>
          <button type="button" class="btn btn-compact gallery-next-btn" aria-label="Next photo">Next Photo ▶</button>
        </div>
      `
          : ''
      }
    </div>
  `;
}

export function wirePhotoGalleries(container, onInteract) {
  wireImageFallbacks(container);

  container.querySelectorAll('.gallery-viewer').forEach((viewer) => {
    let photos = [];
    try {
      photos = JSON.parse(viewer.dataset.photos || '[]');
    } catch {
      return;
    }
    if (photos.length <= 1) return;

    const mainImg = viewer.querySelector('.gallery-main-img');
    const fallbackEl = viewer.querySelector('.media-fallback');
    const catBadge = viewer.querySelector('.gallery-badge-top');
    const countBadge = viewer.querySelector('.gallery-count-badge');
    const captionEl = viewer.querySelector('.gallery-caption');
    const thumbBtns = Array.from(viewer.querySelectorAll('.gallery-thumb-btn'));
    const placeTitle = viewer.dataset.placeTitle || 'Sacred Shrine';

    const showIndex = (nextIdx) => {
      const idx = ((nextIdx % photos.length) + photos.length) % photos.length;
      const photo = photos[idx];
      if (!photo || !mainImg) return;

      viewer.dataset.activeIndex = String(idx);
      mainImg.hidden = false;
      if (fallbackEl) fallbackEl.hidden = true;
      mainImg.src = photo.url;
      mainImg.alt = `${placeTitle} — ${photo.label || photo.caption || 'View'}`;
      mainImg.classList.toggle('is-portrait-idol', photo.category === 'idol');

      if (catBadge) catBadge.textContent = getCategoryBadgeLabel(photo.category);
      if (countBadge) countBadge.textContent = `${idx + 1} / ${photos.length}`;
      if (captionEl) captionEl.textContent = photo.caption || `${placeTitle} — ${photo.label || ''}`;

      thumbBtns.forEach((btn, i) => {
        const active = i === idx;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      onInteract?.(idx, photo);
    };

    viewer.querySelector('.gallery-prev-btn')?.addEventListener('click', () => {
      const cur = Number.parseInt(viewer.dataset.activeIndex || '0', 10) || 0;
      showIndex(cur - 1);
    });

    viewer.querySelector('.gallery-next-btn')?.addEventListener('click', () => {
      const cur = Number.parseInt(viewer.dataset.activeIndex || '0', 10) || 0;
      showIndex(cur + 1);
    });

    thumbBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number.parseInt(btn.dataset.thumbIdx || '0', 10) || 0;
        showIndex(idx);
      });
    });
  });
}

export function renderTourGuideHtml(place) {
  const tg = place?.tourGuide || {};
  const myth = place?.mythology;
  const hist = place?.history;

  const mythText = myth
    ? `[${myth.epicSource}] Deity Form: ${myth.deityForm} — ${myth.episode}`
    : tg.mythologyRefs;
  const histText = hist
    ? `Age: ${hist.ageApprox} • Built / Patronized by: ${hist.builtBy}. ${hist.historicalEvents}`
    : tg.historicalDetails;

  const blocks = [
    tg.idolAndSanctum && {
      heading: '🛕 Main Idol & Sanctum',
      text: tg.idolAndSanctum,
    },
    tg.popularLegends && {
      heading: '📜 Popular Legends & Sthala Purana',
      text: tg.popularLegends,
    },
    mythText && {
      heading: '📖 Epic Mythology & Specific Deity Form',
      text: mythText,
    },
    histText && {
      heading: '🏛 Temple Age, Builders & Historical Milestones',
      text: histText,
    },
    tg.journeyTip && {
      heading: '🛣 Journey & En-Route Highlight',
      text: tg.journeyTip,
    },
  ].filter(Boolean);

  if (blocks.length === 0) return '';

  return `
    <section class="tour-guide-card" aria-label="Personal Tour Guide Details">
      <div class="tour-guide-banner">
        <strong>🎙 Personal Tour Guide</strong>
        <span>Idol, Epics, Temple Builders &amp; History</span>
      </div>
      ${
        myth?.epicSource || hist?.ageApprox
          ? `<div class="heritage-pills-row">
              ${myth?.epicSource ? `<span class="epic-badge-pill">📖 ${escapeHtml(myth.epicSource)}</span>` : ''}
              ${hist?.ageApprox ? `<span class="history-badge-pill">⏳ ${escapeHtml(hist.ageApprox)}</span>` : ''}
            </div>`
          : ''
      }
      <div class="tour-guide-grid">
        ${blocks
          .map(
            (b) => `
          <div class="tour-guide-item">
            <h4 class="tour-guide-heading">${b.heading}</h4>
            <p class="tour-guide-text">${escapeHtml(b.text)}</p>
          </div>
        `,
          )
          .join('')}
      </div>
    </section>
  `;
}

export function buildTourGuideSpeechText(place) {
  if (!place) return '';
  const parts = [
    `${place.name}, located in ${place.location || 'India'}.`,
    place.travelDateLabel ? `Trip date: ${place.travelDateLabel}.` : '',
    place.dayLabel ? `${place.dayLabel}.` : '',
    place.story || '',
    place.tourGuide?.idolAndSanctum ? `About the sacred idol and sanctum: ${place.tourGuide.idolAndSanctum}` : '',
    place.prasad?.title ? `Famous prasad: ${place.prasad.title}. ${place.prasad.details || ''}` : '',
    place.annualFestivals ? `Major annual festivals: ${place.annualFestivals}` : '',
    place.tourGuide?.popularLegends ? `Popular legend: ${place.tourGuide.popularLegends}` : '',
    place.history?.ageApprox ? `History and builders: ${place.history.ageApprox}, built by ${place.history.builtBy}.` : '',
  ];
  return parts.filter(Boolean).join(' ');
}

/**
 * Attach graceful image error fallback so broken/offline images reveal the inline SVG scene.
 */
export function wireImageFallbacks(container) {
  container.querySelectorAll('img.media-photo').forEach((img) => {
    if (img.dataset.fallbackWired) return;
    img.dataset.fallbackWired = '1';
    img.addEventListener('error', () => {
      img.hidden = true;
      const fallback = img.parentElement?.querySelector('.media-fallback');
      if (fallback) fallback.hidden = false;
    });
  });
}

export function speakStory(placeOrText, onStateChange, preferredVoiceUri = '') {
  if (!placeOrText) return;
  const placeObj = typeof placeOrText === 'object' ? placeOrText : { name: 'Pilgrimage Story', story: String(placeOrText), visited: true };
  speakExpressiveGuide(placeObj, { preferredVoiceUri, onStateChange });
}

export function stopSpeaking(onStateChange) {
  stopGuideSpeech();
  onStateChange?.(false);
}

export function isCurrentlySpeaking() {
  return isGuideSpeaking();
}
