(() => {
  'use strict';
  let toast;
  let hideTimer;

  window.showGuestNotificationToast = function (requests, language) {
    if (!requests.length) return;
    const ar = language === 'ar';
    if (!toast) {
      toast = document.createElement('aside');
      toast.className = 'guest-live-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'guest-live-toast-close';
      close.textContent = '×';
      close.addEventListener('click', () => { toast.hidden = true; });
      const link = document.createElement('a');
      const heading = document.createElement('strong');
      const detail = document.createElement('span');
      link.append(heading, detail);
      toast.append(close, link);
      document.body.append(toast);
    }
    const close = toast.querySelector('button');
    const link = toast.querySelector('a');
    const heading = toast.querySelector('strong');
    const detail = toast.querySelector('span');
    close.setAttribute('aria-label', ar ? 'إغلاق' : 'Fermer');
    heading.textContent = ar ? 'بلاغ جديد من عميل' : 'Nouveau signalement client';
    const request = requests[0];
    detail.textContent = requests.length === 1
      ? `${ar ? 'الغرفة' : 'Chambre'} ${request.room_number} · ${request.incident_type}`
      : (ar ? `${requests.length} بلاغات جديدة` : `${requests.length} nouveaux signalements`);
    link.href = requests.length === 1 ? `dashboard.html?guest_request=${encodeURIComponent(request.id)}` : 'dashboard.html';
    toast.hidden = false;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { toast.hidden = true; }, 10000);
  };
})();
