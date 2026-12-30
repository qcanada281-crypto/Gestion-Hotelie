(() => {
  'use strict';
  let csrf = '', data = {}, activeTab = 'garden_product';
  let lang = localStorage.getItem('miaLanguage') || 'fr';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const I18N = {
    brandSub: ['Service Technique', 'الخدمة الفنية'],
    navOverview: ['Vue générale', 'نظرة عامة'],
    navUtilities: ['Compteurs (Eau/Élec/Gaz)', 'العدادات (ماء/كهرباء/غاز)'],
    navGardenPool: ['Jardin & Piscine', 'البستنة والمسبح'],
    navInventory: ['Stock & Achats', 'المخزون والمشتريات'],
    navReports: ['Rapports & KPI', 'التقارير ومؤشرات الأداء'],
    kicker: ['CONSOMMATION QUOTIDIENNE · ESPACES VERTS & BASSINS', 'الاستهلاك اليومي · المساحات الخضراء والمسابح'],
    pageTitle: ['Produits de Jardin & Piscine', 'مواد البستنة والمسبح'],
    pageSub: ['Déclarez les quantités utilisées aujourd’hui (photo facultative). Le stock est mis à jour automatiquement.', 'سجل الكميات المستعملة اليوم (مع صورة اختيارية). يتم خصمها تلقائياً من المخزون.'],
    tabGarden: ['Produits de jardin', 'مواد البستنة'],
    tabPool: ['Produits de piscine', 'مواد المسبح'],
    entryTitle: ['Déclaration du jour', 'تصريح اليوم'],
    historyTitle: ['Historique des consommations', 'سجل الاستهلاك'],
    hintGarden: ['Saisissez la quantité utilisée pour l’entretien du jardin.', 'أدخل الكمية المستعملة لصيانة المساحات الخضراء.'],
    hintPool: ['Saisissez la quantité utilisée pour le traitement de la piscine.', 'أدخل الكمية المستعملة لمعالجة مياه المسبح.'],
    colProduct: ['Produit', 'المادة'],
    colStock: ['Stock disponible', 'المخزون المتوفر'],
    colQtyUsed: ['Quantité utilisée', 'الكمية المستعملة'],
    colNote: ['Remarque (facultative)', 'ملاحظة (اختيارية)'],
    colPhoto: ['Photo (facultative)', 'صورة (اختيارية)'],
    colAction: ['Action', 'إجراء'],
    notePlaceholder: ['Ex: Traitement matin', 'مثال: معالجة الصباح'],
    btnSave: ['Enregistrer', 'حفظ'],
    noProducts: ['Aucun produit dans cette catégorie.', 'لا توجد مواد في هذه الفئة.'],
    colDate: ['Date & Heure', 'التاريخ والتوقيت'],
    colQty: ['Quantité', 'الكمية'],
    colUser: ['Saisi par', 'سُجّل بواسطة'],
    noHistory: ['Aucune consommation enregistrée dans cette catégorie.', 'لا يوجد استهلاك مسجل في هذه الفئة.'],
    errQty: ['Veuillez saisir une quantité valide.', 'يرجى إدخال كمية صحيحة.'],
    msgSaved: ['Consommation enregistrée et déduite du stock.', 'تم تسجيل الاستهلاك وخصمه من المخزون.']
  };
  const t = k => (I18N[k] || [k, k])[lang === 'ar' ? 1 : 0];

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (!file) return resolve(null);
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Lecture photo impossible'));
      reader.readAsDataURL(file);
    });
  }

  function applyLang() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    $('#langButton').textContent = lang === 'ar' ? 'AR / FR' : 'FR / AR';
    $$('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    if (data.garden_pool_items) render();
  }

  function showBanner(msg, ok = true) {
    const b = $('#statusBanner');
    b.textContent = msg;
    b.className = `ops-banner show ${ok ? 'ok' : 'err'}`;
  }

  async function post(payload) {
    const r = await fetch('api/mia_utilities.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify(payload)
    });
    const j = await r.json();
    if (!r.ok) throw Error(j.error || 'Erreur');
    return j;
  }

  function render() {
    const title = t(activeTab === 'garden_product' ? 'tabGarden' : 'tabPool');
    const hint = t(activeTab === 'garden_product' ? 'hintGarden' : 'hintPool');
    const items = (data.garden_pool_items || []).filter(i => i.category === activeTab);
    const movements = (data.garden_pool_movements || []).filter(m => m.category === activeTab);

    $('#entrySection').innerHTML = `
      <h2>${esc(t('entryTitle'))} — ${esc(title)}</h2>
      <p class="ops-card-sub">${esc(hint)}</p>
      ${items.length ? `
        <div class="ops-table-wrap">
          <table class="ops-table">
            <thead>
              <tr>
                <th>${esc(t('colProduct'))}</th>
                <th>${esc(t('colStock'))}</th>
                <th>${esc(t('colQtyUsed'))}</th>
                <th>${esc(t('colNote'))}</th>
                <th>${esc(t('colPhoto'))}</th>
                <th>${esc(t('colAction'))}</th>
              </tr>
            </thead>
            <tbody>
              ${items.map(i => `
                <tr>
                  <td data-label="${esc(t('colProduct'))}"><strong>${esc(i.name)}</strong><br><small>${esc(i.sku)}</small></td>
                  <td data-label="${esc(t('colStock'))}"><span class="tag">${esc(i.quantity)} ${esc(i.unit)}</span></td>
                  <td data-label="${esc(t('colQtyUsed'))}"><input class="ops-input-lg" aria-label="${esc(t('colQtyUsed'))} · ${esc(i.name)}" type="number" step="0.01" min="0.01" max="${esc(i.quantity)}" placeholder="${esc(i.unit)}" data-prod-qty="${i.id}"></td>
                  <td data-label="${esc(t('colNote'))}"><input aria-label="${esc(t('colNote'))} · ${esc(i.name)}" type="text" placeholder="${esc(t('notePlaceholder'))}" data-prod-note="${i.id}"></td>
                  <td data-label="${esc(t('colPhoto'))}"><input aria-label="${esc(t('colPhoto'))} · ${esc(i.name)}" type="file" accept="image/jpeg,image/png,image/webp" data-prod-photo="${i.id}"></td>
                  <td data-label="${esc(t('colAction'))}"><button type="button" class="ops-btn-save" data-save-prod="${i.id}">${esc(t('btnSave'))}</button></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>` : `<div class="ops-empty"><span>${esc(t("noProducts"))}</span>
          <a href="inventory.html?category=${encodeURIComponent(activeTab)}">${esc(t("navInventory"))}</a></div>`}
    `;

    $('#historySection').innerHTML = `
      <h2>${esc(t('historyTitle'))} — ${esc(title)}</h2>
      ${movements.length ? `
        <div class="ops-table-wrap">
          <table class="ops-table">
            <thead>
              <tr>
                <th>${esc(t('colDate'))}</th>
                <th>${esc(t('colProduct'))}</th>
                <th>${esc(t('colQty'))}</th>
                <th>${esc(t('colNote'))}</th>
                <th>${esc(t('colPhoto'))}</th>
                <th>${esc(t('colUser'))}</th>
              </tr>
            </thead>
            <tbody>
              ${movements.map(m => `
                <tr>
                  <td>${esc(m.created_at)}</td>
                  <td><strong>${esc(m.item_name)}</strong> <small>(${esc(m.sku)})</small></td>
                  <td><span class="tag">${esc(m.quantity)} ${esc(m.unit)}</span></td>
                  <td>${esc(m.reference_note || '—')}</td>
                  <td>${m.photo_url ? `<a href="${esc(m.photo_url)}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(m.photo_url)}" alt="Photo" style="width:44px;height:44px;object-fit:cover;border-radius:6px"></a>` : '—'}</td>
                  <td>${esc(m.user_name || '—')}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>` : `<p class="ops-empty">${esc(t('noHistory'))}</p>`}
    `;
  }

  const load = () => MiaOps.load(fetchData);

  async function fetchData() {
    const r = await fetch('api/mia_utilities.php');
    const j = await r.json();
    if (!r.ok) throw Error(j.error);
    data = j.data;
    csrf = data.csrf;
    render();
  }

  $('#langButton').onclick = () => {
    lang = lang === 'fr' ? 'ar' : 'fr';
    localStorage.setItem('miaLanguage', lang);
    applyLang();
  };

  $$('.ops-tab').forEach(btn => btn.onclick = () => {
    $$('.ops-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeTab = btn.dataset.tab;
    $('#statusBanner').className = 'ops-banner';
    if (data.garden_pool_items) render();
  });

  $('#entrySection').addEventListener('click', async e => {
    const btn = e.target.closest('[data-save-prod]');
    if (!btn) return;
    const itemId = +btn.dataset.saveProd;
    const qtyInp = document.querySelector(`[data-prod-qty="${itemId}"]`);
    const noteInp = document.querySelector(`[data-prod-note="${itemId}"]`);
    const fileInp = document.querySelector(`[data-prod-photo="${itemId}"]`);
    if (!qtyInp || !qtyInp.value || Number(qtyInp.value) <= 0) {
      showBanner(t('errQty'), false);
      return;
    }
    try {
      btn.disabled = true;
      const photo = await readFileAsDataUrl(fileInp?.files?.[0] || null);
      await post({
        action: 'record_consumable',
        item_id: itemId,
        quantity: Number(qtyInp.value),
        note: (noteInp?.value || '').trim() || t(activeTab === 'garden_product' ? 'tabGarden' : 'tabPool'),
        photo
      });
      showBanner(t('msgSaved'));
      load();
    } catch (err) {
      showBanner(err.message, false);
    } finally {
      btn.disabled = false;
    }
  });

  applyLang();
  load();
})();
