(() => {
  let csrf = '', tab = 'items', data = {};
  let lang = localStorage.getItem('miaLanguage') || 'fr';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const I18N = {
    brandSub: ['Service Technique', 'الخدمة الفنية'],
    navOverview: ['Vue générale', 'نظرة عامة'],
    navEquipment: ['Équipements', 'المعدات'],
    navPlanning: ['Planning', 'التخطيط'],
    navInventory: ['Stock & Achats', 'المخزون والمشتريات'],
    navUtilities: ['Relevés quotidiens', 'القراءات اليومية'],
    navReports: ['Rapports & KPI', 'التقارير ومؤشرات الأداء'],
    kicker: ['MAGASIN & ACHATS', 'المستودع والمشتريات'],
    pageTitle: ['Stock, Prêts & Commandes', 'المخزون، السلف وطلبات الشراء'],
    pageSub: ['Gestion des pièces, mouvements, inventaires et fournisseurs.', 'إدارة قطع الغيار، الحركات، الجرد الشهري والموردين.'],
    btnNewItem: ['Nouvel article', 'مادة جديدة'],
    btnNewSupplier: ['Nouveau fournisseur', 'مورد جديد'],
    btnNewPo: ['Nouvelle commande', 'طلب شراء جديد'],
    tabItems: ['Articles', 'المواد'],
    tabMovements: ['Mouvements', 'حركات المخزون'],
    tabLoans: ['Prêts outils', 'سلف الأدوات'],
    tabCounts: ['Inventaire mensuel', 'الجرد الشهري'],
    tabPurchases: ['Fournisseurs & Achats', 'الموردون والمشتريات'],
    dlgItem: ['Article', 'مادة مخزون'],
    lblSku: ['SKU', 'الرمز'],
    lblName: ['Nom', 'الاسم'],
    lblCategory: ['Catégorie', 'الفئة'],
    catSpare: ['Pièce de rechange', 'قطعة غيار'],
    catGarden: ['Produit de jardin', 'مادة بستنة'],
    catPool: ['Produit de piscine', 'مادة مسبح'],
    catConsumable: ['Consommable', 'مادة مستهلكة'],
    catTool: ['Outil', 'أداة'],
    lblUnit: ['Unité', 'الوحدة'],
    lblInitQty: ['Quantité initiale', 'الكمية الأولية'],
    lblMinThresh: ['Seuil minimum', 'الحد الأدنى'],
    lblUnitCost: ['Coût unitaire (MAD)', 'سعر الوحدة (درهم)'],
    lblSupplier: ['Fournisseur', 'المورد'],
    optNone: ['Aucun', 'بدون'],
    btnCancel: ['Annuler', 'إلغاء'],
    btnSave: ['Enregistrer', 'حفظ'],
    dlgSupplier: ['Fournisseur', 'مورد'],
    lblContact: ['Contact', 'جهة الاتصال'],
    lblPhone: ['Téléphone', 'الهاتف'],
    lblEmail: ['Email', 'البريد الإلكتروني'],
    dlgPo: ["Commande d'achat", 'طلب شراء'],
    lblItem: ['Article', 'المادة'],
    lblQty: ['Quantité', 'الكمية'],
    lblUnitPrice: ['Prix unitaire (MAD)', 'ثمن الوحدة (درهم)'],
    lblNote: ['Note', 'ملاحظة'],
    btnCreatePo: ['Créer commande', 'إنشاء الطلب'],
    btnIn: ['+ Entrée', '+ إدخال'],
    btnOut: ['- Sortie', '- إخراج'],
    btnCount: ['Inv.', 'جرد'],
    btnReturn: ['Retour', 'إرجاع'],
    btnApprove: ['Approuver', 'موافقة'],
    btnReceive: ['Réceptionner', 'استلام'],
    lowAlert: ['⚠ Bas', '⚠ مخزون منخفض'],
    minLabel: ['Seuil min', 'الحد الأدنى'],
    noItems: ['Aucun article en stock.', 'لا توجد مواد في المخزون.'],
    noMovements: ['Aucun mouvement.', 'لا توجد حركات مسجلة.'],
    noLoans: ['Aucun prêt outil.', 'لا توجد سلف أدوات.'],
    noCounts: ['Aucun inventaire mensuel enregistré.', 'لم يتم تسجيل أي جرد شهري.'],
    suppliersTitle: ['Fournisseurs', 'الموردون'],
    poTitle: ["Commandes d'achat", 'طلبات الشراء'],
    noSuppliers: ['Aucun fournisseur.', 'لا يوجد موردون.'],
    noPo: ['Aucune commande.', 'لا توجد طلبات شراء.'],
    balanceLabel: ['Solde', 'الرصيد']
  };
  const t = k => (I18N[k] || [k, k])[lang === 'ar' ? 1 : 0];
  const catLabel = c => ({ spare_part: t('catSpare'), garden_product: t('catGarden'), pool_product: t('catPool'), consumable: t('catConsumable'), tool: t('catTool') }[c] || c);

  function applyLang() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    $('#langButton').textContent = lang === 'ar' ? 'AR / FR' : 'FR / AR';
    $$('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    if (data.items) render();
  }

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
    const count = data.items.length;
    const low = Number(data.low_stock_count || 0);
    $('#stockSummary').textContent = lang === 'ar'
      ? `${count} مادة · ${low} تحت الحد الأدنى`
      : `${count} article${count > 1 ? "s" : ""} · ${low} en stock bas`;
    const box = $('#tabContent');
    if (tab === 'items') {
      box.innerHTML = (data.items || []).map(i => `
        <article class="ops-row">
          <div>
            <strong>${esc(i.sku)} — ${esc(i.name)}</strong>
            <small>${esc(catLabel(i.category))} · ${esc(t('minLabel'))}: ${esc(i.min_threshold)} ${esc(i.unit)} ${i.supplier_name ? '· ' + esc(i.supplier_name) : ''}</small>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <span class="tag">${esc(i.quantity)} ${esc(i.unit)} ${Number(i.low_stock) ? t('lowAlert') : ''}</span>
            ${data.can_manage ? `<button type="button" data-move="in" data-item="${i.id}">${esc(t('btnIn'))}</button><button type="button" data-move="out" data-item="${i.id}">${esc(t('btnOut'))}</button><button type="button" data-count="${i.id}">${esc(t('btnCount'))}</button>` : ''}
          </div>
        </article>`).join('') || `<div class="ops-empty"><span>${esc(t("noItems"))}</span>
          ${data.can_manage ? `<button type="button" data-trigger="newItemBtn">${esc(t("btnNewItem"))}</button>` : ""}</div>`;
    } else if (tab === 'movements') {
      box.innerHTML = (data.movements || []).map(m => `
        <article class="ops-row">
          <time>${esc(m.created_at)}</time>
          <div><strong>${esc(m.sku)} — ${esc(m.item_name)}</strong><small>${esc(m.reference_note || '')} ${m.work_order_number ? '· OT ' + esc(m.work_order_number) : ''}${m.user_name ? ' · ' + esc(m.user_name) : ''}</small></div>
          <span class="tag">${esc(m.movement_type)} (${esc(m.quantity)})</span>
        </article>`).join('') || `<p class="ops-empty">${esc(t('noMovements'))}</p>`;
    } else if (tab === 'loans') {
      box.innerHTML = (data.tool_loans || []).map(l => `
        <article class="ops-row">
          <time>${esc(l.loaned_at)}</time>
          <div><strong>${esc(l.item_name)}</strong><small>${esc(l.technician_name)} · ${esc(l.quantity)}</small></div>
          <div>
            <span class="tag">${esc(l.status)}</span>
            ${data.can_manage && l.status === 'loaned' ? `<button type="button" data-return-loan="${l.id}">${esc(t('btnReturn'))}</button>` : ''}
          </div>
        </article>`).join('') || `<p class="ops-empty">${esc(t('noLoans'))}</p>`;
    } else if (tab === 'counts') {
      box.innerHTML = (data.counts || []).map(c => `
        <article class="ops-row">
          <time>${esc(c.counted_at || c.count_month)}</time>
          <div><strong>${esc(c.sku)} — ${esc(c.item_name)}</strong><small>${esc(c.expected_qty)} → ${esc(c.counted_qty)}${c.counted_by_name ? ' · ' + esc(c.counted_by_name) : ''}</small></div>
          <span class="tag">${esc(c.variance)}</span>
        </article>`).join('') || `<p class="ops-empty">${esc(t('noCounts'))}</p>`;
    } else if (tab === 'purchases') {
      const sups = (data.suppliers || []).map(s => `<article class="ops-row"><div><strong>${esc(s.name)}</strong><small>${esc(s.phone || '')} ${esc(s.email || '')}</small></div><span class="tag">${esc(t('balanceLabel'))}: ${Number(s.balance || 0).toFixed(2)} MAD</span></article>`).join('');
      const pos = (data.purchase_orders || []).map(p => `
        <article class="ops-row">
          <time>${esc(p.number)}</time>
          <div><strong>${esc(p.supplier_name)}</strong><small>${Number(p.total_amount).toFixed(2)} MAD · ${esc(p.note || '')}</small></div>
          <div style="display:flex;gap:6px;align-items:center">
            <span class="tag">${esc(p.status)}</span>
            ${data.can_manage && p.status === 'pending_approval' ? `<button type="button" data-approve-po="${p.id}">${esc(t('btnApprove'))}</button>` : ''}
            ${data.can_manage && p.status === 'approved' ? `<button type="button" data-receive-po="${p.id}">${esc(t('btnReceive'))}</button>` : ''}
          </div>
        </article>`).join('');
      box.innerHTML = `<h3>${esc(t('suppliersTitle'))}</h3>${sups || `<p class="ops-empty">${esc(t('noSuppliers'))}</p>`}<h3>${esc(t('poTitle'))}</h3>${pos || `<p class="ops-empty">${esc(t('noPo'))}</p>`}`;
    }
  }

  const load = () => MiaOps.load(fetchData);

  async function fetchData() {
    const r = await fetch('api/mia_inventory.php');
    const j = await r.json();
    if (!r.ok) throw Error(j.error);
    data = j.data;
    csrf = data.csrf;
    $('#newItemBtn').hidden = !data.can_manage;
    $('#newSupplierBtn').hidden = !data.can_manage;
    $('#newPoBtn').hidden = !data.can_manage;
    const supOpts = (data.suppliers || []).map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
    $('#itemSupplier').innerHTML = `<option value="">${esc(t('optNone'))}</option>` + supOpts;
    $('#poSupplier').innerHTML = supOpts;
    $('#poItem').innerHTML = (data.items || []).map(i => `<option value="${i.id}">${esc(i.sku)} — ${esc(i.name)}</option>`).join('');
    render();
  }

  $('#langButton').onclick = () => {
    lang = lang === 'fr' ? 'ar' : 'fr';
    localStorage.setItem('miaLanguage', lang);
    applyLang();
  };

  $$('.tab-btn').forEach(b => b.onclick = () => {
    $$('.tab-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    tab = b.dataset.tab;
    if (data.items) render();
  });
  $$('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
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
        const qty = prompt(lang === 'ar' ? 'الكمية :' : `Quantité (${m.dataset.move}) :`, '1');
        if (!qty) return;
        const note = prompt(lang === 'ar' ? 'المرجع / ملاحظة :' : 'Référence / Bon :', '');
        await apiPost({ action: 'movement', item_id: +m.dataset.item, movement_type: m.dataset.move, quantity: +qty, reference_note: note || '' });
        load(); return;
      }
      const c = e.target.closest('[data-count]');
      if (c) {
        const qty = prompt(lang === 'ar' ? 'الكمية الفعلية هذا الشهر :' : 'Quantité comptée ce mois-ci :', '0');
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

  applyLang();
  MiaOps.load(async () => {
    await fetchData();
    const url=new URL(location.href);
    const category = url.searchParams.get('category');
    if (['garden_product', 'pool_product'].includes(category)) {
      url.searchParams.delete('category');
      history.replaceState(history.state, '', url);
      if (data.can_manage) {
        $('#itemForm').elements.category.value = category;
        $('#newItemBtn').click();
      }
      return;
    }
    if(url.searchParams.get('quick')!=='add')return;
    url.searchParams.delete('quick');
    history.replaceState(history.state,'',url);
    if(!data.can_manage)return;
    if(!data.items.length){$('#newItemBtn').click();return;}
    const dialog=document.createElement('dialog');
    const ar=lang==='ar';
    dialog.innerHTML=`<form><h2>${ar?'حركة المخزون':'Mouvement de stock'}</h2>
      <label>${ar?'المادة':'Article'}<select name="item_id">${data.items.map(i=>`<option value="${Number(i.id)}">${esc(i.sku)} · ${esc(i.name)}</option>`).join('')}</select></label>
      <label>${ar?'الحركة':'Mouvement'}<select name="movement_type"><option value="in">${esc(t('btnIn'))}</option><option value="out">${esc(t('btnOut'))}</option></select></label>
      <label>${ar?'الكمية':'Quantité'}<input type="number" name="quantity" min="0.01" step="0.01" required></label>
      <label>${ar?'المرجع':'Référence'}<input name="reference_note"></label>
      <p role="alert"></p><menu><button type="button">${ar?'إلغاء':'Annuler'}</button><button type="submit">${ar?'حفظ':'Enregistrer'}</button></menu></form>`;
    document.body.append(dialog);
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.querySelector('form').onsubmit=async event=>{
      event.preventDefault();
      const button=dialog.querySelector('[type=submit]');
      if(button.disabled)return;
      button.disabled=true;
      try{
        await apiPost({action:'movement',...Object.fromEntries(new FormData(event.currentTarget))});
        dialog.close();
        load();
      }catch(error){dialog.querySelector('[role=alert]').textContent=error.message;}
      finally{button.disabled=false;}
    };
    dialog.showModal();
  });
})();
