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
    if (art instanceof HTMLImageElement) art.loading = 'eager';
    const last = preview.firstElementChild;
    const turn = panel.matches('.elowen-gallery') && last && last.src !== art.src;
    preview.replaceChildren(art);
    if (turn && art.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      art.animate([{opacity: .52}, {opacity: 1}], {duration: 210, easing: 'ease-out'});
    }
    const caption = panel.querySelector('[data-caption-text]');
    if (caption) caption.textContent = selected.dataset.caption;
    const label = selected.lastElementChild.textContent;
    preview.setAttribute('aria-label', '当前显示' + (art.alt || label) + '，点击查看下一张');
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

  function show(key, trigger, start = 0) {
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
      if (demo) selectFrame(target, start);
    }
    if (!reader.open) reader.showModal();
    reader.scrollTop = 0;
    (tab || close).focus({ preventScroll: true });
    if (!alreadyOpen) recordOpen(tab, target, trigger);
  }

  // The two photos form one hover area, with a separate gallery target per photo.
  const pair = document.querySelector('[data-gaze]');
  const meet = () => pair.classList.add('is-raised');
  const lower = () => pair.classList.remove('is-raised');
  let revealOnTap = false;
  // Moving the page under a stationary cursor shouldn't give away the interaction.
  pair.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' && !event.buttons && !reader.open) meet();
  });
  pair.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') lower();
  });
  pair.addEventListener('focusin', event => {
    if (event.target.matches(':focus-visible')) meet();
  });
  pair.addEventListener('focusout', event => {
    if (!pair.contains(event.relatedTarget)) lower();
  });
  document.addEventListener('pointerdown', event => {
    const inside = pair.contains(event.target);
    // Remember the state before a tap can move keyboard focus.
    revealOnTap = inside && event.pointerType !== 'mouse' && !pair.classList.contains('is-raised');
    if (!inside) lower();
  });
  pair.addEventListener('pointercancel', lower);
  window.addEventListener('blur', lower);

  for (const button of document.querySelectorAll('[data-open]')) {
    if (!button.matches('[role="tab"]')) button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', event => {
      // A completed tap on either half meets her gaze. Swiping past never does.
      if (revealOnTap && event.detail && pair.contains(button)) {
        revealOnTap = false;
        meet();
        return;
      }
      show(button.dataset.open, button, Number(button.dataset.start || 0));
    });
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

  // A mouse can brush past either ear. Touch waits for a tap so scrolling stays quiet.
  const stage = document.querySelector('.cat-stage');
  const cat = document.getElementById('cat');
  const whispers = [...stage.querySelectorAll('.whisper')];
  let author = null, leaveTimer, crossingTimer, rightExit;

  function whisper(next) {
    clearTimeout(crossingTimer);
    clearTimeout(leaveTimer);
    rightExit = null;
    if (author === next) return;
    author = next;
    for (const note of whispers) note.hidden = note.dataset.open !== author;
    cat.dispatchEvent(new CustomEvent('catcue', { detail: { mode: 'ears', author } }));
  }

  // The straight path from the right ear to its text can cross the left ear.
  function headingToQuote(event) {
    if (!rightExit || event.clientX >= rightExit.x || author !== 'amy') return false;
    const box = stage.querySelector('.whisper:not([hidden])').getBoundingClientRect();
    const slope = (event.clientY - rightExit.y) / (event.clientX - rightExit.x);
    const y = event.clientY + slope * (box.right - event.clientX);
    return y >= box.top && y <= box.bottom;
  }

  for (const ear of stage.querySelectorAll('[data-ear]')) {
    const key = ear.dataset.ear;
    ear.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse' || event.buttons || reader.open) return;
      if (key === 'codex' && headingToQuote(event)) {
        // One short crossing window, never restarted by motion inside the ear.
        crossingTimer = setTimeout(() => whisper(key), 60);
      } else whisper(key);
    });
    ear.addEventListener('pointerleave', event => {
      clearTimeout(crossingTimer);
      rightExit = key === 'amy' && event.pointerType === 'mouse'
        ? { x: event.clientX, y: event.clientY } : null;
    });
    ear.addEventListener('focus', () => {
      if (ear.matches(':focus-visible')) whisper(key);
    });
    ear.addEventListener('click', event => {
      if (event.detail === 0 || author === key) show(key, ear);
      else whisper(key);
    });
  }

  stage.addEventListener('pointerenter', () => clearTimeout(leaveTimer));
  stage.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && !reader.open && !stage.querySelector(':focus-visible')) {
      leaveTimer = setTimeout(() => whisper(null), 260);
    }
  });
  function dismissOutside(event) {
    if (!reader.open && !stage.contains(event.target)) whisper(null);
  }
  document.addEventListener('focusin', dismissOutside);
  document.addEventListener('pointerdown', dismissOutside);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || reader.open || !author) return;
    if (stage.contains(document.activeElement)) cat.focus({ preventScroll: true });
    whisper(null);
  });
  cat.addEventListener('click', () => {
    whisper(null);
    track('cat_pet');
  });
  reader.addEventListener('close', () => {
    // The close event can arrive a frame after the pointer has returned to an ear.
    if (stage.querySelector('.ear:hover')) return;
    if (!stage.contains(document.activeElement) || !document.activeElement.matches(':focus-visible')) {
      whisper(null);
    }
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
      if (!swiped || !event.detail) selectFrame(demo, position() + 1);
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
