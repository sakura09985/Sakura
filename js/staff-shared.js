'use strict';
/* Sakura Dry Cleaners — Shared Staff Core (./js/staff-shared.js v22) */
function enterStaffRole(role) {
  state.staffRole = role;
  localStorage.setItem(KEYS.STAFF_ROLE, role);
  closeModal('modal-staff-pin');
  showScreen('screen-staff');
  applyThemeMode(state.theme);

  var memberTag = state.staffMemberName ? (' • ' + state.staffMemberName) : '';
  var badgeMap = {
    admin: 'ADMIN',
    employee: tEmp('emp_badge') + memberTag,
    rider: tRider('r_badge') + memberTag
  };
  var roleBadgeEl = document.getElementById('staff-role-badge');
  if (roleBadgeEl) roleBadgeEl.textContent = badgeMap[role] || 'STAFF PORTAL';

  var staffScr = document.getElementById('screen-staff');
  var topBarEl = document.getElementById('staff-topbar');
  var brandWrap = document.getElementById('staff-topbar-brand-wrap');
  var adminActions = document.getElementById('admin-topbar-actions');
  var isAdminRole = role === 'admin';
  if (staffScr) staffScr.classList.toggle('admin-fullpage', isAdminRole);
  if (topBarEl) topBarEl.classList.toggle('admin-compact', isAdminRole);
  if (brandWrap) brandWrap.style.display = isAdminRole ? 'none' : 'flex';
  if (adminActions) adminActions.style.display = isAdminRole ? 'flex' : 'none';

  closeStaffAccountView();
  if (role === 'admin' && typeof renderAdminPortal === 'function') {
    state.adminPage = state.adminPage || 'home';
    renderAdminPortal();
  }
  if (role === 'employee' && typeof renderEmployeePortal === 'function') renderEmployeePortal();
  if (role === 'rider') {
    installRiderVerificationGateWrapper();
    if (typeof renderRiderPortal === 'function') renderRiderPortal();
  }
  if (typeof syncAdminBottomNavUI === 'function') syncAdminBottomNavUI();
  if (typeof syncRiderBottomNavUI === 'function') syncRiderBottomNavUI();
  if (typeof syncEmployeeBottomNavUI === 'function') syncEmployeeBottomNavUI();
  syncNativeNotificationConfig();
  window.__sakuraPwaNotifLaterSession = false;
  setTimeout(function () { checkAndPromptNotificationPermission(true); }, 950);
  setTimeout(consumePendingAndroidNotifTap, 350);
  ensureMandatoryLocationPermission(role.toUpperCase());
}

var FIFTEEN_DAYS_MS = 15 * 24 * 60 * 60 * 1000;

function formatCountdownClockForHours(startIso, limitHours) {
  var hrsLim = Number(limitHours || 24);
  var startMs = startIso ? Date.parse(startIso) : NaN;
  if (isNaN(startMs)) return { text: '⏱ ' + (hrsLim < 10 ? '0' : '') + hrsLim + ':00:00', overdue: false, elapsedHrs: 0 };
  var elapsedMs = Math.max(0, Date.now() - startMs);
  var diffMs = (hrsLim * 3600000) - elapsedMs;
  var isOverdue = diffMs < 0;
  var absSec = Math.floor(Math.abs(diffMs) / 1000);
  var hrs = Math.floor(absSec / 3600);
  var mins = Math.floor((absSec % 3600) / 60);
  var secs = absSec % 60;
  var hh = (hrs < 10 ? '0' : '') + hrs;
  var mm = (mins < 10 ? '0' : '') + mins;
  var ss = (secs < 10 ? '0' : '') + secs;
  return {
    text: (isOverdue ? '⏱ -' : '⏱ ') + hh + ':' + mm + ':' + ss,
    overdue: isOverdue,
    elapsedHrs: elapsedMs / 3600000
  };
}

function formatExpress24hClockText(createdAtIso) {
  return formatCountdownClockForHours(createdAtIso, 24);
}

function tickAllExpressClocks() {
  if (document.visibilityState !== 'visible') return;
  var staffScr = document.getElementById('screen-staff');
  if (!staffScr || !staffScr.classList.contains('active')) return;
  var nodes = document.querySelectorAll('[data-express-clock]');
  if (!nodes.length) return;
  for (var i = 0; i < nodes.length; i++) {
    var iso = nodes[i].getAttribute('data-express-clock');
    var limH = Number(nodes[i].getAttribute('data-express-hours') || 24);
    var res = formatCountdownClockForHours(iso, limH);
    nodes[i].textContent = res.text;
    nodes[i].classList.toggle('overdue', res.overdue);
  }
}

function renderStaffDeliveryBadge(deliveryType, startIso, limitHours) {
  var limH = Number(limitHours || 24);
  if (deliveryType === 'Express') {
    var clk = formatCountdownClockForHours(startIso, limH);
    var lbl = limH === 18 ? 'EXPRESS • 18H' : 'EXPRESS • 24H';
    return (
      '<div style="display:inline-flex;flex-direction:column;align-items:flex-end;flex-shrink:0;">' +
        '<span class="express-gold-alert">' + lbl + '</span>' +
        '<span class="express-clock-pill' + (clk.overdue ? ' overdue' : '') + '" data-express-clock="' + esc(startIso || '') + '" data-express-hours="' + limH + '">' + esc(clk.text) + '</span>' +
      '</div>'
    );
  }
  return '<span class="royal-badge">' + esc(deliveryType || 'Standard') + '</span>';
}

function getOrderTotalPiecesCount(ord) {
  if (!ord) return 0;
  if (Array.isArray(ord.items) && ord.items.length > 0) {
    return ord.items.reduce(function (s, it) { return s + Number(it.qty || 1); }, 0);
  }
  return Number(ord.pieceCount || 0);
}

function isWithinRolling15Days(completedAtIso) {
  if (!completedAtIso) return true;
  var ts = Date.parse(completedAtIso);
  if (isNaN(ts)) return true;
  return (Date.now() - ts) <= FIFTEEN_DAYS_MS;
}

function evaluateVendorExpressSla(ord) {
  if (!ord || ord.deliveryType !== 'Express' || ord.status === 'Cancelled') return null;
  var startIso = ord.vendorReceivedAt || ord.handoverAt || '';
  if (!startIso) return { bucket: 'pending_vendor', hours: null };
  var startMs = Date.parse(startIso);
  var endIso = ord.shopReturnConfirmedAt || ord.vendorReadyAt || (ord.status === 'Delivered' ? ord.deliveredAt : '') || '';
  var endMs = endIso ? Date.parse(endIso) : Date.now();
  if (isNaN(startMs) || isNaN(endMs)) return { bucket: 'pending_vendor', hours: null };
  var hrs = Math.max(0, (endMs - startMs) / 3600000);
  if (!endIso) {
    if (hrs > 20) return { bucket: 'late_active', hours: hrs };
    if (hrs > 18) return { bucket: 'grace_active', hours: hrs };
    return { bucket: 'ontime_active', hours: hrs };
  }
  if (hrs <= 18) return { bucket: 'ontime', hours: hrs };
  if (hrs <= 20) return { bucket: 'grace', hours: hrs };
  return { bucket: 'late', hours: hrs };
}

function computeVendorExpressStats(monthOnly) {
  var now = new Date();
  var curM = now.getMonth(), curY = now.getFullYear();
  var stats = { onTime: 0, grace: 0, late: 0, active: 0 };
  var all = state.orders || [];
  for (var i = 0; i < all.length; i++) {
    var o = all[i];
    if (!o || o.deliveryType !== 'Express' || o.status === 'Cancelled') continue;
    var refIso = o.shopReturnConfirmedAt || o.vendorReadyAt || o.vendorReceivedAt || o.handoverAt || o.createdAt;
    if (monthOnly && refIso) {
      var d = new Date(refIso);
      if (d.getMonth() !== curM || d.getFullYear() !== curY) continue;
    }
    var sla = evaluateVendorExpressSla(o);
    if (!sla) continue;
    if (sla.bucket === 'ontime') stats.onTime++;
    else if (sla.bucket === 'grace') stats.grace++;
    else if (sla.bucket === 'late') stats.late++;
    else stats.active++;
  }
  stats.eligible = stats.onTime + stats.grace;
  return stats;
}

function addPhotoToOrder(orderId, dataUrl, caption, actorRole) {
  if (!orderId || !dataUrl) return false;
  var ord = state.orders.find(function (o) { return o.orderId === orderId; });
  if (!ord) return false;
  ord.photos = Array.isArray(ord.photos) ? ord.photos : [];
  ord.pendingPhotos = Array.isArray(ord.pendingPhotos) ? ord.pendingPhotos : [];

  var entry = {
    id: 'pht_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    dataUrl: dataUrl,
    caption: String(caption || '').trim(),
    uploadedByRole: String(actorRole || 'staff').toUpperCase(),
    uploadedAt: new Date().toISOString()
  };

  if (String(actorRole).toLowerCase() === 'admin') {
    entry.approvedAt = new Date().toISOString();
    ord.photos.push(entry);
    markPhotoIdResolved(entry.id);
  } else {
    ord.pendingPhotos.push(entry);
  }

  ord.photoCount = (ord.photos || []).length;
  ord.pendingPhotoCount = (ord.pendingPhotos || []).length;
  writeJSON(KEYS.ORDERS, state.orders);
  pushOrderPhotosToCloud(ord);
  pushOrderToCloud(ord);
  if (String(actorRole || '').toLowerCase() !== 'admin') {
    var whoCap = String(actorRole || 'Staff').toLowerCase() === 'rider' ? 'Rider' : 'Employee';
    showRoleNotification('admin', '📷 ' + whoCap + ' Uploaded Photo (' + orderId + ')', (entry.caption ? entry.caption : (whoCap + ' uploaded a garment photo for approval.')), { orderId: orderId, eventType: 'photo_uploaded' });
  }
  return true;
}

function approvePendingPhoto(orderId, photoId) {
  var ord = state.orders.find(function (o) { return o.orderId === orderId; });
  if (!ord) return false;
  ord.pendingPhotos = Array.isArray(ord.pendingPhotos) ? ord.pendingPhotos : [];
  ord.photos = Array.isArray(ord.photos) ? ord.photos : [];
  ord.resolvedPhotoIds = Array.isArray(ord.resolvedPhotoIds) ? ord.resolvedPhotoIds : [];

  var idx = ord.pendingPhotos.findIndex(function (p) { return p && p.id === photoId; });
  var item = idx !== -1 ? ord.pendingPhotos.splice(idx, 1)[0] : null;

  markPhotoIdResolved(photoId);
  if (ord.resolvedPhotoIds.indexOf(photoId) === -1) ord.resolvedPhotoIds.push(photoId);

  if (item) {
    item.approvedAt = new Date().toISOString();
    if (!ord.photos.some(function (ap) { return ap && ap.id === photoId; })) {
      ord.photos.push(item);
    }
  }
  sanitizeOrderPendingPhotos(ord);
  ord.photoCount = (ord.photos || []).length;
  ord.pendingPhotoCount = (ord.pendingPhotos || []).length;
  writeJSON(KEYS.ORDERS, state.orders);
  pushOrderPhotosToCloud(ord);
  pushOrderToCloud(ord);
  return true;
}

function rejectPendingPhoto(orderId, photoId) {
  var ord = state.orders.find(function (o) { return o.orderId === orderId; });
  if (!ord) return false;
  ord.pendingPhotos = Array.isArray(ord.pendingPhotos) ? ord.pendingPhotos : [];
  ord.resolvedPhotoIds = Array.isArray(ord.resolvedPhotoIds) ? ord.resolvedPhotoIds : [];

  markPhotoIdResolved(photoId);
  if (ord.resolvedPhotoIds.indexOf(photoId) === -1) ord.resolvedPhotoIds.push(photoId);
  ord.pendingPhotos = ord.pendingPhotos.filter(function (p) { return p && p.id !== photoId; });
  sanitizeOrderPendingPhotos(ord);

  ord.photoCount = (ord.photos || []).length;
  ord.pendingPhotoCount = (ord.pendingPhotos || []).length;
  writeJSON(KEYS.ORDERS, state.orders);
  pushOrderPhotosToCloud(ord);
  pushOrderToCloud(ord);
  return true;
}

