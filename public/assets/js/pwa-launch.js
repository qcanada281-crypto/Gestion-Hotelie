(() => {
  'use strict';

  // The native Android/iOS splash is controlled by the operating system.
  // This short, optional animation is displayed by the page after it loads.
  const mediaMatches = query => typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  const installed = navigator.standalone === true ||
    ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some(mode => mediaMatches(`(display-mode: ${mode})`)) ||
    navigator.windowControlsOverlay?.visible === true;
  const path = window.location.pathname.toLowerCase();
  const isEntryPage = path === '/' || path.endsWith('/landing.html') || path.endsWith('/index.html') || path.endsWith('/public/') || path.endsWith('/public');
  const navType = typeof performance !== 'undefined' && performance.getEntriesByType ? performance.getEntriesByType('navigation')?.[0]?.type : '';
  const isReload = navType === 'reload';
  const reducedMotion = () => mediaMatches('(prefers-reduced-motion: reduce)');
  if ((!installed && !isEntryPage) || reducedMotion()) return;

  const sessionKey = 'mia-launch-shown-v2';
  let seenInSession = false;
  try { seenInSession = sessionStorage.getItem(sessionKey) === '1'; } catch (_) { /* Optional storage. */ }
  let internalNavigation = false;
  try { internalNavigation = Boolean(document.referrer) && new URL(document.referrer).origin === window.location.origin; } catch (_) { /* Direct entry. */ }

  let pending = isEntryPage || isReload || !seenInSession || !internalNavigation;
  let active = false;
  let hiddenAt = null;
  let filePickerOpening = false;
  let skipResume = false;

  function showLaunch() {
    if (active || document.hidden || reducedMotion() || !document.body) return;
    active = true;

    const screen = document.createElement('div');
    screen.className = 'mia-launch';
    screen.setAttribute('aria-hidden', 'true');
    screen.innerHTML = `<div class="mia-launch-mark"><svg viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="mia-launch-shape"><path d="M103 113 256 232 409 113v287h-80V253l-73 49-73-49v147h-80z"/><path d="M219 310h74v90h-74z"/></clipPath>
        <linearGradient id="mia-launch-light" x1="0" x2="1" y1="0" y2="0"><stop stop-color="#bc8b38" stop-opacity="0"/><stop offset=".22" stop-color="#a97223" stop-opacity=".42"/><stop offset=".52" stop-color="#fff6d0" stop-opacity=".98"/><stop offset=".78" stop-color="#ffdc86" stop-opacity=".65"/><stop offset="1" stop-color="#ddb65f" stop-opacity="0"/></linearGradient>
      </defs>
      <g fill="#ddb65f"><path d="M103 113 256 232 409 113v287h-80V253l-73 49-73-49v147h-80z"/><path d="M219 310h74v90h-74z"/></g>
      <g clip-path="url(#mia-launch-shape)"><path class="mia-launch-wave" d="M-300 95 Q-140 40 -55 95 L-120 420 Q-235 370 -360 420Z" fill="url(#mia-launch-light)"/></g>
    </svg></div>`;
    document.body.appendChild(screen);

    // If the stylesheet did not load, remove the decoration immediately.
    if (typeof window.getComputedStyle === 'function' && window.getComputedStyle(screen).position !== 'fixed') {
      screen.remove(); active = false; pending = false; return;
    }
    const frame = typeof window.requestAnimationFrame === 'function'
      ? callback => window.requestAnimationFrame(callback)
      : callback => window.setTimeout(callback, 16);
    // Two rendered frames put the mark on screen before the wave and its
    // lifetime start; a native splash may otherwise hide the entire effect.
    frame(() => frame(() => {
      if (document.hidden || reducedMotion()) {
        screen.remove(); active = false; pending = !reducedMotion(); return;
      }
      pending = false;
      try { sessionStorage.setItem(sessionKey, '1'); } catch (_) { /* Animation works without storage. */ }
      screen.classList.add('is-animating');
      window.setTimeout(() => screen.classList.add('is-exiting'), 2100);
      window.setTimeout(() => { screen.remove(); active = false; }, 2450);
    }));
  }

  if (pending) showLaunch();
  document.addEventListener('click', event => {
    const input = event.target;
    if (input?.tagName === 'INPUT' && input.type?.toLowerCase() === 'file') {
      filePickerOpening = true;
      window.setTimeout(() => { if (!document.hidden) filePickerOpening = false; }, 1500);
    }
  }, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      skipResume = filePickerOpening;
      filePickerOpening = false;
      return;
    }
    const reopened = !skipResume && hiddenAt !== null && Date.now() - hiddenAt >= 3000;
    hiddenAt = null;
    skipResume = false;
    if (pending || reopened) showLaunch();
  });
})();
