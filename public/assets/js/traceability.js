(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let ar = localStorage.getItem('miaLanguage') === 'ar';
  let period = 'month';
  let lastItems = [];
  let lastSummary = { total: 0, resolved: 0, waiting: 0, with_parts: 0 };
  let employeesLoaded = false;

  const t = (fr, arabic) => (ar ? arabic : fr);

  function statusLabel(s) {
    const map = {
      new: t('Nouveau', 'جديد'),
      assigned: t('Assigné', 'مُسند'),
      in_progress: t('En cours', 'قيد التنفيذ'),
      waiting: t('En attente', 'في الانتظار'),
      resolved: t('Terminé', 'تم الإنجاز'),
      closed: t('Clôturé', 'مغلق'),
    };
    return map[s] || s;
  }

  function applyLang() {
    document.documentElement.lang = ar ? 'ar' : 'fr';
    document.documentElement.dir = ar ? 'rtl' : 'ltr';
    document.title = t('Journal de traçabilité · MIA HOTELS', 'سجل تتبع التدخلات · MIA HOTELS');
    $('#trBack').textContent = t('← Vue générale', 'العودة للرئيسية →');
    $('#trKicker').textContent = t('TRAÇABILITÉ DES INTERVENTIONS', 'سجل تتبع التدخلات');
    $('#trHeading').textContent = t('Journal complet des opérations', 'سجل التتبع الشامل للتدخلات');
    $('#trExport').textContent = t('⬇ Exporter CSV', '⬇ تصدير CSV');
    $('#trPrint').textContent = t('🖨 Imprimer', '🖨 طباعة');
    $('#trLang').textContent = ar ? 'FR' : 'العربية';
    $('#trFromLbl').textContent = t('Du', 'من');
    $('#trToLbl').textContent = t('Au', 'إلى');
    $('#trEmpLbl').textContent = t('Employé', 'الموظف');
    $('#trStatusLbl').textContent = t('Statut', 'الحالة');
    $('#trSearchLbl').textContent = t('Rechercher', 'بحث');
    $('#trSearch').placeholder = t('Chambre, pièce, employé…', 'غرفة، قطعة غيار، موظف…');
    $('#trRefresh').textContent = t('↻ Actualiser', '↻ تحديث');
    $('#thRef').textContent = t('Référence & Date', 'المرجع والتاريخ');
    $('#thPlace').textContent = t('Lieu / Service', 'المكان ونوع الخدمة');
    $('#thEmp').textContent = t('Employé', 'الموظف المنفذ');
    $('#thStatus').textContent = t('Statut', 'الحالة');
    $('#thDetail').textContent = t('Détails / Pièces / Motif', 'تفاصيل العمل / قطع الغيار / سبب الانتظار');
    $('#thAction').textContent = t('Action', 'المحادثة');

    const periodLabels = {
      today: t('Aujourd’hui', 'اليوم'),
      week: t('7 jours', 'هذا الأسبوع'),
      month: t('Ce mois', 'هذا الشهر'),
      all: t('Tout', 'الكل'),
      custom: t('Personnalisé', 'فترة مخصصة'),
    };
    document.querySelectorAll('#trPeriods .tr-pill').forEach(b => {
      b.textContent = periodLabels[b.dataset.period] || b.dataset.period;
    });

    const statusOpts = {
      all: t('Tous', 'الكل'),
      resolved: t('Terminées', 'المنجزة'),
      waiting: t('En attente', 'في الانتظار'),
      in_progress: t('En cours', 'قيد التنفيذ'),
      assigned: t('Assignées', 'المُسندة'),
    };
    [...$('#trStatus').options].forEach(o => {
      if (statusOpts[o.value]) o.textContent = statusOpts[o.value];
    });
  }

  function renderKpis(s) {
    $('#trKpis').innerHTML = `
      <article class="tr-kpi"><small>${t('Total interventions', 'إجمالي التدخلات')}</small><b>${Number(s.total || 0)}</b></article>
      <article class="tr-kpi green"><small>${t('Terminées', 'تم إنجازها')}</small><b>${Number(s.resolved || 0)}</b></article>
      <article class="tr-kpi amber"><small>${t('En attente', 'في الانتظار')}</small><b>${Number(s.waiting || 0)}</b></article>
      <article class="tr-kpi teal"><small>${t('Avec pièces de rechange', 'بقطع غيار مستعملة')}</small><b>${Number(s.with_parts || 0)}</b></article>
    `;
  }

  function renderRows(items) {
    const body = $('#trBody');
    const empty = $('#trEmpty');
    if (!items.length) {
      body.innerHTML = '';
      empty.textContent = t('Aucune intervention trouvée pour cette période.', 'لا توجد تدخلات مسجلة في هذه الفترة.');
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    body.innerHTML = items.map(row => {
      const when = row.resolved_at || row.waiting_started_at || row.started_at || row.created_at || '';
      const place = row.room_number ? `${t('Chambre', 'الغرفة')} ${row.room_number}` : (row.title || '—');
      const service = row.cause || row.title || '';
      const detailParts = [];
      if (row.action_done) detailParts.push(`<div>${esc(row.action_done)}</div>`);
      if (row.parts_used) detailParts.push(`<span class="tr-parts">🔩 ${esc(row.parts_used)}</span>`);
      if (row.waiting_reason) detailParts.push(`<span class="tr-wait-note">🟠 ${esc(row.waiting_reason)}</span>`);
      if (row.after_photo_path) detailParts.push(`<div><a class="tr-photo-link" href="${esc(row.after_photo_path)}" target="_blank" rel="noopener">📷 ${t('Photo après réparation', 'صورة بعد الإصلاح')}</a></div>`);
      if (!detailParts.length && row.description) detailParts.push(`<small>${esc(row.description)}</small>`);
      const chatHref = row.conversation_id ? `messages.html?conversation=${Number(row.conversation_id)}` : '';
      return `
        <tr>
          <td><span class="tr-ref">${esc(row.number)}</span><span class="tr-date">${esc(when)}</span></td>
          <td><strong>${esc(place)}</strong><br><small>${esc(service)}</small></td>
          <td>${esc(row.technician_name || t('Non assigné', 'غير مسند'))}${row.technician_specialty ? `<br><small>${esc(row.technician_specialty)}</small>` : ''}</td>
          <td><span class="tr-badge ${esc(row.status)}">${esc(statusLabel(row.status))}</span></td>
          <td>${detailParts.join('') || '—'}</td>
          <td>${chatHref ? `<a class="tr-chat-link" href="${chatHref}">💬 ${t('Discussion', 'المحادثة')}</a>` : '—'}</td>
        </tr>
      `;
    }).join('');
  }

  async function loadData() {
    $('#trError').hidden = true;
    const params = new URLSearchParams({
      period,
      status: $('#trStatus').value,
      employee_id: $('#trEmployee').value,
      q: $('#trSearch').value.trim(),
    });
    if (period === 'custom') {
      if ($('#trFrom').value) params.set('from', $('#trFrom').value);
      if ($('#trTo').value) params.set('to', $('#trTo').value);
    }
    try {
      const res = await fetch(`api/mia_traceability.php?${params.toString()}`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || t('Impossible de charger le journal.', 'تعذر تحميل سجل التتبع.'));
      }
      const data = json.data || {};
      lastItems = Array.isArray(data.items) ? data.items : [];
      lastSummary = data.summary || lastSummary;

      if (!employeesLoaded && Array.isArray(data.employees)) {
        const sel = $('#trEmployee');
        sel.innerHTML = `<option value="0">${t('Tous', 'الكل')}</option>` +
          data.employees.map(e => `<option value="${Number(e.id)}">${esc(e.name)}</option>`).join('');
        employeesLoaded = true;
      }
      renderKpis(lastSummary);
      renderRows(lastItems);
    } catch (err) {
      $('#trError').textContent = err.message || t('Erreur de connexion.', 'خطأ في الاتصال.');
      $('#trError').hidden = false;
    }
  }

  function exportCsv() {
    if (!lastItems.length) return;
    const header = ['Reference', 'Date', 'Place', 'Service', 'Employee', 'Status', 'Action', 'Parts', 'WaitingReason'];
    const csvCell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [header.join(',')];
    lastItems.forEach(r => {
      lines.push([
        r.number,
        r.resolved_at || r.waiting_started_at || r.started_at || r.created_at,
        r.room_number ? `Chambre ${r.room_number}` : r.title,
        r.cause || r.title,
        r.technician_name || '',
        r.status,
        r.action_done || '',
        r.parts_used || '',
        r.waiting_reason || '',
      ].map(csvCell).join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `traceability-${period}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  $('#trPeriods').addEventListener('click', e => {
    const btn = e.target.closest('[data-period]');
    if (!btn) return;
    period = btn.dataset.period;
    document.querySelectorAll('#trPeriods .tr-pill').forEach(b => b.classList.toggle('active', b === btn));
    const isCustom = period === 'custom';
    $('#trFromWrap').hidden = !isCustom;
    $('#trToWrap').hidden = !isCustom;
    loadData();
  });

  $('#trFilters').addEventListener('submit', e => { e.preventDefault(); loadData(); });
  $('#trEmployee').addEventListener('change', loadData);
  $('#trStatus').addEventListener('change', loadData);
  $('#trExport').addEventListener('click', exportCsv);
  $('#trPrint').addEventListener('click', () => window.print());
  $('#trLang').addEventListener('click', () => {
    ar = !ar;
    localStorage.setItem('miaLanguage', ar ? 'ar' : 'fr');
    applyLang();
    renderKpis(lastSummary);
    renderRows(lastItems);
  });

  applyLang();
  loadData();
})();