function removeApprovedPhoto(orderId, photoId) {
  var ord = state.orders.find(function (o) { return o.orderId === orderId; });
  if (!ord || !Array.isArray(ord.photos)) return false;
  var before = ord.photos.length;
  ord.photos = ord.photos.filter(function (p) { return p && p.id !== photoId; });
  if (ord.photos.length === before) return false;
  markPhotoIdResolved(photoId);
  ord.photoCount = (ord.photos || []).length;
  ord.pendingPhotoCount = (ord.pendingPhotos || []).length;
  writeJSON(KEYS.ORDERS, state.orders);
  pushOrderPhotosToCloud(ord);
  pushOrderToCloud(ord);
  return true;
}

function buildStaffPhotoUploaderHtml(ord, roleLabel) {
  var pendingCnt = Array.isArray(ord.pendingPhotos) ? ord.pendingPhotos.length : 0;
  var approvedCnt = Array.isArray(ord.photos) ? ord.photos.length : 0;
  var draft = pendingOrderPhotoDrafts[ord.orderId] || {};
  return (
    '<div style="margin-top:10px;padding:10px;background:var(--pearl);border:1px solid var(--border);border-radius:10px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;">' +
        '<span style="font-size:12px;font-weight:800;">📷 Garment Damage / Condition Photo</span>' +
        '<span style="font-size:11px;color:var(--muted);font-weight:700;">Pending: ' + pendingCnt + ' • Approved: ' + approvedCnt + '</span>' +
      '</div>' +
      '<div style="font-size:11px;color:var(--muted);margin-bottom:6px;">Photo goes to Admin first for check &amp; approval before customer sees it.</div>' +
      '<input type="file" accept="image/*" class="form-input" style="padding:6px;font-size:12px;margin-bottom:6px;" data-order-photo-file="' + esc(ord.orderId) + '" />' +
      (draft.dataUrl
        ? '<div style="margin-bottom:6px;display:flex;align-items:center;gap:8px;">' +
            '<img src="' + esc(draft.dataUrl) + '" alt="Preview" style="width:52px;height:52px;object-fit:cover;border-radius:8px;border:1px solid var(--border);" />' +
            '<span style="font-size:11px;color:var(--royal-deep);font-weight:700;">Photo ready to send for Admin approval</span>' +
          '</div>'
        : '') +
      '<div style="display:flex;gap:6px;">' +
        '<input type="text" class="form-input" style="padding:7px 9px;font-size:12px;" placeholder="Note (e.g. torn hem / burn / stain)" value="' + esc(draft.caption || '') + '" data-order-photo-cap="' + esc(ord.orderId) + '" />' +
        '<button type="button" class="btn btn-royal btn-sm" style="white-space:nowrap;" data-upload-order-photo="' + esc(ord.orderId) + '" data-photo-role="' + esc(roleLabel) + '">Send to Admin</button>' +
      '</div>' +
    '</div>'
  );
}

