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
    preview.replaceChildren(art);
    const caption = panel.querySelector('[data-caption-text]');
    if (caption) caption.textContent = selected.dataset.caption;
    const label = selected.lastElementChild.textContent;
    preview.setAttribute('aria-label', '当前显示' + (art.alt || label) + '，点击查看下一张');
  }

  function show(key) {
    const tab = tabs.find(button => button.dataset.open === key);
    const target = panels.find(panel => panel.dataset.panel === (tab ? 'prefaces' : key));
    if (!target) return;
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
      reader.setAttribute('aria-label', title + (demo ? ' 预览' : ' 制作说明'));
      if (demo) selectFrame(target, 0);
    }
    if (!reader.open) reader.showModal();
    reader.scrollTop = 0;
    (tab || close).focus({ preventScroll: true });
  }

  for (const button of document.querySelectorAll('[data-open]')) {
    if (!button.matches('[role="tab"]')) button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', () => show(button.dataset.open));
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
      if (event.detail === 0 || author === key) show(key);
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
  cat.addEventListener('click', () => whisper(null));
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
      works.focus({ preventScroll: true });
      works.scrollIntoView({ block: 'start' });
    });
  }

  reader.querySelector('[role="tablist"]').addEventListener('keydown', event => {
    const current = tabs.indexOf(event.target);
    const index = { ArrowRight: (current + 1) % tabs.length,
      ArrowLeft: (current - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
    if (typeof index !== 'number') return;
    event.preventDefault();
    show(tabs[index].dataset.open);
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
    demo.querySelector('[data-advance]').addEventListener('click', () => selectFrame(demo, position() + 1));
    demo.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      selectFrame(demo, position() + (event.key === 'ArrowLeft' ? -1 : 1));
      if (frames.includes(event.target)) frames[position()].focus({ preventScroll: true });
    });
  }
})();
