(() => {
  'use strict';
  const container = document.querySelector('.dashboard-content');
  if (!container) return;

  const panel = document.createElement('section');
  panel.className = 'incident-alerts';
  panel.setAttribute('aria-live', 'polite');
  panel.hidden = true;
  container.prepend(panel);
  let alerts = [];
  let unavailable = false;
  let busy = false;

  function render() {
    const ar = document.documentElement.lang === 'ar';
    panel.replaceChildren();
    panel.hidden = !alerts.length && !unavailable;
    if (panel.hidden) return;

    const title = document.createElement('strong');
    title.textContent = ar ? 'تدخلات في انتظار تأكيد التقني' : 'Interventions en attente de confirmation';
    panel.append(title);
    if (unavailable) {
      const error = document.createElement('p');
      error.className = 'incident-alerts-error';
      error.textContent = ar ? 'تعذر تحديث التنبيهات. تحقق من الاتصال.' : 'Actualisation des alertes impossible. Vérifiez la connexion.';
      panel.append(error);
    }
    if (!alerts.length) return;
    const list = document.createElement('ul');
    for (const alert of alerts) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = `dashboard.html?guest_request=${encodeURIComponent(alert.guest_request_id)}`;
      link.textContent = ar
        ? `الغرفة ${alert.room_number} · ${alert.incident_type} · ${alert.technician_name} لم يؤكد بعد 5 دقائق`
        : `Chambre ${alert.room_number} · ${alert.incident_type} · ${alert.technician_name} n’a pas confirmé après 5 minutes`;
      item.append(link);
      list.append(item);
    }
    panel.append(list);
  }

  async function refresh() {
    if (busy) return;
    busy = true;
    try {
      const response = await fetch('api/mia_incident_alerts.php', { cache: 'no-store' });
      if (response.status === 403) { alerts = []; unavailable = false; render(); return; }
      if (!response.ok) throw new Error('Alerts unavailable');
      const data = await response.json();
      if (!Array.isArray(data.data?.alerts)) throw new Error('Invalid alerts');
      alerts = data.data.alerts;
      unavailable = false;
    } catch (_) {
      unavailable = true;
    } finally {
      busy = false;
      render();
    }
  }

  document.querySelector('#langButton')?.addEventListener('click', () => requestAnimationFrame(render));
  refresh();
  setInterval(refresh, 30000);
})();