var STAFF_I18N = {
  hi: {
    lang_label: 'भाषा',
    emp_badge: 'वेंडर पोर्टल',
    r_badge: 'राइडर पोर्टल',
    emp_pending: '⏳ बाकी काम',
    emp_history: '📜 इतिहास (15 दिन)',
    emp_no_pending: 'अभी कोई बाकी ऑर्डर नहीं है।',
    emp_no_history: 'पिछले 15 दिनों में कोई पूरा हुआ ऑर्डर नहीं है।',
    emp_reached: '✓ प्राप्त हो गया',
    emp_done_badge: '✓ पूरा हो गया',
    emp_waiting_recv: '📦 प्राप्ति की पुष्टि बाकी',
    emp_need_recv_first: 'पहले ऊपर "कपड़े मिल गए" बटन दबाकर रिसीट कन्फर्म करें।',
    emp_recv_ok_btn: '✓ कपड़े मिल गए (गिनती सही है)',
    emp_recv_prob_btn: '⚠️ गिनती कम / समस्या',
    emp_recv_prob_ph: 'वास्तविक गिनती या समस्या लिखें',
    emp_recv_prob_send: 'एडमिन को रिपोर्ट भेजें',
    emp_bag_wait: 'तुरंत पिकअप बैग',
    emp_pieces_lbl: 'कुल कपड़े',
    emp_working: '🧼 काम चालू',
    emp_done_btn: '✅ तैयार है (Ready)',
    emp_status_ready: '✅ तैयार • दुकान वापसी की प्रतीक्षा',
    emp_status_completed: '🏁 दुकान पर प्राप्त हो गया',
    emp_status_pending: '⏳ बाकी काम',
    emp_photo_title: '📷 धुलाई से पहले नुकसान / दाग रिपोर्ट',
    emp_photo_open: 'खोलें ▾',
    emp_photo_choose: 'कैमरा या गैलरी से फोटो चुनें',
    emp_photo_change: 'फोटो बदलें',
    emp_photo_ready: 'फोटो तैयार है',
    emp_photo_ph: 'नुकसान या दाग लिखें',
    emp_photo_send: 'एडमिन को भेजें',
    emp_chip_torn: 'फटा हुआ',
    emp_chip_stain: 'पक्का दाग',
    emp_chip_color: 'रंग छूटने का खतरा',
    emp_chip_button: 'बटन टूटा',
    emp_toast_working: 'काम चालू दर्ज किया गया!',
    emp_toast_done: 'ऑर्डर तैयार दर्ज किया गया!',
    emp_toast_reverted: 'वापस प्रोसेसिंग (Working) में भेजा गया!',
    emp_ready_delay_msg: 'तैयार (Ready) कन्फर्म हो रहा है:',
    emp_ready_delay_sub: '30 सेकंड तक किसी को नोटिफिकेशन नहीं जाएगा। गलती से क्लिक हुआ तो नीचे वापस दबाएं।',
    emp_ready_delay_toast: '30 सेकंड का टाइमर चालू — 30s बाद सबको नोटिफिकेशन जाएगा!',
    emp_revert_working_btn: 'वापस काम चालू (Working) करें',
    emp_revert_confirm_title: '↩️ वापस प्रोसेसिंग में भेजें?',
    emp_revert_confirm_desc: 'क्या आप ऑर्डर {ORDER} को वापस "काम चालू (In Processing)" में डालना चाहते हैं? यह एडमिन, राइडर और ग्राहक सभी के पास अपडेट हो जाएगा।',
    emp_revert_confirm_ok: '✓ हाँ, वापस प्रोसेसिंग में डालें',
    emp_toast_recv_ok: 'कपड़ों की प्राप्ति और 18 घंटे का टाइमर चालू!',
    emp_toast_prob_sent: 'समस्या की रिपोर्ट एडमिन को भेज दी गई!',
    emp_notif_handover_title: '🤝 नया ऑर्डर प्राप्त हुआ',
    emp_notif_handover_body: 'राइडर ने ऑर्डर आपको सौंप दिया है — कृपया गिनती जांचें।',
    r_nav_queue: 'ड्यूटी',
    r_nav_active: 'चालू ऑर्डर',
    r_nav_done: 'इतिहास (15 दिन)',
    r_duty_on: 'ड्यूटी चालू',
    r_duty_off: 'ड्यूटी बंद',
    r_duty_sub_on: 'लाइव लोकेशन चालू • सभी नए ऑर्डर मैप पर दिख रहे हैं',
    r_duty_sub_off: 'नए ऑर्डर और लाइव मैप देखने के लिए बटन चालू करें',
    r_flash_on: 'ड्यूटी चालू हो गई!',
    r_gps_checking: 'लोकेशन की जांच हो रही है...',
    r_gps_required: 'लोकेशन चालू किए बिना ड्यूटी चालू नहीं हो सकती। कृपया लोकेशन चालू करें।',
    r_no_new_off: 'ड्यूटी बंद है। लाइव मैप और नए पिकअप देखने के लिए ऊपर वाला बटन चालू करें।',
    r_no_orders: 'अभी इस सूची में कोई ऑर्डर नहीं है।',
    r_no_history: 'पिछले 15 दिनों में कोई डिलीवर ऑर्डर नहीं है।',
    r_view_map: '🗺️ मैप',
    r_view_list: '📋 सूची',
    r_unpicked_cnt: 'बाकी पिकअप',
    r_trip_mode: '🛣️ ट्रिप चुनें',
    r_trip_cancel: '✕ बंद करें',
    r_trip_select_all: 'सभी चुनें',
    r_trip_clear: 'हटाएं',
    r_trip_selected: 'चुने गए',
    r_trip_open_maps: '🗺️ Google Maps में रूट खोलें',
    r_trip_part: 'ट्रिप',
    r_tap_pin_hint: 'किसी भी ऑर्डर पिन पर टैप करें या एक साथ ट्रिप चुनें',
    r_call: '📞 कॉल',
    r_wa: '💬 व्हाट्सएप',
    r_map: '🗺️ गूगल मैप्स',
    r_map_sakura: '🗺️ वापस सकुरा मैप',
    r_return_sakura_btn: '🗺️ वापस सकुरा दुकान का रास्ता खोलें',
    r_start_btn: '🚀 पिकअप शुरू करें',
    r_next_btn: '▶ अगला चरण खोलें',
    r_instant_bag: 'तुरंत पिकअप बैग',
    r_pieces_title: 'कुल कितने कपड़े लिए? (सिर्फ गिनती चुनें)',
    r_pieces_unit: 'कपड़े',
    r_step_1_title: 'चरण 1 • ग्राहक के घर निकलें',
    r_step_1_btn: '🛵 मैं निकल रहा हूँ (लाइव चालू)',
    r_step_2_title: 'चरण 2 • क्या आप ग्राहक के पते पर पहुँच गए?',
    r_step_2_btn: 'मैं लोकेशन पर पहुँच गया',
    r_step_3_title: 'चरण 3 • कपड़ों की जांच (फोटो)',
    r_step_3_nodmg: '✅ कोई नुकसान नहीं (बिना फोटो आगे बढ़ें)',
    r_step_3_dmg: '📷 नुकसान या दाग है (फोटो डालें)',
    r_step_3_continue: '✓ आगे बढ़ें',
    r_step_3_choose: 'कैमरा या गैलरी से फोटो चुनें',
    r_step_3_change: 'फोटो बदलें',
    r_step_3_ready: '✓ फोटो तैयार है',
    r_step_3_ph: 'कटा, जला या दाग लिखें (वैकल्पिक)',
    r_step_3_send: 'फोटो सहेजें और आगे बढ़ें',
    r_step_3_need_photo: 'कृपया पहले नुकसान की फोटो चुनें या खींचें।',
    r_step_3_sent: 'फोटो एडमिन को भेज दी गई!',
    r_photo_prep: 'फोटो तैयार हो रही है...',
    r_photo_err: 'फोटो में त्रुटि आई — कृपया दोबारा प्रयास करें।',
    r_step_4_title: 'चरण 4 • कपड़े उठाने की पुष्टि करें',
    r_step_4_btn: '📦 हाँ, कपड़े उठा लिए',
    r_step_5_title: 'चरण 5 • वेंडर को सौंपें (डबल जांच)',
    r_step_5_btn: '🤝 डबल जांच करके सौंपें',
    r_step_5_checked: '✓ जांच हो गई',
    r_step_5_check: 'जांचें',
    r_step_5_emp_ph: 'वेंडर / एम्प्लॉई आईडी (जैसे VENDOR-01)',
    r_step_5_need_emp: 'कृपया पहले वेंडर आईडी दर्ज करें।',
    r_step_5_need_all: 'कृपया पहले सभी कपड़ों की जांच करके टिक करें!',
    r_step_5_bag_handover: 'तुरंत पिकअप बैग सौंपना',
    r_step_5b_title: 'चरण 5B • वेंडर से साफ कपड़े वापस लेना (डबल जांच)',
    r_with_vendor_title: '🤝 वेंडर को सौंप दिया गया',
    r_vendor_wait_recv_sub: 'वेंडर पोर्टल में ऑर्डर भेज दिया गया है। वेंडर के रिसीट कन्फर्म करने और सफाई पूरी होने का इंतज़ार करें।',
    r_vendor_working_sub: 'वेंडर ने कपड़े प्राप्त कर लिए हैं और काम चालू है। तैयार होते ही वापसी का विकल्प खुल जाएगा।',
    r_with_vendor_close_btn: '✓ ठीक है, वापस ऑर्डर्स पर जाएं',
    r_status_await_recv: 'रिसीव बाकी',
    r_vendor_not_received_msg: '🔒 वेंडर ने अभी रिसीव कन्फर्म नहीं किया है',
    r_step_5_choose_vendor: 'किस वेंडर को कपड़े सौंपे? (चुनें)',
    r_step_5b_ready_banner: 'वेंडर ने कपड़े तैयार कर दिए हैं:',
    r_step_5b_btn: '✓ डबल जांच कर ली — वेंडर से कपड़े उठा लिए',
    r_step_5c_title: 'चरण 5C • ग्राहक को डिलीवरी के लिए निकलें',
    r_step_5c_hint: 'यह स्लाइड करने के बाद ही ग्राहक को आपकी लाइव लोकेशन और Out for Delivery मैसेज दिखेगा।',
    bp_slide_start_delivery: 'स्लाइड करें • डिलीवरी के लिए निकलें',
    r_out_for_del_toast: '🛵 डिलीवरी शुरू! ग्राहक को लाइव ट्रैकिंग भेज दी गई।',
    r_step_6_title: 'चरण 6 • ग्राहक को डिलीवरी और भुगतान',
    r_step_6_btn: '✅ हाँ, डिलीवर हो गया',
    r_collect_cash_lbl: 'ग्राहक से लेने हैं',
    r_paid_already: '✅ भुगतान पहले से हो चुका है',
    r_mark_paid_cash: '💵 नकद (Cash) मिला',
    r_mark_paid_upi: '📱 UPI मिला',
    r_done_msg: '🎉 यह ऑर्डर पूरा डिलीवर हो चुका है!',
    r_confirm_handover_title: '🤝 डबल जांच के साथ हैंडओवर',
    r_confirm_handover_ok: '✓ हाँ, हैंडओवर पक्का करें',
    r_confirm_handover_done: 'हैंडओवर पूरा हो गया!',
    r_notif_new_pickup: '🆕 नया पिकअप ऑर्डर',
    st_pickup_req: 'पिकअप बाकी',
    st_picked_up: 'कपड़े उठा लिए गए',
    st_processing: 'वेंडर के पास सफ़ाई में',
    st_ready: 'डिलीवरी के लिए तैयार',
    st_delivered: 'डिलीवर हो गया',
    st_cancelled: 'रद्द किया गया',
    acc_back: '← वापस जाएं',
    acc_badge_rider: 'राइडर खाता',
    acc_badge_emp: 'वेंडर खाता',
    acc_title_rider: 'सकुरा — राइडर खाता',
    acc_title_emp: 'सकुरा — वेंडर खाता',
    acc_active_q: 'सक्रिय ऑर्डर',
    acc_pending_photos: 'लंबित फोटो जांच',
    acc_theme: 'थीम चुनें',
    acc_theme_sub: 'हल्की या गहरी थीम बदलें',
    acc_light: '☀️ हल्की',
    acc_dark: '🌙 गहरी',
    acc_lang_title: 'भाषा चुनें',
    acc_lang_sub: 'हिंदी या अंग्रेज़ी बदलें',
    acc_controls: 'त्वरित विकल्प',
    acc_sync: '🔄 ऑर्डर अभी सिंक करें',
    acc_logout: '🚪 लॉगआउट करें',
    bp_today_done: 'आज पूरे हुए',
    bp_step_go: 'निकलें',
    bp_step_arr: 'पहुँचे',
    bp_step_pick: 'पिकअप',
    bp_step_ho: 'वेंडर',
    bp_step_del: 'डिलीवरी',
    bp_geo_locked_cust: 'ग्राहक की लोकेशन के 120 मीटर के अंदर पहुँचने पर ही अगला स्टेप खुलेगा',
    bp_geo_locked_shop: 'सकुरा दुकान के 150 मीटर के अंदर पहुँचने पर ही वापसी पुष्टि खुलेगी',
    bp_geo_unlocked: 'आप लोकेशन पर पहुँच चुके हैं — अब स्लाइड करें!',
    bp_geo_no_gps: 'लाइव लोकेशन (GPS) नहीं मिल रही। कृपया GPS चालू करें और रिफ्रेश दबाएं।',
    bp_geo_away: 'दूर हैं',
    bp_geo_at_spot: 'लोकेशन पर हैं',
    bp_geo_refresh: '🔄 GPS जांचें',
    bp_geo_nav: '🗺️ रास्ता खोलें',
    bp_geo_verifying: 'लाइव GPS लोकेशन की जांच हो रही है...',
    bp_geo_too_far_toast: 'अभी आप लोकेशन से दूर हैं! 120 मीटर के अंदर पहुँचने के बाद ही आगे बढ़ सकते हैं।',
    bp_geo_shop_far_toast: 'अभी आप सकुरा दुकान से दूर हैं! दुकान के 150 मीटर के अंदर पहुँचें।',
    bp_slide_start: 'स्लाइड करें • पिकअप शुरू करें',
    bp_slide_arrived: 'स्लाइड करें • लोकेशन पर पहुँच गया',
    bp_slide_locked: '🔒 पहले लोकेशन पर पहुँचें (120m)',
    bp_slide_locked_shop: '🔒 पहले सकुरा दुकान पहुँचें (150m)',
    bp_slide_picked: 'स्लाइड करें • कपड़े उठा लिए',
    bp_slide_del_arrived: 'स्लाइड करें • डिलीवरी लोकेशन पर पहुँच गया',
    bp_slide_delivered: 'स्लाइड करें • ऑर्डर डिलीवर हो गया',
    bp_step_6a_title: 'चरण 6A • डिलीवरी के लिए ग्राहक के घर पहुँचें',
    bp_del_arrived_toast: 'डिलीवरी लोकेशन पर पहुँचने की पुष्टि हो गई! ग्राहक को सूचना भेज दी गई।'
  },
  en: {
    lang_label: 'Language',
    emp_badge: 'VENDOR PORTAL',
    r_badge: 'RIDER PORTAL',
    emp_pending: '⏳ Pending Work',
    emp_history: '📜 History (15 Days)',
    emp_no_pending: 'No pending orders right now.',
    emp_no_history: 'No completed orders in the last 15 days.',
    emp_reached: '✓ Received',
    emp_done_badge: '✓ Completed',
    emp_waiting_recv: '📦 Confirm Receipt',
    emp_need_recv_first: 'Tap "Received (Count OK)" above first to confirm receipt.',
    emp_recv_ok_btn: '✓ Received (Count OK)',
    emp_recv_prob_btn: '⚠️ Count Mismatch / Issue',
    emp_recv_prob_ph: 'Enter actual count or issue note',
    emp_recv_prob_send: 'Report Issue to Admin',
    emp_bag_wait: 'Instant Pickup Bag',
    emp_pieces_lbl: 'Total Pieces',
    emp_working: '🧼 Working',
    emp_done_btn: '✅ Ready',
    emp_status_ready: '✅ Ready • Waiting for Shop Return',
    emp_status_completed: '🏁 Received Back at Shop',
    emp_status_pending: '⏳ Pending',
    emp_photo_title: '📷 Pre-Wash Damage / Stain Report',
    emp_photo_open: 'Tap to open ▾',
    emp_photo_choose: 'Choose Camera / Gallery Photo',
    emp_photo_change: 'Change Photo',
    emp_photo_ready: 'Photo ready',
    emp_photo_ph: 'Describe tear, stain, or color risk',
    emp_photo_send: 'Send to Admin',
    emp_chip_torn: 'Torn',
    emp_chip_stain: 'Hard Stain',
    emp_chip_color: 'Color Risk',
    emp_chip_button: 'Missing Button',
    emp_toast_working: 'Marked In Processing!',
    emp_toast_done: 'Marked Ready!',
    emp_toast_reverted: 'Reverted back to In Processing!',
    emp_ready_delay_msg: 'Confirming Ready in:',
    emp_ready_delay_sub: 'No notification sent for 30s. Tap below if marked Ready by mistake.',
    emp_ready_delay_toast: '30s timer started — notifications will send after 30s!',
    emp_revert_working_btn: 'Back to Working (Cancel Ready)',
    emp_revert_confirm_title: '↩️ Revert to In Processing?',
    emp_revert_confirm_desc: 'Move order {ORDER} back to "In Processing"? This will update Admin, Rider, and Customer immediately.',
    emp_revert_confirm_ok: '✓ Yes, Move Back to Processing',
    emp_toast_recv_ok: 'Receipt confirmed! 18h Express timer started.',
    emp_toast_prob_sent: 'Issue report sent to Admin!',
    emp_notif_handover_title: '🤝 New Order Handed Over',
    emp_notif_handover_body: 'Rider handed over an order to you — please verify count.',
    r_nav_queue: 'Duty',
    r_nav_active: 'Active',
    r_nav_done: 'History (15d)',
    r_duty_on: 'ON DUTY',
    r_duty_off: 'OFF DUTY',
    r_duty_sub_on: 'Live GPS active • Pending pickups on map',
    r_duty_sub_off: 'Turn ON switch to open live map & new pickups',
    r_flash_on: 'You are ON DUTY!',
    r_gps_checking: 'Checking GPS location...',
    r_gps_required: 'Cannot go ON DUTY without GPS. Please enable Location.',
    r_no_new_off: 'You are OFF DUTY. Turn ON the switch above to see live map and new pickups.',
    r_no_orders: 'No orders in this list right now.',
    r_no_history: 'No delivered orders in the last 15 days.',
    r_view_map: '🗺️ Map',
    r_view_list: '📋 List',
    r_unpicked_cnt: 'Pending',
    r_trip_mode: '🛣️ Select Trip',
    r_trip_cancel: '✕ Done',
    r_trip_select_all: 'Select All',
    r_trip_clear: 'Clear',
    r_trip_selected: 'selected',
    r_trip_open_maps: '🗺️ Open Route in Google Maps',
    r_trip_part: 'Trip',
    r_tap_pin_hint: 'Tap any pin for customer details, or tap Select Trip for multi-stop route',
    r_call: '📞 Call',
    r_wa: '💬 WhatsApp',
    r_map: '🗺️ Google Maps',
    r_map_sakura: '🗺️ Back to Sakura',
    r_return_sakura_btn: '🗺️ Navigate Back to Sakura Shop',
    r_start_btn: '🚀 Start Pickup',
    r_next_btn: '▶ Open Next Step',
    r_instant_bag: 'Instant Doorstep Pickup',
    r_pieces_title: 'Total Garments Picked Up (Just tap count)',
    r_pieces_unit: 'pcs',
    r_step_1_title: 'Step 1 • Head to Customer',
    r_step_1_btn: '🛵 Start Live GPS & Head to Pickup',
    r_step_2_title: 'Step 2 • Reached Customer Location?',
    r_step_2_btn: 'Arrived at Location',
    r_step_3_title: 'Step 3 • Garment Condition Check',
    r_step_3_nodmg: '✅ No Damage (Continue without photo)',
    r_step_3_dmg: '📷 Has Damage / Stain (Add Photo)',
    r_step_3_continue: '✓ Continue',
    r_step_3_choose: 'Choose Camera / Gallery Photo',
    r_step_3_change: 'Change Photo',
    r_step_3_ready: '✓ Photo ready',
    r_step_3_ph: 'Describe tear, burn, or stain (Optional)',
    r_step_3_send: 'Save Photo & Continue',
    r_step_3_need_photo: 'Please capture or select a photo first.',
    r_step_3_sent: 'Photo sent to Admin!',
    r_photo_prep: 'Preparing photo...',
    r_photo_err: 'Could not process photo. Please try again.',
    r_step_4_title: 'Step 4 • Confirm Pickup',
    r_step_4_btn: '📦 Mark Picked Up',
    r_step_5_title: 'Step 5 • Double-Verify Handover to Vendor',
    r_step_5_btn: '🤝 Double-Check & Handover',
    r_step_5_checked: '✓ Checked',
    r_step_5_check: 'Check',
    r_step_5_emp_ph: 'Vendor ID (e.g. VENDOR-01)',
    r_step_5_need_emp: 'Please enter a Vendor ID first.',
    r_step_5_need_all: 'Please check all garments first!',
    r_step_5_bag_handover: 'Instant Pickup Bag Handover',
    r_step_5b_title: 'Step 5B • Double-Check Return from Vendor',
    r_with_vendor_title: '🤝 Handed Over to Vendor',
    r_vendor_wait_recv_sub: 'Order sent to Vendor Portal. Waiting for Vendor to confirm receipt and complete cleaning.',
    r_vendor_working_sub: 'Vendor has confirmed receipt and is cleaning the garments. Shop Return will unlock once Vendor marks Ready.',
    r_with_vendor_close_btn: '✓ OK, Back to Orders',
    r_status_await_recv: 'Awaiting Receipt',
    r_vendor_not_received_msg: '🔒 Vendor has not confirmed receipt yet',
    r_step_5_choose_vendor: 'Select Vendor for Handover:',
    r_step_5b_ready_banner: 'Ready for pickup from Vendor:',
    r_step_5b_btn: '✓ Double-Checked — Picked Up from Vendor',
    r_step_5c_title: 'Step 5C • Head Out for Customer Delivery',
    r_step_5c_hint: 'Customer live tracking & Out for Delivery alert start ONLY after you slide below.',
    bp_slide_start_delivery: 'Slide to Start Delivery (Live GPS)',
    r_out_for_del_toast: '🛵 Out for Delivery! Live tracking sent to customer.',
    r_step_6_title: 'Step 6 • Doorstep Delivery & Payment',
    r_step_6_btn: '✅ Mark Delivered',
    r_collect_cash_lbl: 'Collect from Customer',
    r_paid_already: '✅ Already Paid',
    r_mark_paid_cash: '💵 Paid Cash',
    r_mark_paid_upi: '📱 Paid UPI',
    r_done_msg: '🎉 This order has been delivered!',
    r_confirm_handover_title: '🤝 Double-Verification Handover',
    r_confirm_handover_ok: '✓ Confirm Handover',
    r_confirm_handover_done: 'Handover confirmed!',
    r_notif_new_pickup: '🆕 New Pickup Order',
    st_pickup_req: 'Pickup Pending',
    st_picked_up: 'Picked Up',
    st_processing: 'With Vendor',
    st_ready: 'Ready for Delivery',
    st_delivered: 'Delivered',
    st_cancelled: 'Canceled',
    acc_back: '← Back',
    acc_badge_rider: 'RIDER ACCOUNT',
    acc_badge_emp: 'VENDOR ACCOUNT',
    acc_title_rider: 'Sakura — Rider Account',
    acc_title_emp: 'Sakura — Vendor Account',
    acc_active_q: 'Active Queue',
    acc_pending_photos: 'Pending Photo Checks',
    acc_theme: 'Theme Mode',
    acc_theme_sub: 'Switch between Light and Dark theme',
    acc_light: '☀️ Light',
    acc_dark: '🌙 Dark',
    acc_lang_title: 'Language',
    acc_lang_sub: 'Switch between Hindi and US English',
    acc_controls: 'Quick Staff Controls',
    acc_sync: '🔄 Sync Orders Now',
    acc_logout: '🚪 Log Out',
    bp_today_done: 'Done Today',
    bp_step_go: 'Start',
    bp_step_arr: 'Arrive',
    bp_step_pick: 'Pick Up',
    bp_step_ho: 'Vendor',
    bp_step_del: 'Deliver',
    bp_geo_locked_cust: 'Move within 120m of customer location to unlock the next step',
    bp_geo_locked_shop: 'Move within 150m of Sakura Shop to confirm shop return',
    bp_geo_unlocked: 'Location verified — slide below to continue!',
    bp_geo_no_gps: 'Waiting for live GPS signal. Turn ON GPS and tap Refresh GPS.',
    bp_geo_away: 'away',
    bp_geo_at_spot: 'At Location',
    bp_geo_refresh: '🔄 Refresh GPS',
    bp_geo_nav: '🗺️ Navigate',
    bp_geo_verifying: 'Verifying live GPS distance...',
    bp_geo_too_far_toast: 'You are too far from the location! Reach within 120m to proceed.',
    bp_geo_shop_far_toast: 'You are too far from Sakura Shop! Reach within 150m to confirm return.',
    bp_slide_start: 'Slide to Start Pickup',
    bp_slide_arrived: 'Slide to Mark Arrived',
    bp_slide_locked: '🔒 Reach within 120m to Unlock',
    bp_slide_locked_shop: '🔒 Reach Sakura Shop (150m) to Unlock',
    bp_slide_picked: 'Slide to Mark Picked Up',
    bp_slide_del_arrived: 'Slide • Reached for Delivery',
    bp_slide_delivered: 'Slide to Mark Delivered',
    bp_step_6a_title: 'Step 6A • Reach Customer Doorstep for Delivery',
    bp_del_arrived_toast: 'Delivery arrival verified! Customer notified.'
  }
};

