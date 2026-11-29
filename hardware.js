/*
 * KBook render: a CSS 3D laptop you can spin by dragging, with arrow-key
 * control and a gentle intro sway. No WebGL and no dependencies.
 */
(function () {
  'use strict';

  var stage = document.querySelector('[data-laptop-stage]');
  if (!stage) return;

  var laptop = stage.querySelector('[data-laptop]');
  var reset = document.querySelector('[data-laptop-reset]');
  if (!laptop) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var HOME_SPIN = -24;
  var HOME_TILT = -30;
  var MIN_TILT = -55;
  var MAX_TILT = -6;

  // Keycaps: each row is a list of [count, flexGrow] runs, so wide keys such as
  // entry, shift and space get the proportions they have on a real deck.
  var KEY_ROWS = [
    { fn: true, runs: [[15, 1]] },
    { runs: [[14, 1]] },
    { runs: [[13, 1], [1, 1.7]] },
    { runs: [[12, 1], [1, 1.9]] },
    { runs: [[11, 1], [1, 2.4]] },
    { runs: [[3, 1], [1, 6.4], [3, 1]] }
  ];

  function buildKeyboard() {
    var board = laptop.querySelector('.laptop__keyboard');
    if (!board || board.childElementCount) return;
    var doc = document;
    KEY_ROWS.forEach(function (row) {
      var line = doc.createElement('div');
      line.className = row.fn ? 'laptop__row laptop__row--fn' : 'laptop__row';
      row.runs.forEach(function (run) {
        for (var i = 0; i < run[0]; i += 1) {
          var key = doc.createElement('span');
          key.className = 'laptop__key';
          key.style.flexGrow = String(run[1]);
          line.appendChild(key);
        }
      });
      board.appendChild(line);
    });
  }

  buildKeyboard();

  var spin = HOME_SPIN;
  var tilt = HOME_TILT;
  var dragging = false;
  var startX = 0;
  var startY = 0;
  var startSpin = 0;
  var startTilt = 0;
  var introStart = null;
  var auto = !reduce.matches;
  var frame = null;

  function apply() {
    laptop.style.setProperty('--spin', spin.toFixed(2) + 'deg');
    laptop.style.setProperty('--tilt', tilt.toFixed(2) + 'deg');
    // Slide the specular highlights with the body so the light stays put.
    laptop.style.setProperty('--sheen', (spin * 0.8).toFixed(2) + 'deg');
    // The lid is two flat faces, so swap to the cover once the back is turned.
    var normalised = ((spin % 360) + 540) % 360 - 180;
    laptop.toggleAttribute('data-face-back', Math.abs(normalised) > 90);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function intro(now) {
    if (introStart === null) introStart = now;
    var t = now - introStart;
    // One slow sweep of about four seconds, then rest.
    var progress = clamp(t / 4000, 0, 1);
    spin = HOME_SPIN + Math.sin(progress * Math.PI * 2) * 30 * (1 - progress * 0.35);
    apply();
    if (progress < 1) {
      frame = requestAnimationFrame(intro);
    } else {
      spin = HOME_SPIN;
      apply();
      auto = false;
      frame = null;
    }
  }

  function startIntro() {
    if (!auto || reduce.matches || frame !== null) return;
    introStart = null;
    frame = requestAnimationFrame(intro);
  }

  function stopIntro() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    auto = false;
  }

  function begin(event) {
    dragging = true;
    stopIntro();
    startX = event.clientX;
    startY = event.clientY;
    startSpin = spin;
    startTilt = tilt;
    laptop.setAttribute('data-dragging', 'true');
    if (stage.setPointerCapture && event.pointerId !== undefined) {
      stage.setPointerCapture(event.pointerId);
    }
  }

  function move(event) {
    if (!dragging) return;
    spin = clamp(startSpin + (event.clientX - startX) * 0.45, -170, 170);
    tilt = clamp(startTilt - (event.clientY - startY) * 0.25, MIN_TILT, MAX_TILT);
    apply();
  }

  function end() {
    if (!dragging) return;
    dragging = false;
    laptop.removeAttribute('data-dragging');
  }

  function resetView() {
    stopIntro();
    spin = HOME_SPIN;
    tilt = HOME_TILT;
    apply();
  }

  stage.addEventListener('pointerdown', begin);
  stage.addEventListener('pointermove', move);
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('pointerleave', end);

  laptop.addEventListener('keydown', function (event) {
    var step = event.shiftKey ? 30 : 12;
    if (event.key === 'ArrowLeft') {
      stopIntro();
      spin = clamp(spin - step, -170, 170);
      apply();
      event.preventDefault();
    } else if (event.key === 'ArrowRight') {
      stopIntro();
      spin = clamp(spin + step, -170, 170);
      apply();
      event.preventDefault();
    } else if (event.key === 'ArrowUp') {
      stopIntro();
      tilt = clamp(tilt + 5, MIN_TILT, MAX_TILT);
      apply();
      event.preventDefault();
    } else if (event.key === 'ArrowDown') {
      stopIntro();
      tilt = clamp(tilt - 5, MIN_TILT, MAX_TILT);
      apply();
      event.preventDefault();
    } else if (event.key === 'Home' || event.key === '0') {
      resetView();
      event.preventDefault();
    }
  });

  if (reset) reset.addEventListener('click', resetView);

  apply();
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) startIntro();
    });
  }, { threshold: 0.35 });
  observer.observe(stage);
})();
