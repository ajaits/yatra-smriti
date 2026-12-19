/**
 * Main Yatra Smriti PWA Controller.
 */

import {
  getSettings,
  loadInitialData,
  saveMemoryNote,
  saveSettings,
  toggleFavorite,
  toggleVisited,
} from './data-store.js';
import {
  escapeHtml,
  getAudioKindBadge,
  getGalleryItems,
  getPlaceStatusBadge,
  renderAudioLinksHtml,
  renderPhotoGalleryHtml,
  renderPrasadAndFestivalsHtml,
  renderTourGuideHtml,
  wirePhotoGalleries,
} from './dom-utils.js';
import {
  GUIDE_LANGUAGES,
  getActiveAmbienceInfo,
  getActiveVoiceSummary,
  getLocalizedGuidePreview,
  getVoicesList,
  isGuideSpeaking,
  playGentleBell,
  setAmbienceVolume,
  speakExpressiveGuide,
  startAmbience,
  stopAmbience,
  stopGuideSpeech,
} from './audio-engine.js';
import { renderFeedView } from './feed-view.js';
import { getAppEmblemSvg } from './icons.js';
import { extractYouTubeId } from './parsers.js';
import {
  downloadAnniversaryIcs,
  findOnThisDayMemories,
  requestAndDeliverMemoryNotification,
} from './memories-notifier.js';
import { renderMapView } from './map-view.js';
import { renderSyncView } from './sync-view.js';
import { renderTemplePickerView } from './temple-picker-view.js';
import { renderVideosView } from './videos-view.js';

let appState = null;
let settings = null;
let activeView = 'feed';
let activePlaceId = 'nepal-2019-08-2';
let activeTripFilter = 'all';
let mapTripFilter = 'all';
let mapViewMode = '2d-all';
let mapColorMode = 'status'; // 'status' | 'trip'
let picsFilter = 'all';
let selectedDeityId = 'char-dham-vishnu';
let videosSubTab = 'clips';
let videosAudioFilter = 'all';
let cleanupView = null;
let cleanupVirtualTour = null;
let lastFocusedElement = null;
let latestMemoryReport = null;

function showMemoryToast(memory, forceShow = false) {
  const toast = document.getElementById('memory-toast');
  if (!toast || !memory || !memory.place) return;
  const dismissKey = `yatra_smriti_toast_dismissed_${new Date().toISOString().slice(0, 10)}`;
  if (!forceShow) {
    try {
      if (sessionStorage.getItem(dismissKey) === '1') return;
    } catch {
      // ignore storage blocks
    }
  }

  const place = memory.place;
  const thumb = place.photoUrl || (place.gallery && place.gallery[0]?.url) || '';
  const isExact = memory.kind === 'exact';

  toast.innerHTML = `
    <div class="memory-toast-inner">
      ${thumb ? `<img src="${escapeHtml(thumb)}" alt="${escapeHtml(place.name)}" class="memory-toast-thumb" referrerpolicy="no-referrer" />` : ''}
      <div style="flex:1 1 auto; min-width:0; display:flex; flex-direction:column; gap:0.25rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem;">
          <span class="badge-pill" style="font-size:0.75rem;">${escapeHtml(memory.headline)}</span>
          <button type="button" class="btn-icon-close" id="toast-dismiss-btn" aria-label="Dismiss memory reminder">✕</button>
        </div>
        <strong style="font-family:var(--font-display); font-size:1rem; line-height:1.2;">${escapeHtml(place.name)}</strong>
        <p class="story-meta" style="font-size:0.78rem; margin:0;">${escapeHtml(memory.body)}</p>
        <div style="display:flex; gap:0.4rem; flex-wrap:wrap; margin-top:0.25rem;">
          <button type="button" class="btn btn-compact btn-primary" id="toast-relive-btn">🧭 ${isExact ? 'Relive This Day' : 'Relive Trip'}</button>
          <button type="button" class="btn btn-compact btn-soft" id="toast-story-btn">📖 Story</button>
          <button type="button" class="btn btn-compact" id="toast-guide-btn">🎙 Guide</button>
        </div>
      </div>
    </div>
  `;

  toast.hidden = false;
  toast.querySelector('#toast-dismiss-btn')?.addEventListener('click', () => {
    toast.hidden = true;
    try {
      sessionStorage.setItem(dismissKey, '1');
    } catch {
      // ignore
    }
  });
  toast.querySelector('#toast-relive-btn')?.addEventListener('click', (e) => {
    toast.hidden = true;
    activePlaceId = place.id;
    openVirtualTourDialog(place, e.currentTarget);
  });
  toast.querySelector('#toast-story-btn')?.addEventListener('click', (e) => {
    toast.hidden = true;
    openPlaceDetailDialog(place, e.currentTarget);
  });
  toast.querySelector('#toast-guide-btn')?.addEventListener('click', () => {
    speakExpressiveGuide(place, {
      lang: settings.guideLanguage || 'en-IN',
      preferredVoiceUri: settings.preferredVoiceUri,
    });
  });
}

function announce(message) {
  const statusEl = document.getElementById('live-status');
  if (statusEl) {
    statusEl.textContent = message;
  }
}

function getPlaceById(placeId) {
  if (!appState?.places?.length) return null;
  return appState.places.find((p) => p.id === placeId) || appState.places[0];
}

function applyComfortPreferences() {
  const root = document.documentElement;
  root.classList.remove('scale-standard', 'scale-large', 'scale-xlarge', 'high-contrast');
  root.classList.add(`scale-${settings.fontScale || 'standard'}`);
  if (settings.highContrast) root.classList.add('high-contrast');

  const soundBtn = document.getElementById('sound-btn');
  if (soundBtn) {
    soundBtn.textContent = settings.soundOn ? '🔊 Audio On' : '🔇 Audio';
    soundBtn.classList.toggle('btn-primary', Boolean(settings.soundOn));
    soundBtn.setAttribute('aria-pressed', String(Boolean(settings.soundOn)));
  }
}

function syncAudioStateWithPlace(place) {
  if (!settings?.soundOn || !place) return;
  startAmbience(place, settings.ambienceVolume ?? 0.55);
}

function syncNavTabs() {
  document.querySelectorAll('[data-view]').forEach((btn) => {
    const isCurrent = btn.dataset.view === activeView;
    if (isCurrent) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
}

function syncUrlHash() {
  const parts = [`view=${encodeURIComponent(activeView)}`];
  if (activeView === 'map') {
    parts.push(`mode=${encodeURIComponent(mapViewMode)}`);
    if (activePlaceId) {
      parts.push(`place=${encodeURIComponent(activePlaceId)}`);
    }
  }
  const nextHash = `#${parts.join('&')}`;
  if (window.location.hash !== nextHash) {
    history.replaceState(null, '', nextHash);
  }
}

function readHashOnStart() {
  const raw = window.location.hash.replace(/^#/, '');
  if (!raw) return;
  const params = new URLSearchParams(raw);
  const v = params.get('view');
  const m = params.get('mode');
  const p = params.get('place');
  if (v && ['feed', 'map', 'temples', 'videos', 'sync'].includes(v)) activeView = v;
  if (m && ['2d-all', '3d-himalaya'].includes(m)) mapViewMode = m;
  if (p) activePlaceId = p;
}

function wireAudioTriggers(containerEl) {
  containerEl.querySelectorAll('[data-play-audio-yt]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      openVideoDialog(
        {
          name: btn.dataset.audioTitle || 'Devotional Audio',
          location: 'YouTube Podcasts & Temple Chants',
          youtubeId: btn.dataset.playAudioYt,
          videoUrl: btn.dataset.audioUrl || `https://www.youtube.com/watch?v=${btn.dataset.playAudioYt}`,
        },
        e.currentTarget,
      );
    });
  });
}

