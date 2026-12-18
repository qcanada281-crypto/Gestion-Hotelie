(() => {
  let csrf = '', tab = 'items', data = {};
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function apiPost(payload) {
    const r = await fetch('api/mia_inventory.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify(payload)
    });
    const j = await r.json();
    if (!r.ok) throw Error(j.error || 'Erreur');
    return j;
  }

  function render() {
    const box = $('#tabContent');
    if (tab === 'items') {
      box.innerHTML = (data.items || []).map(i => `
        <article class="ops-row">
          <div>
            <strong>${esc(i.sku)} — ${esc(i.name)}</strong>
            <small>${esc(i.category)} · Seuil min: ${esc(i.min_threshold)} ${esc(i.unit)} ${i.supplier_name ? '· ' + esc(i.supplier_name) : ''}</small>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <span class="tag">${esc(i.quantity)} ${esc(i.unit)} ${Number(i.low_stock) ? '⚠ Bas' : ''}</span>
            ${data.can_manage ? `<button type="button" data-move="in" data-item="${i.id}">+ Entrée</button><button type="button" data-move="out" data-item="${i.id}">- Sortie</button><button type="button" data-count="${i.id}">Inv.</button>` : ''}
          </div>
        </article>`).join('') || '<p>Aucun article en stock.</p>';
    } else if (tab === 'movements') {
      box.innerHTML = (data.movements || []).map(m => `
        <article class="ops-row">
          <time>${esc(m.created_at)}</time>
          <div><strong>${esc(m.sku)} — ${esc(m.item_name)}</strong><small>${esc(m.reference_note || '')} ${m.work_order_number ? '· OT ' + esc(m.work_order_number) : ''}</small></div>
          <span class="tag">${esc(m.movement_type)} (${esc(m.quantity)})</span>
        </article>`).join('') || '<p>Aucun mouvement.</p>';
    } else if (tab === 'loans') {
      box.innerHTML = (data.tool_loans || []).map(l => `
        <article class="ops-row">
          <time>${esc(l.loaned_at)}</time>
          <div><strong>${esc(l.item_name)}</strong><small>Technicien: ${esc(l.technician_name)} · Qté: ${esc(l.quantity)}</small></div>
          <div>
            <span class="tag">${esc(l.status)}</span>
            ${data.can_manage && l.status === 'loaned' ? `<button type="button" data-return-loan="${l.id}">Retour</button>` : ''}
          </div>
        </article>`).join('') || '<p>Aucun prêt outil.</p>';
    } else if (tab === 'counts') {
      box.innerHTML = (data.counts || []).map(c => `
        <article class="ops-row">
          <time>${esc(c.count_month)}</time>
          <div><strong>${esc(c.sku)} — ${esc(c.item_name)}</strong><small>Attendu: ${esc(c.expected_qty)} · Compté: ${esc(c.counted_qty)}</small></div>
          <span class="tag">Écart: ${esc(c.variance)}</span>
        </article>`).join('') || '<p>Aucun inventaire mensuel enregistré.</p>';
    } else if (tab === 'purchases') {
      const sups = (data.suppliers || []).map(s => `<article class="ops-row"><div><strong>${esc(s.name)}</strong><small>${esc(s.phone || '')} ${esc(s.email || '')}</small></div><span class="tag">Solde: ${Number(s.balance || 0).toFixed(2)} MAD</span></article>`).join('');
      const pos = (data.purchase_orders || []).map(p => `
        <article class="ops-row">
          <time>${esc(p.number)}</time>
          <div><strong>${esc(p.supplier_name)}</strong><small>${Number(p.total_amount).toFixed(2)} MAD · ${esc(p.note || '')}</small></div>
          <div style="display:flex;gap:6px;align-items:center">
            <span class="tag">${esc(p.status)}</span>
            ${data.can_manage && p.status === 'pending_approval' ? `<button type="button" data-approve-po="${p.id}">Approuver</button>` : ''}
            ${data.can_manage && p.status === 'approved' ? `<button type="button" data-receive-po="${p.id}">Réceptionner</button>` : ''}
          </div>
        </article>`).join('');
      box.innerHTML = `<h3>Fournisseurs</h3>${sups || '<p>Aucun fournisseur.</p>'}<h3>Commandes d'achat</h3>${pos || '<p>Aucune commande.</p>'}`;
    }
  }

  async function load() {
    const r = await fetch('api/mia_inventory.php');
    const j = await r.json();
    if (!r.ok) throw Error(j.error);
    data = j.data;
    csrf = data.csrf;
    $('#newItemBtn').hidden = !data.can_manage;
    $('#newSupplierBtn').hidden = !data.can_manage;
    $('#newPoBtn').hidden = !data.can_manage;
    $('#stockSummary').textContent = `${(data.items || []).length} article(s) · ${data.low_stock_count || 0} alerte(s) stock bas`;
    const supOpts = (data.suppliers || []).map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
    $('#itemSupplier').innerHTML = '<option value="">Aucun</option>' + supOpts;
    $('#poSupplier').innerHTML = supOpts;
    $('#poItem').innerHTML = (data.items || []).map(i => `<option value="${i.id}">${esc(i.sku)} — ${esc(i.name)}</option>`).join('');
    render();
  }

  document.querySelectorAll('.tab-btn').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tab-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    tab = b.dataset.tab;
    render();
  });
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  $('#newItemBtn').onclick = () => $('#itemDialog').showModal();
  $('#newSupplierBtn').onclick = () => $('#supplierDialog').showModal();
  $('#newPoBtn').onclick = () => $('#poDialog').showModal();

  $('#itemForm').onsubmit = async e => {
    e.preventDefault();
    try { await apiPost({ action: 'save_item', ...Object.fromEntries(new FormData(e.target)) }); $('#itemDialog').close(); e.target.reset(); load(); }
    catch (err) { $('#message').textContent = err.message; }
  };
  $('#supplierForm').onsubmit = async e => {
    e.preventDefault();
    try { await apiPost({ action: 'save_supplier', ...Object.fromEntries(new FormData(e.target)) }); $('#supplierDialog').close(); e.target.reset(); load(); }
    catch (err) { $('#message').textContent = err.message; }
  };
  $('#poForm').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      await apiPost({ action: 'create_po', supplier_id: +f.supplier_id, note: f.note, lines: [{ item_id: +f.item_id, quantity: +f.quantity, unit_price: +f.unit_price }] });
      $('#poDialog').close(); e.target.reset(); load();
    } catch (err) { $('#message').textContent = err.message; }
  };

  $('#tabContent').onclick = async e => {
    try {
      const m = e.target.closest('[data-move]');
      if (m) {
        const qty = prompt(`Quantité (${m.dataset.move}) :`, '1');
        if (!qty) return;
        const note = prompt('Référence / Bon :', '');
        await apiPost({ action: 'movement', item_id: +m.dataset.item, movement_type: m.dataset.move, quantity: +qty, reference_note: note || '' });
        load(); return;
      }
      const c = e.target.closest('[data-count]');
      if (c) {
        const qty = prompt('Quantité comptée ce mois-ci :', '0');
        if (qty === null) return;
        await apiPost({ action: 'monthly_count', item_id: +c.dataset.count, count_month: new Date().toISOString().slice(0, 7), counted_qty: +qty });
        load(); return;
      }
      const rl = e.target.closest('[data-return-loan]');
      if (rl) { await apiPost({ action: 'return_tool', loan_id: +rl.dataset.returnLoan }); load(); return; }
      const ap = e.target.closest('[data-approve-po]');
      if (ap) { await apiPost({ action: 'approve_po', po_id: +ap.dataset.approvePo }); load(); return; }
      const rp = e.target.closest('[data-receive-po]');
      if (rp) { await apiPost({ action: 'receive_po', po_id: +rp.dataset.receivePo }); load(); return; }
    } catch (err) {
      $('#message').textContent = err.message;
    }
  };

  load().catch(e => $('#message').textContent = e.message);
})();
