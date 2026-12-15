'use strict';
/* Sakura Dry Cleaners — Lazy Staff Module */
function syncAdminBottomNavUI() {
  var nav = document.getElementById('admin-bottom-nav');
  if (!nav) return;
  if (state.staffRole !== 'admin') {
    nav.style.display = 'none';
    return;
  }
  nav.style.display = 'block';
  var curPage = state.adminPage || 'home';
  var btns = nav.querySelectorAll('[data-admin-nav]');
  for (var i = 0; i < btns.length; i++) {
    btns[i].classList.toggle('active', !window.staffAccountOpen && btns[i].getAttribute('data-admin-nav') === curPage);
  }
  var unreadCount = (state.notifications || []).filter(function (n) {
    return (n.targetRole === 'admin' || n.targetRole === 'all') && !n.acked;
  }).length;
  var badge = document.getElementById('admin-nav-notif-badge');
  if (badge) {
    badge.textContent = unreadCount;
    badge.classList.toggle('visible', unreadCount > 0);
  }
}

function enterStaffRole(role) {
  state.staffRole = role;
  localStorage.setItem(KEYS.STAFF_ROLE, role);
  closeModal('modal-staff-pin');
  showScreen('screen-staff');
  applyThemeMode(state.theme);

  var badgeMap = {
    admin: 'ADMIN • COMMAND CENTER',
    employee: tEmp('emp_badge'),
    rider: tRider('r_badge')
  };
  document.getElementById('staff-role-badge').textContent = badgeMap[role] || 'STAFF PORTAL';

  closeStaffAccountView();
  if (role === 'admin') {
    state.adminPage = state.adminPage || 'home';
    renderAdminPortal();
  }
  if (role === 'employee') renderEmployeePortal();
  if (role === 'rider') renderRiderPortal();
  syncAdminBottomNavUI();
  syncRiderBottomNavUI();
  syncEmployeeBottomNavUI();
  syncNativeNotificationConfig();
  setTimeout(requestNotificationPermissionSilent, 1200);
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
  var nodes = document.querySelectorAll('[data-express-clock]');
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

function buildAdminPhotoSectionHtml(ord) {
  var pendingList = Array.isArray(ord.pendingPhotos) ? ord.pendingPhotos : [];
  var approvedList = Array.isArray(ord.photos) ? ord.photos : [];
  if ((!pendingList.length && Number(ord.pendingPhotoCount || 0) > 0) || (!approvedList.length && Number(ord.photoCount || 0) > 0)) {
    fetchOrderPhotosFromCloud(ord.orderId, function (ok) {
      if (ok && state.staffRole === 'admin' && state.adminPage === 'controls' && state.adminTab === 'orders') renderAdminPortal();
    });
  }
  var draft = pendingOrderPhotoDrafts[ord.orderId] || {};

  var pendingHtml = '';
  if (pendingList.length > 0) {
    pendingHtml =
      '<div style="margin-bottom:8px;padding:8px;background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:10px;">' +
        '<div style="font-size:12px;font-weight:900;color:#B45309;margin-bottom:6px;">⏳ Pending Admin Approval (' + pendingList.length + ')</div>' +
        pendingList.map(function (p) {
          return (
            '<div style="display:flex;align-items:center;gap:8px;padding:6px;background:#FFFFFF;border:1px solid #FDE68A;border-radius:8px;margin-bottom:6px;">' +
              '<img src="' + esc(p.dataUrl) + '" alt="Pending Photo" style="width:64px;height:64px;object-fit:cover;border-radius:6px;flex-shrink:0;" />' +
              '<div style="min-width:0;flex:1;">' +
                '<div style="font-size:11.5px;font-weight:800;color:#0A0A0A;">By ' + esc(p.uploadedByRole || 'STAFF') + '</div>' +
                '<div style="font-size:11.5px;color:#374151;word-break:break-word;">' + esc(p.caption || 'No note') + '</div>' +
                '<div style="display:flex;gap:6px;margin-top:6px;">' +
                  '<button type="button" class="btn btn-royal btn-sm" style="padding:4px 9px;font-size:11px;" data-approve-photo="' + esc(ord.orderId + '::' + p.id) + '">✓ Accept</button>' +
                  '<button type="button" class="btn btn-danger btn-sm" style="padding:4px 9px;font-size:11px;" data-reject-photo="' + esc(ord.orderId + '::' + p.id) + '">✕ Reject</button>' +
                '</div>' +
              '</div>' +
            '</div>'
          );
        }).join('') +
      '</div>';
  }

  var approvedHtml = '';
  if (approvedList.length > 0) {
    approvedHtml =
      '<div style="margin-bottom:8px;">' +
        '<div style="font-size:11.5px;font-weight:800;color:var(--royal-deep);margin-bottom:4px;">✓ Approved Photos Visible to Customer (' + approvedList.length + ')</div>' +
        '<div style="display:grid;grid-template-columns:repeat(2, 1fr);gap:6px;">' +
        approvedList.map(function (p) {
          return (
            '<div style="padding:6px;background:var(--white);border:1px solid var(--border);border-radius:8px;">' +
              '<img src="' + esc(p.dataUrl) + '" alt="Approved Photo" style="width:100%;height:96px;object-fit:cover;border-radius:6px;margin-bottom:4px;" />' +
              '<div style="font-size:11px;color:var(--text-secondary);font-weight:700;">' + esc(p.caption || 'Garment photo') + '</div>' +
              '<button type="button" class="btn btn-danger btn-sm" style="margin-top:4px;padding:3px 7px;font-size:10.5px;width:100%;" data-remove-approved-photo="' + esc(ord.orderId + '::' + p.id) + '">Remove</button>' +
            '</div>'
          );
        }).join('') +
        '</div>' +
      '</div>';
  }

  return (
    '<div style="margin-top:10px;padding:10px;background:var(--pearl);border:1px solid var(--border);border-radius:10px;">' +
      '<div style="font-size:12px;font-weight:800;margin-bottom:6px;">📷 Order Photos &amp; Approval</div>' +
      pendingHtml +
      approvedHtml +
      '<input type="file" accept="image/*" class="form-input" style="padding:6px;font-size:12px;margin-bottom:6px;" data-order-photo-file="' + esc(ord.orderId) + '" />' +
      (draft.dataUrl
        ? '<div style="margin-bottom:6px;display:flex;align-items:center;gap:8px;">' +
            '<img src="' + esc(draft.dataUrl) + '" alt="Preview" style="width:52px;height:52px;object-fit:cover;border-radius:8px;border:1px solid var(--border);" />' +
            '<span style="font-size:11px;color:var(--royal-deep);font-weight:700;">Ready to add directly to customer view</span>' +
          '</div>'
        : '') +
      '<div style="display:flex;gap:6px;">' +
        '<input type="text" class="form-input" style="padding:7px 9px;font-size:12px;" placeholder="Note (e.g. torn / burnt / stain)" value="' + esc(draft.caption || '') + '" data-order-photo-cap="' + esc(ord.orderId) + '" />' +
        '<button type="button" class="btn btn-primary btn-sm" style="white-space:nowrap;" data-upload-order-photo="' + esc(ord.orderId) + '" data-photo-role="admin">+ Add Photo</button>' +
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
    emp_waiting_recv: '📦 प्राप्ति की पुष्टि बाकी',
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
    emp_toast_recv_ok: 'कपड़ों की प्राप्ति और 18 घंटे का टाइमर चालू!',
    emp_toast_prob_sent: 'समस्या की रिपोर्ट एडमिन को भेज दी गई!',
    emp_notif_handover_title: '🤝 नया ऑर्डर प्राप्त हुआ',
    emp_notif_handover_body: 'राइडर ने ऑर्डर आपको सौंप दिया है — कृपया गिनती जांचें।',
    r_nav_queue: 'ड्यूटी मैप',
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
    r_trip_close_far: '🚗 पास → दूर → सकुरा',
    r_trip_far_close: '🚗 दूर → पास → सकुरा',
    r_trip_part: 'ट्रिप',
    r_tap_pin_hint: 'किसी भी ऑर्डर पिन पर टैप करें या एक साथ ट्रिप चुनें',
    r_call: '📞 कॉल',
    r_wa: '💬 व्हाट्सएप',
    r_map: '🗺️ गूगल मैप्स',
    r_start_btn: '🚀 पिकअप शुरू करें',
    r_next_btn: '▶ अगला चरण खोलें',
    r_instant_bag: 'तुरंत पिकअप बैग',
    r_pieces_title: 'कुल कितने कपड़े लिए? (सिर्फ गिनती चुनें)',
    r_pieces_unit: 'कपड़े',
    r_step_1_title: 'चरण 1 • ग्राहक के घर निकलें',
    r_step_1_btn: '🛵 मैं निकल रहा हूँ (लाइव चालू)',
    r_step_2_title: 'चरण 2 • क्या आप ग्राहक के पते पर पहुँच गए?',
    r_step_2_btn: '📍 मैं लोकेशन पर पहुँच गया',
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
    r_step_5b_btn: '✓ डबल जांच कर ली — दुकान पर प्राप्त हुए',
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
    emp_waiting_recv: '📦 Confirm Receipt',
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
    emp_toast_recv_ok: 'Receipt confirmed! 18h Express timer started.',
    emp_toast_prob_sent: 'Issue report sent to Admin!',
    emp_notif_handover_title: '🤝 New Order Handed Over',
    emp_notif_handover_body: 'Rider handed over an order to you — please verify count.',
    r_nav_queue: 'Duty Map',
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
    r_trip_close_far: '🚗 Close → Far → Sakura',
    r_trip_far_close: '🚗 Far → Close → Sakura',
    r_trip_part: 'Trip',
    r_tap_pin_hint: 'Tap any pin for customer details, or tap Select Trip for multi-stop route',
    r_call: '📞 Call',
    r_wa: '💬 WhatsApp',
    r_map: '🗺️ Google Maps',
    r_start_btn: '🚀 Start Pickup',
    r_next_btn: '▶ Open Next Step',
    r_instant_bag: 'Instant Doorstep Pickup',
    r_pieces_title: 'Total Garments Picked Up (Just tap count)',
    r_pieces_unit: 'pcs',
    r_step_1_title: 'Step 1 • Head to Customer',
    r_step_1_btn: '🛵 Start Live GPS & Head to Pickup',
    r_step_2_title: 'Step 2 • Reached Customer Location?',
    r_step_2_btn: '📍 Arrived at Location',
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
    r_step_5b_btn: '✓ Double-Checked — Received Back at Shop',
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

var vendorProblemOpenMap = {};

function syncEmployeeBottomNavUI() {
  var eNav = document.getElementById('employee-bottom-nav');
  if (!eNav) return;
  if (state.staffRole !== 'employee') {
    eNav.style.display = 'none';
    return;
  }
  eNav.style.display = 'block';
  var curF = (state.empQueueFilter === 'done' || state.empQueueFilter === 'history') ? 'done' : 'pending';
  var btns = eNav.querySelectorAll('[data-emp-nav]');
  for (var i = 0; i < btns.length; i++) {
    var navVal = btns[i].getAttribute('data-emp-nav');
    if (navVal === 'all') { btns[i].style.display = 'none'; continue; }
    btns[i].style.display = '';
    btns[i].classList.toggle('active', !window.staffAccountOpen && navVal === curF);
  }
  var navInner = eNav.querySelector('.bottom-nav-inner');
  if (navInner) navInner.style.gridTemplateColumns = '1fr 1fr';
  var lp = document.getElementById('emp-nav-lbl-pending');
  var ld = document.getElementById('emp-nav-lbl-done');
  if (lp) lp.textContent = tEmp('emp_pending');
  if (ld) ld.textContent = tEmp('emp_history');
}

function isOrderCompletedForVendor(ord) {
  if (!ord) return false;
  return !!(ord.shopReturnConfirmed || ord.status === 'Delivered');
}

function getVendorCompletionIso(ord) {
  return (ord && (ord.shopReturnConfirmedAt || ord.deliveredAt || ord.vendorReadyAt)) || '';
}

function renderEmployeePortal() {
  var body = document.getElementById('staff-portal-body');
  if (!body) return;
  syncEmployeeBottomNavUI();
  var empFilter = (state.empQueueFilter === 'done' || state.empQueueFilter === 'history') ? 'done' : 'pending';

  var vendorOrders = (state.orders || []).filter(function (o) {
    if (!o || o.status === 'Cancelled') return false;
    return !!(o.handoverConfirmed || o.vendorReceived || o.status === 'In Processing' || o.status === 'Ready for Delivery' || o.status === 'Delivered');
  });

  var pendingOrders = vendorOrders.filter(function (o) { return !isOrderCompletedForVendor(o); });
  var historyOrders = vendorOrders.filter(function (o) {
    return isOrderCompletedForVendor(o) && isWithinRolling15Days(getVendorCompletionIso(o));
  });

  var visibleList = empFilter === 'done' ? historyOrders : pendingOrders;

  var headerBar =
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap;">' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
        '<button type="button" class="chip' + (empFilter === 'pending' ? ' active' : '') + '" data-emp-filter="pending">' + esc(tEmp('emp_pending')) + ' (' + pendingOrders.length + ')</button>' +
        '<button type="button" class="chip' + (empFilter === 'done' ? ' active' : '') + '" data-emp-filter="done">' + esc(tEmp('emp_history')) + ' (' + historyOrders.length + ')</button>' +
      '</div>' +
      '<button type="button" class="btn btn-subtle btn-sm" style="padding:6px 9px;font-size:12px;flex-shrink:0;" data-staff-pull-cloud="1">🔄</button>' +
    '</div>';

  if (!visibleList.length) {
    body.innerHTML = headerBar +
      '<div class="card" style="text-align:center;padding:26px 16px;font-size:13.5px;font-weight:700;color:var(--muted);">' +
        esc(empFilter === 'done' ? tEmp('emp_no_history') : tEmp('emp_no_pending')) +
      '</div>';
    return;
  }

  body.innerHTML = headerBar +
    '<div style="display:flex;flex-direction:column;gap:10px;">' +
    visibleList.map(function (ord) {
      var isCompletedV = isOrderCompletedForVendor(ord);
      var isReadyV = (ord.status === 'Ready for Delivery' || !!ord.vendorReadyAt);
      var isWorking = (ord.status === 'In Processing');
      var isRecv = !!ord.vendorReceived;
      var pcs = getOrderTotalPiecesCount(ord);

      var vendorStartIso = ord.vendorReceivedAt || ord.handoverAt || '';
      var expressBadge = (ord.deliveryType === 'Express' && vendorStartIso && !isCompletedV)
        ? renderStaffDeliveryBadge('Express', vendorStartIso, 18)
        : (ord.deliveryType === 'Express'
            ? '<span class="express-gold-alert">EXPRESS • 18H</span>'
            : '<span class="royal-badge">' + esc(ord.deliveryType || 'Standard') + '</span>');

      var arrivedTag = isRecv
        ? '<span style="font-size:10.5px;font-weight:800;color:var(--green);background:rgba(22,163,74,0.12);border:1px solid rgba(22,163,74,0.35);padding:1px 7px;border-radius:999px;">' + esc(tEmp('emp_reached')) + '</span>'
        : '<span style="font-size:10.5px;font-weight:800;color:#B45309;background:#FEF3C7;border:1px solid #F59E0B;padding:1px 7px;border-radius:999px;">' + esc(tEmp('emp_waiting_recv')) + '</span>';

      var itemsHtml = (ord.items && ord.items.length)
        ? ord.items.map(function (it, idx) {
            return '<div style="font-size:13px;padding:3px 0;display:flex;justify-content:space-between;gap:6px;border-bottom:1px dashed var(--border);">' +
              '<span><strong>' + (idx + 1) + '. ' + esc(it.name) + '</strong> <span style="color:var(--muted);">(' + esc(it.service) + ')</span></span>' +
              '<strong>×' + it.qty + '</strong>' +
            '</div>';
          }).join('')
        : '<div style="font-size:13px;font-weight:700;color:var(--royal-deep);">🧺 ' + esc(tEmp('emp_bag_wait')) + (pcs > 0 ? (' • ' + esc(tEmp('emp_pieces_lbl')) + ': ' + pcs) : '') + '</div>';

      var receiveBoxHtml = '';
      if (!isCompletedV && !isRecv) {
        var probOpen = !!vendorProblemOpenMap[ord.orderId];
        receiveBoxHtml =
          '<div style="padding:9px 10px;border-radius:10px;background:var(--royal-soft);border:1.5px solid var(--royal-border);margin:8px 0;">' +
            '<div style="display:grid;grid-template-columns:1.25fr 1fr;gap:6px;">' +
              '<button type="button" class="btn btn-royal btn-sm" style="padding:9px 6px;font-size:12px;" data-vendor-confirm-recv="' + esc(ord.orderId) + '">' + esc(tEmp('emp_recv_ok_btn')) + '</button>' +
              '<button type="button" class="btn btn-outline btn-sm" style="padding:9px 6px;font-size:12px;color:var(--red);border-color:var(--danger-border);" data-vendor-toggle-prob="' + esc(ord.orderId) + '">' + esc(tEmp('emp_recv_prob_btn')) + '</button>' +
            '</div>' +
            (probOpen
              ? '<div style="display:flex;gap:6px;margin-top:8px;">' +
                  '<input type="text" class="form-input" style="padding:7px 9px;font-size:12px;" placeholder="' + esc(tEmp('emp_recv_prob_ph')) + '" data-vendor-prob-input="' + esc(ord.orderId) + '" />' +
                  '<button type="button" class="btn btn-danger btn-sm" style="white-space:nowrap;" data-vendor-send-prob="' + esc(ord.orderId) + '">' + esc(tEmp('emp_recv_prob_send')) + '</button>' +
                '</div>'
              : '') +
          '</div>';
      }

      var pendingCnt = Array.isArray(ord.pendingPhotos) ? ord.pendingPhotos.length : 0;
      var approvedCnt = Array.isArray(ord.photos) ? ord.photos.length : 0;
      var draft = pendingOrderPhotoDrafts[ord.orderId] || {};
      var photoBadgeTxt = (pendingCnt + approvedCnt) > 0 ? (' (' + (pendingCnt + approvedCnt) + ')') : '';
      var chipLabels = [tEmp('emp_chip_torn'), tEmp('emp_chip_stain'), tEmp('emp_chip_color'), tEmp('emp_chip_button')];

      var hiddenPhotoAccordion = !isCompletedV
        ? '<details class="emp-photo-details"' + (draft.dataUrl ? ' open' : '') + '>' +
            '<summary>' +
              '<span>' + esc(tEmp('emp_photo_title')) + photoBadgeTxt + '</span>' +
              '<span style="font-size:10.5px;">' + esc(tEmp('emp_photo_open')) + '</span>' +
            '</summary>' +
            '<div style="padding-top:6px;">' +
              '<div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:7px;">' +
                chipLabels.map(function (cl) {
                  return '<button type="button" class="vendor-chip-btn" data-vendor-dmg-chip="' + esc(ord.orderId + '::' + cl) + '">' + esc(cl) + '</button>';
                }).join('') +
              '</div>' +
              '<label class="photo-picker-btn">📷 ' + esc(draft.dataUrl ? tEmp('emp_photo_change') : tEmp('emp_photo_choose')) +
                '<input type="file" accept="image/*" style="display:none;" data-order-photo-file="' + esc(ord.orderId) + '" />' +
              '</label>' +
              (draft.dataUrl
                ? '<div style="margin-bottom:6px;display:flex;align-items:center;gap:8px;">' +
                    '<img src="' + esc(draft.dataUrl) + '" alt="Preview" style="width:52px;height:52px;object-fit:cover;border-radius:8px;border:1px solid var(--border);" />' +
                    '<span style="font-size:11.5px;color:var(--green);font-weight:800;">✓ ' + esc(tEmp('emp_photo_ready')) + '</span>' +
                  '</div>'
                : '') +
              '<div style="display:flex;gap:6px;">' +
                '<input type="text" class="form-input" style="padding:7px 9px;font-size:12px;" placeholder="' + esc(tEmp('emp_photo_ph')) + '" value="' + esc(draft.caption || '') + '" data-order-photo-cap="' + esc(ord.orderId) + '" />' +
                '<button type="button" class="btn btn-royal btn-sm" style="padding:7px 12px;font-size:12px;white-space:nowrap;" data-upload-order-photo="' + esc(ord.orderId) + '" data-photo-role="employee">' + esc(tEmp('emp_photo_send')) + '</button>' +
              '</div>' +
            '</div>' +
          '</details>'
        : '';

      var workButtonsHtml = !isCompletedV
        ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">' +
            '<button type="button" class="btn ' + (isWorking ? 'btn-primary' : 'btn-outline') + ' btn-sm" style="padding:10px 8px;font-size:13px;" data-emp-work-state="In Processing" data-order-id="' + esc(ord.orderId) + '">' + esc(tEmp('emp_working')) + '</button>' +
            '<button type="button" class="btn ' + (isReadyV ? 'btn-primary' : 'btn-royal') + ' btn-sm" style="padding:10px 8px;font-size:13px;" data-emp-work-state="Ready for Delivery" data-order-id="' + esc(ord.orderId) + '">' + esc(tEmp('emp_done_btn')) + '</button>' +
          '</div>'
        : '<div style="font-size:12px;font-weight:800;color:var(--green);margin-top:4px;">' + esc(tEmp('emp_status_completed')) + (getVendorCompletionIso(ord) ? (' • ' + esc(new Date(getVendorCompletionIso(ord)).toLocaleDateString('en-IN'))) : '') + '</div>';

      return (
        '<div class="card card-royal" style="padding:13px;">' +
          '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
                '<strong style="font-size:14.5px;">' + esc(ord.orderId) + '</strong>' +
                arrivedTag +
              '</div>' +
              '<div style="font-size:14.5px;font-weight:800;color:var(--black);margin-top:3px;">🏷️ ' + esc(ord.customerName) + (pcs > 0 ? (' • ' + pcs + ' ' + esc(tEmp('emp_pieces_lbl'))) : '') + '</div>' +
            '</div>' +
            expressBadge +
          '</div>' +
          '<div style="margin:6px 0 8px;">' + itemsHtml + '</div>' +
          (ord.vendorIssueNote ? '<div style="font-size:11.5px;font-weight:800;color:var(--red);margin-bottom:6px;">⚠️ ' + esc(ord.vendorIssueNote) + '</div>' : '') +
          receiveBoxHtml +
          (!isCompletedV
            ? '<div style="font-size:12px;font-weight:800;margin-bottom:8px;color:' + (isReadyV ? 'var(--green)' : 'var(--royal-deep)') + ';">' +
                (isReadyV ? esc(tEmp('emp_status_ready')) : (esc(tEmp('emp_status_pending')) + ' • ' + esc(translateStatusForRole(ord.status, 'employee')))) +
              '</div>'
            : '') +
          workButtonsHtml +
          hiddenPhotoAccordion +
        '</div>'
      );
    }).join('') +
    '</div>';
}

/* =========================================================
   RIDER PORTAL: FULL-SCREEN LIVE MAP + SINGLE / MULTI-ORDER TRIP + 15-DAY HISTORY
   ========================================================= */
var riderFullMapInst = null;
var riderViewMode = 'map';
var riderSelectedOrderId = null;
var riderTripMode = false;
var riderTripSelectedIds = [];

function destroyRiderFullMap() {
  if (riderFullMapInst) {
    try { riderFullMapInst.destroy(); } catch (e) {}
    riderFullMapInst = null;
  }
}

function syncRiderBottomNavUI() {
  var rNav = document.getElementById('rider-bottom-nav');
  if (!rNav) return;
  if (state.staffRole !== 'rider') {
    rNav.style.display = 'none';
    return;
  }
  rNav.style.display = 'block';
  var curPage = state.riderPage || 'queue';
  var btns = rNav.querySelectorAll('[data-rider-nav]');
  for (var i = 0; i < btns.length; i++) {
    btns[i].classList.toggle('active', !window.staffAccountOpen && btns[i].getAttribute('data-rider-nav') === curPage);
  }
  var lq = document.getElementById('rider-nav-lbl-queue');
  var la = document.getElementById('rider-nav-lbl-active');
  var ld = document.getElementById('rider-nav-lbl-done');
  if (lq) lq.textContent = tRider('r_nav_queue');
  if (la) la.textContent = tRider('r_nav_active');
  if (ld) ld.textContent = tRider('r_nav_done');
}

function stopRiderLiveLocation() {
  if (liveRiderWatchId != null) {
    try { navigator.geolocation.clearWatch(liveRiderWatchId); } catch (e) {}
    liveRiderWatchId = null;
  }
  clearInterval(window.__riderLiveHeartbeat);
  state.riderLive = Object.assign({}, state.riderLive || {}, { active: false, updatedAt: new Date().toISOString() });
  writeJSON(RIDER_LIVE_KEY, state.riderLive);
  fbRequest('PUT', 'riderLive', state.riderLive);
  updateFloatingRiderTrackerBar();
}

function triggerRiderDutyGreenFlash() {
  var fl = document.getElementById('rider-duty-flash');
  var lbl = document.getElementById('rider-flash-label');
  if (lbl) lbl.textContent = tRider('r_flash_on');
  try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) {}
  if (!fl) return;
  fl.classList.remove('active');
  void fl.offsetWidth;
  fl.classList.add('active');
  setTimeout(function () {
    fl.classList.remove('active');
  }, 1020);
}

function toggleRiderDutySwitch() {
  var isOn = !!(state.riderLive && state.riderLive.active);
  if (isOn) {
    stopRiderLiveLocation();
    showRoleNotification('admin', '🔴 Rider Duty OFF', 'Rider (RDR-01) went off duty.', { orderId: '__RIDER_DUTY__', eventType: 'rider_duty_off' });
    renderRiderPortal();
    showToast(tRider('r_duty_off'));
    return;
  }
  showToast(tRider('r_gps_checking'));
  acquireDeviceGpsOnce(
    function (fix) {
      publishRiderLiveCoords(fix.lat, fix.lng, { accuracy: fix.accuracy, speed: fix.speed });
      startContinuousRiderLiveLocation((state.riderLive && state.riderLive.orderId) || '', 'RDR-01');
      showRoleNotification('admin', '🟢 Rider Duty ON', 'Rider (RDR-01) is now on duty.', { orderId: '__RIDER_DUTY__', eventType: 'rider_duty_on' });
      triggerRiderDutyGreenFlash();
      riderViewMode = 'map';
      renderRiderPortal();
    },
    function () {
      showToast(tRider('r_gps_required'));
    },
    { allowNetworkFallback: false, strictGpsOnly: false, userInitiated: true }
  );
}

function getUnpickedLiveOrdersForMap() {
  return (state.orders || []).filter(function (o) {
    return o && o.status === 'Pickup Requested';
  });
}

function buildGoogleMapsMultiTripUrls(selectedOrders, direction) {
  var shopLat = Number(state.settings.shopLat || 29.3854421);
  var shopLng = Number(state.settings.shopLng || 76.9487159);
  var withCoords = selectedOrders.filter(function (o) { return o && o.lat != null && o.lng != null; }).map(function (o) {
    return {
      ord: o,
      lat: Number(o.lat),
      lng: Number(o.lng),
      dist: computeDistanceKm(shopLat, shopLng, Number(o.lat), Number(o.lng))
    };
  });
  withCoords.sort(function (a, b) {
    return direction === 'far_close' ? (b.dist - a.dist) : (a.dist - b.dist);
  });
  var originDest = shopLat + ',' + shopLng;
  var trips = [];
  for (var i = 0; i < withCoords.length; i += 9) {
    var chunk = withCoords.slice(i, i + 9);
    var wp = chunk.map(function (c) { return c.lat + ',' + c.lng; }).join('|');
    var url = 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent(originDest) +
              '&destination=' + encodeURIComponent(originDest) +
              '&waypoints=' + encodeURIComponent(wp) +
              '&travelmode=driving';
    trips.push({ url: url, count: chunk.length, startNum: i + 1, endNum: i + chunk.length });
  }
  return trips;
}

function launchRiderMultiTrip(direction, chunkIndex) {
  var unpicked = getUnpickedLiveOrdersForMap();
  var chosen = unpicked.filter(function (o) { return riderTripSelectedIds.indexOf(o.orderId) !== -1; });
  if (!chosen.length) { showToast(tRider('r_tap_pin_hint')); return; }
  for (var i = 0; i < chosen.length; i++) {
    if (!chosen[i].riderAppointed) {
      chosen[i].riderAppointed = true;
      chosen[i].riderAppointedAt = new Date().toISOString();
      pushOrderToCloud(chosen[i]);
    }
  }
  writeJSON(KEYS.ORDERS, state.orders);
  startContinuousRiderLiveLocation(chosen[0].orderId, 'RDR-01');
  showRoleNotification('admin', '🛣️ Rider Started Trip (' + chosen.length + ' stops)', 'Rider launched multi-order pickup trip (' + (direction === 'far_close' ? 'Far → Close' : 'Close → Far') + ').', { orderId: chosen[0].orderId, eventType: 'rider_trip' });

  var trips = buildGoogleMapsMultiTripUrls(chosen, direction);
  var target = trips[chunkIndex || 0] || trips[0];
  if (target && target.url) window.open(target.url, '_blank', 'noopener');
  renderRiderMapBottomOverlay();
}

function renderRiderMapBottomOverlay() {
  var box = document.getElementById('rider-fs-bottom-box');
  if (!box) return;
  var unpicked = getUnpickedLiveOrdersForMap();
  var shopLat = Number(state.settings.shopLat || 29.3854421);
  var shopLng = Number(state.settings.shopLng || 76.9487159);

  riderTripSelectedIds = riderTripSelectedIds.filter(function (id) {
    return unpicked.some(function (o) { return o.orderId === id; });
  });

  if (riderTripMode) {
    var selOrders = unpicked.filter(function (o) { return riderTripSelectedIds.indexOf(o.orderId) !== -1; });
    var tripsCF = selOrders.length ? buildGoogleMapsMultiTripUrls(selOrders, 'close_far') : [];
    var tripsFC = selOrders.length ? buildGoogleMapsMultiTripUrls(selOrders, 'far_close') : [];
    var multiButtons = '';
    if (selOrders.length > 0) {
      if (tripsCF.length <= 1) {
        multiButtons =
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px;">' +
            '<button type="button" class="btn btn-royal btn-sm" style="padding:10px 6px;font-size:11.5px;" data-rider-launch-trip="close_far::0">' + esc(tRider('r_trip_close_far')) + '</button>' +
            '<button type="button" class="btn btn-primary btn-sm" style="padding:10px 6px;font-size:11.5px;" data-rider-launch-trip="far_close::0">' + esc(tRider('r_trip_far_close')) + '</button>' +
          '</div>';
      } else {
        multiButtons = '<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">' +
          tripsCF.map(function (t, idx) {
            return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">' +
              '<button type="button" class="btn btn-royal btn-sm" style="font-size:11px;" data-rider-launch-trip="close_far::' + idx + '">' + esc(tRider('r_trip_part')) + ' ' + (idx + 1) + ' (' + t.startNum + '–' + t.endNum + ') Close→Far</button>' +
              '<button type="button" class="btn btn-primary btn-sm" style="font-size:11px;" data-rider-launch-trip="far_close::' + idx + '">' + esc(tRider('r_trip_part')) + ' ' + (idx + 1) + ' (' + tripsFC[idx].startNum + '–' + tripsFC[idx].endNum + ') Far→Close</button>' +
            '</div>';
          }).join('') +
        '</div>';
      }
    }
    box.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
        '<strong style="font-size:13.5px;">🛣️ ' + selOrders.length + ' / ' + unpicked.length + ' ' + esc(tRider('r_trip_selected')) + '</strong>' +
        '<div style="display:flex;gap:5px;">' +
          '<button type="button" class="btn btn-outline btn-sm" style="padding:4px 8px;font-size:11px;" data-rider-trip-select-all="1">' + esc(tRider('r_trip_select_all')) + '</button>' +
          '<button type="button" class="btn btn-subtle btn-sm" style="padding:4px 8px;font-size:11px;" data-rider-trip-clear="1">' + esc(tRider('r_trip_clear')) + '</button>' +
          '<button type="button" class="btn btn-subtle btn-sm" style="padding:4px 8px;font-size:11px;" data-rider-toggle-trip-mode="0">' + esc(tRider('r_trip_cancel')) + '</button>' +
        '</div>' +
      '</div>' +
      multiButtons;
    return;
  }

  var selOrd = riderSelectedOrderId ? unpicked.find(function (o) { return o.orderId === riderSelectedOrderId; }) : null;
  if (selOrd) {
    var cleanPh = String(selOrd.customerPhone || '').replace(/\D/g, '');
    var waPh = cleanPh.length === 10 ? ('91' + cleanPh) : cleanPh;
    var singleMapUrl = selOrd.lat != null
      ? ('https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(selOrd.lat + ',' + selOrd.lng) + '&travelmode=driving')
      : ('https://maps.google.com/?q=' + encodeURIComponent(selOrd.addressText || ''));
    var dKm = (selOrd.lat != null && selOrd.lng != null) ? computeDistanceKm(shopLat, shopLng, Number(selOrd.lat), Number(selOrd.lng)).toFixed(2) : null;
    box.innerHTML =
      '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:5px;">' +
        '<div style="min-width:0;flex:1;">' +
          '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
            '<strong style="font-size:14.5px;">' + esc(selOrd.customerName) + '</strong>' +
            '<span style="font-size:11px;font-weight:800;color:var(--muted);">' + esc(selOrd.orderId) + (dKm ? (' • ' + dKm + ' km') : '') + '</span>' +
          '</div>' +
          '<div style="font-size:12px;color:var(--muted);margin-top:2px;">📍 ' + esc(selOrd.addressText || '') + '</div>' +
          renderFirstOrderBadgeHtml(selOrd, getPersonalPortalLang('rider') !== 'en') +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:5px;">' +
          renderStaffDeliveryBadge(selOrd.deliveryType, selOrd.createdAt, 24) +
          '<button type="button" class="btn btn-subtle btn-sm" style="padding:3px 7px;" data-rider-close-pin-popup="1">✕</button>' +
        '</div>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:6px;margin-bottom:7px;">' +
        '<a href="tel:+91' + esc(cleanPh) + '" class="btn btn-primary btn-sm">' + esc(tRider('r_call')) + '</a>' +
        '<a href="https://wa.me/' + esc(waPh) + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">' + esc(tRider('r_wa')) + '</a>' +
        '<a href="' + esc(singleMapUrl) + '" target="_blank" rel="noopener" class="btn btn-outline btn-sm">' + esc(tRider('r_map')) + '</a>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:1.6fr 1fr;gap:6px;">' +
        '<button type="button" class="btn btn-royal btn-sm" style="padding:10px 8px;font-size:13px;" data-open-rider-flow="' + esc(selOrd.orderId) + '">' + esc(selOrd.riderAppointed ? tRider('r_next_btn') : tRider('r_start_btn')) + '</button>' +
        '<button type="button" class="btn btn-outline btn-sm" style="padding:10px 6px;font-size:12px;" data-rider-toggle-trip-mode="1">' + esc(tRider('r_trip_mode')) + '</button>' +
      '</div>';
    return;
  }

  box.innerHTML =
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
      '<div style="min-width:0;flex:1;">' +
        '<div style="font-size:13.5px;font-weight:900;">📍 ' + unpicked.length + ' ' + esc(tRider('r_unpicked_cnt')) + '</div>' +
        '<div style="font-size:11.5px;color:var(--muted);">' + esc(unpicked.length ? tRider('r_tap_pin_hint') : tRider('r_no_orders')) + '</div>' +
      '</div>' +
      (unpicked.length > 0
        ? '<button type="button" class="btn btn-royal btn-sm" style="white-space:nowrap;" data-rider-toggle-trip-mode="1">' + esc(tRider('r_trip_mode')) + '</button>'
        : '') +
    '</div>';
}

function updateRiderFullMapMarkers(shouldFit) {
  if (!riderFullMapInst) return;
  riderFullMapInst.clearMarkers();
  var shopLat = Number(state.settings.shopLat || 29.3854421);
  var shopLng = Number(state.settings.shopLng || 76.9487159);
  var pts = [{ lat: shopLat, lng: shopLng }];

  riderFullMapInst.setMarker('shop', shopLat, shopLng,
    '<div style="width:28px;height:28px;border-radius:50%;background:#0A0A0E;border:2.5px solid #D4AF37;display:flex;align-items:center;justify-content:center;font-size:14px;box-shadow:0 3px 10px rgba(0,0,0,0.45);">🌸</div>',
    14, 14, 'Sakura');

  if (state.riderLive && state.riderLive.lat != null && state.riderLive.lng != null) {
    riderFullMapInst.setMarker('rider_self', Number(state.riderLive.lat), Number(state.riderLive.lng),
      '<div style="width:26px;height:26px;border-radius:50%;background:#16A34A;border:2.5px solid #FFFFFF;display:flex;align-items:center;justify-content:center;font-size:13px;box-shadow:0 3px 10px rgba(22,163,74,0.6);">🛵</div>',
      13, 13, 'You');
  }

  var unpicked = getUnpickedLiveOrdersForMap();
  for (var i = 0; i < unpicked.length; i++) {
    (function (ord, idx) {
      var lat = ord.lat != null ? Number(ord.lat) : shopLat;
      var lng = ord.lng != null ? Number(ord.lng) : shopLng;
      pts.push({ lat: lat, lng: lng });
      var selIdx = riderTripSelectedIds.indexOf(ord.orderId);
      var isTripSel = selIdx !== -1;
      var isSingleFocus = !riderTripMode && riderSelectedOrderId === ord.orderId;
      var bg = isTripSel ? '#16A34A' : (ord.deliveryType === 'Express' ? '#EA580C' : '#1D4ED8');
      if (isSingleFocus) bg = '#7C3AED';
      var badgeInner = isTripSel ? String(selIdx + 1) : (ord.deliveryType === 'Express' ? '⚡' : String(idx + 1));
      var pinHtml = '<div class="rider-pin-dot" style="background:' + bg + ';"><span>' + badgeInner + '</span></div>';
      var shortName = String(ord.customerName || ord.orderId).split(' ').slice(0, 2).join(' ');
      riderFullMapInst.setMarker('ord_' + ord.orderId, lat, lng, pinHtml, 15, 30, shortName, function () {
        if (riderTripMode) {
          var pos = riderTripSelectedIds.indexOf(ord.orderId);
          if (pos === -1) riderTripSelectedIds.push(ord.orderId);
          else riderTripSelectedIds.splice(pos, 1);
          updateRiderFullMapMarkers(false);
          renderRiderMapBottomOverlay();
        } else {
          riderSelectedOrderId = ord.orderId;
          updateRiderFullMapMarkers(false);
          renderRiderMapBottomOverlay();
        }
      });
    })(unpicked[i], i);
  }

  if (shouldFit) riderFullMapInst.fitPoints(pts);
}

function refreshRiderFullMapInPlace() {
  var mapEl = document.getElementById('rider-fullscreen-map-box');
  var isDutyOn = !!(state.riderLive && state.riderLive.active);
  if (!mapEl || !riderFullMapInst || !isDutyOn || (state.riderPage || 'queue') !== 'queue' || riderViewMode !== 'map') {
    return false;
  }
  var cntEl = document.getElementById('rider-fs-duty-count');
  if (cntEl) cntEl.textContent = tRider('r_duty_on') + ' (' + getUnpickedLiveOrdersForMap().length + ')';
  updateRiderFullMapMarkers(false);
  renderRiderMapBottomOverlay();
  return true;
}

function initRiderFullScreenMap() {
  var el = document.getElementById('rider-fullscreen-map-box');
  if (!el) return;
  destroyRiderFullMap();
  var shopLat = Number(state.settings.shopLat || 29.3854421);
  var shopLng = Number(state.settings.shopLng || 76.9487159);
  riderFullMapInst = createSakuraSlippyMap('rider-fullscreen-map-box', {
    lat: shopLat,
    lng: shopLng,
    zoom: 15,
    interactive: true,
    showHint: false,
    getFocusCoords: function () {
      return (state.riderLive && state.riderLive.lat != null)
        ? { lat: Number(state.riderLive.lat), lng: Number(state.riderLive.lng) }
        : { lat: shopLat, lng: shopLng };
    }
  });
  if (riderFullMapInst) {
    updateRiderFullMapMarkers(true);
  }
  renderRiderMapBottomOverlay();
}

/* =========================================================
   BLINKIT DELIVERY PARTNER ENGINE:
   - Strict Live GPS Geofence (120m Customer Pickup & Delivery, 150m Shop Return)
   - Live Distance Radar + Auto-Unlock on Arrival
   - Tactile Slide-to-Confirm Action Bars
   ========================================================= */
var RIDER_GEOFENCE_CUSTOMER_M = 120;
var RIDER_GEOFENCE_SHOP_M = 150;
var activeRiderFlowOrderId = null;
var riderFlowDamageMode = {};
var riderFlowGpsPollTimer = null;

function formatDistanceMeters(distM) {
  if (distM == null || isNaN(distM)) return '--';
  if (distM < 1000) return Math.round(distM) + ' m';
  return (distM / 1000).toFixed(2) + ' km';
}

function computeRiderGeofenceState(targetLat, targetLng, maxMeters) {
  var maxM = Number(maxMeters || RIDER_GEOFENCE_CUSTOMER_M);
  if (targetLat == null || targetLng == null || isNaN(Number(targetLat)) || isNaN(Number(targetLng))) {
    return { hasTarget: false, hasGps: true, distM: 0, maxM: maxM, inside: true, pct: 100, distLabel: '0 m' };
  }
  var rl = state.riderLive || {};
  var updMs = rl.updatedAt ? Date.parse(rl.updatedAt) : 0;
  var isRecent = updMs > 0 && (Date.now() - updMs) < 90000;
  if (rl.lat == null || rl.lng == null || isNaN(Number(rl.lat)) || isNaN(Number(rl.lng)) || !isRecent) {
    return { hasTarget: true, hasGps: false, distM: null, maxM: maxM, inside: false, pct: 0, distLabel: '--' };
  }
  var distKm = computeDistanceKm(Number(rl.lat), Number(rl.lng), Number(targetLat), Number(targetLng));
  var distM = Math.max(0, Math.round(distKm * 1000));
  var inside = distM <= maxM;
  var pct = inside ? 100 : Math.max(8, Math.min(96, Math.round((1 - Math.min(distM, 2000) / 2000) * 100)));
  return {
    hasTarget: true,
    hasGps: true,
    distM: distM,
    maxM: maxM,
    inside: inside,
    pct: pct,
    distLabel: formatDistanceMeters(distM)
  };
}

function verifyRiderGeofenceLive(targetLat, targetLng, maxMeters, onAllowed, onBlocked) {
  var maxM = Number(maxMeters || RIDER_GEOFENCE_CUSTOMER_M);
  if (targetLat == null || targetLng == null || isNaN(Number(targetLat)) || isNaN(Number(targetLng))) {
    if (onAllowed) onAllowed(null);
    return;
  }
  // Fast-path: if live hardware GPS fix is <= 20s fresh and already inside geofence, pass immediately!
  var rl = state.riderLive || {};
  var updMs = rl.updatedAt ? Date.parse(rl.updatedAt) : 0;
  if (rl.lat != null && rl.lng != null && updMs > 0 && (Date.now() - updMs) <= 20000) {
    var curDistM = Math.round(computeDistanceKm(Number(rl.lat), Number(rl.lng), Number(targetLat), Number(targetLng)) * 1000);
    if (curDistM <= maxM) {
      if (onAllowed) onAllowed({ lat: Number(rl.lat), lng: Number(rl.lng), accuracy: rl.accuracy || 15, distM: curDistM });
      return;
    }
  }

  // Otherwise force fresh strict hardware GPS verification!
  showToast(tRider('bp_geo_verifying'));
  acquireDeviceGpsOnce(
    function (fix) {
      if (!fix || fix.lat == null || fix.lng == null || fix.source === 'network') {
        if (onBlocked) onBlocked(null, tRider('bp_geo_no_gps'));
        return;
      }
      publishRiderLiveCoords(fix.lat, fix.lng, { accuracy: fix.accuracy, speed: fix.speed });
      var freshDistM = Math.round(computeDistanceKm(Number(fix.lat), Number(fix.lng), Number(targetLat), Number(targetLng)) * 1000);
      if (freshDistM <= maxM) {
        if (onAllowed) onAllowed({ lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy, distM: freshDistM });
      } else {
        var msg = (maxM === RIDER_GEOFENCE_SHOP_M ? tRider('bp_geo_shop_far_toast') : tRider('bp_geo_too_far_toast')) +
          ' (' + formatDistanceMeters(freshDistM) + ' ' + tRider('bp_geo_away') + ')';
        if (onBlocked) onBlocked(freshDistM, msg);
      }
    },
    function () {
      if (onBlocked) onBlocked(null, tRider('bp_geo_no_gps'));
    },
    { allowNetworkFallback: false, strictGpsOnly: true, userInitiated: true }
  );
}

function buildBlinkitStepperHtml(activeIdx) {
  var steps = [
    tRider('bp_step_go'),
    tRider('bp_step_arr'),
    tRider('bp_step_pick'),
    tRider('bp_step_ho'),
    tRider('bp_step_del')
  ];
  return '<div class="bp-stepper">' +
    steps.map(function (lbl, i) {
      var cls = i < activeIdx ? 'done' : (i === activeIdx ? 'active' : '');
      var dotTxt = i < activeIdx ? '✓' : String(i + 1);
      return '<div class="bp-step-item ' + cls + '">' +
        '<div class="bp-step-dot">' + dotTxt + '</div>' +
        '<div class="bp-step-lbl">' + esc(lbl) + '</div>' +
      '</div>';
    }).join('') +
  '</div>';
}

function buildBlinkitGeofenceCardHtml(geo, lockedHintText, navUrl, targetLat, targetLng) {
  var stateCls = !geo.hasGps ? 'no-gps' : (geo.inside ? 'unlocked' : '');
  var headTxt = !geo.hasGps
    ? ('⚠️ ' + tRider('bp_geo_no_gps'))
    : (geo.inside
        ? ('✅ ' + geo.distLabel + ' • ' + tRider('bp_geo_at_spot'))
        : ('🔒 ' + geo.distLabel + ' ' + tRider('bp_geo_away')));
  var subTxt = !geo.hasGps
    ? ''
    : (geo.inside ? tRider('bp_geo_unlocked') : lockedHintText);
  return (
    '<div id="bp-live-geo-card" class="bp-geo-card ' + stateCls + '" data-geo-lat="' + esc(targetLat != null ? targetLat : '') + '" data-geo-lng="' + esc(targetLng != null ? targetLng : '') + '" data-geo-max="' + esc(geo.maxM) + '">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
        '<strong id="bp-live-geo-head" style="font-size:13.5px;color:' + (geo.inside ? '#15803D' : (!geo.hasGps ? 'var(--red)' : '#B45309')) + ';">' + esc(headTxt) + '</strong>' +
        '<button type="button" class="btn btn-subtle btn-sm" style="padding:4px 9px;font-size:11px;white-space:nowrap;" data-rider-refresh-geo="1">' + esc(tRider('bp_geo_refresh')) + '</button>' +
      '</div>' +
      '<div class="bp-geo-bar-bg"><div id="bp-live-geo-fill" class="bp-geo-bar-fill" style="width:' + geo.pct + '%;"></div></div>' +
      (subTxt ? '<div id="bp-live-geo-sub" style="font-size:11.5px;font-weight:700;color:var(--text-secondary);margin-bottom:8px;">' + esc(subTxt) + '</div>' : '') +
      (navUrl ? '<a href="' + esc(navUrl) + '" target="_blank" rel="noopener" class="btn btn-outline btn-block btn-sm" style="font-weight:800;">' + esc(tRider('bp_geo_nav')) + '</a>' : '') +
    '</div>'
  );
}

function buildBlinkitSwipeSliderHtml(cfg) {
  var locked = !!cfg.locked;
  var toneCls = cfg.tone === 'blue' ? ' tone-gold' : '';
  var lockCls = locked ? ' locked' : '';
  var icon = locked ? '🔒' : '»';
  return (
    '<div class="bp-swipe-track' + toneCls + lockCls + '" data-bp-swipe="1" data-swipe-action="' + esc(cfg.action) + '" data-order-id="' + esc(cfg.orderId || '') + '" data-swipe-extra="' + esc(cfg.extra || '') + '" data-swipe-locked="' + (locked ? '1' : '0') + '" data-locked-msg="' + esc(cfg.lockedMsg || tRider('bp_geo_too_far_toast')) + '">' +
      '<div class="bp-swipe-fill"></div>' +
      '<div class="bp-swipe-thumb">' + icon + '</div>' +
      '<div class="bp-swipe-label">' + esc(cfg.label) + '</div>' +
    '</div>'
  );
}

function stopRiderFlowGpsWatch() {
  if (riderFlowGpsPollTimer) {
    clearInterval(riderFlowGpsPollTimer);
    riderFlowGpsPollTimer = null;
  }
}

function startRiderFlowGpsWatch() {
  stopRiderFlowGpsWatch();
  // Immediately refresh hardware GPS once + poll every 4s while modal is open so geofence unlocks live!
  acquireDeviceGpsOnce(function (fix) {
    if (fix && fix.source !== 'network') {
      publishRiderLiveCoords(fix.lat, fix.lng, { accuracy: fix.accuracy, speed: fix.speed });
    }
  }, function () {}, { allowNetworkFallback: false });

  riderFlowGpsPollTimer = setInterval(function () {
    var modal = document.getElementById('modal-rider-flow');
    if (!modal || !modal.classList.contains('open')) {
      stopRiderFlowGpsWatch();
      return;
    }
    acquireDeviceGpsOnce(function (fix) {
      if (fix && fix.source !== 'network') {
        publishRiderLiveCoords(fix.lat, fix.lng, { accuracy: fix.accuracy, speed: fix.speed });
      }
    }, function () {}, { allowNetworkFallback: false });
  }, 4000);
}

function updateRiderFlowGeofenceInPlace() {
  var modal = document.getElementById('modal-rider-flow');
  if (!modal || !modal.classList.contains('open')) return;
  var card = document.getElementById('bp-live-geo-card');
  if (!card) return;
  var latStr = card.getAttribute('data-geo-lat');
  var lngStr = card.getAttribute('data-geo-lng');
  var maxM = Number(card.getAttribute('data-geo-max') || RIDER_GEOFENCE_CUSTOMER_M);
  if (!latStr || !lngStr) return;

  var wasUnlocked = card.classList.contains('unlocked');
  var geo = computeRiderGeofenceState(Number(latStr), Number(lngStr), maxM);
  // If unlock status flipped (locked -> unlocked or unlocked -> locked), re-render step cleanly so slider unlocks!
  if (wasUnlocked !== geo.inside) {
    renderRiderFlowModalContent();
    return;
  }
  // Otherwise smoothly update distance & progress bar in-place without disturbing touch!
  card.classList.toggle('no-gps', !geo.hasGps);
  var headEl = document.getElementById('bp-live-geo-head');
  var fillEl = document.getElementById('bp-live-geo-fill');
  if (headEl) {
    headEl.textContent = !geo.hasGps
      ? ('⚠️ ' + tRider('bp_geo_no_gps'))
      : (geo.inside ? ('✅ ' + geo.distLabel + ' • ' + tRider('bp_geo_at_spot')) : ('🔒 ' + geo.distLabel + ' ' + tRider('bp_geo_away')));
  }
  if (fillEl) fillEl.style.width = geo.pct + '%';
}

window.__sakuraOnRiderGpsTick = function () {
  if (state.staffRole !== 'rider') return;
  refreshRiderFullMapInPlace();
  updateRiderFlowGeofenceInPlace();
};

function openRiderFlowModal(orderId) {
  activeRiderFlowOrderId = orderId;
  if (!riderFlowDamageMode[orderId]) riderFlowDamageMode[orderId] = 'none';
  renderRiderFlowModalContent();
  openModal('modal-rider-flow');
  startRiderFlowGpsWatch();
}

function executeBlinkitSwipeAction(action, oid, extra) {
  var ord = state.orders.find(function (o) { return o && o.orderId === oid; });
  if (!ord) return;

  if (action === 'appoint') {
    ord.riderAppointed = true;
    ord.riderAppointedAt = new Date().toISOString();
    writeJSON(KEYS.ORDERS, state.orders);
    pushOrderToCloud(ord);
    startContinuousRiderLiveLocation(oid, 'RDR-01');
    showRoleNotification('admin', '🛵 Rider Started Pickup (' + oid + ')', 'Rider started pickup for ' + oid + '.', { orderId: oid, eventType: 'rider_appoint' });
    renderRiderFlowModalContent();
    renderRiderPortal();
    return;
  }

  if (action === 'pickup_arrived') {
    verifyRiderGeofenceLive(ord.lat, ord.lng, RIDER_GEOFENCE_CUSTOMER_M, function (fix) {
      ord.riderArrivedAtLocation = true;
      ord.riderArrivedAt = new Date().toISOString();
      if (fix) {
        ord.riderArrivedLat = fix.lat;
        ord.riderArrivedLng = fix.lng;
        ord.riderArrivedDistM = fix.distM;
      }
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderToCloud(ord);
      showRoleNotification('customer', '🛵 Rider Arrived (' + oid + ')', 'Your Sakura rider has arrived at your doorstep.', { orderId: oid, eventType: 'rider_arrived' });
      showRoleNotification('admin', 'Rider Reached (' + oid + ')', 'Rider reached doorstep (GPS verified) for ' + oid + '.', { orderId: oid });
      renderRiderFlowModalContent();
      renderRiderPortal();
    }, function (_, errMsg) {
      showToast(errMsg || tRider('bp_geo_too_far_toast'));
      renderRiderFlowModalContent();
    });
    return;
  }

  if (action === 'picked_up') {
    ord.status = 'Picked Up';
    ord.pickedUpAt = new Date().toISOString();
    writeJSON(KEYS.ORDERS, state.orders);
    pushOrderToCloud(ord);
    showRoleNotification('customer', '📦 Order Picked Up (' + oid + ')', 'Your order ' + oid + ' has been picked up by our Sakura rider.', { orderId: oid, targetPhone: ord.customerPhone, eventType: 'status_changed' });
    showRoleNotification('admin', 'Order Picked Up (' + oid + ')', 'Rider marked ' + oid + ' as Picked Up.', { orderId: oid });
    renderRiderFlowModalContent();
    renderRiderPortal();
    showToast(oid + ' • ' + tRider('st_picked_up'));
    return;
  }

  if (action === 'delivery_arrived') {
    verifyRiderGeofenceLive(ord.lat, ord.lng, RIDER_GEOFENCE_CUSTOMER_M, function (fix) {
      ord.riderDeliveryArrived = true;
      ord.riderDeliveryArrivedAt = new Date().toISOString();
      if (fix) {
        ord.riderDeliveryArrivedDistM = fix.distM;
      }
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderToCloud(ord);
      showRoleNotification('customer', '🛵 Rider at Doorstep for Delivery (' + oid + ')', 'Your Sakura rider has arrived at your doorstep to deliver order ' + oid + '.', { orderId: oid, targetPhone: ord.customerPhone, eventType: 'rider_delivery_arrived' });
      showRoleNotification('admin', '📍 Rider at Delivery Doorstep (' + oid + ')', 'Rider reached customer doorstep for delivery of ' + oid + '.', { orderId: oid });
      renderRiderFlowModalContent();
      renderRiderPortal();
      showToast(tRider('bp_del_arrived_toast'));
    }, function (_, errMsg) {
      showToast(errMsg || tRider('bp_geo_too_far_toast'));
      renderRiderFlowModalContent();
    });
    return;
  }

  if (action === 'delivered') {
    verifyRiderGeofenceLive(ord.lat, ord.lng, RIDER_GEOFENCE_CUSTOMER_M, function () {
      ord.status = 'Delivered';
      ord.deliveredAt = new Date().toISOString();
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderToCloud(ord);
      showRoleNotification('customer', '✅ Order Delivered (' + oid + ')', 'Your order ' + oid + ' has been delivered. Thank you for choosing Sakura!', { orderId: oid, targetPhone: ord.customerPhone, eventType: 'status_changed' });
      showRoleNotification('admin', '✅ Order Delivered (' + oid + ')', 'Rider delivered order ' + oid + ' (GPS verified).', { orderId: oid });
      stopRiderFlowGpsWatch();
      renderRiderFlowModalContent();
      renderRiderPortal();
      showToast(oid + ' • ' + tRider('st_delivered'));
    }, function (_, errMsg) {
      showToast(errMsg || tRider('bp_geo_too_far_toast'));
      renderRiderFlowModalContent();
    });
  }
}

function initBlinkitSwipeSliders(container) {
  if (!container) return;
  var tracks = container.querySelectorAll('[data-bp-swipe="1"]');
  for (var i = 0; i < tracks.length; i++) {
    (function (track) {
      var thumb = track.querySelector('.bp-swipe-thumb');
      var fill = track.querySelector('.bp-swipe-fill');
      if (!thumb || !fill) return;
      var dragging = false;
      var startX = 0;
      var curDx = 0;
      var maxDx = 0;

      function isLocked() { return track.getAttribute('data-swipe-locked') === '1'; }

      function onDown(clientX) {
        if (isLocked()) {
          try { if (navigator.vibrate) navigator.vibrate([30, 40, 30]); } catch (e) {}
          showToast(track.getAttribute('data-locked-msg') || tRider('bp_geo_too_far_toast'));
          return;
        }
        dragging = true;
        startX = clientX;
        curDx = 0;
        maxDx = Math.max(40, track.clientWidth - 54);
        thumb.style.transition = 'none';
        fill.style.transition = 'none';
      }

      function onMove(clientX) {
        if (!dragging) return;
        curDx = Math.max(0, Math.min(maxDx, clientX - startX));
        thumb.style.transform = 'translate3d(' + curDx + 'px, 0, 0)';
        fill.style.width = (52 + curDx) + 'px';
      }

      function onUp() {
        if (!dragging) return;
        dragging = false;
        if (maxDx > 0 && curDx >= maxDx * 0.74) {
          thumb.style.transition = 'transform 0.14s ease';
          thumb.style.transform = 'translate3d(' + maxDx + 'px, 0, 0)';
          fill.style.width = '100%';
          try { if (navigator.vibrate) navigator.vibrate(55); } catch (e) {}
          var act = track.getAttribute('data-swipe-action');
          var oid = track.getAttribute('data-order-id');
          var ext = track.getAttribute('data-swipe-extra');
          setTimeout(function () { executeBlinkitSwipeAction(act, oid, ext); }, 120);
        } else {
          thumb.style.transition = 'transform 0.22s ease';
          fill.style.transition = 'width 0.22s ease';
          thumb.style.transform = 'translate3d(0px, 0, 0)';
          fill.style.width = '52px';
        }
      }

      track.addEventListener('touchstart', function (ev) {
        if (ev.touches.length === 1) onDown(ev.touches[0].clientX);
      }, { passive: true });
      track.addEventListener('touchmove', function (ev) {
        if (dragging && ev.touches.length === 1) {
          ev.preventDefault();
          onMove(ev.touches[0].clientX);
        }
      }, { passive: false });
      track.addEventListener('touchend', onUp);
      track.addEventListener('touchcancel', onUp);

      track.addEventListener('mousedown', function (ev) {
        if (ev.button !== 0) return;
        ev.preventDefault();
        onDown(ev.clientX);
        var mm = function (e2) { onMove(e2.clientX); };
        var mu = function () {
          window.removeEventListener('mousemove', mm);
          window.removeEventListener('mouseup', mu);
          onUp();
        };
        window.addEventListener('mousemove', mm);
        window.addEventListener('mouseup', mu);
      });
    })(tracks[i]);
  }
}

function renderRiderFlowModalContent() {
  var oid = activeRiderFlowOrderId;
  var body = document.getElementById('rider-flow-body');
  var title = document.getElementById('rider-flow-title');
  if (!body || !oid) return;
  var ord = state.orders.find(function (o) { return o.orderId === oid; });
  if (!ord) { closeModal('modal-rider-flow'); stopRiderFlowGpsWatch(); return; }

  if (title) title.textContent = '🛵 ' + ord.orderId + ' • ' + ord.customerName;

  var rCleanPh = String(ord.customerPhone || '').replace(/\D/g, '');
  var rWaPh = rCleanPh.length === 10 ? ('91' + rCleanPh) : rCleanPh;
  var rMapTarget = ord.lat != null
    ? ('https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(ord.lat + ',' + ord.lng) + '&travelmode=driving')
    : (ord.mapsUrl || 'https://maps.google.com');
  var shopLat = Number(state.settings.shopLat || 29.3854421);
  var shopLng = Number(state.settings.shopLng || 76.9487159);
  var shopNavUrl = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(shopLat + ',' + shopLng) + '&travelmode=driving';
  var pcs = getOrderTotalPiecesCount(ord);
  var rItemsSummary = (ord.items && ord.items.length)
    ? ord.items.map(function (it) { return esc(it.name) + ' ×' + it.qty; }).join(', ')
    : (tRider('r_instant_bag') + (pcs > 0 ? (' • ' + pcs + ' ' + tRider('r_pieces_unit')) : ''));

  var isAppointed = !!ord.riderAppointed;
  var arrivedOk = !!ord.riderArrivedAtLocation;
  var damageChecked = !!ord.riderDamageChecked;
  var isPickedUp = (ord.status === 'Picked Up' || ord.status === 'In Processing' || ord.status === 'Ready for Delivery' || ord.status === 'Delivered');
  var isHandoverDone = !!ord.handoverConfirmed;
  var isShopReturnDone = !!ord.shopReturnConfirmed;
  var isDelArrived = !!ord.riderDeliveryArrived;
  var isDelivered = (ord.status === 'Delivered');

  var activeStepIdx = 0;
  if (isDelivered) activeStepIdx = 5;
  else if (isShopReturnDone || ord.status === 'Ready for Delivery') activeStepIdx = 4;
  else if (isPickedUp) activeStepIdx = 3;
  else if (arrivedOk) activeStepIdx = 2;
  else if (isAppointed) activeStepIdx = 1;

  var stepperHtml = buildBlinkitStepperHtml(activeStepIdx);

  var custDetailBannerHtml =
    '<div style="padding:10px 12px;border-radius:12px;background:var(--pearl);border:1.5px solid var(--border);margin-bottom:10px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:3px;">' +
        '<strong style="font-size:14.5px;color:var(--black);">' + esc(ord.customerName) + '</strong>' +
        renderStaffDeliveryBadge(ord.deliveryType, ord.createdAt, 24) +
      '</div>' +
      renderFirstOrderBadgeHtml(ord, getPersonalPortalLang('rider') !== 'en') +
      '<div style="font-size:12.5px;color:var(--text-secondary);margin-bottom:2px;">📞 +91 ' + esc(rCleanPh) + '</div>' +
      '<div style="font-size:12.5px;color:var(--muted);margin-bottom:4px;">📍 ' + esc(ord.addressText || '') + '</div>' +
      '<div style="font-size:11.5px;color:var(--royal-deep);font-weight:700;margin-bottom:8px;">🧺 ' + rItemsSummary + '</div>' +
      (ord.note ? '<div style="font-size:11.5px;color:#B45309;font-weight:700;margin-bottom:8px;">📝 ' + esc(ord.note) + '</div>' : '') +
      '<div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:6px;">' +
        '<a href="tel:+91' + esc(rCleanPh) + '" class="btn btn-primary btn-sm">' + esc(tRider('r_call')) + '</a>' +
        '<a href="https://wa.me/' + esc(rWaPh) + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">' + esc(tRider('r_wa')) + '</a>' +
        '<a href="' + esc(rMapTarget) + '" target="_blank" rel="noopener" class="btn btn-outline btn-sm">' + esc(tRider('r_map')) + '</a>' +
      '</div>' +
    '</div>';

  var stepHtml = '';
  if (isDelivered) {
    stepHtml =
      '<div style="text-align:center;padding:24px 10px;">' +
        '<div style="font-size:44px;margin-bottom:8px;">✅</div>' +
        '<div style="font-size:17px;font-weight:900;color:var(--green);">' + esc(tRider('r_done_msg')) + '</div>' +
      '</div>';
  } else if (!isAppointed) {
    stepHtml =
      '<div style="font-size:13.5px;font-weight:800;margin-bottom:10px;">' + esc(tRider('r_step_1_title')) + '</div>' +
      buildBlinkitSwipeSliderHtml({
        action: 'appoint',
        orderId: ord.orderId,
        label: tRider('bp_slide_start'),
        locked: false
      });
  } else if (!arrivedOk) {
    // STRICT BLINKIT GEOFENCE LOCK: Cannot mark Arrived until within 120m of customer location!
    var geoP = computeRiderGeofenceState(ord.lat, ord.lng, RIDER_GEOFENCE_CUSTOMER_M);
    stepHtml =
      '<div style="font-size:13.5px;font-weight:800;margin-bottom:8px;">' + esc(tRider('r_step_2_title')) + '</div>' +
      buildBlinkitGeofenceCardHtml(geoP, tRider('bp_geo_locked_cust'), rMapTarget, ord.lat, ord.lng) +
      buildBlinkitSwipeSliderHtml({
        action: 'pickup_arrived',
        orderId: ord.orderId,
        label: geoP.inside ? tRider('bp_slide_arrived') : tRider('bp_slide_locked'),
        locked: !geoP.inside,
        lockedMsg: tRider('bp_geo_too_far_toast')
      });
  } else if (!isPickedUp && !damageChecked) {
    var mode = riderFlowDamageMode[oid] || 'none';
    var draft = pendingOrderPhotoDrafts[oid] || {};
    stepHtml =
      '<div style="font-size:13.5px;font-weight:800;margin-bottom:10px;">' + esc(tRider('r_step_3_title')) + '</div>' +
      '<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">' +
        '<button type="button" class="btn ' + (mode === 'none' ? 'btn-royal' : 'btn-outline') + ' rider-step-big-btn" data-rider-dmg-mode="none" data-order-id="' + esc(oid) + '">' + esc(tRider('r_step_3_nodmg')) + '</button>' +
        '<button type="button" class="btn ' + (mode === 'damage' ? 'btn-danger' : 'btn-outline') + ' rider-step-big-btn" data-rider-dmg-mode="damage" data-order-id="' + esc(oid) + '">' + esc(tRider('r_step_3_dmg')) + '</button>' +
      '</div>' +
      (mode === 'none'
        ? '<button type="button" class="btn btn-primary rider-step-big-btn" data-rider-confirm-nodmg="' + esc(oid) + '">' + esc(tRider('r_step_3_continue')) + '</button>'
        : '<div style="padding:10px;background:var(--pearl);border:1.5px solid var(--danger-border);border-radius:12px;">' +
            '<label class="photo-picker-btn">📷 ' + esc(draft.dataUrl ? tRider('r_step_3_change') : tRider('r_step_3_choose')) + '<input type="file" accept="image/*" style="display:none;" data-rider-flow-photo-file="' + esc(oid) + '" /></label>' +
            (draft.dataUrl
              ? '<div style="margin-bottom:8px;display:flex;align-items:center;gap:8px;"><img src="' + esc(draft.dataUrl) + '" style="width:58px;height:58px;object-fit:cover;border-radius:8px;" /><span style="font-size:12px;font-weight:800;color:var(--green);">' + esc(tRider('r_step_3_ready')) + '</span></div>'
              : '') +
            '<input type="text" class="form-input" style="padding:8px 10px;font-size:13px;margin-bottom:8px;" placeholder="' + esc(tRider('r_step_3_ph')) + '" value="' + esc(draft.caption || '') + '" data-rider-flow-photo-cap="' + esc(oid) + '" />' +
            '<button type="button" class="btn btn-royal rider-step-big-btn" data-rider-flow-upload-photo="' + esc(oid) + '">' + esc(tRider('r_step_3_send')) + '</button>' +
          '</div>');
  } else if (!isPickedUp) {
    var isInstant = !ord.items || !ord.items.length;
    var curCnt = Number(ord.pieceCount || 1);
    var pieceCounterHtml = isInstant
      ? '<div style="padding:10px 12px;border-radius:12px;background:var(--royal-soft);border:1.5px solid var(--royal-border);margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
          '<div style="font-size:13px;font-weight:800;">👕 ' + esc(tRider('r_pieces_title')) + '</div>' +
          '<div class="qty-stepper">' +
            '<button type="button" data-rider-piece-delta="-1" data-order-id="' + esc(oid) + '">−</button>' +
            '<span style="min-width:26px;text-align:center;">' + curCnt + '</span>' +
            '<button type="button" data-rider-piece-delta="1" data-order-id="' + esc(oid) + '">+</button>' +
          '</div>' +
        '</div>'
      : '';
    stepHtml =
      '<div style="font-size:13.5px;font-weight:800;margin-bottom:10px;">' + esc(tRider('r_step_4_title')) + '</div>' +
      pieceCounterHtml +
      buildBlinkitSwipeSliderHtml({
        action: 'picked_up',
        orderId: ord.orderId,
        label: tRider('bp_slide_picked'),
        locked: false
      });
  } else if (!isHandoverDone) {
    var handoverDoneList = Array.isArray(ord.handoverPiecesDone) ? ord.handoverPiecesDone : [];
    var assignedEmp = ord.assignedEmployeeId || 'VENDOR-01';
    var pieceRows = (ord.items && ord.items.length)
      ? ord.items.map(function (it, pIdx) {
          var pKey = it.name + '::' + pIdx;
          var isDone = handoverDoneList.indexOf(pKey) !== -1;
          return (
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:var(--pearl);border:1.5px solid ' + (isDone ? 'var(--royal)' : 'var(--border)') + ';border-radius:10px;margin-bottom:6px;">' +
              '<div style="font-size:13px;font-weight:700;">' + (pIdx + 1) + '. ' + esc(it.name) + ' × ' + it.qty + '</div>' +
              '<button type="button" class="btn ' + (isDone ? 'btn-royal' : 'btn-subtle') + ' btn-sm" data-toggle-handover-piece="' + esc(ord.orderId + '::' + pKey) + '">' + esc(isDone ? tRider('r_step_5_checked') : tRider('r_step_5_check')) + '</button>' +
            '</div>'
          );
        }).join('')
      : '<div style="font-size:12.5px;color:var(--muted);margin-bottom:8px;">' + esc(tRider('r_step_5_bag_handover')) + (pcs > 0 ? (' (' + pcs + ' ' + esc(tRider('r_pieces_unit')) + ')') : '') + '</div>';
    stepHtml =
      '<div style="font-size:13.5px;font-weight:800;margin-bottom:10px;">' + esc(tRider('r_step_5_title')) + '</div>' +
      pieceRows +
      '<div style="margin-top:10px;">' +
        '<input type="text" class="form-input" style="margin-bottom:8px;font-size:13.5px;" placeholder="' + esc(tRider('r_step_5_emp_ph')) + '" value="' + esc(assignedEmp) + '" data-rider-emp-id="' + esc(ord.orderId) + '" />' +
        '<button type="button" class="btn btn-primary rider-step-big-btn" data-confirm-employee-handover="' + esc(ord.orderId) + '">' + esc(tRider('r_step_5_btn')) + '</button>' +
      '</div>';
  } else if (!isShopReturnDone && ord.status !== 'Ready for Delivery') {
    // Shop return geofence for Rider (150m of Sakura Shop)
    var geoShop = computeRiderGeofenceState(shopLat, shopLng, RIDER_GEOFENCE_SHOP_M);
    stepHtml =
      '<div style="font-size:13.5px;font-weight:800;margin-bottom:8px;">' + esc(tRider('r_step_5b_title')) + '</div>' +
      buildBlinkitGeofenceCardHtml(geoShop, tRider('bp_geo_locked_shop'), shopNavUrl, shopLat, shopLng) +
      '<button type="button" class="btn ' + (geoShop.inside ? 'btn-royal' : 'btn-subtle') + ' rider-step-big-btn" data-confirm-shop-return="' + esc(ord.orderId) + '">' +
        esc(geoShop.inside ? tRider('r_step_5b_btn') : tRider('bp_slide_locked_shop')) +
      '</button>';
  } else if (!isDelArrived) {
    // STRICT BLINKIT DELIVERY GEOFENCE: Rider MUST reach customer doorstep (<=120m) before marking Delivered!
    var geoDel = computeRiderGeofenceState(ord.lat, ord.lng, RIDER_GEOFENCE_CUSTOMER_M);
    stepHtml =
      '<div style="font-size:13.5px;font-weight:800;margin-bottom:8px;">' + esc(tRider('bp_step_6a_title')) + '</div>' +
      buildBlinkitGeofenceCardHtml(geoDel, tRider('bp_geo_locked_cust'), rMapTarget, ord.lat, ord.lng) +
      buildBlinkitSwipeSliderHtml({
        action: 'delivery_arrived',
        orderId: ord.orderId,
        label: geoDel.inside ? tRider('bp_slide_del_arrived') : tRider('bp_slide_locked'),
        locked: !geoDel.inside,
        lockedMsg: tRider('bp_geo_too_far_toast')
      });
  } else {
    var finalAmt = ord.finalBillAmount != null && Number(ord.finalBillAmount) > 0 ? Number(ord.finalBillAmount) : getOrderEstimatedAmount(ord).min;
    var isPaidR = ord.paymentStatus === 'Paid';
    var payBoxHtml = '';
    if (finalAmt > 0) {
      payBoxHtml = isPaidR
        ? '<div style="padding:10px 12px;border-radius:10px;background:rgba(22,163,74,0.12);border:1.5px solid #16A34A;color:var(--green);font-size:13px;font-weight:900;margin-bottom:10px;">' + esc(tRider('r_paid_already')) + ' • ' + formatINR(finalAmt) + (ord.paymentMode ? (' (' + esc(ord.paymentMode) + ')') : '') + '</div>'
        : '<div style="padding:10px 12px;border-radius:10px;background:#FEF3C7;border:1.5px solid #F59E0B;margin-bottom:10px;">' +
            '<div style="font-size:14px;font-weight:900;color:#92400E;margin-bottom:7px;">💰 ' + esc(tRider('r_collect_cash_lbl')) + ': ' + formatINR(finalAmt) + '</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">' +
              '<button type="button" class="btn btn-primary btn-sm" data-rider-mark-paid="' + esc(ord.orderId + '::Cash') + '">' + esc(tRider('r_mark_paid_cash')) + '</button>' +
              '<button type="button" class="btn btn-royal btn-sm" data-rider-mark-paid="' + esc(ord.orderId + '::UPI') + '">' + esc(tRider('r_mark_paid_upi')) + '</button>' +
            '</div>' +
          '</div>';
    }
    var geoDelFinal = computeRiderGeofenceState(ord.lat, ord.lng, RIDER_GEOFENCE_CUSTOMER_M);
    stepHtml =
      payBoxHtml +
      '<div style="font-size:13.5px;font-weight:800;margin-bottom:10px;">' + esc(tRider('r_step_6_title')) + '</div>' +
      buildBlinkitSwipeSliderHtml({
        action: 'delivered',
        orderId: ord.orderId,
        label: geoDelFinal.inside ? tRider('bp_slide_delivered') : tRider('bp_slide_locked'),
        locked: !geoDelFinal.inside,
        lockedMsg: tRider('bp_geo_too_far_toast')
      });
  }

  body.innerHTML = stepperHtml + custDetailBannerHtml + stepHtml;
  initBlinkitSwipeSliders(body);
}

function getRiderDeliveredTodayCount() {
  var todayStr = new Date().toDateString();
  return (state.orders || []).filter(function (o) {
    return o && o.status === 'Delivered' && o.deliveredAt && new Date(o.deliveredAt).toDateString() === todayStr;
  }).length;
}

function renderRiderOrderCardsListHtml(list, isHistoryTab) {
  if (!list.length) {
    return '<div class="card" style="text-align:center;padding:28px 16px;font-size:13.5px;font-weight:700;color:var(--muted);">' +
      esc(isHistoryTab ? tRider('r_no_history') : tRider('r_no_orders')) +
    '</div>';
  }
  var shopLat = Number(state.settings.shopLat || 29.3854421);
  var shopLng = Number(state.settings.shopLng || 76.9487159);
  var refLat = (state.riderLive && state.riderLive.lat != null) ? Number(state.riderLive.lat) : shopLat;
  var refLng = (state.riderLive && state.riderLive.lng != null) ? Number(state.riderLive.lng) : shopLng;

  return '<div style="display:flex;flex-direction:column;gap:10px;">' +
    list.map(function (ord) {
      var cleanPh = String(ord.customerPhone || '').replace(/\D/g, '');
      var waPhone = cleanPh.length === 10 ? ('91' + cleanPh) : cleanPh;
      var mapTarget = ord.lat != null
        ? ('https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(ord.lat + ',' + ord.lng) + '&travelmode=driving')
        : (ord.mapsUrl || ('https://maps.google.com/?q=' + encodeURIComponent(ord.addressText || '')));
      var itemsCount = getOrderTotalPiecesCount(ord);
      var started = !!(ord.riderAppointed || ord.status !== 'Pickup Requested');
      var isDelivered = ord.status === 'Delivered';
      var distPill = (ord.lat != null && ord.lng != null)
        ? '<span class="bp-dist-badge">📍 ' + esc(formatDistanceMeters(computeDistanceKm(refLat, refLng, Number(ord.lat), Number(ord.lng)) * 1000)) + '</span>'
        : '';
      var collectAmt = ord.finalBillAmount != null && Number(ord.finalBillAmount) > 0 ? Number(ord.finalBillAmount) : 0;
      var payTag = collectAmt > 0
        ? (ord.paymentStatus === 'Paid'
            ? '<div style="font-size:11.5px;font-weight:800;color:var(--green);margin-bottom:6px;">✅ ' + esc(tRider('r_paid_already')) + ' • ' + formatINR(collectAmt) + '</div>'
            : '<div style="font-size:12px;font-weight:900;color:#B45309;margin-bottom:6px;">💰 ' + esc(tRider('r_collect_cash_lbl')) + ': ' + formatINR(collectAmt) + '</div>')
        : '';

      return (
        '<div class="card bp-order-card' + (ord.deliveryType === 'Express' ? ' is-express' : '') + '">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;flex-wrap:wrap;">' +
            '<div style="display:flex;align-items:center;gap:6px;">' +
              '<strong style="font-size:14px;">' + esc(ord.orderId) + '</strong>' +
              distPill +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:6px;">' +
              renderStaffDeliveryBadge(ord.deliveryType, ord.createdAt, 24) +
              '<span class="status-pill">' + esc(translateStatusForRole(ord.status, 'rider')) + '</span>' +
            '</div>' +
          '</div>' +
          '<div style="font-size:15px;font-weight:800;">' + esc(ord.customerName) + (itemsCount ? (' • ' + itemsCount + ' ' + esc(tRider('r_pieces_unit'))) : '') + '</div>' +
          renderFirstOrderBadgeHtml(ord, getPersonalPortalLang('rider') !== 'en') +
          '<div style="font-size:12.5px;color:var(--muted);margin:3px 0 6px;">📍 ' + esc(ord.addressText) + '</div>' +
          payTag +
          '<div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:6px;margin-bottom:9px;">' +
            '<a href="tel:+91' + esc(cleanPh) + '" class="btn btn-primary btn-sm">' + esc(tRider('r_call')) + '</a>' +
            '<a href="https://wa.me/' + esc(waPhone) + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">' + esc(tRider('r_wa')) + '</a>' +
            '<a href="' + esc(mapTarget) + '" target="_blank" rel="noopener" class="btn btn-outline btn-sm">' + esc(tRider('r_map')) + '</a>' +
          '</div>' +
          (!isDelivered
            ? '<button type="button" class="btn btn-royal rider-step-big-btn" style="padding:11px;background:#0C831F;border-color:#0C831F;" data-open-rider-flow="' + esc(ord.orderId) + '">' +
                esc(started ? tRider('r_next_btn') : tRider('r_start_btn')) +
              '</button>'
            : (ord.deliveredAt ? '<div style="font-size:11.5px;color:var(--green);font-weight:800;">✅ ' + esc(new Date(ord.deliveredAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })) + '</div>' : '')) +
        '</div>'
      );
    }).join('') +
  '</div>';
}

function renderRiderPortal() {
  var body = document.getElementById('staff-portal-body');
  if (!body) return;
  syncRiderBottomNavUI();
  var isDutyOn = !!(state.riderLive && state.riderLive.active);
  var curPage = state.riderPage || 'queue';
  var doneToday = getRiderDeliveredTodayCount();

  if (curPage === 'queue' && isDutyOn && riderViewMode === 'map') {
    var unpickedCnt = getUnpickedLiveOrdersForMap().length;
    body.innerHTML =
      '<div class="rider-fs-wrap">' +
        '<div id="rider-fullscreen-map-box" style="width:100%;height:100%;"></div>' +
        '<div class="rider-fs-top">' +
          '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
            '<button type="button" class="duty-switch-btn compact on" data-rider-toggle-duty="1" aria-label="Toggle Rider Duty"><span class="duty-switch-knob">✓</span></button>' +
            '<span class="bp-online-dot"></span>' +
            '<div id="rider-fs-duty-count" style="font-size:13px;font-weight:900;color:#4ADE80;white-space:nowrap;">' + esc(tRider('r_duty_on')) + ' (' + unpickedCnt + ')</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">' +
            '<button type="button" class="btn btn-subtle btn-sm" style="padding:5px 10px;font-size:11.5px;background:#1E293B;color:#FFFFFF;border-color:#334155;" data-rider-view-mode="list">' + esc(tRider('r_view_list')) + '</button>' +
            '<button type="button" class="btn btn-subtle btn-sm" style="padding:5px 8px;font-size:11.5px;background:#1E293B;color:#FFFFFF;border-color:#334155;" data-staff-pull-cloud="1">🔄</button>' +
          '</div>' +
        '</div>' +
        '<div id="rider-fs-bottom-box" class="rider-fs-bottom"></div>' +
      '</div>';
    setTimeout(initRiderFullScreenMap, 40);
    return;
  }

  destroyRiderFullMap();

  var mapBackBtn = (curPage === 'queue' && isDutyOn)
    ? '<button type="button" class="btn btn-royal btn-sm" style="padding:6px 10px;font-size:12px;background:#0C831F;border-color:#16A34A;" data-rider-view-mode="map">' + esc(tRider('r_view_map')) + '</button>'
    : '';

  var dutyCard =
    '<div class="bp-partner-strip' + (isDutyOn ? '' : ' offline') + '">' +
      '<div style="min-width:0;flex:1;">' +
        '<div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">' +
          (isDutyOn ? '<span class="bp-online-dot"></span>' : '') +
          '<span style="font-size:15.5px;font-weight:900;color:' + (isDutyOn ? '#4ADE80' : '#E4E4E7') + ';">' + esc(isDutyOn ? tRider('r_duty_on') : tRider('r_duty_off')) + '</span>' +
          '<span class="bp-stat-chip">🏆 ' + esc(tRider('bp_today_done')) + ': ' + doneToday + '</span>' +
        '</div>' +
        '<div style="font-size:11.5px;color:#CBD5E1;margin-top:3px;">' + esc(isDutyOn ? tRider('r_duty_sub_on') : tRider('r_duty_sub_off')) + '</div>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:7px;flex-shrink:0;">' +
        mapBackBtn +
        '<button type="button" class="duty-switch-btn' + (isDutyOn ? ' on' : '') + '" data-rider-toggle-duty="1" aria-label="Toggle Rider Duty">' +
          '<span class="duty-switch-knob">' + (isDutyOn ? '✓' : '⏻') + '</span>' +
        '</button>' +
        '<button type="button" class="btn btn-subtle btn-sm" style="padding:7px 9px;background:#1E293B;color:#FFFFFF;border-color:#334155;" data-staff-pull-cloud="1">🔄</button>' +
      '</div>' +
    '</div>';

  var allValid = (state.orders || []).filter(function (o) { return o && o.status !== 'Cancelled'; });
  var list = [];
  if (curPage === 'done') {
    list = allValid.filter(function (o) {
      return o.status === 'Delivered' && isWithinRolling15Days(o.deliveredAt || o.updatedAt);
    });
  } else if (curPage === 'active') {
    list = allValid.filter(function (o) {
      return o.status === 'Pickup Requested' || o.status === 'Picked Up' || o.status === 'In Processing' || o.status === 'Ready for Delivery';
    });
  } else {
    if (!isDutyOn) {
      body.innerHTML = dutyCard +
        '<div class="card" style="text-align:center;padding:28px 16px;font-size:13.5px;font-weight:700;color:var(--muted);">' +
          esc(tRider('r_no_new_off')) +
        '</div>';
      return;
    }
    list = getUnpickedLiveOrdersForMap();
  }

  body.innerHTML = dutyCard + renderRiderOrderCardsListHtml(list, curPage === 'done');
}

function getAdminDashboardCounts() {
  var all = state.orders || [];
  var total = all.length;
  var pending = 0;
  var express = 0;
  var dailyCleared = 0;
  var todayStr = new Date().toDateString();

  for (var i = 0; i < all.length; i++) {
    var o = all[i];
    if (!o) continue;
    if (o.status !== 'Delivered' && o.status !== 'Cancelled') {
      pending++;
    }
    if (o.deliveryType === 'Express' && o.status !== 'Cancelled') {
      express++;
    }
    if (o.status === 'Delivered') {
      var refDate = o.deliveredAt || o.createdAt || '';
      if (refDate && new Date(refDate).toDateString() === todayStr) {
        dailyCleared++;
      }
    }
  }
  return {
    total: total,
    pending: pending,
    express: express,
    dailyCleared: dailyCleared
  };
}

function getOrderEstimatedAmount(ord) {
  if (!ord) return { min: 0, max: 0, hasRange: false, pieces: 0, surchargeMin: 0 };
  var items = Array.isArray(ord.items) ? ord.items : [];
  var pieces = 0;
  var baseMin = 0, baseMax = 0, hasRange = false;
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    var q = Number(it.qty || 1);
    pieces += q;
    var uMin = it.confirmedUnitPrice != null ? Number(it.confirmedUnitPrice) : Number(it.minPrice || 0);
    var uMax = it.confirmedUnitPrice != null
      ? Number(it.confirmedUnitPrice)
      : (it.maxPrice != null && Number(it.maxPrice) > Number(it.minPrice || 0) ? Number(it.maxPrice) : uMin);
    if (it.confirmedUnitPrice == null && ((it.maxPrice != null && Number(it.maxPrice) > Number(it.minPrice || 0)) || it.unitLabel)) {
      hasRange = true;
    }
    baseMin += uMin * q;
    baseMax += uMax * q;
  }
  var pct = ord.deliveryType === 'Express'
    ? (ord.expressSurchargePct != null ? Number(ord.expressSurchargePct) : Number(state.settings.expressSurchargePct || 30))
    : 0;
  var surMin = ord.deliveryType === 'Express' ? calcExpressChargeForAmount(baseMin, pct) : 0;
  var surMax = ord.deliveryType === 'Express' ? calcExpressChargeForAmount(baseMax, pct) : 0;
  var delFee = Number(ord.deliveryFee || 0);
  return {
    min: baseMin + surMin + delFee,
    max: baseMax + surMax + delFee,
    hasRange: hasRange,
    pieces: pieces,
    surchargeMin: surMin,
    deliveryFee: delFee
  };
}

function buildAdminHomeDetailHtml(categoryKey) {
  var all = state.orders || [];
  var todayStr = new Date().toDateString();
  var stats = getAdminDashboardCounts();

  var filtered = [];
  var title = 'Total Orders';
  var subtitle = 'Complete record of all pickups & revenue overview';
  var accentColor = 'var(--royal)';

  if (categoryKey === 'pending') {
    title = '⏳ Pending Orders';
    subtitle = 'Active pickups, in-processing & ready-for-delivery queue';
    accentColor = 'var(--royal)';
    filtered = all.filter(function (o) { return o && o.status !== 'Delivered' && o.status !== 'Cancelled'; });
  } else if (categoryKey === 'express') {
    title = '⚡ Express Orders';
    subtitle = '24-hour priority orders & live countdown status';
    accentColor = '#D97706';
    filtered = all.filter(function (o) { return o && o.deliveryType === 'Express' && o.status !== 'Cancelled'; });
  } else if (categoryKey === 'dailyCleared') {
    title = '✅ Daily Cleared Orders';
    subtitle = 'Orders completed & delivered today (' + new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ')';
    accentColor = 'var(--green)';
    filtered = all.filter(function (o) {
      if (!o || o.status !== 'Delivered') return false;
      var refDate = o.deliveredAt || o.createdAt || '';
      return refDate && new Date(refDate).toDateString() === todayStr;
    });
  } else {
    categoryKey = 'total';
    title = '📦 Total Orders Overview';
    subtitle = 'All recorded pickups (Active, Delivered & Cancelled)';
    filtered = all.filter(function (o) { return !!o; });
  }

  // Compute rich category metrics
  var sumMin = 0, sumDel = 0, sumPieces = 0, sumExpressFee = 0;
  var stCounts = { 'Pickup Requested': 0, 'Picked Up': 0, 'In Processing': 0, 'Ready for Delivery': 0, 'Delivered': 0, 'Cancelled': 0 };
  var overdueExpress = 0;
  for (var i = 0; i < filtered.length; i++) {
    var o = filtered[i];
    stCounts[o.status] = (stCounts[o.status] || 0) + 1;
    var est = getOrderEstimatedAmount(o);
    if (o.status !== 'Cancelled') {
      sumMin += est.min;
      sumDel += est.deliveryFee;
      sumPieces += est.pieces;
      sumExpressFee += est.surchargeMin;
    }
    if (o.deliveryType === 'Express' && o.status !== 'Delivered' && o.status !== 'Cancelled') {
      if (formatExpress24hClockText(o.createdAt).overdue) overdueExpress++;
    }
  }

  var breakdownPills = '';
  if (categoryKey === 'total') {
    breakdownPills =
      '<div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:6px;margin-top:10px;">' +
        '<div style="padding:8px;border-radius:10px;background:var(--pearl);border:1px solid var(--border);text-align:center;"><div style="font-size:15px;font-weight:900;color:var(--royal);">' + stats.pending + '</div><div style="font-size:10.5px;color:var(--muted);font-weight:700;">Active</div></div>' +
        '<div style="padding:8px;border-radius:10px;background:var(--pearl);border:1px solid var(--border);text-align:center;"><div style="font-size:15px;font-weight:900;color:var(--green);">' + (stCounts['Delivered'] || 0) + '</div><div style="font-size:10.5px;color:var(--muted);font-weight:700;">Delivered</div></div>' +
        '<div style="padding:8px;border-radius:10px;background:var(--pearl);border:1px solid var(--border);text-align:center;"><div style="font-size:15px;font-weight:900;color:var(--red);">' + (stCounts['Cancelled'] || 0) + '</div><div style="font-size:10.5px;color:var(--muted);font-weight:700;">Cancelled</div></div>' +
      '</div>';
  } else if (categoryKey === 'pending') {
    breakdownPills =
      '<div style="display:grid;grid-template-columns:repeat(2, 1fr);gap:6px;margin-top:10px;font-size:11.5px;font-weight:800;">' +
        '<div style="padding:7px 9px;border-radius:8px;background:var(--pearl);border:1px solid var(--border);">📥 Requested: ' + (stCounts['Pickup Requested'] || 0) + '</div>' +
        '<div style="padding:7px 9px;border-radius:8px;background:var(--pearl);border:1px solid var(--border);">🛵 Picked Up: ' + (stCounts['Picked Up'] || 0) + '</div>' +
        '<div style="padding:7px 9px;border-radius:8px;background:var(--pearl);border:1px solid var(--border);">🧺 Processing: ' + (stCounts['In Processing'] || 0) + '</div>' +
        '<div style="padding:7px 9px;border-radius:8px;background:var(--pearl);border:1px solid var(--border);">📦 Ready: ' + (stCounts['Ready for Delivery'] || 0) + '</div>' +
      '</div>';
  } else if (categoryKey === 'express') {
    breakdownPills =
      '<div style="display:grid;grid-template-columns:repeat(2, 1fr);gap:6px;margin-top:10px;font-size:11.5px;font-weight:800;">' +
        '<div style="padding:7px 9px;border-radius:8px;background:rgba(245,158,11,0.12);border:1px solid #F59E0B;color:#B45309;">⚡ Express Charge Est: ' + formatINR(sumExpressFee) + '</div>' +
        '<div style="padding:7px 9px;border-radius:8px;background:' + (overdueExpress ? 'var(--danger-soft)' : 'var(--pearl)') + ';border:1px solid ' + (overdueExpress ? 'var(--danger-border)' : 'var(--border)') + ';color:' + (overdueExpress ? 'var(--red)' : 'var(--green)') + ';">' + (overdueExpress ? ('⚠️ Overdue (>24h): ' + overdueExpress) : '✓ All Within 24h') + '</div>' +
      '</div>';
  } else {
    var allTimeDelivered = all.filter(function (o) { return o && o.status === 'Delivered'; }).length;
    breakdownPills =
      '<div style="display:grid;grid-template-columns:repeat(2, 1fr);gap:6px;margin-top:10px;font-size:11.5px;font-weight:800;">' +
        '<div style="padding:7px 9px;border-radius:8px;background:rgba(22,163,74,0.10);border:1px solid rgba(22,163,74,0.35);color:var(--green);">👕 Garments Today: ' + sumPieces + '</div>' +
        '<div style="padding:7px 9px;border-radius:8px;background:var(--pearl);border:1px solid var(--border);">🏆 All-Time Delivered: ' + allTimeDelivered + '</div>' +
      '</div>';
  }

  var switcherBar =
    '<div class="staff-tabs" style="margin-bottom:10px;">' +
      '<button type="button" class="chip' + (categoryKey === 'total' ? ' active' : '') + '" data-admin-home-card="total">All (' + stats.total + ')</button>' +
      '<button type="button" class="chip' + (categoryKey === 'pending' ? ' active' : '') + '" data-admin-home-card="pending">Pending (' + stats.pending + ')</button>' +
      '<button type="button" class="chip' + (categoryKey === 'express' ? ' active' : '') + '" data-admin-home-card="express">⚡ Express (' + stats.express + ')</button>' +
      '<button type="button" class="chip' + (categoryKey === 'dailyCleared' ? ' active' : '') + '" data-admin-home-card="dailyCleared">✅ Today (' + stats.dailyCleared + ')</button>' +
    '</div>';

  var listHtml = '';
  if (!filtered.length) {
    listHtml =
      '<div class="card" style="text-align:center;padding:28px 16px;">' +
        '<div style="font-size:15px;font-weight:800;margin-bottom:4px;">No orders in this section</div>' +
        '<div style="font-size:12.5px;color:var(--muted);">Switch filter above or tap Sync to fetch latest cloud orders.</div>' +
      '</div>';
  } else {
    listHtml = filtered.map(function (ord) {
      var est = getOrderEstimatedAmount(ord);
      var amtTxt = est.min > 0
        ? (est.hasRange ? (formatINR(est.min) + ' – ' + formatINR(est.max)) : formatINR(est.min))
        : 'Instant Pickup (TBD)';
      var createdTxt = '';
      try { createdTxt = new Date(ord.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) {}
      var cleanPh = String(ord.customerPhone || '').replace(/\D/g, '');
      var waPh = cleanPh.length === 10 ? ('91' + cleanPh) : cleanPh;
      var mapHref = ord.mapsUrl || (ord.lat != null ? ('https://maps.google.com/?q=' + ord.lat + ',' + ord.lng) : '');
      var itemsListHtml = (ord.items && ord.items.length)
        ? ord.items.map(function (it) {
            return '<div style="font-size:12px;display:flex;justify-content:space-between;gap:6px;padding:2px 0;border-bottom:1px dashed var(--border);">' +
              '<span>' + esc(it.name) + ' <span style="color:var(--muted);">(' + esc(it.service) + ')</span> × ' + it.qty + '</span>' +
              '<strong>' + esc(it.confirmedUnitPrice != null ? formatINR(it.confirmedUnitPrice) : formatPriceDisplay(it.minPrice, it.maxPrice, it.unitLabel)) + '</strong>' +
            '</div>';
          }).join('')
        : '<div style="font-size:12px;color:var(--muted);">⚡ Instant Doorstep Pickup' + (ord.note ? (' • Note: ' + esc(ord.note)) : '') + '</div>';

      var opsTags = [];
      if (ord.riderAppointed) opsTags.push(ord.riderArrivedAtLocation ? '📍 Rider Reached' : '🛵 Rider On Way');
      if (ord.handoverConfirmed) opsTags.push('🤝 Handover: ' + (ord.assignedEmployeeId || 'Staff'));
      if (Array.isArray(ord.pendingPhotos) && ord.pendingPhotos.length) opsTags.push('📷 ' + ord.pendingPhotos.length + ' Pending Photo');

      return (
        '<div class="card card-royal" style="padding:13px;">' +
          '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
                '<strong style="font-size:14px;">' + esc(ord.orderId) + '</strong>' +
                '<span class="status-pill' + (ord.status === 'Cancelled' ? ' cancelled' : '') + '">' + esc(ord.status) + '</span>' +
              '</div>' +
              '<div style="font-size:13.5px;font-weight:800;margin-top:3px;">' + esc(ord.customerName) + ' • +91 ' + esc(ord.customerPhone) + '</div>' +
              '<div style="font-size:11.5px;color:var(--muted);margin-top:1px;">🕒 ' + esc(createdTxt) + ' • 📍 ' + esc(ord.addressText) + '</div>' +
            '</div>' +
            renderStaffDeliveryBadge(ord.deliveryType, ord.createdAt) +
          '</div>' +
          (opsTags.length
            ? '<div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px;">' +
                opsTags.map(function (t) { return '<span class="royal-badge" style="font-size:10.5px;">' + esc(t) + '</span>'; }).join('') +
              '</div>'
            : '') +
          '<div style="margin:6px 0 8px;">' + itemsListHtml + '</div>' +
          '<div style="display:flex;align-items:center;justify-content:space-between;font-size:13px;font-weight:800;padding-top:6px;border-top:1px solid var(--border);margin-bottom:9px;">' +
            '<span>Bill Est. (' + (ord.distanceKm != null ? (Number(ord.distanceKm).toFixed(1) + ' km') : 'Local') + ')</span>' +
            '<span style="color:var(--royal-deep);">' + esc(amtTxt) + '</span>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:6px;margin-bottom:6px;">' +
            '<a href="tel:+91' + esc(cleanPh) + '" class="btn btn-primary btn-sm" style="padding:6px 4px;font-size:11.5px;">📞 Call</a>' +
            '<a href="https://wa.me/' + esc(waPh) + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm" style="padding:6px 4px;font-size:11.5px;">💬 WA</a>' +
            (mapHref ? '<a href="' + esc(mapHref) + '" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="padding:6px 4px;font-size:11.5px;">🗺️ Pin</a>' : '<span class="btn btn-subtle btn-sm" style="padding:6px 4px;font-size:11px;opacity:0.6;">No Pin</span>') +
          '</div>' +
          '<button type="button" class="btn btn-royal btn-block btn-sm" data-admin-jump-order="' + esc(ord.orderId) + '">⚙️ Edit / Confirm Price &amp; Status →</button>' +
        '</div>'
      );
    }).join('');
  }

  return (
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">' +
      '<button type="button" class="btn btn-subtle btn-sm" data-admin-home-back="1">← Back to Overview</button>' +
      '<button type="button" class="btn btn-outline btn-sm" data-staff-pull-cloud="1">🔄 Sync</button>' +
    '</div>' +
    switcherBar +
    '<div class="card card-royal" style="margin-bottom:12px;border-color:' + accentColor + ';">' +
      '<div style="font-size:17px;font-weight:900;">' + title + '</div>' +
      '<div style="font-size:12px;color:var(--muted);margin-top:2px;">' + esc(subtitle) + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;">' +
        '<div style="padding:9px 10px;border-radius:10px;background:var(--pearl);border:1px solid var(--border);">' +
          '<div style="font-size:11px;color:var(--muted);font-weight:700;">Orders Shown</div>' +
          '<div style="font-size:18px;font-weight:900;color:var(--black);">' + filtered.length + ' <span style="font-size:11.5px;color:var(--muted);font-weight:700;">(' + sumPieces + ' pcs)</span></div>' +
        '</div>' +
        '<div style="padding:9px 10px;border-radius:10px;background:var(--pearl);border:1px solid var(--border);">' +
          '<div style="font-size:11px;color:var(--muted);font-weight:700;">Est. Billing Value</div>' +
          '<div style="font-size:18px;font-weight:900;color:var(--royal-deep);">' + formatINR(sumMin) + '</div>' +
        '</div>' +
      '</div>' +
      breakdownPills +
    '</div>' +
    '<div style="display:flex;flex-direction:column;gap:10px;">' + listHtml + '</div>'
  );
}

function buildAdminHomeDashboardHtml() {
  if (state.adminHomeDetail) {
    return buildAdminHomeDetailHtml(state.adminHomeDetail);
  }
  var stats = getAdminDashboardCounts();
  var pendingPhotosCnt = 0;
  var activeEstRevenue = 0;
  for (var i = 0; i < (state.orders || []).length; i++) {
    var o = state.orders[i];
    if (!o) continue;
    pendingPhotosCnt += Math.max(Array.isArray(o.pendingPhotos) ? o.pendingPhotos.length : 0, Number(o.pendingPhotoCount || 0));
    if (o.status !== 'Cancelled') activeEstRevenue += getOrderEstimatedAmount(o).min;
  }
  var bookingOpen = state.settings.bookingOpen !== false;

  return (
    '<div class="card-dark" style="margin-bottom:14px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
        '<span class="royal-badge" style="background:rgba(29,78,216,0.32);color:#93C5FD;border-color:#3B82F6;">📊 LIVE BUSINESS OVERVIEW</span>' +
        '<button type="button" class="btn btn-subtle btn-sm" style="padding:4px 10px;font-size:11.5px;" data-staff-pull-cloud="1">🔄 Sync</button>' +
      '</div>' +
      '<div style="font-size:20px;font-weight:900;">Sakura Admin Home</div>' +
      '<div style="font-size:12px;color:#CBD5E1;margin-top:2px;">Tap any block below for full order breakdown &amp; quick actions</div>' +
    '</div>' +

    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">' +
      '<button type="button" class="card card-royal admin-home-stat-card" style="padding:16px 14px;" data-admin-home-card="total">' +
        '<div style="font-size:11.5px;font-weight:800;color:var(--muted);text-transform:uppercase;letter-spacing:0.04em;">Total Orders</div>' +
        '<div style="font-size:32px;font-weight:900;color:var(--black);margin-top:6px;line-height:1.1;">' + stats.total + '</div>' +
        '<div style="font-size:11px;color:var(--muted);font-weight:700;margin-top:4px;">All recorded pickups</div>' +
        '<div class="admin-home-stat-link">View Details →</div>' +
      '</button>' +

      '<button type="button" class="card card-royal admin-home-stat-card" style="padding:16px 14px;" data-admin-home-card="pending">' +
        '<div style="font-size:11.5px;font-weight:800;color:var(--muted);text-transform:uppercase;letter-spacing:0.04em;">Pending Orders</div>' +
        '<div style="font-size:32px;font-weight:900;color:var(--royal);margin-top:6px;line-height:1.1;">' + stats.pending + '</div>' +
        '<div style="font-size:11px;color:var(--muted);font-weight:700;margin-top:4px;">Active in queue</div>' +
        '<div class="admin-home-stat-link">View Queue →</div>' +
      '</button>' +

      '<button type="button" class="card admin-home-stat-card" style="padding:16px 14px;border:1.5px solid #F59E0B;" data-admin-home-card="express">' +
        '<div style="font-size:11.5px;font-weight:800;color:#B45309;text-transform:uppercase;letter-spacing:0.04em;">⚡ Express Orders</div>' +
        '<div style="font-size:32px;font-weight:900;color:#D97706;margin-top:6px;line-height:1.1;">' + stats.express + '</div>' +
        '<div style="font-size:11px;color:var(--muted);font-weight:700;margin-top:4px;">24h priority queue</div>' +
        '<div class="admin-home-stat-link" style="color:#D97706;">View Express →</div>' +
      '</button>' +

      '<button type="button" class="card admin-home-stat-card" style="padding:16px 14px;border:1.5px solid var(--green);" data-admin-home-card="dailyCleared">' +
        '<div style="font-size:11.5px;font-weight:800;color:var(--green);text-transform:uppercase;letter-spacing:0.04em;">✅ Daily Cleared</div>' +
        '<div style="font-size:32px;font-weight:900;color:var(--green);margin-top:6px;line-height:1.1;">' + stats.dailyCleared + '</div>' +
        '<div style="font-size:11px;color:var(--muted);font-weight:700;margin-top:4px;">Delivered today</div>' +
        '<div class="admin-home-stat-link" style="color:var(--green);">View Today →</div>' +
      '</button>' +
    '</div>' +

    (function () {
      var mOnly = state.adminSlaMonthOnly !== false;
      var sla = computeVendorExpressStats(mOnly);
      return (
        '<div class="card card-royal" style="margin-bottom:14px;padding:13px 14px;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">' +
            '<div>' +
              '<div style="font-size:14px;font-weight:900;">⚡ Vendor Express Tracker (18h / 20h)</div>' +
              '<div style="font-size:11px;color:var(--muted);">Incentive Eligible = returned within 20h • Late (&gt;20h) = No Incentive</div>' +
            '</div>' +
            '<div class="theme-seg">' +
              '<button type="button" class="theme-seg-btn' + (mOnly ? ' active' : '') + '" style="padding:4px 8px;font-size:10.5px;" data-admin-sla-range="month">Month</button>' +
              '<button type="button" class="theme-seg-btn' + (!mOnly ? ' active' : '') + '" style="padding:4px 8px;font-size:10.5px;" data-admin-sla-range="all">All</button>' +
            '</div>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:6px;text-align:center;">' +
            '<div style="padding:7px 4px;border-radius:10px;background:rgba(22,163,74,0.10);border:1px solid rgba(22,163,74,0.35);">' +
              '<div style="font-size:17px;font-weight:900;color:var(--green);">' + sla.onTime + '</div>' +
              '<div style="font-size:9.5px;font-weight:800;color:var(--muted);">≤18h On-Time</div>' +
            '</div>' +
            '<div style="padding:7px 4px;border-radius:10px;background:#FEF3C7;border:1px solid #F59E0B;">' +
              '<div style="font-size:17px;font-weight:900;color:#B45309;">' + sla.grace + '</div>' +
              '<div style="font-size:9.5px;font-weight:800;color:#92400E;">18–20h Grace</div>' +
            '</div>' +
            '<div style="padding:7px 4px;border-radius:10px;background:var(--royal-soft);border:1px solid var(--royal-border);">' +
              '<div style="font-size:17px;font-weight:900;color:var(--royal-deep);">' + sla.eligible + '</div>' +
              '<div style="font-size:9.5px;font-weight:800;color:var(--royal-deep);">Incentive OK</div>' +
            '</div>' +
            '<div style="padding:7px 4px;border-radius:10px;background:var(--danger-soft);border:1px solid var(--danger-border);">' +
              '<div style="font-size:17px;font-weight:900;color:var(--red);">' + sla.late + '</div>' +
              '<div style="font-size:9.5px;font-weight:800;color:var(--red);">&gt;20h Late</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    })() +

    '<div class="card" style="padding:13px 14px;display:flex;flex-direction:column;gap:8px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;font-size:12.5px;">' +
        '<span style="color:var(--muted);font-weight:700;">💰 Total Est. Order Value</span>' +
        '<strong style="color:var(--royal-deep);font-size:14px;">' + formatINR(activeEstRevenue) + '</strong>' +
      '</div>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;font-size:12.5px;">' +
        '<span style="color:var(--muted);font-weight:700;">🏪 Customer Bookings</span>' +
        '<strong style="color:' + (bookingOpen ? 'var(--green)' : 'var(--red)') + ';">' + (bookingOpen ? '🟢 Open' : '🔴 Paused') + '</strong>' +
      '</div>' +
      (pendingPhotosCnt > 0
        ? '<button type="button" class="btn btn-outline btn-sm btn-block" style="border-color:#F59E0B;color:#B45309;margin-top:2px;" data-admin-open-controls-tab="orders">📷 Review ' + pendingPhotosCnt + ' Pending Garment Photo(s) →</button>'
        : '') +
    '</div>'
  );
}

function buildAdminNotificationsPageHtml() {
  var list = (state.notifications || []).filter(function (n) {
    return n.targetRole === 'admin' || n.targetRole === 'all';
  });

  var pendingPhotoCards = [];
  for (var i = 0; i < state.orders.length; i++) {
    var o = state.orders[i];
    if (o && Array.isArray(o.pendingPhotos) && o.pendingPhotos.length > 0) {
      pendingPhotoCards.push(
        '<div class="card" style="margin-bottom:10px;border:1.5px solid #F59E0B;">' +
          '<div style="font-size:13.5px;font-weight:800;margin-bottom:6px;">📷 Pending Photo Check — ' + esc(o.orderId) + ' (' + esc(o.customerName) + ')</div>' +
          o.pendingPhotos.map(function (p) {
            return (
              '<div style="display:flex;align-items:center;gap:8px;padding:6px;background:var(--pearl);border:1px solid var(--border);border-radius:8px;margin-bottom:6px;">' +
                '<img src="' + esc(p.dataUrl) + '" alt="Pending" style="width:62px;height:62px;object-fit:cover;border-radius:6px;flex-shrink:0;" />' +
                '<div style="min-width:0;flex:1;">' +
                  '<div style="font-size:11.5px;font-weight:800;">By ' + esc(p.uploadedByRole || 'STAFF') + '</div>' +
                  '<div style="font-size:12px;color:var(--muted);">' + esc(p.caption || 'No note') + '</div>' +
                  '<div style="display:flex;gap:6px;margin-top:6px;">' +
                    '<button type="button" class="btn btn-royal btn-sm" style="padding:4px 10px;font-size:11px;" data-approve-photo="' + esc(o.orderId + '::' + p.id) + '">✓ Accept</button>' +
                    '<button type="button" class="btn btn-danger btn-sm" style="padding:4px 10px;font-size:11px;" data-reject-photo="' + esc(o.orderId + '::' + p.id) + '">✕ Reject</button>' +
                  '</div>' +
                '</div>' +
              '</div>'
            );
          }).join('') +
        '</div>'
      );
    }
  }

  var notifRows = list.length
    ? list.map(function (n) {
        var tm = '';
        try { tm = new Date(n.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) {}
        return (
          '<div class="card" style="padding:11px 13px;border-color:' + (n.acked ? 'var(--border)' : 'var(--royal)') + ';">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
              '<div style="min-width:0;flex:1;">' +
                '<div style="font-size:13px;font-weight:800;">' + esc(n.title) + '</div>' +
                '<div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">' + esc(n.body) + '</div>' +
                (tm ? '<div style="font-size:10.5px;color:var(--muted);margin-top:4px;">' + esc(tm) + '</div>' : '') +
              '</div>' +
              (!n.acked
                ? '<button type="button" class="btn btn-royal btn-sm" style="padding:5px 10px;font-size:11.5px;white-space:nowrap;" data-ack-notif-id="' + esc(n.id) + '">OK</button>'
                : '<span style="font-size:11px;color:var(--green);font-weight:800;">✓ Read</span>') +
            '</div>' +
          '</div>'
        );
      }).join('')
    : '<div class="card" style="text-align:center;padding:26px;color:var(--muted);">No admin notifications right now.</div>';

  return (
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">' +
      '<div>' +
        '<div style="font-size:17px;font-weight:900;">🔔 Admin Notifications</div>' +
        '<div style="font-size:12px;color:var(--muted);">Live alerts, rider updates &amp; photo checks</div>' +
      '</div>' +
      '<div style="display:flex;gap:6px;">' +
        '<button type="button" class="btn btn-outline btn-sm" data-admin-ack-all="1">✓ Mark All OK</button>' +
        '<button type="button" class="btn btn-subtle btn-sm" data-staff-pull-cloud="1">🔄</button>' +
      '</div>' +
    '</div>' +
    pendingPhotoCards.join('') +
    '<div style="display:flex;flex-direction:column;gap:8px;">' + notifRows + '</div>'
  );
}

var adminEmbeddedRiderMap = null;
function buildAdminRiderPageHtml() {
  var rl = state.riderLive || {};
  var hasCoords = rl.lat != null && !isNaN(Number(rl.lat));
  var updTxt = rl.updatedAt ? new Date(rl.updatedAt).toLocaleTimeString('en-IN') : 'Waiting for signal';
  var activeRiderOrders = (state.orders || []).filter(function (o) {
    return o && o.status !== 'Delivered' && o.status !== 'Cancelled';
  });

  var ordersHtml = activeRiderOrders.length
    ? activeRiderOrders.map(function (ord) {
        return (
          '<div class="card" style="padding:12px 14px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">' +
              '<strong>' + esc(ord.orderId) + ' • ' + esc(ord.customerName) + '</strong>' +
              renderStaffDeliveryBadge(ord.deliveryType, ord.createdAt) +
            '</div>' +
            '<div style="font-size:12px;color:var(--muted);margin-bottom:6px;">📍 ' + esc(ord.addressText) + '</div>' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
              '<span class="status-pill">' + esc(ord.status) + '</span>' +
              '<button type="button" class="btn btn-royal btn-sm" data-open-live-rider="' + esc(ord.orderId) + '">🗺️ Track Order Pin</button>' +
            '</div>' +
          '</div>'
        );
      }).join('')
    : '<div class="card" style="text-align:center;padding:22px;color:var(--muted);">No active pickup/delivery runs right now.</div>';

  return (
    '<div class="card card-royal" style="margin-bottom:12px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">' +
        '<div>' +
          '<div style="font-size:16px;font-weight:900;">🛵 Live Rider Tracking</div>' +
          '<div style="font-size:12px;color:var(--royal-deep);font-weight:700;">' +
            (hasCoords
              ? ('🟢 GPS: ' + Number(rl.lat).toFixed(5) + ', ' + Number(rl.lng).toFixed(5) + ' • ' + esc(updTxt))
              : '⚪ Waiting for Rider GPS signal...') +
          '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-subtle btn-sm" data-staff-pull-cloud="1">🔄 Refresh</button>' +
      '</div>' +
      '<div id="admin-rider-live-map" class="map-picker-box" style="height:240px;"></div>' +
    '</div>' +
    '<div style="font-size:14px;font-weight:800;margin-bottom:8px;">Active Rider Tasks (' + activeRiderOrders.length + ')</div>' +
    '<div style="display:flex;flex-direction:column;gap:10px;">' + ordersHtml + '</div>'
  );
}

function initAdminEmbeddedRiderMap() {
  var el = document.getElementById('admin-rider-live-map');
  if (!el) return;
  if (adminEmbeddedRiderMap) {
    try { adminEmbeddedRiderMap.destroy(); } catch (e) {}
    adminEmbeddedRiderMap = null;
  }
  var rl = state.riderLive || {};
  var shopLat = Number(state.settings.shopLat || 29.3854421);
  var shopLng = Number(state.settings.shopLng || 76.9487159);
  var rLat = (rl.lat != null && !isNaN(Number(rl.lat))) ? Number(rl.lat) : shopLat;
  var rLng = (rl.lng != null && !isNaN(Number(rl.lng))) ? Number(rl.lng) : shopLng;

  var riderPinHtml = '<div style="width:30px;height:30px;border-radius:50%;background:#16A34A;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;font-size:15px;">🛵</div>';
  adminEmbeddedRiderMap = createSakuraSlippyMap('admin-rider-live-map', {
    lat: rLat,
    lng: rLng,
    zoom: 15,
    getFocusCoords: function () {
      var cur = state.riderLive || {};
      return {
        lat: (cur.lat != null && !isNaN(Number(cur.lat))) ? Number(cur.lat) : shopLat,
        lng: (cur.lng != null && !isNaN(Number(cur.lng))) ? Number(cur.lng) : shopLng
      };
    }
  });
  if (adminEmbeddedRiderMap) {
    adminEmbeddedRiderMap.setMarker('shop', shopLat, shopLng, '<div class="sakura-shop-pin"></div>', 12, 12, 'Sakura Shop');
    adminEmbeddedRiderMap.setMarker('rider', rLat, rLng, riderPinHtml, 15, 15, 'Rider (' + (rl.riderId || 'RDR-01') + ')');
  }
}

function updateAdminEmbeddedRiderMapCoords() {
  if (!adminEmbeddedRiderMap) return;
  var rl = state.riderLive || {};
  var shopLat = Number(state.settings.shopLat || 29.3854421);
  var shopLng = Number(state.settings.shopLng || 76.9487159);
  var rLat = (rl.lat != null && !isNaN(Number(rl.lat))) ? Number(rl.lat) : shopLat;
  var rLng = (rl.lng != null && !isNaN(Number(rl.lng))) ? Number(rl.lng) : shopLng;
  var riderPinHtml = '<div style="width:30px;height:30px;border-radius:50%;background:#16A34A;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;font-size:15px;">🛵</div>';
  adminEmbeddedRiderMap.setMarker('rider', rLat, rLng, riderPinHtml, 15, 15, 'Rider (' + (rl.riderId || 'RDR-01') + ')');
}

function renderAdminPortal() {
  var body = document.getElementById('staff-portal-body');
  destroyMapInstance('admin-shop-map-box');
  if (adminEmbeddedRiderMap) { try { adminEmbeddedRiderMap.destroy(); } catch (er) {} adminEmbeddedRiderMap = null; }
  var page = state.adminPage || 'home';
  syncAdminBottomNavUI();

  if (page === 'home') {
    body.innerHTML = buildAdminHomeDashboardHtml();
    return;
  }

  if (page === 'notifications') {
    body.innerHTML = buildAdminNotificationsPageHtml();
    return;
  }

  if (page === 'rider') {
    body.innerHTML = buildAdminRiderPageHtml();
    setTimeout(initAdminEmbeddedRiderMap, 80);
    return;
  }

  // page === 'controls': Full Admin Controls (Orders & Prices, Catalog & Rates, Shop Pin/Logo/Contact, Firebase & Referrals, Role PINs)
  var tabs = [
    { id: 'orders', label: 'Orders & Prices' },
    { id: 'catalog', label: 'Catalog & Rates' },
    { id: 'branding', label: 'Shop Pin, Logo & Contact' },
    { id: 'cloud', label: 'Firebase & Referrals' },
    { id: 'security', label: 'Role PINs' }
  ];

  var tabBarHtml = '<div class="staff-tabs">' + tabs.map(function (t) {
    return '<button type="button" class="chip' + (state.adminTab === t.id ? ' active' : '') + '" data-admin-tab="' + t.id + '">' + t.label + '</button>';
  }).join('') + '</div>';

  var contentHtml = '';
  if (state.adminTab === 'orders') contentHtml = buildAdminOrdersHtml();
  if (state.adminTab === 'catalog') contentHtml = buildAdminCatalogHtml();
  if (state.adminTab === 'branding') contentHtml = buildAdminBrandingHtml();
  if (state.adminTab === 'cloud') contentHtml = buildAdminCloudHtml();
  if (state.adminTab === 'security') contentHtml = buildAdminSecurityHtml();

  destroyMapInstance('admin-shop-map-box');
  if (adminEmbeddedRiderMap) {
    try { adminEmbeddedRiderMap.destroy(); } catch (er) {}
    adminEmbeddedRiderMap = null;
  }

  body.innerHTML = tabBarHtml + contentHtml;

  if (state.adminTab === 'branding') {
    setTimeout(function () {
      initInteractiveMap('admin-shop-map-box', state.settings.shopLat, state.settings.shopLng, true, function (lat, lng) {
        state.adminPinCoords = { lat: lat, lng: lng };
        var latInp = document.getElementById('set-shop-lat');
        var lngInp = document.getElementById('set-shop-lng');
        if (latInp) latInp.value = lat;
        if (lngInp) lngInp.value = lng;
      });
    }, 90);
  }
}

var adminOrderSearchQuery = '';
var adminOrderStatusFilter = 'ALL';

function buildAdminOrdersHtml() {
  var statuses = ['Pickup Requested', 'Picked Up', 'In Processing', 'Ready for Delivery', 'Delivered', 'Cancelled'];
  if (!state.orders.length) {
    return '<div class="card" style="text-align:center;padding:28px;">No orders recorded yet.</div>';
  }

  var allItemOptions = state.catalog.map(function (cat) {
    return cat.items.map(function (it) {
      return '<option value="' + esc(it.id) + '">' + esc(cat.name + ' — ' + it.name + ' (' + formatPriceDisplay(it.minPrice, it.maxPrice, it.unitLabel) + ')') + '</option>';
    }).join('');
  }).join('');

  var qLower = String(adminOrderSearchQuery || '').trim().toLowerCase();
  var filteredOrders = state.orders.filter(function (o) {
    if (!o) return false;
    if (adminOrderStatusFilter !== 'ALL' && o.status !== adminOrderStatusFilter) return false;
    if (!qLower) return true;
    var hay = (String(o.orderId || '') + ' ' + String(o.customerName || '') + ' ' + String(o.customerPhone || '') + ' ' + String(o.addressText || '')).toLowerCase();
    return hay.indexOf(qLower) !== -1;
  });

  var searchBarHtml =
    '<div class="card card-royal" style="padding:10px 12px;">' +
      '<div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;">' +
        '<input type="search" id="admin-orders-search-input" class="form-input" style="padding:8px 11px;font-size:13px;" placeholder="🔍 Search by Name, Phone, or Order ID..." value="' + esc(adminOrderSearchQuery) + '" />' +
        (adminOrderSearchQuery ? '<button type="button" id="admin-orders-search-clear" class="btn btn-subtle btn-sm">✕</button>' : '') +
      '</div>' +
      '<div style="display:flex;gap:5px;overflow-x:auto;padding-bottom:2px;">' +
        ['ALL', 'Pickup Requested', 'Picked Up', 'In Processing', 'Ready for Delivery', 'Delivered', 'Cancelled'].map(function (sf) {
          var lbl = sf === 'ALL' ? ('All (' + state.orders.length + ')') : sf;
          return '<button type="button" class="chip' + (adminOrderStatusFilter === sf ? ' active' : '') + '" style="padding:4px 9px;font-size:11px;white-space:nowrap;" data-admin-ord-filter="' + esc(sf) + '">' + esc(lbl) + '</button>';
        }).join('') +
      '</div>' +
    '</div>';

  var adminOldCount = state.orders.filter(function (o) {
    return o && (o.status === 'Cancelled' || o.status === 'Delivered');
  }).length;
  var adminBulkBar = adminOldCount > 0
    ? '<div class="card" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
        '<span style="font-size:12px;font-weight:700;color:var(--muted);">Completed / Canceled: ' + adminOldCount + '</span>' +
        '<button type="button" class="btn btn-danger btn-sm" style="padding:5px 10px;font-size:11.5px;" data-admin-delete-old-orders="1">🗑️ Delete Old / Canceled (' + adminOldCount + ')</button>' +
      '</div>'
    : '';

  var pendingPhotoOrders = state.orders.filter(function (o) {
    return o && ((Array.isArray(o.pendingPhotos) && o.pendingPhotos.length > 0) || Number(o.pendingPhotoCount || 0) > 0);
  });
  var pendingPhotoAlertBar = pendingPhotoOrders.length > 0
    ? '<div class="card" style="padding:10px 12px;background:#FFFBEB;border:1.5px solid #F59E0B;color:#B45309;font-size:12.5px;font-weight:800;">📷 ' + pendingPhotoOrders.length + ' order(s) have pending garment photos waiting for your Accept/Reject below.</div>'
    : '';

  var cardsHtml = filteredOrders.length
    ? filteredOrders.map(function (ord) {
      var isUnlocked = !!(state.adminUnlockedOrders && state.adminUnlockedOrders[ord.orderId]);
      var opts = statuses.map(function (st) {
        return '<option value="' + esc(st) + '"' + (ord.status === st ? ' selected' : '') + '>' + esc(st) + '</option>';
      }).join('');

      var delFee = Number(ord.deliveryFee || 0);
      var pcs = getOrderTotalPiecesCount(ord);
      var itemsHtml = (ord.items || []).map(function (it, idx) {
        var isRange = (it.maxPrice != null && Number(it.maxPrice) > Number(it.minPrice)) || !!it.unitLabel;
        var snapPrice = formatPriceDisplay(it.minPrice, it.maxPrice, it.unitLabel);

        var stepperHtml = isUnlocked
          ? '<div class="qty-stepper">' +
              '<button type="button" data-admin-ord-qty="-1" data-order-id="' + esc(ord.orderId) + '" data-item-idx="' + idx + '">−</button>' +
              '<span>' + it.qty + '</span>' +
              '<button type="button" data-admin-ord-qty="1" data-order-id="' + esc(ord.orderId) + '" data-item-idx="' + idx + '">+</button>' +
            '</div>'
          : '<span style="font-size:12.5px;font-weight:800;padding:5px 10px;border-radius:8px;background:var(--white);border:1px solid var(--border);color:var(--black);">Qty: ' + it.qty + '</span>';

        return (
          '<div style="padding:8px;background:var(--pearl);border:1px solid var(--border);border-radius:10px;margin-bottom:6px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
              '<div style="min-width:0;flex:1;">' +
                '<div style="font-size:13px;font-weight:800;">' + esc(it.name) + '</div>' +
                '<div style="font-size:11px;color:var(--muted);">' + esc(it.categoryName) + ' • ' + esc(it.service) + ' • Snapshot: ' + esc(snapPrice) + '</div>' +
              '</div>' +
              stepperHtml +
            '</div>' +
            (isRange
              ? '<div style="display:flex;align-items:center;gap:6px;margin-top:6px;">' +
                  '<span style="font-size:11.5px;font-weight:700;">Final Unit ₹:</span>' +
                  '<input type="number" class="form-input" style="padding:5px 8px;width:110px;font-size:12.5px;" value="' + (it.confirmedUnitPrice != null ? esc(it.confirmedUnitPrice) : '') + '" placeholder="Final ₹" data-confirm-price-input="' + esc(ord.orderId + '::' + idx) + '" />' +
                  '<button type="button" class="btn btn-royal btn-sm" style="padding:5px 10px;" data-save-confirmed-price="' + esc(ord.orderId + '::' + idx) + '">Lock ₹</button>' +
                '</div>'
              : '') +
          '</div>'
        );
      }).join('');

      if (!itemsHtml && pcs > 0) {
        itemsHtml = '<div style="font-size:12px;font-weight:800;color:var(--royal-deep);margin-bottom:6px;">👕 Instant Pickup • Rider Count: ' + pcs + ' piece(s)</div>';
      }

      var addItemBarHtml = isUnlocked
        ? '<div style="display:flex;gap:6px;margin-top:8px;">' +
            '<select class="form-select" style="padding:7px 9px;font-size:12px;" data-admin-add-select="' + esc(ord.orderId) + '">' + allItemOptions + '</select>' +
            '<button type="button" class="btn btn-primary btn-sm" data-admin-add-item-btn="' + esc(ord.orderId) + '">+ Add</button>' +
          '</div>'
        : '';

      var editToggleRow =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;">' +
          '<span style="font-size:11.5px;color:var(--muted);font-weight:700;">' +
            (isUnlocked ? '🔓 Edit Mode ON: +/- &amp; Add unlocked' : '🔒 Qty &amp; items locked against accidental minus') +
          '</span>' +
          '<button type="button" class="btn ' + (isUnlocked ? 'btn-primary' : 'btn-outline') + ' btn-sm" data-admin-toggle-edit="' + esc(ord.orderId) + '">' +
            (isUnlocked ? '🔒 Done Edit' : '✏️ Edit Items') +
          '</button>' +
        '</div>';

      var vendorOpsHtml = '';
      var sla = evaluateVendorExpressSla(ord);
      var slaPill = '';
      if (sla && sla.hours != null) {
        var hStr = sla.hours.toFixed(1) + 'h';
        if (sla.bucket === 'ontime') slaPill = '<span style="font-size:10.5px;font-weight:800;color:var(--green);background:rgba(22,163,74,0.12);border:1px solid #16A34A;padding:2px 7px;border-radius:999px;">⚡ Vendor On-Time (' + hStr + ')</span>';
        else if (sla.bucket === 'grace') slaPill = '<span style="font-size:10.5px;font-weight:800;color:#B45309;background:#FEF3C7;border:1px solid #F59E0B;padding:2px 7px;border-radius:999px;">⚡ Vendor Grace (' + hStr + ')</span>';
        else if (sla.bucket === 'late' || sla.bucket === 'late_active') slaPill = '<span style="font-size:10.5px;font-weight:800;color:var(--red);background:var(--danger-soft);border:1px solid var(--danger-border);padding:2px 7px;border-radius:999px;">❌ Vendor Late (' + hStr + ' — No Incentive)</span>';
      }
      var canReceiveBack = (ord.handoverConfirmed || ord.vendorReceived || ord.status === 'In Processing' || ord.status === 'Ready for Delivery') && !ord.shopReturnConfirmed && ord.status !== 'Delivered' && ord.status !== 'Cancelled';
      if (canReceiveBack || ord.shopReturnConfirmed || slaPill || ord.vendorIssueNote) {
        vendorOpsHtml =
          '<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:var(--pearl);border:1px solid var(--border);display:flex;flex-direction:column;gap:6px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
              '<span style="font-size:11.5px;font-weight:800;">🏭 Vendor: ' + (ord.shopReturnConfirmed ? '✅ Returned & Double-Checked at Shop' : (ord.vendorReceived ? '✓ Received by Vendor' : '⏳ Handed to Vendor')) + '</span>' +
              slaPill +
            '</div>' +
            (ord.vendorIssueNote ? '<div style="font-size:11.5px;font-weight:800;color:var(--red);">⚠️ Vendor Issue: ' + esc(ord.vendorIssueNote) + '</div>' : '') +
            (canReceiveBack ? '<button type="button" class="btn btn-royal btn-sm btn-block" data-confirm-shop-return="' + esc(ord.orderId) + '">✓ Double-Check &amp; Receive Back at Shop</button>' : '') +
          '</div>';
      }

      var hasBillImg = !!(ord.billPhotoDataUrl || ord.hasBillPhoto);
      var paySt = ord.paymentStatus === 'Paid' ? 'Paid' : 'Unpaid';
      var payMode = ord.paymentMode || 'Cash';
      var billPanelHtml =
        '<div style="margin-top:9px;padding:10px;border-radius:10px;background:var(--royal-soft);border:1.5px solid var(--royal-border);">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:7px;">' +
            '<span style="font-size:12px;font-weight:900;color:var(--royal-deep);">🧾 Customer Bill &amp; Payment</span>' +
            (hasBillImg ? '<button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px;font-size:11px;" data-open-bill-lightbox="' + esc(ord.orderId) + '">👁️ View Sent Bill</button>' : '') +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr auto;gap:6px;margin-bottom:7px;">' +
            '<input type="number" class="form-input" style="padding:6px 8px;font-size:12.5px;" placeholder="Final Bill ₹" value="' + (ord.finalBillAmount != null ? esc(ord.finalBillAmount) : '') + '" data-admin-bill-amt="' + esc(ord.orderId) + '" />' +
            '<select class="form-select" style="padding:6px 8px;font-size:12px;" data-admin-pay-state="' + esc(ord.orderId) + '">' +
              '<option value="Unpaid"' + (paySt === 'Unpaid' ? ' selected' : '') + '>⏳ Unpaid</option>' +
              '<option value="Paid::Cash"' + (paySt === 'Paid' && payMode === 'Cash' ? ' selected' : '') + '>✅ Paid (Cash)</option>' +
              '<option value="Paid::UPI"' + (paySt === 'Paid' && payMode === 'UPI' ? ' selected' : '') + '>✅ Paid (UPI)</option>' +
            '</select>' +
            '<button type="button" class="btn btn-primary btn-sm" style="padding:6px 10px;font-size:11.5px;" data-admin-save-billing="' + esc(ord.orderId) + '">Save</button>' +
          '</div>' +
          '<label class="photo-picker-btn" style="margin:0;padding:8px;font-size:12px;">🧾 ' + (hasBillImg ? 'Replace &amp; Re-Send Bill Photo to Customer' : 'Upload &amp; Send Bill Photo to Customer') +
            '<input type="file" accept="image/*" style="display:none;" data-admin-bill-photo-file="' + esc(ord.orderId) + '" />' +
          '</label>' +
        '</div>';

      var tot = computeCartTotals(ord.items || [], ord.deliveryType, delFee);
      var totalDisplay = (ord.finalBillAmount != null && Number(ord.finalBillAmount) > 0)
        ? (formatINR(ord.finalBillAmount) + ' (Final Bill)')
        : ((ord.items && ord.items.length)
            ? (tot.hasRange ? (formatINR(tot.totalMin) + ' - ' + formatINR(tot.totalMax) + ' (Est.)') : formatINR(tot.totalMin))
            : ('Delivery: ' + (delFee === 0 ? 'Free' : '₹' + delFee)));

      var adminCancelBtn =
        '<div style="display:grid;grid-template-columns:' + (ord.status !== 'Cancelled' && ord.status !== 'Delivered' ? '1fr 1fr' : '1fr') + ';gap:6px;margin-top:8px;">' +
          (ord.status !== 'Cancelled' && ord.status !== 'Delivered'
            ? '<button type="button" class="btn btn-danger btn-sm" data-admin-cancel-order="' + esc(ord.orderId) + '">✕ Cancel Order</button>'
            : '') +
          '<button type="button" class="btn btn-subtle btn-sm" style="color:var(--red);border-color:var(--danger-border);" data-admin-delete-order="' + esc(ord.orderId) + '">🗑️ Delete Order</button>' +
        '</div>';

      return (
        '<div class="card">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">' +
            '<strong>' + esc(ord.orderId) + ' • ' + esc(ord.customerName) + '</strong>' +
            renderStaffDeliveryBadge(ord.deliveryType, ord.createdAt, 24) +
          '</div>' +
          '<div style="font-size:12px;color:var(--muted);margin-bottom:4px;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
            '<span>📞 ' + esc(ord.customerPhone) + ' • 📍 ' + esc(ord.addressText) + (isPhoneBlocked(ord.customerPhone) ? ' <strong style="color:var(--red);">[BLOCKED]</strong>' : '') + '</span>' +
            '<button type="button" class="btn ' + (isPhoneBlocked(ord.customerPhone) ? 'btn-outline' : 'btn-subtle') + ' btn-sm" style="padding:3px 8px;font-size:10.5px;' + (isPhoneBlocked(ord.customerPhone) ? '' : 'color:var(--red);border-color:var(--danger-border);') + '" data-admin-toggle-block-phone="' + esc(ord.customerPhone) + '">' + (isPhoneBlocked(ord.customerPhone) ? '✓ Unblock' : '🚫 Block') + '</button>' +
          '</div>' +
          renderFirstOrderBadgeHtml(ord, false) +
          '<div style="font-size:11.5px;color:var(--royal-deep);font-weight:700;margin-bottom:8px;">🚚 ' + (ord.distanceKm != null ? (Number(ord.distanceKm).toFixed(2) + ' km • ') : '') + (delFee === 0 ? 'Free Delivery' : '₹' + delFee + ' Delivery') + '</div>' +
          itemsHtml +
          editToggleRow +
          addItemBarHtml +
          vendorOpsHtml +
          billPanelHtml +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid var(--border);">' +
            '<div style="font-size:13px;">Total: <strong>' + totalDisplay + '</strong></div>' +
            '<select class="form-select" style="width:auto;padding:7px 10px;font-size:12.5px;" data-staff-status="' + esc(ord.orderId) + '">' + opts + '</select>' +
          '</div>' +
          buildAdminPhotoSectionHtml(ord) +
          adminCancelBtn +
        '</div>'
      );
    }).join('')
    : '<div class="card" style="text-align:center;padding:24px;color:var(--muted);font-weight:700;">No orders match your search/filter.</div>';

  return '<div style="display:flex;flex-direction:column;gap:14px;">' +
    searchBarHtml +
    pendingPhotoAlertBar +
    adminBulkBar +
    cardsHtml +
  '</div>';
}

function buildAdminCatalogHtml() {
  var catOptions = state.catalog.map(function (c) {
    return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>';
  }).join('');

  var serviceOptions = ['Dry Clean', 'Steam Iron', 'Laundry', 'Charak', 'Upholstery', 'Footwear', 'Other'].map(function (s) {
    return '<option value="' + s + '">' + s + '</option>';
  }).join('');

  var addForms =
    '<div class="card card-royal" style="margin-bottom:14px;">' +
      '<div style="font-size:14.5px;font-weight:800;margin-bottom:8px;">Add New Category or Item</div>' +
      '<div style="display:flex;gap:6px;margin-bottom:12px;">' +
        '<input id="admin-new-cat-name" class="form-input" style="padding:8px 10px;font-size:13px;" placeholder="New Category Name" />' +
        '<button type="button" id="admin-add-cat-btn" class="btn btn-primary btn-sm">+ Category</button>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">' +
        '<select id="admin-new-item-cat" class="form-select" style="padding:8px;font-size:12.5px;">' + catOptions + '</select>' +
        '<select id="admin-new-item-srv" class="form-select" style="padding:8px;font-size:12.5px;">' + serviceOptions + '</select>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:2fr 1fr 1fr;gap:6px;margin-bottom:8px;">' +
        '<input id="admin-new-item-name" class="form-input" style="padding:8px;font-size:12.5px;" placeholder="Garment / Item Name" />' +
        '<input id="admin-new-item-min" type="number" class="form-input" style="padding:8px;font-size:12.5px;" placeholder="Max ₹ (MRP)" />' +
        '<input id="admin-new-item-max" type="number" class="form-input" style="padding:8px;font-size:12.5px;" placeholder="Base ₹ (opt)" />' +
      '</div>' +
      '<button type="button" id="admin-add-item-btn" class="btn btn-royal btn-block btn-sm">+ Add Item to Catalog</button>' +
    '</div>';

  var catsHtml = state.catalog.map(function (cat, cIdx) {
    var rows = cat.items.map(function (it, iIdx) {
      return (
        '<div style="padding:9px 12px;border-bottom:1px solid var(--border);display:flex;flex-direction:column;gap:6px;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">' +
            '<input type="text" class="form-input" style="padding:5px 8px;font-size:12.5px;font-weight:700;" value="' + esc(it.name) + '" data-edit-item-name="' + esc(cat.id + '::' + it.id) + '" />' +
            '<button type="button" class="btn btn-subtle btn-sm" style="padding:4px 8px;" data-move-item="' + esc(cat.id + '::' + iIdx + '::-1') + '">↑</button>' +
            '<button type="button" class="btn btn-subtle btn-sm" style="padding:4px 8px;" data-move-item="' + esc(cat.id + '::' + iIdx + '::1') + '">↓</button>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
            '<input type="number" class="form-input" style="width:80px;padding:5px 7px;font-size:12px;" value="' + esc(it.minPrice) + '" data-edit-item-min="' + esc(cat.id + '::' + it.id) + '" title="Maximum Price (₹) — Staff decides discount" />' +
            '<input type="number" class="form-input" style="width:82px;padding:5px 7px;font-size:12px;" value="' + (it.maxPrice != null ? esc(it.maxPrice) : '') + '" placeholder="Max ₹" data-edit-item-max="' + esc(cat.id + '::' + it.id) + '" title="Optional Max Price ₹" />' +
            '<input type="text" class="form-input" style="width:92px;padding:5px 7px;font-size:12px;" value="' + esc(it.unitLabel || '') + '" placeholder="Unit (/ sq. ft.)" data-edit-item-unit="' + esc(cat.id + '::' + it.id) + '" title="Optional Unit Label" />' +
            '<input type="text" class="form-input" style="width:118px;padding:5px 7px;font-size:12px;" value="' + esc(it.service || '') + '" placeholder="Tag (e.g. Dry Clean)" data-edit-item-srv="' + esc(cat.id + '::' + it.id) + '" title="Service / Category Tag" />' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
            '<input type="text" class="form-input" style="flex:1;min-width:140px;padding:5px 8px;font-size:12px;" value="' + esc(it.customNote || '') + '" placeholder="Custom note tag (optional)" data-edit-item-note="' + esc(cat.id + '::' + it.id) + '" title="Custom Note Text" />' +
            '<label style="font-size:11px;font-weight:700;display:inline-flex;align-items:center;gap:3px;"><input type="checkbox" ' + (it.showServiceTag !== false ? 'checked' : '') + ' data-edit-item-show-srv="' + esc(cat.id + '::' + it.id) + '" />Srv Tag</label>' +
            '<label style="font-size:11px;font-weight:700;display:inline-flex;align-items:center;gap:3px;"><input type="checkbox" ' + (it.showPriceTag !== false ? 'checked' : '') + ' data-edit-item-show-prc="' + esc(cat.id + '::' + it.id) + '" />Price</label>' +
            '<label style="font-size:11px;font-weight:700;display:inline-flex;align-items:center;gap:3px;"><input type="checkbox" ' + (it.showNoteTag !== false ? 'checked' : '') + ' data-edit-item-show-not="' + esc(cat.id + '::' + it.id) + '" />Note</label>' +
            '<button type="button" class="btn btn-primary btn-sm" style="padding:5px 9px;" data-save-item="' + esc(cat.id + '::' + it.id) + '">Save</button>' +
            '<button type="button" class="btn ' + (it.visible !== false ? 'btn-subtle' : 'btn-danger') + ' btn-sm" style="padding:5px 9px;" data-toggle-item-vis="' + esc(cat.id + '::' + it.id) + '">' + (it.visible !== false ? 'Visible' : 'Hidden') + '</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    return (
      '<div class="category-block">' +
        '<div class="category-header" style="gap:6px;">' +
          '<h3 style="flex:1;">' + esc(cat.name) + '</h3>' +
          '<button type="button" class="btn btn-subtle btn-sm" style="padding:3px 7px;" data-move-cat="' + cIdx + '::-1">↑</button>' +
          '<button type="button" class="btn btn-subtle btn-sm" style="padding:3px 7px;" data-move-cat="' + cIdx + '::1">↓</button>' +
          '<button type="button" class="btn btn-royal btn-sm" style="padding:3px 8px;" data-toggle-cat-vis="' + esc(cat.id) + '">' + (cat.visible !== false ? 'Shown' : 'Hidden') + '</button>' +
        '</div>' +
        rows +
      '</div>'
    );
  }).join('');

  return buildHitechImportExportCardHtml() + addForms + catsHtml;
}

function buildAdminBrandingHtml() {
  var fbActive = !!getFirebaseBaseUrl();
  return (

    '<div class="card card-royal" style="margin-bottom:14px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
        '<div><div style="font-size:15px;font-weight:800;">📢 Live Customer Offer / Notice Banner (Cloud CMS)</div>' +
        '<div style="font-size:11.5px;color:var(--muted);">Show any festival offer, discount or notice live on Customer Home without updating app files.</div></div>' +
        '<button type="button" class="duty-switch-btn' + (state.settings.promoBannerActive ? ' on' : '') + '" id="admin-toggle-promo-btn" aria-label="Toggle Offer Banner"><span class="duty-switch-knob">' + (state.settings.promoBannerActive ? '✓' : '✕') + '</span></button>' +
      '</div>' +
      '<div style="display:flex;gap:6px;margin-top:8px;">' +
        '<input id="admin-promo-text-input" class="form-input" style="padding:8px 10px;font-size:12.5px;" placeholder="e.g. Winter Offer: Flat 15% OFF on Blankets & Coats!" value="' + esc(state.settings.promoBannerText || '') + '" />' +
        '<button type="button" id="admin-save-promo-btn" class="btn btn-royal btn-sm" style="white-space:nowrap;">Publish</button>' +
      '</div>' +
    '</div>' +

    '<div class="card card-royal" style="margin-bottom:14px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">' +
        '<div style="font-size:15px;font-weight:800;">Global Brand Logo</div>' +
        '<span class="royal-badge">' + (fbActive ? '☁️ Cloud Synced' : '📱 Local Only') + '</span>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:14px;margin-bottom:12px;">' +
        '<img data-sakura-logo src="' + esc(window.SAKURA_ACTIVE_LOGO) + '" alt="Sakura Logo" class="sakura-logo-img" style="width:72px;height:72px;" />' +
        '<div style="font-size:12px;color:var(--muted);">Upload a custom logo to update splash screen, header, and staff portals.</div>' +
      '</div>' +
      '<input type="file" id="admin-logo-upload" accept="image/*" class="form-input" style="margin-bottom:8px;" />' +
      '<button type="button" id="admin-reset-logo-btn" class="btn btn-subtle btn-sm">Reset to Default Cherry Blossom Logo</button>' +
    '</div>' +

    '<div class="card" style="margin-bottom:14px;">' +
      '<div style="font-size:15px;font-weight:800;margin-bottom:10px;">Business &amp; WhatsApp Settings</div>' +
      '<form id="admin-settings-form">' +
        '<div class="form-group"><label class="form-label">WhatsApp Order Number (e.g. 919350726785)</label><input id="set-wa-num" class="form-input" value="' + esc(state.settings.whatsappNumber) + '" required /></div>' +
        '<div class="form-group"><label class="form-label">Display Phone Number</label><input id="set-disp-phone" class="form-input" value="' + esc(state.settings.displayPhone) + '" required /></div>' +
        '<div class="form-group"><label class="form-label">WhatsApp Handle</label><input id="set-wa-handle" class="form-input" value="' + esc(state.settings.whatsappHandle) + '" required /></div>' +
        '<div class="form-group"><label class="form-label">Instagram Handle</label><input id="set-ig" class="form-input" value="' + esc(state.settings.instagram) + '" required /></div>' +
        '<div class="form-group"><label class="form-label">Gmail Address</label><input id="set-gmail" class="form-input" value="' + esc(state.settings.gmail) + '" required /></div>' +
        '<div class="form-group"><label class="form-label">Business Address</label><input id="set-addr" class="form-input" value="' + esc(state.settings.address) + '" required /></div>' +
        '<div class="form-group"><label class="form-label">Express Delivery Surcharge (%)</label><input id="set-express-pct" type="number" min="0" max="200" class="form-input" value="' + esc(state.settings.expressSurchargePct) + '" required /></div>' +
        '<div class="form-group"><label class="form-label">Direct .APK Download URL (hosted APK link, not ZIP)</label><input id="set-apk-url" type="url" class="form-input" placeholder="https://sakura09985.github.io/Sakura/Sakura-Dry-Cleaners.apk" value="' + esc(state.settings.apkDownloadUrl || '') + '" /></div>' +
        '<button type="submit" class="btn btn-royal btn-block">Save Business Settings</button>' +
      '</form>' +
    '</div>' +

    '<div class="card card-royal">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">' +
        '<div style="font-size:15px;font-weight:800;">Sakura Shop Location Pin &amp; Delivery Slabs</div>' +
        '<button type="button" id="admin-gps-shop-btn" class="btn btn-royal btn-sm">📍 Pin My Current Shop GPS</button>' +
      '</div>' +
      '<div style="font-size:12px;color:var(--muted);margin-bottom:6px;">All customer pickup distances &amp; ₹15/km charges calculate automatically from this pinned shop location:</div>' +
      '<div id="admin-shop-map-box" class="map-picker-box" style="height:190px;margin-bottom:10px;"></div>' +
      '<form id="admin-shop-loc-form">' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">' +
          '<div class="form-group" style="margin:0;"><label class="form-label">Shop Latitude</label><input id="set-shop-lat" type="number" step="any" class="form-input" value="' + esc(state.settings.shopLat) + '" required /></div>' +
          '<div class="form-group" style="margin:0;"><label class="form-label">Shop Longitude</label><input id="set-shop-lng" type="number" step="any" class="form-input" value="' + esc(state.settings.shopLng) + '" required /></div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:8px;margin-bottom:10px;">' +
          '<div class="form-group" style="margin:0;"><label class="form-label">Free Up To (km)</label><input id="set-free-km" type="number" step="0.1" min="0" class="form-input" value="' + esc(state.settings.freeDeliveryKm) + '" required /></div>' +
          '<div class="form-group" style="margin:0;"><label class="form-label">Rate After (₹/km)</label><input id="set-per-km-rate" type="number" min="0" class="form-input" value="' + esc(state.settings.perKmRate) + '" required /></div>' +
          '<div class="form-group" style="margin:0;"><label class="form-label">Max Range (km)</label><input id="set-max-km" type="number" step="0.5" min="1" class="form-input" value="' + esc(state.settings.maxDeliveryKm != null ? state.settings.maxDeliveryKm : 10) + '" required /></div>' +
        '</div>' +
        '<button type="submit" class="btn btn-primary btn-block btn-sm">Save Shop Coordinates &amp; Delivery Rates</button>' +
      '</form>' +
    '</div>'
  );
}

var RECOMMENDED_FB_RULES = JSON.stringify({
  rules: {
    sakura: {
      config: { ".read": true, ".write": "auth != null" },
      catalog: { ".read": true, ".write": "auth != null" },
      logo: { ".read": true, ".write": "auth != null" },
      orders: {
        ".read": true,
        "$orderId": {
          ".write": true,
          ".validate": "newData.hasChildren(['orderId', 'customerPhone', 'status'])"
        }
      },
      customers: {
        ".read": "auth != null",
        "$phone": { ".write": true }
      },
      orderPhotos: { ".read": true, "$orderId": { ".write": true } },
      riderLive: { ".read": true, ".write": true },
      referrals: { ".read": true, ".write": true },
      notifications: { ".read": true, ".write": true }
    }
  }
}, null, 2);

function buildAdminCloudHtml() {
  var fbUrl = getFirebaseBaseUrl();
  var fbToken = getFirebaseAuthToken();
  var bookingOpen = state.settings.bookingOpen !== false;
  var custPhones = Object.keys(state.customers || {});
  var refCodes = Object.keys(state.referrals || {});
  var totalInvites = 0;

  var refRowsHtml = refCodes.map(function (code) {
    var entry = state.referrals[code] || {};
    var cnt = Number(entry.count || 0);
    totalInvites += cnt;
    var listStr = (entry.invitedUsers || []).map(function (u) {
      return esc((u.name || 'User') + ' (' + u.phone + ')');
    }).join(', ');
    return '<div style="padding:8px 10px;background:var(--pearl);border:1px solid var(--border);border-radius:8px;margin-top:6px;font-size:12px;">' +
      '<strong>' + esc(code) + '</strong> — Referred: <strong>' + cnt + '</strong>' +
      (listStr ? ('<div style="color:var(--muted);margin-top:2px;">' + listStr + '</div>') : '') +
    '</div>';
  }).join('');

  var customerRowsHtml = custPhones.map(function (ph) {
    var c = state.customers[ph];
    if (!c) return '';
    var addr = getActiveAddress(c);
    var ordCount = (state.orders || []).filter(function (o) { return o && o.customerPhone === ph; }).length;
    var cleanPh = String(ph).replace(/\D/g, '');
    var waPh = cleanPh.length === 10 ? ('91' + cleanPh) : cleanPh;
    var mapHref = (addr && addr.lat != null) ? ('https://maps.google.com/?q=' + addr.lat + ',' + addr.lng) : '';
    return (
      '<div style="padding:10px;background:var(--pearl);border:1px solid var(--border);border-radius:10px;margin-top:7px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">' +
          '<strong style="font-size:13px;">' + esc(c.name || 'Customer') + '</strong>' +
          '<span class="royal-badge">' + ordCount + ' orders</span>' +
        '</div>' +
        '<div style="font-size:12px;color:var(--muted);margin-top:2px;">📞 +91 ' + esc(ph) + (addr ? (' • 📍 ' + esc(addr.text)) : '') + '</div>' +
        '<div style="display:flex;gap:6px;margin-top:7px;">' +
          '<a href="tel:+91' + esc(cleanPh) + '" class="btn btn-primary btn-sm" style="padding:4px 9px;font-size:11px;">📞 Call</a>' +
          '<a href="https://wa.me/' + esc(waPh) + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm" style="padding:4px 9px;font-size:11px;">💬 WhatsApp</a>' +
          (mapHref ? '<a href="' + esc(mapHref) + '" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="padding:4px 9px;font-size:11px;">🗺️ Pin</a>' : '') +
        '</div>' +
      '</div>'
    );
  }).join('');

  return (
    '<div class="card card-royal" style="margin-bottom:14px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
        '<div style="font-size:15px;font-weight:800;">🛡️ Firebase Security &amp; Cloud Sync</div>' +
        '<span class="royal-badge">' + (fbUrl ? (fbToken ? '🔒 Auth Active' : '☁️ Connected') : 'Local Only') + '</span>' +
      '</div>' +
      '<div style="font-size:12px;color:var(--muted);margin-bottom:10px;">Add your Firebase Database Secret / Auth Token to protect Admin config &amp; customer records.</div>' +
      '<form id="admin-firebase-form">' +
        '<div class="form-group">' +
          '<label class="form-label">Firebase Database URL</label>' +
          '<input id="fb-db-url-input" type="url" class="form-input" placeholder="https://your-project-default-rtdb.firebaseio.com" value="' + esc(fbUrl) + '" />' +
        '</div>' +
        '<div class="form-group">' +
          '<label class="form-label">Database Secret / Auth Token (Recommended for Security)</label>' +
          '<input id="fb-auth-token-input" type="password" class="form-input" placeholder="Optional Firebase Database Secret (kept on Admin device)" value="' + esc(fbToken) + '" />' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">' +
          '<button type="submit" class="btn btn-royal btn-sm">☁️ Save &amp; Push All</button>' +
          '<button type="button" id="fb-pull-now-btn" class="btn btn-outline btn-sm">🔄 Pull Cloud</button>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
          '<button type="button" id="fb-test-conn-btn" class="btn btn-subtle btn-sm">🧪 Test Connection</button>' +
          '<button type="button" id="fb-flush-queue-btn" class="btn btn-subtle btn-sm">⚡ Sync Queue (' + syncQueue.length + ')</button>' +
        '</div>' +
        '<div id="fb-diag-box" style="display:none;margin-top:8px;padding:8px 10px;border-radius:8px;background:var(--pearl);border:1px solid var(--royal-border);font-size:12px;font-weight:700;"></div>' +
      '</form>' +
    '</div>' +

    '<div class="card card-royal" style="margin-bottom:14px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">' +
        '<div>' +
          '<div style="font-size:15px;font-weight:800;">🏪 Shop Booking Control (Live Remote)</div>' +
          '<div style="font-size:11.5px;color:var(--muted);">Instantly pause or reopen customer pickup bookings across all phones.</div>' +
        '</div>' +
        '<button type="button" class="duty-switch-btn' + (bookingOpen ? ' on' : '') + '" id="admin-toggle-booking-btn" aria-label="Toggle Shop Bookings">' +
          '<span class="duty-switch-knob">' + (bookingOpen ? '✓' : '⏸') + '</span>' +
        '</button>' +
      '</div>' +
      '<div style="font-size:12px;font-weight:800;margin-bottom:6px;color:' + (bookingOpen ? 'var(--green)' : 'var(--red)') + ';">' +
        (bookingOpen ? '🟢 Shop Bookings: OPEN (Accepting Pickups)' : '🔴 Shop Bookings: PAUSED (Browse Only Mode)') +
      '</div>' +
      '<div style="display:flex;gap:6px;">' +
        '<input id="admin-closed-msg-input" class="form-input" style="padding:8px 10px;font-size:12px;" placeholder="Message shown when paused..." value="' + esc(state.settings.bookingClosedMsg || '') + '" />' +
        '<button type="button" id="admin-save-closed-msg-btn" class="btn btn-primary btn-sm" style="white-space:nowrap;">Save Msg</button>' +
      '</div>' +
    '</div>' +

    '<div class="card" style="margin-bottom:14px;">' +
      '<div style="font-size:15px;font-weight:800;margin-bottom:4px;">💾 Full Business Backup &amp; Restore</div>' +
      '<div style="font-size:12px;color:var(--muted);margin-bottom:10px;">Download all Orders, Customers, Rate List &amp; Settings as a JSON backup or restore anytime.</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">' +
        '<button type="button" id="admin-export-backup-btn" class="btn btn-royal btn-sm">⬇️ Download Backup</button>' +
        '<label class="btn btn-outline btn-sm" style="margin:0;cursor:pointer;">⬆️ Restore JSON<input type="file" id="admin-import-backup-input" accept="application/json,.json" style="display:none;" /></label>' +
      '</div>' +
    '</div>' +

    '<div class="card" style="margin-bottom:14px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">' +
        '<div style="font-size:14.5px;font-weight:800;">🔐 Recommended Firebase Rules</div>' +
        '<button type="button" id="fb-copy-rules-btn" class="btn btn-outline btn-sm" style="padding:4px 9px;font-size:11px;">📋 Copy Rules</button>' +
      '</div>' +
      '<div style="font-size:11.5px;color:var(--muted);">Paste in Firebase Console -> Realtime Database -> Rules to lock Admin config writes.</div>' +
      '<pre class="rules-code-box">' + esc(RECOMMENDED_FB_RULES) + '</pre>' +
    '</div>' +

    '<div class="card" style="margin-bottom:14px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">' +
        '<div style="font-size:14.5px;font-weight:800;">👥 Synced Customer Directory (' + custPhones.length + ')</div>' +
        '<button type="button" class="btn btn-subtle btn-sm" style="padding:4px 9px;font-size:11px;" data-staff-pull-cloud="1">🔄 Refresh</button>' +
      '</div>' +
      (customerRowsHtml || '<div style="font-size:12px;color:var(--muted);margin-top:4px;">No customers synced yet.</div>') +
    '</div>' +

    '<div class="card">' +
      '<div style="font-size:14.5px;font-weight:800;margin-bottom:4px;">Referral Tracking (Admin Only)</div>' +
      '<div style="font-size:12.5px;color:var(--muted);margin-bottom:6px;">Total Referral Codes Used: <strong>' + refCodes.length + '</strong> • Total Referred Users: <strong>' + totalInvites + '</strong></div>' +
      (refRowsHtml || '<div style="font-size:12px;color:var(--muted);">No referrals logged yet.</div>') +
    '</div>'
  );
}

function buildAdminSecurityHtml() {
  return (
    '<div class="card card-royal">' +
      '<div style="font-size:15px;font-weight:800;margin-bottom:4px;">Change 6-Digit Role PINs</div>' +
      '<div style="font-size:12px;color:var(--muted);margin-bottom:12px;">All PINs must be exact 6 numeric digits.</div>' +
      '<form id="admin-pins-form">' +
        '<div class="form-group"><label class="form-label">Admin PIN (6 digits)</label><input id="pin-set-admin" type="text" inputmode="numeric" pattern="\\d{6}" maxlength="6" class="form-input" value="' + esc(state.pins.admin) + '" required /></div>' +
        '<div class="form-group"><label class="form-label">Employee PIN (6 digits)</label><input id="pin-set-employee" type="text" inputmode="numeric" pattern="\\d{6}" maxlength="6" class="form-input" value="' + esc(state.pins.employee) + '" required /></div>' +
        '<div class="form-group"><label class="form-label">Rider PIN (6 digits)</label><input id="pin-set-rider" type="text" inputmode="numeric" pattern="\\d{6}" maxlength="6" class="form-input" value="' + esc(state.pins.rider) + '" required /></div>' +
        '<button type="submit" class="btn btn-royal btn-block">Update All Role PINs</button>' +
      '</form>' +
    '</div>' +
    '<div class="card" style="margin-top:14px;">' +
      '<div style="font-size:15px;font-weight:800;margin-bottom:4px;">🚫 Blocked Customer Numbers (Anti-Spam)</div>' +
      '<div style="font-size:12px;color:var(--muted);margin-bottom:10px;">Blocked numbers cannot sign up or place orders from any device.</div>' +
      '<div style="display:flex;gap:6px;margin-bottom:10px;">' +
        '<input id="admin-manual-block-phone" type="tel" maxlength="10" class="form-input" style="padding:8px 10px;font-size:13px;" placeholder="10-digit mobile to block" />' +
        '<button type="button" id="admin-manual-block-btn" class="btn btn-danger btn-sm" style="white-space:nowrap;">🚫 Block</button>' +
      '</div>' +
      (getBlockedPhonesList().length
        ? getBlockedPhonesList().map(function (bp) {
            return '<div style="display:flex;align-items:center;justify-content:space-between;padding:7px 10px;border:1px solid var(--border);border-radius:10px;margin-bottom:6px;background:var(--pearl);">' +
              '<strong style="font-size:13px;">+91 ' + esc(bp) + '</strong>' +
              '<button type="button" class="btn btn-outline btn-sm" style="padding:4px 10px;font-size:11.5px;" data-admin-toggle-block-phone="' + esc(bp) + '">✓ Unblock</button>' +
            '</div>';
          }).join('')
        : '<div style="font-size:12px;color:var(--muted);">No blocked numbers right now.</div>') +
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
  syncAdminBottomNavUI();
  syncRiderBottomNavUI();
  syncEmployeeBottomNavUI();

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

  var adminPowerHtml = '';
  if (state.staffRole === 'admin') {
    adminPowerHtml =
      '<div class="card" style="margin-bottom:12px;padding:10px 12px;">' +
        '<button type="button" id="toggle-admin-power-btn" class="btn btn-outline btn-block btn-sm" style="justify-content:space-between;">' +
          '<span>⚡ Admin Power Controls</span>' +
          '<span id="admin-power-arrow">▾</span>' +
        '</button>' +
        '<div id="admin-power-expand-box" style="display:none;margin-top:10px;padding-top:10px;border-top:1px solid var(--border);">' +
          '<div style="font-size:12.5px;font-weight:800;margin-bottom:4px;">Select Role to Clear History</div>' +
          '<div style="font-size:11.5px;color:var(--muted);margin-bottom:8px;line-height:1.4;">' +
            'Only history and notifications for the selected role (Admin, Rider, or Vendor) will be cleared. <strong>Customer profiles and order data remain safe.</strong>' +
          '</div>' +
          '<div style="display:flex;gap:8px;align-items:center;">' +
            '<select id="admin-erase-role-select" class="form-select" style="padding:8px 10px;font-size:12.5px;flex:1;">' +
              '<option value="rider">🛵 Rider History &amp; Logs</option>' +
              '<option value="employee">🧺 Staff / Employee History</option>' +
              '<option value="admin">🛡️ Admin Alerts &amp; Logs</option>' +
            '</select>' +
            '<button type="button" id="admin-acc-delete-role-history-btn" class="btn btn-danger btn-sm" style="white-space:nowrap;">🗑️ Delete</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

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
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;">' +
      '<button type="button" id="staff-back-to-queue-btn" class="btn btn-subtle btn-sm">' + esc(backTxt) + '</button>' +
      '<span class="royal-badge">' + esc(badgeTxt) + '</span>' +
    '</div>' +
    '<div class="card card-royal" style="margin-bottom:12px;">' +
      '<div style="display:flex;align-items:center;gap:12px;">' +
        '<img data-sakura-logo src="' + esc(window.SAKURA_ACTIVE_LOGO) + '" alt="Sakura" class="sakura-logo-img" style="width:52px;height:52px;flex-shrink:0;" />' +
        '<div style="min-width:0;flex:1;">' +
          '<div style="font-size:16.5px;font-weight:900;">' + esc(titleTxt) + '</div>' +
          '<div style="font-size:12px;color:var(--muted);margin-top:2px;">📍 ' + esc(state.settings.address) + '</div>' +
        '</div>' +
      '</div>' +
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

document.getElementById('screen-staff').addEventListener('click', function (e) {
  var adminNavBtn = e.target.closest('[data-admin-nav]');
  if (adminNavBtn && state.staffRole === 'admin') {
    var nextPg = adminNavBtn.getAttribute('data-admin-nav') || 'home';
    if (nextPg === 'home') state.adminHomeDetail = null;
    state.adminPage = nextPg;
    closeStaffAccountView();
    renderAdminPortal();
    scrollAppToTop();
    return;
  }

  var homeCardBtn = e.target.closest('[data-admin-home-card]');
  if (homeCardBtn && state.staffRole === 'admin') {
    state.adminPage = 'home';
    state.adminHomeDetail = homeCardBtn.getAttribute('data-admin-home-card') || 'total';
    renderAdminPortal();
    scrollAppToTop();
    return;
  }

  if (e.target.closest('[data-admin-home-back]') && state.staffRole === 'admin') {
    state.adminHomeDetail = null;
    renderAdminPortal();
    scrollAppToTop();
    return;
  }

  var jumpOrdBtn = e.target.closest('[data-admin-jump-order]');
  if (jumpOrdBtn && state.staffRole === 'admin') {
    var targetOid = jumpOrdBtn.getAttribute('data-admin-jump-order');
    state.adminPage = 'controls';
    state.adminTab = 'orders';
    renderAdminPortal();
    setTimeout(function () {
      var cardEl = document.getElementById('admin-ord-card-' + targetOid);
      if (cardEl) {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        cardEl.style.boxShadow = '0 0 0 3px #2563EB';
        setTimeout(function () { cardEl.style.boxShadow = ''; }, 2200);
      }
    }, 90);
    return;
  }

  var openCtrlTabBtn = e.target.closest('[data-admin-open-controls-tab]');
  if (openCtrlTabBtn && state.staffRole === 'admin') {
    state.adminPage = 'controls';
    state.adminTab = openCtrlTabBtn.getAttribute('data-admin-open-controls-tab') || 'orders';
    renderAdminPortal();
    scrollAppToTop();
    return;
  }

  if (e.target.closest('[data-admin-ack-all]')) {
    for (var i = 0; i < state.notifications.length; i++) {
      if (state.notifications[i].targetRole === 'admin' || state.notifications[i].targetRole === 'all') {
        state.notifications[i].acked = true;
        state.notifications[i].ackedAt = new Date().toISOString();
      }
    }
    writeJSON(NOTIF_LOG_KEY, state.notifications);
    renderAdminPortal();
    showToast('All admin notifications marked OK.');
    return;
  }

  if (e.target.closest('#staff-back-to-queue-btn')) {
    closeStaffAccountView();
    syncAdminBottomNavUI();
    syncRiderBottomNavUI();
    syncEmployeeBottomNavUI();
    if (state.staffRole === 'employee') renderEmployeePortal();
    else if (state.staffRole === 'rider') renderRiderPortal();
    else if (state.staffRole === 'admin') renderAdminPortal();
    return;
  }
  if (e.target.closest('#staff-acc-sync-btn')) {
    pullAllFromCloud(true);
    return;
  }
  if (e.target.closest('#toggle-admin-power-btn')) {
    adminPowerPanelExpanded = !adminPowerPanelExpanded;
    var box = document.getElementById('admin-power-expand-box');
    var arr = document.getElementById('admin-power-arrow');
    if (box) box.style.display = adminPowerPanelExpanded ? 'block' : 'none';
    if (arr) arr.textContent = adminPowerPanelExpanded ? '▴' : '▾';
    return;
  }
  if (e.target.closest('#admin-acc-delete-role-history-btn')) {
    var sel = document.getElementById('admin-erase-role-select');
    var targetRole = sel ? sel.value : 'rider';
    var roleLabels = {
      rider: 'Rider',
      employee: 'Staff / Employee',
      admin: 'Admin'
    };
    var niceLabel = roleLabels[targetRole] || targetRole;
    openRiderStepConfirmModal({
      title: '🗑️ Clear ' + niceLabel + ' History?',
      desc: 'Sirf <strong>' + esc(niceLabel) + '</strong> ki history aur logs delete honge. Customers ka data safe rahega.',
      okLabel: '✓ Yes, Clear Now',
      onConfirm: function () {
        var remainingNotifs = [];
        for (var nIdx = 0; nIdx < state.notifications.length; nIdx++) {
          var nt = state.notifications[nIdx];
          if (!nt) continue;
          if (nt.targetRole === targetRole) {
            if (nt.id) fbRequest('DELETE', 'notifications/' + encodeURIComponent(nt.id), null);
          } else {
            remainingNotifs.push(nt);
          }
        }
        state.notifications = remainingNotifs;
        writeJSON(NOTIF_LOG_KEY, state.notifications);

        if (targetRole === 'rider') {
          state.riderLive = {
            active: false, lat: null, lng: null, speed: null, heading: null, accuracy: null,
            riderId: 'RDR-01', orderId: '', arrivedOrderId: '', updatedAt: ''
          };
          writeJSON(RIDER_LIVE_KEY, state.riderLive);
          fbRequest('PUT', 'riderLive', state.riderLive);

          for (var k = 0; k < state.orders.length; k++) {
            var ord = state.orders[k];
            if (!ord) continue;
            delete ord.riderAppointed;
            delete ord.riderAppointedAt;
            delete ord.riderArrivedAtLocation;
            delete ord.riderArrivedAt;
            delete ord.riderLastLat;
            delete ord.riderLastLng;
            delete ord.handoverPiecesDone;
            delete ord.handoverConfirmed;
            delete ord.handoverAt;
            pushOrderToCloud(ord);
          }
        } else if (targetRole === 'employee') {
          for (var k = 0; k < state.orders.length; k++) {
            var ord = state.orders[k];
            if (!ord) continue;
            delete ord.assignedEmployeeId;
            delete ord.handoverPiecesDone;
            delete ord.handoverConfirmed;
            delete ord.handoverAt;
            ord.pendingPhotos = (ord.pendingPhotos || []).filter(function (p) {
              return String(p.uploadedByRole || '').toLowerCase() !== 'employee';
            });
            pushOrderToCloud(ord);
          }
        } else if (targetRole === 'admin') {
          state.adminUnlockedOrders = {};
          for (var k = 0; k < state.orders.length; k++) {
            var ord = state.orders[k];
            if (!ord) continue;
            ord.pendingPhotos = [];
            if (ord.status === 'Delivered' || ord.status === 'Cancelled') {
              ord.adminArchived = true;
            }
            pushOrderToCloud(ord);
          }
        }
        writeJSON(KEYS.ORDERS, state.orders);
        openStaffAccountView();
        showToast(niceLabel + ' history cleared!');
      }
    });
    return;
  }
  if (e.target.closest('#staff-logout-btn')) {
    destroyRiderFullMap();
    closeStaffAccountView();
    state.staffRole = '';
    localStorage.removeItem(KEYS.STAFF_ROLE);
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

staffBody.addEventListener('click', function (e) {
  var empFilterBtn = e.target.closest('[data-emp-filter]');
  if (empFilterBtn) {
    state.empQueueFilter = empFilterBtn.getAttribute('data-emp-filter') || 'pending';
    renderEmployeePortal();
    return;
  }

  var empWorkBtn = e.target.closest('[data-emp-work-state]');
  if (empWorkBtn) {
    var oid = empWorkBtn.getAttribute('data-order-id');
    var nextSt = empWorkBtn.getAttribute('data-emp-work-state');
    var updatedOrd = null;
    for (var i = 0; i < state.orders.length; i++) {
      if (state.orders[i].orderId === oid) {
        state.orders[i].status = nextSt;
        if (!state.orders[i].vendorReceived) {
          state.orders[i].vendorReceived = true;
          state.orders[i].vendorReceivedAt = state.orders[i].handoverAt || new Date().toISOString();
        }
        if (nextSt === 'Ready for Delivery' && !state.orders[i].vendorReadyAt) {
          state.orders[i].vendorReadyAt = new Date().toISOString();
        }
        updatedOrd = state.orders[i];
        break;
      }
    }
    writeJSON(KEYS.ORDERS, state.orders);
    if (updatedOrd) pushOrderToCloud(updatedOrd);
    var cPhoneEmp = updatedOrd ? updatedOrd.customerPhone : '';
    if (nextSt === 'In Processing') {
      showRoleNotification('admin', '🧼 Employee Started Work (' + oid + ')', 'Employee marked order ' + oid + ' as In Processing.', { orderId: oid, eventType: 'emp_working' });
      showRoleNotification('customer', '🧼 Order In Processing (' + oid + ')', 'Cleaning has started on your garments for order ' + oid + '.', { orderId: oid, targetPhone: cPhoneEmp, eventType: 'status_changed' });
    } else if (nextSt === 'Ready for Delivery') {
      showRoleNotification('admin', '✅ Employee Work Done (' + oid + ')', 'Employee marked order ' + oid + ' as Ready for Delivery.', { orderId: oid, eventType: 'emp_done' });
      showRoleNotification('customer', '✨ Ready for Delivery (' + oid + ')', 'Your order ' + oid + ' is ready for doorstep delivery!', { orderId: oid, targetPhone: cPhoneEmp, eventType: 'status_changed' });
    }
    renderEmployeePortal();
    showToast(oid + ' • ' + (nextSt === 'Ready for Delivery' ? tEmp('emp_toast_done') : tEmp('emp_toast_working')));
    return;
  }

  if (e.target.closest('[data-rider-start-live]')) {
    startContinuousRiderLiveLocation((state.riderLive && state.riderLive.orderId) || '', 'RDR-01');
    showToast('Live location started! Admin can track live.');
    renderRiderPortal();
    return;
  }

  var appBtn = e.target.closest('[data-rider-appoint-order]');
  if (appBtn) {
    var oid = appBtn.getAttribute('data-rider-appoint-order');
    var ord = state.orders.find(function (o) { return o.orderId === oid; });
    openRiderStepConfirmModal({
      title: '🛵 Step 1: Appoint & Start Live?',
      desc: 'Start live GPS and head to pickup for order <strong>' + esc(oid) + '</strong> (' + esc(ord ? ord.customerName : 'Customer') + ')?',
      okLabel: '✓ OK, Appoint Rider',
      onConfirm: function () {
        var targetOrd = state.orders.find(function (o) { return o.orderId === oid; });
        if (targetOrd) {
          targetOrd.riderAppointed = true;
          targetOrd.riderAppointedAt = new Date().toISOString();
          writeJSON(KEYS.ORDERS, state.orders);
          pushOrderToCloud(targetOrd);
        }
        startContinuousRiderLiveLocation(oid, 'RDR-01');
        showRoleNotification('admin', '🛵 Rider Started Pickup (' + oid + ')', 'Rider appointed & heading to customer for ' + oid + '.', { orderId: oid, eventType: 'rider_appoint' });
        renderRiderPortal();
        showToast('Rider appointed & live location started!');
      }
    });
    return;
  }

  var arrBtn = e.target.closest('[data-rider-arrived-ok]');
  if (arrBtn) {
    executeBlinkitSwipeAction('pickup_arrived', arrBtn.getAttribute('data-rider-arrived-ok'), '');
    return;
  }
  if (false) {
    var oid = '';
    var ord = null;
    openRiderStepConfirmModal({
      title: '📍 Step 2: Reached at Location?',
      desc: 'Have you arrived at <strong>' + esc(ord ? ord.customerName : '') + '</strong> (' + esc(oid) + ')? Confirming will notify the customer.',
      okLabel: '✓ OK, Reached Location',
      onConfirm: function () {
        acquireDeviceGpsOnce(
          function (fix) {
            var targetOrd = state.orders.find(function (o) { return o.orderId === oid; });
            if (targetOrd) {
              targetOrd.riderArrivedAtLocation = true;
              targetOrd.riderArrivedAt = new Date().toISOString();
              targetOrd.riderLastLat = fix.lat;
              targetOrd.riderLastLng = fix.lng;
              writeJSON(KEYS.ORDERS, state.orders);
              pushOrderToCloud(targetOrd);
            }
            publishRiderLiveCoords(fix.lat, fix.lng, { orderId: oid, arrivedOrderId: oid, accuracy: fix.accuracy });
            showRoleNotification('customer', '🛵 Rider Arrived (' + oid + ')', 'Your Sakura rider has arrived at your doorstep.', { orderId: oid, eventType: 'rider_arrived' });
            showRoleNotification('admin', 'Rider at Location (' + oid + ')', 'Rider confirmed arrival OK for order ' + oid, { orderId: oid });
            renderRiderPortal();
            showToast('Location reached OK! Customer notified.');
          },
          function () {
            var targetOrd = state.orders.find(function (o) { return o.orderId === oid; });
            if (targetOrd) {
              targetOrd.riderArrivedAtLocation = true;
              targetOrd.riderArrivedAt = new Date().toISOString();
              writeJSON(KEYS.ORDERS, state.orders);
              pushOrderToCloud(targetOrd);
            }
            showRoleNotification('customer', '🛵 Rider Arrived (' + oid + ')', 'Your Sakura rider has arrived at your doorstep.', { orderId: oid, eventType: 'rider_arrived' });
            showRoleNotification('admin', 'Rider at Location (' + oid + ')', 'Rider confirmed arrival OK for order ' + oid, { orderId: oid });
            renderRiderPortal();
            showToast('Arrival OK recorded! Customer notified.');
          }
        );
      }
    });
    return;
  }

  var pieceBtn = e.target.closest('[data-toggle-handover-piece]');
  if (pieceBtn) {
    var raw = pieceBtn.getAttribute('data-toggle-handover-piece').split('::');
    var oid = raw[0];
    var pKey = raw.slice(1).join('::');
    var ord = state.orders.find(function (o) { return o.orderId === oid; });
    if (ord) {
      ord.handoverPiecesDone = Array.isArray(ord.handoverPiecesDone) ? ord.handoverPiecesDone : [];
      var idx = ord.handoverPiecesDone.indexOf(pKey);
      if (idx === -1) ord.handoverPiecesDone.push(pKey);
      else ord.handoverPiecesDone.splice(idx, 1);
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderToCloud(ord);
      renderRiderPortal();
      showToast('Piece handover status updated.');
    }
    return;
  }

  var hoBtn = e.target.closest('[data-confirm-employee-handover]');
  if (hoBtn) {
    var oid = hoBtn.getAttribute('data-confirm-employee-handover');
    var empInp = staffBody.querySelector('[data-rider-emp-id="' + oid + '"]');
    var empId = (empInp && empInp.value.trim()) ? empInp.value.trim().toUpperCase() : '';
    if (!empId) {
      showToast(tRider('r_step_5_need_emp'));
      if (empInp) empInp.focus();
      return;
    }
    var ord = state.orders.find(function (o) { return o.orderId === oid; });
    var items = (ord && Array.isArray(ord.items)) ? ord.items : [];
    var doneList = (ord && Array.isArray(ord.handoverPiecesDone)) ? ord.handoverPiecesDone : [];

    if (items.length > 0 && doneList.length < items.length) {
      showToast(tRider('r_step_5_need_all'));
      return;
    }

    var checklistHtml = '';
    if (items.length > 0) {
      checklistHtml =
        '<div style="font-size:12px;font-weight:800;margin-bottom:6px;color:var(--royal-deep);">Double-Check All Garments Before Giving to ' + esc(empId) + ':</div>' +
        items.map(function (it, idx) {
          return (
            '<label style="display:flex;align-items:center;gap:8px;padding:6px 4px;font-size:12.5px;font-weight:700;cursor:pointer;border-bottom:1px dashed var(--border);">' +
              '<input type="checkbox" data-hv-chk="1" style="width:17px;height:17px;accent-color:var(--royal);" />' +
              '<span>' + (idx + 1) + '. ' + esc(it.name) + ' × ' + it.qty + ' (' + esc(it.service) + ')</span>' +
            '</label>'
          );
        }).join('') +
        '<label style="display:flex;align-items:center;gap:8px;padding:8px 4px 2px;font-size:12.5px;font-weight:800;color:var(--black);cursor:pointer;">' +
          '<input type="checkbox" data-hv-chk="1" style="width:17px;height:17px;accent-color:var(--royal);" />' +
          '<span>Counted and handed all garments to Vendor ID <strong>' + esc(empId) + '</strong>.</span>' +
        '</label>';
    } else {
      checklistHtml =
        '<label style="display:flex;align-items:center;gap:8px;padding:6px 4px;font-size:12.5px;font-weight:800;cursor:pointer;">' +
          '<input type="checkbox" data-hv-chk="1" style="width:17px;height:17px;accent-color:var(--royal);" />' +
          '<span>Double-checked and handed the pickup bag to Vendor ID <strong>' + esc(empId) + '</strong>.</span>' +
        '</label>';
    }

    openRiderStepConfirmModal({
      title: '🤝 Step 4: Double-Verification Handover',
      desc: 'Check all boxes below to double-verify handover of <strong>' + esc(oid) + '</strong> to <strong>' + esc(empId) + '</strong>:',
      checklistHtml: checklistHtml,
      requireAllChecked: true,
      okLabel: '✓ Double-Verified & Handover OK',
      onConfirm: function () {
        var targetOrd = state.orders.find(function (o) { return o.orderId === oid; });
        if (targetOrd) {
          targetOrd.assignedEmployeeId = empId;
          targetOrd.handoverConfirmed = true;
          targetOrd.handoverAt = new Date().toISOString();
          if (targetOrd.items && targetOrd.items.length) {
            targetOrd.handoverPiecesDone = targetOrd.items.map(function (it, i) { return it.name + '::' + i; });
          }
          writeJSON(KEYS.ORDERS, state.orders);
          pushOrderToCloud(targetOrd);
        }
        showRoleNotification('employee', tEmp('emp_notif_handover_title') + ' (' + oid + ')', tEmp('emp_notif_handover_body') + ' (' + empId + ')', { orderId: oid, employeeId: empId, eventType: 'handover' });
        showRoleNotification('admin', 'Rider -> Employee Handover (' + oid + ')', 'Double-verified handover completed to ' + empId + ' for order ' + oid, { orderId: oid, employeeId: empId });
        renderRiderPortal();
        showToast('Double-verified handover done to ' + empId + '!');
      }
    });
    return;
  }
});

staffBody.addEventListener('click', function (e) {
  var upBtn = e.target.closest('[data-upload-order-photo]');
  if (upBtn) {
    var oid = upBtn.getAttribute('data-upload-order-photo');
    var roleLbl = upBtn.getAttribute('data-photo-role') || state.staffRole || 'employee';
    var capEl = staffBody.querySelector('[data-order-photo-cap="' + oid + '"]');
    var capVal = capEl ? capEl.value.trim() : '';
    var draft = pendingOrderPhotoDrafts[oid];
    if (!draft || !draft.dataUrl) {
      showToast('Please choose/capture a garment photo first.');
      return;
    }
    var ok = addPhotoToOrder(oid, draft.dataUrl, capVal || draft.caption || '', roleLbl);
    if (ok) {
      delete pendingOrderPhotoDrafts[oid];
      if (String(roleLbl).toLowerCase() === 'admin') {
        renderAdminPortal();
        showToast('Photo added & approved for customer view!');
      } else {
        if (state.staffRole === 'employee') renderEmployeePortal();
        else if (state.staffRole === 'rider') renderRiderPortal();
        showToast('Sent to Admin for approval! Customer sees it only after Admin accepts.');
      }
    }
    return;
  }

  var appBtn = e.target.closest('[data-approve-photo]');
  if (appBtn) {
    var parts = appBtn.getAttribute('data-approve-photo').split('::');
    if (approvePendingPhoto(parts[0], parts[1])) {
      renderAdminPortal();
      showToast('Photo accepted! Now visible to customer.');
    }
    return;
  }

  var rejBtn = e.target.closest('[data-reject-photo]');
  if (rejBtn) {
    var parts = rejBtn.getAttribute('data-reject-photo').split('::');
    if (rejectPendingPhoto(parts[0], parts[1])) {
      renderAdminPortal();
      showToast('Pending photo rejected.');
    }
    return;
  }

  var remBtn = e.target.closest('[data-remove-approved-photo]');
  if (remBtn) {
    var parts = remBtn.getAttribute('data-remove-approved-photo').split('::');
    if (removeApprovedPhoto(parts[0], parts[1])) {
      renderAdminPortal();
      showToast('Photo removed.');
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
      if (state.staffRole === 'employee') renderEmployeePortal();
      else if (state.staffRole === 'rider') renderRiderPortal();
      else if (state.staffRole === 'admin') renderAdminPortal();
      showToast('Photo ready! Tap Send / Add Photo.');
    });
    return;
  }

  var statusSel = e.target.closest('[data-staff-status]');
  if (statusSel) {
    var orderId = statusSel.getAttribute('data-staff-status');
    var updatedOrd = null;
    for (var i = 0; i < state.orders.length; i++) {
      if (state.orders[i].orderId === orderId) {
        state.orders[i].status = statusSel.value;
        updatedOrd = state.orders[i];
        break;
      }
    }
    writeJSON(KEYS.ORDERS, state.orders);
    if (updatedOrd) {
      pushOrderToCloud(updatedOrd);
      showRoleNotification('customer', '🔔 Order Update (' + orderId + ')', 'Your order ' + orderId + ' status is now "' + statusSel.value + '".', { orderId: orderId, targetPhone: updatedOrd.customerPhone, eventType: 'status_changed' });
    }
    showToast('Order ' + orderId + ' updated to ' + statusSel.value);
    return;
  }

  if (e.target.id === 'hitech-excel-file-input') {
    var xFile = e.target.files && e.target.files[0];
    if (!xFile) return;
    var cleanCb = document.getElementById('hitech-clean-names-cb');
    var doClean = cleanCb ? !!cleanCb.checked : true;
    var frEx = new FileReader();
    frEx.onload = function (ev) {
      processHitechExcelBuffer(xFile.name, ev.target.result, doClean);
      try { e.target.value = ''; } catch (er) {}
    };
    frEx.onerror = function () { showToast('Could not read selected file.'); try { e.target.value = ''; } catch (er) {} };
    frEx.readAsArrayBuffer(xFile);
    return;
  }

  var billFileInp = e.target.closest('[data-admin-bill-photo-file]');
  if (billFileInp) {
    var bOid = billFileInp.getAttribute('data-admin-bill-photo-file');
    var bImg = billFileInp.files && billFileInp.files[0];
    if (!bImg || !bOid) return;
    showToast('Compressing & sending bill photo...');
    compressOrderPhotoFile(bImg, function (dataUrl) {
      if (!dataUrl) { showToast('Could not read bill photo.'); return; }
      var ord = state.orders.find(function (o) { return o && o.orderId === bOid; });
      if (!ord) return;
      ord.billPhotoDataUrl = dataUrl;
      ord.hasBillPhoto = true;
      ord.billPhotoSentAt = new Date().toISOString();
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderPhotosToCloud(ord);
      pushOrderToCloud(ord);
      var amtHint = (ord.finalBillAmount != null && Number(ord.finalBillAmount) > 0) ? (' • Final Amount: ' + formatINR(ord.finalBillAmount)) : '';
      showRoleNotification('customer', '🧾 Bill Ready (' + bOid + ')', 'Your official bill for order ' + bOid + ' is ready to view in Orders.' + amtHint, { orderId: bOid, targetPhone: ord.customerPhone, eventType: 'bill_ready' });
      renderAdminPortal();
      showToast('Bill sent to customer!');
    });
    try { billFileInp.value = ''; } catch (er) {}
    return;
  }

  if (e.target.id === 'admin-import-backup-input') {
    var bFile = e.target.files && e.target.files[0];
    if (!bFile) return;
    var rdr = new FileReader();
    rdr.onload = function (ev) {
      try {
        var parsed = JSON.parse(String(ev.target.result || '{}'));
        if (parsed.settings && typeof parsed.settings === 'object') {
          state.settings = Object.assign({}, DEFAULT_SETTINGS, parsed.settings);
          writeJSON(KEYS.SETTINGS, state.settings);
        }
        if (Array.isArray(parsed.catalog) && parsed.catalog.length) {
          state.catalog = normalizeCatalog(parsed.catalog);
          writeJSON(KEYS.CATALOG, state.catalog);
        }
        if (Array.isArray(parsed.orders)) {
          state.orders = parsed.orders;
          writeJSON(KEYS.ORDERS, state.orders);
        }
        if (parsed.customers && typeof parsed.customers === 'object') {
          state.customers = Object.assign({}, state.customers, parsed.customers);
          writeJSON(KEYS.CUSTOMERS, state.customers);
        }
        if (parsed.referrals && typeof parsed.referrals === 'object') {
          state.referrals = Object.assign({}, state.referrals, parsed.referrals);
          writeJSON(KEYS.REFERRALS, state.referrals);
        }
        if (parsed.pins && typeof parsed.pins === 'object') {
          state.pins = Object.assign({}, DEFAULT_PINS, parsed.pins);
          writeJSON(KEYS.PINS, state.pins);
        }
        pushAllToCloud(function () {
          renderAdminPortal();
          showToast('Backup restored & pushed to Firebase!');
        });
      } catch (err) {
        showToast('Invalid backup JSON file.');
      }
    };
    rdr.readAsText(bFile);
    return;
  }

  if (e.target.id === 'admin-logo-upload') {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var maxDim = 512, w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
          else { w = Math.round((w * maxDim) / h); h = maxDim; }
        }
        var canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        var dataUrl = canvas.toDataURL('image/png');
        syncAllLogos(dataUrl, false);
        pushLogoToCloud(dataUrl, function (ok) {
          showToast(ok ? 'Logo updated & pushed to cloud!' : 'Logo saved locally (connect Firebase URL to sync across phones).');
        });
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }
});

staffBody.addEventListener('click', function (e) {
  if (e.target.closest('[data-staff-pull-cloud]')) {
    pullAllFromCloud(true);
    return;
  }

  if (e.target.id === 'admin-gps-shop-btn') {
    showToast('Fetching Shop GPS...');
    acquireDeviceGpsOnce(
      function (fix) {
        var inst = mapInstances['admin-shop-map-box'];
        if (inst && inst.setPin) inst.setPin(fix.lat, fix.lng, true);
        var latInp = document.getElementById('set-shop-lat');
        var lngInp = document.getElementById('set-shop-lng');
        if (latInp) latInp.value = fix.lat;
        if (lngInp) lngInp.value = fix.lng;
        showToast('Current shop GPS pinned—click Save below.');
      },
      function () { showToast('Unable to fetch GPS. Tap on the shop map to pin.'); },
      { allowNetworkFallback: true, userInitiated: true }
    );
    return;
  }

  var adminCancelBtn = e.target.closest('[data-admin-cancel-order]');
  if (adminCancelBtn) {
    var oid = adminCancelBtn.getAttribute('data-admin-cancel-order');
    if (cancelOrderById(oid, 'Admin')) {
      renderAdminPortal();
      showToast('Order ' + oid + ' canceled.');
    }
    return;
  }

  var toggleBlockBtn = e.target.closest('[data-admin-toggle-block-phone]');
  if (toggleBlockBtn) {
    var bPh = toggleBlockBtn.getAttribute('data-admin-toggle-block-phone');
    var nowBlk = toggleBlockedPhone(bPh);
    renderAdminPortal();
    showToast(nowBlk ? ('🚫 Blocked +91 ' + normalizeIndianPhone10(bPh)) : ('✓ Unblocked +91 ' + normalizeIndianPhone10(bPh)));
    return;
  }

  if (e.target.closest('#admin-manual-block-btn')) {
    var mInp = document.getElementById('admin-manual-block-phone');
    var mPh = normalizeIndianPhone10(mInp ? mInp.value : '');
    if (!/^[6-9]\d{9}$/.test(mPh)) {
      showToast('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!isPhoneBlocked(mPh)) toggleBlockedPhone(mPh);
    renderAdminPortal();
    showToast('🚫 Blocked +91 ' + mPh);
    return;
  }

  var adminDelBtn = e.target.closest('[data-admin-delete-order]');
  if (adminDelBtn) {
    var oid = adminDelBtn.getAttribute('data-admin-delete-order');
    if (deleteOrderEverywhereById(oid)) {
      renderAdminPortal();
      showToast('Order ' + oid + ' deleted.');
    }
    return;
  }

  if (e.target.closest('[data-admin-delete-old-orders]')) {
    var toDelete = state.orders.filter(function (o) {
      return o && (o.status === 'Cancelled' || o.status === 'Delivered');
    });
    for (var dIdx = 0; dIdx < toDelete.length; dIdx++) {
      deleteOrderEverywhereById(toDelete[dIdx].orderId);
    }
    renderAdminPortal();
    showToast(toDelete.length + ' old/cancelled order(s) deleted.');
    return;
  }

  var staffCancelBtn = e.target.closest('[data-staff-cancel-order]');
  if (staffCancelBtn) {
    var oid = staffCancelBtn.getAttribute('data-staff-cancel-order');
    var actor = state.staffRole === 'rider' ? 'Rider' : (state.staffRole === 'employee' ? 'Employee' : 'Admin');
    if (cancelOrderById(oid, actor)) {
      if (state.staffRole === 'rider') renderRiderPortal();
      else if (state.staffRole === 'employee') renderEmployeePortal();
      else renderAdminPortal();
      showToast('Order ' + oid + ' canceled.');
    }
    return;
  }

  var staffDelBtn = e.target.closest('[data-staff-delete-order]');
  if (staffDelBtn) {
    var oid = staffDelBtn.getAttribute('data-staff-delete-order');
    if (deleteOrderEverywhereById(oid)) {
      if (state.staffRole === 'rider') renderRiderPortal();
      else if (state.staffRole === 'employee') renderEmployeePortal();
      else renderAdminPortal();
      showToast('Order ' + oid + ' deleted.');
    }
    return;
  }

  var riderBtn = e.target.closest('[data-rider-status]');
  if (riderBtn) {
    var oid = riderBtn.getAttribute('data-order-id');
    var st = riderBtn.getAttribute('data-rider-status');
    var ord = state.orders.find(function (o) { return o.orderId === oid; });
    var stepTitle = st === 'Picked Up' ? '📦 Step 3: Confirm Mark Picked Up?' : '✅ Step 5: Confirm Mark Delivered?';
    var stepDesc = st === 'Picked Up'
      ? ('Have you picked up all garments from <strong>' + esc(ord ? ord.customerName : '') + '</strong> (' + esc(oid) + ')? Confirm to mark as <strong>Picked Up</strong>.')
      : ('Have you delivered all garments for <strong>' + esc(oid) + '</strong> (' + esc(ord ? ord.customerName : '') + ')? Confirm to mark as <strong>Delivered</strong>.');
    var okBtnText = st === 'Picked Up' ? '✓ OK, Mark Picked Up' : '✓ OK, Mark Delivered';

    openRiderStepConfirmModal({
      title: stepTitle,
      desc: stepDesc,
      okLabel: okBtnText,
      onConfirm: function () {
        var updatedOrd = null;
        for (var i = 0; i < state.orders.length; i++) {
          if (state.orders[i].orderId === oid) {
            state.orders[i].status = st;
            if (st === 'Picked Up') state.orders[i].pickedUpAt = new Date().toISOString();
            if (st === 'Delivered') state.orders[i].deliveredAt = new Date().toISOString();
            updatedOrd = state.orders[i];
            break;
          }
        }
        writeJSON(KEYS.ORDERS, state.orders);
        if (updatedOrd) pushOrderToCloud(updatedOrd);
        showRoleNotification('customer', 'Order ' + st + ' (' + oid + ')', 'Your order ' + oid + ' is now marked as ' + st + '.', { orderId: oid });
        showRoleNotification('admin', 'Order ' + st + ' (' + oid + ')', 'Rider marked order ' + oid + ' as ' + st + '.', { orderId: oid });
        renderRiderPortal();
        showToast(oid + ' marked ' + st + '!');
      }
    });
    return;
  }

  var adminTabBtn = e.target.closest('[data-admin-tab]');
  if (adminTabBtn) {
    state.adminTab = adminTabBtn.getAttribute('data-admin-tab');
    renderAdminPortal();
    scrollAppToTop();
    return;
  }


  var editOrdBtn = e.target.closest('[data-admin-toggle-edit]');
  if (editOrdBtn) {
    var oid = editOrdBtn.getAttribute('data-admin-toggle-edit');
    state.adminUnlockedOrders = state.adminUnlockedOrders || {};
    state.adminUnlockedOrders[oid] = !state.adminUnlockedOrders[oid];
    renderAdminPortal();
    showToast(state.adminUnlockedOrders[oid] ? ('Edit mode unlocked for ' + oid) : ('Edit mode locked for ' + oid));
    return;
  }

  var qtyBtn = e.target.closest('[data-admin-ord-qty]');
  if (qtyBtn) {
    var oid = qtyBtn.getAttribute('data-order-id');
    if (!state.adminUnlockedOrders || !state.adminUnlockedOrders[oid]) {
      showToast('Please tap "Edit Items" first.');
      return;
    }
    var delta = Number(qtyBtn.getAttribute('data-admin-ord-qty'));
    var idx = Number(qtyBtn.getAttribute('data-item-idx'));
    var ord = state.orders.find(function (o) { return o.orderId === oid; });
    if (ord && ord.items && ord.items[idx]) {
      ord.items[idx].qty += delta;
      if (ord.items[idx].qty <= 0) ord.items.splice(idx, 1);
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderToCloud(ord);
      renderAdminPortal();
    }
    return;
  }

  var lockBtn = e.target.closest('[data-save-confirmed-price]');
  if (lockBtn) {
    var key = lockBtn.getAttribute('data-save-confirmed-price');
    var parts = key.split('::');
    var oid = parts[0], idx = Number(parts[1]);
    var inp = staffBody.querySelector('[data-confirm-price-input="' + key + '"]');
    var val = inp ? Number(inp.value) : 0;
    var ord = state.orders.find(function (o) { return o.orderId === oid; });
    if (ord && ord.items && ord.items[idx] && val > 0) {
      ord.items[idx].confirmedUnitPrice = val;
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderToCloud(ord);
      renderAdminPortal();
      showToast('Final price ₹' + val + ' confirmed!');
    } else {
      showToast('Enter a valid amount in ₹.');
    }
    return;
  }

  var addOrdItemBtn = e.target.closest('[data-admin-add-item-btn]');
  if (addOrdItemBtn) {
    var oid = addOrdItemBtn.getAttribute('data-admin-add-item-btn');
    if (!state.adminUnlockedOrders || !state.adminUnlockedOrders[oid]) {
      showToast('Please tap "Edit Items" first.');
      return;
    }
    var sel = staffBody.querySelector('[data-admin-add-select="' + oid + '"]');
    var itemId = sel ? sel.value : '';
    var found = findCatalogItem(itemId);
    var ord = state.orders.find(function (o) { return o.orderId === oid; });
    if (ord && found) {
      ord.items = ord.items || [];
      var existingIdx = ord.items.findIndex(function (x) { return x.itemId === itemId; });
      if (existingIdx >= 0) ord.items[existingIdx].qty += 1;
      else {
        var isRange = found.item.maxPrice != null && Number(found.item.maxPrice) > Number(found.item.minPrice);
        ord.items.push({
          itemId: found.item.id,
          name: found.item.name,
          categoryName: found.category.name,
          service: found.item.service,
          unitLabel: found.item.unitLabel || '',
          qty: 1,
          minPrice: Number(found.item.minPrice),
          maxPrice: isRange ? Number(found.item.maxPrice) : null,
          confirmedUnitPrice: null
        });
      }
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderToCloud(ord);
      renderAdminPortal();
      showToast('Item added to order.');
    }
    return;
  }

  if (e.target.id === 'hitech-upload-trigger-btn' || (e.target.closest && e.target.closest('#hitech-upload-trigger-btn'))) {
    var brEx = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (brEx && typeof brEx.pickExcelFile === 'function') {
      brEx.pickExcelFile();
      return;
    }
    var fileInp = document.getElementById('hitech-excel-file-input');
    if (fileInp) { fileInp.value = ''; fileInp.click(); }
    return;
  }

  if (e.target.id === 'hitech-export-excel-btn') {
    exportCatalogToHitechBillSoft();
    return;
  }

  if (e.target.id === 'hitech-parse-paste-btn') {
    var pasteEl = document.getElementById('hitech-paste-box');
    var rawTxt = pasteEl ? pasteEl.value : '';
    var cleanCb = document.getElementById('hitech-clean-names-cb');
    var doClean = cleanCb ? !!cleanCb.checked : true;
    var rows = parseDelimitedSheetText(rawTxt);
    var res = convertHitechRowsToCatalog(rows, { cleanSuffix: doClean });
    if (res.error) { showToast(res.error); return; }
    hitechImportPreview = res;
    renderAdminPortal();
    showToast('Preview ready: ' + res.groupCount + ' groups, ' + res.itemCount + ' items!');
    return;
  }

  if (e.target.id === 'hitech-cancel-preview-btn') {
    hitechImportPreview = null;
    renderAdminPortal();
    return;
  }

  if (e.target.id === 'hitech-confirm-upload-btn') {
    if (!hitechImportPreview || !hitechImportPreview.catalog) return;
    var modeEl = document.getElementById('hitech-import-mode');
    var mode = modeEl ? modeEl.value : 'replace';
    var msg = '';
    if (mode === 'merge') {
      var merged = mergeImportedCatalog(state.catalog, hitechImportPreview.catalog);
      state.catalog = merged.catalog;
      msg = 'Merged! Updated ' + merged.updated + ', Added ' + merged.added + ' items -> Syncing to Firebase...';
    } else {
      state.catalog = hitechImportPreview.catalog;
      msg = 'Replaced with ' + hitechImportPreview.groupCount + ' groups & ' + hitechImportPreview.itemCount + ' items -> Syncing to Firebase...';
    }
    hitechImportPreview = null;
    writeJSON(KEYS.CATALOG, state.catalog);
    showToast(msg);
    pushCatalogToCloud(function (ok) {
      renderAdminPortal();
      showToast(ok ? '✅ Catalog uploaded to Firebase /sakura/catalog!' : 'Saved locally—check Firebase Auth/Rules.');
    });
    return;
  }

  if (e.target.id === 'admin-add-cat-btn') {
    var catName = document.getElementById('admin-new-cat-name').value.trim();
    if (!catName) return;
    state.catalog.push({ id: 'cat_' + Date.now(), name: catName, visible: true, items: [] });
    writeJSON(KEYS.CATALOG, state.catalog);
    pushCatalogToCloud();
    renderAdminPortal();
    showToast('Category added & synced.');
    return;
  }

  if (e.target.id === 'admin-add-item-btn') {
    var catSel = document.getElementById('admin-new-item-cat');
    var srvSel = document.getElementById('admin-new-item-srv');
    var nameInp = document.getElementById('admin-new-item-name');
    var minInp = document.getElementById('admin-new-item-min');
    var maxInp = document.getElementById('admin-new-item-max');
    var cId = catSel ? catSel.value : '';
    var srv = srvSel ? srvSel.value : 'Dry Clean';
    var iName = nameInp ? nameInp.value.trim() : '';
    var rawPrice = minInp ? Number(minInp.value) : 0;
    var maxRaw = maxInp ? maxInp.value.trim() : '';
    var maxP = maxRaw ? Number(maxRaw) : null;

    if (!cId) { showToast('Please select a category first.'); return; }
    if (!iName || !(rawPrice > 0)) { showToast('Enter item name and valid price (₹).'); return; }
    var cat = state.catalog.find(function (c) { return c.id === cId; });
    if (cat) {
      // Store price as maximum / rate reference with discount note support
      cat.items.push({
        id: 'itm_' + Date.now(),
        name: iName,
        minPrice: rawPrice,
        maxPrice: (maxP && maxP > rawPrice) ? maxP : null,
        priceIsMax: true,
        service: srv,
        visible: true
      });
      if (nameInp) nameInp.value = '';
      if (minInp) minInp.value = '';
      if (maxInp) maxInp.value = '';
      writeJSON(KEYS.CATALOG, state.catalog);
      pushCatalogToCloud();
      renderAdminPortal();
      showToast('Item added & synced! Staff will confirm final discounted price.');
    }
    return;
  }

  var saveItmBtn = e.target.closest('[data-save-item]');
  if (saveItmBtn) {
    var key = saveItmBtn.getAttribute('data-save-item');
    var parts = key.split('::');
    var cat = state.catalog.find(function (c) { return c.id === parts[0]; });
    var item = cat && cat.items.find(function (it) { return it.id === parts[1]; });
    if (item) {
      var nInp = staffBody.querySelector('[data-edit-item-name="' + key + '"]');
      var minInp = staffBody.querySelector('[data-edit-item-min="' + key + '"]');
      var maxInp = staffBody.querySelector('[data-edit-item-max="' + key + '"]');
      var unitInp = staffBody.querySelector('[data-edit-item-unit="' + key + '"]');
      var srvInp = staffBody.querySelector('[data-edit-item-srv="' + key + '"]');
      var noteInp = staffBody.querySelector('[data-edit-item-note="' + key + '"]');
      var showSrvCb = staffBody.querySelector('[data-edit-item-show-srv="' + key + '"]');
      var showPrcCb = staffBody.querySelector('[data-edit-item-show-prc="' + key + '"]');
      var showNotCb = staffBody.querySelector('[data-edit-item-show-not="' + key + '"]');

      if (nInp && nInp.value.trim()) item.name = nInp.value.trim();
      if (minInp && Number(minInp.value) > 0) item.minPrice = Number(minInp.value);
      var mx = maxInp && maxInp.value.trim() ? Number(maxInp.value) : null;
      item.maxPrice = (mx && mx > item.minPrice) ? mx : null;
      item.unitLabel = unitInp ? unitInp.value.trim() : '';
      if (srvInp) item.service = srvInp.value.trim() || 'Other';
      item.customNote = noteInp ? noteInp.value.trim() : '';
      item.showServiceTag = showSrvCb ? !!showSrvCb.checked : true;
      item.showPriceTag = showPrcCb ? !!showPrcCb.checked : true;
      item.showNoteTag = showNotCb ? !!showNotCb.checked : true;

      writeJSON(KEYS.CATALOG, state.catalog);
      pushCatalogToCloud(function (ok) {
        showToast(ok ? 'Saved & synced to cloud!' : 'Saved locally—connect Firebase URL to sync across phones.');
      });
    }
    return;
  }

  var togItmBtn = e.target.closest('[data-toggle-item-vis]');
  if (togItmBtn) {
    var parts = togItmBtn.getAttribute('data-toggle-item-vis').split('::');
    var cat = state.catalog.find(function (c) { return c.id === parts[0]; });
    var item = cat && cat.items.find(function (it) { return it.id === parts[1]; });
    if (item) {
      item.visible = item.visible === false ? true : false;
      writeJSON(KEYS.CATALOG, state.catalog);
      pushCatalogToCloud();
      renderAdminPortal();
    }
    return;
  }

  var togCatBtn = e.target.closest('[data-toggle-cat-vis]');
  if (togCatBtn) {
    var cid = togCatBtn.getAttribute('data-toggle-cat-vis');
    var cat = state.catalog.find(function (c) { return c.id === cid; });
    if (cat) {
      cat.visible = cat.visible === false ? true : false;
      writeJSON(KEYS.CATALOG, state.catalog);
      pushCatalogToCloud();
      renderAdminPortal();
    }
    return;
  }

  var moveCatBtn = e.target.closest('[data-move-cat]');
  if (moveCatBtn) {
    var p = moveCatBtn.getAttribute('data-move-cat').split('::');
    var idx = Number(p[0]), dir = Number(p[1]), targetIdx = idx + dir;
    if (targetIdx >= 0 && targetIdx < state.catalog.length) {
      var temp = state.catalog[idx];
      state.catalog[idx] = state.catalog[targetIdx];
      state.catalog[targetIdx] = temp;
      writeJSON(KEYS.CATALOG, state.catalog);
      pushCatalogToCloud();
      renderAdminPortal();
    }
    return;
  }

  var moveItmBtn = e.target.closest('[data-move-item]');
  if (moveItmBtn) {
    var p = moveItmBtn.getAttribute('data-move-item').split('::');
    var cat = state.catalog.find(function (c) { return c.id === p[0]; });
    var idx = Number(p[1]), dir = Number(p[2]);
    if (cat) {
      var tIdx = idx + dir;
      if (tIdx >= 0 && tIdx < cat.items.length) {
        var tmp = cat.items[idx];
        cat.items[idx] = cat.items[tIdx];
        cat.items[tIdx] = tmp;
        writeJSON(KEYS.CATALOG, state.catalog);
        pushCatalogToCloud();
        renderAdminPortal();
      }
    }
    return;
  }

  if (e.target.id === 'admin-reset-logo-btn') {
    state.seasonalPreset = 'none';
    try { localStorage.setItem(KEYS.SEASONAL_PRESET, 'none'); } catch (err) {}
    syncAllLogos('', false);
    pushLogoToCloud('');
    pushConfigToCloud();
    renderAdminPortal();
    showToast('Logo reset to default Cherry Blossom logo.');
    return;
  }

  if (e.target.id === 'fb-pull-now-btn') {
    pullAllFromCloud(true);
    return;
  }

  if (e.target.id === 'fb-test-conn-btn') {
    var diag = document.getElementById('fb-diag-box');
    if (diag) { diag.style.display = 'block'; diag.textContent = 'Testing Firebase connection...'; }
    var t0 = Date.now();
    sendDirectFirebase('GET', 'config', null, function (data, ok, errMsg) {
      var ms = Date.now() - t0;
      if (diag) {
        diag.style.display = 'block';
        diag.style.color = ok ? 'var(--green)' : 'var(--red)';
        diag.textContent = ok
          ? ('✅ Connected in ' + ms + 'ms • Orders: ' + state.orders.length + ' • Customers: ' + Object.keys(state.customers || {}).length + ' • Queue: ' + syncQueue.length)
          : ('❌ Failed (' + ms + 'ms): ' + (errMsg || 'Check URL / Auth Token / Rules'));
      }
    });
    return;
  }

  if (e.target.id === 'fb-flush-queue-btn') {
    if (!syncQueue.length) {
      showToast('Sync queue is already empty!');
      return;
    }
    flushSyncQueue(function (ok) {
      renderAdminPortal();
      showToast(ok ? 'All queued changes synced!' : 'Some items still pending—check connection.');
    });
    return;
  }

  if (e.target.id === 'fb-copy-rules-btn') {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(RECOMMENDED_FB_RULES).then(function () {
        showToast('Recommended Firebase Rules copied!');
      }).catch(function () {
        showToast('Select & copy rules from the box below.');
      });
    } else {
      showToast('Select & copy rules from the box below.');
    }
    return;
  }

  if (e.target.closest('#admin-toggle-booking-btn')) {
    state.settings.bookingOpen = (state.settings.bookingOpen === false) ? true : false;
    writeJSON(KEYS.SETTINGS, state.settings);
    pushConfigToCloud();
    renderAdminPortal();
    showToast(state.settings.bookingOpen ? 'Shop bookings OPENED!' : 'Shop bookings PAUSED!');
    return;
  }

  if (e.target.closest('#admin-toggle-promo-btn')) {
    state.settings.promoBannerActive = !state.settings.promoBannerActive;
    writeJSON(KEYS.SETTINGS, state.settings);
    var pBtn = document.getElementById('admin-toggle-promo-btn');
    if (pBtn) {
      pBtn.classList.toggle('on', !!state.settings.promoBannerActive);
      var kn = pBtn.querySelector('.duty-switch-knob');
      if (kn) kn.textContent = state.settings.promoBannerActive ? '✓' : '✕';
    }
    pushConfigToCloud();
    showToast(state.settings.promoBannerActive ? 'Customer Offer Banner ON & Synced!' : 'Offer Banner Hidden!');
    return;
  }
  if (e.target.id === 'admin-save-promo-btn') {
    var pInp = document.getElementById('admin-promo-text-input');
    if (pInp) state.settings.promoBannerText = pInp.value.trim();
    if (state.settings.promoBannerText) state.settings.promoBannerActive = true;
    writeJSON(KEYS.SETTINGS, state.settings);
    pushConfigToCloud();
    var pBtn2 = document.getElementById('admin-toggle-promo-btn');
    if (pBtn2) {
      pBtn2.classList.toggle('on', !!state.settings.promoBannerActive);
      var kn2 = pBtn2.querySelector('.duty-switch-knob');
      if (kn2) kn2.textContent = state.settings.promoBannerActive ? '✓' : '✕';
    }
    showToast('Offer Banner published live to all phones!');
    return;
  }
  if (e.target.id === 'admin-save-closed-msg-btn') {
    var mInp = document.getElementById('admin-closed-msg-input');
    if (mInp) state.settings.bookingClosedMsg = mInp.value.trim();
    writeJSON(KEYS.SETTINGS, state.settings);
    pushConfigToCloud();
    showToast('Paused message saved & synced!');
    return;
  }

  if (e.target.id === 'admin-export-backup-btn') {
    try {
      var backup = {
        app: 'Sakura Dry Cleaners',
        exportedAt: new Date().toISOString(),
        settings: state.settings,
        catalog: state.catalog,
        orders: state.orders,
        customers: state.customers,
        referrals: state.referrals,
        pins: state.pins
      };
      var blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'Sakura-Backup-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (er) {} }, 2000);
      showToast('Backup JSON downloaded!');
    } catch (err) {
      showToast('Backup export failed.');
    }
    return;
  }
});

staffBody.addEventListener('submit', function (e) {
  if (e.target.id === 'admin-shop-loc-form') {
    e.preventDefault();
    var sLat = Number(document.getElementById('set-shop-lat').value);
    var sLng = Number(document.getElementById('set-shop-lng').value);
    var fKm = Number(document.getElementById('set-free-km').value);
    var pRate = Number(document.getElementById('set-per-km-rate').value);
    var mKm = Number(document.getElementById('set-max-km').value);
    if (isNaN(sLat) || isNaN(sLng)) { showToast('Enter valid shop coordinates.'); return; }
    state.settings.shopLat = sLat;
    state.settings.shopLng = sLng;
    state.settings.freeDeliveryKm = isNaN(fKm) ? 1.0 : fKm;
    state.settings.perKmRate = isNaN(pRate) ? 15 : pRate;
    state.settings.maxDeliveryKm = (isNaN(mKm) || mKm <= 0) ? 10 : mKm;
    writeJSON(KEYS.SETTINGS, state.settings);
    pushConfigToCloud();
    showToast('Shop coordinates & delivery slabs saved!');
    return;
  }

  if (e.target.id === 'admin-firebase-form') {
    e.preventDefault();
    var rawUrl = document.getElementById('fb-db-url-input').value.trim();
    var authInp = document.getElementById('fb-auth-token-input');
    if (authInp) setFirebaseAuthToken(authInp.value.trim());
    var savedUrl = setFirebaseBaseUrl(rawUrl);
    syncNativeNotificationConfig();
    if (!savedUrl) {
      showToast('Firebase URL cleared (local mode).');
      renderAdminPortal();
      return;
    }
    pushAllToCloud(function (ok) {
      renderAdminPortal();
      showToast(ok ? 'Firebase connected & synced!' : 'Saved URL—verify Firebase Realtime Database rules.');
    });
    return;
  }

  if (e.target.id === 'admin-settings-form') {
    e.preventDefault();
    state.settings.whatsappNumber = document.getElementById('set-wa-num').value.trim();
    state.settings.displayPhone = document.getElementById('set-disp-phone').value.trim();
    state.settings.whatsappHandle = document.getElementById('set-wa-handle').value.trim();
    state.settings.instagram = document.getElementById('set-ig').value.trim();
    state.settings.gmail = document.getElementById('set-gmail').value.trim();
    state.settings.address = document.getElementById('set-addr').value.trim();
    state.settings.expressSurchargePct = Number(document.getElementById('set-express-pct').value || 0);
    var apkUrlEl = document.getElementById('set-apk-url');
    if (apkUrlEl) state.settings.apkDownloadUrl = normalizeDirectApkUrl(apkUrlEl.value.trim());
    writeJSON(KEYS.SETTINGS, state.settings);
    pushConfigToCloud();
    showToast('Business settings saved.');
    return;
  }

  if (e.target.id === 'admin-pins-form') {
    e.preventDefault();
    var aPin = document.getElementById('pin-set-admin').value.trim();
    var ePin = document.getElementById('pin-set-employee').value.trim();
    var rPin = document.getElementById('pin-set-rider').value.trim();
    if (!/^\d{6}$/.test(aPin) || !/^\d{6}$/.test(ePin) || !/^\d{6}$/.test(rPin)) {
      showToast('All 3 PINs must be exact 6-digit numbers.');
      return;
    }
    state.pins = { admin: aPin, employee: ePin, rider: rPin };
    writeJSON(KEYS.PINS, state.pins);
    pushConfigToCloud();
    showToast('All 3 role PINs updated.');
  }
});

// Top-Level Staff Portal Language Switch, Rider Bottom Nav, Duty Switch & Guided Rider Flow
document.addEventListener('click', function (e) {
  var rNavBtn = e.target.closest('[data-rider-nav]');
  if (rNavBtn && state.staffRole === 'rider') {
    state.riderPage = rNavBtn.getAttribute('data-rider-nav') || 'queue';
    closeStaffAccountView();
    renderRiderPortal();
    scrollAppToTop();
    return;
  }

  var eNavBtn = e.target.closest('[data-emp-nav]');
  if (eNavBtn && state.staffRole === 'employee') {
    state.empQueueFilter = eNavBtn.getAttribute('data-emp-nav') || 'pending';
    closeStaffAccountView();
    renderEmployeePortal();
    scrollAppToTop();
    return;
  }

  var langBtn = e.target.closest('[data-set-portal-lang]');
  if (langBtn) {
    var parts = langBtn.getAttribute('data-set-portal-lang').split('::');
    var targetP = parts[0] === 'rider' ? 'rider' : 'employee';
    var chosenL = setPersonalPortalLang(targetP, parts[1] === 'en' ? 'en' : 'hi');
    var segWrap = langBtn.parentElement;
    if (segWrap) {
      var sibs = segWrap.querySelectorAll('[data-set-portal-lang]');
      for (var sIdx = 0; sIdx < sibs.length; sIdx++) {
        sibs[sIdx].classList.toggle('active', sibs[sIdx] === langBtn);
      }
    }
    var badgeEl = document.getElementById('staff-role-badge');
    if (state.staffRole === 'rider' && targetP === 'rider') {
      if (badgeEl) badgeEl.textContent = tRider('r_badge');
      syncRiderBottomNavUI();
      if (window.staffAccountOpen) openStaffAccountView();
      else renderRiderPortal();
    } else if (state.staffRole === 'employee' && targetP === 'employee') {
      if (badgeEl) badgeEl.textContent = tEmp('emp_badge');
      syncEmployeeBottomNavUI();
      if (window.staffAccountOpen) openStaffAccountView();
      else renderEmployeePortal();
    }
    showToast(chosenL === 'en' ? 'Language set to US English!' : 'भाषा हिंदी चुनी गई!');
    return;
  }

  var dutyBtn = e.target.closest('[data-rider-toggle-duty]');
  if (dutyBtn) {
    toggleRiderDutySwitch();
    return;
  }

  var flowBtn = e.target.closest('[data-open-rider-flow]');
  if (flowBtn) {
    openRiderFlowModal(flowBtn.getAttribute('data-open-rider-flow'));
    return;
  }

  var dmgModeBtn = e.target.closest('[data-rider-dmg-mode]');
  if (dmgModeBtn) {
    var oid = dmgModeBtn.getAttribute('data-order-id');
    riderFlowDamageMode[oid] = dmgModeBtn.getAttribute('data-rider-dmg-mode') || 'none';
    renderRiderFlowModalContent();
    return;
  }

  var noDmgBtn = e.target.closest('[data-rider-confirm-nodmg]');
  if (noDmgBtn) {
    var oid = noDmgBtn.getAttribute('data-rider-confirm-nodmg');
    var ord = state.orders.find(function (o) { return o.orderId === oid; });
    if (ord) {
      ord.riderDamageChecked = true;
      ord.riderDamageNote = 'No Damage';
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderToCloud(ord);
    }
    renderRiderFlowModalContent();
    return;
  }

  var upFlowPhoto = e.target.closest('[data-rider-flow-upload-photo]');
  if (upFlowPhoto) {
    var oid = upFlowPhoto.getAttribute('data-rider-flow-upload-photo');
    var draft = pendingOrderPhotoDrafts[oid];
    if (!draft || !draft.dataUrl) {
      showToast(tRider('r_step_3_need_photo'));
      return;
    }
    var capEl = document.querySelector('[data-rider-flow-photo-cap="' + oid + '"]');
    var capVal = capEl ? capEl.value.trim() : '';
    addPhotoToOrder(oid, draft.dataUrl, capVal || 'Damage Photo', 'rider');
    delete pendingOrderPhotoDrafts[oid];
    var ord = state.orders.find(function (o) { return o.orderId === oid; });
    if (ord) {
      ord.riderDamageChecked = true;
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderToCloud(ord);
    }
    showToast(tRider('r_step_3_sent'));
    renderRiderFlowModalContent();
    return;
  }
});

document.addEventListener('change', function (e) {
  var fInp = e.target.closest('[data-rider-flow-photo-file]');
  if (!fInp) return;
  var oid = fInp.getAttribute('data-rider-flow-photo-file');
  var file = fInp.files && fInp.files[0];
  if (!file || !oid) return;
  var rCapEl = document.querySelector('[data-rider-flow-photo-cap="' + oid + '"]');
  var rCap = rCapEl ? rCapEl.value : '';
  showToast(tRider('r_photo_prep'));
  compressOrderPhotoFile(file, function (dataUrl) {
    if (!dataUrl) { showToast(tRider('r_photo_err')); return; }
    pendingOrderPhotoDrafts[oid] = Object.assign({}, pendingOrderPhotoDrafts[oid] || {}, { dataUrl: dataUrl, caption: rCap });
    renderRiderFlowModalContent();
  });
});

var riderFlowBodyEl = document.getElementById('rider-flow-body');
if (riderFlowBodyEl) {
  riderFlowBodyEl.addEventListener('click', function (e) {
    var appBtn = e.target.closest('[data-rider-appoint-order]');
    if (appBtn) {
      var oid = appBtn.getAttribute('data-rider-appoint-order');
      var ord = state.orders.find(function (o) { return o.orderId === oid; });
      if (ord) {
        ord.riderAppointed = true;
        ord.riderAppointedAt = new Date().toISOString();
        writeJSON(KEYS.ORDERS, state.orders);
        pushOrderToCloud(ord);
      }
      startContinuousRiderLiveLocation(oid, 'RDR-01');
      showRoleNotification('admin', '🛵 Rider Started Pickup (' + oid + ')', 'Rider started pickup for ' + oid + '.', { orderId: oid, eventType: 'rider_appoint' });
      renderRiderFlowModalContent();
      renderRiderPortal();
      return;
    }

    var arrBtn = e.target.closest('[data-rider-arrived-ok]');
    if (arrBtn) {
      executeBlinkitSwipeAction('pickup_arrived', arrBtn.getAttribute('data-rider-arrived-ok'), '');
      return;
    }

    var stBtn = e.target.closest('[data-rider-status]');
    if (stBtn) {
      var oid = stBtn.getAttribute('data-order-id');
      var st = stBtn.getAttribute('data-rider-status');
      var ord = state.orders.find(function (o) { return o.orderId === oid; });
      if (ord) {
        ord.status = st;
        if (st === 'Picked Up') ord.pickedUpAt = new Date().toISOString();
        if (st === 'Delivered') ord.deliveredAt = new Date().toISOString();
        writeJSON(KEYS.ORDERS, state.orders);
        pushOrderToCloud(ord);
      }
      showRoleNotification('customer', 'Order ' + st + ' (' + oid + ')', 'Your order ' + oid + ' is now ' + st + '.', { orderId: oid });
      showRoleNotification('admin', 'Order ' + st + ' (' + oid + ')', 'Rider marked ' + oid + ' as ' + st + '.', { orderId: oid });
      renderRiderFlowModalContent();
      renderRiderPortal();
      showToast(oid + ' • ' + st);
      return;
    }

    var pBtn = e.target.closest('[data-toggle-handover-piece]');
    if (pBtn) {
      var raw = pBtn.getAttribute('data-toggle-handover-piece').split('::');
      var oid = raw[0];
      var pKey = raw.slice(1).join('::');
      var ord = state.orders.find(function (o) { return o.orderId === oid; });
      if (ord) {
        ord.handoverPiecesDone = Array.isArray(ord.handoverPiecesDone) ? ord.handoverPiecesDone : [];
        var idx = ord.handoverPiecesDone.indexOf(pKey);
        if (idx === -1) ord.handoverPiecesDone.push(pKey);
        else ord.handoverPiecesDone.splice(idx, 1);
        writeJSON(KEYS.ORDERS, state.orders);
        pushOrderToCloud(ord);
        renderRiderFlowModalContent();
      }
      return;
    }

    var hoBtn = e.target.closest('[data-confirm-employee-handover]');
    if (hoBtn) {
      var oid = hoBtn.getAttribute('data-confirm-employee-handover');
      var empInp = riderFlowBodyEl.querySelector('[data-rider-emp-id="' + oid + '"]');
      var empId = (empInp && empInp.value.trim()) ? empInp.value.trim().toUpperCase() : '';
      var isEn = getPersonalPortalLang('rider') === 'en';
      if (!empId) {
        showToast(tRider('r_step_5_need_emp'));
        return;
      }
      var ord = state.orders.find(function (o) { return o.orderId === oid; });
      var items = (ord && Array.isArray(ord.items)) ? ord.items : [];
      var doneList = (ord && Array.isArray(ord.handoverPiecesDone)) ? ord.handoverPiecesDone : [];
      if (items.length > 0 && doneList.length < items.length) {
        showToast(tRider('r_step_5_need_all'));
        return;
      }
      var checklistHtml = (items.length > 0)
        ? items.map(function (it, idx) {
            return '<label style="display:flex;align-items:center;gap:8px;padding:6px 4px;font-size:13px;font-weight:700;"><input type="checkbox" data-hv-chk="1" style="width:18px;height:18px;accent-color:var(--royal);" /><span>' + (idx + 1) + '. ' + esc(it.name) + ' × ' + it.qty + '</span></label>';
          }).join('') +
          '<label style="display:flex;align-items:center;gap:8px;padding:8px 4px;font-size:13px;font-weight:800;"><input type="checkbox" data-hv-chk="1" style="width:18px;height:18px;accent-color:var(--royal);" /><span>' + (isEn ? ('Counted & handed all garments to ' + esc(empId) + '.') : ('सभी कपड़े गिनती करके ' + esc(empId) + ' को सौंप दिए।')) + '</span></label>'
        : '<label style="display:flex;align-items:center;gap:8px;padding:6px 4px;font-size:13px;font-weight:800;"><input type="checkbox" data-hv-chk="1" style="width:18px;height:18px;accent-color:var(--royal);" /><span>' + (isEn ? ('Double-checked & handed bag to ' + esc(empId) + '.') : ('बैग डबल चेक करके ' + esc(empId) + ' को सौंप दिया।')) + '</span></label>';

      openRiderStepConfirmModal({
        title: tRider('r_confirm_handover_title'),
        desc: isEn
          ? ('Tick all boxes to confirm handover of <strong>' + esc(oid) + '</strong> to <strong>' + esc(empId) + '</strong>:')
          : ('ऑर्डर <strong>' + esc(oid) + '</strong> को <strong>' + esc(empId) + '</strong> को सौंपने से पहले सभी बॉक्स टिक करें:'),
        checklistHtml: checklistHtml,
        requireAllChecked: true,
        okLabel: tRider('r_confirm_handover_ok'),
        onConfirm: function () {
          var targetOrd = state.orders.find(function (o) { return o.orderId === oid; });
          if (targetOrd) {
            targetOrd.assignedEmployeeId = empId;
            targetOrd.handoverConfirmed = true;
            targetOrd.handoverAt = new Date().toISOString();
            writeJSON(KEYS.ORDERS, state.orders);
            pushOrderToCloud(targetOrd);
          }
          showRoleNotification('employee', tEmp('emp_notif_handover_title') + ' (' + oid + ')', tEmp('emp_notif_handover_body') + ' (' + empId + ')', { orderId: oid, employeeId: empId, eventType: 'handover' });
          showRoleNotification('admin', 'Handover Done (' + oid + ')', 'Rider handed over ' + oid + ' to ' + empId + '.', { orderId: oid });
          renderRiderFlowModalContent();
          renderRiderPortal();
          showToast(tRider('r_confirm_handover_done'));
        }
      });
    }
  });
}
// v20 Unified Handlers
document.addEventListener('input', function (e) {
  if (e.target && e.target.id === 'admin-orders-search-input') {
    adminOrderSearchQuery = e.target.value || '';
    var pos = e.target.selectionStart || adminOrderSearchQuery.length;
    renderAdminPortal();
    var inp = document.getElementById('admin-orders-search-input');
    if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (er) {} }
  }
});

document.addEventListener('click', function (e) {
  if (e.target.closest('#admin-orders-search-clear')) {
    adminOrderSearchQuery = '';
    renderAdminPortal();
    return;
  }
  var ordF = e.target.closest('[data-admin-ord-filter]');
  if (ordF) {
    adminOrderStatusFilter = ordF.getAttribute('data-admin-ord-filter') || 'ALL';
    renderAdminPortal();
    return;
  }
  var slaBtn = e.target.closest('[data-admin-sla-range]');
  if (slaBtn) {
    state.adminSlaMonthOnly = slaBtn.getAttribute('data-admin-sla-range') === 'month';
    renderAdminPortal();
    return;
  }
  var saveBillBtn = e.target.closest('[data-admin-save-billing]');
  if (saveBillBtn) {
    var bOid = saveBillBtn.getAttribute('data-admin-save-billing');
    var ord = state.orders.find(function (o) { return o && o.orderId === bOid; });
    if (!ord) return;
    var amtEl = document.querySelector('[data-admin-bill-amt="' + bOid + '"]');
    var payEl = document.querySelector('[data-admin-pay-state="' + bOid + '"]');
    var rawAmt = amtEl ? Number(amtEl.value) : 0;
    if (!isNaN(rawAmt) && rawAmt > 0) ord.finalBillAmount = Math.round(rawAmt * 100) / 100;
    else delete ord.finalBillAmount;
    var pVal = payEl ? String(payEl.value || 'Unpaid') : 'Unpaid';
    if (pVal.indexOf('Paid::') === 0) {
      ord.paymentStatus = 'Paid';
      ord.paymentMode = pVal.split('::')[1] || 'Cash';
      ord.paidAt = ord.paidAt || new Date().toISOString();
    } else {
      ord.paymentStatus = 'Unpaid';
      ord.paymentMode = '';
    }
    writeJSON(KEYS.ORDERS, state.orders);
    pushOrderToCloud(ord);
    renderAdminPortal();
    showToast('Billing & payment status saved!');
    return;
  }
  var refreshGeoBtn = e.target.closest('[data-rider-refresh-geo]');
  if (refreshGeoBtn) {
    showToast(tRider('bp_geo_verifying'));
    acquireDeviceGpsOnce(function (fix) {
      if (fix && fix.source !== 'network') {
        publishRiderLiveCoords(fix.lat, fix.lng, { accuracy: fix.accuracy, speed: fix.speed });
        renderRiderFlowModalContent();
      } else {
        showToast(tRider('bp_geo_no_gps'));
      }
    }, function () {
      showToast(tRider('bp_geo_no_gps'));
    }, { allowNetworkFallback: false, strictGpsOnly: true, userInitiated: true });
    return;
  }

  var retBtn = e.target.closest('[data-confirm-shop-return]');
  if (retBtn) {
    var rOid = retBtn.getAttribute('data-confirm-shop-return');
    var ord = state.orders.find(function (o) { return o && o.orderId === rOid; });
    if (!ord) return;
    if (state.staffRole === 'rider') {
      var shLat = Number(state.settings.shopLat || 29.3854421);
      var shLng = Number(state.settings.shopLng || 76.9487159);
      var shGeo = computeRiderGeofenceState(shLat, shLng, RIDER_GEOFENCE_SHOP_M);
      if (!shGeo.inside) {
        verifyRiderGeofenceLive(shLat, shLng, RIDER_GEOFENCE_SHOP_M, function () {
          renderRiderFlowModalContent();
          showToast(tRider('bp_geo_unlocked'));
        }, function (_, errMsg) {
          showToast(errMsg || tRider('bp_geo_shop_far_toast'));
          renderRiderFlowModalContent();
        });
        return;
      }
    }
    var items = Array.isArray(ord.items) ? ord.items : [];
    var pcs = getOrderTotalPiecesCount(ord);
    var chkHtml = items.length > 0
      ? items.map(function (it, idx) {
          return '<label style="display:flex;align-items:center;gap:8px;padding:6px 4px;font-size:13px;font-weight:700;"><input type="checkbox" data-hv-chk="1" style="width:18px;height:18px;accent-color:var(--royal);" /><span>' + (idx + 1) + '. ' + esc(it.name) + ' × ' + it.qty + '</span></label>';
        }).join('') +
        '<label style="display:flex;align-items:center;gap:8px;padding:8px 4px;font-size:13px;font-weight:800;"><input type="checkbox" data-hv-chk="1" style="width:18px;height:18px;accent-color:var(--royal);" /><span>All cleaned garments double-checked &amp; received back at Sakura Shop.</span></label>'
      : '<label style="display:flex;align-items:center;gap:8px;padding:8px 4px;font-size:13px;font-weight:800;"><input type="checkbox" data-hv-chk="1" style="width:18px;height:18px;accent-color:var(--royal);" /><span>All ' + (pcs || '') + ' cleaned garment(s) double-checked &amp; received back at Sakura Shop.</span></label>';

    openRiderStepConfirmModal({
      title: '✓ Double-Check Return to Shop',
      desc: 'Verify all cleaned garments for <strong>' + esc(rOid) + '</strong> (' + esc(ord.customerName) + ') returned by Vendor:',
      checklistHtml: chkHtml,
      requireAllChecked: true,
      okLabel: '✓ Confirm Received at Shop',
      onConfirm: function () {
        var nowIso = new Date().toISOString();
        ord.shopReturnConfirmed = true;
        ord.shopReturnConfirmedAt = nowIso;
        ord.shopReturnBy = state.staffRole === 'rider' ? 'Rider' : 'Admin';
        if (!ord.vendorReadyAt) ord.vendorReadyAt = nowIso;
        if (ord.status !== 'Delivered' && ord.status !== 'Cancelled') ord.status = 'Ready for Delivery';
        writeJSON(KEYS.ORDERS, state.orders);
        pushOrderToCloud(ord);
        showRoleNotification('customer', '✨ Ready for Delivery (' + rOid + ')', 'Your order ' + rOid + ' is ready for doorstep delivery!', { orderId: rOid, targetPhone: ord.customerPhone, eventType: 'status_changed' });
        if (state.staffRole === 'rider') {
          showRoleNotification('admin', '🏭 Returned to Shop (' + rOid + ')', 'Rider double-checked & received order ' + rOid + ' back from Vendor.', { orderId: rOid, eventType: 'shop_return' });
          renderRiderFlowModalContent();
          renderRiderPortal();
        } else {
          renderAdminPortal();
        }
        showToast('Order ' + rOid + ' received back at shop!');
      }
    });
    return;
  }
  var vRecvBtn = e.target.closest('[data-vendor-confirm-recv]');
  if (vRecvBtn) {
    var vOid = vRecvBtn.getAttribute('data-vendor-confirm-recv');
    var ord = state.orders.find(function (o) { return o && o.orderId === vOid; });
    if (!ord) return;
    ord.vendorReceived = true;
    ord.vendorReceivedAt = new Date().toISOString();
    ord.vendorIssueNote = '';
    if (ord.status === 'Picked Up' || ord.status === 'Pickup Requested') ord.status = 'In Processing';
    delete vendorProblemOpenMap[vOid];
    writeJSON(KEYS.ORDERS, state.orders);
    pushOrderToCloud(ord);
    showRoleNotification('admin', '✅ Vendor Received (' + vOid + ')', 'Vendor confirmed garment count OK for ' + vOid + ' (18h timer started).', { orderId: vOid, eventType: 'vendor_received' });
    renderEmployeePortal();
    showToast(tEmp('emp_toast_recv_ok'));
    return;
  }
  var vProbToggle = e.target.closest('[data-vendor-toggle-prob]');
  if (vProbToggle) {
    var pOid = vProbToggle.getAttribute('data-vendor-toggle-prob');
    vendorProblemOpenMap[pOid] = !vendorProblemOpenMap[pOid];
    renderEmployeePortal();
    return;
  }
  var vProbSend = e.target.closest('[data-vendor-send-prob]');
  if (vProbSend) {
    var pOid = vProbSend.getAttribute('data-vendor-send-prob');
    var inp = document.querySelector('[data-vendor-prob-input="' + pOid + '"]');
    var note = inp ? inp.value.trim() : '';
    if (!note) { showToast(tEmp('emp_recv_prob_ph')); return; }
    var ord = state.orders.find(function (o) { return o && o.orderId === pOid; });
    if (!ord) return;
    ord.vendorIssueNote = note;
    ord.vendorReceived = true;
    ord.vendorReceivedAt = ord.vendorReceivedAt || new Date().toISOString();
    delete vendorProblemOpenMap[pOid];
    writeJSON(KEYS.ORDERS, state.orders);
    pushOrderToCloud(ord);
    showRoleNotification('admin', '⚠️ Vendor Count/Issue (' + pOid + ')', note, { orderId: pOid, eventType: 'vendor_issue' });
    renderEmployeePortal();
    showToast(tEmp('emp_toast_prob_sent'));
    return;
  }
  var vDmgChip = e.target.closest('[data-vendor-dmg-chip]');
  if (vDmgChip) {
    var parts = vDmgChip.getAttribute('data-vendor-dmg-chip').split('::');
    var cOid = parts[0], label = parts.slice(1).join('::');
    var capInp = document.querySelector('[data-order-photo-cap="' + cOid + '"]');
    if (capInp) {
      var curV = capInp.value.trim();
      if (curV.indexOf(label) === -1) capInp.value = curV ? (curV + ', ' + label) : label;
      pendingOrderPhotoDrafts[cOid] = Object.assign({}, pendingOrderPhotoDrafts[cOid] || {}, { caption: capInp.value });
    }
    vDmgChip.classList.add('active');
    return;
  }
  var rViewBtn = e.target.closest('[data-rider-view-mode]');
  if (rViewBtn) {
    riderViewMode = rViewBtn.getAttribute('data-rider-view-mode') || 'map';
    renderRiderPortal();
    return;
  }
  if (e.target.closest('[data-rider-close-pin-popup]')) {
    riderSelectedOrderId = null;
    updateRiderFullMapMarkers(false);
    renderRiderMapBottomOverlay();
    return;
  }
  var rTripModeBtn = e.target.closest('[data-rider-toggle-trip-mode]');
  if (rTripModeBtn) {
    riderTripMode = rTripModeBtn.getAttribute('data-rider-toggle-trip-mode') === '1';
    if (!riderTripMode) riderTripSelectedIds = [];
    else riderSelectedOrderId = null;
    updateRiderFullMapMarkers(false);
    renderRiderMapBottomOverlay();
    return;
  }
  if (e.target.closest('[data-rider-trip-select-all]')) {
    riderTripSelectedIds = getUnpickedLiveOrdersForMap().map(function (o) { return o.orderId; });
    updateRiderFullMapMarkers(false);
    renderRiderMapBottomOverlay();
    return;
  }
  if (e.target.closest('[data-rider-trip-clear]')) {
    riderTripSelectedIds = [];
    updateRiderFullMapMarkers(false);
    renderRiderMapBottomOverlay();
    return;
  }
  var rLaunchTrip = e.target.closest('[data-rider-launch-trip]');
  if (rLaunchTrip) {
    var tp = rLaunchTrip.getAttribute('data-rider-launch-trip').split('::');
    launchRiderMultiTrip(tp[0], Number(tp[1] || 0));
    return;
  }
  var rPieceBtn = e.target.closest('[data-rider-piece-delta]');
  if (rPieceBtn) {
    var dlt = Number(rPieceBtn.getAttribute('data-rider-piece-delta') || 0);
    var pOid = rPieceBtn.getAttribute('data-order-id');
    var ord = state.orders.find(function (o) { return o && o.orderId === pOid; });
    if (ord) {
      ord.pieceCount = Math.max(1, Number(ord.pieceCount || 1) + dlt);
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderToCloud(ord);
      renderRiderFlowModalContent();
    }
    return;
  }
  var rPaidBtn = e.target.closest('[data-rider-mark-paid]');
  if (rPaidBtn) {
    var rp = rPaidBtn.getAttribute('data-rider-mark-paid').split('::');
    var pOid = rp[0], pMode = rp[1] || 'Cash';
    var ord = state.orders.find(function (o) { return o && o.orderId === pOid; });
    if (ord) {
      ord.paymentStatus = 'Paid';
      ord.paymentMode = pMode;
      ord.paidAt = new Date().toISOString();
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderToCloud(ord);
      showRoleNotification('admin', '💰 Payment Collected (' + pOid + ')', 'Rider collected ' + formatINR(ord.finalBillAmount || getOrderEstimatedAmount(ord).min) + ' via ' + pMode + '.', { orderId: pOid, eventType: 'payment_collected' });
      renderRiderFlowModalContent();
      renderRiderPortal();
      showToast('Paid (' + pMode + ') recorded!');
    }
    return;
  }
});

window.__SAKURA_STAFF_LOADED = true;
