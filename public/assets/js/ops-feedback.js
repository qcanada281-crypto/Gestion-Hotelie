(() => {
  'use strict';
  const feedback = document.createElement('div');
  feedback.setAttribute('role', 'status');
  feedback.hidden = true;
  document.querySelector('#message, #statusBanner').before(feedback);
  const label = (fr, ar) => document.documentElement.lang === 'ar' ? ar : fr;
  const translations = new Map([
    ['Module conformité indisponible', 'وحدة المطابقة غير متاحة'],
    ['Rapports indisponibles', 'التقارير غير متاحة'],
    ['Module stock indisponible', 'وحدة المخزون غير متاحة'],
    ['Compteurs indisponibles', 'العدادات غير متاحة'],
    ['Données indisponibles.', 'البيانات غير متاحة.'],
    ['Échec de la connexion.', 'تعذر الاتصال.']
  ]);

  function refresh() {
    const retry = feedback.querySelector('button');
    if (!retry) return;
    const message = feedback.querySelector('span');
    const original = message.dataset.original;
    message.textContent = label(original, translations.get(original) || original);
    retry.textContent = label('Réessayer', 'إعادة المحاولة');
  }

  async function load(task) {
    feedback.className = 'ops-loading';
    feedback.textContent = label('Chargement…', 'جارٍ التحميل…');
    feedback.hidden = false;
    try {
      await task();
      feedback.hidden = true;
      feedback.replaceChildren();
    } catch (error) {
      const message = document.createElement('span');
      message.dataset.original = error instanceof TypeError ? 'Échec de la connexion.'
        : error instanceof SyntaxError || !error.message ? 'Données indisponibles.' : error.message;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.onclick = () => load(task);
      feedback.className = 'ops-error';
      feedback.replaceChildren(message, retry);
      refresh();
    }
  }

  document.addEventListener('click', event => {
    const action = event.target.closest('[data-trigger]');
    if (action) document.getElementById(action.dataset.trigger)?.click();
    if (event.target.closest('#langButton')) refresh();
  });
  window.MiaOps = { load };
})();
