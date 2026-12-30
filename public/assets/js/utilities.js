(() => {
  'use strict';
  let csrf = '', data = {}, activeTab = 'water';
  let lang = localStorage.getItem('miaLanguage') || 'fr';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uuid = () => (crypto?.randomUUID ? crypto.randomUUID() : 'u-' + Date.now() + '-' + Math.random().toString(16).slice(2));

  const I18N = {
    brandSub: ['Service Technique', 'الخدمة الفنية'],
    navOverview: ['Vue générale', 'نظرة عامة'],
    navUtilities: ['Compteurs (Eau/Élec/Gaz)', 'العدادات (ماء/كهرباء/غاز)'],
    navGardenPool: ['Jardin & Piscine', 'البستنة والمسبح'],
    navInventory: ['Stock & Achats', 'المخزون والمشتريات'],
    navReports: ['Rapports & KPI', 'التقارير ومؤشرات الأداء'],
    kicker: ['RELEVÉS DES COMPTEURS · TOURNÉE DU JOUR', 'قراءات العدادات · جولة اليوم'],
    pageTitle: ['Eau, Électricité & Gaz', 'الماء، الكهرباء والغاز'],
    pageSub: ['Choisissez le type de compteur, saisissez l’index du jour (photo facultative) et cliquez sur Enregistrer.', 'اختر نوع العداد، أدخل قراءة اليوم (مع صورة اختيارية) ثم اضغط على حفظ.'],
    addMeter: ['+ Ajouter un compteur', '+ إضافة عداد'],
    tabWater: ['Eau potable', 'الماء الصالح للشرب'],
    tabElectricity: ['Électricité', 'الكهرباء'],
    tabGas: ['Gaz', 'الغاز'],
    dialogMeterTitle: ['Nouveau compteur', 'عداد جديد'],
    lblType: ['Type', 'النوع'],
    optWater: ['Eau potable (m³)', 'الماء الصالح للشرب (م³)'],
    optElectricity: ['Électricité (kWh)', 'الكهرباء (كيلوواط ساعة)'],
    optGas: ['Gaz (m³ / kg)', 'الغاز (م³ / كلغ)'],
    lblCode: ['Code compteur', 'رمز العداد'],
    lblName: ['Nom / Emplacement', 'الاسم / الموقع'],
    lblUnit: ['Unité', 'الوحدة'],
    lblLocation: ['Localisation', 'الموقع'],
    optNone: ['Aucune', 'بدون'],
    btnCancel: ['Annuler', 'إلغاء'],
    btnCreate: ['Créer', 'إنشاء'],
    btnSave: ['Enregistrer', 'حفظ'],
    entryTitle: ['Saisie du jour', 'إدخال اليوم'],
    historyTitle: ['Historique', 'سجل القراءات'],
    colMeter: ['Compteur', 'العداد'],
    colLastIndex: ['Dernier index', 'آخر قراءة'],
    colTodayIndex: ['Index d’aujourd’hui', 'قراءة اليوم'],
    colPhoto: ['Photo (facultative)', 'صورة (اختيارية)'],
    colAction: ['Action', 'إجراء'],
    firstReading: ['Premier relevé', 'أول قراءة'],
    noMeters: ['Aucun compteur configuré dans cette catégorie.', 'لا يوجد أي عداد مضاف في هذه الفئة حالياً.'],
    colDate: ['Date & Heure', 'التاريخ والتوقيت'],
    colPrevIndex: ['Ancien index', 'القراءة السابقة'],
    colNewIndex: ['Nouvel index', 'القراءة الجديدة'],
    colCons: ['Consommation', 'الاستهلاك'],
    colUser: ['Saisi par', 'سُجّل بواسطة'],
    noReadings: ['Aucun relevé enregistré dans cette catégorie.', 'لا توجد قراءات مسجلة في هذه الفئة.'],
    errEnterIndex: ['Veuillez saisir le chiffre du compteur avant d’enregistrer.', 'يرجى إدخال رقم العداد قبل الحفظ.'],
    msgMeterCreated: ['Compteur créé avec succès.', 'تم إنشاء العداد بنجاح.'],
    msgReadingSaved: ['Relevé enregistré avec succès', 'تم حفظ القراءة بنجاح'],
    warnLower: ['⚠ Valeur inférieure au dernier index', '⚠ القيمة أصغر من آخر قراءة'],
    calcPreview: ['Consommation calculée', 'الاستهلاك المحسوب'],
    hintWater: ['Lisez le chiffre affiché sur le compteur d’eau et saisissez-le ci-dessous.', 'اقرأ الرقم الظاهر على عداد الماء وأدخله أدناه.'],
    hintElectricity: ['Lisez l’index kWh sur le compteur électrique et saisissez-le ci-dessous.', 'اقرأ رقم عداد الكهرباء (kWh) وأدخله أدناه.'],
    hintGas: ['Lisez l’index du compteur ou citerne de gaz et saisissez-le ci-dessous.', 'اقرأ رقم عداد أو خزان الغاز وأدخله أدناه.']
  };
  const t = k => (I18N[k] || [k, k])[lang === 'ar' ? 1 : 0];

  const HINTS = { water: 'hintWater', electricity: 'hintElectricity', gas: 'hintGas' };
  const TITLES = { water: 'tabWater', electricity: 'tabElectricity', gas: 'tabGas' };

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
    if (data.meters) render();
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
    const meters = (data.meters || []).filter(m => m.meter_type === activeTab);
    const readings = (data.readings || []).filter(r => r.meter_type === activeTab);
    const title = t(TITLES[activeTab]);

    $('#entrySection').innerHTML = `
      <h2>${esc(t('entryTitle'))} — ${esc(title)}</h2>
      <p class="ops-card-sub">${esc(t(HINTS[activeTab]))}</p>
      ${meters.length ? `
        <div class="ops-table-wrap">
          <table class="ops-table">
            <thead>
              <tr>
                <th>${esc(t('colMeter'))}</th>
                <th>${esc(t('colLastIndex'))}</th>
                <th>${esc(t('colTodayIndex'))}</th>
                <th>${esc(t('colPhoto'))}</th>
                <th>${esc(t('colAction'))}</th>
              </tr>
            </thead>
            <tbody>
              ${meters.map(m => `
                <tr>
                  <td data-label="${esc(t('colMeter'))}"><strong>${esc(m.name)}</strong><br><small>${esc(m.code)}${m.location_name ? ' · ' + esc(m.location_name) : ''}</small></td>
                  <td data-label="${esc(t('colLastIndex'))}">${m.last_index !== null ? `<strong>${esc(m.last_index)} ${esc(m.unit)}</strong><br><small>${esc(m.last_reading_date || '')}</small>` : `<small>${esc(t('firstReading'))}</small>`}</td>
                  <td data-label="${esc(t('colTodayIndex'))}">
                    <input class="ops-input-lg" aria-label="${esc(t('colTodayIndex'))} · ${esc(m.name)}" type="number" step="0.001" min="0"
                           placeholder="${m.last_index !== null ? (Number(m.last_index) + 1).toFixed(1) : '100'}"
                           data-index-input="${m.id}" data-prev="${m.last_index ?? ''}" data-unit="${esc(m.unit)}">
                    <span class="ops-preview" id="preview-${m.id}"></span>
                  </td>
                  <td data-label="${esc(t('colPhoto'))}"><input aria-label="${esc(t('colPhoto'))} · ${esc(m.name)}" type="file" accept="image/jpeg,image/png,image/webp" data-photo-input="${m.id}"></td>
                  <td data-label="${esc(t('colAction'))}"><button type="button" class="ops-btn-save" data-save-reading="${m.id}">${esc(t('btnSave'))}</button></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>` : `<div class="ops-empty"><span>${esc(t("noMeters"))}</span>
          ${data.can_manage ? `<button type="button" data-trigger="newMeterBtn">${esc(t("addMeter"))}</button>` : ""}</div>`}
    `;

    $('#historySection').innerHTML = `
      <h2>${esc(t('historyTitle'))} — ${esc(title)}</h2>
      ${readings.length ? `
        <div class="ops-table-wrap">
          <table class="ops-table">
            <thead>
              <tr>
                <th>${esc(t('colDate'))}</th>
                <th>${esc(t('colMeter'))}</th>
                <th>${esc(t('colPrevIndex'))}</th>
                <th>${esc(t('colNewIndex'))}</th>
                <th>${esc(t('colCons'))}</th>
                <th>${esc(t('colPhoto'))}</th>
                <th>${esc(t('colUser'))}</th>
              </tr>
            </thead>
            <tbody>
              ${readings.map(r => `
                <tr>
                  <td><strong>${esc(r.created_at || r.reading_date)}</strong></td>
                  <td><strong>${esc(r.meter_name)}</strong> <small>(${esc(r.meter_code)})</small></td>
                  <td>${esc(r.previous_index)} ${esc(r.unit)}</td>
                  <td><strong>${esc(r.index_value)} ${esc(r.unit)}</strong></td>
                  <td><span class="tag">+${esc(r.consumption)} ${esc(r.unit)}</span></td>
                  <td>${r.photo_url ? `<a href="${esc(r.photo_url)}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(r.photo_url)}" alt="Photo" style="width:44px;height:44px;object-fit:cover;border-radius:6px"></a>` : '—'}</td>
                  <td>${esc(r.recorded_by_name || '—')}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>` : `<p class="ops-empty">${esc(t('noReadings'))}</p>`}
    `;
  }

  const load = () => MiaOps.load(fetchData);

  async function fetchData() {
    const r = await fetch('api/mia_utilities.php');
    const j = await r.json();
    if (!r.ok) throw Error(j.error);
    data = j.data;
    csrf = data.csrf;
    $('#newMeterBtn').hidden = !data.can_manage;
    $('#meterLocation').innerHTML = `<option value="">${esc(t('optNone'))}</option>` + (data.locations || []).map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('');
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
    if (data.meters) render();
  });

  $$('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  $('#newMeterBtn').onclick = () => {
    $('#meterTypeSelect').value = activeTab;
    $('#meterUnitSelect').value = activeTab === 'electricity' ? 'kWh' : 'm3';
    $('#meterDialog').showModal();
  };

  $('#meterForm').onsubmit = async e => {
    e.preventDefault();
    try {
      await post({ action: 'save_meter', ...Object.fromEntries(new FormData(e.target)) });
      $('#meterDialog').close();
      e.target.reset();
      showBanner(t('msgMeterCreated'));
      load();
    } catch (err) { showBanner(err.message, false); }
  };

  $('#entrySection').addEventListener('input', e => {
    const inp = e.target.closest('[data-index-input]');
    if (!inp) return;
    const preview = $('#preview-' + inp.dataset.indexInput);
    if (!preview) return;
    const prevRaw = inp.dataset.prev;
    if (inp.value === '' || prevRaw === '') { preview.textContent = ''; return; }
    const diff = Number(inp.value) - Number(prevRaw);
    if (diff < 0) {
      preview.textContent = `${t('warnLower')} (${prevRaw})`;
      preview.className = 'ops-preview warn';
    } else {
      preview.textContent = `${t('calcPreview')} : +${diff.toFixed(3).replace(/\.?0+$/, '')} ${inp.dataset.unit}`;
      preview.className = 'ops-preview ok';
    }
  });

  $('#entrySection').addEventListener('click', async e => {
    const btn = e.target.closest('[data-save-reading]');
    if (!btn) return;
    const meterId = +btn.dataset.saveReading;
    const inp = document.querySelector(`[data-index-input="${meterId}"]`);
    const fileInp = document.querySelector(`[data-photo-input="${meterId}"]`);
    if (!inp || inp.value === '') { showBanner(t('errEnterIndex'), false); return; }
    try {
      btn.disabled = true;
      const photo = await readFileAsDataUrl(fileInp?.files?.[0] || null);
      const res = await post({
        action: 'record_reading',
        meter_id: meterId,
        reading_date: new Date().toISOString().slice(0, 10),
        index_value: Number(inp.value),
        client_uuid: uuid(),
        photo
      });
      showBanner(`${t('msgReadingSaved')} (+${res.data.consumption}).`);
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
