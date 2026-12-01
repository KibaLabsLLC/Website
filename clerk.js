/* =========================================================================
   KibaOS Account — Clerk sign-in and dashboard
   =========================================================================
   Only account.html loads this file. It reads the publishable key from
   clerk-config.js, derives the Clerk Frontend API domain from it, loads
   Clerk's UI and JS bundles from that domain, then either mounts the sign-in
   component (signed out) or fills in the dashboard (signed in).
   ========================================================================= */
(function () {
  'use strict';

  var config = window.KIBA_CLERK || {};
  var publishableKey = typeof config.publishableKey === 'string' ? config.publishableKey.trim() : '';

  /* Both pages live at the site root, like every other page. */
  var DASHBOARD_URL = 'dashboard.html';
  var UI_BUNDLE = '/npm/@clerk/ui@1/dist/ui.browser.js';
  var JS_BUNDLE = '/npm/@clerk/clerk-js@6/dist/clerk.browser.js';

  var state = {
    clerk: null,
    user: null,
    dashTab: '',
    redirecting: false,
    signInMounted: false,
    profileMounted: false,
    profileUserId: null
  };

  /* ---------- Small helpers ---------- */

  function $(selector) {
    return document.querySelector(selector);
  }

  function setText(selector, value) {
    var el = $(selector);
    if (el) el.textContent = value;
  }

  /* Every state block on the page carries data-account-view; show exactly one. */
  function showView(name) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-account-view]'), function (el) {
      el.hidden = el.getAttribute('data-account-view') !== name;
    });
  }

  function hasAccountUi() {
    return !!$('[data-account-view]');
  }

  /* dashboard.html is the signed-in app on its own page; account.html is the
     sign-in gate and hands signed-in visitors straight to the dashboard. */
  function isDashboardPage() {
    return document.body.getAttribute('data-account-page') === 'dashboard';
  }

  /* The signed-in dashboard is a full page of panels; the rail switches between
     them. Tabs are wired before Clerk boots so the rail is never dead. */
  function showDashTab(name) {
    var tab = name || 'overview';
    state.dashTab = tab;

    Array.prototype.forEach.call(document.querySelectorAll('[data-dash-tab]'), function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('data-dash-tab') === tab ? 'true' : 'false');
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-dash-panel]'), function (panel) {
      panel.hidden = panel.getAttribute('data-dash-panel') !== tab;
    });

    /* The profile component is heavy, so it is only mounted when first opened. */
    if (tab === 'profile' && state.clerk && state.user) mountProfile(state.clerk, state.user);
  }

  function wireDashTabs() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-dash-tab]'), function (button) {
      if (button.getAttribute('data-wired') === 'true') return;

      button.setAttribute('data-wired', 'true');
      button.addEventListener('click', function () {
        showDashTab(button.getAttribute('data-dash-tab'));
      });
    });
  }

  /* pk_test_<base64 of the frontend API host plus "$"> — decode it, then make
     sure what came back is a plain hostname before it reaches a script URL. */
  function frontendApiFromKey(key) {
    var parts = key.split('_');
    if (parts.length < 3) return null;

    var encoded = parts.slice(2).join('_').replace(/-/g, '+').replace(/_/g, '/');
    while (encoded.length % 4) encoded += '=';

    var decoded;
    try {
      decoded = window.atob(encoded);
    } catch (error) {
      return null;
    }

    decoded = decoded.replace(/=+$/, '').replace(/\$$/, '');
    if (!/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(decoded)) return null;
    if (decoded.indexOf('.') === -1) return null;
    return decoded;
  }

  function loadScript(src, attributes) {
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.crossOrigin = 'anonymous';

      Object.keys(attributes || {}).forEach(function (name) {
        script.setAttribute(name, attributes[name]);
      });

      script.addEventListener('load', function () { resolve(); });
      script.addEventListener('error', function () {
        reject(new Error('Could not load ' + src + '. Check the publishable key and your connection.'));
      });

      document.head.appendChild(script);
    });
  }

  /* ---------- Presentation ---------- */

  function appearance() {
    return {
      variables: {
        colorPrimary: '#2563eb',
        colorText: '#0b1b3a',
        colorTextSecondary: '#52627d',
        colorBackground: '#ffffff',
        colorInputBackground: '#f4f8ff',
        colorInputText: '#0b1b3a',
        colorNeutral: '#0b1b3a',
        borderRadius: '14px',
        fontFamily: "'Figtree', 'Roboto', system-ui, -apple-system, 'Segoe UI', sans-serif",
        fontSize: '0.95rem'
      },
      elements: {
        rootBox: { width: '100%' },
        card: {
          background: 'transparent',
          boxShadow: 'none',
          border: '0',
          padding: '0',
          width: '100%'
        },
        headerTitle: { fontWeight: '600', letterSpacing: '-0.02em' },
        headerSubtitle: { color: '#52627d' },
        formButtonPrimary: {
          borderRadius: '999px',
          fontWeight: '500',
          textTransform: 'none',
          boxShadow: '0 10px 22px -14px rgba(37, 99, 235, 0.9)'
        },
        footerActionLink: { color: '#1d4ed8', fontWeight: '600' }
      }
    };
  }

  function displayName(user) {
    if (user.fullName) return user.fullName;
    if (user.username) return user.username;
    return 'KibaOS account';
  }

  function greetingName(user) {
    var name = (user.fullName || user.username || '').trim();
    if (name) return name.split(/\s+/)[0];

    var address = primaryEmail(user);
    if (address.indexOf('@') > 0) return address.split('@')[0];
    return 'there';
  }

  function primaryEmail(user) {
    var address = user.primaryEmailAddress;
    if (address && address.emailAddress) return address.emailAddress;
    if (user.emailAddresses && user.emailAddresses.length) return user.emailAddresses[0].emailAddress;
    return 'No email address on file';
  }

  function formatDate(value) {
    if (!value) return '—';
    var date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) return '—';
    try {
      return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    } catch (error) {
      return date.toISOString().slice(0, 10);
    }
  }

  function describeMethods(user) {
    var labels = [];

    if (user.passwordEnabled) labels.push('password');
    if (Array.isArray(user.passkeys) && user.passkeys.length) labels.push('passkey');

    (user.externalAccounts || []).forEach(function (account) {
      var provider = (account.provider || '').replace(/^oauth_/, '');
      if (provider) labels.push(provider);
    });

    if (!labels.length) return '—';
    return labels.length + ' (' + labels.join(', ') + ')';
  }

  function renderAvatar(user) {
    var node = $('[data-account-avatar]');
    if (!node) return;

    node.textContent = '';

    if (user.imageUrl) {
      var image = document.createElement('img');
      image.src = user.imageUrl;
      image.alt = '';
      image.width = 64;
      image.height = 64;
      image.loading = 'lazy';
      node.appendChild(image);
      return;
    }

    var source = user.fullName || user.username || primaryEmail(user);
    var letters = source.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(function (part) {
      return part.charAt(0).toUpperCase();
    }).join('');

    node.textContent = letters || 'K';
  }

  /* ---------- Mounts ---------- */

  function mountSignIn(clerk) {
    var node = $('[data-account-signin]');
    if (!node || state.signInMounted) return;

    clerk.mountSignIn(node, {
      appearance: appearance(),
      signInFallbackRedirectUrl: DASHBOARD_URL,
      signUpFallbackRedirectUrl: DASHBOARD_URL
    });

    state.signInMounted = true;
  }

  function mountProfile(clerk, user) {
    var node = $('[data-account-profile]');
    if (!node) return;

    if (state.profileMounted && state.profileUserId !== user.id) {
      try {
        clerk.unmountUserProfile(node);
      } catch (error) {
        /* Nothing to clean up. */
      }
      node.textContent = '';
      state.profileMounted = false;
    }

    if (state.profileMounted) return;

    clerk.mountUserProfile(node, { appearance: appearance() });
    state.profileMounted = true;
    state.profileUserId = user.id;
  }

  function unmountProfile(clerk) {
    var node = $('[data-account-profile]');
    if (!state.profileMounted || !node) return;

    try {
      clerk.unmountUserProfile(node);
    } catch (error) {
      /* Nothing to clean up. */
    }

    node.textContent = '';
    state.profileMounted = false;
    state.profileUserId = null;
  }

  function renderDashboard(clerk, user) {
    state.user = user;

    setText('[data-account-greeting]', greetingName(user));
    setText('[data-account-name]', displayName(user));
    setText('[data-account-email]', primaryEmail(user));
    setText('[data-account-fact="id"]', user.id || '—');
    setText('[data-account-fact="joined"]', formatDate(user.createdAt));
    setText('[data-account-fact="lastSignIn"]', formatDate(user.lastSignInAt));
    setText('[data-account-fact="methods"]', describeMethods(user));
    setText('[data-account-fact="emails"]', String((user.emailAddresses || []).length));

    renderAvatar(user);
    wireDashTabs();
    showDashTab(state.dashTab || 'overview');
    showView('dash');
  }

  function render(clerk) {
    var user = clerk.user;

    if (user) {
      if (!isDashboardPage()) {
        /* Signed in on the gate page: hand over to the dashboard page once. */
        if (!state.redirecting) {
          state.redirecting = true;
          window.location.replace(DASHBOARD_URL);
        }
        return;
      }

      renderDashboard(clerk, user);
      return;
    }

    state.user = null;
    state.dashTab = '';
    unmountProfile(clerk);

    if (isDashboardPage()) {
      showView('signedout');
      return;
    }

    mountSignIn(clerk);
    showView('gate');
  }

  /* ---------- Actions ---------- */

  function inlineError(message) {
    var node = $('[data-account-inline-error]');
    if (!node) return;
    node.textContent = message || '';
    node.hidden = !message;
  }

  function wireSignOut(clerk) {
    var button = $('[data-account-signout]');
    if (!button || button.getAttribute('data-wired') === 'true') return;

    button.setAttribute('data-wired', 'true');
    button.addEventListener('click', function () {
      inlineError('');
      button.disabled = true;
      clerk.signOut().then(function () {
        button.disabled = false;
      }).catch(function (error) {
        button.disabled = false;
        if (window.console && console.error) console.error('[KibaOS Account]', error);
        inlineError('Could not sign you out. Please try again.');
      });
    });
  }

  function failBoot(error) {
    if (window.console && console.error) console.error('[KibaOS Account]', error);

    var message = error && error.message ? error.message : '';
    setText('[data-account-error-message]', message || 'Sign-in could not be loaded.');
    showView('error');
  }

  /* ---------- Boot ---------- */

  function bootClerk(domain) {
    return loadScript('https://' + domain + UI_BUNDLE)
      .then(function () {
        return loadScript('https://' + domain + JS_BUNDLE, {
          'data-clerk-publishable-key': publishableKey
        });
      })
      .then(function () {
        var clerk = window.Clerk;
        if (!clerk) throw new Error('Clerk did not finish loading.');

        if (clerk.loaded) return clerk;

        return clerk.load({
          ui: { ClerkUI: window.__internal_ClerkUICtor },
          signInFallbackRedirectUrl: DASHBOARD_URL,
          signUpFallbackRedirectUrl: DASHBOARD_URL
        }).then(function () {
          return clerk;
        });
      });
  }

  function start() {
    if (!hasAccountUi()) return;

    showView('loading');
    wireDashTabs();

    if (!publishableKey) {
      showView('setup');
      return;
    }

    var domain = frontendApiFromKey(publishableKey);
    if (!domain) {
      failBoot(new Error('That publishable key could not be read. It should look like pk_test_… or pk_live_….'));
      return;
    }

    bootClerk(domain).then(function (clerk) {
      state.clerk = clerk;
      wireSignOut(clerk);
      render(clerk);
      clerk.addListener(function () {
        render(clerk);
      });
    }).catch(failBoot);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