function tEmp(k) {
  var lang = getPersonalPortalLang('employee');
  return (STAFF_I18N[lang] && STAFF_I18N[lang][k]) || STAFF_I18N.en[k] || k;
}

function tRider(k) {
  var lang = getPersonalPortalLang('rider');
  return (STAFF_I18N[lang] && STAFF_I18N[lang][k]) || STAFF_I18N.en[k] || k;
}

function translateStatusForRole(status, role) {
  var fn = (role === 'rider') ? tRider : tEmp;
  if (status === 'Pickup Requested') return fn('st_pickup_req');
  if (status === 'Picked Up') return fn('st_picked_up');
  if (status === 'In Processing') return fn('st_processing');
  if (status === 'Ready for Delivery') return fn('st_ready');
  if (status === 'Delivered') return fn('st_delivered');
  if (status === 'Cancelled') return fn('st_cancelled');
  return status || '';
}

function buildCompactPortalLangToggle(portalName) {
  var curLang = getPersonalPortalLang(portalName === 'rider' ? 'rider' : 'employee');
  return (
    '<div class="theme-seg" style="flex-shrink:0;" aria-label="Language">' +
      '<button type="button" class="theme-seg-btn' + (curLang === 'hi' ? ' active' : '') + '" style="padding:4px 8px;font-size:11px;" data-set-portal-lang="' + portalName + '::hi">हिन्दी</button>' +
      '<button type="button" class="theme-seg-btn' + (curLang === 'en' ? ' active' : '') + '" style="padding:4px 8px;font-size:11px;" data-set-portal-lang="' + portalName + '::en">English</button>' +
    '</div>'
  );
}

window.staffAccountOpen = false;

var adminPowerPanelExpanded = false;