function openVideoDialog(place, triggerEl) {
  const dialog = document.getElementById('video-dialog');
  const body = document.getElementById('video-dialog-body');
  if (!dialog || !body) return;
  lastFocusedElement = triggerEl || document.activeElement;

  let activeYtId = place.youtubeId || extractYouTubeId(place.videoUrl);
  let activeTitle = place.name;
  let activeUrl = place.videoUrl || (activeYtId ? `https://www.youtube.com/watch?v=${activeYtId}` : '#');
  const relatedMedia = Array.isArray(place.audioLinks) ? place.audioLinks : [];

  const renderVideoFrame = () => {
    const safeTitle = escapeHtml(activeTitle);
    const safeUrl = escapeHtml(activeUrl);
    body.innerHTML = `
      <div class="dialog-header">
        <h2 id="video-dialog-title" class="story-title" style="font-size:1.25rem;">${safeTitle}</h2>
        <button type="button" class="btn-icon-close" id="close-video-btn" aria-label="Close video">✕</button>
      </div>
      <p class="story-meta">${escapeHtml(place.location || '')}</p>
      ${
        activeYtId
          ? `
        <div class="video-frame-wrap">
          <iframe
            src="https://www.youtube-nocookie.com/embed/${escapeHtml(activeYtId)}?rel=0"
            title="YouTube video for ${safeTitle}"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowfullscreen
          ></iframe>
        </div>
      `
          : '<p class="story-copy">Open the clip directly on YouTube below.</p>'
      }
      ${
        relatedMedia.length > 0
          ? `
        <div class="video-related-strip" aria-label="Temple Bhajans, Dance and Podcasts">
          ${relatedMedia
            .filter((m) => m.youtubeId)
            .map(
              (m) => `
            <button type="button" class="video-related-btn ${m.youtubeId === activeYtId ? 'is-active' : ''}" data-switch-yt="${escapeHtml(m.youtubeId)}" data-switch-title="${escapeHtml(m.title)}" data-switch-url="${escapeHtml(m.url)}">
              <img class="yt-mini-thumb" src="https://img.youtube.com/vi/${escapeHtml(m.youtubeId)}/hqdefault.jpg" alt="${escapeHtml(m.title)}" loading="lazy" />
              <span class="video-related-meta">
                <span class="badge-pill">${getAudioKindBadge(m.kind)}</span>
                <strong>${escapeHtml(m.title)}</strong>
              </span>
            </button>
          `,
            )
            .join('')}
        </div>
      `
          : ''
      }
      <div class="audio-link-actions">
        <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">
          Open in YouTube App / New Tab ↗
        </a>
      </div>
    `;

    body.querySelector('#close-video-btn')?.addEventListener('click', () => {
      dialog.close();
    });
    body.querySelectorAll('[data-switch-yt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeYtId = btn.dataset.switchYt;
        activeTitle = btn.dataset.switchTitle || place.name;
        activeUrl = btn.dataset.switchUrl || `https://www.youtube.com/watch?v=${activeYtId}`;
        renderVideoFrame();
      });
    });
  };

  renderVideoFrame();
  dialog.showModal();
}

function openAudioDialog(place, triggerEl) {
  const dialog = document.getElementById('audio-dialog');
  const body = document.getElementById('audio-dialog-body');
  if (!dialog || !body || !place) return;
  lastFocusedElement = triggerEl || document.activeElement;

  const speakingNow = isGuideSpeaking();
  const ambInfo = getActiveAmbienceInfo();
  const curLang = settings.guideLanguage || 'en-IN';
  const voiceSummary = getActiveVoiceSummary(curLang, settings.preferredVoiceUri);

  body.innerHTML = `
    <div class="dialog-header">
      <h2 id="audio-dialog-title" class="story-title" style="font-size:1.22rem;">🎧 Audio, Podcasts &amp; Temple Music</h2>
      <button type="button" class="btn-icon-close" id="close-audio-dlg-btn" aria-label="Close audio and podcasts">✕</button>
    </div>
    <p class="story-meta">${escapeHtml(place.name)} · ${escapeHtml(place.location || '')}</p>

    <div class="chip-strip" role="group" aria-label="Select audio tour language">
      ${GUIDE_LANGUAGES.map(
        (gl) => `
        <button type="button" class="chip ${curLang === gl.code ? 'is-active' : ''}" data-audio-lang="${escapeHtml(gl.code)}">
          ${escapeHtml(gl.label)}
        </button>
      `,
      ).join('')}
    </div>
    <p class="story-meta" style="font-size:0.8rem;">
      Active voice: ${escapeHtml(voiceSummary.voiceName)} (${escapeHtml(voiceSummary.voiceLang)})
      ${!voiceSummary.hasNativeVoice ? ' · Install Indian voice packs in OS/Chrome settings for native accent if needed.' : ''}
    </p>
    ${
      curLang !== 'en-IN'
        ? `<div class="tour-guide-item"><p class="tour-guide-text">${escapeHtml(getLocalizedGuidePreview(place, curLang))}</p></div>`
        : ''
    }

    <div class="action-grid">
      <button type="button" class="btn btn-primary" id="audio-dlg-guide-btn">
        ${speakingNow ? '⏹ Stop Tour Guide' : `🎙 Play Guide (${escapeHtml(GUIDE_LANGUAGES.find((g) => g.code === curLang)?.short || 'EN-IN')})`}
      </button>
      <button type="button" class="btn ${settings.soundOn ? 'btn-soft' : ''}" id="audio-dlg-amb-btn">
        ${ambInfo.active ? `🔔 Raga Score Active: ${escapeHtml(ambInfo.ragaSummary || ambInfo.label)}` : `🔊 Play Raga Ambience (${escapeHtml(place.ambientLabel || 'Sacred Raga')})`}
      </button>
    </div>
    ${ambInfo.ragaSummary ? `<p class="story-meta">🎼 Background Score: ${escapeHtml(ambInfo.ragaSummary)}</p>` : ''}

    ${renderAudioLinksHtml(place)}
  `;

  wireAudioTriggers(body);
  body.querySelector('#close-audio-dlg-btn')?.addEventListener('click', () => dialog.close());

  body.querySelectorAll('[data-audio-lang]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextLang = btn.dataset.audioLang;
      settings = await saveSettings({ guideLanguage: nextLang, preferredVoiceUri: '' });
      stopGuideSpeech();
      openAudioDialog(place, triggerEl);
    });
  });

  const guideBtn = body.querySelector('#audio-dlg-guide-btn');
  guideBtn?.addEventListener('click', () => {
    if (isGuideSpeaking()) {
      stopGuideSpeech();
      guideBtn.textContent = `🎙 Play Guide (${GUIDE_LANGUAGES.find((g) => g.code === curLang)?.short || 'EN-IN'})`;
    } else {
      speakExpressiveGuide(place, {
        lang: settings.guideLanguage || 'en-IN',
        preferredVoiceUri: settings.preferredVoiceUri,
        onStateChange: (sp) => {
          guideBtn.textContent = sp
            ? '⏹ Stop Tour Guide'
            : `🎙 Play Guide (${GUIDE_LANGUAGES.find((g) => g.code === (settings.guideLanguage || 'en-IN'))?.short || 'EN-IN'})`;
        },
      });
    }
  });

  const ambBtn = body.querySelector('#audio-dlg-amb-btn');
  ambBtn?.addEventListener('click', async () => {
    const turningOn = !settings.soundOn;
    if (turningOn) {
      startAmbience(place, settings.ambienceVolume ?? 0.55);
      const info = getActiveAmbienceInfo();
      ambBtn.textContent = `🔔 Raga Score Active: ${info.ragaSummary || info.label}`;
      ambBtn.classList.add('btn-soft');
    } else {
      stopAmbience();
      ambBtn.textContent = `🔊 Play Raga Ambience (${place.ambientLabel || 'Sacred Raga'})`;
      ambBtn.classList.remove('btn-soft');
    }
    settings = await saveSettings({ soundOn: turningOn });
    applyComfortPreferences();
  });

  dialog.showModal();
}

