(() => {
  'use strict';
  const badge = document.querySelector('#pendingAssignments');
  const manual = typeof location !== 'undefined' && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (!badge) return;
  async function refresh() {
    try {
      const response = await fetch(manual ? 'api/mia_guest_assignment.php?resource=messages' : 'api/mia_incident_chat.php', { cache: 'no-store' });
      if (!response.ok) return;
      const result = await response.json();
      const count = (result.data?.conversations || []).filter(item => !item.acknowledged_at).length;
      badge.hidden = !count;
      const label = count === 1 ? 'mission' : 'missions';
      badge.textContent = count ? `(${count} ${label})` : '';
      badge.setAttribute('aria-label', `${count} ${label} en attente de confirmation`);
    } catch (_) { /* Keep the last value and retry. */ }
  }
  void refresh();
  if (!manual) setInterval(refresh, 30000);
})();