function openStaffAccountView() {
  window.staffAccountOpen = true;
  adminPowerPanelExpanded = false;
  var portalBody = document.getElementById('staff-portal-body');
  var accPane = document.getElementById('staff-account-pane');
  if (portalBody) portalBody.style.display = 'none';
  if (!accPane) return;
  accPane.style.display = 'block';
  if (typeof syncAdminBottomNavUI === 'function') syncAdminBottomNavUI();
  if (typeof syncRiderBottomNavUI === 'function') syncRiderBottomNavUI();
  if (typeof syncEmployeeBottomNavUI === 'function') syncEmployeeBottomNavUI();

  var roleName = (state.staffRole || 'STAFF').toUpperCase();
  var pendingPhotosTotal = 0;
  for (var i = 0; i < state.orders.length; i++) {
    if (Array.isArray(state.orders[i].pendingPhotos)) {
      pendingPhotosTotal += state.orders[i].pendingPhotos.length;
    }
  }
  var activeOrdersCount = state.orders.filter(function (o) {
    return o.status !== 'Delivered' && o.status !== 'Cancelled';
  }).length;

  if (state.staffRole === 'admin') {
    var ridersCnt = (typeof getConfiguredRidersList === 'function') ? getConfiguredRidersList().length : 0;
    var vendorsCnt = (typeof getConfiguredVendorsList === 'function') ? getConfiguredVendorsList().length : 0;
    accPane.innerHTML =
      '<div class="admin-acc-hero">' +
        '<div class="admin-acc-hero-top">' +
          '<div style="display:flex;align-items:center;gap:12px;min-width:0;flex:1;">' +
            '<img data-sakura-logo src="' + esc(window.SAKURA_ACTIVE_LOGO) + '" alt="Sakura" class="sakura-logo-img" style="width:50px;height:50px;flex-shrink:0;border:2px solid rgba(147,197,253,0.7);" />' +
            '<div style="min-width:0;">' +
              '<div style="font-size:17px;font-weight:900;letter-spacing:-0.015em;color:#FFFFFF;">🛡️ Admin Account Center</div>' +
              '<div style="font-size:12px;color:#BFDBFE;margin-top:2px;">Sakura Dry Cleaners • Master Control</div>' +
            '</div>' +
          '</div>' +
          '<button type="button" id="staff-acc-sync-btn" class="btn btn-sm" style="background:rgba(255,255,255,0.14);color:#FFFFFF;border:1px solid rgba(255,255,255,0.28);padding:8px 12px;font-size:12px;font-weight:800;white-space:nowrap;">🔄 Sync</button>' +
        '</div>' +
        '<div class="admin-acc-hero-stats">' +
          '<div class="admin-acc-stat-pill">' +
            '<div class="admin-acc-stat-num">' + activeOrdersCount + '</div>' +
            '<div class="admin-acc-stat-lbl">Active Orders</div>' +
          '</div>' +
          '<div class="admin-acc-stat-pill">' +
            '<div class="admin-acc-stat-num">' + ridersCnt + '</div>' +
            '<div class="admin-acc-stat-lbl">Riders</div>' +
          '</div>' +
          '<div class="admin-acc-stat-pill">' +
            '<div class="admin-acc-stat-num">' + vendorsCnt + '</div>' +
            '<div class="admin-acc-stat-lbl">Vendors</div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="theme-switcher-card" style="margin-bottom:14px;padding:14px 16px;border-radius:16px;">' +
        '<div>' +
          '<div style="font-size:15px;font-weight:900;">Theme Mode</div>' +
          '<div style="font-size:12px;color:var(--muted);margin-top:2px;">Switch Light or Dark appearance</div>' +
        '</div>' +
        '<div class="theme-seg">' +
          '<button type="button" class="theme-seg-btn' + (state.theme !== 'dark' ? ' active' : '') + '" data-set-theme="light">☀️ Light</button>' +
          '<button type="button" class="theme-seg-btn' + (state.theme === 'dark' ? ' active' : '') + '" data-set-theme="dark">🌙 Dark</button>' +
        '</div>' +
      '</div>' +

      '<div class="admin-power-shell">' +
        '<button type="button" id="toggle-admin-power-btn" class="admin-power-toggle-btn">' +
          '<div>' +
            '<div style="font-size:15.5px;font-weight:900;letter-spacing:-0.01em;">⚡ Admin Power Controls</div>' +
            '<div style="font-size:11.5px;color:#DBEAFE;margin-top:2px;">Shop settings, Riders, Vendors, Cloud, Archive &amp; PINs</div>' +
          '</div>' +
          '<span id="admin-power-arrow" style="font-size:18px;font-weight:900;width:32px;height:32px;border-radius:10px;background:rgba(255,255,255,0.16);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">▾</span>' +
        '</button>' +

        '<div id="admin-power-expand-box" style="display:none;margin-top:14px;padding-top:14px;border-top:1px solid var(--border);flex-direction:column;gap:12px;">' +
          '<div class="admin-power-grid">' +
            '<button type="button" class="admin-power-tile" data-admin-open-controls-tab="branding">' +
              '<div class="admin-power-tile-top"><span class="admin-power-ico tone-blue">🏪</span><span class="admin-power-arrow-chip">→</span></div>' +
              '<div><div class="admin-power-tile-title">Shop &amp; Branding</div><div class="admin-power-tile-sub">Shop pin, logo, offers, website &amp; contact</div></div>' +
            '</button>' +

            '<button type="button" class="admin-power-tile" data-admin-open-controls-tab="roster">' +
              '<div class="admin-power-tile-top"><span class="admin-power-ico tone-green">👥</span><span class="admin-power-arrow-chip">→</span></div>' +
              '<div><div class="admin-power-tile-title">Riders &amp; Vendors</div><div class="admin-power-tile-sub">Add / remove riders, invite codes &amp; pins</div></div>' +
            '</button>' +

            '<button type="button" class="admin-power-tile" data-admin-open-controls-tab="cloud">' +
              '<div class="admin-power-tile-top"><span class="admin-power-ico tone-cyan">☁️</span><span class="admin-power-arrow-chip">→</span></div>' +
              '<div><div class="admin-power-tile-title">Cloud &amp; Backup</div><div class="admin-power-tile-sub">Firebase sync, cache cleaner &amp; backup</div></div>' +
            '</button>' +

            '<button type="button" class="admin-power-tile" data-admin-open-controls-tab="archive">' +
              '<div class="admin-power-tile-top"><span class="admin-power-ico tone-amber">📜</span><span class="admin-power-arrow-chip">→</span></div>' +
              '<div><div class="admin-power-tile-title">Staff Archive</div><div class="admin-power-tile-sub">Permanent vendor &amp; rider work records</div></div>' +
            '</button>' +

            '<button type="button" class="admin-power-tile" data-admin-open-controls-tab="security">' +
              '<div class="admin-power-tile-top"><span class="admin-power-ico tone-purple">🔐</span><span class="admin-power-arrow-chip">→</span></div>' +
              '<div><div class="admin-power-tile-title">PINs &amp; Security</div><div class="admin-power-tile-sub">Role login PINs &amp; blocked phone numbers</div></div>' +
            '</button>' +

            '<button type="button" class="admin-power-tile" id="admin-acc-quick-cache-clean-btn">' +
              '<div class="admin-power-tile-top"><span class="admin-power-ico tone-rose">🧹</span><span class="admin-power-arrow-chip">⚡</span></div>' +
              '<div><div class="admin-power-tile-title">Safe Cache Clean</div><div class="admin-power-tile-sub">1-tap speed refresh with zero data loss</div></div>' +
            '</button>' +
          '</div>' +

          '<div class="admin-power-danger-box">' +
            '<div style="font-size:13.5px;font-weight:900;color:var(--red);margin-bottom:4px;">🗑️ Clear Role History &amp; Logs</div>' +
            '<div style="font-size:12px;color:var(--muted);margin-bottom:10px;line-height:1.45;">Only clears notifications &amp; logs for the selected role. <strong>Customer orders &amp; Permanent Staff Archive stay 100% safe forever.</strong></div>' +
            '<div style="display:flex;gap:8px;align-items:center;">' +
              '<select id="admin-erase-role-select" class="form-select" style="padding:10px 12px;font-size:13px;font-weight:700;flex:1;">' +
                '<option value="rider">🛵 Rider History &amp; Logs</option>' +
                '<option value="employee">🧺 Vendor History &amp; Logs</option>' +
                '<option value="admin">🛡️ Admin Alerts &amp; Logs</option>' +
              '</select>' +
              '<button type="button" id="admin-acc-delete-role-history-btn" class="btn btn-danger btn-sm" style="padding:10px 14px;font-size:13px;white-space:nowrap;">🗑️ Clear</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="card" style="padding:14px;">' +
        '<button type="button" id="staff-logout-btn" class="btn btn-danger btn-block" style="padding:13px;font-size:15px;">🚪 Log Out from Admin</button>' +
      '</div>';
    return;
  }
  var adminPowerHtml = '';

  var isRoleRider = state.staffRole === 'rider';
  var isRoleEmp = state.staffRole === 'employee';
  var tAcc = isRoleRider ? tRider : (isRoleEmp ? tEmp : null);
  var backTxt = tAcc ? tAcc('acc_back') : ('← Back to ' + roleName);
  var badgeTxt = isRoleRider ? tRider('acc_badge_rider') : (isRoleEmp ? tEmp('acc_badge_emp') : (roleName + ' ACCOUNT'));
  var titleTxt = isRoleRider ? tRider('acc_title_rider') : (isRoleEmp ? tEmp('acc_title_emp') : ('Sakura — ' + roleName + ' Account'));
  var activeQLbl = tAcc ? tAcc('acc_active_q') : 'Active Queue';
  var pendPhotoLbl = tAcc ? tAcc('acc_pending_photos') : 'Pending Photo Checks';
  var themeTitle = tAcc ? tAcc('acc_theme') : 'Theme Mode';
  var themeSub = tAcc ? tAcc('acc_theme_sub') : 'Switch between Light and Dark theme';
  var lightLbl = tAcc ? tAcc('acc_light') : '☀️ Light';
  var darkLbl = tAcc ? tAcc('acc_dark') : '🌙 Dark';
  var ctrlTitle = tAcc ? tAcc('acc_controls') : 'Quick Staff Controls';
  var syncLbl = tAcc ? tAcc('acc_sync') : '🔄 Sync Orders & Catalog Now';
  var logoutLbl = tAcc ? tAcc('acc_logout') : '🚪 Log Out';

  var portalLangCardHtml = '';
  if (isRoleRider || isRoleEmp) {
    var pKey = isRoleRider ? 'rider' : 'employee';
    portalLangCardHtml =
      '<div class="theme-switcher-card" style="margin-bottom:12px;padding:14px 16px;border-radius:var(--radius-lg);">' +
        '<div>' +
          '<div style="font-size:14.5px;font-weight:800;">🌐 ' + esc(tAcc('acc_lang_title')) + '</div>' +
          '<div style="font-size:12px;color:var(--muted);">' + esc(tAcc('acc_lang_sub')) + '</div>' +
        '</div>' +
        buildCompactPortalLangToggle(pKey) +
      '</div>';
  }

  accPane.innerHTML =
    '<div class="staff-sticky-back-bar" style="justify-content:center;">' +
      '<span class="royal-badge">' + esc(badgeTxt) + '</span>' +
    '</div>' +
    (function () {
      var curStaffObj = getCurrentLoggedInStaffMemberObj();
      var dispName = curStaffObj ? (curStaffObj.selfName || curStaffObj.name) : titleTxt;
      var hasMyPin = !!(curStaffObj && curStaffObj.pinLat != null && curStaffObj.pinLng != null);
      var myPinMeta = hasMyPin
        ? (sakuraDropPinHtml(13) + ' Pinned on Map (' + Number(curStaffObj.pinLat).toFixed(4) + ', ' + Number(curStaffObj.pinLng).toFixed(4) + ')')
        : 'No map pin set yet — tap Edit Profile to pin your location';
      return (
        '<div class="card card-royal" style="margin-bottom:12px;">' +
          '<div style="display:flex;align-items:center;gap:12px;">' +
            '<img data-sakura-logo src="' + esc(window.SAKURA_ACTIVE_LOGO) + '" alt="Sakura" class="sakura-logo-img" style="width:52px;height:52px;flex-shrink:0;" />' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="font-size:16.5px;font-weight:900;">' + esc(dispName) + '</div>' +
              '<div style="font-size:11.5px;color:var(--muted);margin-top:2px;">' + (curStaffObj && curStaffObj.selfPhone ? ('📞 ' + esc(curStaffObj.selfPhone) + ' • ') : '') + esc(curStaffObj && curStaffObj.addressText ? curStaffObj.addressText : state.settings.address) + '</div>' +
              '<div style="font-size:11.5px;font-weight:800;margin-top:4px;color:' + (hasMyPin ? 'var(--green)' : 'var(--royal-deep)') + ';">' + myPinMeta + '</div>' +
            '</div>' +
          '</div>' +
          '<button type="button" id="staff-open-edit-profile-btn" class="btn btn-royal btn-block btn-sm" style="margin-top:11px;">✏️ Edit Profile &amp; Pin Location</button>'
      );
    })() +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px;">' +
        '<div style="padding:10px;border-radius:10px;background:var(--pearl);border:1px solid var(--border);">' +
          '<div style="font-size:17px;font-weight:900;color:var(--royal-deep);">' + activeOrdersCount + '</div>' +
          '<div style="font-size:11px;color:var(--muted);font-weight:700;">' + esc(activeQLbl) + '</div>' +
        '</div>' +
        '<div style="padding:10px;border-radius:10px;background:var(--pearl);border:1px solid var(--border);">' +
          '<div style="font-size:17px;font-weight:900;color:var(--royal-deep);">' + pendingPhotosTotal + '</div>' +
          '<div style="font-size:11px;color:var(--muted);font-weight:700;">' + esc(pendPhotoLbl) + '</div>' +
        '</div>' +
      '</div>' +
    '</div>' +
    portalLangCardHtml +
    '<div class="theme-switcher-card" style="margin-bottom:12px;padding:14px 16px;border-radius:var(--radius-lg);">' +
      '<div>' +
        '<div style="font-size:14.5px;font-weight:800;">' + esc(themeTitle) + '</div>' +
        '<div style="font-size:12px;color:var(--muted);">' + esc(themeSub) + '</div>' +
      '</div>' +
      '<div class="theme-seg">' +
        '<button type="button" class="theme-seg-btn' + (state.theme !== 'dark' ? ' active' : '') + '" data-set-theme="light">' + esc(lightLbl) + '</button>' +
        '<button type="button" class="theme-seg-btn' + (state.theme === 'dark' ? ' active' : '') + '" data-set-theme="dark">' + esc(darkLbl) + '</button>' +
      '</div>' +
    '</div>' +
    '<div class="card" style="margin-bottom:12px;display:flex;flex-direction:column;gap:8px;">' +
      '<div style="font-size:14px;font-weight:800;">' + esc(ctrlTitle) + '</div>' +
      '<button type="button" id="staff-acc-sync-btn" class="btn btn-outline btn-block btn-sm">' + esc(syncLbl) + '</button>' +
    '</div>' +
    adminPowerHtml +
    '<div class="card">' +
      '<button type="button" id="staff-logout-btn" class="btn btn-danger btn-block">' + esc(logoutLbl) + '</button>' +
    '</div>';
}

function closeStaffAccountView() {
  window.staffAccountOpen = false;
  var portalBody = document.getElementById('staff-portal-body');
  var accPane = document.getElementById('staff-account-pane');
  if (accPane) accPane.style.display = 'none';
  if (portalBody) portalBody.style.display = 'block';
}

var accIconBtn = document.getElementById('staff-account-icon-btn');
if (accIconBtn) {
  accIconBtn.addEventListener('click', function () {
    if (window.staffAccountOpen) closeStaffAccountView();
    else openStaffAccountView();
  });
}

var staffBody = document.getElementById('staff-portal-body');


var pendingRiderConfirmAction = null;