function openPlaceDetailDialog(place, triggerEl) {
  const dialog = document.getElementById('place-dialog');
  const body = document.getElementById('place-dialog-body');
  if (!dialog || !body || !place) return;
  lastFocusedElement = triggerEl || document.activeElement;
  activePlaceId = place.id;

  const badge = getPlaceStatusBadge(place);

  body.innerHTML = `
    <div class="dialog-header">
      <h2 id="place-dialog-title" class="story-title" style="font-size:1.25rem;">${escapeHtml(place.name)}</h2>
      <button type="button" class="btn-icon-close" id="close-place-btn" aria-label="Close story details">✕</button>
    </div>
    ${renderPhotoGalleryHtml(place)}
    <div style="display:flex; gap:0.45rem; flex-wrap:wrap; align-items:center;">
      <span class="badge-pill ${badge.isVirtual ? 'badge-virtual' : ''}">${escapeHtml(badge.label)}</span>
      ${place.use3DTerrain ? `<span class="badge-pill">🏔 Elevation ~${place.elevationMeters || 1500}m</span>` : ''}
    </div>
    <p class="story-meta">${escapeHtml(place.location)} · ${escapeHtml(place.dayLabel)}</p>
    <p class="story-copy">${escapeHtml(place.story)}</p>
    ${renderPrasadAndFestivalsHtml(place)}
    ${renderTourGuideHtml(place)}
    ${renderAudioLinksHtml(place)}
    <div class="action-grid">
      <button type="button" class="btn btn-primary" id="dlg-virtual-tour-btn">🧭 Guided Virtual Tour</button>
      <button type="button" class="btn" id="dlg-speak-btn">🎙 Indian Tour Guide</button>
      <button type="button" class="btn btn-soft" id="dlg-map-btn">🗺 2D Map</button>
      ${place.use3DTerrain ? `<button type="button" class="btn btn-soft" id="dlg-3d-btn">🏔 3D Himalayas</button>` : ''}
      ${place.videoUrl ? `<button type="button" class="btn btn-soft" id="dlg-video-btn">🎬 Video</button>` : ''}
      <button type="button" class="btn" id="dlg-visited-btn">
        ${place.visited === false ? '✓ Mark as Visited' : '✓ Visited'}
      </button>
    </div>
  `;

  wirePhotoGalleries(body);
  wireAudioTriggers(body);

  body.querySelector('#close-place-btn')?.addEventListener('click', () => {
    stopGuideSpeech();
    dialog.close();
  });

  body.querySelector('#dlg-virtual-tour-btn')?.addEventListener('click', (e) => {
    dialog.close();
    openVirtualTourDialog(place, e.currentTarget);
  });

  const speakBtn = body.querySelector('#dlg-speak-btn');
  speakBtn?.addEventListener('click', () => {
    if (isGuideSpeaking()) {
      stopGuideSpeech();
      speakBtn.textContent = '🎙 Indian Tour Guide';
    } else {
      speakExpressiveGuide(place, {
        lang: settings.guideLanguage || 'en-IN',
        preferredVoiceUri: settings.preferredVoiceUri,
        onStateChange: (sp) => {
          speakBtn.textContent = sp ? '⏹ Stop Guide' : '🎙 Indian Tour Guide';
        },
      });
    }
  });

  body.querySelector('#dlg-map-btn')?.addEventListener('click', () => {
    stopGuideSpeech();
    dialog.close();
    activePlaceId = place.id;
    mapTripFilter = 'all';
    mapViewMode = '2d-all';
    activeView = 'map';
    render();
  });

  body.querySelector('#dlg-3d-btn')?.addEventListener('click', () => {
    stopGuideSpeech();
    dialog.close();
    activePlaceId = place.id;
    mapTripFilter = 'all';
    mapViewMode = '3d-himalaya';
    activeView = 'map';
    render();
  });

  body.querySelector('#dlg-video-btn')?.addEventListener('click', (e) => {
    stopGuideSpeech();
    dialog.close();
    openVideoDialog(place, e.currentTarget);
  });

  body.querySelector('#dlg-visited-btn')?.addEventListener('click', async () => {
    await toggleVisited(place.id, place.visited === false);
    appState = await loadInitialData();
    const updated = getPlaceById(place.id);
    dialog.close();
    render();
    openPlaceDetailDialog(updated);
  });

  dialog.showModal();
}

