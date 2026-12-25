(() => {
  'use strict';

  let button;
  let help;

  const copy = {
    fr: {
      ios: 'Sur iPhone ou iPad : ouvrez cette page dans Safari, touchez Partager, puis « Sur l’écran d’accueil » et Ajouter.',
      android: 'Sur Android : ouvrez cette page dans Chrome, touchez le menu ⋮, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».',
      other: 'Ouvrez le menu de votre navigateur et cherchez « Installer l’application » ou « Ajouter à l’écran d’accueil ». La disponibilité dépend du navigateur.',
      secure: 'Pour installer sur votre téléphone, ouvrez l’adresse sécurisée HTTPS de MIA HOTELS dans votre navigateur.',
      opening: 'Ouverture de la fenêtre d’installation… Si rien ne s’affiche, utilisez le menu ⋮ de Chrome puis « Installer l’application ».',
      pending: 'Installation demandée. Suivez les instructions de votre téléphone.',
      dismissed: 'Installation annulée. Vous pouvez réessayer depuis le menu de votre navigateur.'
    },
    ar: {
      ios: 'على iPhone أو iPad: افتح هذه الصفحة في Safari، اضغط على المشاركة، ثم «إضافة إلى الشاشة الرئيسية» وأضف التطبيق.',
      android: 'على Android: افتح هذه الصفحة في Chrome، اضغط على القائمة ⋮، ثم «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».',
      other: 'افتح قائمة المتصفح وابحث عن «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». يختلف توفر هذه الخاصية حسب المتصفح.',
      secure: 'لتثبيت التطبيق على هاتفك، افتح رابط MIA HOTELS الآمن الذي يبدأ بـ HTTPS في المتصفح.',
      opening: 'جارٍ فتح نافذة التثبيت… إذا لم تظهر، افتح قائمة Chrome ⋮ ثم اختر «تثبيت التطبيق».',
      pending: 'تم طلب التثبيت. اتبع التعليمات على هاتفك.',
      dismissed: 'تم إلغاء التثبيت. يمكنك المحاولة مجدداً من قائمة المتصفح.'
    }
  };
  const ua = navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const standalone = () => navigator.standalone === true ||
    (typeof window.matchMedia === 'function' && ['standalone','fullscreen','minimal-ui'].some(mode => window.matchMedia(`(display-mode: ${mode})`).matches));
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
  });
  window.addEventListener('appinstalled', hideInstall);

  function renderHelp() {
    if (!helpKey) { help.hidden = true; button.setAttribute('aria-expanded', 'false'); return; }
    const language = document.documentElement.lang === 'ar' ? 'ar' : 'fr';
    help.textContent = copy[language][helpKey];
    help.hidden = false;
    button.setAttribute('aria-expanded', 'true');
  }
  function showHelp(key) { helpKey = key; renderHelp(); }
  function hideInstall() {
    installed = true;
    deferredPrompt = null;
    helpKey = '';
    if (button && help) {
      renderHelp();
      button.hidden = true;
    }
  }
  function manualInstructions() {
    return window.isSecureContext === false ? 'secure' : ios ? 'ios' : android ? 'android' : 'other';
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
      if (window.isSecureContext === false || ios || !deferredPrompt) {
        showHelp(manualInstructions());
        return;
      }
      const prompt = deferredPrompt;
      deferredPrompt = null;
      busy = true;
      button.disabled = true;
      showHelp('opening');
      try {
        const result = await prompt.prompt();
        const choice = result || await prompt.userChoice;
        if (!installed) showHelp(choice?.outcome === 'accepted' ? 'pending' : 'dismissed');
      } catch (_) {
        if (!installed) showHelp(manualInstructions());
      } finally {
        busy = false;
        button.disabled = false;
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once: true });
  else initialize();
})();