function openRiderStepConfirmModal(cfg) {
  var modal = document.getElementById('modal-rider-confirm');
  var tEl = document.getElementById('rider-confirm-title');
  var dEl = document.getElementById('rider-confirm-desc');
  var listEl = document.getElementById('rider-confirm-checklist-box');
  var okBtn = document.getElementById('rider-confirm-ok-btn');
  if (!modal || !okBtn) return;

  if (tEl) tEl.textContent = cfg.title || 'Confirm Step';
  if (dEl) dEl.innerHTML = cfg.desc || '';
  if (listEl) {
    if (cfg.checklistHtml) {
      listEl.innerHTML = cfg.checklistHtml;
      listEl.style.display = 'block';
    } else {
      listEl.innerHTML = '';
      listEl.style.display = 'none';
    }
  }
  okBtn.textContent = cfg.okLabel || '✓ OK, Confirm';
  okBtn.disabled = !!cfg.requireAllChecked;
  pendingRiderConfirmAction = cfg.onConfirm || null;

  if (cfg.requireAllChecked && listEl) {
    listEl.onchange = function () {
      var boxes = listEl.querySelectorAll('input[type="checkbox"][data-hv-chk]');
      var allOk = true;
      for (var i = 0; i < boxes.length; i++) {
        if (!boxes[i].checked) { allOk = false; break; }
      }
      okBtn.disabled = !allOk;
    };
  } else if (listEl) {
    listEl.onchange = null;
  }

  openModal('modal-rider-confirm');
}

var riderModalOkBtn = document.getElementById('rider-confirm-ok-btn');
if (riderModalOkBtn) {
  riderModalOkBtn.addEventListener('click', function () {
    if (riderModalOkBtn.disabled) return;
    var fn = pendingRiderConfirmAction;
    pendingRiderConfirmAction = null;
    closeModal('modal-rider-confirm');
    if (typeof fn === 'function') fn();
  });
}

setInterval(tickAllExpressClocks, 1000);

document.getElementById('screen-staff').addEventListener('click', function (e) {
  if (e.target.closest('#staff-back-to-queue-btn')) {
    closeStaffAccountView();
    if (state.staffRole === 'admin' && typeof renderAdminPortal === 'function') renderAdminPortal();
    else if (state.staffRole === 'rider' && typeof renderRiderPortal === 'function') renderRiderPortal();
    else if (state.staffRole === 'employee' && typeof renderEmployeePortal === 'function') renderEmployeePortal();
    return;
  }
  if (e.target.closest('#staff-acc-sync-btn')) {
    pullAllFromCloud(true, function () { openStaffAccountView(); });
    return;
  }
  if (e.target.closest('#staff-logout-btn')) {
    if (typeof destroyRiderFullMap === 'function') destroyRiderFullMap();
    if (typeof stopRiderFlowGpsWatch === 'function') stopRiderFlowGpsWatch();
    closeStaffAccountView();
    state.staffRole = '';
    state.staffMemberId = '';
    state.staffMemberName = '';
    var wasAdminLogout = (state.staffRole === 'admin');
    localStorage.removeItem(KEYS.STAFF_ROLE);
    localStorage.removeItem(KEYS.STAFF_MEMBER_ID);
    localStorage.removeItem(KEYS.STAFF_MEMBER_NAME);
    localStorage.removeItem(KEYS.STAFF_SESSION_PIN);
    if (typeof clearStaffPinReloginHint === 'function') clearStaffPinReloginHint();
    if (wasAdminLogout) { try { localStorage.setItem(KEYS.ADMIN_LOGOUT_UNLOCKED, '1'); } catch (er) {} }
    syncNativeNotificationConfig();
    var adminNav = document.getElementById('admin-bottom-nav');
    if (adminNav) adminNav.style.display = 'none';
    var riderNav = document.getElementById('rider-bottom-nav');
    if (riderNav) riderNav.style.display = 'none';
    var empNav = document.getElementById('employee-bottom-nav');
    if (empNav) empNav.style.display = 'none';
    if (getCurrentCustomer()) enterCustomerApp();
    else { renderLoginScreen(); showScreen('screen-login'); }
  }
});

staffBody.addEventListener('click', function (e) {
  if (e.target.closest('[data-staff-pull-cloud]')) { pullAllFromCloud(true); return; }
  var upBtn = e.target.closest('[data-upload-order-photo]');
  if (upBtn) {
    var oid = upBtn.getAttribute('data-upload-order-photo');
    var roleLbl = upBtn.getAttribute('data-photo-role') || state.staffRole || 'employee';
    var capEl = staffBody.querySelector('[data-order-photo-cap="' + oid + '"]');
    var capVal = capEl ? capEl.value.trim() : '';
    var draft = pendingOrderPhotoDrafts[oid];
    if (!draft || !draft.dataUrl) { showToast('Please choose/capture a garment photo first.'); return; }
    var ok = addPhotoToOrder(oid, draft.dataUrl, capVal || draft.caption || '', roleLbl);
    if (ok) {
      delete pendingOrderPhotoDrafts[oid];
      if (String(roleLbl).toLowerCase() === 'admin') {
        if (typeof renderAdminPortal === 'function') renderAdminPortal();
        showToast('Photo added & approved for customer view!');
      } else {
        if (state.staffRole === 'employee' && typeof renderEmployeePortal === 'function') renderEmployeePortal();
        else if (state.staffRole === 'rider' && typeof renderRiderPortal === 'function') renderRiderPortal();
        showToast('Sent to Admin for approval! Customer sees it only after Admin accepts.');
      }
    }
    return;
  }
});

staffBody.addEventListener('change', function (e) {
  var photoInput = e.target.closest('[data-order-photo-file]');
  if (photoInput) {
    var oid = photoInput.getAttribute('data-order-photo-file');
    var f = photoInput.files && photoInput.files[0];
    if (!f || !oid) return;
    var existingCapEl = staffBody.querySelector('[data-order-photo-cap="' + oid + '"]');
    var existingCap = existingCapEl ? existingCapEl.value : '';
    showToast('Processing photo...');
    compressOrderPhotoFile(f, function (dataUrl) {
      if (!dataUrl) { showToast('Could not read photo.'); return; }
      pendingOrderPhotoDrafts[oid] = Object.assign({}, pendingOrderPhotoDrafts[oid] || {}, { dataUrl: dataUrl, caption: existingCap });
      if (state.staffRole === 'employee' && typeof renderEmployeePortal === 'function') renderEmployeePortal();
      else if (state.staffRole === 'rider' && typeof renderRiderPortal === 'function') renderRiderPortal();
      else if (state.staffRole === 'admin' && typeof renderAdminPortal === 'function') renderAdminPortal();
      showToast('Photo ready! Tap Send / Add Photo.');
    });
    return;
  }
});

document.addEventListener('click', function (e) {
  var langBtn = e.target.closest('[data-set-portal-lang]');
  if (langBtn) {
    var parts = langBtn.getAttribute('data-set-portal-lang').split('::');
    var targetP = parts[0] === 'rider' ? 'rider' : 'employee';
    var chosenL = setPersonalPortalLang(targetP, parts[1] === 'en' ? 'en' : 'hi');
    var segWrap = langBtn.parentElement;
    if (segWrap) {
      var sibs = segWrap.querySelectorAll('[data-set-portal-lang]');
      for (var sIdx = 0; sIdx < sibs.length; sIdx++) sibs[sIdx].classList.toggle('active', sibs[sIdx] === langBtn);
    }
    var badgeEl = document.getElementById('staff-role-badge');
    if (state.staffRole === 'rider' && targetP === 'rider') {
      if (badgeEl) badgeEl.textContent = tRider('r_badge');
      if (typeof syncRiderBottomNavUI === 'function') syncRiderBottomNavUI();
      if (window.staffAccountOpen) openStaffAccountView();
      else if (typeof renderRiderPortal === 'function') renderRiderPortal();
    } else if (state.staffRole === 'employee' && targetP === 'employee') {
      if (badgeEl) badgeEl.textContent = tEmp('emp_badge');
      if (typeof syncEmployeeBottomNavUI === 'function') syncEmployeeBottomNavUI();
      if (window.staffAccountOpen) openStaffAccountView();
      else if (typeof renderEmployeePortal === 'function') renderEmployeePortal();
    }
    showToast(chosenL === 'en' ? 'Language set to US English!' : 'भाषा हिंदी चुनी गई!');
    return;
  }

  var retBtn = e.target.closest('[data-confirm-shop-return]');
  if (retBtn) {
    var rOid = retBtn.getAttribute('data-confirm-shop-return');
    var ord = state.orders.find(function (o) { return o && o.orderId === rOid; });
    if (!ord) return;
    if (state.staffRole === 'rider') {
      if (ord.handoverConfirmed && !ord.vendorReceived) {
        showToast(tRider('r_vendor_not_received_msg'));
        return;
      }
      if ((ord.handoverConfirmed && !ord.vendorReadyAt) || !(ord.vendorReadyAt || ord.status === 'Ready for Delivery')) {
        showToast('⏳ In Processing');
        return;
      }
    }
    // Rider can pick up cleaned garments from Vendor ANYWHERE (no Sakura Shop geofence required!)
    var items = Array.isArray(ord.items) ? ord.items : [];
    var pcs = getOrderTotalPiecesCount(ord);
    var chkHtml = items.length > 0
      ? items.map(function (it, idx) {
          return '<label style="display:flex;align-items:center;gap:8px;padding:6px 4px;font-size:13px;font-weight:700;"><input type="checkbox" data-hv-chk="1" style="width:18px;height:18px;accent-color:var(--royal);" /><span>' + (idx + 1) + '. ' + esc(it.name) + ' × ' + it.qty + '</span></label>';
        }).join('') +
        '<label style="display:flex;align-items:center;gap:8px;padding:8px 4px;font-size:13px;font-weight:800;"><input type="checkbox" data-hv-chk="1" style="width:18px;height:18px;accent-color:var(--royal);" /><span>All cleaned garments double-checked &amp; received back at Sakura Shop.</span></label>'
      : '<label style="display:flex;align-items:center;gap:8px;padding:8px 4px;font-size:13px;font-weight:800;"><input type="checkbox" data-hv-chk="1" style="width:18px;height:18px;accent-color:var(--royal);" /><span>All ' + (pcs || '') + ' cleaned garment(s) double-checked &amp; received back at Sakura Shop.</span></label>';

    openRiderStepConfirmModal({
      title: '✓ Double-Check Pickup from Vendor',
      desc: 'Verify all cleaned garments for <strong>' + esc(rOid) + '</strong> (' + esc(ord.customerName) + ') returned by Vendor:',
      checklistHtml: chkHtml,
      requireAllChecked: true,
      okLabel: '✓ Confirm Picked Up from Vendor',
      onConfirm: function () {
        var nowIso = new Date().toISOString();
        ord.shopReturnConfirmed = true;
        ord.shopReturnConfirmedAt = nowIso;
        ord.shopReturnBy = state.staffRole === 'rider' ? 'Rider' : 'Admin';
        if (!ord.vendorReadyAt) ord.vendorReadyAt = nowIso;
        if (ord.status !== 'Delivered' && ord.status !== 'Cancelled') ord.status = 'Ready for Delivery';
        // Do NOT unlock Customer live rider tracking yet — unlocks only when Rider starts Out for Delivery!
        if (!ord.outForDelivery) ord.outForDelivery = false;
        writeJSON(KEYS.ORDERS, state.orders);
        pushOrderToCloud(ord);
        showRoleNotification('customer', '✨ Ready for Delivery (' + rOid + ')', 'Your order ' + rOid + ' is ready for doorstep delivery!', { orderId: rOid, targetPhone: ord.customerPhone, eventType: 'status_changed' });
        if (state.staffRole === 'rider') {
          showRoleNotification('admin', '🏭 Returned to Shop (' + rOid + ')', 'Rider double-checked & received order ' + rOid + ' back from Vendor.', { orderId: rOid, eventType: 'shop_return' });
          if (typeof renderRiderFlowModalContent === 'function') renderRiderFlowModalContent();
          if (typeof renderRiderPortal === 'function') renderRiderPortal();
        } else if (typeof renderAdminPortal === 'function') {
          renderAdminPortal();
        }
        showToast('Order ' + rOid + ' received back at shop!');
      }
    });
    return;
  }
});