function openVirtualTourDialog(startPlace, triggerEl, optionalList = null) {
  const dialog = document.getElementById('virtual-tour-dialog');
  const body = document.getElementById('virtual-tour-body');
  if (!dialog || !body || !startPlace) return;

  if (cleanupVirtualTour) {
    cleanupVirtualTour();
    cleanupVirtualTour = null;
  }

  lastFocusedElement = triggerEl || document.activeElement;
  const tourList = optionalList?.length ? optionalList : appState.places;
  let currentPlace = startPlace;
  let photoIdx = 0;
  let tourPaused =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let slideTimer = null;

  const stopTourTimers = () => {
    if (slideTimer) {
      clearInterval(slideTimer);
      slideTimer = null;
    }
  };

  const renderTourFrame = () => {
    activePlaceId = currentPlace.id;
    const photos = getGalleryItems(currentPlace);
    const safePhotoIdx = photos.length ? ((photoIdx % photos.length) + photos.length) % photos.length : 0;
    const activePhoto = photos[safePhotoIdx] || { url: currentPlace.photoUrl || '', category: 'exterior', label: 'Darshan', caption: currentPlace.name };
    const badge = getPlaceStatusBadge(currentPlace);
    const curIndexInList = Math.max(0, tourList.findIndex((p) => p.id === currentPlace.id));
    const nextPlace = tourList[(curIndexInList + 1) % tourList.length] || currentPlace;
    const isIdol = activePhoto.category === 'idol';
    const tg = currentPlace.tourGuide || {};

    const curLang = settings.guideLanguage || 'en-IN';
    const voiceSummary = getActiveVoiceSummary(curLang, settings.preferredVoiceUri);

    body.innerHTML = `
      <div class="vt-header">
        <div class="vt-title-wrap">
          <span class="badge-pill ${badge.isVirtual ? 'badge-virtual' : ''}">${escapeHtml(badge.label)}</span>
          <h2 id="virtual-tour-title" class="story-title" style="font-size:1.22rem;">🧭 ${escapeHtml(currentPlace.name)}</h2>
          <p class="story-meta">${escapeHtml(currentPlace.location)} · ${escapeHtml(currentPlace.ambientLabel || 'Sacred Ambience')}</p>
        </div>
        <button type="button" class="btn-icon-close" id="vt-close-btn" aria-label="Close virtual tour">✕</button>
      </div>

      <div class="vt-progress-row" aria-hidden="true">
        ${photos
          .map((_, i) => `<span class="vt-seg ${i === safePhotoIdx ? 'is-active' : i < safePhotoIdx ? 'is-done' : ''}"></span>`)
          .join('')}
      </div>

      <div class="vt-stage">
        <img
          src="${escapeHtml(activePhoto.url)}"
          alt="${escapeHtml(currentPlace.name)} — ${escapeHtml(activePhoto.label || 'View')}"
          class="vt-photo ${isIdol ? 'is-portrait-idol' : ''} ${!tourPaused ? 'vt-ken-burns' : ''}"
          referrerpolicy="no-referrer"
        />
        <span class="gallery-badge-top">${escapeHtml(activePhoto.label || 'Darshan')}</span>
        <span class="gallery-count-badge">${safePhotoIdx + 1} / ${Math.max(1, photos.length)}</span>
        <button type="button" class="vt-nav-arrow vt-prev" id="vt-prev-photo" aria-label="Previous photo">◀</button>
        <button type="button" class="vt-nav-arrow vt-next" id="vt-next-photo" aria-label="Next photo">▶</button>
        <div class="vt-caption-bar">
          <p>${escapeHtml(activePhoto.caption || currentPlace.story)}</p>
        </div>
      </div>

      <div class="chip-strip" role="group" aria-label="Choose audio tour language" style="padding-bottom:0;">
        ${GUIDE_LANGUAGES.map(
          (gl) => `
          <button type="button" class="chip ${curLang === gl.code ? 'is-active' : ''}" data-vt-lang="${escapeHtml(gl.code)}" style="min-height:40px; font-size:0.8rem;">
            ${escapeHtml(gl.label)}
          </button>
        `,
        ).join('')}
      </div>

      <div class="vt-narrative">
        ${
          curLang !== 'en-IN'
            ? `<p class="tour-guide-text" style="font-weight:700;">${escapeHtml(getLocalizedGuidePreview(currentPlace, curLang))}</p>`
            : `<p class="story-copy" style="font-size:0.95rem;">${escapeHtml(currentPlace.story)}</p>
               ${tg.idolAndSanctum ? `<p class="tour-guide-text"><strong>🛕 Sanctuary &amp; Idol:</strong> ${escapeHtml(tg.idolAndSanctum)}</p>` : ''}
               ${currentPlace.prasad?.title ? `<p class="tour-guide-text"><strong>🍯 Special Prasad:</strong> ${escapeHtml(currentPlace.prasad.title)}</p>` : ''}
               ${currentPlace.annualFestivals ? `<p class="tour-guide-text"><strong>🎉 Celebrations:</strong> ${escapeHtml(currentPlace.annualFestivals)}</p>` : ''}
               ${currentPlace.history?.ageApprox ? `<p class="tour-guide-text"><strong>🏛 Age &amp; Builders:</strong> ${escapeHtml(currentPlace.history.ageApprox)} — ${escapeHtml(currentPlace.history.builtBy || '')}</p>` : ''}
               ${currentPlace.mythology?.epicSource ? `<p class="tour-guide-text"><strong>📖 Epic Mythology:</strong> ${escapeHtml(currentPlace.mythology.epicSource)} (${escapeHtml(currentPlace.mythology.deityForm || '')})</p>` : ''}
               ${tg.popularLegends ? `<p class="tour-guide-text"><strong>📜 Legend:</strong> ${escapeHtml(tg.popularLegends)}</p>` : ''}`
        }
        <p class="story-meta" style="font-size:0.75rem;">🎙 Active voice: ${escapeHtml(voiceSummary.voiceName)} (${escapeHtml(voiceSummary.voiceLang)})</p>
      </div>

      <div class="vt-controls">
        <button type="button" class="btn btn-compact" id="vt-pause-btn">${tourPaused ? '▶ Resume Slides' : '⏸ Pause Slides'}</button>
        <button type="button" class="btn btn-compact btn-primary" id="vt-guide-btn">
          ${isGuideSpeaking() ? '⏹ Stop Guide' : `🎙 Play Guide (${escapeHtml(GUIDE_LANGUAGES.find((g) => g.code === curLang)?.short || 'EN-IN')})`}
        </button>
        <button type="button" class="btn btn-compact btn-soft" id="vt-audio-btn">🎧 Podcasts &amp; Music</button>
        <button type="button" class="btn btn-compact" id="vt-map-btn">
          ${currentPlace.use3DTerrain ? '🏔 3D Flyover' : '🗺 2D Map'}
        </button>
        ${
          currentPlace.videoUrl
            ? `<button type="button" class="btn btn-compact" id="vt-video-btn">🎬 Video</button>`
            : ''
        }
        <button type="button" class="btn btn-compact" id="vt-visited-btn">
          ${currentPlace.visited === false ? '✓ Mark Visited' : '✓ Visited'}
        </button>
        <button type="button" class="btn btn-compact btn-soft" id="vt-next-stop-btn" title="Next place: ${escapeHtml(nextPlace.name)}">Next Stop ▶</button>
      </div>
    `;

    syncAudioStateWithPlace(currentPlace);

    body.querySelectorAll('[data-vt-lang]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextLang = btn.dataset.vtLang;
        settings = await saveSettings({ guideLanguage: nextLang, preferredVoiceUri: '' });
        const wasSpeaking = isGuideSpeaking();
        stopGuideSpeech();
        renderTourFrame();
        if (wasSpeaking) {
          speakExpressiveGuide(currentPlace, {
            lang: nextLang,
            preferredVoiceUri: '',
            onStateChange: (sp) => {
              const gb = body.querySelector('#vt-guide-btn');
              if (gb) gb.textContent = sp ? '⏹ Stop Guide' : `🎙 Play Guide (${GUIDE_LANGUAGES.find((g) => g.code === nextLang)?.short || 'EN-IN'})`;
            },
          });
        }
      });
    });

    body.querySelector('#vt-close-btn')?.addEventListener('click', () => {
      dialog.close();
    });

    body.querySelector('#vt-prev-photo')?.addEventListener('click', () => {
      photoIdx = (safePhotoIdx - 1 + photos.length) % photos.length;
      tourPaused = true;
      stopTourTimers();
      renderTourFrame();
    });

    body.querySelector('#vt-next-photo')?.addEventListener('click', () => {
      photoIdx = (safePhotoIdx + 1) % photos.length;
      tourPaused = true;
      stopTourTimers();
      renderTourFrame();
    });

    body.querySelector('#vt-pause-btn')?.addEventListener('click', () => {
      tourPaused = !tourPaused;
      if (tourPaused) stopTourTimers();
      else restartTimer();
      renderTourFrame();
    });

    const guideBtn = body.querySelector('#vt-guide-btn');
    guideBtn?.addEventListener('click', () => {
      if (isGuideSpeaking()) {
        stopGuideSpeech();
        guideBtn.textContent = `🎙 Play Guide (${GUIDE_LANGUAGES.find((g) => g.code === (settings.guideLanguage || 'en-IN'))?.short || 'EN-IN'})`;
      } else {
        speakExpressiveGuide(currentPlace, {
          lang: settings.guideLanguage || 'en-IN',
          preferredVoiceUri: settings.preferredVoiceUri,
          onStateChange: (sp) => {
            if (guideBtn) {
              guideBtn.textContent = sp
                ? '⏹ Stop Guide'
                : `🎙 Play Guide (${GUIDE_LANGUAGES.find((g) => g.code === (settings.guideLanguage || 'en-IN'))?.short || 'EN-IN'})`;
            }
          },
        });
      }
    });

    body.querySelector('#vt-audio-btn')?.addEventListener('click', (e) => {
      openAudioDialog(currentPlace, e.currentTarget);
    });

    body.querySelector('#vt-map-btn')?.addEventListener('click', () => {
      dialog.close();
      activePlaceId = currentPlace.id;
      mapTripFilter = 'all';
      mapViewMode = currentPlace.use3DTerrain ? '3d-himalaya' : '2d-all';
      activeView = 'map';
      render();
    });

    body.querySelector('#vt-video-btn')?.addEventListener('click', (e) => {
      openVideoDialog(currentPlace, e.currentTarget);
    });

    body.querySelector('#vt-visited-btn')?.addEventListener('click', async () => {
      await toggleVisited(currentPlace.id, currentPlace.visited === false);
      appState = await loadInitialData();
      currentPlace = getPlaceById(currentPlace.id);
      render();
      renderTourFrame();
    });

    body.querySelector('#vt-next-stop-btn')?.addEventListener('click', () => {
      stopGuideSpeech();
      currentPlace = nextPlace;
      photoIdx = 0;
      restartTimer();
      renderTourFrame();
    });
  };

  const restartTimer = () => {
    stopTourTimers();
    if (!tourPaused) {
      slideTimer = setInterval(() => {
        const photos = getGalleryItems(currentPlace);
        if (photos.length > 1) {
          photoIdx = (photoIdx + 1) % photos.length;
          renderTourFrame();
        }
      }, 6500);
    }
  };

  cleanupVirtualTour = () => {
    stopTourTimers();
    stopGuideSpeech();
  };

  renderTourFrame();
  restartTimer();
  dialog.showModal();
}

