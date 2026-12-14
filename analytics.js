(() => {
  'use strict';

  // Shared scripts, the local preview and forks must not feed the live property.
  if (location.origin !== 'https://wongjyut.github.io' ||
      !['/', '/index.html'].includes(location.pathname) || window.top !== window) return;

  const id = 'G-FZ611VJYF3';
  const preference = 'homepage.analytics';
  const privacy = document.getElementById('privacy');
  const notice = document.getElementById('analytics-choice');
  const allow = document.getElementById('allow-analytics');
  const decline = document.getElementById('decline-analytics');
  let enabled = false;
  let loaded = false;

  function enable() {
    if (enabled) return;
    enabled = true;
    window['ga-disable-' + id] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    if (loaded) {
      window.gtag('consent', 'update', { analytics_storage: 'granted' });
      return;
    }
    loaded = true;
    // Load Google only after permission. The one config call sends the initial page_view.
    window.gtag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    });
    window.gtag('js', new Date());
    const referrer = /^https?:\/\//.test(document.referrer) ? new URL(document.referrer).origin : '';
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
  }

  function disable() {
    if (!enabled) return;
    enabled = false;
    window['ga-disable-' + id] = true;
    window.gtag('consent', 'update', { analytics_storage: 'denied' });
    delete window.gtag;
    for (const name of ['_ga', '_ga_' + id.slice(2)]) {
      document.cookie = name + '=; Max-Age=0; Path=/; Secure; SameSite=Lax';
    }
  }

  function display(open) {
    notice.hidden = !open;
    privacy.setAttribute('aria-expanded', String(open));
  }

  function apply(value) {
    if (value === 'yes') enable();
    else disable();
    display(value !== 'yes' && value !== 'no');
    privacy.setAttribute('aria-label', '隐私设置，访问统计' + (enabled ? '已开启' : '未开启'));
  }

  function choose(value) {
    try { localStorage.setItem(preference, value); } catch { /* This page only. */ }
    apply(value);
  }

  privacy.hidden = false;
  privacy.addEventListener('click', () => display(notice.hidden));
  allow.addEventListener('click', () => choose('yes'));
  decline.addEventListener('click', () => choose('no'));
  window.addEventListener('storage', event => {
    if (event.key === preference || event.key === null) apply(event.newValue);
  });
  let saved;
  try { saved = localStorage.getItem(preference); } catch { /* Wait for a choice. */ }
  apply(saved);
})();
