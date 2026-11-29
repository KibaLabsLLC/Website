/*
 * Front-page and downloads-page status: reads the same status.json as the
 * status page, with the same read-only policy. Opening or reloading a page
 * re-reads the file at most once every 25 minutes per browser; between checks
 * the previous payload is reused, so a reload costs no network request.
 */
(function () {
  'use strict';

  var PING_MS = 25 * 60 * 1000;
  var PING_KEY = 'kibaos.status.ping';
  var CACHE_KEY = 'kibaos.status.payload';

  var TONE = {
    operational: 'ok',
    degraded: 'fail',
    partial: 'busy',
    unknown: 'busy'
  };

  var LABEL = {
    operational: 'All builds passing',
    degraded: 'Build failing on main',
    partial: 'Partial build data',
    unknown: 'Build data unavailable'
  };

  function storeGet(store, key) {
    try {
      var raw = store.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function storeSet(store, key, value) {
    try {
      store.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* storage can be blocked; the page still works */
    }
  }

  function lastPing() {
    return Number(storeGet(window.localStorage, PING_KEY)) || 0;
  }

  function loadStatus() {
    var cached = storeGet(window.sessionStorage, CACHE_KEY);
    if (cached && Date.now() - lastPing() < PING_MS) {
      return Promise.resolve(cached);
    }
    return fetch('status.json', { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (data) {
        storeSet(window.sessionStorage, CACHE_KEY, data);
        storeSet(window.localStorage, PING_KEY, Date.now());
        return data;
      })
      .catch(function (error) {
        if (cached) return cached;
        throw error;
      });
  }

  function fmtDate(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date)) return '';
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC'
    }).format(date);
  }

  function fmtSize(bytes) {
    if (!bytes) return '';
    var gb = bytes / (1024 * 1024 * 1024);
    if (gb >= 1) return gb.toFixed(1) + ' GB';
    var mb = bytes / (1024 * 1024);
    return Math.round(mb) + ' MB';
  }

  function renderChip(data) {
    var chip = document.querySelector('[data-status-chip]');
    var dot = document.querySelector('[data-live-dot]');
    var state = (data.overall && data.overall.state) || 'unknown';
    var tone = TONE[state] || 'busy';
    if (chip) chip.textContent = (data.overall && data.overall.title) || LABEL[state] || LABEL.unknown;
    if (dot) dot.className = 'live-band__dot live-band__dot--' + tone;
    var band = document.querySelector('[data-site-status]');
    if (band) band.setAttribute('data-tone', tone);
  }

  function renderRelease(data) {
    var link = document.querySelector('[data-release]');
    var release = data.release || {};
    if (!link) return;
    if (release.ok) {
      var parts = [release.file || 'latest file'];
      if (release.version) parts.push(release.version);
      if (release.size_bytes) parts.push(fmtSize(release.size_bytes));
      if (release.published_at) parts.push(fmtDate(release.published_at));
      link.textContent = parts.join(' · ');
      link.href = release.url || 'downloads.html';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    } else {
      link.textContent = 'Published files on SourceForge';
      link.href = 'https://sourceforge.net/projects/kibaos/files/';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  }

  function renderProvenance(data) {
    var note = document.querySelector('[data-release-detail]');
    if (!note) return;
    var release = data.release || {};
    var shipping = data.shipping || {};
    var built = shipping.built;
    if (!release.ok) {
      note.textContent = 'The release feed could not be read, so this page cannot show the published build number. '
        + 'SourceForge lists every file with its checksum.';
      return;
    }
    var parts = [];
    parts.push('Newest published file: ' + (release.file || 'unknown'));
    if (release.image_build) parts.push('reports image build #' + release.image_build);
    if (release.published_at) parts.push('published ' + fmtDate(release.published_at) + ' UTC');
    if (built && built.build) {
      parts.push('newest green image build on main is ' + built.build + (built.commit ? ' (' + built.commit + ')' : ''));
    } else {
      parts.push('no green image build appears in the current status window');
    }
    note.textContent = parts.join(' · ') + '.';
  }

  function labelMissing() {
    var chips = document.querySelectorAll('[data-status-chip]');
    Array.prototype.forEach.call(chips, function (chip) {
      chip.textContent = 'Build data unavailable';
    });
    var dot = document.querySelector('[data-live-dot]');
    if (dot) dot.className = 'live-band__dot live-band__dot--busy';
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!document.querySelector('[data-site-status], [data-release], [data-release-detail]')) return;
    loadStatus()
      .then(function (data) {
        renderChip(data);
        renderRelease(data);
        renderProvenance(data);
      })
      .catch(function () {
        labelMissing();
      });
  });
})();