function openMenuDialog(triggerEl) {
  const dialog = document.getElementById('menu-dialog');
  const body = document.getElementById('menu-dialog-body');
  if (!dialog || !body || !appState) return;
  lastFocusedElement = triggerEl || document.activeElement;

  const activePlace = getPlaceById(activePlaceId);
  const curLang = settings.guideLanguage || 'en-IN';
  const voices = getVoicesList(curLang);
  const voiceSummary = getActiveVoiceSummary(curLang, settings.preferredVoiceUri);
  const savedNotesCount = appState.places.filter((p) => Boolean(p.personalNote)).length;
  const visitedCount = appState.places.filter((p) => p.visited !== false).length;
  const virtualCount = appState.places.length - visitedCount;

  const filterChips = [
    { id: 'all', label: `All (${appState.places.length})` },
    { id: 'visited', label: `✓ Visited (${visitedCount})` },
    { id: 'virtual-wishlist', label: `✨ Virtual Tour (${virtualCount})` },
    { id: 'festival-prasad', label: '🍯 Prasad & Festivals' },
    { id: 'scenic-journeys', label: '🛣 Doli, Pony, Boat & Drives' },
    { id: 'himalayas-3d', label: '🏔 3D Himalayas' },
    { id: 'char-dham', label: '🏆 4/4 Char Dham' },
    { id: 'favorites', label: '💛 Favorites' },
    ...appState.trips.map((t) => ({
      id: t.id,
      label: `${t.dateBadge || t.yearMonth} · ${t.name.split('—')[0].split('(')[0].trim().slice(0, 22)}`,
    })),
  ];

  body.innerHTML = `
    <div class="dialog-header">
      <h2 id="menu-dialog-title" class="story-title" style="font-size:1.25rem;">☰ Menu — Trips, Places &amp; Notes</h2>
      <button type="button" class="btn-icon-close" id="close-menu-btn" aria-label="Close menu">✕</button>
    </div>

    <section class="menu-section" id="menu-section-trips">
      <h3 class="menu-heading">🗺 Trips &amp; Places (${appState.trips.length} Yatras · ${appState.places.length} Stops)</h3>
      <div class="chip-strip" style="flex-wrap:wrap; overflow:visible;">
        ${filterChips
          .map(
            (c) => `
          <button type="button" class="chip ${activeTripFilter === c.id ? 'is-active' : ''}" data-menu-filter="${escapeHtml(c.id)}">
            ${escapeHtml(c.label)}
          </button>
        `,
          )
          .join('')}
      </div>
      <label for="menu-place-search" class="story-meta" style="font-size:0.82rem; margin-top:0.2rem;">Quick-jump to any shrine, river drive, doli/pony trail or landmark:</label>
      <input id="menu-place-search" type="search" class="text-input" placeholder="Search 129 temples, river drives, doli/pony..." autocomplete="off" />
      <div class="menu-places-list" id="menu-places-list" role="list"></div>
    </section>

    <section class="menu-section" id="menu-section-notifications">
      <h3 class="menu-heading">🕰 "This Day That Year" Memory Notifications</h3>
      <div id="menu-memory-preview" class="tour-guide-card" style="padding:0.75rem;">
        ${
          latestMemoryReport?.spotlight
            ? `
          <strong style="font-size:0.9rem;">${escapeHtml(latestMemoryReport.spotlight.headline)}</strong>
          <p class="tour-guide-text" style="font-size:0.84rem; margin:0.25rem 0;">${escapeHtml(latestMemoryReport.spotlight.body)}</p>
        `
            : '<p class="tour-guide-text">Browse any past trip anniversary below.</p>'
        }
      </div>
      <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
        <button type="button" class="btn btn-compact ${settings.memoryRemindersOn ? 'btn-primary' : ''}" id="menu-reminders-toggle">
          ${settings.memoryRemindersOn ? '🔔 Daily Reminders: On' : '🔕 Enable Memory Notifications'}
        </button>
        <button type="button" class="btn btn-compact btn-soft" id="menu-test-notify-btn">✨ Preview Reminder</button>
        <button type="button" class="btn btn-compact" id="menu-ics-btn">📅 Yearly Phone Calendar (.ics)</button>
      </div>
      <div style="display:flex; flex-direction:column; gap:0.4rem;">
        <label for="menu-memory-date-picker" class="story-meta" style="font-size:0.82rem;">Check memories for any calendar day (Month / Day):</label>
        <div style="display:flex; gap:0.45rem; flex-wrap:wrap; align-items:center;">
          <input id="menu-memory-date-picker" type="date" class="text-input" style="max-width:190px;" value="2026-01-26" />
          <div class="chip-strip" style="flex:1 1 auto; padding-bottom:0;">
            <button type="button" class="chip" data-check-date="2026-01-09">Jan 9 · Pancha Ranga</button>
            <button type="button" class="chip" data-check-date="2026-01-26">Jan 26 · Kerala</button>
            <button type="button" class="chip" data-check-date="2026-02-24">Feb 24 · Bhadrachalam</button>
            <button type="button" class="chip" data-check-date="2026-08-19">Aug 19 · Muktinath</button>
            <button type="button" class="chip" data-check-date="2026-10-16">Oct 16 · Kedarnath</button>
            <button type="button" class="chip" data-check-date="2026-11-18">Nov 18 · Puri &amp; Konark</button>
          </div>
        </div>
        <div id="menu-memory-date-result" class="story-meta" style="font-size:0.82rem;"></div>
      </div>
    </section>

    <section class="menu-section" id="menu-section-audio">
      <h3 class="menu-heading">🎙 Tour Guide Language, Indian Accent &amp; Temple Music</h3>
      <div class="chip-strip" role="group" aria-label="Select audio tour language" style="padding-bottom:0.1rem;">
        ${GUIDE_LANGUAGES.map(
          (gl) => `
          <button type="button" class="chip ${curLang === gl.code ? 'is-active' : ''}" data-menu-lang="${escapeHtml(gl.code)}">
            ${escapeHtml(gl.label)}
          </button>
        `,
        ).join('')}
      </div>
      <p class="story-meta" id="menu-voice-status" style="font-size:0.8rem;">
        Active voice: ${escapeHtml(voiceSummary.voiceName)} (${escapeHtml(voiceSummary.voiceLang)})
      </p>
      <label for="menu-voice-select" class="story-meta" style="font-size:0.84rem;">Choose Preferred Voice (${escapeHtml(curLang)} prioritized):</label>
      <select id="menu-voice-select" class="text-input">
        <option value="">Auto (Best voice for ${escapeHtml(curLang)})</option>
        ${voices
          .slice(0, 24)
          .map(
            (v) => `
          <option value="${escapeHtml(v.voiceURI)}" ${settings.preferredVoiceUri === v.voiceURI ? 'selected' : ''}>
            ${escapeHtml(v.name)} (${escapeHtml(v.lang)})
          </option>
        `,
          )
          .join('')}
      </select>

      <div style="display:flex; align-items:center; justify-content:space-between; gap:0.75rem; flex-wrap:wrap;">
        <label for="menu-ambience-range" class="story-meta" style="font-size:0.84rem;">Temple &amp; River Ambience Volume</label>
        <input id="menu-ambience-range" type="range" min="0.08" max="0.75" step="0.05" value="${escapeHtml(settings.ambienceVolume ?? 0.35)}" />
      </div>
      <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
        <button type="button" class="btn btn-compact ${settings.soundOn ? 'btn-primary' : ''}" id="menu-sound-toggle">
          ${settings.soundOn ? '🔊 Background Music On' : '🔇 Turn On Temple Ambience'}
        </button>
        ${
          activePlace
            ? `<button type="button" class="btn btn-compact btn-soft" id="menu-open-audio-btn">🎧 Podcasts &amp; Music for This Place</button>`
            : ''
        }
      </div>
    </section>

    <section class="menu-section" id="menu-section-comfort">
      <h3 class="menu-heading">👁 Reading Comfort &amp; Gentle Autoplay</h3>
      <div class="comfort-toolbar">
        <button type="button" class="btn btn-compact ${settings.fontScale === 'standard' ? 'btn-primary' : ''}" data-font-scale="standard">A</button>
        <button type="button" class="btn btn-compact ${settings.fontScale === 'large' ? 'btn-primary' : ''}" data-font-scale="large">A+</button>
        <button type="button" class="btn btn-compact ${settings.fontScale === 'xlarge' ? 'btn-primary' : ''}" data-font-scale="xlarge">A++</button>
        <button type="button" class="btn btn-compact ${settings.highContrast ? 'btn-primary' : ''}" id="menu-contrast-btn">High Contrast</button>
        <button type="button" class="btn btn-compact ${settings.autoplayOn ? 'btn-primary' : ''}" id="menu-autoplay-btn">
          ${settings.autoplayOn ? '▶ Gentle Autoplay: On' : '⏸ Gentle Autoplay: Off'}
        </button>
      </div>
    </section>

    <section class="menu-section" id="menu-section-sync">
      <h3 class="menu-heading">📊 Google Sheet &amp; Offline Gmail Sync</h3>
      <button type="button" class="btn btn-soft" id="menu-open-sync-btn">Open Sheet &amp; Gmail Sync Tools</button>
    </section>

    <section class="menu-section" id="menu-section-note">
      <h3 class="menu-heading">✍ Personal Memory Note (${savedNotesCount} saved on device)</h3>
      ${
        activePlace
          ? `
        <p class="story-meta" style="font-size:0.84rem;">Active stop: ${escapeHtml(activePlace.name)}</p>
        <textarea id="menu-note-input" rows="2" class="note-textarea" placeholder="Add a cherished memory, fellow pilgrim, or prasad detail...">${escapeHtml(activePlace.personalNote || '')}</textarea>
        <div style="display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center;">
          <button type="button" class="btn btn-compact btn-primary" id="menu-save-note-btn">Save Memory Note</button>
          <span class="story-meta" id="menu-note-saved-msg" style="font-size:0.8rem;"></span>
        </div>
      `
          : '<p class="story-copy">Open any story or map pin to jot a personal memory.</p>'
      }
    </section>
  `;

  const renderMenuPlacesList = (query = '') => {
    const listEl = body.querySelector('#menu-places-list');
    if (!listEl) return;
    const q = query.trim().toLowerCase();
    const matches = appState.places
      .filter((p) => {
        if (!q) return true;
        return `${p.name} ${p.location} ${p.yatraName} ${p.deity} ${p.prasad?.title || ''} ${p.annualFestivals || ''} ${p.history?.builtBy || ''} ${p.mythology?.epicSource || ''}`
          .toLowerCase()
          .includes(q);
      })
      .slice(0, 60);

    if (matches.length === 0) {
      listEl.innerHTML = '<p class="story-meta" style="font-size:0.82rem; padding:0.4rem;">No matching places found.</p>';
      return;
    }

    listEl.innerHTML = matches
      .map((p) => {
        const isVirt = p.visited === false;
        return `
        <button type="button" class="menu-place-item ${p.id === activePlaceId ? 'is-active' : ''}" data-jump-place="${escapeHtml(p.id)}" role="listitem">
          <span style="text-align:left; flex:1 1 auto; min-width:0;">
            <strong style="display:block; font-size:0.86rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(p.name)}</strong>
            <span class="story-meta" style="font-size:0.74rem;">${escapeHtml(p.location)}</span>
          </span>
          <span class="badge-pill ${isVirt ? 'badge-virtual' : ''}" style="font-size:0.7rem;">
            ${isVirt ? '✨ Virtual' : `✓ ${escapeHtml(p.travelDateBadge || 'Visited')}`}
          </span>
        </button>
      `;
      })
      .join('');

    listEl.querySelectorAll('[data-jump-place]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePlaceId = btn.dataset.jumpPlace;
        dialog.close();
        render();
      });
    });
  };

  renderMenuPlacesList('');
  body.querySelector('#menu-place-search')?.addEventListener('input', (e) => {
    renderMenuPlacesList(e.target.value);
  });

  body.querySelector('#close-menu-btn')?.addEventListener('click', () => dialog.close());

  body.querySelector('#menu-save-note-btn')?.addEventListener('click', async () => {
    if (!activePlace) return;
    const text = body.querySelector('#menu-note-input')?.value || '';
    await saveMemoryNote(activePlace.id, text);
    appState = await loadInitialData();
    const msgEl = body.querySelector('#menu-note-saved-msg');
    if (msgEl) msgEl.textContent = '✓ Saved on this device';
    announce('Memory note saved on this device.');
  });

  const renderDateLookupResult = (isoDateStr, triggerPopToast = false) => {
    if (!isoDateStr) return;
    const report = findOnThisDayMemories(appState.trips, appState.places, new Date(`${isoDateStr}T10:00:00Z`));
    const match = report.exactMatches[0] || report.spotlight;
    const resultEl = body.querySelector('#menu-memory-date-result');
    if (resultEl && match) {
      resultEl.innerHTML = `
        <strong>${escapeHtml(match.headline)}</strong> — ${escapeHtml(match.body)}
        ${
          match.place
            ? `<button type="button" class="btn btn-compact btn-primary" id="menu-date-relive-btn" style="margin-top:0.35rem;">🧭 Open ${escapeHtml(match.place.name.split('(')[0].trim())}</button>`
            : ''
        }
      `;
      resultEl.querySelector('#menu-date-relive-btn')?.addEventListener('click', (e) => {
        dialog.close();
        activePlaceId = match.place.id;
        openVirtualTourDialog(match.place, e.currentTarget);
      });
    }
    if (triggerPopToast && match) {
      showMemoryToast(match, true);
    }
  };

  body.querySelector('#menu-reminders-toggle')?.addEventListener('click', async (e) => {
    const nextOn = !settings.memoryRemindersOn;
    if (nextOn) {
      const mem = latestMemoryReport?.spotlight;
      const res = await requestAndDeliverMemoryNotification(mem, { requestPermission: true });
      if (res.permission === 'denied') {
        announce('Notifications are blocked in browser settings. You can still use the Yearly Phone Calendar download!');
      }
    }
    settings = await saveSettings({ memoryRemindersOn: nextOn });
    e.currentTarget.classList.toggle('btn-primary', nextOn);
    e.currentTarget.textContent = nextOn ? '🔔 Daily Reminders: On' : '🔕 Enable Memory Notifications';
  });

  body.querySelector('#menu-test-notify-btn')?.addEventListener('click', async () => {
    const mem = latestMemoryReport?.spotlight;
    if (mem) {
      showMemoryToast(mem, true);
      await requestAndDeliverMemoryNotification(mem, { requestPermission: settings.memoryRemindersOn });
    }
  });

  body.querySelector('#menu-ics-btn')?.addEventListener('click', () => {
    downloadAnniversaryIcs(appState.trips, appState.places);
    announce('Yearly pilgrimage anniversary calendar downloaded.');
  });

  body.querySelector('#menu-memory-date-picker')?.addEventListener('change', (e) => {
    renderDateLookupResult(e.target.value, false);
  });

  body.querySelectorAll('[data-check-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dStr = btn.dataset.checkDate;
      const input = body.querySelector('#menu-memory-date-picker');
      if (input) input.value = dStr;
      renderDateLookupResult(dStr, true);
    });
  });

  body.querySelectorAll('[data-menu-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTripFilter = btn.dataset.menuFilter;
      activeView = 'feed';
      dialog.close();
      render();
    });
  });

  body.querySelectorAll('[data-menu-lang]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextLang = btn.dataset.menuLang;
      settings = await saveSettings({ guideLanguage: nextLang, preferredVoiceUri: '' });
      dialog.close();
      openMenuDialog(triggerEl);
    });
  });

  body.querySelector('#menu-voice-select')?.addEventListener('change', async (e) => {
    settings = await saveSettings({ preferredVoiceUri: e.target.value });
    const vs = getActiveVoiceSummary(settings.guideLanguage || 'en-IN', settings.preferredVoiceUri);
    const stEl = body.querySelector('#menu-voice-status');
    if (stEl) stEl.textContent = `Active voice: ${vs.voiceName} (${vs.voiceLang})`;
  });

  body.querySelector('#menu-ambience-range')?.addEventListener('input', async (e) => {
    const val = Number.parseFloat(e.target.value) || 0.35;
    setAmbienceVolume(val);
    settings = await saveSettings({ ambienceVolume: val });
  });

  body.querySelector('#menu-sound-toggle')?.addEventListener('click', async (e) => {
    const nextSound = !settings.soundOn;
    settings = await saveSettings({ soundOn: nextSound });
    applyComfortPreferences();
    e.currentTarget.classList.toggle('btn-primary', nextSound);
    e.currentTarget.textContent = nextSound ? '🔊 Background Music On' : '🔇 Turn On Temple Ambience';
    if (nextSound) syncAudioStateWithPlace(getPlaceById(activePlaceId));
    else {
      stopAmbience();
      stopGuideSpeech();
    }
  });

  body.querySelector('#menu-open-audio-btn')?.addEventListener('click', (e) => {
    dialog.close();
    if (activePlace) openAudioDialog(activePlace, e.currentTarget);
  });

  body.querySelectorAll('[data-font-scale]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      settings = await saveSettings({ fontScale: btn.dataset.fontScale });
      applyComfortPreferences();
      body.querySelectorAll('[data-font-scale]').forEach((b) =>
        b.classList.toggle('btn-primary', b.dataset.fontScale === settings.fontScale),
      );
      announce(`Text size set to ${btn.dataset.fontScale}.`);
    });
  });

  body.querySelector('#menu-contrast-btn')?.addEventListener('click', async (e) => {
    settings = await saveSettings({ highContrast: !settings.highContrast });
    applyComfortPreferences();
    e.currentTarget.classList.toggle('btn-primary', Boolean(settings.highContrast));
  });

  body.querySelector('#menu-autoplay-btn')?.addEventListener('click', async (e) => {
    settings = await saveSettings({ autoplayOn: !settings.autoplayOn });
    e.currentTarget.classList.toggle('btn-primary', Boolean(settings.autoplayOn));
    e.currentTarget.textContent = settings.autoplayOn ? '▶ Gentle Autoplay: On' : '⏸ Gentle Autoplay: Off';
    if (activeView === 'feed') render();
  });

  body.querySelector('#menu-open-sync-btn')?.addEventListener('click', () => {
    dialog.close();
    activeView = 'sync';
    render();
  });

  dialog.showModal();
}

