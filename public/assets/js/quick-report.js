(() => {
  'use strict';

  const TYPES = [
    { key: 'Plomberie / Fuite eau', icon: '💧', ar: 'تسريب ماء', fr: 'Fuite d’eau' },
    { key: 'Électricité / éclairage', icon: '⚡', ar: 'كهرباء / ضوء', fr: 'Électricité' },
    { key: 'Climatisation', icon: '❄️', ar: 'تكييف', fr: 'Climatisation' },
    { key: 'Toilettes', icon: '🚽', ar: 'مرحاض', fr: 'Toilettes' },
    { key: 'Télévision', icon: '📺', ar: 'تلفاز', fr: 'Télévision' },
    { key: 'Serrure / Porte', icon: '🚪', ar: 'باب / قفل', fr: 'Porte / Serrure' },
    { key: 'Incendie / sécurité', icon: '🔥', ar: 'خطر / حريق', fr: 'Sécurité / Feu' },
    { key: 'Autre', icon: '🛠️', ar: 'عطل آخر', fr: 'Autre panne' },
  ];

  let lang = localStorage.getItem('mia-public-lang') === 'fr' ? 'fr' : 'ar';
  let selectedType = '';
  let photoData = '';

  const $ = s => document.querySelector(s);
  const tr = (ar, fr) => lang === 'ar' ? ar : fr;

  function render() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    $('#qrLang').textContent = lang === 'ar' ? 'FR' : 'AR';
    $('#qrSub').textContent = tr('بلاغ عطل سريع', 'Signalement rapide');
    $('#lblRoom').textContent = tr('رقم الغرفة / المكان', 'N° chambre / zone');
    $('#qrRoom').placeholder = tr('مثال: 204', 'Ex. 204');
    $('#lblType').textContent = tr('اختر نوع العطل (ضغطة وحدة)', 'Type de panne (1 clic)');
    $('#lblPhone').textContent = tr('رقم الهاتف (للتواصل السريع)', 'Téléphone');
    $('#lblCamera').textContent = tr('📸 التقط صورة العطل (اختياري)', '📸 Prendre une photo (optionnel)');
    $('#qrSubmit').textContent = tr('🚨 إرسال للإدارة الآن', '🚨 Envoyer à l’administration');
    $('#doneTitle').textContent = tr('تم إرسال البلاغ بنجاح!', 'Signalement envoyé !');
    $('#qrAgain').textContent = tr('إرسال بلاغ جديد', 'Nouveau signalement');
    $('#qrTypes').innerHTML = TYPES.map(t => `<button type="button" class="qr-type${selectedType === t.key ? ' active' : ''}" data-type="${t.key}" aria-pressed="${selectedType === t.key}"><span aria-hidden="true">${t.icon}</span><b>${lang === 'ar' ? t.ar : t.fr}</b></button>`).join('');
  }

  $('#qrLang').addEventListener('click', () => { lang = lang === 'ar' ? 'fr' : 'ar'; localStorage.setItem('mia-public-lang', lang); render(); });
  $('#qrTypes').addEventListener('click', e => {
    const btn = e.target.closest('.qr-type');
    if (!btn) return;
    selectedType = btn.dataset.type;
    $('#qrError').textContent = '';
    for (const option of e.currentTarget.querySelectorAll('.qr-type')) {
      const selected = option === btn;
      option.classList.toggle('active', selected);
      option.setAttribute('aria-pressed', String(selected));
    }
  });

  $('#qrPhoto').addEventListener('change', e => {
    photoData = '';
    $('#qrPreview').hidden = true;
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      e.target.value = '';
      $('#qrError').textContent = tr('اختر صورة JPG/PNG/WebP أقل من 5 ميغابايت.', 'Image JPG/PNG/WebP max 5 Mo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      photoData = String(reader.result || '');
      $('#qrPreview').src = photoData;
      $('#qrPreview').hidden = false;
    };
    reader.readAsDataURL(file);
  });

  $('#qrForm').addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#qrError');
    err.textContent = '';
    const room = $('#qrRoom').value.trim();
    const phone = $('#qrPhone').value.trim();
    if (!room) { err.textContent = tr('أدخل رقم الغرفة.', 'Saisissez le numéro de chambre.'); return; }
    if (!selectedType) { err.textContent = tr('اختر نوع العطل بالضغط على الأيقونة.', 'Choisissez le type de panne.'); return; }
    if (!phone) { err.textContent = tr('أدخل رقم الهاتف.', 'Saisissez le téléphone.'); return; }
    const btn = $('#qrSubmit');
    btn.disabled = true;
    try {
      const r = await fetch('api/mia_guest_requests.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          establishment_id: 1,
          room_number: room,
          incident_type: selectedType,
          description: `${selectedType} — ${tr('غرفة', 'Chambre')} ${room}`,
          requester_phone: phone,
          photo: photoData,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.success) throw new Error(j.error || tr('تعذر إرسال البلاغ.', 'Envoi impossible.'));
      $('#qrForm').hidden = true;
      $('#doneRef').textContent = `${tr('رقم المتابعة:', 'Référence :')} ${j.data?.reference || ''}`;
      $('#qrDone').hidden = false;
    } catch (ex) {
      err.textContent = ex.message;
    } finally {
      btn.disabled = false;
    }
  });

  $('#qrAgain').addEventListener('click', () => {
    $('#qrForm').reset();
    selectedType = '';
    photoData = '';
    $('#qrPreview').hidden = true;
    $('#qrDone').hidden = true;
    $('#qrForm').hidden = false;
    render();
  });

  render();
})();
