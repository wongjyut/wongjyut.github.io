(() => {
  'use strict';

  // Shared scripts, the local preview and forks must not feed the live property.
  if (location.origin !== 'https://wongjyut.github.io' ||
      !['/', '/index.html'].includes(location.pathname) || window.top !== window) return;

  const id = 'G-FZ611VJYF3';
  const preference = 'homepage.analytics';
  // An earlier "yes" covered only Google. Keep refusals and ask again for both.
  const permission = 'ga4+umami';
  const referrer = /^https?:\/\//.test(document.referrer) ? new URL(document.referrer).origin : '';
  const privacy = document.getElementById('privacy');
  const notice = document.getElementById('analytics-choice');
  const allow = document.getElementById('allow-analytics');
  const decline = document.getElementById('decline-analytics');
  let enabled = false;
  let loaded = false;
  let umamiReady = false;
  let umamiFailed = false;
  let pageSent = false;
  const pending = [];

  // All interaction tracking goes through the same consent check.
  window.trackHomepage = (name, data = {}) => {
    if (!enabled) return;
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
  let saved;
  try { saved = localStorage.getItem(preference); } catch { /* Wait for a choice. */ }
  apply(saved);
})();
