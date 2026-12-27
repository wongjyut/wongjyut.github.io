(() => {
  'use strict';

  // A self-contained, one-comment playground. No extension, storage or Agent connection.
  const root = document.querySelector('[data-panel="try-anchora"]');
  const el = id => root.querySelector('#' + id);
  const items = [...root.querySelectorAll('[data-pick]')];
  const ears = [el('draft-i'), el('draft-ii')];
  const both = el('both');
  const form = el('annotation');
  const input = el('comment-text');
  const result = el('handoff');
  const output = el('task-output');
  const copyError = el('copy-error');
  const copy = el('copy-task');
  const samples = {
    'pair': '去掉这两个编号，让人自己发现。',
    'draft-i': '把左耳旁的编号往左挪一点。',
    'draft-ii': '把第二个编号往右挪一点。',
    'draft-name': '把名字排在同一行，保留现在的字体。',
    'draft-link': '把「看作品」改成「往下逛逛」。',
    'draft-cat': '鼠标靠近的时候，让它眨一下眼睛。',
    'draft-works': '让「作品」两个字小一点。',
    'draft-quote': '把这句话和左边的标题底部对齐。'
  };
  const notes = new Map();
  let selected = ears[0];
  let feedbackTimer;

  const grouped = () => both.checked && ears.includes(selected);
  const targets = () => grouped() ? ears : [selected];
  const key = () => grouped() ? 'pair' : selected.id;
  function resetCopy() {
    clearTimeout(feedbackTimer);
    copy.textContent = '复制指令';
    output.removeAttribute('aria-invalid');
    copyError.textContent = '';
  }

  function edit() {
    result.hidden = true;
    form.hidden = false;
    resetCopy();
  }
  function select(target) {
    selected = target;
    edit();
    el('also').hidden = !ears.includes(selected);
    const active = targets();
    for (const button of items) {
      const index = active.indexOf(button);
      button.setAttribute('aria-pressed', String(index >= 0));
      if (index >= 0) button.dataset.pin = index + 1;
      else delete button.dataset.pin;
    }
    el('locations').replaceChildren(...active.map((button, index) => {
      const tag = document.createElement('span');
      tag.dataset.pin = index + 1;
      tag.textContent = button.dataset.pick;
      return tag;
    }));
    // Changing the scope keeps the visitor's draft. Only examples follow the scope.
    input.value = notes.get(selected) ?? (grouped() || notes.has(selected) ? samples[key()] : '');
    input.placeholder = '例如，' + samples[key()];
    input.setCustomValidity('');
  }
  items.forEach(button => button.addEventListener('click', () => {
    if (ears.includes(button)) {
      if (grouped() && notes.has(selected)) notes.set(button, notes.get(selected));
      both.checked = false;
    }
    select(button);
  }));
  both.addEventListener('change', () => select(selected));
  input.addEventListener('input', () => {
    input.setCustomValidity('');
    notes.set(selected, input.value);
  });
  el('sample-note').addEventListener('click', () => {
    input.value = samples[key()];
    input.setCustomValidity('');
    notes.set(selected, null);
    input.focus();
    input.select();
  });

  function describe(button, index) {
    const label = button.innerText.trim().replace(/\s+/g, ' ') || button.querySelector('img')?.alt;
    const rect = button.getBoundingClientRect();
    const style = getComputedStyle(button.querySelector('i') || button);
    const details = button.id === 'draft-cat' ? '' : ' · 字号 ' + Math.round(parseFloat(style.fontSize)) + 'px';
    return (index + 1) + '. ' + button.dataset.pick + '「' + label + '」  #' + button.id +
      '\n    ' + Math.round(rect.width) + ' × ' + Math.round(rect.height) + 'px' + details;
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    const note = input.value.trim();
    if (!note) {
      input.setCustomValidity('先写下你想怎么改，或填入示例。');
      input.reportValidity();
      return;
    }
    const active = targets();
    output.value = [
      '个人主页 · 旧稿（' + active.length + ' 处）\n' + note,
      active.map(describe).join('\n'),
      ears.includes(selected) ? '只改选中的编号，保留猫耳原有的交互。' : '只改选中的内容，其他区域保持不变。'
    ].join('\n\n');
    resetCopy();
    form.hidden = true;
    result.hidden = false;
    output.style.height = 'auto';
    output.style.height = Math.min(output.scrollHeight + 3, 420) + 'px';
    output.scrollTop = 0;
    copy.focus({ preventScroll: true });
    if (copy.getBoundingClientRect().bottom > window.innerHeight) {
      result.scrollIntoView({ block: 'center' });
    }
    window.trackHomepage?.('anchora_preview', { project_name: 'Anchora' });
  });
  el('back-edit').addEventListener('click', () => {
    edit();
    input.focus({ preventScroll: true });
  });
  output.addEventListener('input', resetCopy);
  copy.addEventListener('click', async () => {
    if (!output.value.trim()) {
      output.setAttribute('aria-invalid', 'true');
      copyError.textContent = '请先填写改稿指令，再复制。';
      output.focus();
      return;
    }
    const text = output.value;
    let copied = false;
    try { await navigator.clipboard.writeText(text); copied = true; }
    catch {
      output.focus(); output.select();
      try { copied = document.execCommand('copy'); } catch { /* Leave the text selected. */ }
    }
    if (result.hidden || output.value !== text) return;
    copy.textContent = copied ? '已复制 ✓' : '已选中，请手动复制';
    if (copied) window.trackHomepage?.('anchora_copy', { project_name: 'Anchora' });
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(resetCopy, 2400);
  });
  select(selected);
})();