window.__SAKURA_STAFF_SHARED_LOADED = true;


/* =========================================================
   RIDER SELF-ONBOARDING & ADMIN VERIFICATION HARD LOCK (v23.32)
   - Rider uploads their OWN Photo, Full Name & 10-digit Phone
   - Rider Portal stays LOCKED until Admin taps "Verify & Open App"
   ========================================================= */
var riderSelfPhotoDraft = '';
var riderEditSubmittedProfileMode = false;

function getCurrentLoggedInRiderObj() {
  var list = typeof getConfiguredRidersList === 'function' ? getConfiguredRidersList() : [];
  var myId = String(state.staffMemberId || '').trim();
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === myId) return list[i];
  }
  return list.length ? list[0] : null;
}

function isCurrentRiderVerifiedForPortal() {
  if (state.staffRole !== 'rider') return true;
  var r = getCurrentLoggedInRiderObj();
  if (!r) return false;
  return String(r.verificationStatus || '').toLowerCase() === 'verified';
}

function compressRiderSelfPhotoFile(file, onDone) {
  try {
    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var maxSide = 260;
        var w = img.width || 260;
        var h = img.height || 260;
        var scale = Math.min(1, maxSide / Math.max(w, h));
        var cw = Math.max(60, Math.round(w * scale));
        var ch = Math.max(60, Math.round(h * scale));
        var canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, cw, ch);
        onDone(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = function () { onDone(''); };
      img.src = ev.target.result;
    };
    reader.onerror = function () { onDone(''); };
    reader.readAsDataURL(file);
  } catch (e) {
    onDone('');
  }
}

function renderRiderVerificationLockScreen() {
  if (typeof destroyRiderFullMap === 'function') destroyRiderFullMap();
  var rNav = document.getElementById('rider-bottom-nav');
  if (rNav) rNav.style.display = 'none';
  var bodyEl = document.getElementById('staff-portal-body');
  if (!bodyEl) return;

  var r = getCurrentLoggedInRiderObj();
  if (!r) return;
  var st = String(r.verificationStatus || '').toLowerCase();
  var savedPhoto = riderSelfPhotoDraft || (typeof riderSelfPhotosCache !== 'undefined' && riderSelfPhotosCache[r.id]) || '';
  var previewSrc = savedPhoto || (typeof DEFAULT_RIDER_AVATAR_SVG !== 'undefined' ? DEFAULT_RIDER_AVATAR_SVG : (window.getSakuraThemeDefaultLogo ? window.getSakuraThemeDefaultLogo() : './icon-192.png'));

  if (st === 'pending' && !riderEditSubmittedProfileMode) {
    bodyEl.innerHTML =
      '<div class="card card-royal" style="text-align:center;padding:20px 16px;margin-top:8px;">' +
        '<div style="font-size:38px;margin-bottom:6px;">⏳</div>' +
        '<div style="font-size:17.5px;font-weight:900;margin-bottom:6px;">Pending Admin Verification</div>' +
        '<div style="font-size:12.5px;color:var(--muted);line-height:1.5;margin-bottom:14px;">Your Rider profile has been sent to Admin. Your Rider dashboard will unlock automatically as soon as Admin verifies your photo &amp; details.</div>' +
        '<div style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px;border-radius:12px;background:var(--pearl);border:1px solid var(--border);margin-bottom:14px;">' +
          '<img src="' + esc(previewSrc) + '" alt="Rider Photo" style="width:74px;height:74px;border-radius:50%;object-fit:cover;border:2.5px solid var(--royal);" />' +
          '<div style="font-size:14.5px;font-weight:900;">' + esc(r.selfName || r.name) + '</div>' +
          '<div style="font-size:12.5px;color:var(--muted);font-weight:700;">📞 ' + esc(r.selfPhone || 'Not provided') + ' • ' + esc(r.id) + '</div>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:8px;">' +
          '<button type="button" id="rider-verify-check-btn" class="btn btn-royal btn-block">🔄 Check Verification Status</button>' +
          '<button type="button" id="rider-verify-edit-btn" class="btn btn-outline btn-block btn-sm">✏️ Update Photo / Details</button>' +
        '</div>' +
      '</div>';
    return;
  }

  bodyEl.innerHTML =
    '<div class="card card-royal" style="padding:18px 14px;margin-top:8px;">' +
      '<div style="text-align:center;margin-bottom:12px;">' +
        '<div style="font-size:34px;margin-bottom:4px;">🪪</div>' +
        '<div style="font-size:17px;font-weight:900;">Rider Identity Verification</div>' +
        '<div style="font-size:12px;color:var(--muted);line-height:1.45;margin-top:4px;">Upload your clear selfie/photo, full name, and mobile number. Your Rider Portal will open only after Admin verifies your profile.</div>' +
      '</div>' +
      (st === 'rejected'
        ? '<div style="padding:9px 11px;border-radius:10px;background:var(--danger-soft);border:1px solid var(--danger-border);color:var(--red);font-size:12px;font-weight:800;margin-bottom:12px;">❌ Previous submission was rejected by Admin. Please upload a clear photo &amp; correct details.</div>'
        : '') +
      '<div style="display:flex;flex-direction:column;align-items:center;gap:10px;margin-bottom:14px;">' +
        '<img id="rider-self-photo-preview" src="' + esc(previewSrc) + '" alt="Your Photo" style="width:86px;height:86px;border-radius:50%;object-fit:cover;border:2.5px solid var(--royal);" />' +
        '<label class="btn btn-outline btn-sm" style="margin:0;cursor:pointer;display:inline-flex;">📷 Upload / Take Your Photo<input type="file" id="rider-self-photo-input" accept="image/*" style="display:none;" /></label>' +
      '</div>' +
      '<div class="form-group">' +
        '<label class="form-label" for="rider-self-name-inp">Your Full Name *</label>' +
        '<input id="rider-self-name-inp" type="text" class="form-input" placeholder="Enter your full name" value="' + esc(r.selfName || '') + '" />' +
      '</div>' +
      '<div class="form-group">' +
        '<label class="form-label" for="rider-self-phone-inp">Your 10-Digit Mobile Number *</label>' +
        '<input id="rider-self-phone-inp" type="tel" inputmode="numeric" maxlength="10" class="form-input" placeholder="e.g. 9876543210" value="' + esc(r.selfPhone || '') + '" />' +
      '</div>' +
      '<button type="button" id="rider-submit-verify-btn" class="btn btn-royal btn-block" style="padding:12px;">📤 Submit for Admin Verification</button>' +
    '</div>';
}

function installRiderVerificationGateWrapper() {
  if (typeof window.renderRiderPortal === 'function' && !window.renderRiderPortal.__sakuraVerifyWrapped) {
    var origRender = window.renderRiderPortal;
    var wrapped = function () {
      if (state.staffRole === 'rider' && !isCurrentRiderVerifiedForPortal()) {
        renderRiderVerificationLockScreen();
        return;
      }
      var res = origRender.apply(this, arguments);
      try { injectScheduledPickupBadgesInRiderPortal(); } catch (er) {}
      return res;
    };
    wrapped.__sakuraVerifyWrapped = true;
    window.renderRiderPortal = wrapped;
  }
}

document.addEventListener('change', function (e) {
  if (e.target && e.target.id === 'rider-self-photo-input') {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    compressRiderSelfPhotoFile(file, function (dataUrl) {
      if (!dataUrl) { showToast('Could not read photo. Please try another image.'); return; }
      riderSelfPhotoDraft = dataUrl;
      var prevImg = document.getElementById('rider-self-photo-preview');
      if (prevImg) prevImg.src = dataUrl;
      showToast('Photo ready! Now tap Submit for Admin Verification.');
    });
  }
});

document.addEventListener('click', function (e) {
  if (e.target && e.target.closest('#rider-verify-check-btn')) {
    showToast('Checking verification status...');
    pullAllFromCloud(false, function () {
      if (isCurrentRiderVerifiedForPortal()) {
        showToast('✅ Verified by Admin! Welcome to Rider Portal.');
      } else {
        showToast('Still waiting for Admin verification.');
      }
      if (typeof renderRiderPortal === 'function') renderRiderPortal();
    });
    return;
  }
  if (e.target && e.target.closest('#rider-verify-edit-btn')) {
    riderEditSubmittedProfileMode = true;
    renderRiderVerificationLockScreen();
    return;
  }
  if (e.target && e.target.closest('#rider-submit-verify-btn')) {
    var r = getCurrentLoggedInRiderObj();
    if (!r) return;
    var nmEl = document.getElementById('rider-self-name-inp');
    var phEl = document.getElementById('rider-self-phone-inp');
    var cleanName = nmEl ? nmEl.value.trim() : '';
    var cleanPhone = normalizeIndianPhone10(phEl ? phEl.value.trim() : '');
    var finalPhoto = riderSelfPhotoDraft || (typeof riderSelfPhotosCache !== 'undefined' && riderSelfPhotosCache[r.id]) || '';
    if (!finalPhoto) { showToast('Please upload your clear photo first.'); return; }
    if (!cleanName || cleanName.length < 2) { showToast('Please enter your full name.'); return; }
    if (!isValidIndianMobile(cleanPhone)) { showToast('Please enter a valid 10-digit mobile number.'); return; }

    var rList = getConfiguredRidersList().map(function (item) {
      if (item.id !== r.id) return item;
      return Object.assign({}, item, {
        selfName: cleanName,
        selfPhone: cleanPhone,
        hasSelfPhoto: true,
        verificationStatus: 'pending',
        submittedAt: new Date().toISOString()
      });
    });
    state.settings.riders = rList;
    state.staffMemberName = cleanName;
    try { localStorage.setItem(KEYS.STAFF_MEMBER_NAME, cleanName); } catch (er) {}

    if (typeof saveRiderSelfPhotoToCloud === 'function') saveRiderSelfPhotoToCloud(r.id, finalPhoto);
    if (typeof recordStaffInPermanentLedger === 'function') recordStaffInPermanentLedger('rider', { id: r.id, selfName: cleanName, selfPhone: cleanPhone }, 'pending');
    pushStaffRosterToCloud(function () {
      riderEditSubmittedProfileMode = false;
      showRoleNotification('admin', '🪪 Rider Verification Request', cleanName + ' (' + cleanPhone + ') submitted photo & details for Rider approval.', { orderId: '__RIDER_VERIFY_' + r.id, eventType: 'rider_verify' });
      renderRiderVerificationLockScreen();
      showToast('Submitted! Waiting for Admin verification.');
    });
  }
});


function injectScheduledPickupBadgesInRiderPortal() {
  if (state.staffRole !== 'rider') return;
  var bodyEl = document.getElementById('staff-portal-body');
  if (!bodyEl || !Array.isArray(state.orders)) return;
  var schedOrders = state.orders.filter(function (o) {
    return o && o.orderId && typeof getOrderScheduledPickupText === 'function' && getOrderScheduledPickupText(o);
  });
  if (!schedOrders.length) return;
  var cards = bodyEl.querySelectorAll('.card');
  for (var i = 0; i < cards.length; i++) {
    var card = cards[i];
    if (card.getAttribute('data-sched-badge-injected') === '1') continue;
    var txt = card.textContent || '';
    for (var j = 0; j < schedOrders.length; j++) {
      var o = schedOrders[j];
      if (txt.indexOf(o.orderId) !== -1) {
        var pill = document.createElement('div');
        pill.className = 'sched-order-pill';
        pill.style.marginTop = '4px';
        pill.textContent = '📅 Scheduled Pickup: ' + getOrderScheduledPickupText(o);
        if (card.firstElementChild && card.firstElementChild.nextSibling) {
          card.insertBefore(pill, card.firstElementChild.nextSibling);
        } else {
          card.appendChild(pill);
        }
        card.setAttribute('data-sched-badge-injected', '1');
        break;
      }
    }
  }
}


