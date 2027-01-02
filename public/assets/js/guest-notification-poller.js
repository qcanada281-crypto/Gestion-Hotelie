(() => {
  'use strict';

  // Serialize refreshes and immediately repeat if a change was requested in flight.
  window.createGuestNotificationPoller = function (load) {
    let running = null;
    let queued = false;
    async function refresh() {
      if (running) { queued = true; return running; }
      running = (async () => {
        do {
          queued = false;
          try { await load(); } catch (error) { console.error('Guest notification refresh failed', error); }
        } while (queued);
      })();
      try { await running; } finally { running = null; }
    }
    setInterval(refresh, 3000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
    window.addEventListener('online', refresh);
    return refresh;
  };
})();
