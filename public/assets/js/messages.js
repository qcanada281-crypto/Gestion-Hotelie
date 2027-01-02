(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const manual = !!window.location.hostname && !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  let refreshing = false;
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const tr = (fr, ar) => language === 'ar' ? ar : fr;
  const requestLabel = id => `URG-${String(id).padStart(6, '0')}`;
  let language = localStorage.getItem('miaLanguage') === 'ar' ? 'ar' : 'fr';
  let viewer = null;
  let csrf = '';
  let selectedId = 0;
  let loadedId = 0;
  let detailSequence = 0;
  let listSequence = 0;
  let busy = false;
  let sending = false;
  let blocked = false;
  let conversations = [];
  let listState = 'loading';
  let detail = null;
  let olderMessages = [];
  let hasOlder = false;
  let loadingOlder = false;
  let profileSequence = 0;
  let activeProfile = null;
  let totalUnread = 0;
  let listMarkup = null;
  let selectedAttachment = null;
  const drafts = new Map();
  const attachmentDrafts = new Map();
  const readCursors = new Map();
  const readInFlight = new Set();

  function accountRole(user) {
    if (user.admin_profile === 'principal') return tr('Administrateur principal', 'المدير الرئيسي');
    if (user.admin_profile === 'secondary') return tr('Administrateur secondaire', 'المدير الثانوي');
    if (user.role === 'technician') return tr('Technicien', 'تقني');
    return tr('Gestion', 'الإدارة');
  }

  function counterpart(conversation) {
    if (Number(conversation.assigned_user_id) !== viewer.id) {
      return { name: conversation.technician_name || tr('Technicien indisponible', 'التقني غير متاح'), role: `${tr('Technicien', 'التقني')} · #${Number(conversation.assigned_user_id)}` };
    }
    const role = accountRole({ admin_profile: conversation.assigned_by_admin_profile });
    return { name: conversation.assigned_by_name || tr('Compte indisponible', 'الحساب غير متاح'), role: `${tr('Affecté par', 'المعيِّن')}: ${role}` };
  }

  function initials(name) {
    return String(name).trim().split(/\s+/u).filter(Boolean).slice(0, 2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase();
  }

  function formatSize(bytes) {
    const size = Math.max(0, Number(bytes) || 0);
    return size < 1024 * 1024 ? `${Math.max(1, Math.ceil(size / 1024))} ${tr('Ko', 'ك.ب')}` : `${(size / (1024 * 1024)).toFixed(1)} ${tr('Mo', 'م.ب')}`;
  }

  function renderAttachmentDraft() {
    $('#attachmentDraft').hidden = !selectedAttachment;
    $('#attachmentName').textContent = selectedAttachment ? `${selectedAttachment.name} · ${formatSize(selectedAttachment.size)}` : '';
  }

  function attachmentMarkup(message) {
    const id = Number(message.attachment_id);
    if (!Number.isSafeInteger(id) || id < 1) return '';
    const name = message.attachment_name || tr('Fichier', 'ملف');
    const url = `api/mia_incident_attachment.php?id=${id}`;
    const details = `<span>${escapeHtml(name)}<small>${escapeHtml(formatSize(message.attachment_size))}</small></span>`;
    if (message.attachment_kind === 'image') {
      return `<a class="message-attachment image" href="${url}" download aria-label="${escapeHtml(tr('Télécharger', 'تنزيل') + ' ' + name)}"><img src="${url}&amp;inline=1" alt="${escapeHtml(name)}" loading="lazy">${details}</a>`;
    }
    return `<a class="message-attachment" href="${url}" download aria-label="${escapeHtml(tr('Télécharger', 'تنزيل') + ' ' + name)}"><span aria-hidden="true">📎</span>${details}</a>`;
  }

  function blockSession() {
    if (blocked) return;
    blocked = true;
    selectedId = 0;
    loadedId = 0;
    detailSequence++;
    listSequence++;
    conversations = [];
    detail = null;
    olderMessages = [];
    activeProfile = null;
    readCursors.clear();
    drafts.clear();
    attachmentDrafts.clear();
    selectedAttachment = null;
    $('#list').innerHTML = '';
    $('#messages').innerHTML = '';
    $('#message').value = '';
    $('#task').hidden = true;
    $('#taskDetails').textContent = '';
    $('#ackStatus').textContent = '';
    $('#info').textContent = '—';
    $('#chatTitle').textContent = tr('Session modifiée', 'تغيرت جلسة الدخول');
    $('#chatSubtitle').textContent = '';
    $('#currentAccount').textContent = '';
    $('#currentEmail').textContent = '';
    $('#currentAvatar').textContent = '';
    $('#attachmentInput').value = '';
    renderAttachmentDraft();
    $('#unreadSummary').hidden = true;
    $('#viewProfile').hidden = true;
    $('#loadOlder').hidden = true;
    if ($('#profileDialog').open) $('#profileDialog').close();
    $('#error').textContent = tr('Le compte a changé ou la session a expiré. Rechargez et reconnectez-vous. Pour utiliser deux comptes en même temps, utilisez deux profils ou navigateurs séparés.', 'تغير الحساب أو انتهت الجلسة. أعد تحميل الصفحة وسجّل الدخول من جديد. لاستعمال حسابين في نفس الوقت، استعمل متصفحين أو ملفين منفصلين.');
    updateControls();
  }

  async function api(url, options = {}, timeoutMs = 20000) {
    const headers = new Headers(options.headers || {});
    if (viewer && url.startsWith('api/mia_incident_chat.php')) {
      headers.set('X-MIA-Expected-User', String(viewer.id));
      if (manual) {
        const query = url.split('?')[1];
        url = 'api/mia_guest_assignment.php?resource=messages' + (query ? '&' + query : '');
      }
    }
    const isWrite = (options.method || 'GET').toUpperCase() === 'POST';
    const uncertain = () => tr('La réponse n’a pas été reçue. Vérifiez la conversation avant de réessayer.', 'لم تصل استجابة الخادم. تحقق من المحادثة قبل إعادة المحاولة.');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try { response = await fetch(url, { cache: 'no-store', ...options, headers, signal: controller.signal }); }
    catch (_) { throw new Error(isWrite ? uncertain() : tr('Connexion au serveur indisponible.', 'تعذر الاتصال بالخادم.')); }
    finally { clearTimeout(timeout); }
    if (response.status === 401) {
      blockSession();
      throw new Error('session_changed');
    }
    let json;
    try { json = await response.json(); }
    catch (_) { throw new Error(isWrite ? uncertain() : tr('Réponse du serveur invalide.', 'استجابة الخادم غير صالحة.')); }
    if (json.code === 'session_changed') {
      blockSession();
      throw new Error('session_changed');
    }
    if (json.code === 'attachment_too_large') throw new Error(tr('Le fichier dépasse 5 Mo.', 'حجم الملف أكبر من 5 ميغابايت.'));
    if (json.code === 'attachment_invalid') throw new Error(tr('Fichier invalide ou format non pris en charge.', 'الملف غير صالح أو صيغته غير مدعومة.'));
    if (!response.ok) throw new Error(json.error || tr('Service indisponible.', 'الخدمة غير متاحة.'));
    return json;
  }

  function updateControls() {
    const ready = !blocked && !busy && selectedId > 0 && loadedId === selectedId && detail !== null;
    $('#message').disabled = !ready;
    $('#send').disabled = !ready;
    $('#refreshMessages').disabled = !viewer || blocked || busy || refreshing;
    $('#refreshMessages').textContent = refreshing ? tr('Chargement…', 'جارٍ التحميل…') : tr('Actualiser', 'تحديث');
    $('#send').textContent = sending ? tr('Envoi…', 'جارٍ الإرسال…') : tr('Envoyer', 'إرسال');
    $('#ack').disabled = !ready;
    $('#attachButton').disabled = !ready;
    $('#attachmentInput').disabled = !ready;
    $('#clearAttachment').disabled = !ready;
    $('#viewProfile').disabled = !ready;
    $('#loadOlder').hidden = !ready || !hasOlder;
    $('#loadOlder').disabled = !ready || loadingOlder;
    $('#list').querySelectorAll('button[data-id]').forEach(button => { button.disabled = busy || blocked; });
  }

  function showError(error) {
    if (blocked || error.message === 'session_changed') return;
    if (listState === 'loading') {
      listState = 'failed';
      renderList();
    }
    $('#error').textContent = error.message;
  }

  function renderLanguage() {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    $('#language').textContent = tr('العربية', 'Français');
    $('#back').textContent = tr('← Accueil', 'الرئيسية →');
    $('#listTitle').textContent = tr('Conversations', 'المحادثات');
    $('#listHint').textContent = manual
      ? tr('Actualisez pour voir les nouveaux messages.', 'اضغط على تحديث لعرض الرسائل الجديدة.')
      : tr('Une conversation par intervention', 'محادثة مستقلة لكل بلاغ');
    $('#infoTitle').textContent = tr('Détails de l’intervention', 'تفاصيل التدخل');
    $('#note').textContent = tr('La confirmation indique que le technicien a pris connaissance de la mission.', 'التأكيد يعني أن التقني اطلع على المهمة.');
    $('#message').placeholder = tr('Écrire un message…', 'اكتب رسالة…');
    $('#send').textContent = tr('Envoyer', 'إرسال');
    $('#attachButton').setAttribute('aria-label', tr('Joindre une image ou un fichier', 'إرفاق صورة أو ملف'));
    $('#attachButton').setAttribute('title', tr('Joindre une image ou un fichier', 'إرفاق صورة أو ملف'));
    $('#clearAttachment').textContent = tr('Retirer', 'إزالة');
    $('#attachmentHint').textContent = tr('JPG, PNG, WebP, PDF, DOCX, XLSX, TXT, CSV · 5 Mo maximum', 'JPG، PNG، WebP، PDF، DOCX، XLSX، TXT، CSV · الحد الأقصى 5 ميغابايت');
    $('#ack').textContent = tr('Confirmer la prise en charge', 'تأكيد استلام المهمة');
    $('#viewProfile').textContent = tr('Voir le profil', 'عرض الملف الشخصي');
    $('#loadOlder').textContent = tr('Voir les messages précédents', 'عرض الرسائل السابقة');
    $('#profileDialogTitle').textContent = tr('Profil employé', 'الملف الشخصي للموظف');
    $('#profileClose').setAttribute('aria-label', tr('Fermer', 'إغلاق'));
    if (activeProfile) renderProfile(activeProfile);
    renderUnread();
    if (viewer && !blocked) {
      $('#currentAccount').textContent = `${tr('Connecté :', 'الحساب:')} ${viewer.name} · ${accountRole(viewer)}`;
      $('#currentEmail').textContent = viewer.email || '';
      $('#currentAvatar').textContent = initials(viewer.name || '');
    }
    renderAttachmentDraft();
    if (!selectedId && !blocked) {
      $('#chatTitle').textContent = tr('Sélectionnez une conversation', 'اختر محادثة');
      $('#chatSubtitle').textContent = tr('Retrouvez ici les détails de l’intervention.', 'تفاصيل التدخل تظهر هنا.');
      $('#messages').innerHTML = `<div class="empty">✦<p>${tr('Choisissez une intervention pour commencer.', 'اختر تدخلاً لبدء المحادثة.')}</p></div>`;
    }
    renderList();
    if (detail && loadedId === selectedId) renderDetail();
  }

  function renderList() {
    if (blocked) return;
    const markup = conversations.length ? conversations.map(c => {
      const person = counterpart(c);
      const status = c.acknowledged_at ? tr('Confirmé', 'تم الاستلام') : tr('En attente', 'في الانتظار');
      const preview = c.last_message || (c.last_attachment_name ? `${tr('Pièce jointe', 'مرفق')} · ${c.last_attachment_name}` : tr('Aucun message', 'لا توجد رسائل'));
      const unread = Math.max(0, Number(c.unread_count) || 0);
      const badge = unread ? `<span class="conversation-unread" aria-label="${unread} ${tr('messages non lus', 'رسائل غير مقروءة')}">${unread > 99 ? '99+' : unread}</span>` : '';
      return `<button type="button" class="conversation ${Number(c.id) === selectedId ? 'active' : ''} ${unread ? 'has-unread' : ''}" data-id="${Number(c.id)}" aria-pressed="${Number(c.id) === selectedId}"><span class="conversation-avatar" aria-hidden="true">${escapeHtml(initials(person.name))}</span><span class="conversation-content"><span class="conversation-person-row"><span class="conversation-person">${escapeHtml(person.name)}</span>${badge}</span><span class="conversation-ref">${escapeHtml(requestLabel(c.guest_request_id))}</span><span class="conversation-subtitle">${escapeHtml(person.role)} · ${tr('Chambre', 'الغرفة')} ${escapeHtml(c.room_number)} · ${escapeHtml(c.incident_type)}</span><span class="conversation-status">${escapeHtml(status)} · ${escapeHtml(preview)}</span></span></button>`;
    }).join('') : `<p>${listState === 'loading' ? tr('Chargement…', 'جارٍ التحميل…')
      : listState === 'failed' ? tr('Liste indisponible.', 'تعذّر تحميل القائمة.')
      : tr('Aucune intervention attribuée.', 'لا توجد تدخلات مسندة.')}</p>`;
    if (markup !== listMarkup) { $('#list').innerHTML = markup; listMarkup = markup; }
    updateControls();
  }

  function renderUnread() {
    $('#unreadSummary').hidden = !totalUnread || blocked;
    const label = totalUnread ? `${totalUnread} ${tr('message(s) non lu(s)', 'رسالة غير مقروءة')}` : '';
    if ($('#unreadSummary').textContent !== label) $('#unreadSummary').textContent = label;
    document.title = `${totalUnread ? `(${totalUnread}) ` : ''}Messages · MIA HOTELS`;
  }

  function senderRole(message) {
    if (message.sender_kind === 'technician') return tr('Technicien', 'التقني');
    if (message.sender_admin_profile === 'principal') return tr('Admin principal', 'المدير الرئيسي');
    if (message.sender_admin_profile === 'secondary') return tr('Admin secondaire', 'المدير الثانوي');
    return tr('Gestion', 'الإدارة');
  }

  function renderDetail(preserveScroll = false) {
    const c = detail.conversation;
    const person = counterpart(c);
    $('#chatTitle').textContent = person.name;
    $('#chatSubtitle').textContent = `${person.role} · ${requestLabel(c.guest_request_id)} · ${tr('Chambre', 'الغرفة')} ${c.room_number} · ${c.incident_type}`;
    $('#task').hidden = false;
    $('#viewProfile').hidden = viewer.role !== 'super_admin';
    $('#taskDetails').textContent = c.description;
    $('#ack').hidden = Number(c.assigned_user_id) !== viewer.id || !!c.acknowledged_at;
    $('#ackStatus').textContent = c.acknowledged_at ? tr('Prise en charge confirmée', 'تم تأكيد الاستلام') : tr('En attente de confirmation', 'في انتظار تأكيد الاستلام');
    if (typeof CustomEvent === 'function' && typeof document.dispatchEvent === 'function') {
      document.dispatchEvent(new CustomEvent('mia:conversation-rendered', { detail: { conversation: c, viewer, language } }));
    }
    $('#info').innerHTML = `<small>${escapeHtml(person.role)}</small><strong>${escapeHtml(person.name)}</strong><small>${tr('Référence', 'رقم البلاغ')}</small><strong>${escapeHtml(requestLabel(c.guest_request_id))}</strong><small>${tr('Localisation', 'الموقع')}</small><strong>${tr('Chambre', 'الغرفة')} ${escapeHtml(c.room_number)}</strong><small>${tr('Incident', 'العطل')}</small><strong>${escapeHtml(c.incident_type)}</strong>`;
    const signature = JSON.stringify([language, viewer.id, detail.messages]);
    if ($('#messages').dataset.signature !== signature) {
      const previousHeight = $('#messages').scrollHeight;
      const previousTop = $('#messages').scrollTop;
      const nearBottom = !$('#messages').clientHeight || previousHeight - previousTop - $('#messages').clientHeight < 100;
      $('#messages').dataset.signature = signature;
      $('#messages').innerHTML = detail.messages.length ? detail.messages.map(m => {
        const kind = m.sender_kind === 'technician' ? 'technician' : 'management';
        const mine = Number(m.sender_user_id) === viewer.id;
        const name = m.sender_name || tr('Compte supprimé', 'حساب محذوف');
        const body = m.body ? `<div class="bubble-body">${escapeHtml(m.body)}</div>` : '';
        return `<div class="bubble sender-${kind}${mine ? ' mine' : ''}"><div class="bubble-meta"><strong>${escapeHtml(name)}</strong><span>${escapeHtml(senderRole(m))}${mine ? ` · ${tr('Vous', 'أنت')}` : ''}</span></div>${body}${attachmentMarkup(m)}<small>${escapeHtml(m.created_at)}</small></div>`;
      }).join('') : `<div class="empty">✦<p>${tr('Aucun message pour le moment.', 'لا توجد رسائل بعد.')}</p></div>`;
      $('#messages').scrollTop = preserveScroll ? previousTop + ($('#messages').scrollHeight - previousHeight) : nearBottom ? $('#messages').scrollHeight : previousTop;
    }
    updateControls();
  }

  async function refreshList() {
    if (blocked || !viewer) return;
    const sequence = ++listSequence;
    const result = await api('api/mia_incident_chat.php');
    if (blocked || sequence !== listSequence) return;
    if (Number(result.data.user_id) !== viewer.id) { blockSession(); return; }
    if (listState === 'failed') $('#error').textContent = '';
    listState = 'ready';
    conversations = result.data.conversations;
    totalUnread = Math.max(0, Number(result.data.total_unread) || 0);
    renderUnread();
    renderList();
  }

  async function refreshDetail(id) {
    if (blocked || !viewer || !id) return;
    const sequence = ++detailSequence;
    const result = await api(`api/mia_incident_chat.php?id=${encodeURIComponent(id)}`);
    if (blocked || id !== selectedId || sequence !== detailSequence) return;
    if (Number(result.data.user_id) !== viewer.id || Number(result.data.conversation.id) !== id) { blockSession(); return; }
    const firstLoad = loadedId !== id;
    if (firstLoad || !olderMessages.length) hasOlder = !!result.data.has_more;
    readCursors.set(id, Math.max(readCursors.get(id) || 0, Number(result.data.read_cursor) || 0));
    const merged = new Map([...olderMessages, ...result.data.messages].map(message => [Number(message.id), message]));
    detail = { ...result.data, messages: [...merged.values()].sort((a,b) => Number(a.id)-Number(b.id)) };
    loadedId = id;
    renderDetail();
    markVisibleRead();
  }

  function selectConversation(id) {
    if (blocked || busy || !Number.isSafeInteger(id) || id < 1) return;
    if (selectedId && loadedId === selectedId) {
      drafts.set(selectedId, $('#message').value);
      if (selectedAttachment) attachmentDrafts.set(selectedId, selectedAttachment);
      else attachmentDrafts.delete(selectedId);
    }
    selectedId = id;
    loadedId = 0;
    detail = null;
    olderMessages = [];
    hasOlder = false;
    loadingOlder = false;
    profileSequence++;
    if ($('#profileDialog').open) $('#profileDialog').close();
    detailSequence++;
    $('#message').value = drafts.get(id) || '';
    selectedAttachment = attachmentDrafts.get(id) || null;
    $('#attachmentInput').value = '';
    renderAttachmentDraft();
    $('#error').textContent = '';
    $('#task').hidden = true;
    $('#info').textContent = '—';
    $('#chatTitle').textContent = tr('Chargement de la conversation…', 'جارٍ تحميل المحادثة…');
    $('#chatSubtitle').textContent = '';
    $('#messages').dataset.signature = '';
    $('#messages').innerHTML = '';
    renderList();
    updateControls();
    refreshDetail(id).catch(error => { if (selectedId === id) showError(error); });
  }

  async function post(id, action, extra = {}) {
    return api('api/mia_incident_chat.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ id, action, ...extra }) });
  }

  async function postAttachment(id, file, message) {
    const form = new FormData();
    form.set('id', String(id));
    form.set('action', 'attachment');
    form.set('message', message);
    form.set('file', file, file.name);
    return api('api/mia_incident_chat.php', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: form }, 120000);
  }

  function markVisibleRead() {
    if (blocked || !detail || loadedId !== selectedId || $('#profileDialog').open || document.hidden || (typeof document.hasFocus === 'function' && !document.hasFocus())) return;
    const box = $('#messages');
    if (box.clientHeight && box.scrollHeight - box.scrollTop - box.clientHeight > 100) return;
    const id = selectedId;
    const last = detail.messages.length ? Number(detail.messages[detail.messages.length - 1].id) : 0;
    if (!last || last <= (readCursors.get(id) || 0) || readInFlight.has(id)) return;
    readInFlight.add(id);
    let saved = false;
    post(id, 'mark_read', { last_message_id: last }).then(() => {
      saved = true;
      readCursors.set(id, Math.max(readCursors.get(id) || 0, last));
      return refreshList();
    }).catch(() => {}).finally(() => {
      readInFlight.delete(id);
      if (saved && selectedId === id) markVisibleRead();
    });
  }

  function renderProfile(profile) {
    $('#profileName').textContent = profile.name || '—';
    $('#profileNumber').textContent = `${tr('N° employé', 'رقم الموظف')}: ${profile.id}`;
    $('#profileInitials').textContent = initials(profile.name || '');
    const fields = [
      [tr('Établissement', 'المؤسسة'), profile.establishment_name],
      [tr('Spécialité', 'التخصص'), profile.specialty],
      [tr('Ville', 'المدينة'), profile.city],
      [tr('Téléphone', 'الهاتف'), profile.phone],
      [tr('E-mail', 'البريد الإلكتروني'), profile.email],
      [tr('Statut', 'الحالة'), profile.status === 'active' ? tr('Actif', 'نشط') : profile.status === 'inactive' ? tr('Inactif', 'غير نشط') : tr('Verrouillé', 'موقوف')]
    ];
    $('#profileDetails').innerHTML = fields.map(([label,value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value || '—')}</dd></div>`).join('');
  }

  async function showProfile() {
    if (blocked || busy || !detail || loadedId !== selectedId || viewer.role !== 'super_admin') return;
    const id = selectedId;
    const sequence = ++profileSequence;
    activeProfile = null;
    $('#profileContent').hidden = true;
    $('#profileLoading').textContent = tr('Chargement du profil…', 'جارٍ تحميل الملف الشخصي…');
    if (!$('#profileDialog').open) $('#profileDialog').showModal();
    try {
      const result = await api(`api/mia_incident_chat.php?id=${encodeURIComponent(id)}&action=profile`);
      if (blocked || selectedId !== id || sequence !== profileSequence || !$('#profileDialog').open) return;
      if (Number(result.data.user_id) !== viewer.id || Number(result.data.conversation_id) !== id) { blockSession(); return; }
      activeProfile = result.data.profile;
      renderProfile(activeProfile);
      const hasPhoto = Number(activeProfile.has_photo) === 1;
      $('#profilePhoto').hidden = !hasPhoto;
      $('#profileInitials').hidden = hasPhoto;
      if (hasPhoto) $('#profilePhoto').src = `api/mia_employee_photo.php?user_id=${Number(activeProfile.id)}`;
      else $('#profilePhoto').removeAttribute('src');
      $('#profileLoading').textContent = '';
      $('#profileContent').hidden = false;
    } catch (error) { if (!blocked && selectedId === id && sequence === profileSequence) $('#profileLoading').textContent = error.message; }
  }

  $('#list').addEventListener('click', event => {
    const button = event.target.closest('button[data-id]');
    if (button) selectConversation(Number(button.dataset.id));
  });
  $('#attachButton').addEventListener('click', () => {
    if (!blocked && !busy && loadedId && loadedId === selectedId) $('#attachmentInput').click();
  });
  $('#attachmentInput').addEventListener('change', event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || blocked || busy || !loadedId || loadedId !== selectedId) return;
    if (file.size < 1 || file.size > 5 * 1024 * 1024) {
      $('#error').textContent = tr('Le fichier doit peser entre 1 octet et 5 Mo.', 'حجم الملف يجب أن يكون بين 1 بايت و5 ميغابايت.');
      return;
    }
    if (!/\.(jpe?g|png|webp|pdf|docx|xlsx|txt|csv)$/i.test(file.name)) {
      $('#error').textContent = tr('Format non pris en charge.', 'صيغة الملف غير مدعومة.');
      return;
    }
    selectedAttachment = file;
    attachmentDrafts.set(selectedId, file);
    $('#error').textContent = '';
    renderAttachmentDraft();
  });
  $('#clearAttachment').addEventListener('click', () => {
    if (blocked || busy) return;
    selectedAttachment = null;
    attachmentDrafts.delete(selectedId);
    $('#attachmentInput').value = '';
    renderAttachmentDraft();
  });
  $('#viewProfile').addEventListener('click', showProfile);
  $('#profileClose').addEventListener('click', () => { profileSequence++; $('#profileDialog').close(); });
  $('#profilePhoto').addEventListener('error', () => { $('#profilePhoto').hidden = true; $('#profileInitials').hidden = false; });
  $('#messages').addEventListener('scroll', markVisibleRead);
  $('#loadOlder').addEventListener('click', async () => {
    if (blocked || busy || loadingOlder || !detail || loadedId !== selectedId || !hasOlder || !detail.messages.length) return;
    const id = selectedId;
    const before = Number(detail.messages[0].id);
    loadingOlder = true;
    updateControls();
    try {
      const result = await api(`api/mia_incident_chat.php?id=${encodeURIComponent(id)}&before_id=${before}`);
      if (blocked || selectedId !== id || loadedId !== id) return;
      if (Number(result.data.user_id) !== viewer.id || Number(result.data.conversation.id) !== id) { blockSession(); return; }
      const merged = new Map([...result.data.messages, ...olderMessages].map(message => [Number(message.id), message]));
      olderMessages = [...merged.values()].sort((a,b) => Number(a.id)-Number(b.id));
      hasOlder = !!result.data.has_more;
      const all = new Map([...olderMessages, ...detail.messages].map(message => [Number(message.id), message]));
      detail.messages = [...all.values()].sort((a,b) => Number(a.id)-Number(b.id));
      renderDetail(true);
    } catch (error) { if (selectedId === id) showError(error); }
    finally { if (selectedId === id) { loadingOlder = false; updateControls(); } }
  });
  $('#form').addEventListener('submit', async event => {
    event.preventDefault();
    if (blocked || busy || !loadedId || loadedId !== selectedId) return;
    const id = loadedId;
    const message = $('#message').value.trim();
    const file = selectedAttachment;
    if (!message && !file) return;
    busy = true;
    sending = true;
    $('#error').textContent = '';
    updateControls();
    try {
      if (file) await postAttachment(id, file, message);
      else await post(id, 'message', { message });
      drafts.delete(id);
      attachmentDrafts.delete(id);
      if (!blocked && selectedId === id) {
        $('#message').value = '';
        selectedAttachment = null;
        $('#attachmentInput').value = '';
        renderAttachmentDraft();
      }
      await Promise.all([refreshDetail(id), refreshList()]).catch(showError);
    } catch (error) { showError(error); }
    finally { busy = false; sending = false; updateControls(); }
  });
  $('#ack').addEventListener('click', async () => {
    if (blocked || busy || !loadedId || loadedId !== selectedId || $('#ack').hidden) return;
    const id = loadedId;
    busy = true;
    $('#error').textContent = '';
    updateControls();
    try {
      await post(id, 'acknowledge');
      await Promise.all([refreshDetail(id), refreshList()]);
    } catch (error) { showError(error); }
    finally { busy = false; updateControls(); }
  });
  $('#language').addEventListener('click', () => {
    language = language === 'fr' ? 'ar' : 'fr';
    localStorage.setItem('miaLanguage', language);
    renderLanguage();
  });
  window.addEventListener('storage', event => {
    if (viewer && event.key === 'mia-session-revision') blockSession();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && viewer && !blocked) {
      if (!manual) refreshList().catch(showError);
      markVisibleRead();
    }
  });
  window.addEventListener('focus', markVisibleRead);

  renderLanguage();
  api('api/mia_auth.php?action=session').then(async session => {
    if (blocked) return;
    viewer = { ...session.user, id: Number(session.user.id) };
    csrf = session.csrf;
    $('#back').href = viewer.role === 'super_admin' ? 'home.html' : 'employee-profile.html';
    renderLanguage();
    await refreshList();
    if (blocked) return;
    const rawId = new URLSearchParams(window.location.search).get('conversation');
    if (rawId && /^[1-9]\d*$/.test(rawId)) {
      const id = Number(rawId);
      if (Number.isSafeInteger(id)) selectConversation(id);
      else $('#error').textContent = tr('Conversation introuvable ou inaccessible.', 'المحادثة غير موجودة أو غير متاحة لحسابك.');
    }
  }).catch(showError);
  $('#refreshMessages').addEventListener('click', async () => {
    if (!viewer || blocked || busy || refreshing) return;
    refreshing = true;
    $('#error').textContent = '';
    updateControls();
    try {
      await refreshList();
      if (selectedId && !blocked) await refreshDetail(selectedId);
    } catch (error) { showError(error); }
    finally { refreshing = false; updateControls(); }
  });
  if (!manual) setInterval(() => {
    if (blocked || !viewer) return;
    refreshList().catch(showError);
    if (selectedId) {
      const id = selectedId;
      refreshDetail(id).catch(error => { if (selectedId === id) showError(error); });
    }
  }, 10000);
})();
