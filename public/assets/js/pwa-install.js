(() => {
  'use strict';

  let button;
  let help;

  const copy = {
    fr: {
      ios: 'Safari → Partager → Sur l’écran d’accueil → Ajouter.',
      iosOtherBrowser: 'Sur iPhone / iPad : ouvrez cette page dans Safari, puis touchez Partager (↑) → « Sur l’écran d’accueil » → « Ajouter ».',
      android: 'Chrome → ⋮ → Ajouter à l’écran d’accueil → Installer.',
      embedded: 'Ouvrez ce lien dans Chrome, puis touchez « Installer l’application ».',
      other: 'Dans Chrome ou Edge, cliquez sur l’icône d’installation dans la barre d’adresse.',
      ready: 'Installation disponible. Touchez à nouveau « Installer l’application ».',
      secure: 'Pour installer sur votre téléphone, ouvrez l’adresse sécurisée HTTPS de MIA HOTELS dans votre navigateur.',
      opening: 'Confirmez l’installation dans la fenêtre du navigateur.',
      pending: 'Installation demandée. Suivez les indications de votre appareil.',
      dismissed: 'Installation annulée. Vous pouvez réessayer depuis le menu de votre navigateur.'
    },
    ar: {
      ios: 'في Safari اختر مشاركة، ثم «إضافة إلى الشاشة الرئيسية»، ثم «إضافة».',
      iosOtherBrowser: 'على iPhone / iPad: افتح هذه الصفحة في متصفح Safari أولاً، ثم اضغط على المشاركة (↑) ← «إضافة إلى الشاشة الرئيسية» ← «إضافة».',
      android: 'في Chrome افتح ⋮، ثم «إضافة إلى الشاشة الرئيسية»، ثم «تثبيت».',
      embedded: 'افتح الرابط في Chrome ثم اضغط على «تثبيت التطبيق».',
      other: 'في Chrome أو Edge اضغط على أيقونة التثبيت في شريط العنوان.',
      ready: 'التثبيت متاح الآن. اضغط مجدداً على «تثبيت التطبيق».',
      secure: 'لتثبيت التطبيق على هاتفك، افتح رابط MIA HOTELS الآمن الذي يبدأ بـ HTTPS في المتصفح.',
      opening: 'أكّد التثبيت في نافذة المتصفح.',
      pending: 'تم طلب التثبيت. اتبع التعليمات على جهازك.',
      dismissed: 'تم إلغاء التثبيت. يمكنك المحاولة مجدداً من قائمة المتصفح.'
    }
  };
  const ua = navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const iosNonSafari = ios && (/CriOS|FxiOS|EdgiOS|OPiOS|FBAN|FBAV|Instagram|WhatsApp/i.test(ua) || !/Safari/i.test(ua));
  const android = /Android/i.test(ua);
  const standalone = () => navigator.standalone === true ||
    navigator.windowControlsOverlay?.visible === true ||
    (typeof window.matchMedia === 'function' && ['standalone','fullscreen','minimal-ui','window-controls-overlay'].some(mode => window.matchMedia(`(display-mode: ${mode})`).matches));
  let deferredPrompt = null;
  let helpKey = '';
  let installed = standalone();
  let busy = false;

  // Listen as early as possible: Chrome can offer installation while the page is loading.
  window.addEventListener('beforeinstallprompt', event => {
    if (installed) return;
    event.preventDefault();
    deferredPrompt = event;
    if (button) button.hidden = false;
    if (helpKey && !busy) showHelp('ready');
  });
  window.addEventListener('appinstalled', hideInstall);

  function renderHelp() {
    if (!helpKey) { help.hidden = true; button.setAttribute('aria-expanded', 'false'); return; }
    const language = document.documentElement.lang === 'ar' ? 'ar' : 'fr';
    help.textContent = copy[language][helpKey];
    help.hidden = false;
    button.setAttribute('aria-expanded', 'true');
  }
  function showHelp(key) {
    if (key === 'ios' || key === 'iosOtherBrowser') {
      const guide = document.querySelector('#iosInstall');
      if (typeof guide?.showModal === 'function') {
        document.querySelector('#iosOpenSafari').hidden = !iosNonSafari;
        if (!guide.open) guide.showModal();
        return;
      }
    }
    helpKey = key;
    renderHelp();
    help.scrollIntoView?.({ block: 'nearest' });
  }
  function hideInstall() {
    installed = true;
    if (ios) document.querySelector('#iosInstall')?.close?.();
    deferredPrompt = null;
    helpKey = '';
    if (button && help) {
      renderHelp();
      button.hidden = true;
    }
  }
  function manualInstructions() {
    if (window.isSecureContext === false) return 'secure';
    if (ios) return iosNonSafari ? 'iosOtherBrowser' : 'ios';
    if (android && /; wv\)|WhatsApp|FBAN|FBAV|Instagram/i.test(ua)) return 'embedded';
    return android ? 'android' : 'other';
  }

  function initialize() {
    button = document.querySelector('#installAppButton');
    help = document.querySelector('#installAppHelp');
    if (!button || !help) return;
    installed = installed || standalone();
    button.hidden = installed;
    button.setAttribute('aria-controls', 'installAppHelp');
    button.setAttribute('aria-expanded', 'false');
    document.querySelectorAll('[data-lang]').forEach(element => element.addEventListener('click', () => setTimeout(renderHelp, 0)));

    button.addEventListener('click', async () => {
      if (busy || installed) return;
      if (window.isSecureContext === false || (!deferredPrompt && typeof navigator.install !== 'function')) {
        showHelp(manualInstructions());
        return;
      }
      const prompt = deferredPrompt;
      deferredPrompt = null;
      busy = true;
      button.disabled = true;
      showHelp('opening');
      try {
        // Both APIs need a live user gesture. Do not await registration or network requests first.
        if (prompt) {
          const result = await prompt.prompt();
          const choice = result?.outcome ? result : await prompt.userChoice;
          if (!installed) showHelp(choice?.outcome === 'accepted' ? 'pending' : 'dismissed');
        } else {
          await navigator.install();
          hideInstall();
        }
      } catch (error) {
        if (!installed) showHelp(error?.name === 'AbortError' ? 'dismissed' : manualInstructions());
      } finally {
        busy = false;
        button.disabled = false;
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once: true });
  else initialize();
})();
