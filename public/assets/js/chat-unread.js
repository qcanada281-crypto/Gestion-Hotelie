(() => {
  'use strict';

  let viewerId = 0;
  let lastSeenId = null;
  let stopped = false;
  let running = false;
  let timer;
  let hideTimer;
  const manual = typeof location !== 'undefined' && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

  const arabic = () => document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';
  const text = (fr, ar) => arabic() ? ar : fr;
  const target = () => document.querySelector('#messagesLink, #employeeMessagesLink');

  function setBadge(count) {
    const link = target();
    if (!link) return;
    let badge = link.querySelector('.chat-unread-badge');
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'chat-unread-badge';
      badge.setAttribute('aria-live', 'polite');
      const container = link.id === 'employeeMessagesLink' ? (link.querySelector('span:nth-child(2)') || link) : link;
      container.append(badge);
    }
    badge.hidden = count < 1;
    const label = count > 99 ? '99+' : String(count);
    if (badge.textContent !== label) badge.textContent = label;
    const pending = link.querySelector('#pendingAssignments');
    const pendingLabel = pending && !pending.hidden ? `, ${pending.getAttribute('aria-label') || pending.textContent}` : '';
    link.setAttribute('aria-label', `${count ? `${text('Messages non lus', 'رسائل غير مقروءة')}: ${count}` : text('Messages', 'الرسائل')}${pendingLabel}`);
  }

  function announce() {
    let notice = document.querySelector('#chatUnreadNotice');
    if (!notice) {
      notice = document.createElement('div');
      notice.id = 'chatUnreadNotice';
      notice.className = 'chat-unread-notice';
      notice.setAttribute('role', 'status');
      const link = document.createElement('a');
      link.href = 'messages.html';
      notice.append(link);
      document.body.append(notice);
    }
    notice.querySelector('a').textContent = text('Nouveau message · Ouvrir', 'رسالة جديدة · فتح المحادثات');
    notice.hidden = false;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { notice.hidden = true; }, 8000);
  }

  async function refresh() {
    if (stopped || running || !target()) return;
    running = true;
    try {
      if (!viewerId) {
        const response = await fetch('api/mia_auth.php?action=session', { cache: 'no-store' });
        if (!response.ok) return;
        const session = await response.json();
        viewerId = Number(session.user?.id) || 0;
        if (!viewerId) return;
      }
      const response = await fetch(manual ? 'api/mia_guest_assignment.php?resource=messages&summary=1' : 'api/mia_incident_chat.php?summary=1', {
        cache: 'no-store', headers: { 'X-MIA-Expected-User': String(viewerId) }
      });
      if (response.status === 401 || response.status === 409) {
        stopped = true;
        setBadge(0);
        return;
      }
      if (!response.ok) return;
      const result = await response.json();
      if (Number(result.data?.user_id) !== viewerId) { stopped = true; setBadge(0); return; }
      const count = Math.max(0, Number(result.data.unread_count) || 0);
      const latestId = Math.max(0, Number(result.data.latest_unread_id) || 0);
      if (lastSeenId !== null && latestId > lastSeenId) announce();
      lastSeenId = Math.max(lastSeenId || 0, latestId);
      setBadge(count);
    } catch (_) {
      // Keep the last indicator and retry on the next poll.
    } finally { running = false; }
  }

  window.addEventListener('storage', event => {
    if (event.key === 'mia-session-revision') { stopped = true; setBadge(0); }
  });
  if (!manual) document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
  const observer = new MutationObserver(() => {
    if (target()) { observer.disconnect(); void refresh(); }
  });
  if (!target()) observer.observe(document.body, { childList: true, subtree: true });
  else void refresh();
  if (!manual) timer = setInterval(refresh, 10000);
  window.addEventListener('pagehide', event => { if (!event.persisted) { clearInterval(timer); observer.disconnect(); } });
})();
