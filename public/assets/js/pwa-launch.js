(() => {
  'use strict';

  const matches = query => typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  const installed = navigator.standalone === true ||
    ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some(mode => matches(`(display-mode: ${mode})`)) ||
    navigator.windowControlsOverlay?.visible === true;
  if (!installed || matches('(prefers-reduced-motion: reduce)')) return;

  // A restored Android app may keep sessionStorage across launches. Remember
  // internal navigation, but also replay when a direct entry or resume occurs.
  const sessionKey = 'mia-launch-shown-v1';
  let shownInSession = false;
  try {
    shownInSession = sessionStorage.getItem(sessionKey) === '1';
  } catch (_) { /* Storage is optional and must not block startup. */ }

  let fromSameSite = false;
  try { fromSameSite = Boolean(document.referrer) && new URL(document.referrer).origin === window.location.origin; }
  catch (_) { /* Missing or invalid referrers are treated as direct launches. */ }

  let active = false;
  let queued = false;
  let hiddenAt = null;
  let filePickerPending = false;
  let skipNextResume = false;
  let pendingInitial = !shownInSession || !fromSameSite;
  const afterPaint = callback => {
    const frame = typeof window.requestAnimationFrame === 'function'
      ? fn => window.requestAnimationFrame(fn)
      : fn => window.setTimeout(fn, 16);
    frame(() => frame(callback));
  };

  function showLaunch() {
    if (active || queued || document.hidden || matches('(prefers-reduced-motion: reduce)')) return;
    queued = true;
    afterPaint(() => {
      queued = false;
      if (active || document.hidden || matches('(prefers-reduced-motion: reduce)')) return;
      active = true;
      pendingInitial = false;
      try { sessionStorage.setItem(sessionKey, '1'); } catch (_) { /* Continue without persistence. */ }
      const launch = document.createElement('div');
      launch.className = 'mia-launch';
      launch.setAttribute('aria-hidden', 'true');
      launch.innerHTML = `<div class="mia-launch-mark"><svg viewBox="0 0 512 512" aria-hidden="true" focusable="false">
    <defs><clipPath id="mia-launch-shape"><path d="M103 113 256 232 409 113v287h-80V253l-73 49-73-49v147h-80z"/><path d="M219 310h74v90h-74z"/></clipPath>
      <linearGradient id="mia-launch-light"><stop stop-color="#ddb65f" stop-opacity="0"/><stop offset=".5" stop-color="#fff1bb" stop-opacity=".82"/><stop offset="1" stop-color="#ddb65f" stop-opacity="0"/></linearGradient></defs>
    <g fill="#ddb65f"><path d="M103 113 256 232 409 113v287h-80V253l-73 49-73-49v147h-80z"/><path d="M219 310h74v90h-74z"/></g>
    <g clip-path="url(#mia-launch-shape)"><rect class="mia-launch-sweep" x="-170" y="90" width="170" height="340" fill="url(#mia-launch-light)"/></g>
  </svg></div>`;
      document.body.appendChild(launch);
      window.setTimeout(() => launch.classList.add('is-exiting'), 1420);
      window.setTimeout(() => { launch.remove(); active = false; }, 1700);
    });
  }

  if (pendingInitial && !document.hidden) showLaunch();
  // Choosing an incident photo can temporarily background Android without
  // being an app relaunch; do not interrupt the user when the picker closes.
  document.addEventListener('click', event => {
    const target = event.target;
    if (target?.tagName === 'INPUT' && target.type?.toLowerCase() === 'file') {
      filePickerPending = true;
      window.setTimeout(() => { if (!document.hidden) filePickerPending = false; }, 1500);
    }
  }, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      skipNextResume = filePickerPending;
      filePickerPending = false;
      return;
    }
    const resumed = !skipNextResume && hiddenAt !== null && Date.now() - hiddenAt >= 3000;
    hiddenAt = null;
    skipNextResume = false;
    if (pendingInitial || resumed) showLaunch();
  });
})();
