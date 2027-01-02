(() => {
  'use strict';
  let toast;
  let hideTimer;
  let permissionBtn;

  function playAlertTone() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      [660, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.24);
      });
      setTimeout(() => { try { ctx.close(); } catch (_) {} }, 600);
    } catch (_) { /* Autoplay may be blocked before user interaction. */ }
  }

  function showBrowserNotification(title, body, targetUrl) {
    try {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const n = new Notification(title, {
        body,
        icon: 'assets/mia-premium-192.png',
        badge: 'assets/mia-premium-192.png',
        tag: 'mia-urgent-alert',
        renotify: true,
      });
      n.onclick = () => {
        try { window.focus(); } catch (_) {}
        location.assign(targetUrl);
        n.close();
      };
    } catch (_) { /* Ignore unsupported notification contexts. */ }
  }

  function ensurePermissionButton() {
    try {
      if (typeof Notification === 'undefined' || Notification.permission !== 'default' || permissionBtn) return;
      const actions = document.querySelector('.topbar-actions');
      if (!actions) return;
      permissionBtn = document.createElement('button');
      permissionBtn.type = 'button';
      permissionBtn.className = 'icon-button';
      permissionBtn.title = document.documentElement.lang === 'ar' ? 'تفعيل الإشعارات الفورية' : 'Activer les notifications';
      permissionBtn.setAttribute('aria-label', permissionBtn.title);
      permissionBtn.textContent = '🔔';
      permissionBtn.addEventListener('click', async () => {
        try {
          const result = await Notification.requestPermission();
          if (result !== 'default') permissionBtn.remove();
        } catch (_) {}
      });
      actions.prepend(permissionBtn);
    } catch (_) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensurePermissionButton);
  else ensurePermissionButton();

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
    const titleText = ar ? 'بلاغ عاجل جديد' : 'Nouveau signalement urgent';
    heading.textContent = titleText;
    const request = requests[0];
    const bodyText = requests.length === 1
      ? `${ar ? 'الغرفة' : 'Chambre'} ${request.room_number} · ${request.incident_type}`
      : (ar ? `${requests.length} بلاغات جديدة` : `${requests.length} nouveaux signalements`);
    detail.textContent = bodyText;
    const targetUrl = requests.length === 1 ? `dashboard.html?guest_request=${encodeURIComponent(request.id)}` : 'dashboard.html';
    link.href = targetUrl;
    toast.hidden = false;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { toast.hidden = true; }, 10000);
    playAlertTone();
    showBrowserNotification(titleText, bodyText, targetUrl);
  };
})();
