(() => {
  'use strict';

  const viewer = document.getElementById('roam-viewer');
  const screen = document.getElementById('roam-screen');
  const reader = document.getElementById('viewer');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const movies = [...document.querySelectorAll('.roam-cover video')];
  let current = null;

  function refresh() { for (const player of players) player.sync(); }

  // One fullscreen viewer, one timeline per work. Opening either pauses the other.
  function playerFor(movie) {
    const cover = movie.parentElement;
    const toggle = cover.querySelector('.roam-toggle');
    const expand = cover.querySelector('.roam-expand');
    const studio = movie.id === 'roam';
    const title = studio ? '黑猫画布漫游' : ' Anchora 改稿演示';
    let visible = false, manual = null, enteredPlaying = false, resume = false;
    function reflect() {
      cover.classList.toggle('playing', !movie.paused);
      toggle.setAttribute('aria-label', (movie.paused ? '播放' : '暂停') + title);
      toggle.querySelector('path').setAttribute('d', movie.paused
        ? 'M5 3v14l12-7Z' : 'M4 3h4v14H4zM12 3h4v14h-4z');
    }
    function play() { movie.play().catch(reflect); }
    function sync() {
      if (current === player) return;
      const wanted = !current && !reader.open && !document.hidden && visible && (manual ?? !reduced.matches);
      if (wanted && movie.paused) play();
      if (!wanted && !movie.paused) movie.pause();
    }
    function moveTo(parent) {
      if (parent.moveBefore) parent.moveBefore(movie, parent.firstChild);
      else parent.prepend(movie);
    }
    function restore() {
      if (enteredPlaying !== (!movie.paused || resume)) manual = !movie.paused || resume;
      resume = false;
      movie.controls = false;
      moveTo(cover);
      reflect();
    }
    function visibility() {
      if (current !== player) return sync();
      if (document.hidden) {
        resume = !movie.paused;
        movie.pause();
      } else if (resume) {
        resume = false;
        play();
      }
    }
    const player = { sync, restore, visibility };
    movie.muted = true;
    movie.addEventListener('play', reflect);
    movie.addEventListener('pause', reflect);
    toggle.addEventListener('click', () => {
      manual = movie.paused;
      if (manual) play();
      else movie.pause();
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        visible = entries[entries.length - 1].intersectionRatio >= .4;
        sync();
      }, { threshold: .4 }).observe(cover);
    } else { visible = true; manual = false; }

    expand.addEventListener('click', () => {
      if (movie.error) {
        document.querySelector(studio ? '.actions [data-open="process"]' : '.actions [data-open="try-anchora"]').click();
        return;
      }
      if (reader.open || current) return;
      current = player;
      enteredPlaying = manual ?? !reduced.matches;
      viewer.setAttribute('aria-label', expand.getAttribute('aria-label'));
      viewer.style.setProperty('--movie-width', movie.width + 'px');
      viewer.style.setProperty('--movie-ratio', movie.width / movie.height);
      viewer.showModal();
      refresh();
      moveTo(screen);
      movie.controls = true;
      if (enteredPlaying && movie.paused) play();
      window.trackHomepage?.('project_open', {
        project_name: studio ? 'Comfy Studio' : 'Anchora', entry_point: 'video'
      });
    });

    function unavailable() {
      if (current === player && viewer.open) viewer.close();
      toggle.hidden = true;
      expand.setAttribute('aria-label', studio ? '查看 Comfy Studio 的画布和衣橱演示' : '试用 Anchora');
      expand.setAttribute('aria-controls', 'viewer');
    }
    movie.addEventListener('error', unavailable);
    if (movie.error) unavailable();
    return player;
  }

  const players = movies.map(playerFor);
  new MutationObserver(refresh).observe(reader, { attributes: true, attributeFilter: ['open'] });
  reduced.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', () => players.forEach(p => p.visibility()));
  document.getElementById('roam-close').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => { if (event.target === viewer) viewer.close(); });
  viewer.addEventListener('close', () => {
    if (viewer.open || !current) return;
    current.restore();
    current = null;
    refresh();
  });
})();