function render() {
  if (cleanupView) {
    cleanupView();
    cleanupView = null;
  }
  applyComfortPreferences();
  syncNavTabs();
  syncUrlHash();

  const stage = document.getElementById('app-stage');
  if (!stage || !appState) return;
  stage.classList.toggle('is-reels-mode', activeView === 'feed');
  stage.classList.toggle('is-map-mode', activeView === 'map');

  if (activeView === 'feed') {
    cleanupView = renderFeedView(stage, {
      state: appState,
      settings,
      activePlaceId,
      activeTripFilter,
      onClearFilter: () => {
        activeTripFilter = 'all';
        render();
      },
      onActivePlaceChange: (place) => {
        if (!place) return;
        activePlaceId = place.id;
        syncAudioStateWithPlace(place);
      },
      onOpenMenu: openMenuDialog,
      onOpenVirtualTour: (place, el, list) => openVirtualTourDialog(place, el, list),
      onOpenPlaceDetail: openPlaceDetailDialog,
      onOpenVideo: openVideoDialog,
      onOpenAudio: openAudioDialog,
      onJumpToMap: (place, requestedMode) => {
        if (place?.id) activePlaceId = place.id;
        mapTripFilter = 'all';
        mapViewMode = requestedMode || (place?.use3DTerrain ? '3d-himalaya' : '2d-all');
        activeView = 'map';
        render();
      },
      onToggleFavorite: async (placeId) => {
        await toggleFavorite(placeId);
        appState = await loadInitialData();
        const updated = getPlaceById(placeId);
        return Boolean(updated?.isFavorite);
      },
      onNotify: announce,
    });
  } else if (activeView === 'map') {
    cleanupView = renderMapView(stage, {
      state: appState,
      settings,
      selectedPlaceId: activePlaceId,
      onSelectPlaceId: (id) => {
        activePlaceId = id;
        syncUrlHash();
        syncAudioStateWithPlace(getPlaceById(id));
      },
      mapTripFilter,
      onChangeMapTripFilter: (f) => {
        mapTripFilter = f;
        render();
      },
      mapViewMode,
      onChangeMapViewMode: (mode) => {
        mapViewMode = mode;
        render();
      },
      mapColorMode,
      onChangeMapColorMode: (mode) => {
        mapColorMode = mode;
        render();
      },
      onToggleVisited: async (placeId, nextVisited) => {
        await toggleVisited(placeId, nextVisited);
        appState = await loadInitialData();
        render();
      },
      onOpenPlaceDetail: openPlaceDetailDialog,
      onOpenVirtualTour: (place, el) => openVirtualTourDialog(place, el),
      onOpenVideo: openVideoDialog,
      onNotify: announce,
    });
  } else if (activeView === 'temples') {
    renderTemplePickerView(stage, {
      state: appState,
      picsFilter,
      onChangePicsFilter: (f) => {
        picsFilter = f;
        render();
      },
      selectedDeityId,
      onSelectDeityId: (id) => {
        selectedDeityId = id;
        render();
      },
      onPlayYatra: (yatraId) => {
        activeTripFilter = yatraId;
        activeView = 'feed';
        render();
      },
      onJumpToMap: (place, yatraId) => {
        if (place?.id) activePlaceId = place.id;
        mapTripFilter = yatraId || 'all';
        mapViewMode = '2d-all';
        activeView = 'map';
        render();
      },
      onOpenPlaceDetail: openPlaceDetailDialog,
      onOpenVirtualTour: (place, el) => openVirtualTourDialog(place, el),
      onOpenVideo: openVideoDialog,
    });
  } else if (activeView === 'videos') {
    renderVideosView(stage, {
      state: appState,
      subTab: videosSubTab,
      audioFilter: videosAudioFilter,
      onChangeSubTab: (tab) => {
        videosSubTab = tab;
        render();
      },
      onChangeAudioFilter: (f) => {
        videosAudioFilter = f;
        render();
      },
      onOpenVideo: openVideoDialog,
      onOpenVirtualTour: (place, el) => openVirtualTourDialog(place, el),
      onOpenAudio: openAudioDialog,
      onPlayEmbeddedTrack: openVideoDialog,
    });
  } else {
    renderSyncView(stage, {
      state: appState,
      settings,
      onDataChanged: async () => {
        appState = await loadInitialData();
        render();
      },
      onSettingsChanged: (next) => {
        settings = next;
        render();
      },
      onNotify: announce,
      onNavigate: (view, opts = {}) => {
        activeView = view;
        if (opts.tripFilter) activeTripFilter = opts.tripFilter;
        render();
      },
    });
  }
}