/* =========================================================
   STAFF (VENDOR / RIDER) PROFILE EDIT & PERMANENT MAP PIN (v23.39)
   Also callable by Admin via openStaffProfileEditModal(role, memberId, true)
   ========================================================= */
var staffProfEditCtx = null;

function getCurrentLoggedInStaffMemberObj() {
  if (state.staffRole === 'rider') {
    var riders = getConfiguredRidersList();
    if (state.staffMemberId) {
      var rm = riders.find(function (x) { return x.id === state.staffMemberId; });
      if (rm) return rm;
    }
    return riders[0] || null;
  }
  if (state.staffRole === 'employee') {
    var vendors = getConfiguredVendorsList();
    if (state.staffMemberId) {
      var vm = vendors.find(function (x) { return x.id === state.staffMemberId; });
      if (vm) return vm;
    }
    return vendors[0] || null;
  }
  return null;
}

function updateStaffProfPinStatusUi(lat, lng) {
  var st = document.getElementById('staff-prof-pin-status');
  var clrBtn = document.getElementById('staff-prof-clear-pin-btn');
  if (lat != null && lng != null && !isNaN(Number(lat)) && !isNaN(Number(lng))) {
    if (staffProfEditCtx) {
      staffProfEditCtx.pinLat = Number(lat);
      staffProfEditCtx.pinLng = Number(lng);
    }
    if (st) {
      st.className = 'pin-status-pill pinned';
      st.innerHTML = sakuraDropPinHtml(13) + ' Pinned (' + Number(lat).toFixed(5) + ', ' + Number(lng).toFixed(5) + ') — Visible on Rider &amp; Admin Maps';
    }
    if (clrBtn) clrBtn.style.display = 'inline-flex';
  } else {
    if (staffProfEditCtx) {
      staffProfEditCtx.pinLat = null;
      staffProfEditCtx.pinLng = null;
    }
    if (st) {
      st.className = 'pin-status-pill';
      st.textContent = 'No location pin set. Tap map or "Locate Me (GPS)" to pin.';
    }
    if (clrBtn) clrBtn.style.display = 'none';
  }
}

function openStaffProfileEditModal(role, memberId, isAdminMode) {
  var targetRole = (role === 'rider') ? 'rider' : 'employee';
  var list = targetRole === 'rider' ? getConfiguredRidersList() : getConfiguredVendorsList();
  var mem = memberId ? list.find(function (x) { return x.id === memberId; }) : list[0];
  if (!mem) { showToast('Staff profile not found.'); return; }

  staffProfEditCtx = {
    role: targetRole,
    memberId: mem.id,
    isAdminMode: !!isAdminMode,
    pinLat: (mem.pinLat != null && !isNaN(Number(mem.pinLat))) ? Number(mem.pinLat) : null,
    pinLng: (mem.pinLng != null && !isNaN(Number(mem.pinLng))) ? Number(mem.pinLng) : null,
    pendingPhotoDataUrl: ''
  };

  var titleEl = document.getElementById('staff-prof-modal-title');
  var nameInp = document.getElementById('staff-prof-name-input');
  var phInp = document.getElementById('staff-prof-phone-input');
  var addrInp = document.getElementById('staff-prof-addr-input');
  var photoRow = document.getElementById('staff-prof-photo-row');
  var photoPrev = document.getElementById('staff-prof-photo-preview');
  var photoFile = document.getElementById('staff-prof-photo-input');

  if (titleEl) {
    titleEl.textContent = isAdminMode
      ? ('✏️ Edit ' + (targetRole === 'rider' ? 'Rider' : 'Vendor') + ' Pin & Profile (' + mem.id + ')')
      : ('✏️ Edit My Profile & Map Pin');
  }
  if (nameInp) nameInp.value = mem.selfName || mem.name || '';
  if (phInp) phInp.value = mem.selfPhone || '';
  if (addrInp) addrInp.value = mem.addressText || '';
  if (photoFile) photoFile.value = '';
  if (photoRow) {
    if (targetRole === 'rider') {
      photoRow.style.display = 'flex';
      var cachedPhoto = (typeof getCachedRiderPhoto === 'function') ? getCachedRiderPhoto(mem.id) : '';
      if (photoPrev) photoPrev.src = cachedPhoto || window.SAKURA_ACTIVE_LOGO || (window.getSakuraThemeDefaultLogo ? window.getSakuraThemeDefaultLogo() : './icon-192.png');
    } else {
      photoRow.style.display = 'none';
    }
  }

  openModal('modal-staff-profile-edit');
  var hasPin = staffProfEditCtx.pinLat != null && staffProfEditCtx.pinLng != null;
  var sLat = hasPin ? staffProfEditCtx.pinLat : Number(state.settings.shopLat || 29.3854421);
  var sLng = hasPin ? staffProfEditCtx.pinLng : Number(state.settings.shopLng || 76.9487159);
  setTimeout(function () {
    try {
      initInteractiveMap('staff-prof-map-box', sLat, sLng, hasPin, function (lat, lng) {
        updateStaffProfPinStatusUi(lat, lng);
      }, { allowManualTap: true });
    } catch (e) {}
    updateStaffProfPinStatusUi(staffProfEditCtx.pinLat, staffProfEditCtx.pinLng);
  }, 90);
}

document.addEventListener('click', function (e) {
  if (e.target.closest('#staff-open-edit-profile-btn')) {
    var cur = getCurrentLoggedInStaffMemberObj();
    if (cur) openStaffProfileEditModal(state.staffRole, cur.id, false);
    return;
  }
  if (e.target.closest('#staff-prof-gps-btn')) {
    var st = document.getElementById('staff-prof-pin-status');
    if (st) { st.className = 'pin-status-pill'; st.textContent = '🛰️ Fetching live GPS...'; }
    acquireDeviceGpsOnce(
      function (fix) {
        if (!fix || fix.lat == null || fix.lng == null) {
          showToast('Could not fetch GPS. Tap directly on the map to place pin.');
          return;
        }
        var inst = mapInstances['staff-prof-map-box'];
        if (inst && inst.setPin) inst.setPin(fix.lat, fix.lng, true);
        else updateStaffProfPinStatusUi(fix.lat, fix.lng);
        showToast('Live GPS pinned! Tap Save Profile & Pin.');
      },
      function () {
        showToast('Turn ON GPS or tap directly on the map to pin location.');
      },
      { allowNetworkFallback: true, userInitiated: true }
    );
    return;
  }
  if (e.target.closest('#staff-prof-clear-pin-btn')) {
    updateStaffProfPinStatusUi(null, null);
    try {
      initInteractiveMap('staff-prof-map-box', Number(state.settings.shopLat || 29.3854421), Number(state.settings.shopLng || 76.9487159), false, function (lat, lng) {
        updateStaffProfPinStatusUi(lat, lng);
      }, { allowManualTap: true });
    } catch (er) {}
    showToast('Pin cleared — tap Save to update maps.');
    return;
  }
});

document.addEventListener('change', function (e) {
  if (e.target && e.target.id === 'staff-prof-photo-input' && staffProfEditCtx) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    if (typeof compressRiderSelfPhotoFile === 'function') {
      compressRiderSelfPhotoFile(f, function (dataUrl) {
        if (!dataUrl) { showToast('Could not read photo.'); return; }
        staffProfEditCtx.pendingPhotoDataUrl = dataUrl;
        var prev = document.getElementById('staff-prof-photo-preview');
        if (prev) prev.src = dataUrl;
      });
    }
  }
});

(function bindStaffProfEditForm() {
  var form = document.getElementById('staff-prof-edit-form');
  if (!form || form.__sakuraBound) return;
  form.__sakuraBound = true;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!staffProfEditCtx) return;
    var nameInp = document.getElementById('staff-prof-name-input');
    var phInp = document.getElementById('staff-prof-phone-input');
    var addrInp = document.getElementById('staff-prof-addr-input');
    var cleanName = nameInp ? nameInp.value.trim() : '';
    var cleanPhone = phInp ? normalizeIndianPhone10(phInp.value) : '';
    var cleanAddr = addrInp ? addrInp.value.trim() : '';
    if (!cleanName) { showToast('Please enter a name.'); return; }
    if (phInp && phInp.value.trim() && !isValidIndianMobile(cleanPhone)) {
      showToast('Enter a valid 10-digit mobile number or leave blank.');
      return;
    }

    var hasPin = staffProfEditCtx.pinLat != null && staffProfEditCtx.pinLng != null;
    var nowIso = new Date().toISOString();
    var targetRole = staffProfEditCtx.role;
    var mid = staffProfEditCtx.memberId;

    if (targetRole === 'rider') {
      var rList = getConfiguredRidersList().map(function (r) {
        if (r.id !== mid) return r;
        return Object.assign({}, r, {
          name: cleanName,
          selfName: cleanName,
          selfPhone: cleanPhone || r.selfPhone || '',
          addressText: cleanAddr,
          pinLat: hasPin ? staffProfEditCtx.pinLat : null,
          pinLng: hasPin ? staffProfEditCtx.pinLng : null,
          pinMapsUrl: hasPin ? ('https://maps.google.com/?q=' + staffProfEditCtx.pinLat + ',' + staffProfEditCtx.pinLng) : '',
          locationPinnedAt: hasPin ? nowIso : '',
          hasSelfPhoto: staffProfEditCtx.pendingPhotoDataUrl ? true : !!r.hasSelfPhoto
        });
      });
      state.settings.riders = rList;
      if (staffProfEditCtx.pendingPhotoDataUrl && typeof saveRiderSelfPhotoToCloud === 'function') {
        saveRiderSelfPhotoToCloud(mid, staffProfEditCtx.pendingPhotoDataUrl);
      }
      if (typeof recordStaffInPermanentLedger === 'function') {
        recordStaffInPermanentLedger('rider', { id: mid, name: cleanName, selfName: cleanName, selfPhone: cleanPhone }, 'active');
      }
    } else {
      var vList = getConfiguredVendorsList().map(function (v) {
        if (v.id !== mid) return v;
        return Object.assign({}, v, {
          name: cleanName,
          selfName: cleanName,
          selfPhone: cleanPhone || v.selfPhone || '',
          addressText: cleanAddr,
          pinLat: hasPin ? staffProfEditCtx.pinLat : null,
          pinLng: hasPin ? staffProfEditCtx.pinLng : null,
          pinMapsUrl: hasPin ? ('https://maps.google.com/?q=' + staffProfEditCtx.pinLat + ',' + staffProfEditCtx.pinLng) : '',
          locationPinnedAt: hasPin ? nowIso : ''
        });
      });
      state.settings.vendors = vList;
      if (typeof recordStaffInPermanentLedger === 'function') {
        recordStaffInPermanentLedger('employee', { id: mid, name: cleanName, selfName: cleanName, selfPhone: cleanPhone }, 'active');
      }
    }

    if (!staffProfEditCtx.isAdminMode && state.staffMemberId === mid) {
      state.staffMemberName = cleanName;
      try { localStorage.setItem(KEYS.STAFF_MEMBER_NAME, cleanName); } catch (er) {}
    }

    var wasAdmin = !!staffProfEditCtx.isAdminMode;
    pushStaffRosterToCloud(function (ok) {
      closeModal('modal-staff-profile-edit');
      refreshAllTrackedStaffMaps();
      if (wasAdmin && typeof renderAdminPortal === 'function') {
        renderAdminPortal();
      } else if (window.staffAccountOpen) {
        openStaffAccountView();
      }
      showToast(ok ? ('✅ Profile & map pin saved for ' + cleanName + '!') : 'Saved locally — will sync when online.');
    });
  });
})();
