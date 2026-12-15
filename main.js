(function () {
  'use strict';

  var mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  function reduceMotion() { return mqReduce.matches; }

  function ready(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  function each(selector, fn) {
    Array.prototype.forEach.call(document.querySelectorAll(selector), fn);
  }

  /* ---------- Mobile navigation ---------- */
  function initNav() {
    var toggle = document.querySelector('[data-nav-toggle]');
    var drawer = document.querySelector('[data-nav-drawer]');
    if (!toggle || !drawer) return;
    toggle.addEventListener('click', function () {
      var open = drawer.getAttribute('data-open') === 'true';
      drawer.setAttribute('data-open', String(!open));
      toggle.setAttribute('aria-expanded', String(!open));
    });
    drawer.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        drawer.setAttribute('data-open', 'false');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ---------- Scroll reveal: auto-tagging and variants ----------
     The .reveal class came from the markup on a few blocks. These
     rules extend it to the rest of the page rhythm and give each
     family its own entrance: a wipe for section heads, a zoom for
     panels and cards, a slide for split layouts. */
  var AUTO_REVEAL = [
    ['.section__head', 'reveal--mask'],
    ['.build-table-wrap', 'reveal--zoom'],
    ['.status-summary', 'reveal--zoom'],
    ['.included', 'reveal--zoom'],
    ['.cta__panel', 'reveal--zoom'],
    ['.prose p', ''],
    ['.app-list__item', ''],
    ['.status-card', ''],
    ['.faq details', ''],
    ['.timeline li', '']
  ];

  function prepareReveals() {
    AUTO_REVEAL.forEach(function (rule) {
      each(rule[0], function (el) {
        var parent = el.parentElement;
        if (parent && parent.closest('.reveal')) return;
        el.classList.add('reveal');
        if (rule[1]) el.classList.add(rule[1]);
        if (parent) parent.setAttribute('data-reveal-group', '');
      });
    });

    each('.stage', function (el) { el.classList.add('reveal--left'); });
    each('.kiba-copy', function (el) { el.classList.add('reveal--right'); });
    each('.shape-item, .team-card, .value-card, .resource-card', function (el) {
      el.classList.add('reveal', 'reveal--zoom');
    });
  }

  function initReveals() {
    var revealEls = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    if (!revealEls.length) return;

    var show = function (el) {
      if (el.classList.contains('is-shown')) return;
      var delay = 0;
      var explicit = parseInt(el.getAttribute('data-reveal-delay') || '', 10);
      if (!Number.isNaN(explicit)) {
        delay = explicit;
      } else {
        var group = el.closest('[data-reveal-group]');
        if (group) {
          var groupEls = Array.prototype.slice.call(group.querySelectorAll('.reveal'));
          var step = groupEls.length > 6 ? 80 : 110;
          delay = Math.min(Math.max(groupEls.indexOf(el), 0) * step, 520);
        }
      }
      el.style.setProperty('--reveal-delay', delay + 'ms');
      el.classList.add('is-shown');
      window.setTimeout(function () { el.style.removeProperty('--reveal-delay'); }, delay + 900);
    };

    if (reduceMotion() || !('IntersectionObserver' in window)) {
      revealEls.forEach(function (el) { el.classList.add('is-shown'); });
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        show(entry.target);
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -7% 0px' });

    revealEls.forEach(function (el) { observer.observe(el); });
  }

  /* ---------- Typewriter headings ---------- */
  function initTypewriter() {
    var targets = Array.prototype.slice.call(document.querySelectorAll('[data-typewriter-text]'));
    if (!targets.length) return;
    if (reduceMotion() || !('IntersectionObserver' in window)) return;

    var start = function (span) {
      if (span.getAttribute('data-typing') === 'true') return;
      span.setAttribute('data-typing', 'true');
      var text = span.getAttribute('data-typewriter-text') || span.textContent;
      var caret = document.createElement('span');
      caret.className = 'type-caret';
      caret.setAttribute('aria-hidden', 'true');
      var i = 0;
      span.textContent = '';
      var tick = function () {
        span.textContent = text.slice(0, i);
        span.appendChild(caret);
        if (i < text.length) {
          i += 1;
          window.setTimeout(tick, 30 + Math.round(Math.random() * 45));
        }
      };
      tick();
    };

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        start(entry.target);
      });
    }, { threshold: 0.4 });

    targets.forEach(function (el) { observer.observe(el); });
  }

  /* ---------- Top app bar: elevation and progress ---------- */
  function initScrollChrome() {
    var header = document.querySelector('.header');
    if (!header) return;

    var track = document.createElement('div');
    track.className = 'scroll-progress';
    track.setAttribute('aria-hidden', 'true');
    var bar = document.createElement('span');
    bar.className = 'scroll-progress__bar';
    track.appendChild(bar);
    header.appendChild(track);

    var frame = 0;
    function paint() {
      frame = 0;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var ratio = max > 0 ? Math.min(Math.max(window.scrollY / max, 0), 1) : 0;
      bar.style.setProperty('--scroll-progress', ratio.toFixed(4));
      header.classList.toggle('is-scrolled', window.scrollY > 8);
    }
    function request() {
      if (frame) return;
      frame = window.requestAnimationFrame(paint);
    }
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
    paint();
  }

  /* ---------- Scroll: slow parallax on decorative layers ---------- */
  var PARALLAX = [
    ['.stage__slab--a', 0.18],
    ['.stage__slab--b', 0.3],
    ['.oobe__slab--a', 0.14],
    ['.oobe__slab--b', 0.24],
    ['.cta__slab--a', 0.14],
    ['.cta__slab--b', 0.24],
    ['.stage__gif', -0.08],
    ['.hero__mascot-img', -0.05]
  ];

  function initParallax() {
    if (reduceMotion()) return;
    var items = [];
    PARALLAX.forEach(function (pair) {
      each(pair[0], function (el) { items.push({ el: el, speed: pair[1] }); });
    });
    if (!items.length) return;

    var frame = 0;
    function paint() {
      frame = 0;
      var vh = window.innerHeight;
      items.forEach(function (item) {
        var rect = item.el.getBoundingClientRect();
        if (rect.bottom < -240 || rect.top > vh + 240) return;
        var offset = ((rect.top + rect.height / 2) - vh / 2) * item.speed * -1;
        offset = Math.max(-64, Math.min(64, offset));
        item.el.style.setProperty('--md-parallax', offset.toFixed(1) + 'px');
      });
    }
    function request() {
      if (frame) return;
      frame = window.requestAnimationFrame(paint);
    }
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
    paint();
  }

  /* ---------- Ripple on buttons ---------- */
  function initRipple() {
    if (reduceMotion()) return;
    document.addEventListener('pointerdown', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.btn') : null;
      if (!btn) return;
      var rect = btn.getBoundingClientRect();
      var size = Math.max(rect.width, rect.height) * 2.2;
      var ripple = document.createElement('span');
      ripple.className = 'md-ripple';
      ripple.style.width = size + 'px';
      ripple.style.height = size + 'px';
      ripple.style.left = (e.clientX - rect.left - size / 2) + 'px';
      ripple.style.top = (e.clientY - rect.top - size / 2) + 'px';
      btn.appendChild(ripple);
      ripple.addEventListener('animationend', function () { ripple.remove(); });
    });
  }

  ready(function () {
    initNav();
    prepareReveals();
    initReveals();
    initTypewriter();
    initScrollChrome();
    initParallax();
    initRipple();
  });
})();
