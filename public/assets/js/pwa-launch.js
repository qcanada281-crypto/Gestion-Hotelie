(() => {
  'use strict';

  const matches = query => typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  const installed = navigator.standalone === true ||
    ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some(mode => matches(`(display-mode: ${mode})`)) ||
    navigator.windowControlsOverlay?.visible === true;
  if (!installed || matches('(prefers-reduced-motion: reduce)')) return;

  // Skip subsequent navigations in this app tab; never hide content if storage is unavailable.
  const sessionKey = 'mia-launch-shown-v1';
  try {
    if (sessionStorage.getItem(sessionKey)) return;
    sessionStorage.setItem(sessionKey, '1');
  } catch (_) { return; }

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
  window.setTimeout(() => launch.classList.add('is-exiting'), 1120);
  window.setTimeout(() => launch.remove(), 1400);
})();
