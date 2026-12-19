/**
 * Videos, Podcasts & Temple Devotional Music Hub.
 */

import { escapeHtml, getAudioKindBadge, getPlaceStatusBadge } from './dom-utils.js';

export function renderVideosView(container, ctx) {
  const {
    state,
    subTab = 'clips', // 'clips' | 'audio'
    audioFilter = 'all', // 'all' | 'temple-bhajan' | 'deity-hymn' | 'dance-culture' | 'podcast'
    onChangeSubTab,
    onChangeAudioFilter,
    onOpenVideo,
    onOpenVirtualTour,
    onOpenAudio,
    onPlayEmbeddedTrack,
  } = ctx;

  const videoPlaces = state.places.filter((p) => p.youtubeId || p.videoUrl);

  // Deduplicate podcasts & temple music tracks across the archive
  const trackMap = new Map();
  for (const p of state.places) {
    for (const track of p.audioLinks || []) {
      const key = track.youtubeId || track.url || track.title;
      if (!trackMap.has(key)) {
        trackMap.set(key, {
          ...track,
          samplePlace: p,
        });
      }
    }
  }
  let audioTracks = Array.from(trackMap.values());
  if (audioFilter !== 'all') {
    audioTracks = audioTracks.filter((t) => t.kind === audioFilter);
  }

  container.innerHTML = `
    <div class="hub-shell">
      <div class="hub-header">
        <div>
          <h2 class="story-title" style="font-size:1.35rem;">🎬 Travel Videos, Podcasts &amp; Temple Music</h2>
          <p class="story-meta">Curated YouTube darshans, temple-story podcasts, aarti chimes &amp; classical stotras.</p>
        </div>
        <div class="mode-switcher" role="tablist" aria-label="Switch between Travel Clips and Audio Library">
          <button type="button" role="tab" aria-selected="${String(subTab === 'clips')}" class="btn btn-compact ${subTab === 'clips' ? 'btn-primary' : 'btn-soft'}" data-hub-tab="clips">
            🎬 Travel Clips (${videoPlaces.length})
          </button>
          <button type="button" role="tab" aria-selected="${String(subTab === 'audio')}" class="btn btn-compact ${subTab === 'audio' ? 'btn-primary' : 'btn-soft'}" data-hub-tab="audio">
            🎧 Podcasts &amp; Music (${trackMap.size})
          </button>
        </div>
      </div>

      ${
        subTab === 'clips'
          ? `
        <div class="shrine-cards-grid">
          ${videoPlaces
            .map((p) => {
              const badge = getPlaceStatusBadge(p);
              const thumb = p.youtubeId
                ? `https://img.youtube.com/vi/${escapeHtml(p.youtubeId)}/hqdefault.jpg`
                : escapeHtml(p.photoUrl || '');
              return `
              <article class="card ${badge.isVirtual ? 'card-virtual' : ''}" style="padding:0.85rem; display:flex; flex-direction:column; gap:0.55rem;">
                <div class="media-frame video-card-thumb">
                  <img src="${thumb}" alt="Video preview for ${escapeHtml(p.name)}" class="media-photo" loading="lazy" referrerpolicy="no-referrer" />
                  <span class="gallery-badge-top">🎬 YouTube</span>
                </div>
                <span class="badge-pill ${badge.isVirtual ? 'badge-virtual' : ''}">${escapeHtml(badge.label)}</span>
                <h3 class="story-title" style="font-size:1.1rem;">${escapeHtml(p.name)}</h3>
                <p class="story-meta" style="font-size:0.82rem;">${escapeHtml(p.location)}</p>
                ${
                  Array.isArray(p.audioLinks) && p.audioLinks[0]
                    ? `<p class="card-heritage-meta">🎵 ${escapeHtml(p.audioLinks[0].title)}</p>`
                    : ''
                }
                <div style="display:flex; gap:0.45rem; flex-wrap:wrap; margin-top:auto;">
                  <button type="button" class="btn btn-compact btn-primary" data-hub-play-video="${escapeHtml(p.id)}" aria-haspopup="dialog">▶ Watch Clip</button>
                  <button type="button" class="btn btn-compact btn-soft" data-hub-tour="${escapeHtml(p.id)}" aria-haspopup="dialog">🧭 Virtual Tour</button>
                  ${
                    onOpenAudio
                      ? `<button type="button" class="btn btn-compact btn-soft" data-hub-place-audio="${escapeHtml(p.id)}" aria-haspopup="dialog">🎵 Bhajans</button>`
                      : ''
                  }
                </div>
              </article>
            `;
            })
            .join('')}
        </div>
      `
          : `
        <div class="chip-strip" role="group" aria-label="Filter temple music, bhajans, dance and podcasts by type">
          <button type="button" class="chip ${audioFilter === 'all' ? 'is-active' : ''}" data-audio-filter="all">All (${trackMap.size})</button>
          <button type="button" class="chip ${audioFilter === 'temple-bhajan' ? 'is-active' : ''}" data-audio-filter="temple-bhajan">🛕 Temple Songs &amp; Bhajans</button>
          <button type="button" class="chip ${audioFilter === 'deity-hymn' ? 'is-active' : ''}" data-audio-filter="deity-hymn">🙏 Deity Renditions</button>
          <button type="button" class="chip ${audioFilter === 'dance-culture' ? 'is-active' : ''}" data-audio-filter="dance-culture">💃 Classical Dance &amp; Arts</button>
          <button type="button" class="chip ${audioFilter === 'podcast' ? 'is-active' : ''}" data-audio-filter="podcast">🎙 Heritage Podcasts</button>
        </div>

        <div class="shrine-cards-grid">
          ${audioTracks
            .map(
              (t) => `
            <article class="card" style="padding:0.9rem; display:flex; flex-direction:column; gap:0.55rem;">
              <div class="media-frame video-card-thumb">
                <img src="https://img.youtube.com/vi/${escapeHtml(t.youtubeId)}/hqdefault.jpg" alt="${escapeHtml(t.title)}" class="media-photo" loading="lazy" referrerpolicy="no-referrer" />
                <span class="gallery-badge-top">${getAudioKindBadge(t.kind)}</span>
              </div>
              <div class="audio-link-badges">
                <span class="badge-pill">${escapeHtml(t.durationHint || 'Audio')}</span>
                ${t.deityTag ? `<span class="deity-media-pill">🪔 ${escapeHtml(t.deityTag)}</span>` : ''}
              </div>
              <h3 class="story-title" style="font-size:1.08rem;">${escapeHtml(t.title)}</h3>
              <p class="story-meta" style="font-size:0.82rem;">Matched to ${escapeHtml(t.samplePlace?.name?.split('(')[0] || 'Sacred Shrines')}</p>
              <div style="display:flex; gap:0.45rem; flex-wrap:wrap; margin-top:auto;">
                <button type="button" class="btn btn-compact btn-primary" data-hub-listen="${escapeHtml(t.youtubeId)}" data-hub-title="${escapeHtml(t.title)}" data-hub-url="${escapeHtml(t.url)}">▶ Listen</button>
                <a href="${escapeHtml(t.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-compact btn-soft">YouTube ↗</a>
              </div>
            </article>
          `,
            )
            .join('')}
        </div>
      `
      }
    </div>
  `;

  container.querySelectorAll('[data-hub-tab]').forEach((btn) => {
    btn.addEventListener('click', () => onChangeSubTab(btn.dataset.hubTab));
  });

  container.querySelectorAll('[data-audio-filter]').forEach((btn) => {
    btn.addEventListener('click', () => onChangeAudioFilter(btn.dataset.audioFilter));
  });

  container.querySelectorAll('[data-hub-play-video]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const p = state.places.find((x) => x.id === btn.dataset.hubPlayVideo);
      if (p) onOpenVideo(p, e.currentTarget);
    });
  });

  container.querySelectorAll('[data-hub-tour]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const p = state.places.find((x) => x.id === btn.dataset.hubTour);
      if (p) onOpenVirtualTour(p, e.currentTarget);
    });
  });

  container.querySelectorAll('[data-hub-place-audio]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const p = state.places.find((x) => x.id === btn.dataset.hubPlaceAudio);
      if (p && onOpenAudio) onOpenAudio(p, e.currentTarget);
    });
  });

  container.querySelectorAll('[data-hub-listen]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      onPlayEmbeddedTrack(
        {
          name: btn.dataset.hubTitle,
          location: 'Devotional Audio & Podcast',
          youtubeId: btn.dataset.hubListen,
          videoUrl: btn.dataset.hubUrl,
        },
        e.currentTarget,
      );
    });
  });
}
