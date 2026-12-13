(() => {
  'use strict';

  const button = document.getElementById('cat');
  const canvas = button?.querySelector('canvas');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;

  const W = 842, H = 704;
  const tau = Math.PI * 2;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));

  // Keep the dots above the brow separate so the two ears can flex independently.
  const earDots = [[], []];
  const brow = 310;
  const earLayer = document.createElement('canvas');
  earLayer.width = canvas.width;
  earLayer.height = Math.ceil((brow + 8) * canvas.height / H);
  const ears = earLayer.getContext('2d');
  ears.scale(canvas.width / W, canvas.height / H);

  function drawEars(ink, left, right) {
    ink.beginPath();
    for (let i = 0; i < 2; i++) {
      const lift = i === 0 ? left : right;
      for (const d of earDots[i]) {
        const x = d.x + lift * d.dx, y = d.y + lift * d.dy;
        ink.moveTo(x + d.radius, y);
        ink.arc(x, y, d.radius, 0, tau);
      }
    }
    ink.fill();
  }

  // Render the print once. Both the density mask and the ink are local artwork.
  function printHead() {
    const layer = document.createElement('canvas');
    layer.width = canvas.width;
    layer.height = canvas.height;
    const ink = layer.getContext('2d');
    ink.scale(layer.width / W, layer.height / H);
    const silhouette = new Path2D(
      'M159 404 C168 376 191 335 211 301 ' +
      'C250 218 315 46 341 33 C360 23 361 96 362 152 L357 292 ' +
      'Q402 304 446 317 C481 271 581 122 612 108 ' +
      'C657 80 589 329 564 407 C592 491 551 569 474 594 ' +
      'C385 624 241 573 188 517 C152 478 145 440 159 404 Z'
    );
    const mask = document.createElement('canvas');
    mask.width = W;
    mask.height = H;
    const field = mask.getContext('2d', {willReadFrequently: true});
    field.translate(-W, 0);
    field.shadowOffsetX = W;
    field.shadowColor = 'black';
    for (const [blur, opacity] of [[28, .82], [118, .96]]) {
      field.globalAlpha = opacity;
      field.shadowBlur = blur;
      field.fill(silhouette);
    }
    const pixels = field.getImageData(0, 0, W, H).data;
    let seed = 173;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    let dots = 0;
    function dot(x, y, radius) {
      if (y < brow) {
        const left = x < 408;
        const side = left ? -1 : 1;
        const t = clamp((brow - y) / (left ? 275 : 206), 0, 1);
        // Taper displacement to zero at both the brow and the gap between ears.
        const weight = t*t*(3 - 2*t) * clamp(Math.abs(x - 408) / 42, 0, 1);
        const dx = weight * side * 54;
        const dy = weight * (12 + .16 * side * (x - (left ? 343 : 600)));
        earDots[left ? 0 : 1].push({x, y, radius, dx, dy});
        return;
      }
      ink.moveTo(x + radius, y);
      ink.arc(x, y, radius, 0, tau);
      if (++dots % 350 === 0) { ink.fill(); ink.beginPath(); }
    }

    // Rotated halftone screen. Break up the outer edge with a little dry ink.
    ink.beginPath();
    for (let row = -52; row < 86; row++) {
      for (let col = 0; col < 150; col++) {
        const x = col * 6.96 - row * 3.39;
        const y = col * 3.39 + row * 6.96;
        if (x < 80 || x > 772 || y < 5 || y > 660) continue;
        if (y < 33 && random() > (y - 5) / 28) continue;
        const a = pixels[4 * (Math.floor(y) * W + Math.floor(x)) + 3] / 255;
        if (a < .025 || random() > a * 2.65) continue;
        const radius = .44 + 4.7 * a + (random() - .5) * .8 + .87 * a ** 14;
        const noise = .54 + 6 * (1 - a) ** 3;
        dot(x + (random() - .5) * noise, y + (random() - .5) * noise, radius);
      }
    }
    for (let i = 0; i < 340; i++) {
      const y = 47 + random() * 415;
      const x = 624 - .19 * (y - 140) + random() ** 2.1 * (205 - y * .19);
      dot(x, y, .46 + random() * .95);
    }
    for (const [x, y, dx, dy] of [[71,445,58,15], [77,510,58,-14],
      [579,576,57,25], [554,606,47,43]]) {
      const angle = Math.atan2(dy, dx);
      const length = Math.hypot(dx, dy);
      for (let n = -1; n <= 1; n++) {
        for (let t = 0; t < length + 2; t += 5.6) {
          const d = t + (n === 0 ? 2 : 0);
          const offset = n * 4.97 + random() * 1.1;
          dot(x + Math.cos(angle)*d - Math.sin(angle)*offset,
              y + Math.sin(angle)*d + Math.cos(angle)*offset,
              2.5 + random() * .95 - Math.abs(n) * .46);
        }
      }
    }
    ink.fill();
    return layer;
  }

  const print = printHead();
  drawEars(ears, 0, 0);
  const eyes = [
    {x: 253, y: 435, w: 50, shape: new Path2D('M-48 19 C-54 -19 -30 -51 -12 -53 C30 -61 55 -23 47 25 Q44 51 19 52 C-9 54 -44 43 -48 19 Z')},
    {x: 461, y: 478, w: 59, shape: new Path2D('M-56 37 C-58 -7 -40 -55 -3 -55 C35 -58 61 -36 58 7 C56 55 22 62 -22 52 Q-53 46 -56 37 Z')}
  ];
  function eye({x,y,w,shape}, open, direction, elevation, grumpy) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(.205);
    if (open < .13) {
      ctx.beginPath();
      ctx.moveTo(-w*.79, -5);
      ctx.quadraticCurveTo(0, 34, w*.79, -5);
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 8;
      ctx.stroke();
    } else {
      ctx.save();
      ctx.scale(1, open);
      ctx.fillStyle = 'white';
      ctx.fill(shape);
      ctx.lineCap = 'round';
      ctx.setLineDash([.1, 4.5]);
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.stroke(shape);
      ctx.clip(shape);
      ctx.scale(1, 1 / open);
      ctx.beginPath();
      ctx.ellipse((w-22)*direction, elevation*17, 9.7 + 3*Math.max(0,mood), 27, 0, 0, tau);
      ctx.fillStyle = 'black';
      ctx.fill();
      if (grumpy) ctx.fillRect(-w-3,-60,2*w+6,62);
      ctx.restore();
    }
    ctx.restore();
  }

  let gazeX = -1, gazeY = .04;
  let aimX = gazeX, aimY = gazeY;
  let active = true, frame = 0, timer = 0, previous = 0;
  let lastAction = performance.now(), lastTap = -Infinity, taps = 0;
  let nextBlink = lastAction + 4500, blink = -Infinity, wake = -Infinity;
  let petUntil = 0, crossUntil = 0, asleep = false;
  const napAfter = 35000;
  const cues = {
    voice: {codex: [-.6, .98, 1], amy: [.79, .65, -1]},
    paper: {codex: [-.64, .96, 0], amy: [.82, .78, 0]},
    ears: {codex: [-.6, -.94, 0], amy: [.52, -.97, 0]}
  };
  let cue = null, mood = 0;
  const flick = [-Infinity, -Infinity];
  function earLift(time) {
    const t = clamp(time / 510, 0, 1);
    return 1.62 * Math.sin(3 * Math.PI * t) * (1-t)**3;
  }

  button.addEventListener('catcue', ({detail}) => {
    const {mode, author} = detail;
    const next = cues[mode]?.[author] || null;
    if (cue === next) return;
    cue = next;
    const now = interact();
    if (mode !== 'ears') flick.fill(-Infinity);
    else if (cue && !reduced.matches) flick[author === 'codex' ? 0 : 1] = now;
    if (!cue) { aimX = -1; aimY = .04; }
  });

  function queue() {
    if (!active || document.hidden || frame) return;
    clearTimeout(timer);
    frame = requestAnimationFrame(paint);
  }
  function paint(now) {
    frame = 0;
    const still = reduced.matches;
    const pet = now < petUntil, cross = now < crossUntil;
    asleep = !still && now - lastAction >= napAfter;
    if (now >= nextBlink) {
      if (!still && !asleep && !pet && !cross) blink = now;
      nextBlink = now + 3200 + 4600 * Math.random();
    }
    const dx = (cross ? 1 : cue?.[0] ?? aimX) - gazeX;
    const dy = (cross ? -.55 : cue?.[1] ?? aimY) - gazeY;
    const dm = (cue?.[2] ?? 0) - mood;
    const f = still ? 1 : 1 - Math.exp(-clamp(now-previous, 1, 19)/62);
    previous = now;
    gazeX += dx*f;
    gazeY += dy*f;
    mood += dm*f;
    const waking = !still && now - wake < 720;
    const blinking = !still && now - blink < 180;
    const open = still ? 1 : Math.min(1, Math.abs(now - blink - 90) / 90);
    ctx.setTransform(canvas.width / W,0,0,canvas.height / H,0,0);
    ctx.clearRect(0,0,W,H);
    ctx.drawImage(print,0,0,W,H);
    const moving = !still && now - Math.max(...flick) < 510;
    if (moving) drawEars(ctx, earLift(now - flick[0]), earLift(now - flick[1]));
    else ctx.drawImage(earLayer, 0, 0, W, earLayer.height * H / canvas.height);
    const relaxed = mood < 0 ? 1 + .44*mood : 1 - .12*mood;
    eyes.forEach((e,i) => {
      const lift = asleep || pet ? 0 : cross ? .83 : waking ?
        clamp((now - wake - i * 435) / 285, 0, 1) * relaxed : open * relaxed;
      eye(e, lift, gazeX, gazeY, cross);
    });
    if (!still && !asleep && (moving || blinking || waking || Math.abs(dx)+Math.abs(dy)+Math.abs(dm) > .009)) {
      queue();
      return;
    }
    const deadlines = [petUntil, crossUntil];
    if (!still && !asleep) deadlines.push(nextBlink, lastAction + napAfter);
    const deadline = Math.min(...deadlines.filter(t => t > now));
    if (Number.isFinite(deadline)) timer = setTimeout(queue, deadline - now + 1);
  }

  function interact() {
    const now = performance.now();
    if (asleep) { wake = now; asleep = false; nextBlink = now + 4600; }
    lastAction = now;
    queue();
    return now;
  }
  let lastTouch = null, travel = 0;
  function point(event) {
    if (!active || document.hidden || reduced.matches || document.querySelector('dialog[open]')) return;
    const now = interact();
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (event.clientX - rect.left) * W / rect.width;
    const y = (event.clientY - rect.top) * H / rect.height;
    const dx = x-357, dy = y-457;
    const length = Math.max(95,Math.hypot(dx,dy));
    aimX = (.979*dx + .204*dy) / length;
    aimY = (.979*dy - .204*dx) / length;
    if (x > 219 && x < 576 && y > 273 && y < 381 && now >= crossUntil) {
      if (lastTouch && now-lastTouch.time < 200) {
        travel += Math.hypot(x-lastTouch.x, y-lastTouch.y);
        if (travel > 44) { petUntil = now+840; travel = 0; }
      } else travel = 0;
      lastTouch = {x,y,time:now};
    } else lastTouch = null;
  }
  button.addEventListener('click', () => {
    const sleeping = asleep;
    const now = interact();
    taps = now-lastTap < 820 ? taps+1 : 1;
    lastTap = now;
    if (sleeping) return;
    if (taps >= 3) { crossUntil = now+1750; petUntil = 0; }
    else if (now >= crossUntil) petUntil = now+870;
  });
  window.addEventListener('pointermove', point, {passive:true});
  function visibility() {
    if (active && !document.hidden) { queue(); return; }
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = 0;
  }
  document.addEventListener('visibilitychange', visibility);
  reduced.addEventListener('change', () => { aimX = -1; aimY = .04; interact(); });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      active = entry.isIntersecting;
      visibility();
    });
    observer.observe(button);
  }
  paint(lastAction);
})();
