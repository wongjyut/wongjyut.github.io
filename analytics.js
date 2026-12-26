(() => {
  'use strict';

  // Shared scripts, the local preview and forks must not feed the live property.
  if (location.origin !== 'https://wongjyut.github.io' ||
      !['/', '/index.html'].includes(location.pathname) || window.top !== window) return;

  const id = 'G-FZ611VJYF3';
  const preference = 'homepage.analytics';
  const referrer = /^https?:\/\//.test(document.referrer) ? new URL(document.referrer).origin : '';
  const privacy = document.getElementById('privacy');
  const notice = document.getElementById('analytics-choice');
  // A cached copy of the old notice can only grant its original scope.
  const includesCounts = notice.dataset.counts === 'v1';
  const permission = includesCounts ? 'ga4+umami+counts-v1' : 'ga4+umami';
  const allow = document.getElementById('allow-analytics');
  const decline = document.getElementById('decline-analytics');
  let enabled = false;
  let loaded = false;
  let umamiReady = false;
  let umamiFailed = false;
  let pageSent = false;
  const pending = [];

  // Counts has no user/session identifiers. Only a fixed event vocabulary leaves
  // this page, and each project's three counters are independent per page load.
  const counts = (() => {
    if (!includesCounts) return { track() {}, stop() {}, sync() {} };
    const endpoint = 'https://jyut-counts-in.pages.dev/collect';
    const projectNames = new Map([
      ['Comfy Studio', 'studio'], ['Anchora', 'anchora'], ['LocalKey', 'localkey']
    ]);
    const cards = new Map([
      [document.getElementById('comfy-studio'), 'studio'],
      [document.getElementById('anchora'), 'anchora'],
      [document.getElementById('localkey'), 'localkey']
    ]);
    const once = new Set();
    const queue = [];
    const timers = new Map();
    const requests = new Set();
    let sendTimer, observer, unavailable = false;

    function source() {
      if (!referrer || referrer === location.origin) return 'source.direct';
      const host = new URL(referrer).hostname;
      if (/(^|\.)github\.com$/.test(host)) return 'source.github';
      if (/(^|\.)(xiaohongshu\.com|xhslink\.com)$/.test(host)) return 'source.xhs';
      if (/(^|\.)(google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})|bing\.com|baidu\.com|duckduckgo\.com|sogou\.com|so\.com|search\.yahoo\.com)$/.test(host)) return 'source.search';
      return 'source.other';
    }

    function flush() {
      clearTimeout(sendTimer);
      if (!enabled || unavailable || !queue.length || requests.size) return;
      const events = queue.splice(0, 16);
      if (!window.fetch || !window.AbortController) return;
      const controller = new AbortController();
      requests.add(controller);
      const deadline = setTimeout(() => controller.abort(), 4500);
      // String bodies use text/plain; no CORS preflight or analytics cookies.
      fetch(endpoint, {
        method: 'POST', body: JSON.stringify({ events }), keepalive: true,
        credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
        priority: 'low', signal: controller.signal
      }).then(response => {
        if (response.status !== 204) fail();
      }).catch(fail).finally(() => {
        clearTimeout(deadline);
        requests.delete(controller);
        if (queue.length) flush();
      });

      // Do not keep opening connections when this network cannot reach the service.
      function fail() {
        if (!enabled || !requests.has(controller)) return;
        unavailable = true;
        stop();
      }
    }

    function record(event, unique = false) {
      if (!enabled || unavailable || (unique && once.has(event))) return;
      if (unique) once.add(event);
      queue.push(event);
      if (queue.length >= 16) flush();
      else if (queue.length === 1) sendTimer = setTimeout(flush, 800);
    }

    function track(name, data) {
      if (name === 'cat_pet') record('pet');
      if (name === 'github_click' && ['header', 'footer'].includes(data.entry_point)) record('github');
      if (name === 'preface_open') {
        const author = data.preface_author === 'Codex' ? 'codex' : 'grok';
        record(['ear', 'whisper'].includes(data.entry_point) ? author + '.ear' : author);
      }
      const id = projectNames.get(data.project_name);
      if (!id) return;
      if (name === 'project_notes_open') {
        record(id + '.seen', true);
        record(id + '.notes', true);
      } else if ((id === 'studio' && name === 'project_open' && ['card', 'notes'].includes(data.entry_point))
        || (id === 'anchora' && name === 'anchora_try' && ['card', 'notes'].includes(data.entry_point))
        || (id === 'localkey' && name === 'chrome_store_click')) {
        record(id + '.seen', true);
        record(id + '.action', true);
      }
    }

    // Count a deliberate click on a card even if the visitor moved quickly.
    document.addEventListener('click', event => {
      if (!enabled) return;
      const id = cards.get(event.target.closest?.('button, a')?.closest('.project'));
      if (id) record(id + '.seen', true);
    }, true);

    function visible() {
      return enabled && !unavailable && !document.hidden && !document.querySelector('dialog[open]') && notice.hidden;
    }

    function observe() {
      observer?.disconnect();
      observer = null;
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      if (!visible() || !window.IntersectionObserver) return;
      observer = new IntersectionObserver((entries, active) => {
        if (observer !== active || !visible()) return;
        for (const { target, intersectionRatio } of entries) {
          clearTimeout(timers.get(target));
          if (intersectionRatio < .5) continue;
          timers.set(target, setTimeout(() => {
            if (!visible() || observer !== active) return;
            record(cards.get(target) + '.seen', true);
            active.unobserve(target);
          }, 1000));
        }
      }, { threshold: .5 });
      for (const [card, id] of cards) {
        if (card && !once.has(id + '.seen')) observer.observe(card);
      }
    }

    const modal = new MutationObserver(observe);
    for (const dialog of document.querySelectorAll('dialog')) {
      modal.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    }
    function sync() {
      if (enabled && !document.hidden) record(source(), true);
      observe();
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flush();
      sync();
    });
    window.addEventListener('pagehide', flush);

    function stop() {
      clearTimeout(sendTimer);
      // Discard unsent data on withdrawal, including before the first batch.
      for (const event of queue.splice(0)) once.delete(event);
      for (const request of requests) request.abort();
      requests.clear();
      observe();
    }
    return { track, stop, sync };
  })();

  // All interaction tracking goes through the same consent check.
  window.trackHomepage = (name, data = {}) => {
    if (!enabled) return;
    counts.track(name, data);
    window.gtag?.('event', name, data);
    if (umamiFailed) return;
    if (umamiReady) sendUmami(name, data);
    else if (pending.length < 50) pending.push([name, data]);
  };

  // Use the same canonical URL and referrer as GA4, even for deep links to #works.
  function sendUmami(name, data) {
    window.umami.track(props => ({
      ...props, url: location.origin + '/', referrer,
      ...(name ? { name, data } : {})
    }));
  }

  function flushUmami() {
    if (!enabled || !umamiReady) return;
    if (!pageSent) {
      pageSent = true;
      sendUmami();
    }
    for (const [name, data] of pending.splice(0)) sendUmami(name, data);
  }

  function loadUmami() {
    const script = document.createElement('script');
    script.defer = true;
    script.src = 'https://cloud.umami.is/script.js';
    script.dataset.websiteId = '516147d4-a7a0-4ece-b96a-c1156c877458';
    // Manual tracking keeps history changes and consent toggles from creating pageviews.
    script.dataset.autoTrack = 'false';
    script.onload = () => {
      umamiReady = typeof window.umami?.track === 'function';
      flushUmami();
    };
    script.onerror = () => {
      pending.length = 0;
      umamiFailed = true;
    };
    document.head.append(script);
  }

  function enable() {
    if (enabled) return;
    enabled = true;
    window['ga-disable-' + id] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    if (loaded) {
      window.gtag('consent', 'update', { analytics_storage: 'granted' });
      flushUmami();
      return;
    }
    loaded = true;
    // Load Google only after permission. The one config call sends the initial page_view.
    window.gtag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    });
    window.gtag('js', new Date());
    window.gtag('config', id, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_domain: 'none',
      cookie_expires: 60 * 60 * 24 * 90,
      page_location: location.origin + '/',
      page_referrer: referrer
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(script);
    loadUmami();
  }

  function disable(refused) {
    if (enabled) {
      enabled = false;
      counts.stop();
      pending.length = 0;
      window['ga-disable-' + id] = true;
      window.gtag('consent', 'update', { analytics_storage: 'denied' });
      delete window.gtag;
    } else if (!refused) return;
    // A visitor who declined the updated notice may still have GA-only cookies.
    for (const name of ['_ga', '_ga_' + id.slice(2)]) {
      document.cookie = name + '=; Max-Age=0; Path=/; Secure; SameSite=Lax';
    }
  }

  function display(open) {
    notice.hidden = !open;
    counts.sync();
    privacy.setAttribute('aria-expanded', String(open));
  }

  function apply(value) {
    if (value === permission) enable();
    else disable(value === 'no');
    display(value !== permission && value !== 'no');
    privacy.setAttribute('aria-label', '隐私设置，访问统计' + (enabled ? '已开启' : '未开启'));
  }

  function choose(value) {
    try { localStorage.setItem(preference, value); } catch { /* This page only. */ }
    apply(value);
  }

  privacy.hidden = false;
  privacy.addEventListener('click', () => display(notice.hidden));
  allow.addEventListener('click', () => choose(permission));
  decline.addEventListener('click', () => choose('no'));
  window.addEventListener('storage', event => {
    if (event.key === preference || event.key === null) apply(event.newValue);
  });
  // A restored tab may have missed a change made in another tab.
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    try { apply(localStorage.getItem(preference)); } catch { apply(null); }
  });
  let saved;
  try { saved = localStorage.getItem(preference); } catch { /* Wait for a choice. */ }
  apply(saved);
})();
