'use strict';
/* Sakura Dry Cleaners — Vendor / Employee Portal (./js/vendor.js v22) */
var vendorProblemOpenMap = {};
var VENDOR_READY_PENDING_KEY = 'sakura_vendor_ready_pending_v1';
var VENDOR_READY_DELAY_MS = 30000;

function getVendorReadyPendingMap() {
  return readJSON(VENDOR_READY_PENDING_KEY, {});
}

function saveVendorReadyPendingMap(m) {
  writeJSON(VENDOR_READY_PENDING_KEY, m || {});
}

function finalizeVendorOrderReady(oid) {
  var ord = state.orders.find(function (o) { return o && o.orderId === oid; });
  if (!ord || ord.status === 'Delivered' || ord.status === 'Cancelled') return;
  if (!ord.vendorReceived) return;
  ord.status = 'Ready for Delivery';
  ord.vendorReadyAt = new Date().toISOString();
  ord.outForDelivery = false;
  writeJSON(KEYS.ORDERS, state.orders);
  pushOrderToCloud(ord);
  var vName = typeof getVendorDisplayName === 'function' ? getVendorDisplayName(ord.assignedEmployeeId, ord.assignedVendorName) : (ord.assignedEmployeeId || 'Vendor');
  showRoleNotification('admin', '✅ Vendor Work Done (' + oid + ')', vName + ' marked order ' + oid + ' as Ready for Delivery.', { orderId: oid, eventType: 'emp_done' });
  showRoleNotification('rider', '✅ Ready at ' + vName + ' (' + oid + ')', vName + ' finished order ' + oid + '. Tap to pick up cleaned garments.', { orderId: oid, eventType: 'emp_done' });
  showRoleNotification('customer', '✨ Order Ready (' + oid + ')', 'Your garments for order ' + oid + ' are cleaned & ready!', { orderId: oid, targetPhone: ord.customerPhone, eventType: 'status_changed' });
}

function tickVendorReadyTimers() {
  var m = getVendorReadyPendingMap();
  var keys = Object.keys(m || {});
  if (!keys.length) return;
  var now = Date.now();
  var finalizedAny = false;
  var changed = false;

  for (var i = 0; i < keys.length; i++) {
    var oid = keys[i];
    var targetTs = Number(m[oid] || 0);
    if (!targetTs) { delete m[oid]; changed = true; continue; }
    if (now >= targetTs) {
      delete m[oid];
      changed = true;
      finalizeVendorOrderReady(oid);
      finalizedAny = true;
    }
  }
  if (changed) saveVendorReadyPendingMap(m);
  if (finalizedAny) {
    if (state.staffRole === 'employee') {
      renderEmployeePortal();
      showToast(tEmp('emp_toast_done'));
    }
    return;
  }

  if (state.staffRole !== 'employee') return;
  var nodes = document.querySelectorAll('[data-vendor-ready-sec]');
  for (var n = 0; n < nodes.length; n++) {
    var kOid = nodes[n].getAttribute('data-vendor-ready-sec');
    var ts = Number(m[kOid] || 0);
    if (!ts) { renderEmployeePortal(); return; }
    var left = Math.max(1, Math.ceil((ts - now) / 1000));
    nodes[n].textContent = left + 's';
  }
}

setInterval(tickVendorReadyTimers, 1000);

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
  if (ord.status === 'Delivered') return true;
  // Only mark completed for vendor after vendor actually received/worked on it AND it returned to shop
  return !!(ord.shopReturnConfirmed && (ord.vendorReceived || ord.vendorReadyAt));
}

function getVendorCompletionIso(ord) {
  return (ord && (ord.shopReturnConfirmedAt || ord.deliveredAt || ord.vendorReadyAt)) || '';
}

