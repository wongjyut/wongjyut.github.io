(() => {
  'use strict';

  const viewer = document.getElementById('roam-viewer');
  const screen = document.getElementById('roam-screen');
  const reader = document.getElementById('viewer');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 700px), (pointer: coarse) and (max-height: 700px)');
  const connection = navigator.connection;
  const movies = [...document.querySelectorAll('.roam-cover video')];
  let current = null, pinned = null, selected = null, frame = 0;

  function saveData() {
    return connection?.saveData || ['slow-2g', '2g'].includes(connection?.effectiveType);
  }

  // Read both cards together. A tall phone can show both in full, so an
  // intersection threshold alone cannot tell which one the reader scrolled to.
  function refresh() {
    if (current || reader.open || document.hidden) {
      for (const p of players) if (p !== current) p.pause();
      return;
    }
    const single = compact.matches || saveData();
    const height = window.innerHeight;
    const visible = [];
    let nearest = null, best = Infinity;
    for (const p of players) {
      if (p.failed) continue;
      const box = p.cover.getBoundingClientRect();
      const shown = Math.min(height, box.bottom) - Math.max(0, box.top);
      if (box.height <= 0 || shown < .4 * box.height) continue;
      visible.push(p);
      // Bias slightly above centre to keep the title and actions in view.
      const score = Math.abs((box.top + box.bottom) / 2 - height * .4) - (p === selected ? 24 : 0);
      if (score < best) { best = score; nearest = p; }
    }
    if (!visible.includes(pinned)) pinned = null;
    selected = single ? pinned || nearest : null;
    const active = selected ? [selected] : visible;
    for (const p of players) if (!active.includes(p)) p.pause();
    for (const p of active) p.sync();
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; refresh(); });
  }

  function playerFor(movie) {
    const cover = movie.parentElement;
    const toggle = cover.querySelector('.roam-toggle');
    const expand = cover.querySelector('.roam-expand');
    const studio = movie.id === 'roam';
    const title = studio ? ' Comfy Studio 衣橱换装演示' : ' Anchora 改稿演示';
    let manual = null, enteredPlaying = false, resume = false;

    // Size the first request for its destination. Keep that source and position
    // when moving a playing clip between the card and the viewer.
    function prepare() {
      if (movie.hasAttribute('src')) return;
      const surface = current === player ? screen : cover;
      const pixels = surface.getBoundingClientRect().width * window.devicePixelRatio;
      const small = compact.matches || saveData() || pixels <= Number(movie.dataset.mobileWidth);
      movie.src = small ? movie.dataset.mobileSrc : movie.dataset.src;
      // The live gallery opens on the outfit canvas, not the wardrobe poster.
      // Warm only that image once the visitor has stopped on the card.
      if (studio && !current && !saveData()) {
        const first = reader.querySelector('.studio-gallery [data-frame="0"] img');
        if (first) first.loading = 'eager';
      }
    }
    function reflect() {
      cover.classList.toggle('playing', !movie.paused);
      toggle.setAttribute('aria-label', (movie.paused ? '播放' : '暂停') + title);
      toggle.querySelector('path').setAttribute('d', movie.paused
        ? 'M5 3v14l12-7Z' : 'M4 3h4v14H4zM12 3h4v14h-4z');
    }
    // Give scrolling and fragment navigation a moment to settle. If a previous
    // clip is still downloading, buffer the next one before its first autoplay.
    let pending = 0;
    function cancelStart() {
      if (!pending) return;
      clearTimeout(pending);
      pending = 0;
      movie.removeEventListener('progress', buffered);
    }
    function buffered() {
      if (movie.buffered.length && movie.buffered.end(0) >= 1.75) play();
    }
    function start() {
      const busy = movies.some(m => m !== movie && m.networkState === m.NETWORK_LOADING);
      if (!busy) return play();
      movie.preload = 'auto';
      prepare();
      movie.addEventListener('progress', buffered);
      // Some mobile browsers ignore preload until play() is called.
      pending = setTimeout(play, 1800);
    }
    function play() {
      cancelStart();
      if (!movie.paused || movie.error || player.failed) return;
      prepare();
      movie.play().catch(error => {
        // A browser power policy may require a tap. Do not retry every scroll.
        if (error.name === 'NotAllowedError') {
          if (movie.paused) manual = false;
        } else if (error.name !== 'AbortError') {
          unavailable();
        }
        reflect();
      });
    }
    function pause() {
      cancelStart();
      if (!movie.paused) movie.pause();
    }
    function wanted() { return manual ?? (!reduced.matches && !saveData()); }
    function sync() {
      if (!wanted()) return pause();
      if (manual) return play();
      if (pending || !movie.paused) return;
      if (movie.hasAttribute('src')) play();
      else pending = setTimeout(start, 180);
    }
    function moveTo(parent) {
      if (parent.moveBefore) parent.moveBefore(movie, parent.firstChild);
      else parent.prepend(movie);
    }
    function restore() {
      const playing = !movie.paused || resume;
      if (enteredPlaying !== playing) manual = playing;
      if (playing) pinned = player;
      resume = false;
      movie.controls = false;
      moveTo(cover);
      reflect();
    }
    function visibility() {
      if (document.hidden) {
        resume = !movie.paused;
        pause();
      } else if (resume) {
        resume = false;
        play();
      }
    }
    const player = { cover, sync, pause, restore, visibility, failed: false };
    movie.muted = true;
    movie.addEventListener('play', reflect);
    movie.addEventListener('pause', reflect);
    toggle.addEventListener('click', () => {
      manual = movie.paused;
      pinned = player;
      if (manual && (compact.matches || saveData())) {
        for (const p of players) if (p !== player) p.pause();
      }
      sync();
    });

    expand.addEventListener('click', () => {
      if (player.failed) {
        document.querySelector(studio ? '.actions [data-open="process"]' : '.actions [data-open="try-anchora"]').click();
        return;
      }
      if (reader.open || current) return;
      cancelStart();
      current = player;
      enteredPlaying = wanted();
      viewer.setAttribute('aria-label', expand.getAttribute('aria-label'));
      viewer.style.setProperty('--movie-width', movie.width + 'px');
      viewer.style.setProperty('--movie-ratio', movie.width / movie.height);
      viewer.showModal();
      refresh();
      prepare();
      moveTo(screen);
      movie.controls = true;
      if (enteredPlaying) play();
      window.trackHomepage?.('project_open', {
        project_name: studio ? 'Comfy Studio' : 'Anchora', entry_point: 'video'
      });
    });

    function unavailable() {
      if (player.failed) return;
      player.failed = true;
      pause();
      if (current === player && viewer.open) viewer.close();
      const message = studio ? '视频暂时无法播放，点击查看画布' : '视频暂时无法播放，点击试用 Anchora';
      cover.querySelector('.roam-error').textContent = message;
      expand.setAttribute('aria-label', message);
      expand.setAttribute('aria-controls', 'viewer');
      if (document.activeElement === toggle) expand.focus({ preventScroll: true });
      toggle.hidden = true;
      schedule();
    }
    movie.addEventListener('error', unavailable);
    return player;
  }

  const players = movies.map(playerFor);
  new MutationObserver(refresh).observe(reader, { attributes: true, attributeFilter: ['open'] });
  reduced.addEventListener('change', refresh);
  connection?.addEventListener?.('change', refresh);
  window.addEventListener('resize', schedule);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('pageshow', schedule);
  document.addEventListener('visibilitychange', () => { current?.visibility(); refresh(); });
  document.getElementById('roam-close').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => { if (event.target === viewer) viewer.close(); });
  viewer.addEventListener('close', () => {
    if (viewer.open || !current) return;
    current.restore();
    current = null;
    refresh();
  });
  schedule();
})();