async function init() {
  const logoSlot = document.getElementById('brand-logo');
  if (logoSlot) logoSlot.innerHTML = getAppEmblemSvg();

  readHashOnStart();
  settings = await getSettings();
  appState = await loadInitialData();

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.getVoices();
  }

  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopGuideSpeech();
      activeView = btn.dataset.view;
      render();
    });
  });

  document.getElementById('sound-btn')?.addEventListener('click', async () => {
    const nextSound = !settings.soundOn;
    if (nextSound) {
      startAmbience(getPlaceById(activePlaceId), settings.ambienceVolume ?? 0.55);
    } else {
      stopAmbience();
      stopGuideSpeech();
    }
    settings = await saveSettings({ soundOn: nextSound });
    applyComfortPreferences();
    if (nextSound) {
      const info = getActiveAmbienceInfo();
      announce(`Sacred raga score enabled: ${info.ragaSummary || 'Temple Ambience'}.`);
    } else {
      announce('Audio turned off.');
    }
  });

  document.getElementById('menu-btn')?.addEventListener('click', (e) => {
    openMenuDialog(e.currentTarget);
  });

  ['video-dialog', 'place-dialog', 'audio-dialog', 'menu-dialog', 'virtual-tour-dialog'].forEach((id) => {
    const dlg = document.getElementById(id);
    if (!dlg) return;
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
    dlg.addEventListener('close', () => {
      const body = dlg.querySelector('.dialog-inner');
      if (id === 'video-dialog' && body) body.innerHTML = '';
      if (id === 'virtual-tour-dialog' && cleanupVirtualTour) {
        cleanupVirtualTour();
        cleanupVirtualTour = null;
      }
      if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
        lastFocusedElement.focus();
      }
    });
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Evaluate "On This Day / This Day That Year" pilgrimage memories
  latestMemoryReport = findOnThisDayMemories(appState.trips, appState.places, new Date());
  const menuBtn = document.getElementById('menu-btn');
  if (latestMemoryReport.exactMatches.length > 0 && menuBtn) {
    menuBtn.classList.add('has-memory-dot');
  }
  if (latestMemoryReport.spotlight) {
    showMemoryToast(latestMemoryReport.spotlight, false);
    const todayIso = new Date().toISOString().slice(0, 10);
    if (
      settings.memoryRemindersOn &&
      settings.lastNotifiedDate !== todayIso &&
      latestMemoryReport.spotlight.daysUntil <= 3
    ) {
      await requestAndDeliverMemoryNotification(latestMemoryReport.spotlight, { requestPermission: false });
      settings = await saveSettings({ lastNotifiedDate: todayIso });
    }
  }

  render();
}

init().catch((err) => {
  const stage = document.getElementById('app-stage');
  if (stage) {
    stage.innerHTML = `<div class="card sync-panel"><h2 class="story-title">Unable to start Yatra Smriti</h2><p class="story-copy">${escapeHtml(err.message)}</p></div>`;
  }
});