function renderEmployeePortal() {
  var body = document.getElementById('staff-portal-body');
  if (!body) return;
  syncEmployeeBottomNavUI();
  var empFilter = (state.empQueueFilter === 'done' || state.empQueueFilter === 'history') ? 'done' : 'pending';

  var myVendorId = String(state.staffMemberId || '').trim().toUpperCase();
  var firstVendorList = typeof getConfiguredVendorsList === 'function' ? getConfiguredVendorsList() : [];
  var isPrimaryVendor = !myVendorId || (firstVendorList.length > 0 && String(firstVendorList[0].id || '').toUpperCase() === myVendorId);

  var vendorOrders = (state.orders || []).filter(function (o) {
    if (!o || o.status === 'Cancelled') return false;
    var isVendorStage = !!(o.handoverConfirmed || o.vendorReceived || o.status === 'In Processing' || o.status === 'Ready for Delivery' || o.status === 'Delivered');
    if (!isVendorStage) return false;
    var ordVId = String(o.assignedEmployeeId || '').trim().toUpperCase();
    if (myVendorId) {
      if (ordVId) return ordVId === myVendorId;
      return isPrimaryVendor;
    }
    return true;
  });

  var pendingOrders = vendorOrders.filter(function (o) { return !isOrderCompletedForVendor(o); });
  var historyOrders = vendorOrders.filter(function (o) {
    return isOrderCompletedForVendor(o) && isWithinRolling15Days(getVendorCompletionIso(o));
  });

  var visibleList = empFilter === 'done' ? historyOrders : pendingOrders;

  var myVNameBanner = state.staffMemberName
    ? '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 11px;border-radius:10px;background:var(--royal-soft);border:1px solid var(--royal-border);margin-bottom:9px;font-size:12px;font-weight:800;color:var(--royal-deep);">' +
        '<span>🏭 ' + esc(state.staffMemberName) + '</span>' +
        '<span style="font-size:10.5px;color:var(--green);">🔒 Private ID</span>' +
      '</div>'
    : '';
  var headerBar = myVNameBanner +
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
      var readyPendMap = getVendorReadyPendingMap();
      var readyPendUntil = Number(readyPendMap[ord.orderId] || 0);
      var isReadyPending = !isCompletedV && readyPendUntil > Date.now();
      var readyLeftSec = isReadyPending ? Math.max(1, Math.ceil((readyPendUntil - Date.now()) / 1000)) : 0;
      var isReadyV = !isReadyPending && (ord.status === 'Ready for Delivery' || !!ord.vendorReadyAt);
      var isWorking = (ord.status === 'In Processing') && !isReadyPending;
      var isRecv = !!ord.vendorReceived;
      var pcs = getOrderTotalPiecesCount(ord);
      var vLabel = (ord.assignedEmployeeId || ord.assignedVendorName)
        ? (typeof getVendorDisplayName === 'function' ? getVendorDisplayName(ord.assignedEmployeeId, ord.assignedVendorName) : (ord.assignedVendorName || ord.assignedEmployeeId))
        : '';

      var vendorStartIso = ord.vendorReceivedAt || ord.handoverAt || '';
      var expressBadge = (ord.deliveryType === 'Express' && vendorStartIso && !isCompletedV)
        ? renderStaffDeliveryBadge('Express', vendorStartIso, 18)
        : (ord.deliveryType === 'Express'
            ? '<span class="express-gold-alert">EXPRESS • 18H</span>'
            : '<span class="royal-badge">' + esc(ord.deliveryType || 'Standard') + '</span>');

      var arrivedTag = isCompletedV
        ? '<span style="font-size:10.5px;font-weight:800;color:var(--green);background:rgba(22,163,74,0.12);border:1px solid rgba(22,163,74,0.35);padding:1px 7px;border-radius:999px;">' + esc(tEmp('emp_done_badge')) + '</span>'
        : (isRecv
            ? '<span style="font-size:10.5px;font-weight:800;color:var(--green);background:rgba(22,163,74,0.12);border:1px solid rgba(22,163,74,0.35);padding:1px 7px;border-radius:999px;">' + esc(tEmp('emp_reached')) + '</span>'
            : '<button type="button" data-vendor-confirm-recv="' + esc(ord.orderId) + '" style="font-size:10.5px;font-weight:800;color:#B45309;background:#FEF3C7;border:1px solid #F59E0B;padding:2px 8px;border-radius:999px;cursor:pointer;">' + esc(tEmp('emp_waiting_recv')) + '</button>');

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

      var readyDelayBoxHtml = isReadyPending
        ? '<div class="vendor-ready-delay-box">' +
            '<div style="font-size:12.5px;font-weight:900;color:#92400E;">⏳ ' + esc(tEmp('emp_ready_delay_msg')) + ' <strong data-vendor-ready-sec="' + esc(ord.orderId) + '">' + readyLeftSec + 's</strong></div>' +
            '<div style="font-size:11px;color:#78350F;font-weight:700;">' + esc(tEmp('emp_ready_delay_sub')) + '</div>' +
            '<button type="button" class="btn btn-outline btn-sm btn-block" style="background:#FFFFFF;border-color:#D97706;color:#92400E;font-weight:900;" data-emp-work-state="In Processing" data-order-id="' + esc(ord.orderId) + '">↩️ ' + esc(tEmp('emp_revert_working_btn')) + '</button>' +
          '</div>'
        : '';

      var workButtonsHtml = !isCompletedV
        ? (isRecv
            ? readyDelayBoxHtml +
              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">' +
                '<button type="button" class="btn ' + (isWorking ? 'btn-primary' : 'btn-outline') + ' btn-sm" style="padding:10px 8px;font-size:13px;" data-emp-work-state="In Processing" data-order-id="' + esc(ord.orderId) + '">' + esc(tEmp('emp_working')) + '</button>' +
                '<button type="button" class="btn ' + ((isReadyV || isReadyPending) ? 'btn-primary' : 'btn-royal') + ' btn-sm" style="padding:10px 8px;font-size:13px;" data-emp-work-state="Ready for Delivery" data-order-id="' + esc(ord.orderId) + '">' + esc(isReadyPending ? ('⏳ ' + readyLeftSec + 's...') : tEmp('emp_done_btn')) + '</button>' +
              '</div>'
            : '<div style="font-size:11.5px;font-weight:800;color:#B45309;margin-bottom:8px;">' + esc(tEmp('emp_need_recv_first')) + '</div>')
        : '<div style="font-size:12px;font-weight:800;color:var(--green);margin-top:4px;">' + esc(tEmp('emp_status_completed')) + (getVendorCompletionIso(ord) ? (' • ' + esc(new Date(getVendorCompletionIso(ord)).toLocaleDateString('en-IN'))) : '') + '</div>';

      return (
        '<div class="card card-royal" style="padding:13px;">' +
          '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
                '<strong style="font-size:14.5px;">' + esc(ord.orderId) + '</strong>' +
                arrivedTag +
                (vLabel ? '<span class="royal-badge" style="font-size:10px;padding:1px 7px;">🏭 ' + esc(vLabel) + '</span>' : '') +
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

document.addEventListener('click', function (e) {
  var eNavBtn = e.target.closest('[data-emp-nav]');
  if (eNavBtn && state.staffRole === 'employee') {
    state.empQueueFilter = eNavBtn.getAttribute('data-emp-nav') || 'pending';
    closeStaffAccountView();
    renderEmployeePortal();
    scrollAppToTop();
    return;
  }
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
    var ord = state.orders.find(function (o) { return o && o.orderId === oid; });
    if (!ord) return;
    if (!ord.vendorReceived) {
      showToast(tEmp('emp_need_recv_first'));
      return;
    }

    var pendMap = getVendorReadyPendingMap();
    var isPendingReady = Number(pendMap[oid] || 0) > Date.now();
    var isAlreadyReady = (ord.status === 'Ready for Delivery' || !!ord.vendorReadyAt);

    // Clicking READY -> Start 30-second grace delay (ZERO notifications sent during 30s!)
    if (nextSt === 'Ready for Delivery') {
      if (isAlreadyReady) {
        showToast(tEmp('emp_toast_done'));
        return;
      }
      if (isPendingReady) {
        showToast(tEmp('emp_ready_delay_toast'));
        return;
      }
      pendMap[oid] = Date.now() + VENDOR_READY_DELAY_MS;
      saveVendorReadyPendingMap(pendMap);
      renderEmployeePortal();
      showToast(tEmp('emp_ready_delay_toast'));
      return;
    }

    // Clicking WORKING -> If reverting from Ready OR Pending Ready, ALWAYS show Verification Popup!
    if (nextSt === 'In Processing') {
      if (isPendingReady || isAlreadyReady) {
        openRiderStepConfirmModal({
          title: tEmp('emp_revert_confirm_title'),
          desc: tEmp('emp_revert_confirm_desc').replace('{ORDER}', '<strong>' + esc(oid) + '</strong>'),
          okLabel: tEmp('emp_revert_confirm_ok'),
          onConfirm: function () {
            var pm = getVendorReadyPendingMap();
            var wasOnlyPending = Number(pm[oid] || 0) > Date.now() && !ord.vendorReadyAt && ord.status !== 'Ready for Delivery';
            delete pm[oid];
            saveVendorReadyPendingMap(pm);

            ord.status = 'In Processing';
            ord.vendorReadyAt = '';
            ord.shopReturnConfirmed = false;
            ord.shopReturnConfirmedAt = '';
            ord.outForDelivery = false;
            writeJSON(KEYS.ORDERS, state.orders);
            pushOrderToCloud(ord);

            if (!wasOnlyPending) {
              var vNm = typeof getVendorDisplayName === 'function' ? getVendorDisplayName(ord.assignedEmployeeId, ord.assignedVendorName) : 'Vendor';
              showRoleNotification('admin', '↩️ Reverted to In Processing (' + oid + ')', vNm + ' moved order ' + oid + ' back to In Processing.', { orderId: oid, eventType: 'emp_working' });
              showRoleNotification('customer', '🧼 Order In Processing (' + oid + ')', 'Your order ' + oid + ' is currently in processing at Sakura.', { orderId: oid, targetPhone: ord.customerPhone, eventType: 'status_changed' });
            }
            renderEmployeePortal();
            showToast(oid + ' • ' + tEmp('emp_toast_reverted'));
          }
        });
        return;
      }

      // Already In Processing (normal working click)
      ord.status = 'In Processing';
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderToCloud(ord);
      showRoleNotification('admin', '🧼 Vendor Working (' + oid + ')', 'Vendor marked order ' + oid + ' as In Processing.', { orderId: oid, eventType: 'emp_working' });
      renderEmployeePortal();
      showToast(oid + ' • ' + tEmp('emp_toast_working'));
      return;
    }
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
    // If shop return was accidentally triggered before vendor ever received/finished the order, keep it in Pending Work
    if (ord.shopReturnConfirmed && !ord.vendorReadyAt && ord.status !== 'Delivered') {
      ord.shopReturnConfirmed = false;
      ord.shopReturnConfirmedAt = '';
    }
    if (ord.status === 'Picked Up' || ord.status === 'Pickup Requested' || (ord.status === 'Ready for Delivery' && !ord.vendorReadyAt)) {
      ord.status = 'In Processing';
    }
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
});

window.__SAKURA_VENDOR_LOADED = true;
