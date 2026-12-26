(() => {
  'use strict';
  if (sessionStorage.getItem('miaSplashShown') === '1') return;
  sessionStorage.setItem('miaSplashShown', '1');

  const splash = document.createElement('div');
  splash.className = 'mia-splash';
  splash.setAttribute('aria-hidden', 'true');
  splash.innerHTML = `
    <div class="mia-splash-inner">
      <div class="mia-splash-badge">
        <svg class="mia-splash-svg" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
          <path class="mia-splash-path" d="M103 113 256 232 409 113v287h-80V253l-73 49-73-49v147h-80z"/>
          <path class="mia-splash-block" d="M219 310h74v90h-74z"/>
        </svg>
      </div>
      <div class="mia-splash-brand">
        <strong>MIA HOTELS</strong>
        <small>Service Technique</small>
      </div>
    </div>
  `;

  const mount = () => {
    document.body.prepend(splash);
    const hide = () => {
      splash.classList.add('is-done');
      setTimeout(() => splash.remove(), 480);
    };
    splash.addEventListener('click', hide);
    setTimeout(hide, 1750);
  };

  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);
})();
