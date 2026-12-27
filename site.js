(() => {
  'use strict';

  const reader = document.getElementById('viewer');
  const close = document.getElementById('close');
  const panels = [...reader.querySelectorAll('[data-panel]')];
  const tabs = [...reader.querySelectorAll('[role="tab"]')];
  const works = document.getElementById('works');
  function selectFrame(panel, index) {
    const choices = [...panel.querySelectorAll('[data-frame]')];
    const selected = choices[(index + choices.length) % choices.length];
    for (const button of choices) {
      button.setAttribute('aria-pressed', String(button === selected));
    }
    const art = selected.querySelector('.sample').firstElementChild.cloneNode(true);
    const preview = panel.querySelector('[data-advance]');
    const caption = panel.querySelector('[data-caption-text]');
    const label = selected.lastElementChild.textContent;
    const next = '，点击查看下一张';
    preview.removeAttribute('data-retry');
    if (caption) caption.textContent = selected.dataset.caption;

    if (art instanceof HTMLImageElement) {
      preview.setAttribute('aria-label', '正在加载' + label + next);
      art.addEventListener('load', () => {
        if (art.parentNode === preview) preview.setAttribute('aria-label', '当前显示' + art.alt + next);
      });
      art.addEventListener('error', () => {
        // A slow request may finish after the visitor has moved to another frame.
        if (art.parentNode !== preview) return;
        preview.setAttribute('data-retry', '');
        preview.removeAttribute('aria-label');
        preview.textContent = '「' + label + '」加载失败，点击重试';
        if (caption) caption.textContent = '也可以切换到其他画布。';
      });
      art.loading = 'eager';
    } else {
      preview.setAttribute('aria-label', '当前显示' + label + next);
    }
    preview.replaceChildren(art);
  }

  const track = window.trackHomepage || (() => {});

  function recordOpen(tab, panel, trigger) {
    if (tab) {
      const entry = trigger.hasAttribute('data-ear') ? 'ear'
        : trigger.matches('.whisper') ? 'whisper'
        : trigger.matches('.epigraph') ? 'epigraph'
        : trigger.matches('[role="tab"]') ? 'tab' : 'next_preface';
      const params = {
        preface_author: tab.dataset.open === 'amy' ? 'Grok Bots' : 'Codex',
        entry_point: entry
      };
      track('preface_open', params);
      // Only deliberate opens count as discovering the ears, never hover or the first touch.
      if (entry === 'ear' || entry === 'whisper') track('cat_ear_open', params);
    } else {
      const entry = trigger.closest('.production') ? 'notes'
        : trigger.closest('.demo, .playground') ? 'preview'
        : trigger.closest('.picture') ? 'cover' : 'card';
      if (panel.dataset.panel === 'try-anchora') {
        track('anchora_try', { project_name: 'Anchora', entry_point: entry });
        return;
      }
      track(panel.matches('.demo') ? 'project_open' : 'project_notes_open', {
        project_name: panel.querySelector('h2').textContent.trim(),
        entry_point: entry
      });
    }
  }

  function show(key, trigger) {
    const tab = tabs.find(button => button.dataset.open === key);
    const target = panels.find(panel => panel.dataset.panel === (tab ? 'prefaces' : key));
    if (!target) return;
    const alreadyOpen = reader.open && !target.hidden && (!tab || tab.getAttribute('aria-selected') === 'true');
    panels.forEach(panel => { panel.hidden = panel !== target; });
    if (tab) {
      for (const button of tabs) {
        const current = button === tab;
        button.tabIndex = current ? 0 : -1;
        button.setAttribute('aria-selected', String(current));
        document.getElementById(button.getAttribute('aria-controls')).hidden = !current;
      }
      reader.setAttribute('aria-label', tab.textContent + ' 写的序');
    } else {
      const title = target.querySelector('h2').textContent;
      const demo = target.classList.contains('demo');
      reader.setAttribute('aria-label', title + (key === 'try-anchora' ? ' 试着改一处' : demo ? ' 预览' : ' 制作说明'));
      if (demo) selectFrame(target, 0);
    }
    if (!reader.open) reader.showModal();
    reader.scrollTop = 0;
    (tab || close).focus({ preventScroll: true });
    if (!alreadyOpen) recordOpen(tab, target, trigger);
  }

  for (const button of document.querySelectorAll('[data-open]')) {
    if (!button.matches('[role="tab"]')) button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', () => show(button.dataset.open, button));
  }

  for (const link of document.querySelectorAll('a[href^="https://github.com/wongjyut"], a[href^="https://chromewebstore.google.com/"]')) {
    link.addEventListener('click', () => {
      if (link.pathname === '/wongjyut') {
        track('github_click', { entry_point: link.closest('footer') ? 'footer' : 'header' });
      } else if (link.closest('#localkey, [data-panel="localkey"]')) {
        const event = link.hostname === 'chromewebstore.google.com' ? 'chrome_store_click' : 'github_click';
        track(event, { project_name: 'LocalKey', entry_point: reader.contains(link) ? 'notes' : 'card' });
      }
    });
  }

  // The ears and the text beneath the name share one interaction.
  const hero = document.querySelector('.masthead');
  const cat = document.getElementById('cat');
  const tagline = hero.querySelector('.tagline');
  const whispers = [...hero.querySelectorAll('.whisper')];
  const crossingDelay = 140;
  let author = null, origin = null, restoreTimer, crossingTimer;

  function whisper(next) {
    clearTimeout(restoreTimer);
    clearTimeout(crossingTimer);
    if (author === next) return;
    author = next;
    origin = null;
    tagline.toggleAttribute('inert', !!next);
    for (const note of whispers) note.toggleAttribute('inert', note.dataset.open !== next);
    cat.dispatchEvent(new CustomEvent('catcue', { detail: { mode: 'ears', author } }));
  }

  // Project the path from the last point inside an ear towards the quote.
  // A slow crossing of the white space should work as well as a fast one.
  function towardsQuote(x, y) {
    if (!origin) return false;
    const dx = x - origin.x, dy = y - origin.y;
    const {left, right, top, bottom} = origin.quote;
    const pad = 24;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx * ((left + right) / 2 - x) < 0 && (x < left || x > right)) return false;
      const at = edge => y + (edge - x) * dy / dx;
      return Math.min(at(left), at(right)) <= bottom + pad && Math.max(at(left), at(right)) >= top - pad;
    }
    if (!dy || (dy * ((top + bottom) / 2 - y) < 0 && (y < top || y > bottom))) return false;
    const at = edge => x + (edge - y) * dx / dy;
    return Math.min(at(top), at(bottom)) <= right + pad && Math.max(at(top), at(bottom)) >= left - pad;
  }

  function restoreFocusExcerpt() {
    // Pointer previews temporarily override the keyboard selection.
    const focused = hero.querySelector('.ear:focus-visible, .whisper:focus-visible');
    whisper(focused?.dataset.ear ?? focused?.dataset.open ?? null);
  }

  function restoreSoon() {
    clearTimeout(restoreTimer);
    restoreTimer = setTimeout(() => {
      if (!reader.open) restoreFocusExcerpt();
    }, 230);
  }

  for (const ear of hero.querySelectorAll('[data-ear]')) {
    const key = ear.dataset.ear;
    let lastPoint;
    // With fast movement, the leave event can already be inside the opposite ear.
    ear.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse') lastPoint = { x: event.clientX, y: event.clientY };
    }, { passive: true });
    ear.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse' || event.buttons || reader.open) return;
      clearTimeout(restoreTimer);
      lastPoint = { x: event.clientX, y: event.clientY };
      if (key !== author && towardsQuote(event.clientX, event.clientY)) {
        // The direct path from the right ear to the byline may cross the left.
        crossingTimer = setTimeout(() => whisper(key), crossingDelay);
      } else whisper(key);
    });
    ear.addEventListener('pointerleave', event => {
      clearTimeout(crossingTimer);
      if (event.pointerType !== 'mouse' || reader.open || !author) return;
      if (key === author && lastPoint) {
        origin = { ...lastPoint,
          quote: hero.querySelector('.whisper:not([inert])').getBoundingClientRect() };
      }
      restoreSoon();
    });
    ear.addEventListener('focus', () => {
      if (ear.matches(':focus-visible')) whisper(key);
    });
    ear.addEventListener('click', event => {
      if (event.detail === 0 || author === key || event.pointerType === 'mouse') {
        whisper(key);
        show(key, ear);
      } else whisper(key);
    });
  }

  hero.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reader.open || !author || !origin) return;
    if (!towardsQuote(event.clientX, event.clientY)) return;
    const crossing = event.target.closest('[data-ear]');
    if (crossing) {
      clearTimeout(crossingTimer);
      crossingTimer = setTimeout(() => whisper(crossing.dataset.ear), crossingDelay);
    } else restoreSoon();
  }, { passive: true });
  for (const note of whispers) {
    note.addEventListener('pointerenter', () => {
      clearTimeout(restoreTimer);
      origin = null;
    });
    note.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse' && !reader.open) restoreSoon();
    });
  }

  function dismissOutside(event) {
    if (!reader.open && !event.target.closest('.ear, .whisper')) whisper(null);
  }
  document.addEventListener('focusin', dismissOutside);
  document.addEventListener('pointerdown', dismissOutside);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || reader.open || !author) return;
    if (hero.contains(document.activeElement)) cat.focus({ preventScroll: true });
    whisper(null);
  });
  cat.addEventListener('click', () => {
    whisper(null);
    track('cat_pet');
  });
  reader.addEventListener('close', () => {
    if (!hero.querySelector('.ear:hover')) restoreFocusExcerpt();
  });

  close.addEventListener('click', () => reader.close());
  reader.querySelector('.wordmark')?.addEventListener('click', () => reader.close());

  for (const link of reader.querySelectorAll('[data-to-works]')) {
    link.addEventListener('click', event => {
      event.preventDefault();
      reader.close();
      const target = document.getElementById(link.hash.slice(1)) || works;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    });
  }

  reader.querySelector('[role="tablist"]').addEventListener('keydown', event => {
    const current = tabs.indexOf(event.target);
    const index = { ArrowRight: (current + 1) % tabs.length,
      ArrowLeft: (current - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
    if (typeof index !== 'number') return;
    event.preventDefault();
    show(tabs[index].dataset.open, tabs[index]);
  });

  const keyMode = reader.querySelector('.key-mode');
  keyMode?.addEventListener('click', () => {
    const preview = document.getElementById(keyMode.getAttribute('aria-controls'));
    const full = preview.classList.toggle('full-artwork');
    keyMode.textContent = full ? '看界面' : '看整图';
  });

  for (const demo of reader.querySelectorAll('.demo')) {
    const frames = [...demo.querySelectorAll('[data-frame]')];
    const position = () => frames.findIndex(b => b.getAttribute('aria-pressed') === 'true');
    frames.forEach((button, i) => {
      button.addEventListener('click', () => selectFrame(demo, i));
    });
    const picture = demo.querySelector('[data-advance]');
    let point, swiped = false;
    picture.addEventListener('pointerdown', event => {
      swiped = false;
      if (event.isPrimary && event.pointerType === 'touch') point = [event.clientX, event.clientY];
    });
    picture.addEventListener('pointercancel', () => { point = null; });
    picture.addEventListener('pointerup', event => {
      if (!point || !event.isPrimary) return;
      const dx = event.clientX - point[0], dy = event.clientY - point[1];
      point = null;
      if (Math.abs(dx) < Math.max(34, 1.35 * Math.abs(dy))) return;
      swiped = true;
      selectFrame(demo, position() + (dx < 0 ? 1 : -1));
    });
    picture.addEventListener('click', event => {
      if (!swiped || !event.detail) {
        selectFrame(demo, position() + (picture.hasAttribute('data-retry') ? 0 : 1));
      }
      swiped = false;
    });
    reader.addEventListener('keydown', event => {
      if (demo.hidden || !reader.open) return;
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      selectFrame(demo, position() + (event.key === 'ArrowLeft' ? -1 : 1));
      if (frames.includes(event.target)) frames[position()].focus({ preventScroll: true });
    });
  }
})();
