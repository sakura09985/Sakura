'use strict';
/* Sakura Dry Cleaners — Admin Portal Module (./js/admin.js v22) */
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
  var ordCntEl = document.getElementById('admin-top-orders-cnt');
  var expCntEl = document.getElementById('admin-top-express-cnt');
  if (ordCntEl || expCntEl) {
    var activeOrds = (state.orders || []).filter(function (o) {
      return o && o.status !== 'Delivered' && o.status !== 'Cancelled';
    });
    var activeExp = activeOrds.filter(function (o) { return o.deliveryType === 'Express'; });
    if (ordCntEl) ordCntEl.textContent = String(activeOrds.length);
    if (expCntEl) expCntEl.textContent = String(activeExp.length);
  }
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

/* getOrderEstimatedAmount(ord) is globally shared from ./js/core.js */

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
      var homeUphMode = ord.upholsteryMode || getOrderUpholsteryKind(ord.items);
      function renderAdminHomeItemRow(it) {
        return '<div style="font-size:12px;display:flex;justify-content:space-between;gap:6px;padding:2px 0;border-bottom:1px dashed var(--border);">' +
          '<span>' + esc(it.name) + ' <span style="color:var(--muted);">(' + esc(it.service) + ')</span> × ' + it.qty + '</span>' +
          '<strong>' + esc(it.confirmedUnitPrice != null ? formatINR(it.confirmedUnitPrice) : formatPriceDisplay(it.minPrice, it.maxPrice, it.unitLabel, it.discountPct)) + '</strong>' +
        '</div>';
      }
      var itemsListHtml = '';
      if (ord.items && ord.items.length) {
        if (homeUphMode === 'mixed') {
          var hSplit = splitOrderItemsByUpholstery(ord.items);
          itemsListHtml =
            '<div class="order-split-section">' +
              '<div class="order-split-head"><span style="font-size:11px;font-weight:900;">🧺 Pickup Items</span><span class="order-split-pill">' + esc(ord.status) + '</span></div>' +
              hSplit.pickupItems.map(renderAdminHomeItemRow).join('') +
            '</div>' +
            '<div class="order-split-section is-upholstery">' +
              '<div class="order-split-head"><span style="font-size:11px;font-weight:900;">🛋️ Onsite Upholstery</span><span class="order-split-pill is-upholstery">' + esc(ord.status === 'Cancelled' ? 'Cancelled' : (ord.status === 'Delivered' ? 'Completed' : 'Booking Requested')) + '</span></div>' +
              hSplit.upholsteryItems.map(renderAdminHomeItemRow).join('') +
            '</div>';
        } else {
          itemsListHtml = ord.items.map(renderAdminHomeItemRow).join('');
        }
      } else {
        itemsListHtml = '<div style="font-size:12px;color:var(--muted);">⚡ Instant Doorstep Pickup' + (ord.note ? (' • Note: ' + esc(ord.note)) : '') + '</div>';
      }

      var opsTags = [];
      if (ord.riderAppointed) opsTags.push(ord.riderArrivedAtLocation ? 'Rider Reached' : '🛵 Rider On Way');
      if (ord.handoverConfirmed) opsTags.push('🤝 Handover: ' + (ord.assignedEmployeeId || 'Staff'));
      if (Array.isArray(ord.pendingPhotos) && ord.pendingPhotos.length) opsTags.push('📷 ' + ord.pendingPhotos.length + ' Pending Photo');

      return (
        '<div class="card card-royal" style="padding:13px;">' +
          '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
                '<strong style="font-size:14px;">' + esc(ord.orderId) + '</strong>' +
                '<span class="status-pill' + (ord.status === 'Cancelled' ? ' cancelled' : '') + '">' + esc(getOrderDisplayStatus(ord)) + '</span>' +
              '</div>' +
              '<div style="font-size:13.5px;font-weight:800;margin-top:3px;">' + esc(ord.customerName) + ' • +91 ' + esc(ord.customerPhone) + '</div>' +
              '<div style="font-size:11.5px;color:var(--muted);margin-top:1px;">🕒 ' + esc(createdTxt) + ' • ' + sakuraDropPinHtml(12) + ' ' + esc(ord.addressText) + '</div>' +
              (getOrderScheduledPickupText(ord) ? '<div class="sched-order-pill" style="margin-top:5px;margin-bottom:2px;">📅 Scheduled: ' + esc(getOrderScheduledPickupText(ord)) + '</div>' : '') +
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
    '<div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-bottom:10px;">' +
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
      (function () {
        var rated = (state.orders || []).filter(function (o) { return o && o.customerFeedback && Number(o.customerFeedback.rating) > 0; });
        var sumR = 0;
        for (var ri = 0; ri < rated.length; ri++) sumR += Number(rated[ri].customerFeedback.rating || 0);
        var avgR = rated.length ? (sumR / rated.length).toFixed(1) : '—';
        return '<div style="display:flex;align-items:center;justify-content:space-between;font-size:12.5px;padding-top:4px;border-top:1px dashed var(--border);">' +
          '<span style="color:var(--muted);font-weight:700;">⭐ Customer Ratings</span>' +
          '<button type="button" class="btn btn-subtle btn-sm" style="padding:4px 10px;font-size:11.5px;color:#B45309;border-color:#F59E0B;" data-admin-nav="ratings"><strong>' + esc(avgR) + ' ★</strong> (' + rated.length + ' reviews) →</button>' +
        '</div>';
      })() +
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
            (getOrderScheduledPickupText(ord) ? '<div class="sched-order-pill">📅 Scheduled: ' + esc(getOrderScheduledPickupText(ord)) + '</div>' : '') +
            '<div style="font-size:12px;color:var(--muted);margin-bottom:6px;">' + sakuraDropPinHtml(12) + ' ' + esc(ord.addressText) + '</div>' +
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
          '<div id="admin-rider-gps-status-txt" style="font-size:12px;color:var(--royal-deep);font-weight:700;">' +
            (hasCoords
              ? ('🟢 GPS: ' + Number(rl.lat).toFixed(5) + ', ' + Number(rl.lng).toFixed(5) + ' • ' + esc(updTxt))
              : '⚪ Waiting for Rider GPS signal...') +
          '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-subtle btn-sm" data-staff-pull-cloud="1">🔄 Refresh</button>' +
      '</div>' +
      '<div id="admin-rider-live-map" class="map-picker-box" style="height:240px;"></div>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;padding-top:9px;border-top:1px solid var(--border);flex-wrap:wrap;">' +
        '<div style="font-size:12px;font-weight:800;">⏱️ Rider GPS Refresh (Safety)</div>' +
        '<div class="theme-seg">' +
          [5, 10, 15, 30].map(function (sec) {
            return '<button type="button" class="theme-seg-btn' + (getRiderGpsIntervalSec() === sec ? ' active' : '') + '" style="padding:4px 9px;font-size:11px;" data-set-rider-gps-sec="' + sec + '">' + sec + 's</button>';
          }).join('') +
        '</div>' +
      '</div>' +
    '</div>' +
    buildAdminPinnedStaffMapListHtml() +
    buildAdminRiderVerificationPanelHtml() +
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
  if (typeof applyPinnedStaffMarkersToMap === 'function') applyPinnedStaffMarkersToMap(adminEmbeddedRiderMap);
    if (typeof applyPinnedStaffMarkersToMap === 'function') applyPinnedStaffMarkersToMap(adminEmbeddedRiderMap);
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
  var stTxtEl = document.getElementById('admin-rider-gps-status-txt');
  if (stTxtEl && rl.lat != null && !isNaN(Number(rl.lat))) {
    var uT = rl.updatedAt ? new Date(rl.updatedAt).toLocaleTimeString('en-IN') : 'Live';
    stTxtEl.textContent = (rl.active ? '🟢' : '🔴') + ' GPS: ' + Number(rl.lat).toFixed(5) + ', ' + Number(rl.lng).toFixed(5) + ' • ' + uT;
  }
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

  if (page === 'ratings') {
    body.innerHTML = buildAdminRatingsPageHtml();
    return;
  }

  // page === 'controls': Clean Core Tabs (Orders & Prices, Catalog & Rates) + Hidden Power Controls opened from Account Center
  var isPowerSubView = (state.adminTab === 'branding' || state.adminTab === 'cloud' || state.adminTab === 'security' || state.adminTab === 'roster' || state.adminTab === 'archive');
  var isOrderDetailOpen = (state.adminTab === 'orders' && !!adminActiveOrderId);
  var tabs = [
    { id: 'orders', label: '📦 Orders & Prices' },
    { id: 'catalog', label: '📋 Catalog & Rates' }
  ];

  var tabBarHtml = '';
  if (isOrderDetailOpen) {
    tabBarHtml = '';
  } else if (isPowerSubView) {
    var powerTitles = {
      branding: '🏪 Shop Pin, Logo & Settings',
      cloud: '☁️ Firebase, Safe Cache & Backup',
      security: '🔐 Role PINs & Blocked Numbers',
      roster: '👥 Manage Vendors & Riders'
    };
    tabBarHtml =
      '<div class="staff-sticky-back-bar" style="justify-content:center;">' +
        '<strong style="font-size:13.5px;color:var(--black);">' + esc(powerTitles[state.adminTab] || 'Power Settings') + '</strong>' +
      '</div>';
  } else {
    tabBarHtml = '<div class="staff-tabs">' + tabs.map(function (t) {
      return '<button type="button" class="chip' + (state.adminTab === t.id ? ' active' : '') + '" data-admin-tab="' + t.id + '">' + t.label + '</button>';
    }).join('') + '</div>';
  }

  var contentHtml = '';
  if (state.adminTab === 'orders') contentHtml = buildAdminOrdersHtml();
  if (state.adminTab === 'catalog') contentHtml = buildAdminCatalogHtml();
  if (state.adminTab === 'branding') contentHtml = buildAdminBrandingHtml();
  if (state.adminTab === 'cloud') contentHtml = buildAdminCloudHtml();
  if (state.adminTab === 'security') contentHtml = buildAdminSecurityHtml();
  if (state.adminTab === 'roster') contentHtml = buildAdminRosterHtml();
  if (state.adminTab === 'archive') contentHtml = buildAdminArchiveHtml();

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
var adminActiveOrderId = null;
var pendingAdminBillDrafts = {}; // orderId -> { dataUrl, capturedAt }
var ADMIN_PENDING_ACTIONS_KEY = 'sakura_admin_pending_actions_v1';
var ADMIN_EXPRESS_REMIND_KEY = 'sakura_admin_express_reminded_v1';
var ADMIN_UNDO_WINDOW_MS = 30000;

function getAdminPendingActionsMap() {
  return readJSON(ADMIN_PENDING_ACTIONS_KEY, {});
}

function saveAdminPendingActionsMap(mapObj) {
  writeJSON(ADMIN_PENDING_ACTIONS_KEY, mapObj || {});
}

function getAdminPendingActionForOrder(orderId) {
  var m = getAdminPendingActionsMap();
  var entry = m && m[orderId];
  if (!entry || !entry.executeAt) return null;
  return entry;
}

function openAdminOrderFullPage(orderId) {
  adminActiveOrderId = orderId || null;
  state.adminPage = 'controls';
  state.adminTab = 'orders';
  closeStaffAccountView();
  renderAdminPortal();
  scrollAppToTop();
  if (orderId) {
    var ord = state.orders.find(function (o) { return o && o.orderId === orderId; });
    if (ord && ord.hasBillPhoto && (!ord.billPhotoDataUrl || String(ord.billPhotoLoadedSentAt || '') !== String(ord.billPhotoSentAt || ''))) {
      orderPhotosFetchedMap[orderId] = 0;
      fetchOrderPhotosFromCloud(orderId, function (ok) {
        if (ok && state.staffRole === 'admin' && adminActiveOrderId === orderId) renderAdminPortal();
      });
    }
  }
}

function buildAdminPendingUndoBannerHtml(orderId) {
  var pa = getAdminPendingActionForOrder(orderId);
  if (!pa) return '';
  var leftSec = Math.max(1, Math.ceil((Number(pa.executeAt) - Date.now()) / 1000));
  var isDel = pa.type === 'delete';
  return (
    '<div class="admin-undo-banner" data-stop-card-open="1">' +
      '<div style="font-size:12.5px;font-weight:900;color:var(--red);">' +
        (isDel ? '🗑️ Deleting order in ' : '✕ Canceling order in ') +
        '<span data-admin-undo-sec="' + esc(orderId) + '">' + leftSec + 's</span>' +
      '</div>' +
      '<button type="button" class="btn btn-royal btn-sm" style="padding:6px 13px;font-size:12px;white-space:nowrap;" data-admin-undo-action="' + esc(orderId) + '">↩️ Undo ' + (isDel ? 'Delete' : 'Cancel') + '</button>' +
    '</div>'
  );
}

function buildAdminOrderFullPageHtml(ord) {
  var statuses = ['Pickup Requested', 'Picked Up', 'In Processing', 'Ready for Delivery', 'Delivered', 'Cancelled'];
  var isUnlocked = !!(state.adminUnlockedOrders && state.adminUnlockedOrders[ord.orderId]);
  var opts = statuses.map(function (st) {
    return '<option value="' + esc(st) + '"' + (ord.status === st ? ' selected' : '') + '>' + esc(st) + '</option>';
  }).join('');

  var allItemOptions = state.catalog.map(function (cat) {
    return (cat.items || []).map(function (it) {
      return '<option value="' + esc(it.id) + '">' + esc(cat.name + ' — ' + it.name + ' (' + formatPriceDisplay(it.minPrice, it.maxPrice, it.unitLabel, getCustomerEffectiveDiscountPct(it)) + ')') + '</option>';
    }).join('');
  }).join('');

  var delFee = Number(ord.deliveryFee || 0);
  var pcs = getOrderTotalPiecesCount(ord);
  var cleanPh = String(ord.customerPhone || '').replace(/\D/g, '');
  var waPh = cleanPh.length === 10 ? ('91' + cleanPh) : cleanPh;
  var mapPinHref = ord.mapsUrl || (ord.lat != null && ord.lng != null ? ('https://maps.google.com/?q=' + ord.lat + ',' + ord.lng) : '');
  var createdFmt = ord.createdAt ? new Date(ord.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '';

  function renderAdminDetailItemCard(it, idx) {
    var isRange = (it.maxPrice != null && Number(it.maxPrice) > Number(it.minPrice)) || !!it.unitLabel;
    var snapPrice = formatPriceDisplay(it.minPrice, it.maxPrice, it.unitLabel, it.discountPct);
    var stepperHtml = isUnlocked
      ? '<div class="qty-stepper">' +
          '<button type="button" data-admin-ord-qty="-1" data-order-id="' + esc(ord.orderId) + '" data-item-idx="' + idx + '">−</button>' +
          '<span>' + it.qty + '</span>' +
          '<button type="button" data-admin-ord-qty="1" data-order-id="' + esc(ord.orderId) + '" data-item-idx="' + idx + '">+</button>' +
        '</div>'
      : '<span style="font-size:12.5px;font-weight:800;padding:5px 10px;border-radius:8px;background:var(--white);border:1px solid var(--border);color:var(--black);">Qty: ' + it.qty + '</span>';

    return (
      '<div style="padding:8px 10px;background:var(--pearl);border:1px solid var(--border);border-radius:10px;margin-bottom:6px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
          '<div style="min-width:0;flex:1;">' +
            '<div style="font-size:13px;font-weight:800;">' + esc(it.name) + '</div>' +
            '<div style="font-size:11px;color:var(--muted);">' + esc(it.categoryName || '') + ' • ' + esc(it.service || '') + ' • ' + esc(snapPrice) + '</div>' +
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
  }
  var detailUphMode = ord.upholsteryMode || getOrderUpholsteryKind(ord.items);
  var itemsHtml = '';
  if (Array.isArray(ord.items) && ord.items.length) {
    if (detailUphMode === 'mixed') {
      var pickCards = [], uphCards = [];
      for (var dIdx = 0; dIdx < ord.items.length; dIdx++) {
        var dIt = ord.items[dIdx];
        if (!dIt) continue;
        if (isOnsiteUpholsteryItem(dIt)) uphCards.push(renderAdminDetailItemCard(dIt, dIdx));
        else pickCards.push(renderAdminDetailItemCard(dIt, dIdx));
      }
      itemsHtml =
        '<div class="order-split-section">' +
          '<div class="order-split-head"><span style="font-size:12px;font-weight:900;">🧺 Pickup Garments</span><span class="order-split-pill">' + esc(ord.status) + '</span></div>' +
          pickCards.join('') +
        '</div>' +
        '<div class="order-split-section is-upholstery">' +
          '<div class="order-split-head"><span style="font-size:12px;font-weight:900;">🛋️ Onsite Upholstery</span><span class="order-split-pill is-upholstery">' + esc(ord.status === 'Cancelled' ? 'Cancelled' : (ord.status === 'Delivered' ? 'Completed' : 'Booking Requested')) + '</span></div>' +
          uphCards.join('') +
        '</div>';
    } else if (detailUphMode === 'upholstery_only') {
      itemsHtml =
        '<div class="order-split-section is-upholstery">' +
          '<div class="order-split-head"><span style="font-size:12px;font-weight:900;">🛋️ Onsite Home Upholstery</span><span class="order-split-pill is-upholstery">' + esc(getOrderDisplayStatus(ord)) + '</span></div>' +
          ord.items.map(renderAdminDetailItemCard).join('') +
        '</div>';
    } else {
      itemsHtml = ord.items.map(renderAdminDetailItemCard).join('');
    }
  }

  if (!itemsHtml) {
    itemsHtml = '<div style="font-size:12.5px;font-weight:800;color:var(--royal-deep);padding:8px 10px;border-radius:9px;background:var(--pearl);border:1px solid var(--border);margin-bottom:6px;">👕 Instant Pickup' + (pcs > 0 ? (' • Rider Count: ' + pcs + ' piece(s)') : ' • Items itemized at shop') + '</div>';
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
        (isUnlocked ? '🔓 Edit Mode ON: +/- &amp; Add unlocked' : '🔒 Items locked against accidental edits') +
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
    else if (sla.bucket === 'late' || sla.bucket === 'late_active') slaPill = '<span style="font-size:10.5px;font-weight:800;color:var(--red);background:var(--danger-soft);border:1px solid var(--danger-border);padding:2px 7px;border-radius:999px;">❌ Vendor Late (' + hStr + ')</span>';
  }
  var canReceiveBack = (ord.handoverConfirmed || ord.vendorReceived || ord.status === 'In Processing' || ord.status === 'Ready for Delivery') && !ord.shopReturnConfirmed && ord.status !== 'Delivered' && ord.status !== 'Cancelled';
  if (canReceiveBack || ord.shopReturnConfirmed || slaPill || ord.vendorIssueNote) {
    vendorOpsHtml =
      '<div class="card" style="padding:11px 12px;display:flex;flex-direction:column;gap:6px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
          '<span style="font-size:12.5px;font-weight:800;">🏭 ' + esc(typeof getVendorDisplayName === 'function' ? getVendorDisplayName(ord.assignedEmployeeId, ord.assignedVendorName) : (ord.assignedVendorName || 'Vendor')) + ': ' + (ord.shopReturnConfirmed ? '✅ Picked Up by Rider' : (ord.vendorReceived ? '✓ Received & Working' : '⏳ Handed Over (Receipt Pending)')) + '</span>' +
          slaPill +
        '</div>' +
        (ord.vendorIssueNote ? '<div style="font-size:12px;font-weight:800;color:var(--red);">⚠️ Vendor Issue: ' + esc(ord.vendorIssueNote) + '</div>' : '') +
        (canReceiveBack ? '<button type="button" class="btn btn-royal btn-sm btn-block" data-confirm-shop-return="' + esc(ord.orderId) + '">✓ Double-Check &amp; Receive Back at Shop</button>' : '') +
      '</div>';
  }

  var draftBill = pendingAdminBillDrafts[ord.orderId] || null;
  var hasBillImg = !!(ord.billPhotoDataUrl || ord.hasBillPhoto);
  var paySt = ord.paymentStatus === 'Paid' ? 'Paid' : 'Unpaid';
  var payMode = ord.paymentMode || 'Cash';
  var sentAtTxt = ord.billPhotoSentAt
    ? new Date(ord.billPhotoSentAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })
    : '';

  var billPreviewSectionHtml = '';
  if (draftBill && draftBill.dataUrl) {
    billPreviewSectionHtml =
      '<div class="admin-bill-preview-box">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;">' +
          '<span style="font-size:12px;font-weight:900;color:#B45309;">📝 Draft HD Bill Ready (Not Sent Yet)</span>' +
          '<span style="font-size:10.5px;font-weight:700;color:var(--muted);">Tap image to zoom</span>' +
        '</div>' +
        '<img src="' + esc(draftBill.dataUrl) + '" alt="Bill Draft Preview" class="admin-bill-thumb" data-admin-preview-bill-draft="' + esc(ord.orderId) + '" />' +
        '<div style="display:grid;grid-template-columns:1.6fr 1fr;gap:8px;margin-top:8px;">' +
          '<button type="button" class="btn btn-royal btn-sm" style="padding:10px 8px;font-size:12.5px;" data-admin-send-bill-draft="' + esc(ord.orderId) + '">📤 Send Bill to Customer</button>' +
          '<button type="button" class="btn btn-danger btn-sm" style="padding:10px 8px;font-size:12.5px;" data-admin-discard-bill-draft="' + esc(ord.orderId) + '">🗑️ Delete Draft</button>' +
        '</div>' +
      '</div>';
  } else if (hasBillImg) {
    billPreviewSectionHtml =
      '<div class="admin-bill-preview-box">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;">' +
          '<span style="font-size:12px;font-weight:900;color:var(--green);">✅ Sent HD Bill' + (sentAtTxt ? (' • ' + esc(sentAtTxt)) : '') + '</span>' +
          '<button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px;font-size:11px;" data-open-bill-lightbox="' + esc(ord.orderId) + '">🔍 Full Zoom</button>' +
        '</div>' +
        (ord.billPhotoDataUrl
          ? '<img src="' + esc(ord.billPhotoDataUrl) + '" alt="Sent Bill" class="admin-bill-thumb" data-open-bill-lightbox="' + esc(ord.orderId) + '" />'
          : '<button type="button" class="btn btn-subtle btn-block btn-sm" data-open-bill-lightbox="' + esc(ord.orderId) + '">👁️ Load &amp; Preview Sent Bill Photo</button>') +
        '<div style="display:grid;grid-template-columns:1.4fr 1fr;gap:8px;margin-top:8px;">' +
          '<label class="photo-picker-btn" style="margin:0;padding:8px;font-size:12px;">🔄 Replace Bill Photo' +
            '<input type="file" accept="image/*" style="display:none;" data-admin-bill-photo-file="' + esc(ord.orderId) + '" />' +
          '</label>' +
          '<button type="button" class="btn btn-subtle btn-sm" style="color:var(--red);border-color:var(--danger-border);" data-admin-delete-sent-bill="' + esc(ord.orderId) + '">🗑️ Delete Bill</button>' +
        '</div>' +
      '</div>';
  } else {
    billPreviewSectionHtml =
      '<label class="photo-picker-btn" style="margin:0;padding:10px;font-size:12.5px;">📷 Select / Capture HD Bill Photo (Preview Before Sending)' +
        '<input type="file" accept="image/*" style="display:none;" data-admin-bill-photo-file="' + esc(ord.orderId) + '" />' +
      '</label>';
  }

  var billPanelHtml =
    '<div class="card card-royal" style="padding:12px;">' +
      '<div style="font-size:13.5px;font-weight:900;color:var(--royal-deep);margin-bottom:8px;">🧾 Customer Bill &amp; Payment</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr auto;gap:6px;margin-bottom:9px;">' +
        '<input type="number" class="form-input" style="padding:7px 9px;font-size:13px;" placeholder="Final Bill ₹" value="' + (ord.finalBillAmount != null ? esc(ord.finalBillAmount) : '') + '" data-admin-bill-amt="' + esc(ord.orderId) + '" />' +
        '<select class="form-select" style="padding:7px 9px;font-size:12.5px;" data-admin-pay-state="' + esc(ord.orderId) + '">' +
          '<option value="Unpaid"' + (paySt === 'Unpaid' ? ' selected' : '') + '>⏳ Unpaid</option>' +
          '<option value="Paid::Cash"' + (paySt === 'Paid' && payMode === 'Cash' ? ' selected' : '') + '>✅ Paid (Cash)</option>' +
          '<option value="Paid::UPI"' + (paySt === 'Paid' && payMode === 'UPI' ? ' selected' : '') + '>✅ Paid (UPI)</option>' +
        '</select>' +
        '<button type="button" class="btn btn-primary btn-sm" style="padding:7px 11px;font-size:12px;" data-admin-save-billing="' + esc(ord.orderId) + '">Save</button>' +
      '</div>' +
      (paySt === 'Unpaid' && ord.finalBillAmount != null && Number(ord.finalBillAmount) > 0 && cleanPh
        ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:9px;">' +
            '<a href="' + esc(buildPendingBillWaUrl(ord.customerPhone, ord.finalBillAmount)) + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm" style="padding:7px 8px;font-size:11.5px;text-align:center;text-decoration:none;">💬 1-Click WA (' + esc(formatINR(ord.finalBillAmount)) + ')</a>' +
            '<a href="' + esc(buildPendingBillSmsUrl(ord.customerPhone, ord.finalBillAmount)) + '" class="btn btn-outline btn-sm" style="padding:7px 8px;font-size:11.5px;text-align:center;text-decoration:none;">📩 1-Click SMS</a>' +
          '</div>'
        : '') +
      billPreviewSectionHtml +
    '</div>';

  var tot = computeCartTotals(ord.items || [], ord.deliveryType, delFee);
  var totalDisplay = (ord.finalBillAmount != null && Number(ord.finalBillAmount) > 0)
    ? (formatINR(ord.finalBillAmount) + ' (Final Bill)')
    : ((ord.items && ord.items.length)
        ? (tot.hasRange ? (formatINR(tot.totalMin) + ' – ' + formatINR(tot.totalMax) + ' (Est.)') : formatINR(tot.totalMin))
        : ('Delivery: ' + (delFee === 0 ? 'Free' : '₹' + delFee)));

  var pendingUndoHtml = buildAdminPendingUndoBannerHtml(ord.orderId);
  var dangerBtnsHtml = pendingUndoHtml
    ? pendingUndoHtml
    : '<div style="display:grid;grid-template-columns:' + (ord.status !== 'Cancelled' && ord.status !== 'Delivered' ? '1fr 1fr' : '1fr') + ';gap:8px;margin-top:8px;">' +
        (ord.status !== 'Cancelled' && ord.status !== 'Delivered'
          ? '<button type="button" class="btn btn-danger btn-sm" style="padding:10px;" data-admin-cancel-order="' + esc(ord.orderId) + '">✕ Cancel Order</button>'
          : '') +
        '<button type="button" class="btn btn-subtle btn-sm" style="padding:10px;color:var(--red);border-color:var(--danger-border);" data-admin-delete-order="' + esc(ord.orderId) + '">🗑️ Delete Order</button>' +
      '</div>';

  return (
    '<div style="display:flex;flex-direction:column;gap:10px;">' +
      '<div class="admin-ord-detail-head">' +
        '<div style="min-width:0;">' +
          '<div style="font-size:15px;font-weight:900;">' + esc(ord.orderId) + '</div>' +
          '<div style="font-size:11px;color:#93C5FD;font-weight:700;">' + esc(ord.customerName || 'Customer') + '</div>' +
        '</div>' +
        '<span class="royal-badge" style="background:rgba(59,130,246,0.22);color:#BFDBFE;border-color:#3B82F6;">' + esc(ord.status) + '</span>' +
      '</div>' +

      '<div class="card" style="padding:13px;">' +
        '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:5px;">' +
          '<div style="min-width:0;flex:1;">' +
            '<div style="font-size:16px;font-weight:900;color:var(--black);">' + esc(ord.customerName || 'Customer') + (isPhoneBlocked(ord.customerPhone) ? ' <span style="font-size:11px;color:var(--red);">[BLOCKED]</span>' : '') + '</div>' +
            '<div style="font-size:12px;color:var(--muted);margin-top:2px;">📞 +91 ' + esc(cleanPh) + (createdFmt ? (' • ' + esc(createdFmt)) : '') + '</div>' +
          '</div>' +
          renderStaffDeliveryBadge(ord.deliveryType, ord.createdAt, 24) +
        '</div>' +
        renderFirstOrderBadgeHtml(ord, false) +
        (getOrderScheduledPickupText(ord) ? '<div class="sched-order-pill" style="margin-top:4px;">📅 Scheduled Pickup: ' + esc(getOrderScheduledPickupText(ord)) + '</div>' : '') +
        '<div style="font-size:12.5px;color:var(--text-secondary);margin:4px 0;">' + sakuraDropPinHtml(12) + ' ' + esc(ord.addressLabel ? (ord.addressLabel + ': ') : '') + esc(ord.addressText || '') + '</div>' +
        '<div style="font-size:12px;color:var(--royal-deep);font-weight:800;margin-bottom:8px;">🚚 ' + (ord.distanceKm != null ? (Number(ord.distanceKm).toFixed(2) + ' km • ') : '') + (delFee === 0 ? 'Free Delivery' : '₹' + delFee + ' Delivery') + '</div>' +
        (ord.note ? '<div style="font-size:12px;color:#B45309;font-weight:700;padding:6px 9px;border-radius:8px;background:#FFFBEB;border:1px solid #FDE68A;margin-bottom:8px;">📝 Note: ' + esc(ord.note) + '</div>' : '') +
        '<div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:6px;">' +
          '<a href="tel:+91' + esc(cleanPh) + '" class="btn btn-primary btn-sm" style="padding:7px 4px;font-size:11.5px;text-align:center;">📞 Call</a>' +
          '<a href="https://wa.me/' + esc(waPh) + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm" style="padding:7px 4px;font-size:11.5px;text-align:center;">💬 WA</a>' +
          (mapPinHref ? '<a href="' + esc(mapPinHref) + '" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="padding:7px 4px;font-size:11.5px;text-align:center;">🗺️ Map</a>' : '<span class="btn btn-subtle btn-sm" style="padding:7px 4px;font-size:11px;opacity:0.5;">No Pin</span>') +
          '<button type="button" class="btn ' + (isPhoneBlocked(ord.customerPhone) ? 'btn-outline' : 'btn-subtle') + ' btn-sm" style="padding:7px 4px;font-size:11px;' + (isPhoneBlocked(ord.customerPhone) ? '' : 'color:var(--red);border-color:var(--danger-border);') + '" data-admin-toggle-block-phone="' + esc(ord.customerPhone) + '">' + (isPhoneBlocked(ord.customerPhone) ? '✓ Unblk' : '🚫 Block') + '</button>' +
        '</div>' +
      '</div>' +

      '<div class="card" style="padding:12px;">' +
        '<div style="font-size:13.5px;font-weight:900;margin-bottom:8px;">🧺 Garments &amp; Rate Breakdown</div>' +
        itemsHtml +
        editToggleRow +
        addItemBarHtml +
      '</div>' +

      vendorOpsHtml +
      billPanelHtml +

      '<div class="card" style="padding:12px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
          '<div style="font-size:14px;">Total: <strong>' + totalDisplay + '</strong></div>' +
          '<select class="form-select" style="width:auto;padding:8px 11px;font-size:12.5px;font-weight:800;" data-staff-status="' + esc(ord.orderId) + '">' + opts + '</select>' +
        '</div>' +
        buildAdminPhotoSectionHtml(ord) +
        dangerBtnsHtml +
      '</div>' +
    '</div>'
  );
}

function buildAdminOrdersHtml() {
  if (!state.orders.length) {
    adminActiveOrderId = null;
    return '<div class="card" style="text-align:center;padding:28px;">No orders recorded yet.</div>';
  }

  if (adminActiveOrderId) {
    var activeOrd = state.orders.find(function (o) { return o && o.orderId === adminActiveOrderId; });
    if (activeOrd) {
      return buildAdminOrderFullPageHtml(activeOrd);
    }
    adminActiveOrderId = null;
  }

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
        '<input type="search" id="admin-orders-search-input" class="form-input" style="padding:8px 11px;font-size:13px;" placeholder="🔍 Search Name, Phone, or Order ID..." value="' + esc(adminOrderSearchQuery) + '" />' +
        (adminOrderSearchQuery ? '<button type="button" id="admin-orders-search-clear" class="btn btn-subtle btn-sm">✕</button>' : '') +
      '</div>' +
      '<div style="display:flex;gap:5px;overflow-x:auto;padding-bottom:2px;">' +
        ['ALL', 'Pickup Requested', 'Picked Up', 'In Processing', 'Ready for Delivery', 'Delivered', 'Cancelled'].map(function (sf) {
          var lbl = sf === 'ALL' ? ('All (' + state.orders.length + ')') : sf;
          return '<button type="button" class="chip' + (adminOrderStatusFilter === sf ? ' active' : '') + '" style="padding:4px 9px;font-size:11px;white-space:nowrap;" data-admin-ord-filter="' + esc(sf) + '">' + esc(lbl) + '</button>';
        }).join('') +
      '</div>' +
    '</div>';

  var pendingPhotoOrders = state.orders.filter(function (o) {
    return o && ((Array.isArray(o.pendingPhotos) && o.pendingPhotos.length > 0) || Number(o.pendingPhotoCount || 0) > 0);
  });
  var pendingPhotoAlertBar = pendingPhotoOrders.length > 0
    ? '<div class="card" style="padding:9px 12px;background:#FFFBEB;border:1.5px solid #F59E0B;color:#B45309;font-size:12px;font-weight:800;">📷 ' + pendingPhotoOrders.length + ' order(s) have pending garment photos — tap the order to review.</div>'
    : '';

  var adminOldCount = state.orders.filter(function (o) {
    return o && (o.status === 'Cancelled' || o.status === 'Delivered');
  }).length;
  var adminBulkBar = adminOldCount > 0
    ? '<div class="card" style="padding:9px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
        '<span style="font-size:12px;font-weight:700;color:var(--muted);">Old / Canceled: ' + adminOldCount + '</span>' +
        '<button type="button" class="btn btn-subtle btn-sm" style="padding:5px 10px;font-size:11.5px;color:var(--red);border-color:var(--danger-border);" data-admin-delete-old-orders="1">🗑️ Clear Old (' + adminOldCount + ')</button>' +
      '</div>'
    : '';

  var cardsHtml = filteredOrders.length
    ? filteredOrders.map(function (ord) {
      var delFee = Number(ord.deliveryFee || 0);
      var pcs = getOrderTotalPiecesCount(ord);
      var tot = computeCartTotals(ord.items || [], ord.deliveryType, delFee);
      var amtStr = (ord.finalBillAmount != null && Number(ord.finalBillAmount) > 0)
        ? formatINR(ord.finalBillAmount)
        : ((ord.items && ord.items.length) ? formatINR(tot.totalMin) : (delFee === 0 ? 'Instant' : ('₹' + delFee)));
      var hasBill = !!(ord.billPhotoDataUrl || ord.hasBillPhoto);
      var hasDraft = !!(pendingAdminBillDrafts[ord.orderId] && pendingAdminBillDrafts[ord.orderId].dataUrl);
      var pendPhCnt = (Array.isArray(ord.pendingPhotos) && ord.pendingPhotos.length) || Number(ord.pendingPhotoCount || 0);
      var isPaid = ord.paymentStatus === 'Paid';
      var pendingActionHtml = buildAdminPendingUndoBannerHtml(ord.orderId);
      var dtShort = ord.createdAt ? new Date(ord.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';

      return (
        '<div id="admin-ord-card-' + esc(ord.orderId) + '" class="admin-ord-compact-card' + (ord.deliveryType === 'Express' ? ' is-express' : '') + (pendingActionHtml ? ' is-pending-danger' : '') + '" data-admin-open-order-detail="' + esc(ord.orderId) + '">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;">' +
            '<div style="display:flex;align-items:center;gap:6px;min-width:0;flex:1;">' +
              '<strong style="font-size:13.5px;white-space:nowrap;">' + esc(ord.orderId) + '</strong>' +
              '<span style="font-size:13.5px;font-weight:800;color:var(--black);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(ord.customerName || 'Customer') + '</span>' +
            '</div>' +
            '<span class="status-pill' + (ord.status === 'Cancelled' ? ' cancelled' : '') + '" style="flex-shrink:0;">' + esc(getOrderDisplayStatus(ord)) + '</span>' +
          '</div>' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--muted);margin-bottom:6px;flex-wrap:wrap;">' +
            '<span>📞 ' + esc(ord.customerPhone) + (pcs > 0 ? (' • ' + pcs + ' pcs') : '') + (dtShort ? (' • ' + esc(dtShort)) : '') + '</span>' +
            '<strong style="font-size:13px;color:var(--black);">' + esc(amtStr) + (isPaid ? ' ✅' : '') + '</strong>' +
          '</div>' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
            '<div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">' +
              renderStaffDeliveryBadge(ord.deliveryType, ord.createdAt, 24) +
              (getOrderScheduledPickupText(ord) ? '<span style="font-size:10.5px;font-weight:800;color:#1D4ED8;background:rgba(37,99,235,0.12);border:1px solid rgba(37,99,235,0.4);padding:2px 7px;border-radius:999px;">📅 ' + esc(getOrderScheduledPickupText(ord)) + '</span>' : '') +
              (hasDraft ? '<span style="font-size:10.5px;font-weight:800;color:#B45309;background:#FEF3C7;border:1px solid #F59E0B;padding:2px 7px;border-radius:999px;">📝 Bill Draft</span>' : (hasBill ? '<span style="font-size:10.5px;font-weight:800;color:var(--green);background:rgba(22,163,74,0.12);border:1px solid rgba(22,163,74,0.35);padding:2px 7px;border-radius:999px;">🧾 Bill Sent</span>' : '')) +
              (pendPhCnt > 0 ? '<span style="font-size:10.5px;font-weight:800;color:#B45309;background:#FEF3C7;border:1px solid #F59E0B;padding:2px 7px;border-radius:999px;">📷 ' + pendPhCnt + ' Photo</span>' : '') +
            '</div>' +
            '<span style="font-size:11.5px;font-weight:900;color:var(--royal-deep);">Open Bill &amp; Details →</span>' +
          '</div>' +
          pendingActionHtml +
        '</div>'
      );
    }).join('')
    : '<div class="card" style="text-align:center;padding:24px;color:var(--muted);font-weight:700;">No orders match your search/filter.</div>';

  // Customer-wise Grouped Pending Dues (Unpaid Final Bills) with 1-Click WA & SMS Reminders
  var pendingByCust = {};
  var pendingTotalAll = 0;
  var pendingBillTotalCnt = 0;
  for (var pu = 0; pu < state.orders.length; pu++) {
    var po = state.orders[pu];
    if (!po || po.status === 'Cancelled' || po.paymentStatus === 'Paid') continue;
    var pAmt = (po.finalBillAmount != null && Number(po.finalBillAmount) > 0) ? Number(po.finalBillAmount) : 0;
    if (!(pAmt > 0)) continue;
    var normP = normalizeIndianPhone10(po.customerPhone || '') || String(po.customerPhone || 'unknown');
    if (!pendingByCust[normP]) {
      pendingByCust[normP] = {
        phone: po.customerPhone || normP,
        name: po.customerName || 'Customer',
        total: 0,
        orders: []
      };
    }
    pendingByCust[normP].total += pAmt;
    pendingByCust[normP].orders.push({ orderId: po.orderId, amt: pAmt });
    pendingTotalAll += pAmt;
    pendingBillTotalCnt++;
  }
  var pendingCustList = Object.keys(pendingByCust).map(function (k) { return pendingByCust[k]; })
    .sort(function (a, b) { return b.total - a.total; });
  var pendingDuesCardHtml = '';
  if (pendingCustList.length > 0) {
    var dueRowsHtml = pendingCustList.map(function (entry) {
      var oSummary = entry.orders.map(function (x) { return x.orderId + ' (' + formatINR(x.amt) + ')'; }).join(', ');
      return (
        '<div style="padding:9px 10px;border-radius:10px;background:var(--white);border:1px solid rgba(245,158,11,0.45);display:flex;flex-direction:column;gap:6px;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="font-size:13px;font-weight:900;color:var(--black);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(entry.name) + ' <span style="font-size:11px;font-weight:700;color:var(--muted);">(' + entry.orders.length + ' bill' + (entry.orders.length > 1 ? 's' : '') + ')</span></div>' +
              '<div style="font-size:11px;color:var(--muted);">📞 ' + esc(entry.phone) + ' • ' + esc(oSummary) + '</div>' +
            '</div>' +
            '<strong style="font-size:15px;color:#B45309;white-space:nowrap;">' + formatINR(entry.total) + '</strong>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">' +
            '<a href="' + esc(buildPendingBillWaUrl(entry.phone, entry.total)) + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm" style="padding:6px 8px;font-size:11.5px;text-align:center;text-decoration:none;">💬 1-Click WA Reminder</a>' +
            '<a href="' + esc(buildPendingBillSmsUrl(entry.phone, entry.total)) + '" class="btn btn-outline btn-sm" style="padding:6px 8px;font-size:11.5px;text-align:center;text-decoration:none;">📩 1-Click SMS Reminder</a>' +
          '</div>' +
        '</div>'
      );
    }).join('');
    pendingDuesCardHtml =
      '<details class="card" style="padding:10px 12px;background:#FFFBEB;border:1.5px solid #F59E0B;" open>' +
        '<summary style="cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
          '<div>' +
            '<div style="font-size:13.5px;font-weight:900;color:#92400E;">⏳ Pending Bills &amp; 1-Click Reminders (' + pendingCustList.length + ' customer' + (pendingCustList.length > 1 ? 's' : '') + ' • ' + pendingBillTotalCnt + ' bills)</div>' +
            '<div style="font-size:11px;color:#B45309;font-weight:700;">Tap WA or SMS to send your saved reminder with exact pending ₹</div>' +
          '</div>' +
          '<strong style="font-size:15.5px;color:#B45309;white-space:nowrap;">' + formatINR(pendingTotalAll) + '</strong>' +
        '</summary>' +
        '<div style="display:flex;flex-direction:column;gap:7px;margin-top:9px;">' + dueRowsHtml + '</div>' +
      '</details>';
  }

  return '<div style="display:flex;flex-direction:column;gap:10px;">' +
    searchBarHtml +
    pendingDuesCardHtml +
    pendingPhotoAlertBar +
    adminBulkBar +
    cardsHtml +
  '</div>';
}

var adminSelectedCatId = '';
var adminCatReorderMode = false;
var adminCatalogSearch = '';

function sortCatalogPreservingAdminOrder(importedCatalog, existingCatalog) {
  var defaultOrder = [
    "men's wear", 'ladies wear', 'kids wear', 'unisex', 'winter',
    'steam iron', 'iron', 'laundry', 'charak service', 'upholstery',
    'house care', "bag's", 'footwear', 'blanket & quilts', 'accessories'
  ];
  var orderMap = {};
  var visMap = {};
  var existingList = Array.isArray(existingCatalog) ? existingCatalog : [];
  for (var i = 0; i < existingList.length; i++) {
    var k = String((existingList[i] && existingList[i].name) || '').trim().toLowerCase();
    if (k && orderMap[k] == null) {
      orderMap[k] = i;
      visMap[k] = existingList[i].visible !== false;
    }
  }
  var baseOffset = existingList.length;
  for (var j = 0; j < defaultOrder.length; j++) {
    if (orderMap[defaultOrder[j]] == null) {
      orderMap[defaultOrder[j]] = baseOffset + j;
    }
  }
  var copy = (importedCatalog || []).map(function (cat, idx) {
    var k = String((cat && cat.name) || '').trim().toLowerCase();
    if (visMap[k] === false) cat.visible = false;
    return { cat: cat, rank: orderMap[k] != null ? orderMap[k] : (10000 + idx) };
  });
  copy.sort(function (a, b) { return a.rank - b.rank; });
  return copy.map(function (x) { return x.cat; });
}

function buildAdminDiscountControlCardHtml() {
  var catalogList = Array.isArray(state.catalog) ? state.catalog : [];
  var showAllFile = !!(state.settings && state.settings.showAllFileDiscounts === true);
  var customMap = (state.settings && state.settings.customItemDiscounts && typeof state.settings.customItemDiscounts === 'object')
    ? state.settings.customItemDiscounts : {};

  var fileDiscCount = 0;
  var activeCustomList = [];
  var pickerOptions = '<option value="">Select garment / service...</option>';

  for (var c = 0; c < catalogList.length; c++) {
    var cat = catalogList[c];
    if (!cat || !Array.isArray(cat.items)) continue;
    for (var i = 0; i < cat.items.length; i++) {
      var it = cat.items[i];
      if (!it || !it.id) continue;
      var fDisc = Number(it.discountPct || 0);
      if (fDisc > 0 && fDisc < 100) fileDiscCount++;
      var cDisc = Object.prototype.hasOwnProperty.call(customMap, it.id) ? Number(customMap[it.id]) : 0;
      if (!(cDisc > 0 && cDisc < 100)) cDisc = 0;
      if (cDisc > 0) {
        activeCustomList.push({ id: it.id, name: it.name, catName: cat.name, minPrice: it.minPrice, pct: cDisc });
      }
      var optTags = [];
      if (cDisc > 0) optTags.push('Custom ' + cDisc + '%');
      if (fDisc > 0) optTags.push('File ' + fDisc + '%');
      var optMeta = optTags.length ? (' [' + optTags.join(' | ') + ']') : '';
      pickerOptions += '<option value="' + esc(it.id) + '">' + esc(cat.name + ' — ' + it.name + ' (₹' + it.minPrice + ')' + optMeta) + '</option>';
    }
  }

  var statusPillHtml = showAllFile
    ? '<span class="royal-badge" style="background:rgba(22,163,74,0.14);color:var(--green);border-color:rgba(22,163,74,0.35);">🟢 File Discounts LIVE (' + fileDiscCount + ' items)</span>'
    : (activeCustomList.length
        ? '<span class="royal-badge">🔵 Custom Only (' + activeCustomList.length + ' item' + (activeCustomList.length > 1 ? 's' : '') + ')</span>'
        : '<span class="royal-badge" style="background:rgba(100,116,139,0.14);color:var(--muted);border-color:var(--border);">🔒 All Discounts Hidden</span>');

  var activeCustomChipsHtml = '';
  if (activeCustomList.length) {
    activeCustomChipsHtml =
      '<div style="margin-top:10px;padding-top:9px;border-top:1px dashed var(--border);">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
          '<span style="font-size:11.5px;font-weight:800;color:var(--royal-deep);">Active Custom Discounts (' + activeCustomList.length + ')</span>' +
          '<button type="button" id="admin-clear-all-custom-disc-btn" class="btn btn-danger btn-sm" style="padding:3px 9px;font-size:11px;">✕ Hide All Custom</button>' +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
          activeCustomList.map(function (entry) {
            return '<span style="display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border-radius:999px;background:var(--royal-soft);border:1px solid var(--royal-border);font-size:11.5px;font-weight:800;color:var(--royal-deep);">' +
              esc(entry.name) + ' • ' + esc(entry.pct) + '% OFF' +
              '<button type="button" data-clear-custom-disc="' + esc(entry.id) + '" style="border:none;background:none;color:var(--red);font-weight:900;cursor:pointer;padding:0 2px;font-size:12px;line-height:1;" title="Remove custom discount">✕</button>' +
            '</span>';
          }).join('') +
        '</div>' +
      '</div>';
  }

  return (
    '<div class="card card-royal" style="margin-bottom:14px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">' +
        '<div>' +
          '<div style="font-size:15px;font-weight:900;">🏷️ Customer Discount Control</div>' +
          '<div style="font-size:11.5px;color:var(--muted);">By default customers ko koi discount nahi dikhega. Yahan se custom ya Hitech file discounts control karo.</div>' +
        '</div>' +
        statusPillHtml +
      '</div>' +
      '<div style="padding:10px 11px;border-radius:11px;background:var(--pearl);border:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">' +
        '<div style="min-width:0;flex:1;">' +
          '<div style="font-size:12.5px;font-weight:800;color:var(--black);">Show All Hitech BillSoft File Discounts</div>' +
          '<div style="font-size:11px;color:var(--muted);line-height:1.35;">' +
            (showAllFile
              ? ('Currently <strong>ON</strong> — saare ' + fileDiscCount + ' Hitech BillSoft file discounts customers ko live dikh rahe hain.')
              : ('Currently <strong>OFF</strong> — ' + fileDiscCount + ' file discounts hidden hain. ON karne par confirmation popup aayega.')) +
          '</div>' +
        '</div>' +
        '<button type="button" class="duty-switch-btn' + (showAllFile ? ' on' : '') + '" id="admin-toggle-file-discounts-btn" aria-label="Toggle All Hitech File Discounts"><span class="duty-switch-knob">' + (showAllFile ? '✓' : '✕') + '</span></button>' +
      '</div>' +
      '<div style="font-size:12px;font-weight:800;margin-bottom:6px;color:var(--black);">🎯 Set Custom Discount on Selected Item</div>' +
      '<div style="display:grid;grid-template-columns:1fr 78px auto;gap:6px;align-items:center;">' +
        '<select id="admin-quick-cust-disc-item" class="form-select" style="padding:7px 8px;font-size:12px;">' + pickerOptions + '</select>' +
        '<input id="admin-quick-cust-disc-pct" type="number" min="0" max="90" step="0.5" class="form-input" style="padding:7px 8px;font-size:12px;" placeholder="% (0=Off)" />' +
        '<button type="button" id="admin-quick-cust-disc-apply" class="btn btn-royal btn-sm" style="white-space:nowrap;padding:7px 11px;">Apply</button>' +
      '</div>' +
      '<div style="font-size:10.5px;color:var(--muted);margin-top:5px;">Tip: Neeche kisi bhi item ke <strong>Cust %</strong> box mein bhi direct custom discount daal kar <strong>Save</strong> kar sakte ho. 0 ya blank chhodne par custom discount hat jayega.</div>' +
      activeCustomChipsHtml +
    '</div>'
  );
}

function buildAdminCatalogItemRowHtml(cat, it, iIdx, showCatTag) {
  var customMap = (state.settings && state.settings.customItemDiscounts && typeof state.settings.customItemDiscounts === 'object')
    ? state.settings.customItemDiscounts : {};
  var customDisc = Object.prototype.hasOwnProperty.call(customMap, it.id) ? Number(customMap[it.id]) : 0;
  if (!(customDisc > 0 && customDisc < 100)) customDisc = 0;
  var liveDisc = getCustomerEffectiveDiscountPct(it);
  var liveDiscBadge = liveDisc > 0
    ? '<span style="font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:999px;background:rgba(22,163,74,0.12);color:var(--green);">Live: ' + esc(liveDisc) + '% OFF (' + (customDisc > 0 ? 'Custom' : 'File') + ')</span>'
    : '<span style="font-size:10.5px;font-weight:700;color:var(--muted);">Customer: No Discount</span>';

  return (
    '<div style="padding:9px 12px;border-bottom:1px solid var(--border);display:flex;flex-direction:column;gap:6px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
        (showCatTag ? '<div style="font-size:10.5px;font-weight:800;color:var(--royal-deep);">' + esc(cat.name) + '</div>' : '<span></span>') +
        liveDiscBadge +
      '</div>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">' +
        '<input type="text" class="form-input" style="padding:5px 8px;font-size:12.5px;font-weight:700;" value="' + esc(it.name) + '" data-edit-item-name="' + esc(cat.id + '::' + it.id) + '" />' +
        '<button type="button" class="btn btn-subtle btn-sm" style="padding:4px 8px;" data-move-item="' + esc(cat.id + '::' + iIdx + '::-1') + '">↑</button>' +
        '<button type="button" class="btn btn-subtle btn-sm" style="padding:4px 8px;" data-move-item="' + esc(cat.id + '::' + iIdx + '::1') + '">↓</button>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
        '<input type="number" class="form-input" style="width:74px;padding:5px 7px;font-size:12px;" value="' + esc(it.minPrice) + '" data-edit-item-min="' + esc(cat.id + '::' + it.id) + '" title="MRP / Price (₹)" />' +
        '<input type="number" class="form-input" style="width:74px;padding:5px 7px;font-size:12px;" value="' + (it.maxPrice != null ? esc(it.maxPrice) : '') + '" placeholder="Max ₹" data-edit-item-max="' + esc(cat.id + '::' + it.id) + '" title="Optional Max Price ₹" />' +
        '<input type="number" min="0" max="90" step="0.5" class="form-input" style="width:68px;padding:5px 7px;font-size:12px;" value="' + (it.discountPct ? esc(it.discountPct) : '') + '" placeholder="File %" data-edit-item-disc="' + esc(cat.id + '::' + it.id) + '" title="Hitech File Discount % (shown only when File Discounts toggle is ON)" />' +
        '<input type="number" min="0" max="90" step="0.5" class="form-input" style="width:72px;padding:5px 7px;font-size:12px;' + (customDisc > 0 ? 'border-color:var(--green);background:rgba(22,163,74,0.06);font-weight:800;' : '') + '" value="' + (customDisc ? esc(customDisc) : '') + '" placeholder="Cust %" data-edit-item-cust-disc="' + esc(cat.id + '::' + it.id) + '" title="Admin Custom Discount % (live for customers on this item)" />' +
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
}

function buildAdminCatalogHtml() {
  var catalogList = Array.isArray(state.catalog) ? state.catalog : [];
  if (!adminSelectedCatId || !catalogList.some(function (c) { return c && c.id === adminSelectedCatId; })) {
    adminSelectedCatId = catalogList.length ? catalogList[0].id : '';
  }

  var catOptions = catalogList.map(function (c) {
    return '<option value="' + esc(c.id) + '"' + (c.id === adminSelectedCatId ? ' selected' : '') + '>' + esc(c.name) + '</option>';
  }).join('');

  var serviceOptions = ['Dry Clean', 'Steam Iron', 'Laundry', 'Charak', 'Upholstery', 'Footwear', 'Other'].map(function (s) {
    return '<option value="' + s + '">' + s + '</option>';
  }).join('');

  // Visual Browse Categories Grid (Matches Customer Portal + 1-Tap Reorder Customizer!)
  var gridCardsHtml = catalogList.map(function (cat, cIdx) {
    var isSel = !adminCatalogSearch && cat.id === adminSelectedCatId;
    var isHidden = cat.visible === false;
    var reorderBar = adminCatReorderMode
      ? '<div class="admin-cat-reorder-bar">' +
          '<button type="button" class="admin-cat-reorder-btn" data-move-cat="' + cIdx + '::-1" title="Move Left / Earlier">←</button>' +
          '<button type="button" class="admin-cat-reorder-btn" data-move-cat="' + cIdx + '::1" title="Move Right / Later">→</button>' +
          '<button type="button" class="admin-cat-reorder-btn" data-move-cat-top="' + cIdx + '" title="Move to #1 Top">⬆</button>' +
          '<button type="button" class="admin-cat-reorder-btn" data-toggle-cat-vis="' + esc(cat.id) + '" title="Show / Hide">' + (isHidden ? '🚫' : '👁️') + '</button>' +
        '</div>'
      : '';

    return (
      '<div class="admin-cat-card' + (isSel ? ' active' : '') + (isHidden ? ' is-hidden' : '') + '" data-admin-browse-cat="' + esc(cat.id) + '">' +
        '<span class="admin-cat-rank">#' + (cIdx + 1) + '</span>' +
        (isHidden ? '<span class="admin-cat-hidden-dot">Off</span>' : '') +
        getCategoryIconPillHtml(cat.id) +
        '<span style="font-size:11.5px;font-weight:800;color:var(--black);line-height:1.22;">' + esc(cat.name) + '</span>' +
        '<span style="font-size:10.5px;color:var(--royal-deep);font-weight:700;">' + (cat.items ? cat.items.length : 0) + ' items</span>' +
        reorderBar +
      '</div>'
    );
  }).join('');

  var browseCategoriesCard =
    '<div class="card card-royal" style="margin-bottom:14px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">' +
        '<div>' +
          '<div style="font-size:15px;font-weight:900;">Browse Categories (' + catalogList.length + ')</div>' +
          '<div style="font-size:11.5px;color:var(--muted);">Tap any category to edit its items, or Reorder to set exact Customer Home layout.</div>' +
        '</div>' +
        '<button type="button" id="admin-toggle-cat-reorder-btn" class="btn ' + (adminCatReorderMode ? 'btn-royal' : 'btn-outline') + ' btn-sm" style="white-space:nowrap;">' +
          (adminCatReorderMode ? '✓ Done Reordering' : '↕️ Reorder Categories') +
        '</button>' +
      '</div>' +
      (adminCatReorderMode
        ? '<div style="padding:8px 10px;border-radius:9px;background:var(--royal-soft);border:1px solid var(--royal-border);font-size:11.5px;font-weight:700;color:var(--royal-deep);margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
            '<span>Use <strong>← →</strong> or <strong>⬆ Top</strong> to set #1, #2, #3 order on Customer Home.</span>' +
            '<button type="button" id="admin-save-cat-order-btn" class="btn btn-royal btn-sm" style="padding:4px 10px;font-size:11px;">☁️ Sync Order</button>' +
          '</div>'
        : '') +
      '<div class="quick-cat-grid" style="margin-top:6px;">' + gridCardsHtml + '</div>' +
    '</div>';

  var searchAndAddHtml =
    '<div class="card" style="margin-bottom:14px;padding:11px 12px;">' +
      '<div style="display:flex;gap:6px;margin-bottom:8px;">' +
        '<input id="admin-catalog-search-input" type="search" class="form-input" style="padding:8px 10px;font-size:12.5px;" placeholder="🔍 Search any garment across all categories..." value="' + esc(adminCatalogSearch) + '" />' +
        (adminCatalogSearch ? '<button type="button" id="admin-catalog-search-clear" class="btn btn-subtle btn-sm">✕</button>' : '') +
      '</div>' +
      '<details style="border:1px dashed var(--royal-border);border-radius:10px;padding:8px 10px;background:var(--pearl);">' +
        '<summary style="font-size:12.5px;font-weight:800;color:var(--royal-deep);cursor:pointer;">➕ Add New Category or Garment Item</summary>' +
        '<div style="margin-top:10px;">' +
          '<div style="display:flex;gap:6px;margin-bottom:10px;">' +
            '<input id="admin-new-cat-name" class="form-input" style="padding:8px 10px;font-size:12.5px;" placeholder="New Category Name" />' +
            '<button type="button" id="admin-add-cat-btn" class="btn btn-primary btn-sm" style="white-space:nowrap;">+ Category</button>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">' +
            '<select id="admin-new-item-cat" class="form-select" style="padding:8px;font-size:12.5px;">' + catOptions + '</select>' +
            '<select id="admin-new-item-srv" class="form-select" style="padding:8px;font-size:12.5px;">' + serviceOptions + '</select>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:2fr 1fr 1fr 0.85fr;gap:6px;margin-bottom:8px;">' +
            '<input id="admin-new-item-name" class="form-input" style="padding:8px;font-size:12.5px;" placeholder="Garment / Item Name" />' +
            '<input id="admin-new-item-min" type="number" class="form-input" style="padding:8px;font-size:12.5px;" placeholder="Price ₹" />' +
            '<input id="admin-new-item-max" type="number" class="form-input" style="padding:8px;font-size:12.5px;" placeholder="Max ₹" />' +
            '<input id="admin-new-item-disc" type="number" min="0" max="90" step="0.5" class="form-input" style="padding:8px;font-size:12.5px;" placeholder="Disc %" />' +
          '</div>' +
          '<button type="button" id="admin-add-item-btn" class="btn btn-royal btn-block btn-sm">+ Add Item to Selected Category</button>' +
        '</div>' +
      '</details>' +
    '</div>';

  var activeEditorHtml = '';
  var q = String(adminCatalogSearch || '').trim().toLowerCase();
  if (q) {
    var matchedRows = [];
    for (var ci = 0; ci < catalogList.length; ci++) {
      var cObj = catalogList[ci];
      var cItems = (cObj && Array.isArray(cObj.items)) ? cObj.items : [];
      for (var ii = 0; ii < cItems.length; ii++) {
        var itObj = cItems[ii];
        var hay = (String(itObj.name || '') + ' ' + String(itObj.service || '') + ' ' + String(cObj.name || '') + ' ' + String(itObj.minPrice || '')).toLowerCase();
        if (hay.indexOf(q) !== -1) {
          matchedRows.push(buildAdminCatalogItemRowHtml(cObj, itObj, ii, true));
        }
      }
    }
    activeEditorHtml =
      '<div class="category-block" id="admin-selected-cat-editor">' +
        '<div class="category-header">' +
          '<h3 style="flex:1;">🔍 Search Results (' + matchedRows.length + ')</h3>' +
        '</div>' +
        (matchedRows.length ? matchedRows.join('') : '<div style="padding:20px;text-align:center;color:var(--muted);font-size:13px;font-weight:700;">No garments matched "' + esc(adminCatalogSearch) + '".</div>') +
      '</div>';
  } else {
    var selIdx = -1;
    var selCat = null;
    for (var si = 0; si < catalogList.length; si++) {
      if (catalogList[si] && catalogList[si].id === adminSelectedCatId) {
        selIdx = si;
        selCat = catalogList[si];
        break;
      }
    }
    if (selCat) {
      var rows = (selCat.items || []).map(function (it, iIdx) {
        return buildAdminCatalogItemRowHtml(selCat, it, iIdx, false);
      }).join('');
      activeEditorHtml =
        '<div class="category-block" id="admin-selected-cat-editor">' +
          '<div class="category-header" style="gap:6px;">' +
            '<span class="cat-hdr-icon">' + getCategoryIconSvg(selCat.id, 18) + '</span>' +
            '<h3 style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">#' + (selIdx + 1) + ' ' + esc(selCat.name) + ' (' + (selCat.items ? selCat.items.length : 0) + ')</h3>' +
            '<button type="button" class="btn btn-subtle btn-sm" style="padding:3px 7px;" data-move-cat="' + selIdx + '::-1" title="Move Category Earlier">←</button>' +
            '<button type="button" class="btn btn-subtle btn-sm" style="padding:3px 7px;" data-move-cat="' + selIdx + '::1" title="Move Category Later">→</button>' +
            '<button type="button" class="btn btn-royal btn-sm" style="padding:3px 8px;" data-toggle-cat-vis="' + esc(selCat.id) + '">' + (selCat.visible !== false ? 'Shown' : 'Hidden') + '</button>' +
          '</div>' +
          (rows || '<div style="padding:20px;text-align:center;color:var(--muted);font-size:13px;">No items in this category yet.</div>') +
        '</div>';
    }
  }

  return buildAdminDiscountControlCardHtml() + buildHitechImportExportCardHtml() + browseCategoriesCard + searchAndAddHtml + activeEditorHtml;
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
        '<div class="form-group"><label class="form-label">🌐 Official Website URL (Optional — Shown in Customer Account)</label><input id="set-website-url" type="url" class="form-input" placeholder="https://www.sakuradrycleaner.workers.dev" value="' + esc(state.settings.websiteUrl || '') + '" /></div>' +
        '<div class="form-group"><label class="form-label">⭐ Google Maps Review Link (Shown after Customer 5★ Rating)</label><input id="set-google-review-url" type="url" class="form-input" placeholder="https://g.page/r/your-review-link/review" value="' + esc(state.settings.googleReviewUrl || '') + '" /></div>' +
        '<div class="form-group"><label class="form-label">Smart Share Link URL (Android → Play Store, iPhone → PWA)</label><input id="set-smart-share-url" type="url" class="form-input" placeholder="https://sakura09985.github.io/Sakura/go.html" value="' + esc(state.settings.smartShareUrl || DEFAULT_SMART_SHARE_URL) + '" /></div>' +
        '<div class="form-group"><label class="form-label">✨ Gemini Support Worker URL (Free Cloudflare Proxy — Optional)</label><input id="set-ai-proxy-url" type="url" class="form-input" placeholder="https://sakura-gemini-support.yourname.workers.dev" value="' + esc(state.settings.aiProxyUrl || '') + '" /></div>' +
        '<div class="form-group"><label class="form-label">🌤️ WeatherAPI.com Key (Optional — Real-Time Ground Station Weather)</label><input id="set-weather-api-key" type="text" class="form-input" placeholder="Leave blank for free Open-Meteo" value="' + esc(state.settings.weatherApiKey || '') + '" /></div>' +
        '<button type="submit" class="btn btn-royal btn-block">Save Business Settings</button>' +
      '</form>' +
    '</div>' +

    '<div class="card card-royal">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">' +
        '<div style="font-size:15px;font-weight:800;">Sakura Shop Location Pin &amp; Delivery Slabs</div>' +
        '<button type="button" id="admin-gps-shop-btn" class="btn btn-royal btn-sm">' + sakuraDropPinHtml(13) + ' Pin My Current Shop GPS</button>' +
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
        '<div style="font-size:12px;color:var(--muted);margin-top:2px;">📞 +91 ' + esc(ph) + (addr ? (' • ' + sakuraDropPinHtml(12) + ' ' + esc(addr.text)) : '') + '</div>' +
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

    '<div class="card card-royal" style="margin-bottom:14px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;">' +
        '<div style="font-size:15px;font-weight:900;">🧹 Safe Firebase &amp; App Cache Cleaner</div>' +
        '<span class="royal-badge" style="color:var(--green);border-color:rgba(22,163,74,0.4);background:rgba(22,163,74,0.12);">🔒 Zero Data Loss</span>' +
      '</div>' +
      '<div style="font-size:12px;color:var(--muted);margin-bottom:10px;line-height:1.45;">Safely deletes <strong>only junk cache</strong> (7+ day old notifications, orphaned deleted-order photos, stale legacy config copy) &amp; flushes stale cache on all Customer/Staff phones. <strong>Orders, Customers, Ratings, Referrals, Rate List &amp; PINs are 100% locked and never touched.</strong></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1.25fr;gap:8px;">' +
        '<button type="button" id="fb-scan-cache-btn" class="btn btn-outline btn-sm">🔍 Scan Junk Cache</button>' +
        '<button type="button" id="fb-clean-cache-btn" class="btn btn-royal btn-sm">🧹 Clean &amp; Refresh Phones</button>' +
      '</div>' +
      '<div id="fb-cache-scan-box" style="display:none;margin-top:9px;padding:9px 10px;border-radius:9px;background:var(--pearl);border:1px solid var(--royal-border);font-size:12px;line-height:1.5;"></div>' +
    '</div>' +

    '<div class="card" style="margin-bottom:14px;border:1.5px solid var(--danger-border);background:var(--white);">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;">' +
        '<div style="font-size:15px;font-weight:900;color:var(--red);">🚀 Full Relaunch Reset (Brand New App)</div>' +
        '<span class="royal-badge" style="color:var(--red);border-color:var(--danger-border);background:var(--danger-soft);">PIN Protected</span>' +
      '</div>' +
      '<div style="font-size:12px;color:var(--muted);margin-bottom:8px;line-height:1.45;">Permanently deletes <strong>ALL current Customers (every mobile number, profile &amp; joining record), ALL Orders, Ratings, Referrals, Notifications, Order/Bill Photos &amp; Rider GPS</strong> from Firebase <strong>AND resets EVERY phone</strong> (Admin, Rider, Vendor &amp; all Customers) to a 100% Brand New interface.</div>' +
      '<div style="font-size:11.5px;color:var(--green);font-weight:800;margin-bottom:10px;">✅ 100% KEPT SAFE: App structure, Excel Rate List &amp; Discounts, Category Order, Shop Pin, Logo, Business Settings, PINs &amp; Vendor/Rider Names.</div>' +
      (window.__sakuraLastRelaunchSummaryHtml
        ? '<div style="margin-bottom:9px;padding:9px 10px;border-radius:9px;background:rgba(22,163,74,0.10);border:1.5px solid rgba(22,163,74,0.4);font-size:12px;line-height:1.5;color:var(--green);">' + window.__sakuraLastRelaunchSummaryHtml + '</div>'
        : '') +
      '<details id="admin-prelaunch-details" style="border:1px dashed var(--danger-border);border-radius:10px;padding:9px 10px;background:var(--pearl);">' +
        '<summary style="font-size:12px;font-weight:900;color:var(--red);cursor:pointer;">⚠️ Open Relaunch Reset Controls (Tap to Expand)</summary>' +
        '<div style="margin-top:10px;display:flex;flex-direction:column;gap:8px;">' +
          '<input id="admin-prelaunch-pin-input" type="password" inputmode="numeric" maxlength="6" class="form-input" style="padding:8px 10px;font-size:13px;" placeholder="Enter 6-digit Admin PIN to confirm" />' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;color:var(--text-secondary);cursor:pointer;">' +
            '<input id="admin-prelaunch-unlock-staff-cb" type="checkbox" checked style="width:18px;height:18px;accent-color:var(--royal);" />' +
            '<span>Also reset &amp; unlock all Vendor/Rider phones (keeps their Names &amp; PINs safe).</span>' +
          '</label>' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:800;color:var(--red);cursor:pointer;">' +
            '<input id="admin-prelaunch-confirm-cb" type="checkbox" style="width:18px;height:18px;accent-color:var(--red);" />' +
            '<span>Yes, permanently delete ALL Customers, joining data &amp; Orders across Cloud + all phones to Relaunch Brand New.</span>' +
          '</label>' +
          '<button type="button" id="admin-prelaunch-reset-btn" class="btn btn-danger btn-block btn-sm" style="padding:10px;">🚀 Relaunch Brand New (Wipe All Accounts &amp; Orders)</button>' +
          '<div id="admin-prelaunch-status-box" style="display:none;padding:8px 10px;border-radius:8px;background:var(--white);border:1px solid var(--border);font-size:12px;font-weight:800;"></div>' +
        '</div>' +
      '</details>' +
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

document.getElementById('screen-staff').addEventListener('click', function (e) {
  var adminNavBtn = e.target.closest('[data-admin-nav]');
  if (adminNavBtn && state.staffRole === 'admin') {
    var nextPg = adminNavBtn.getAttribute('data-admin-nav') || 'home';
    if (nextPg === 'home') state.adminHomeDetail = null;
    adminActiveOrderId = null;
    state.adminPage = nextPg;
    closeStaffAccountView();
    renderAdminPortal();
    scrollAppToTop();
    return;
  }

  var homeCardBtn = e.target.closest('[data-admin-home-card]');
  if (homeCardBtn && state.staffRole === 'admin') {
    adminActiveOrderId = null;
    state.adminPage = 'home';
    state.adminHomeDetail = homeCardBtn.getAttribute('data-admin-home-card') || 'total';
    closeStaffAccountView();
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
    openAdminOrderFullPage(targetOid);
    return;
  }

  var openCtrlTabBtn = e.target.closest('[data-admin-open-controls-tab]');
  if (openCtrlTabBtn && state.staffRole === 'admin') {
    adminActiveOrderId = null;
    state.adminPage = 'controls';
    state.adminTab = openCtrlTabBtn.getAttribute('data-admin-open-controls-tab') || 'orders';
    closeStaffAccountView();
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

  if (e.target.closest('#toggle-admin-power-btn')) {
    adminPowerPanelExpanded = !adminPowerPanelExpanded;
    var box = document.getElementById('admin-power-expand-box');
    var arr = document.getElementById('admin-power-arrow');
    if (box) box.style.display = adminPowerPanelExpanded ? 'flex' : 'none';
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

        if (typeof snapshotAllOrdersToPermanentLedger === 'function') snapshotAllOrdersToPermanentLedger();

        if (targetRole === 'rider') {
          state.riderLive = {
            active: false, lat: null, lng: null, speed: null, heading: null, accuracy: null,
            riderId: 'RDR-01', orderId: '', arrivedOrderId: '', updatedAt: ''
          };
          writeJSON(RIDER_LIVE_KEY, state.riderLive);
          fbRequest('PUT', 'riderLive', state.riderLive);
        } else if (targetRole === 'employee') {
          for (var k = 0; k < state.orders.length; k++) {
            var ord = state.orders[k];
            if (!ord) continue;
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
});


staffBody.addEventListener('click', function (e) {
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
    showToast('Preparing HD bill preview...');
    var compFn = typeof compressBillPhotoFile === 'function' ? compressBillPhotoFile : compressOrderPhotoFile;
    compFn(bImg, function (dataUrl) {
      if (!dataUrl) { showToast('Could not read bill photo.'); return; }
      pendingAdminBillDrafts[bOid] = {
        dataUrl: dataUrl,
        capturedAt: new Date().toISOString()
      };
      renderAdminPortal();
      showToast('HD Bill preview ready! Tap "Send Bill to Customer" to deliver.');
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
    return;
  }

  if (e.target.id === 'admin-rider-photo-upload') {
    var rFile = e.target.files && e.target.files[0];
    if (!rFile) return;
    showToast('Processing rider photo...');
    var rReader = new FileReader();
    rReader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var size = 160;
        var side = Math.min(img.width, img.height);
        var sx = Math.round((img.width - side) / 2);
        var sy = Math.round((img.height - side) / 2);
        var canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        var dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        state.settings.riderPhoto = dataUrl;
        writeJSON(KEYS.SETTINGS, state.settings);
        pushConfigToCloud();
        renderAdminPortal();
        showToast('Rider photo saved & synced!');
      };
      img.src = ev.target.result;
    };
    rReader.readAsDataURL(rFile);
  }
});



staffBody.addEventListener('click', function (e) {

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
    requestAdminTwoStepOrderAction('cancel', oid);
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
    requestAdminTwoStepOrderAction('delete', oid);
    return;
  }

  if (e.target.closest('[data-admin-delete-old-orders]')) {
    var toDelete = state.orders.filter(function (o) {
      return o && (o.status === 'Cancelled' || o.status === 'Delivered');
    });
    if (!toDelete.length) return;
    openRiderStepConfirmModal({
      title: '⚠️ 2-Step Confirm Bulk Delete',
      desc: 'This will permanently delete <strong>' + toDelete.length + ' completed / canceled order(s)</strong> from Admin &amp; Firebase.',
      checklistHtml: '<label style="display:flex;align-items:center;gap:8px;padding:6px 4px;font-size:13px;font-weight:800;"><input type="checkbox" data-hv-chk="1" style="width:18px;height:18px;accent-color:var(--red);" /><span>Yes, permanently clear these ' + toDelete.length + ' old/canceled orders.</span></label>',
      requireAllChecked: true,
      okLabel: '🗑️ Confirm Bulk Delete',
      onConfirm: function () {
        for (var dIdx = 0; dIdx < toDelete.length; dIdx++) {
          deleteOrderEverywhereById(toDelete[dIdx].orderId);
        }
        renderAdminPortal();
        showToast(toDelete.length + ' old/canceled order(s) deleted.');
      }
    });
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
        showRoleNotification('customer', 'Order Update', 'Your order (' + oid + ') status is now ' + st + '.', { orderId: oid, eventType: 'status_' + String(st || '').toLowerCase().replace(/\s+/g, '_') });
        showRoleNotification('admin', 'Order ' + st + ' (' + oid + ')', 'Rider marked order ' + oid + ' as ' + st + '.', { orderId: oid });
        renderRiderPortal();
        showToast(oid + ' marked ' + st + '!');
      }
    });
    return;
  }

  var adminTabBtn = e.target.closest('[data-admin-tab]');
  if (adminTabBtn) {
    adminActiveOrderId = null;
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
          discountPct: getCustomerEffectiveDiscountPct(found.item),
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
  if (e.target.id === 'hitech-export-catalog-js-btn' || e.target.id === 'hitech-export-catalog-js-btn-warn') {
    if (typeof downloadCatalogDataJsFile === 'function') downloadCatalogDataJsFile();
    return;
  }
  if (e.target.id === 'hitech-retry-cloud-push-btn') {
    showToast('Pushing catalog to Firebase...');
    pushCatalogToCloud(function (ok, errMsg) {
      renderAdminPortal();
      showToast(ok ? '✅ Catalog synced to Firebase!' : ('❌ Push failed: ' + (errMsg || 'Check Firebase Rules/Auth Secret')));
    });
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
      state.catalog = sortCatalogPreservingAdminOrder(hitechImportPreview.catalog, state.catalog);
      msg = 'Replaced with ' + hitechImportPreview.groupCount + ' groups & ' + hitechImportPreview.itemCount + ' items (your category order kept!) -> Syncing...';
    }
    hitechImportPreview = null;
    writeJSON(KEYS.CATALOG, state.catalog);
    showToast(msg);
    pushCatalogToCloud(function (ok, errMsg) {
      renderAdminPortal();
      showToast(ok
        ? '✅ Catalog & discounts uploaded to Firebase! All phones will sync.'
        : ('⚠️ Saved locally (locked) — Cloud failed: ' + (errMsg || 'Check Firebase Auth/Rules')));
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
    var discInp = document.getElementById('admin-new-item-disc');
    var cId = catSel ? catSel.value : '';
    var srv = srvSel ? srvSel.value : 'Dry Clean';
    var iName = nameInp ? nameInp.value.trim() : '';
    var rawPrice = minInp ? Number(minInp.value) : 0;
    var maxRaw = maxInp ? maxInp.value.trim() : '';
    var maxP = maxRaw ? Number(maxRaw) : null;
    var discP = discInp && discInp.value.trim() ? Number(discInp.value) : 0;
    if (!(discP > 0 && discP < 100)) discP = 0;

    if (!cId) { showToast('Please select a category first.'); return; }
    if (!iName || !(rawPrice > 0)) { showToast('Enter item name and valid price (₹).'); return; }
    var cat = state.catalog.find(function (c) { return c.id === cId; });
    if (cat) {
      cat.items.push({
        id: 'itm_' + Date.now(),
        name: iName,
        minPrice: rawPrice,
        maxPrice: (maxP && maxP > rawPrice) ? maxP : null,
        discountPct: discP,
        service: srv,
        visible: true
      });
      if (nameInp) nameInp.value = '';
      if (minInp) minInp.value = '';
      if (maxInp) maxInp.value = '';
      if (discInp) discInp.value = '';
      writeJSON(KEYS.CATALOG, state.catalog);
      pushCatalogToCloud();
      renderAdminPortal();
      showToast('Item added & synced to catalog!');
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
      var discInp = staffBody.querySelector('[data-edit-item-disc="' + key + '"]');
      var custDiscInp = staffBody.querySelector('[data-edit-item-cust-disc="' + key + '"]');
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
      var dp = discInp && discInp.value.trim() ? Number(discInp.value) : 0;
      item.discountPct = (dp > 0 && dp < 100) ? Math.round(dp * 100) / 100 : 0;
      if (custDiscInp) {
        if (!state.settings.customItemDiscounts || typeof state.settings.customItemDiscounts !== 'object') {
          state.settings.customItemDiscounts = {};
        }
        var cdp = custDiscInp.value.trim() ? Number(custDiscInp.value) : 0;
        if (cdp > 0 && cdp < 100) {
          state.settings.customItemDiscounts[item.id] = Math.round(cdp * 100) / 100;
        } else {
          delete state.settings.customItemDiscounts[item.id];
        }
      }
      item.unitLabel = unitInp ? unitInp.value.trim() : '';
      if (srvInp) item.service = srvInp.value.trim() || 'Other';
      item.customNote = noteInp ? noteInp.value.trim() : '';
      item.showServiceTag = showSrvCb ? !!showSrvCb.checked : true;
      item.showPriceTag = showPrcCb ? !!showPrcCb.checked : true;
      item.showNoteTag = showNotCb ? !!showNotCb.checked : true;

      writeJSON(KEYS.CATALOG, state.catalog);
      if (typeof pushDiscountConfigToCloud === 'function') pushDiscountConfigToCloud();
      pushCatalogToCloud(function (ok, errMsg) {
        renderAdminPortal();
        showToast(ok ? '✅ Saved & synced to cloud!' : ('⚠️ Saved locally — Cloud failed: ' + (errMsg || 'Check Firebase Rules/Auth')));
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
    e.stopPropagation();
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
    e.stopPropagation();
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

  if (e.target.closest('#admin-toggle-file-discounts-btn')) {
    var currentlyOn = !!(state.settings && state.settings.showAllFileDiscounts === true);
    if (!currentlyOn) {
      var fileCnt = 0;
      for (var fc = 0; fc < (state.catalog || []).length; fc++) {
        var fIts = (state.catalog[fc] && Array.isArray(state.catalog[fc].items)) ? state.catalog[fc].items : [];
        for (var fi = 0; fi < fIts.length; fi++) {
          var fd = Number((fIts[fi] && fIts[fi].discountPct) || 0);
          if (fd > 0 && fd < 100) fileCnt++;
        }
      }
      openRiderStepConfirmModal({
        title: '⚠️ Hitech BillSoft Discounts Live Karein?',
        desc: 'Kya aap sure hain? Isko ON karne se <strong>saare Hitech BillSoft ke discounts (' + fileCnt + ' items) sabhi customers ko live ho jayenge</strong>. Aap kabhi bhi isko wapas OFF kar sakte hain.',
        okLabel: '✓ Haan, Live Karo',
        onConfirm: function () {
          state.settings.showAllFileDiscounts = true;
          pushDiscountConfigToCloud(function () {
            renderAdminPortal();
            showToast('✅ Saare Hitech BillSoft discounts customers ko live ho gaye!');
          });
        }
      });
    } else {
      state.settings.showAllFileDiscounts = false;
      pushDiscountConfigToCloud(function () {
        renderAdminPortal();
        showToast('🔒 Hitech BillSoft file discounts customers se band kar diye gaye!');
      });
    }
    return;
  }

  if (e.target.id === 'admin-quick-cust-disc-apply') {
    var qSel = document.getElementById('admin-quick-cust-disc-item');
    var qPctEl = document.getElementById('admin-quick-cust-disc-pct');
    var targetId = qSel ? String(qSel.value || '').trim() : '';
    if (!targetId) {
      showToast('Pehle koi item select karo.');
      return;
    }
    var pctVal = qPctEl && qPctEl.value.trim() ? Number(qPctEl.value) : 0;
    if (isNaN(pctVal) || pctVal < 0 || pctVal >= 100) {
      showToast('Valid discount % daalo (0 se 90 ke beech).');
      return;
    }
    if (!state.settings.customItemDiscounts || typeof state.settings.customItemDiscounts !== 'object') {
      state.settings.customItemDiscounts = {};
    }
    var foundIt = findCatalogItem(targetId);
    var lblName = (foundIt && foundIt.item) ? foundIt.item.name : 'Item';
    if (pctVal > 0) {
      state.settings.customItemDiscounts[targetId] = Math.round(pctVal * 100) / 100;
      pushDiscountConfigToCloud(function () {
        renderAdminPortal();
        showToast('✅ ' + lblName + ' par ' + state.settings.customItemDiscounts[targetId] + '% custom discount live ho gaya!');
      });
    } else {
      delete state.settings.customItemDiscounts[targetId];
      pushDiscountConfigToCloud(function () {
        renderAdminPortal();
        showToast('🔒 ' + lblName + ' ka custom discount hata diya gaya!');
      });
    }
    return;
  }

  var clearOneCustomBtn = e.target.closest('[data-clear-custom-disc]');
  if (clearOneCustomBtn) {
    var cidClear = clearOneCustomBtn.getAttribute('data-clear-custom-disc');
    if (cidClear && state.settings.customItemDiscounts && typeof state.settings.customItemDiscounts === 'object') {
      delete state.settings.customItemDiscounts[cidClear];
      pushDiscountConfigToCloud(function () {
        renderAdminPortal();
        showToast('🔒 Custom discount hata diya gaya!');
      });
    }
    return;
  }

  if (e.target.id === 'admin-clear-all-custom-disc-btn') {
    openRiderStepConfirmModal({
      title: '🔒 Sabhi Custom Discounts Hatayein?',
      desc: 'Aapke set kiye hue <strong>saare custom item discounts</strong> customers se hat jayenge.',
      okLabel: '✓ Haan, Sab Band Karo',
      onConfirm: function () {
        state.settings.customItemDiscounts = {};
        pushDiscountConfigToCloud(function () {
          renderAdminPortal();
          showToast('🔒 Saare custom discounts band kar diye gaye!');
        });
      }
    });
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
    var webUrlEl = document.getElementById('set-website-url');
    if (webUrlEl) {
      var rawW = webUrlEl.value.trim();
      var lowRawW = rawW.toLowerCase();
      state.settings.websiteUrl = rawW ? ((lowRawW.indexOf('http://') === 0 || lowRawW.indexOf('https://') === 0) ? rawW : ('https://' + rawW)) : '';
    }
    var gRevEl = document.getElementById('set-google-review-url');
    if (gRevEl) {
      var rawG = gRevEl.value.trim();
      state.settings.googleReviewUrl = rawG ? (/^https?:\/\//i.test(rawG) ? rawG : ('https://' + rawG)) : '';
    }
    var smartUrlEl = document.getElementById('set-smart-share-url');
    if (smartUrlEl) state.settings.smartShareUrl = smartUrlEl.value.trim() || DEFAULT_SMART_SHARE_URL;
    delete state.settings.apkDownloadUrl;
    var aiUrlEl = document.getElementById('set-ai-proxy-url');
    if (aiUrlEl) state.settings.aiProxyUrl = aiUrlEl.value.trim();
    var wxKeyEl = document.getElementById('set-weather-api-key');
    if (wxKeyEl) state.settings.weatherApiKey = wxKeyEl.value.trim();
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
    var oldEPin = String(state.pins.employee || '');
    var oldRPin = String(state.pins.rider || '');
    state.pins = { admin: aPin, employee: ePin, rider: rPin };
    writeJSON(KEYS.PINS, state.pins);

    var rosterUpdated = false;
    var nowIsoP = new Date().toISOString();
    var vListP = getConfiguredVendorsList();
    if (vListP.length && ePin !== oldEPin) {
      vListP[0] = Object.assign({}, vListP[0], { pin: ePin, lockedDeviceId: '', pinUpdatedAt: nowIsoP });
      state.settings.vendors = vListP;
      rosterUpdated = true;
    }
    var rListP = getConfiguredRidersList();
    if (rListP.length && rPin !== oldRPin) {
      rListP[0] = Object.assign({}, rListP[0], { pin: rPin, lockedDeviceId: '', pinUpdatedAt: nowIsoP });
      state.settings.riders = rListP;
      rosterUpdated = true;
    }
    if (rosterUpdated) {
      pushStaffRosterToCloud(function () {
        showToast('✅ PINs updated! Rider/Employee will auto-logout and enter the new PIN.');
      });
    } else {
      pushConfigToCloud();
      showToast('✅ Admin PIN updated smoothly.');
    }
  }
});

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
  if (e.target.closest('#admin-save-rider-profile-btn')) {
    var rnEl = document.getElementById('admin-rider-name-inp');
    var rpEl = document.getElementById('admin-rider-phone-inp');
    var rNameVal = rnEl ? rnEl.value.trim() : '';
    var rPhoneVal = rpEl ? normalizeIndianPhone10(rpEl.value.trim()) : '';
    state.settings.riderName = rNameVal || 'Sakura Delivery Partner';
    state.settings.riderPhone = rPhoneVal || state.settings.displayPhone || '9350726785';
    writeJSON(KEYS.SETTINGS, state.settings);
    pushConfigToCloud();
    renderAdminPortal();
    showToast('Rider profile saved & synced to customers!');
    return;
  }
  if (e.target.closest('#admin-rider-photo-remove')) {
    state.settings.riderPhoto = '';
    writeJSON(KEYS.SETTINGS, state.settings);
    pushConfigToCloud();
    renderAdminPortal();
    showToast('Rider photo removed.');
    return;
  }
  var gpsSecBtn = e.target.closest('[data-set-rider-gps-sec]');
  if (gpsSecBtn) {
    var secVal = Number(gpsSecBtn.getAttribute('data-set-rider-gps-sec') || 5);
    state.settings.riderGpsIntervalSec = (secVal >= 5 && secVal <= 60) ? secVal : 5;
    writeJSON(KEYS.SETTINGS, state.settings);
    pushConfigToCloud();
    renderAdminPortal();
    showToast('Rider live GPS refresh set to every ' + state.settings.riderGpsIntervalSec + 's!');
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
});

window.__SAKURA_ADMIN_LOADED = true;


var adminRatingsFilter = 'ALL';

function buildAdminRatingsPageHtml() {
  var ratedOrders = (state.orders || []).filter(function (o) {
    return o && o.customerFeedback && Number(o.customerFeedback.rating) >= 1;
  }).sort(function (a, b) {
    var ta = (a.customerFeedback && a.customerFeedback.submittedAt) || a.deliveredAt || a.createdAt || '';
    var tb = (b.customerFeedback && b.customerFeedback.submittedAt) || b.deliveredAt || b.createdAt || '';
    return String(tb).localeCompare(String(ta));
  });

  var totalCnt = ratedOrders.length;
  var counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  var sumRating = 0;
  for (var i = 0; i < totalCnt; i++) {
    var rVal = Math.max(1, Math.min(5, Math.round(Number(ratedOrders[i].customerFeedback.rating || 0))));
    counts[rVal] = (counts[rVal] || 0) + 1;
    sumRating += rVal;
  }
  var avgStr = totalCnt > 0 ? (sumRating / totalCnt).toFixed(1) : '0.0';
  var lowCnt = (counts[1] || 0) + (counts[2] || 0);

  var barsHtml = [5, 4, 3, 2, 1].map(function (st) {
    var cnt = counts[st] || 0;
    var pct = totalCnt > 0 ? Math.round((cnt / totalCnt) * 100) : 0;
    var barColor = st >= 4 ? '#16A34A' : (st === 3 ? '#F59E0B' : '#DC2626');
    return '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;font-weight:800;">' +
      '<span style="width:26px;color:var(--text-secondary);">' + st + '★</span>' +
      '<div style="flex:1;height:8px;border-radius:999px;background:var(--pearl);overflow:hidden;border:1px solid var(--border);">' +
        '<div style="height:100%;width:' + pct + '%;background:' + barColor + ';border-radius:999px;"></div>' +
      '</div>' +
      '<span style="width:26px;text-align:right;color:var(--muted);">' + cnt + '</span>' +
    '</div>';
  }).join('');

  var filtered = ratedOrders.filter(function (o) {
    var r = Math.round(Number(o.customerFeedback.rating || 0));
    if (adminRatingsFilter === '5') return r === 5;
    if (adminRatingsFilter === '4') return r === 4;
    if (adminRatingsFilter === '3') return r === 3;
    if (adminRatingsFilter === 'LOW') return r <= 2;
    return true;
  });

  var filterChips = [
    { id: 'ALL', label: 'All (' + totalCnt + ')' },
    { id: '5', label: '5★ (' + counts[5] + ')' },
    { id: '4', label: '4★ (' + counts[4] + ')' },
    { id: '3', label: '3★ (' + counts[3] + ')' },
    { id: 'LOW', label: '1–2★ (' + lowCnt + ')' }
  ].map(function (f) {
    return '<button type="button" class="chip' + (adminRatingsFilter === f.id ? ' active' : '') + '" data-admin-rating-filter="' + f.id + '">' + esc(f.label) + '</button>';
  }).join('');

  var cardsHtml = filtered.length
    ? filtered.map(function (ord) {
        var fb = ord.customerFeedback || {};
        var rNum = Math.max(1, Math.min(5, Math.round(Number(fb.rating || 0))));
        var starTxt = '';
        for (var s = 0; s < 5; s++) starTxt += s < rNum ? '★' : '☆';
        var starColor = rNum >= 4 ? '#D97706' : (rNum === 3 ? '#B45309' : '#DC2626');
        var dtStr = fb.submittedAt
          ? new Date(fb.submittedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
          : '';
        var cleanPh = String(ord.customerPhone || '').replace(/\D/g, '');
        var waPh = cleanPh.length === 10 ? ('91' + cleanPh) : cleanPh;
        var tagsHtml = (Array.isArray(fb.tags) && fb.tags.length)
          ? '<div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;">' + fb.tags.map(function (tg) {
              return '<span class="royal-badge" style="font-size:10.5px;">' + esc(tg) + '</span>';
            }).join('') + '</div>'
          : '';
        return (
          '<div class="card" style="padding:13px 14px;' + (rNum <= 2 ? 'border-color:var(--danger-border);' : '') + '">' +
            '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">' +
              '<div style="min-width:0;flex:1;">' +
                '<div style="font-size:14px;font-weight:900;color:var(--black);">' + esc(ord.customerName || 'Customer') + '</div>' +
                '<div style="font-size:11.5px;color:var(--muted);">' + esc(ord.orderId) + ' • +91 ' + esc(cleanPh) + (dtStr ? (' • ' + esc(dtStr)) : '') + '</div>' +
              '</div>' +
              '<div style="text-align:right;flex-shrink:0;">' +
                '<div style="font-size:16px;font-weight:900;color:' + starColor + ';letter-spacing:1px;">' + starTxt + '</div>' +
                '<div style="font-size:11px;font-weight:800;color:var(--muted);">' + rNum + ' / 5</div>' +
              '</div>' +
            '</div>' +
            tagsHtml +
            (fb.comment
              ? '<div style="margin-top:8px;padding:8px 10px;border-radius:9px;background:var(--pearl);border:1px solid var(--border);font-size:12.5px;color:var(--text-secondary);line-height:1.45;">“' + esc(fb.comment) + '”</div>'
              : '') +
            '<div style="display:flex;gap:6px;margin-top:9px;flex-wrap:wrap;">' +
              '<a href="tel:+91' + esc(cleanPh) + '" class="btn btn-primary btn-sm" style="padding:5px 10px;font-size:11.5px;">📞 Call</a>' +
              '<a href="https://wa.me/' + esc(waPh) + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm" style="padding:5px 10px;font-size:11.5px;">💬 WhatsApp</a>' +
            '</div>' +
          '</div>'
        );
      }).join('')
    : '<div class="card" style="text-align:center;padding:28px 16px;color:var(--muted);font-weight:700;font-size:13px;">' +
        (totalCnt === 0
          ? '⭐ No customer ratings yet. Ratings appear here automatically after customers rate delivered orders.'
          : 'No ratings match this star filter.') +
      '</div>';

  return (
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">' +
      '<div style="font-size:17px;font-weight:900;">⭐ Customer Ratings &amp; Feedback</div>' +
      '<button type="button" class="btn btn-subtle btn-sm" data-staff-pull-cloud="1">🔄 Sync</button>' +
    '</div>' +
    '<div class="card card-royal" style="margin-bottom:12px;">' +
      '<div style="display:grid;grid-template-columns:110px 1fr;gap:14px;align-items:center;">' +
        '<div style="text-align:center;padding:8px 6px;border-radius:12px;background:var(--pearl);border:1px solid var(--border);">' +
          '<div style="font-size:30px;font-weight:900;color:#D97706;line-height:1.1;">' + esc(avgStr) + '</div>' +
          '<div style="font-size:14px;color:#F59E0B;margin:2px 0;">★★★★★</div>' +
          '<div style="font-size:11px;font-weight:800;color:var(--muted);">' + totalCnt + ' review' + (totalCnt === 1 ? '' : 's') + '</div>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:5px;">' + barsHtml + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="filter-chips-bar" style="margin-bottom:10px;">' + filterChips + '</div>' +
    '<div style="display:flex;flex-direction:column;gap:10px;">' + cardsHtml + '</div>'
  );
}

document.addEventListener('click', function (e) {
  var rfBtn = e.target.closest('[data-admin-rating-filter]');
  if (rfBtn && state.staffRole === 'admin') {
    adminRatingsFilter = rfBtn.getAttribute('data-admin-rating-filter') || 'ALL';
    renderAdminPortal();
  }
});


/* =========================================================
   ADMIN BROWSE CATEGORIES + ORDER CUSTOMIZER + SAFE CACHE CLEANER HANDLERS
   ========================================================= */
var lastSafeCacheScan = null;

function runSafeFirebaseCacheScan(onDone) {
  var box = document.getElementById('fb-cache-scan-box');
  if (box) {
    box.style.display = 'block';
    box.style.color = 'var(--text-secondary)';
    box.innerHTML = '🔍 Scanning Firebase for safe junk cache (Read-Only)...';
  }
  if (!getFirebaseBaseUrl()) {
    if (box) box.innerHTML = '⚠️ Firebase Database URL is not set.';
    if (onDone) onDone(null);
    return;
  }

  var res = { oldNotifIds: [], orphanPhotoIds: [], hasLegacyConfigCatalog: false, totalOrders: 0 };
  var pending = 4;

  var rawOrders = {};
  var rawNotifs = {};
  var rawPhotos = {};
  var rawCfg = {};

  function finishOne() {
    pending--;
    if (pending > 0) return;

    var nowMs = Date.now();
    var sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    var liveOrderIds = {};
    if (rawOrders && typeof rawOrders === 'object') {
      var oKeys = Object.keys(rawOrders);
      res.totalOrders = oKeys.length;
      for (var i = 0; i < oKeys.length; i++) {
        var oObj = rawOrders[oKeys[i]];
        liveOrderIds[oKeys[i]] = true;
        if (oObj && oObj.orderId) liveOrderIds[oObj.orderId] = true;
      }
    }

    if (rawNotifs && typeof rawNotifs === 'object') {
      var nKeys = Object.keys(rawNotifs);
      for (var n = 0; n < nKeys.length; n++) {
        var nObj = rawNotifs[nKeys[n]];
        if (!nObj) continue;
        var ts = Date.parse(nObj.createdAt || '') || 0;
        if (ts > 0 && (nowMs - ts) > sevenDaysMs) {
          res.oldNotifIds.push(nKeys[n]);
        }
      }
    }

    if (rawPhotos && typeof rawPhotos === 'object') {
      var pKeys = Object.keys(rawPhotos);
      for (var p = 0; p < pKeys.length; p++) {
        var pk = pKeys[p];
        // STRICT WHITELIST PROTECTION: NEVER touch system mirror keys (__sakura_*) or any live order!
        if (!pk || pk.indexOf('__sakura_') === 0) continue;
        if (!liveOrderIds[pk]) {
          res.orphanPhotoIds.push(pk);
        }
      }
    }

    if (rawCfg && typeof rawCfg === 'object' && Array.isArray(rawCfg.catalog) && rawCfg.catalog.length > 0) {
      res.hasLegacyConfigCatalog = true;
    }

    lastSafeCacheScan = res;
    if (box) {
      box.style.display = 'block';
      box.innerHTML =
        '<div style="font-weight:900;color:var(--royal-deep);margin-bottom:4px;">✅ Safe Scan Complete (Zero Business Data Touched)</div>' +
        '<div>• Old notifications (&gt;7 days): <strong>' + res.oldNotifIds.length + '</strong></div>' +
        '<div>• Orphaned deleted-order photos: <strong>' + res.orphanPhotoIds.length + '</strong></div>' +
        '<div>• Stale legacy config catalog copy: <strong>' + (res.hasLegacyConfigCatalog ? 'Yes (will clean)' : 'Already clean') + '</strong></div>' +
        '<div>• Remote phone cache flush: <strong>Ready (forces fresh sync on all phones)</strong></div>' +
        '<div style="margin-top:4px;font-size:11px;color:var(--green);font-weight:800;">🔒 Protected: ' + res.totalOrders + ' Live Orders, All Customers, Ratings, Referrals &amp; Rate List = 0 touched.</div>';
    }
    if (onDone) onDone(res);
  }

  sendDirectFirebase('GET', 'orders', null, function (d, ok) { if (ok && d) rawOrders = d; finishOne(); });
  sendDirectFirebase('GET', 'notifications', null, function (d, ok) { if (ok && d) rawNotifs = d; finishOne(); });
  sendDirectFirebase('GET', 'orderPhotos', null, function (d, ok) { if (ok && d) rawPhotos = d; finishOne(); });
  sendDirectFirebase('GET', 'config', null, function (d, ok) { if (ok && d) rawCfg = d; finishOne(); });
}

function executeSafeFirebaseCacheClean() {
  var box = document.getElementById('fb-cache-scan-box');
  function runWithScan(scan) {
    if (!scan) return;
    if (box) {
      box.style.display = 'block';
      box.innerHTML = '🧹 Cleaning safe junk cache &amp; signaling all phones to refresh...';
    }

    var tasks = [];
    // 1. Delete ONLY >7-day-old notifications
    for (var i = 0; i < scan.oldNotifIds.length; i++) {
      tasks.push({ path: 'notifications/' + encodeURIComponent(scan.oldNotifIds[i]), kind: 'notif' });
    }
    // 2. Delete ONLY orphaned orderPhotos (DOUBLE-GUARDED: never __sakura_* system nodes!)
    for (var j = 0; j < scan.orphanPhotoIds.length; j++) {
      var pk = scan.orphanPhotoIds[j];
      if (pk && pk.indexOf('__sakura_') !== 0) {
        tasks.push({ path: 'orderPhotos/' + encodeURIComponent(pk), kind: 'photo' });
      }
    }
    // 3. Delete ONLY legacy stale config/catalog sub-key (never config/settings or config/pins!)
    if (scan.hasLegacyConfigCatalog) {
      tasks.push({ path: 'config/catalog', kind: 'legacy' });
    }

    var cleanedNotifs = 0, cleanedPhotos = 0, cleanedLegacy = false;
    var idx = 0;

    function nextTask() {
      if (idx >= tasks.length) {
        // 4. Broadcast remote cache-bust timestamp so all Customer/Rider/Vendor phones flush stale caches cleanly!
        var bustIso = new Date().toISOString();
        setLocalCacheBustVer(bustIso);
        clearDeviceSafeCachesOnly(false);
        sendDirectFirebase('PUT', CACHE_BUST_PATH, { updatedAt: bustIso, reason: 'admin_safe_clean' }, function (_, okBust) {
          lastSafeCacheScan = null;
          if (box) {
            box.style.display = 'block';
            box.innerHTML =
              '<div style="font-weight:900;color:var(--green);margin-bottom:4px;">✅ Safe Cache Cleaned Successfully!</div>' +
              '<div>• Old notifications cleared: <strong>' + cleanedNotifs + '</strong></div>' +
              '<div>• Orphaned photo cache cleared: <strong>' + cleanedPhotos + '</strong></div>' +
              '<div>• Legacy config catalog cleared: <strong>' + (cleanedLegacy ? 'Yes' : 'Not needed / Auth protected') + '</strong></div>' +
              '<div>• All phones remote cache-flush signal: <strong>' + (okBust ? 'Sent ✓' : 'Local only') + '</strong></div>' +
              '<div style="margin-top:4px;font-size:11px;color:var(--royal-deep);font-weight:800;">🔒 0 Orders, 0 Customers, 0 Ratings &amp; 0 Rates deleted.</div>';
          }
          showToast('✅ Safe cache cleaned & all phones signaled to refresh!');
        });
        return;
      }
      var t = tasks[idx++];
      sendDirectFirebase('DELETE', t.path, null, function (_, ok) {
        if (ok) {
          if (t.kind === 'notif') cleanedNotifs++;
          else if (t.kind === 'photo') cleanedPhotos++;
          else if (t.kind === 'legacy') cleanedLegacy = true;
        }
        nextTask();
      });
    }

    nextTask();
  }

  if (lastSafeCacheScan) {
    runWithScan(lastSafeCacheScan);
  } else {
    runSafeFirebaseCacheScan(function (scan) {
      if (scan) runWithScan(scan);
    });
  }
}

document.addEventListener('click', function (e) {
  if (state.staffRole !== 'admin') return;

  if (e.target.id === 'admin-toggle-cat-reorder-btn') {
    adminCatReorderMode = !adminCatReorderMode;
    renderAdminPortal();
    return;
  }

  if (e.target.id === 'admin-save-cat-order-btn') {
    writeJSON(KEYS.CATALOG, state.catalog);
    showToast('Syncing custom category order to Firebase...');
    pushCatalogToCloud(function (ok, errMsg) {
      renderAdminPortal();
      showToast(ok ? '✅ Category order synced to all phones!' : ('⚠️ Saved locally — ' + (errMsg || 'Check connection')));
    });
    return;
  }

  var moveTopBtn = e.target.closest('[data-move-cat-top]');
  if (moveTopBtn) {
    e.stopPropagation();
    var idxTop = Number(moveTopBtn.getAttribute('data-move-cat-top'));
    if (idxTop > 0 && idxTop < state.catalog.length) {
      var moved = state.catalog.splice(idxTop, 1)[0];
      state.catalog.unshift(moved);
      adminSelectedCatId = moved.id;
      writeJSON(KEYS.CATALOG, state.catalog);
      pushCatalogToCloud();
      renderAdminPortal();
      showToast('Moved "' + moved.name + '" to #1 Top!');
    }
    return;
  }

  // Clicking a category card in Admin Browse Categories Grid (ignore clicks on inner reorder buttons!)
  var browseCard = e.target.closest('[data-admin-browse-cat]');
  if (browseCard && !e.target.closest('.admin-cat-reorder-btn')) {
    adminSelectedCatId = browseCard.getAttribute('data-admin-browse-cat') || '';
    adminCatalogSearch = '';
    renderAdminPortal();
    if (!adminCatReorderMode) {
      var edEl = document.getElementById('admin-selected-cat-editor');
      if (edEl && edEl.scrollIntoView) {
        try { edEl.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (er) {}
      }
    }
    return;
  }

  if (e.target.id === 'admin-catalog-search-clear') {
    adminCatalogSearch = '';
    renderAdminPortal();
    return;
  }

  if (e.target.id === 'fb-scan-cache-btn') {
    runSafeFirebaseCacheScan();
    return;
  }

  if (e.target.id === 'fb-clean-cache-btn') {
    executeSafeFirebaseCacheClean();
    return;
  }
});

document.addEventListener('input', function (e) {
  if (state.staffRole !== 'admin') return;
  if (e.target && e.target.id === 'admin-catalog-search-input') {
    adminCatalogSearch = e.target.value || '';
    var pos = e.target.selectionStart || adminCatalogSearch.length;
    renderAdminPortal();
    var inp = document.getElementById('admin-catalog-search-input');
    if (inp) {
      inp.focus();
      try { inp.setSelectionRange(pos, pos); } catch (er) {}
    }
  }
});


/* =========================================================
   ADMIN V23.18 ENGINE:
   - Full-Page Order Detail Open/Close
   - HD Bill Photo Draft Preview -> Send / Delete Draft + Delete Sent Bill
   - 2-Step Verification + 30-Second Undo Timer for Admin Cancel & Delete
   - Hourly Express Order Reminder Notifications for Admin
   ========================================================= */
function requestAdminTwoStepOrderAction(actionType, orderId) {
  var ord = state.orders.find(function (o) { return o && o.orderId === orderId; });
  if (!ord) return;
  var isDel = actionType === 'delete';
  var custLbl = esc(ord.customerName || 'Customer') + ' (' + esc(orderId) + ')';
  var chkTxt = isDel
    ? ('I confirm deleting order <strong>' + esc(orderId) + '</strong>. (A 30-second Undo timer will start before permanent deletion)')
    : ('I confirm canceling order <strong>' + esc(orderId) + '</strong>. (A 30-second Undo timer will start before finalizing cancel)');

  openRiderStepConfirmModal({
    title: isDel ? '🛡️ 2-Step Verification: Delete Order' : '🛡️ 2-Step Verification: Cancel Order',
    desc: (isDel ? 'Permanently delete order for ' : 'Cancel order for ') + '<strong>' + custLbl + '</strong>?',
    checklistHtml: '<label style="display:flex;align-items:center;gap:8px;padding:6px 4px;font-size:12.5px;font-weight:800;"><input type="checkbox" data-hv-chk="1" style="width:18px;height:18px;accent-color:var(--red);" /><span>' + chkTxt + '</span></label>',
    requireAllChecked: true,
    okLabel: isDel ? '⏳ Start 30s Delete Timer' : '⏳ Start 30s Cancel Timer',
    onConfirm: function () {
      var m = getAdminPendingActionsMap();
      m[orderId] = {
        type: isDel ? 'delete' : 'cancel',
        executeAt: Date.now() + ADMIN_UNDO_WINDOW_MS
      };
      saveAdminPendingActionsMap(m);
      renderAdminPortal();
      showToast((isDel ? '🗑️ Deleting ' : '✕ Canceling ') + orderId + ' in 30s — tap Undo anytime!');
    }
  });
}

function undoAdminPendingOrderAction(orderId) {
  var m = getAdminPendingActionsMap();
  if (!m || !m[orderId]) return;
  var wasType = m[orderId].type;
  delete m[orderId];
  saveAdminPendingActionsMap(m);
  renderAdminPortal();
  showToast('✅ Undone! Order ' + orderId + ' was NOT ' + (wasType === 'delete' ? 'deleted.' : 'canceled.'));
}

function tickAdminPendingOrderActions() {
  if (state.staffRole !== 'admin') return;
  var m = getAdminPendingActionsMap();
  var keys = Object.keys(m || {});
  if (!keys.length) return;
  var now = Date.now();
  var executedAny = false;
  var changedMap = false;

  for (var i = 0; i < keys.length; i++) {
    var oid = keys[i];
    var entry = m[oid];
    if (!entry || !entry.executeAt) {
      delete m[oid];
      changedMap = true;
      continue;
    }
    if (now >= Number(entry.executeAt)) {
      delete m[oid];
      changedMap = true;
      if (entry.type === 'delete') {
        if (adminActiveOrderId === oid) adminActiveOrderId = null;
        deleteOrderEverywhereById(oid);
        showToast('🗑️ Order ' + oid + ' permanently deleted.');
      } else if (entry.type === 'cancel') {
        cancelOrderById(oid, 'Admin');
        showToast('✕ Order ' + oid + ' canceled.');
      }
      executedAny = true;
    }
  }

  if (changedMap) saveAdminPendingActionsMap(m);
  if (executedAny) {
    renderAdminPortal();
    return;
  }

  var nodes = document.querySelectorAll('[data-admin-undo-sec]');
  for (var n = 0; n < nodes.length; n++) {
    var kOid = nodes[n].getAttribute('data-admin-undo-sec');
    var eObj = m[kOid];
    if (!eObj) { renderAdminPortal(); return; }
    var left = Math.max(1, Math.ceil((Number(eObj.executeAt) - now) / 1000));
    nodes[n].textContent = left + 's';
  }
}

function checkAdminExpressHourlyReminders() {
  if (state.staffRole !== 'admin') return;
  var orders = Array.isArray(state.orders) ? state.orders : [];
  if (!orders.length) return;
  var now = Date.now();
  var ONE_HOUR_MS = 3600000;
  var remindedMap = readJSON(ADMIN_EXPRESS_REMIND_KEY, {});
  var updated = false;

  for (var i = 0; i < orders.length; i++) {
    var o = orders[i];
    if (!o || o.deliveryType !== 'Express') continue;
    if (o.status === 'Delivered' || o.status === 'Cancelled') {
      if (remindedMap[o.orderId]) { delete remindedMap[o.orderId]; updated = true; }
      continue;
    }
    var createdMs = Date.parse(o.createdAt || '') || 0;
    if (!createdMs) continue;
    var elapsedMs = now - createdMs;
    if (elapsedMs < ONE_HOUR_MS) continue;

    var lastRemMs = Number(remindedMap[o.orderId] || 0);
    if ((now - lastRemMs) >= ONE_HOUR_MS) {
      remindedMap[o.orderId] = now;
      updated = true;
      var elapsedHrs = (elapsedMs / ONE_HOUR_MS).toFixed(1);
      var leftHrs = Math.max(0, 24 - (elapsedMs / ONE_HOUR_MS)).toFixed(1);
      showRoleNotification(
        'admin',
        '⚡ Express Hourly Reminder (' + o.orderId + ')',
        (o.customerName || 'Customer') + ' • Status: ' + o.status + ' • ' + elapsedHrs + 'h elapsed (' + leftHrs + 'h left of 24h)',
        { orderId: o.orderId, eventType: 'express_hourly_reminder', fireLocally: true }
      );
    }
  }
  if (updated) writeJSON(ADMIN_EXPRESS_REMIND_KEY, remindedMap);
}

setTimeout(checkAdminExpressHourlyReminders, 3500);
setInterval(checkAdminExpressHourlyReminders, 60000);
setInterval(tickAdminPendingOrderActions, 1000);

document.addEventListener('click', function (e) {
  if (state.staffRole !== 'admin') return;

  if (e.target.closest('#admin-acc-quick-cache-clean-btn')) {
    adminActiveOrderId = null;
    state.adminPage = 'controls';
    state.adminTab = 'cloud';
    closeStaffAccountView();
    renderAdminPortal();
    setTimeout(function () {
      if (typeof executeSafeFirebaseCacheClean === 'function') executeSafeFirebaseCacheClean();
    }, 120);
    return;
  }

  if (e.target.closest('#admin-power-back-to-account-btn')) {
    state.adminTab = 'orders';
    openStaffAccountView();
    adminPowerPanelExpanded = true;
    var box = document.getElementById('admin-power-expand-box');
    var arr = document.getElementById('admin-power-arrow');
    if (box) box.style.display = 'flex';
    if (arr) arr.textContent = '▴';
    return;
  }

  var undoBtn = e.target.closest('[data-admin-undo-action]');
  if (undoBtn) {
    e.stopPropagation();
    undoAdminPendingOrderAction(undoBtn.getAttribute('data-admin-undo-action'));
    return;
  }

  var openOrdCard = e.target.closest('[data-admin-open-order-detail]');
  if (openOrdCard && !e.target.closest('[data-stop-card-open]')) {
    openAdminOrderFullPage(openOrdCard.getAttribute('data-admin-open-order-detail'));
    return;
  }

  if (e.target.closest('[data-admin-close-order-detail]')) {
    adminActiveOrderId = null;
    renderAdminPortal();
    scrollAppToTop();
    return;
  }

  var prevDraftBtn = e.target.closest('[data-admin-preview-bill-draft]');
  if (prevDraftBtn) {
    var pOid = prevDraftBtn.getAttribute('data-admin-preview-bill-draft');
    var dr = pendingAdminBillDrafts[pOid];
    if (dr && dr.dataUrl && typeof openDirectPhotoLightbox === 'function') {
      openDirectPhotoLightbox('📝 Draft HD Bill • ' + pOid, 'Preview before sending to customer', dr.dataUrl);
    }
    return;
  }

  var discDraftBtn = e.target.closest('[data-admin-discard-bill-draft]');
  if (discDraftBtn) {
    var dOid = discDraftBtn.getAttribute('data-admin-discard-bill-draft');
    delete pendingAdminBillDrafts[dOid];
    renderAdminPortal();
    showToast('Bill photo draft deleted.');
    return;
  }

  var sendDraftBtn = e.target.closest('[data-admin-send-bill-draft]');
  if (sendDraftBtn) {
    var sOid = sendDraftBtn.getAttribute('data-admin-send-bill-draft');
    var draft = pendingAdminBillDrafts[sOid];
    var ord = state.orders.find(function (o) { return o && o.orderId === sOid; });
    if (!draft || !draft.dataUrl || !ord) return;

    sendDraftBtn.disabled = true;
    sendDraftBtn.textContent = '⏳ Uploading HD Bill...';
    var sentIso = new Date().toISOString();
    ord.billPhotoDataUrl = draft.dataUrl;
    ord.hasBillPhoto = true;
    ord.billPhotoSentAt = sentIso;
    ord.billPhotoLoadedSentAt = sentIso;
    delete pendingAdminBillDrafts[sOid];
    writeJSON(KEYS.ORDERS, state.orders);

    pushOrderPhotosToCloud(ord, function (okPhoto) {
      pushOrderToCloud(ord, function () {
        var amtHint = (ord.finalBillAmount != null && Number(ord.finalBillAmount) > 0) ? (' • Final Amount: ' + formatINR(ord.finalBillAmount)) : '';
        showRoleNotification('customer', '🧾 Bill Updated (' + sOid + ')', 'Your official HD bill for order ' + sOid + ' is ready to view in Orders.' + amtHint, { orderId: sOid, targetPhone: ord.customerPhone, eventType: 'bill_ready' });
        renderAdminPortal();
        showToast(okPhoto ? '✅ HD Bill sent to customer!' : 'Saved locally — check connection to finish cloud sync.');
      });
    });
    return;
  }

  var delSentBillBtn = e.target.closest('[data-admin-delete-sent-bill]');
  if (delSentBillBtn) {
    var dsOid = delSentBillBtn.getAttribute('data-admin-delete-sent-bill');
    var ordD = state.orders.find(function (o) { return o && o.orderId === dsOid; });
    if (!ordD) return;
    openRiderStepConfirmModal({
      title: '🗑️ Delete Sent Bill Photo?',
      desc: 'Remove the sent bill photo from order <strong>' + esc(dsOid) + '</strong>? Customer will no longer see this bill image until you send a new one.',
      okLabel: '🗑️ Delete Bill Photo',
      onConfirm: function () {
        ordD.billPhotoDataUrl = '';
        ordD.hasBillPhoto = false;
        ordD.billPhotoSentAt = '';
        ordD.billPhotoLoadedSentAt = '';
        writeJSON(KEYS.ORDERS, state.orders);
        pushOrderPhotosToCloud(ordD, function () {
          pushOrderToCloud(ordD);
          renderAdminPortal();
          showToast('🗑️ Sent bill photo deleted.');
        });
      }
    });
    return;
  }
});


/* =========================================================
   ADMIN HIDDEN POWER: MANAGE VENDORS & RIDERS (EDIT NAMES / ADD / REMOVE)
   ========================================================= */
function generateUniqueRiderPin6(existingRiders) {
  var used = {};
  if (state.pins) {
    if (state.pins.admin) used[String(state.pins.admin)] = true;
    if (state.pins.employee) used[String(state.pins.employee)] = true;
  }
  var vList = (typeof getConfiguredVendorsList === 'function') ? getConfiguredVendorsList() : [];
  for (var v = 0; v < vList.length; v++) { if (vList[v] && vList[v].pin) used[String(vList[v].pin)] = true; }
  var rList = Array.isArray(existingRiders) ? existingRiders : getConfiguredRidersList();
  for (var r = 0; r < rList.length; r++) { if (rList[r] && rList[r].pin) used[String(rList[r].pin)] = true; }
  for (var tries = 0; tries < 50; tries++) {
    var cand = String(Math.floor(200000 + Math.random() * 799999));
    if (!used[cand]) return cand;
  }
  return String(Math.floor(100000 + Math.random() * 899999));
}

function createNextRiderSlotAndSync(customName, customPin) {
  var cur = getConfiguredRidersList().slice();
  var maxNum = 0;
  for (var i = 0; i < cur.length; i++) {
    var m = String(cur[i].id || '').match(/(\d+)$/);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10) || 0);
  }
  var nextSeq = Math.max(cur.length + 1, maxNum + 1);
  var newId = 'RDR-' + (nextSeq < 10 ? ('0' + nextSeq) : String(nextSeq));
  while (cur.some(function (x) { return x.id === newId; })) {
    nextSeq++;
    newId = 'RDR-' + (nextSeq < 10 ? ('0' + nextSeq) : String(nextSeq));
  }
  var cleanName = String(customName || '').trim() || ('Rider ' + nextSeq);
  var cleanPin = String(customPin || '').replace(/\D/g, '');
  if (!cleanPin) cleanPin = generateUniqueRiderPin6(cur);
  if (cleanPin.length !== 6) {
    showToast('PIN must be exact 6 digits.');
    return;
  }
  var newRiderObj = { id: newId, name: cleanName, pin: cleanPin, lockedDeviceId: '' };
  cur.push(newRiderObj);
  state.settings.riders = cur;
  state.settings.ridersCustomized = true;
  if (cur.length === 1) {
    state.settings.riderName = cleanName;
    state.pins.rider = cleanPin;
    writeJSON(KEYS.PINS, state.pins);
  }
  if (typeof recordStaffInPermanentLedger === 'function') recordStaffInPermanentLedger('rider', newRiderObj, 'active');
  pushStaffRosterToCloud(function (ok) {
    renderAdminPortal();
    showToast(ok ? ('✅ Added ' + cleanName + ' (Code: SAKURA' + cleanPin + ')!') : ('Added ' + cleanName + ' locally.'));
  });
}

function executeDeleteRiderAccount(drid) {
  var curR = getConfiguredRidersList();
  var removedR = curR.find(function (r) { return r.id === drid; });
  if (!removedR) return;
  if (typeof recordStaffInPermanentLedger === 'function') recordStaffInPermanentLedger('rider', removedR, 'removed');
  if (typeof snapshotAllOrdersToPermanentLedger === 'function') snapshotAllOrdersToPermanentLedger();
  var nextR = curR.filter(function (r) { return r.id !== drid; });
  state.settings.riders = nextR;
  state.settings.ridersCustomized = true;
  if (typeof riderSelfPhotosCache !== 'undefined' && riderSelfPhotosCache && riderSelfPhotosCache[drid]) {
    delete riderSelfPhotosCache[drid];
    writeJSON(KEYS.RIDER_PROFILES_CACHE, riderSelfPhotosCache);
  }
  if (nextR.length > 0) {
    state.settings.riderName = nextR[0].selfName || nextR[0].name;
    state.pins.rider = nextR[0].pin;
    writeJSON(KEYS.PINS, state.pins);
  }
  pushStaffRosterToCloud(function () {
    if (typeof refreshAllTrackedStaffMaps === 'function') refreshAllTrackedStaffMaps();
    renderAdminPortal();
    showToast('🗑️ Rider account "' + (removedR.selfName || removedR.name) + '" deleted & logged out.');
  });
}

function buildAdminRiderVerificationPanelHtml() {
  var riders = getConfiguredRidersList();
  var cardsHtml = riders.length
    ? riders.map(function (r, idx) {
        var st = String(r.verificationStatus || '').toLowerCase();
        var photoSrc = (typeof riderSelfPhotosCache !== 'undefined' && riderSelfPhotosCache[r.id]) || DEFAULT_RIDER_AVATAR_SVG;
        var inviteCode = 'SAKURA' + r.pin;
        var badgeHtml = '';
        if (st === 'verified') {
          badgeHtml = '<span style="font-size:10.5px;font-weight:900;color:var(--green);background:rgba(22,163,74,0.12);border:1px solid rgba(22,163,74,0.35);padding:2px 8px;border-radius:999px;">✅ Verified</span>';
        } else if (st === 'pending') {
          badgeHtml = '<span style="font-size:10.5px;font-weight:900;color:#B45309;background:#FEF3C7;border:1px solid #F59E0B;padding:2px 8px;border-radius:999px;">⏳ Pending</span>';
        } else if (st === 'rejected') {
          badgeHtml = '<span style="font-size:10.5px;font-weight:900;color:var(--red);background:var(--danger-soft);border:1px solid var(--danger-border);padding:2px 8px;border-radius:999px;">❌ Locked</span>';
        } else {
          badgeHtml = '<span style="font-size:10.5px;font-weight:800;color:var(--muted);background:var(--white);border:1px solid var(--border);padding:2px 8px;border-radius:999px;">⚪ Ready for Login</span>';
        }
        var dispName = r.selfName || r.name;
        var dispPhone = r.selfPhone || 'Not uploaded yet';
        return (
          '<div style="padding:11px;border-radius:12px;background:var(--pearl);border:1.5px solid ' + (st === 'pending' ? '#F59E0B' : (st === 'verified' ? 'rgba(22,163,74,0.4)' : 'var(--border)')) + ';margin-bottom:9px;">' +
            '<div style="display:flex;align-items:center;gap:10px;margin-bottom:9px;">' +
              '<img src="' + esc(photoSrc) + '" alt="Rider Photo" style="width:50px;height:50px;border-radius:50%;object-fit:cover;border:2px solid var(--royal);flex-shrink:0;" />' +
              '<div style="flex:1;min-width:0;">' +
                '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
                  '<strong style="font-size:14px;">#' + (idx + 1) + ' • ' + esc(dispName) + '</strong>' +
                  badgeHtml +
                '</div>' +
                '<div style="font-size:11.5px;color:var(--muted);margin-top:2px;">📞 ' + esc(dispPhone) + ' • ' + esc(r.id) + (r.lockedDeviceId ? ' • 📱 Phone Linked' : '') + '</div>' +
                '<div style="display:flex;align-items:center;gap:8px;margin-top:4px;flex-wrap:wrap;">' +
                  '<span style="font-size:11.5px;color:var(--royal-deep);font-weight:900;">Code: <code>' + esc(inviteCode) + '</code></span>' +
                  '<button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px;font-size:10.5px;" data-copy-staff-code="' + esc(inviteCode) + '">📋 Copy</button>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
              (st !== 'verified'
                ? '<button type="button" class="btn btn-royal btn-sm" style="flex:1;padding:8px 10px;font-size:12px;" data-admin-verify-rider="' + esc(r.id) + '">✓ Verify &amp; Open App</button>'
                : '<button type="button" class="btn btn-outline btn-sm" style="flex:1;padding:8px 10px;font-size:12px;border-color:#F59E0B;color:#B45309;" data-admin-reject-rider="' + esc(r.id) + '">🔒 Revoke</button>') +
              (r.lockedDeviceId
                ? '<button type="button" class="btn btn-outline btn-sm" style="padding:8px 10px;font-size:12px;" data-roster-unlock-rider="' + esc(r.id) + '" title="Unlock phone so another phone can use this code">🔓 Unlock</button>'
                : '') +
              '<button type="button" class="btn btn-danger btn-sm" style="padding:8px 11px;font-size:12px;" data-roster-del-rider="' + esc(r.id) + '" title="Delete Rider Account Permanently (Order history stays safe)">🗑️ Delete</button>' +
            '</div>' +
          '</div>'
        );
      }).join('')
    : '<div style="padding:14px;border-radius:12px;background:var(--pearl);border:1px dashed var(--border);text-align:center;font-size:12.5px;color:var(--muted);margin-bottom:10px;">No active rider accounts. Tap <strong>+</strong> above to add a rider ID.</div>';

  return (
    '<div class="card card-royal" style="margin-bottom:14px;">' +
      '<div style="font-size:15px;font-weight:900;margin-bottom:4px;">🛵 Riders Manager &amp; Verification</div>' +
      '<div style="font-size:11.5px;color:var(--muted);margin-bottom:10px;line-height:1.45;">Add multiple riders for multiple phones using <strong>+ / −</strong>, copy their <code>SAKURA</code> invite code, or delete any rider account anytime (order archive stays safe).</div>' +
      '<div class="rider-count-stepper-bar">' +
        '<div>' +
          '<div style="font-size:13px;font-weight:900;color:var(--black);">Total Active Riders</div>' +
          '<div style="font-size:11px;color:var(--muted);">Tap + for new rider ID or − to remove</div>' +
        '</div>' +
        '<div class="rider-count-ctrl">' +
          '<button type="button" class="rider-count-btn is-minus" data-rider-stepper="-1"' + (riders.length === 0 ? ' disabled' : '') + ' aria-label="Remove last rider">−</button>' +
          '<span class="rider-count-val">' + riders.length + '</span>' +
          '<button type="button" class="rider-count-btn" data-rider-stepper="1" aria-label="Add new rider">+</button>' +
        '</div>' +
      '</div>' +
      cardsHtml +
      '<div style="display:grid;grid-template-columns:1.3fr 1fr auto;gap:6px;margin-top:8px;padding-top:10px;border-top:1px dashed var(--border);">' +
        '<input id="rider-tab-new-name" type="text" class="form-input" style="padding:8px 9px;font-size:12.5px;" placeholder="New Rider Name" />' +
        '<input id="rider-tab-new-pin" type="text" inputmode="numeric" maxlength="6" class="form-input" style="padding:8px 9px;font-size:12.5px;" placeholder="PIN (Auto)" />' +
        '<button type="button" id="rider-tab-add-rider-btn" class="btn btn-royal btn-sm" style="white-space:nowrap;">+ Add</button>' +
      '</div>' +
    '</div>'
  );
}

var adminArchiveSearchQuery = '';
var adminArchiveFilter = 'all';

function buildAdminArchiveHtml() {
  var ledger = (typeof getPermanentLedger === 'function') ? getPermanentLedger() : { orders: {}, staffDirectory: {} };
  var allMap = Object.assign({}, ledger.orders || {});
  for (var i = 0; i < (state.orders || []).length; i++) {
    var lo = state.orders[i];
    if (lo && lo.orderId && !allMap[lo.orderId]) {
      allMap[lo.orderId] = {
        orderId: lo.orderId,
        createdAt: lo.createdAt || '',
        status: lo.status || 'Pickup Requested',
        customerName: lo.customerName || '',
        customerPhone: lo.customerPhone || '',
        items: lo.items || [],
        riderId: lo.appointedRiderId || (lo.riderAppointed ? 'RDR-01' : ''),
        riderName: lo.appointedRiderName || '',
        vendorId: lo.assignedEmployeeId || '',
        vendorName: lo.assignedVendorName || (lo.assignedEmployeeId ? getVendorDisplayName(lo.assignedEmployeeId, '') : ''),
        handoverAt: lo.handoverAt || '',
        vendorReadyAt: lo.vendorReadyAt || '',
        shopReturnConfirmedAt: lo.shopReturnConfirmedAt || '',
        deliveredAt: lo.deliveredAt || '',
        events: []
      };
    }
  }

  var list = Object.keys(allMap).map(function (k) { return allMap[k]; }).filter(Boolean);
  list.sort(function (a, b) {
    return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
  });

  var q = String(adminArchiveSearchQuery || '').trim().toLowerCase();
  var filtered = list.filter(function (rec) {
    if (adminArchiveFilter === 'vendor' && !rec.vendorId && !rec.vendorName) return false;
    if (adminArchiveFilter === 'rider' && !rec.riderId && !rec.riderName) return false;
    if (adminArchiveFilter === 'active' && (rec.status === 'Delivered' || rec.status === 'Cancelled')) return false;
    if (!q) return true;
    var itemsText = (rec.items || []).map(function (it) { return it.name || ''; }).join(' ').toLowerCase();
    var hay = [rec.orderId, rec.customerName, rec.customerPhone, rec.vendorId, rec.vendorName, rec.riderId, rec.riderName, rec.status, itemsText].join(' ').toLowerCase();
    return hay.indexOf(q) !== -1;
  });

  var rowsHtml = filtered.length
    ? filtered.slice(0, 80).map(function (rec) {
        var dtStr = rec.createdAt ? new Date(rec.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '';
        var itemsHtml = (rec.items && rec.items.length)
          ? rec.items.map(function (it) { return esc(it.name) + ' × ' + Number(it.qty || 1); }).join(' • ')
          : (rec.pieceCount ? (rec.pieceCount + ' piece(s) pickup') : 'Instant pickup');
        var vBadge = (rec.vendorName || rec.vendorId)
          ? ('<span style="font-size:11px;font-weight:800;color:#1D4ED8;background:rgba(37,99,235,0.10);border:1px solid var(--royal-border);padding:2px 7px;border-radius:6px;">🏭 Vendor: ' + esc(rec.vendorName || rec.vendorId) + '</span>')
          : '';
        var rBadge = (rec.riderName || rec.riderId)
          ? ('<span style="font-size:11px;font-weight:800;color:#15803D;background:rgba(22,163,74,0.10);border:1px solid rgba(22,163,74,0.35);padding:2px 7px;border-radius:6px;">🛵 Rider: ' + esc(rec.riderName || rec.riderId) + '</span>')
          : '';
        var evsHtml = (Array.isArray(rec.events) && rec.events.length)
          ? ('<div style="margin-top:6px;padding-top:6px;border-top:1px dashed var(--border);font-size:10.5px;color:var(--muted);line-height:1.45;">' +
              rec.events.slice(-4).map(function (ev) {
                var t = ev.at ? new Date(ev.at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : '';
                return '• ' + esc(ev.text) + (t ? (' (' + esc(t) + ')') : '');
              }).join('<br/>') +
            '</div>')
          : '';
        return (
          '<div class="card" style="padding:11px 12px;margin-bottom:8px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;">' +
              '<strong style="font-size:13.5px;">' + esc(rec.orderId) + '</strong>' +
              '<span class="status-pill" style="font-size:10.5px;">' + esc(rec.status || '') + '</span>' +
            '</div>' +
            '<div style="font-size:11.5px;color:var(--muted);margin-bottom:5px;">' + esc(rec.customerName || 'Customer') + (rec.customerPhone ? (' • ' + esc(rec.customerPhone)) : '') + (dtStr ? (' • ' + esc(dtStr)) : '') + '</div>' +
            (rec.scheduledPickupLabel ? '<div class="sched-order-pill">📅 Scheduled: ' + esc(rec.scheduledPickupLabel) + '</div>' : '') +
            '<div style="font-size:12px;font-weight:700;color:var(--black);margin-bottom:6px;">👕 ' + itemsHtml + '</div>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;">' + vBadge + rBadge + '</div>' +
            evsHtml +
          '</div>'
        );
      }).join('')
    : '<div class="card" style="text-align:center;padding:22px;color:var(--muted);">No archived records match this filter yet.</div>';

  return (
    '<div class="card card-royal" style="margin-bottom:12px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">' +
        '<div style="font-size:15.5px;font-weight:900;">📜 Permanent Vendor &amp; Rider Archive</div>' +
        '<span class="royal-badge">' + list.length + ' Records</span>' +
      '</div>' +
      '<div style="font-size:11.5px;color:var(--muted);margin-bottom:10px;line-height:1.45;">Permanent immutable ledger of every garment sent to any Vendor or handled by any Rider. <strong>Never deleted</strong> even if a Rider/Vendor is replaced or history is cleared.</div>' +
      '<input id="admin-archive-search" type="text" class="form-input" style="padding:8px 10px;font-size:13px;margin-bottom:8px;" placeholder="Search Vendor, Rider, Order ID, Garment, Customer..." value="' + esc(adminArchiveSearchQuery) + '" />' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
        [
          { k: 'all', l: 'All (' + list.length + ')' },
          { k: 'vendor', l: '🏭 Vendor Garments' },
          { k: 'rider', l: '🛵 Rider Runs' },
          { k: 'active', l: '⏳ In Progress' }
        ].map(function (f) {
          return '<button type="button" class="btn ' + (adminArchiveFilter === f.k ? 'btn-royal' : 'btn-outline') + ' btn-sm" style="padding:5px 10px;font-size:11px;" data-admin-archive-filter="' + f.k + '">' + f.l + '</button>';
        }).join('') +
      '</div>' +
    '</div>' +
    rowsHtml
  );
}

function buildAdminRosterHtml() {
  var vendors = getConfiguredVendorsList();
  var riders = getConfiguredRidersList();

  var vendorRowsHtml = vendors.map(function (v, idx) {
    var isAppointed = !!v.lockedDeviceId;
    var inviteCode = 'SAKURA' + v.pin;
    return (
      '<div style="padding:10px;border-radius:11px;background:var(--pearl);border:1.5px solid ' + (isAppointed ? 'rgba(22,163,74,0.45)' : 'var(--border)') + ';margin-bottom:8px;display:flex;flex-direction:column;gap:7px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
          '<span class="royal-badge" style="font-size:10.5px;">#' + (idx + 1) + ' • ' + esc(v.id) + '</span>' +
          (isAppointed
            ? '<span style="font-size:10.5px;font-weight:900;color:var(--green);">✅ Appointed</span>'
            : '<span style="font-size:10.5px;font-weight:800;color:#B45309;">⚪ Ready for Login</span>') +
        '</div>' +
        '<div style="font-size:11.5px;font-weight:800;color:var(--royal-deep);">Invite Code: <code>' + esc(inviteCode) + '</code></div>' +
        '<div style="display:grid;grid-template-columns:1.4fr 1fr;gap:6px;">' +
          '<input type="text" class="form-input" style="padding:7px 9px;font-size:13px;font-weight:700;" value="' + esc(v.name) + '" placeholder="Vendor / Employee Name" data-roster-vendor-name="' + esc(v.id) + '" />' +
          '<input type="text" inputmode="numeric" maxlength="6" class="form-input" style="padding:7px 9px;font-size:13px;font-weight:800;letter-spacing:1px;" value="' + esc(v.pin) + '" placeholder="6-digit PIN" data-roster-vendor-pin="' + esc(v.id) + '" />' +
        '</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-primary btn-sm" style="flex:1;padding:6px 10px;font-size:11.5px;" data-roster-save-vendor="' + esc(v.id) + '">✓ Save Name &amp; PIN</button>' +
          '<button type="button" class="btn btn-outline btn-sm" style="padding:6px 10px;font-size:11.5px;" data-admin-edit-staff-pin="employee::' + esc(v.id) + '">' + sakuraDropPinHtml(12) + (v.pinLat != null ? ' Edit Pin' : ' Set Pin') + '</button>' +
          (v.pinLat != null ? '<button type="button" class="btn btn-subtle btn-sm" style="padding:6px 9px;font-size:11px;color:var(--red);border-color:var(--danger-border);" data-admin-remove-staff-pin="employee::' + esc(v.id) + '">✕ Pin</button>' : '') +
          '<button type="button" class="btn btn-outline btn-sm" style="padding:6px 10px;font-size:11.5px;" data-copy-staff-code="' + esc(inviteCode) + '">📋 Copy Code</button>' +
          (vendors.length > 1 ? '<button type="button" class="btn btn-subtle btn-sm" style="padding:6px 9px;color:var(--red);border-color:var(--danger-border);" data-roster-del-vendor="' + esc(v.id) + '" title="Remove Vendor">🗑️</button>' : '') +
        '</div>' +
      '</div>'
    );
  }).join('');

  var riderRowsHtml = riders.map(function (r, idx) {
    var isAppointed = !!r.lockedDeviceId;
    var inviteCode = 'SAKURA' + r.pin;
    var st = String(r.verificationStatus || '').toLowerCase();
    return (
      '<div style="padding:10px;border-radius:11px;background:var(--pearl);border:1.5px solid ' + (isAppointed ? 'rgba(22,163,74,0.45)' : 'var(--border)') + ';margin-bottom:8px;display:flex;flex-direction:column;gap:7px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
          '<span class="royal-badge" style="font-size:10.5px;">#' + (idx + 1) + ' • ' + esc(r.id) + '</span>' +
          '<span style="font-size:10.5px;font-weight:900;color:' + (st === 'verified' ? 'var(--green)' : '#B45309') + ';">' +
            (st === 'verified' ? '✅ Verified &amp; Appointed' : (isAppointed ? '⏳ Pending Verification' : '⚪ Ready for Invite')) +
          '</span>' +
        '</div>' +
        '<div style="font-size:11.5px;font-weight:800;color:var(--royal-deep);">Invite Code: <code>' + esc(inviteCode) + '</code></div>' +
        '<div style="display:grid;grid-template-columns:1.4fr 1fr;gap:6px;">' +
          '<input type="text" class="form-input" style="padding:7px 9px;font-size:13px;font-weight:700;" value="' + esc(r.selfName || r.name) + '" placeholder="Rider Name" data-roster-rider-name="' + esc(r.id) + '" />' +
          '<input type="text" inputmode="numeric" maxlength="6" class="form-input" style="padding:7px 9px;font-size:13px;font-weight:800;letter-spacing:1px;" value="' + esc(r.pin) + '" placeholder="6-digit PIN" data-roster-rider-pin="' + esc(r.id) + '" />' +
        '</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-primary btn-sm" style="flex:1;padding:6px 10px;font-size:11.5px;" data-roster-save-rider="' + esc(r.id) + '">✓ Save Name &amp; PIN</button>' +
          '<button type="button" class="btn btn-outline btn-sm" style="padding:6px 10px;font-size:11.5px;" data-admin-edit-staff-pin="rider::' + esc(r.id) + '">' + sakuraDropPinHtml(12) + (r.pinLat != null ? ' Edit Pin' : ' Set Pin') + '</button>' +
          (r.pinLat != null ? '<button type="button" class="btn btn-subtle btn-sm" style="padding:6px 9px;font-size:11px;color:var(--red);border-color:var(--danger-border);" data-admin-remove-staff-pin="rider::' + esc(r.id) + '">✕ Pin</button>' : '') +
          '<button type="button" class="btn btn-outline btn-sm" style="padding:6px 10px;font-size:11.5px;" data-copy-staff-code="' + esc(inviteCode) + '">📋 Copy Code</button>' +
          (isAppointed ? '<button type="button" class="btn btn-outline btn-sm" style="padding:6px 9px;font-size:11px;" data-roster-unlock-rider="' + esc(r.id) + '" title="Unlock Rider Phone">🔓 Unlock</button>' : '') +
          '<button type="button" class="btn btn-danger btn-sm" style="padding:6px 10px;font-size:11px;" data-roster-del-rider="' + esc(r.id) + '" title="Delete Rider Account">🗑️ Delete</button>' +
        '</div>' +
      '</div>'
    );
  }).join('');

  return (
    '<div class="card card-royal" style="margin-bottom:14px;">' +
      '<div style="font-size:15px;font-weight:900;margin-bottom:3px;">🏭 Dry-Cleaning Vendors / Employees (' + vendors.length + ')</div>' +
      '<div style="font-size:11.5px;color:var(--muted);margin-bottom:10px;line-height:1.45;">Send the <strong>SAKURA + 6-digit PIN</strong> invite code. They enter it in Customer Login Referral box. Changing a PIN instantly logs them out &amp; asks for the new 6-digit PIN.</div>' +
      vendorRowsHtml +
      '<div style="display:grid;grid-template-columns:1.3fr 1fr auto;gap:6px;margin-top:8px;">' +
        '<input id="roster-new-vendor-name" type="text" class="form-input" style="padding:8px 9px;font-size:12.5px;" placeholder="New Vendor Name" />' +
        '<input id="roster-new-vendor-pin" type="text" inputmode="numeric" maxlength="6" class="form-input" style="padding:8px 9px;font-size:12.5px;" placeholder="6-digit PIN" />' +
        '<button type="button" id="roster-add-vendor-btn" class="btn btn-royal btn-sm" style="white-space:nowrap;">+ Add</button>' +
      '</div>' +
    '</div>' +

    '<div class="card card-royal">' +
      '<div style="font-size:15px;font-weight:900;margin-bottom:4px;">🛵 Delivery Riders (' + riders.length + ')</div>' +
      '<div style="font-size:11.5px;color:var(--muted);margin-bottom:10px;line-height:1.45;">Use <strong>+ / −</strong> to add or remove riders anytime. Send the <strong>SAKURA + 6-digit PIN</strong> code for each rider phone. Deleting a rider logs them out immediately while keeping order archive safe.</div>' +
      '<div class="rider-count-stepper-bar">' +
        '<div><div style="font-size:13px;font-weight:900;">Rider Slots</div><div style="font-size:11px;color:var(--muted);">Quick add or remove rider account</div></div>' +
        '<div class="rider-count-ctrl">' +
          '<button type="button" class="rider-count-btn is-minus" data-rider-stepper="-1"' + (riders.length === 0 ? ' disabled' : '') + '>−</button>' +
          '<span class="rider-count-val">' + riders.length + '</span>' +
          '<button type="button" class="rider-count-btn" data-rider-stepper="1">+</button>' +
        '</div>' +
      '</div>' +
      (riderRowsHtml || '<div style="padding:12px;border-radius:10px;background:var(--pearl);text-align:center;font-size:12px;color:var(--muted);margin-bottom:8px;">No riders added yet. Tap <strong>+</strong> to create a rider account.</div>') +
      '<div style="display:grid;grid-template-columns:1.3fr 1fr auto;gap:6px;margin-top:8px;">' +
        '<input id="roster-new-rider-name" type="text" class="form-input" style="padding:8px 9px;font-size:12.5px;" placeholder="New Rider Name" />' +
        '<input id="roster-new-rider-pin" type="text" inputmode="numeric" maxlength="6" class="form-input" style="padding:8px 9px;font-size:12.5px;" placeholder="6-digit PIN" />' +
        '<button type="button" id="roster-add-rider-btn" class="btn btn-royal btn-sm" style="white-space:nowrap;">+ Add</button>' +
      '</div>' +
    '</div>'
  );
}

function executePreLaunchBrandNewReset() {
  var pinEl = document.getElementById('admin-prelaunch-pin-input');
  var cbEl = document.getElementById('admin-prelaunch-confirm-cb');
  var staffCbEl = document.getElementById('admin-prelaunch-unlock-staff-cb');
  var stEl = document.getElementById('admin-prelaunch-status-box');
  var resetBtn = document.getElementById('admin-prelaunch-reset-btn');
  var enteredPin = pinEl ? pinEl.value.trim() : '';

  if (enteredPin !== String(state.pins.admin || '')) {
    showToast('❌ Wrong Admin PIN! Relaunch Reset blocked.');
    if (stEl) {
      stEl.style.display = 'block';
      stEl.style.color = 'var(--red)';
      stEl.textContent = '❌ Incorrect 6-digit Admin PIN.';
    }
    return;
  }
  if (!cbEl || !cbEl.checked) {
    showToast('Tick the confirmation checkbox first.');
    if (stEl) {
      stEl.style.display = 'block';
      stEl.style.color = 'var(--red)';
      stEl.textContent = '⚠️ Please tick the confirmation checkbox first.';
    }
    return;
  }

  var includeStaffLogout = !!(staffCbEl && staffCbEl.checked);
  window.__sakuraResetInProgress = true;
  if (resetBtn) { resetBtn.disabled = true; resetBtn.textContent = '⏳ Wiping All Data & Relaunching Brand New...'; }
  if (stEl) {
    stEl.style.display = 'block';
    stEl.style.color = 'var(--royal-deep)';
    stEl.textContent = '⏳ Step 1/3: Collecting all Orders, Customer Accounts, Joining Data, Referrals & Photos...';
  }

  // Step 1: Collect EVERY order key, customer phone, referral code, notification key & non-system photo key
  // from ALL 5 Firebase nodes + local device state so NOTHING survives even without Firebase Auth Secret!
  var orderIdSet = {};
  var phoneSet = {};
  var photoKeySet = {};
  var notifKeySet = {};
  var refKeySet = {};
  var pendingReads = 5;

  function addPhoneVariant(rawPh) {
    if (!rawPh) return;
    var s = String(rawPh).trim();
    if (s) phoneSet[s] = true;
    var n10 = normalizeIndianPhone10(s);
    if (n10) phoneSet[n10] = true;
  }

  if (typeof snapshotAllOrdersToPermanentLedger === 'function') snapshotAllOrdersToPermanentLedger();

  // Seed from local state & archived profiles first
  for (var li = 0; li < (state.orders || []).length; li++) {
    var lo = state.orders[li];
    if (lo && lo.orderId) orderIdSet[lo.orderId] = true;
    if (lo && lo.customerPhone) addPhoneVariant(lo.customerPhone);
  }
  var locCustKeys = Object.keys(state.customers || {});
  for (var lc = 0; lc < locCustKeys.length; lc++) addPhoneVariant(locCustKeys[lc]);
  try {
    var locArch = readJSON('sakura_archived_profiles_v1', {});
    var aKs = Object.keys(locArch || {});
    for (var la = 0; la < aKs.length; la++) addPhoneVariant(aKs[la]);
  } catch (e) {}
  var locRefKeys = Object.keys(state.referrals || {});
  for (var lr = 0; lr < locRefKeys.length; lr++) {
    if (locRefKeys[lr]) refKeySet[locRefKeys[lr]] = true;
  }

  function onReadDone() {
    pendingReads--;
    if (pendingReads > 0) return;

    var orderIds = Object.keys(orderIdSet);
    var phones = Object.keys(phoneSet);
    var photoKeys = Object.keys(photoKeySet);
    var notifKeys = Object.keys(notifKeySet);
    var refKeys = Object.keys(refKeySet);

    if (stEl) {
      stEl.textContent = '⏳ Step 2/3: Deleting ' + orderIds.length + ' order(s), ' + phones.length + ' customer account(s), ' + refKeys.length + ' referral(s), ' + notifKeys.length + ' alert(s) & ' + photoKeys.length + ' photo(s)...';
    }

    var delTasks = [];
    for (var oi = 0; oi < orderIds.length; oi++) {
      delTasks.push({ path: 'orders/' + encodeURIComponent(orderIds[oi]), kind: 'order' });
    }
    for (var ci = 0; ci < phones.length; ci++) {
      delTasks.push({ path: 'customers/' + encodeURIComponent(phones[ci]), kind: 'customer' });
    }
    for (var pi = 0; pi < photoKeys.length; pi++) {
      if (photoKeys[pi] && photoKeys[pi].indexOf('__sakura_') !== 0) {
        delTasks.push({ path: 'orderPhotos/' + encodeURIComponent(photoKeys[pi]), kind: 'photo' });
      }
    }
    for (var ri = 0; ri < refKeys.length; ri++) {
      delTasks.push({ path: 'referrals/' + encodeURIComponent(refKeys[ri]), kind: 'ref' });
    }
    for (var ni = 0; ni < notifKeys.length; ni++) {
      delTasks.push({ path: 'notifications/' + encodeURIComponent(notifKeys[ni]), kind: 'notif' });
    }
    // Root node sweeps (succeeds where rules allow)
    delTasks.push({ path: 'referrals', kind: 'sweep' });
    delTasks.push({ path: 'notifications', kind: 'sweep' });
    delTasks.push({ path: 'riderLive', kind: 'sweep' });
    delTasks.push({ path: 'orders', kind: 'sweep' });
    delTasks.push({ path: 'customers', kind: 'sweep' });

    var deletedOrdersCnt = 0;
    var deletedCustCnt = 0;
    var deletedPhotosCnt = 0;
    var idx = 0;

    function runNextDel() {
      if (idx >= delTasks.length) {
        if (stEl) stEl.textContent = '⏳ Step 3/3: Broadcasting Brand New Relaunch signal to Admin, Rider, Vendor & ALL Customer phones...';

        // Optionally unlock all Vendor/Rider phone locks (keeps their Names & 6-digit PINs 100% safe!)
        if (includeStaffLogout) {
          state.settings.vendors = getConfiguredVendorsList().map(function (v) {
            return { id: v.id, name: v.name, pin: v.pin, lockedDeviceId: '' };
          });
          state.settings.riders = getConfiguredRidersList().map(function (r) {
            return { id: r.id, name: r.name, pin: r.pin, lockedDeviceId: '' };
          });
          writeJSON(KEYS.SETTINGS, state.settings);
        }

        // Wipe ALL local user/customer/order/referral/notification/rider data on Admin's phone too
        // (Admin stays cleanly in Admin Portal, now showing 0 Orders, 0 Customers, 0 Referrals, 0 Alerts!)
        adminActiveOrderId = null;
        state.adminHomeDetail = null;
        pendingAdminBillDrafts = {};
        if (typeof wipeLocalUserDataToNeutral === 'function') {
          wipeLocalUserDataToNeutral(false, true);
        }

        var resetIso = new Date().toISOString();
        setLocalFullResetVer(resetIso);
        setLocalCacheBustVer(resetIso);
        window.__sakuraLatestKnownResetAt = resetIso;

        // Broadcast remote FULL RELAUNCH RESET signal so EVERY phone auto-wipes & becomes 100% Brand New!
        var resetPayload = {
          resetAt: resetIso,
          wipeCustomers: true,
          wipeStaffNonAdmin: includeStaffLogout
        };
        sendDirectFirebase('PUT', FULL_RESET_PATH, resetPayload, function (_, okSig) {
          sendDirectFirebase('PUT', CACHE_BUST_PATH, { updatedAt: resetIso, reason: 'full_relaunch_brand_new' }, function () {});
          pushCatalogToCloud();
          pushStaffRosterToCloud();

          window.__sakuraResetInProgress = false;
          window.__sakuraLastRelaunchSummaryHtml =
            '✅ <strong>Brand New Relaunch Complete!</strong><br/>' +
            '• Wiped from Firebase &amp; Admin: <strong>' + deletedOrdersCnt + ' order(s)</strong>, <strong>' + deletedCustCnt + ' customer account(s)</strong>, <strong>' + deletedPhotosCnt + ' photo(s)</strong> + all referrals, ratings &amp; notifications.<br/>' +
            '• All Phones Remote Reset Signal: <strong>' + (okSig ? 'Sent ✓ (Admin, Rider, Vendor &amp; Customer phones now Brand New!)' : 'Saved locally — connect online to broadcast') + '</strong><br/>' +
            '• 🔒 <strong>100% Safe:</strong> Excel Rate List, Discounts, Category Order, Shop Pin, Logo, Settings, PINs &amp; Staff Names.';

          // Immediately re-render Admin Portal so Customer Directory (0), Referrals (0), Topbar (0), Home (0) all show Brand New!
          if (typeof syncAdminBottomNavUI === 'function') syncAdminBottomNavUI();
          if (typeof renderAdminPortal === 'function') renderAdminPortal();
          showToast('🚀 Relaunch Complete! App is now 100% Brand New for everyone!');
        });
        return;
      }

      var t = delTasks[idx++];
      sendDirectFirebase('DELETE', t.path, null, function (_, ok) {
        if (ok) {
          if (t.kind === 'order') deletedOrdersCnt++;
          else if (t.kind === 'customer') deletedCustCnt++;
          else if (t.kind === 'photo') deletedPhotosCnt++;
        }
        runNextDel();
      });
    }
    runNextDel();
  }

  sendDirectFirebase('GET', 'orders', null, function (ordMap, okO) {
    if (okO && ordMap && typeof ordMap === 'object') {
      var oks = Object.keys(ordMap);
      for (var i = 0; i < oks.length; i++) {
        orderIdSet[oks[i]] = true;
        var oObj = ordMap[oks[i]];
        if (oObj && oObj.orderId) orderIdSet[oObj.orderId] = true;
        if (oObj && oObj.customerPhone) addPhoneVariant(oObj.customerPhone);
      }
    }
    onReadDone();
  });

  sendDirectFirebase('GET', 'customers', null, function (custMap, okC) {
    if (okC && custMap && typeof custMap === 'object') {
      var cks = Object.keys(custMap);
      for (var i = 0; i < cks.length; i++) addPhoneVariant(cks[i]);
    }
    onReadDone();
  });

  sendDirectFirebase('GET', 'referrals', null, function (refMap, okR) {
    if (okR && refMap && typeof refMap === 'object') {
      var rks = Object.keys(refMap);
      for (var i = 0; i < rks.length; i++) {
        refKeySet[rks[i]] = true;
        var rObj = refMap[rks[i]];
        if (rObj && rObj.ownerPhone) addPhoneVariant(rObj.ownerPhone);
        if (rObj && Array.isArray(rObj.invitedUsers)) {
          for (var u = 0; u < rObj.invitedUsers.length; u++) {
            if (rObj.invitedUsers[u] && rObj.invitedUsers[u].phone) addPhoneVariant(rObj.invitedUsers[u].phone);
          }
        }
      }
    }
    onReadDone();
  });

  sendDirectFirebase('GET', 'notifications', null, function (ntfMap, okN) {
    if (okN && ntfMap && typeof ntfMap === 'object') {
      var nks = Object.keys(ntfMap);
      for (var i = 0; i < nks.length; i++) {
        notifKeySet[nks[i]] = true;
        var nObj = ntfMap[nks[i]];
        if (nObj && nObj.targetPhone) addPhoneVariant(nObj.targetPhone);
      }
    }
    onReadDone();
  });

  sendDirectFirebase('GET', 'orderPhotos', null, function (photoMap, okP) {
    if (okP && photoMap && typeof photoMap === 'object') {
      var pks = Object.keys(photoMap);
      for (var i = 0; i < pks.length; i++) {
        if (pks[i] && pks[i].indexOf('__sakura_') !== 0) {
          photoKeySet[pks[i]] = true;
        }
      }
    }
    onReadDone();
  });
}

document.addEventListener('click', function (e) {
  if (state.staffRole !== 'admin') return;

  if (e.target.closest('#admin-prelaunch-reset-btn')) {
    executePreLaunchBrandNewReset();
    return;
  }

  var svV = e.target.closest('[data-roster-save-vendor]');
  if (svV) {
    var vid = svV.getAttribute('data-roster-save-vendor');
    var inp = document.querySelector('[data-roster-vendor-name="' + vid + '"]');
    var pinInp = document.querySelector('[data-roster-vendor-pin="' + vid + '"]');
    var newName = inp ? inp.value.trim() : '';
    var newPin = pinInp ? pinInp.value.replace(/\D/g, '') : '';
    if (!newName) { showToast('Enter a valid vendor name.'); return; }
    if (newPin.length !== 6) { showToast('Vendor PIN must be exact 6 digits.'); return; }
    var vendorPinChanged = false;
    var list = getConfiguredVendorsList().map(function (v) {
      if (v.id !== vid) return v;
      if (String(v.pin) !== newPin) vendorPinChanged = true;
      return Object.assign({}, v, {
        name: newName,
        pin: newPin,
        lockedDeviceId: vendorPinChanged ? '' : (v.lockedDeviceId || ''),
        pinUpdatedAt: vendorPinChanged ? new Date().toISOString() : (v.pinUpdatedAt || '')
      });
    });
    if (typeof recordStaffInPermanentLedger === 'function') recordStaffInPermanentLedger('employee', { id: vid, name: newName }, 'active');
    state.settings.vendors = list;
    if (list.length && list[0].id === vid) {
      state.pins.employee = newPin;
      writeJSON(KEYS.PINS, state.pins);
    }
    pushStaffRosterToCloud(function (ok) {
      renderAdminPortal();
      showToast(ok ? ('✅ Vendor "' + newName + '" & PIN synced!') : 'Saved locally — check connection.');
    });
    return;
  }

  var ulV = e.target.closest('[data-roster-unlock-vendor]');
  if (ulV) {
    var uvid = ulV.getAttribute('data-roster-unlock-vendor');
    state.settings.vendors = getConfiguredVendorsList().map(function (v) {
      return v.id === uvid ? { id: v.id, name: v.name, pin: v.pin, lockedDeviceId: '' } : v;
    });
    pushStaffRosterToCloud(function () {
      renderAdminPortal();
      showToast('🔓 Vendor device unlocked! Ready for login on a new phone.');
    });
    return;
  }

  var delV = e.target.closest('[data-roster-del-vendor]');
  if (delV) {
    var dvid = delV.getAttribute('data-roster-del-vendor');
    var vList = getConfiguredVendorsList();
    if (vList.length <= 1) { showToast('At least 1 vendor must remain.'); return; }
    var removedV = vList.find(function (v) { return v.id === dvid; });
    if (removedV && typeof recordStaffInPermanentLedger === 'function') recordStaffInPermanentLedger('employee', removedV, 'removed');
    if (typeof snapshotAllOrdersToPermanentLedger === 'function') snapshotAllOrdersToPermanentLedger();
    state.settings.vendors = vList.filter(function (v) { return v.id !== dvid; });
    pushStaffRosterToCloud(function () {
      renderAdminPortal();
      showToast('Vendor removed & synced.');
    });
    return;
  }

  if (e.target.id === 'roster-add-vendor-btn') {
    var nvInp = document.getElementById('roster-new-vendor-name');
    var nvPinInp = document.getElementById('roster-new-vendor-pin');
    var nvName = nvInp ? nvInp.value.trim() : '';
    var nvPin = nvPinInp ? nvPinInp.value.replace(/\D/g, '') : '';
    if (!nvName) { showToast('Enter a vendor name first.'); return; }
    if (!nvPin) nvPin = String(Math.floor(100000 + Math.random() * 899999));
    if (nvPin.length !== 6) { showToast('PIN must be exact 6 digits.'); return; }
    var curV = getConfiguredVendorsList().slice();
    curV.push({ id: 'VENDOR-' + String(Date.now()).slice(-4), name: nvName, pin: nvPin, lockedDeviceId: '' });
    state.settings.vendors = curV;
    pushStaffRosterToCloud(function (ok) {
      renderAdminPortal();
      showToast(ok ? ('✅ Added "' + nvName + '" (PIN: ' + nvPin + ') & synced!') : 'Added locally.');
    });
    return;
  }

  var svR = e.target.closest('[data-roster-save-rider]');
  if (svR) {
    var rid = svR.getAttribute('data-roster-save-rider');
    var rInp = document.querySelector('[data-roster-rider-name="' + rid + '"]');
    var rPinInp = document.querySelector('[data-roster-rider-pin="' + rid + '"]');
    var rNewName = rInp ? rInp.value.trim() : '';
    var rNewPin = rPinInp ? rPinInp.value.replace(/\D/g, '') : '';
    if (!rNewName) { showToast('Enter a valid rider name.'); return; }
    if (rNewPin.length !== 6) { showToast('Rider PIN must be exact 6 digits.'); return; }
    var riderPinChanged = false;
    var rList = getConfiguredRidersList().map(function (r) {
      if (r.id !== rid) return r;
      if (String(r.pin) !== rNewPin) riderPinChanged = true;
      return Object.assign({}, r, {
        name: rNewName,
        selfName: r.selfName ? rNewName : '',
        pin: rNewPin,
        lockedDeviceId: riderPinChanged ? '' : (r.lockedDeviceId || ''),
        pinUpdatedAt: riderPinChanged ? new Date().toISOString() : (r.pinUpdatedAt || '')
      });
    });
    if (typeof recordStaffInPermanentLedger === 'function') recordStaffInPermanentLedger('rider', { id: rid, name: rNewName }, 'active');
    state.settings.riders = rList;
    if (rList.length && rList[0].id === rid) {
      state.settings.riderName = rNewName;
      state.pins.rider = rNewPin;
      writeJSON(KEYS.PINS, state.pins);
    }
    pushStaffRosterToCloud(function (ok) {
      renderAdminPortal();
      showToast(ok ? ('✅ Rider "' + rNewName + '" & PIN synced!') : 'Saved locally.');
    });
    return;
  }

  var ulR = e.target.closest('[data-roster-unlock-rider]');
  if (ulR) {
    var urid = ulR.getAttribute('data-roster-unlock-rider');
    state.settings.riders = getConfiguredRidersList().map(function (r) {
      return r.id === urid ? Object.assign({}, r, { lockedDeviceId: '' }) : r;
    });
    state.settings.ridersCustomized = true;
    pushStaffRosterToCloud(function () {
      renderAdminPortal();
      showToast('🔓 Rider device unlocked! Ready for login on a new phone.');
    });
    return;
  }

  var stepBtn = e.target.closest('[data-rider-stepper]');
  if (stepBtn) {
    var delta = parseInt(stepBtn.getAttribute('data-rider-stepper') || '0', 10);
    if (delta > 0) {
      createNextRiderSlotAndSync('', '');
    } else if (delta < 0) {
      var listNow = getConfiguredRidersList();
      if (!listNow.length) { showToast('No rider accounts to remove.'); return; }
      var lastR = listNow[listNow.length - 1];
      openRiderStepConfirmModal({
        title: '🗑️ Delete Rider Account?',
        desc: 'Remove <strong>' + esc(lastR.selfName || lastR.name) + ' (' + esc(lastR.id) + ')</strong>? Their phone will be logged out immediately. Order history stays 100% safe in Archive.',
        okLabel: '🗑️ Yes, Delete Rider',
        onConfirm: function () { executeDeleteRiderAccount(lastR.id); }
      });
    }
    return;
  }

  var delR = e.target.closest('[data-roster-del-rider]');
  if (delR) {
    var drid = delR.getAttribute('data-roster-del-rider');
    var curR = getConfiguredRidersList();
    var targetDel = curR.find(function (r) { return r.id === drid; });
    if (!targetDel) return;
    openRiderStepConfirmModal({
      title: '🗑️ Delete Rider Account?',
      desc: 'Delete <strong>' + esc(targetDel.selfName || targetDel.name) + ' (' + esc(targetDel.id) + ')</strong>? This immediately revokes their login access. Past order records remain safe in Permanent Archive.',
      okLabel: '🗑️ Yes, Delete Account',
      onConfirm: function () { executeDeleteRiderAccount(drid); }
    });
    return;
  }

  if (e.target.id === 'roster-add-rider-btn') {
    var nrInp = document.getElementById('roster-new-rider-name');
    var nrPinInp = document.getElementById('roster-new-rider-pin');
    var nrName = nrInp ? nrInp.value.trim() : '';
    var nrPin = nrPinInp ? nrPinInp.value.replace(/\D/g, '') : '';
    createNextRiderSlotAndSync(nrName, nrPin);
    return;
  }

  if (e.target.id === 'rider-tab-add-rider-btn') {
    var rtNameInp = document.getElementById('rider-tab-new-name');
    var rtPinInp = document.getElementById('rider-tab-new-pin');
    var rtName = rtNameInp ? rtNameInp.value.trim() : '';
    var rtPin = rtPinInp ? rtPinInp.value.replace(/\D/g, '') : '';
    createNextRiderSlotAndSync(rtName, rtPin);
    return;
  }
});


/* =========================================================
   ADMIN v23.32 HANDLERS: RIDER VERIFICATION, COPY CODE & PERMANENT ARCHIVE
   ========================================================= */
document.addEventListener('input', function (e) {
  if (e.target && e.target.id === 'admin-archive-search') {
    adminArchiveSearchQuery = e.target.value || '';
    var pos = e.target.selectionStart || adminArchiveSearchQuery.length;
    renderAdminPortal();
    var inp = document.getElementById('admin-archive-search');
    if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (er) {} }
  }
});

document.addEventListener('click', function (e) {
  var archF = e.target.closest('[data-admin-archive-filter]');
  if (archF) {
    adminArchiveFilter = archF.getAttribute('data-admin-archive-filter') || 'all';
    renderAdminPortal();
    return;
  }

  var copyCodeBtn = e.target.closest('[data-copy-staff-code]');
  if (copyCodeBtn) {
    var codeVal = copyCodeBtn.getAttribute('data-copy-staff-code') || '';
    if (codeVal) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(codeVal).then(function () {
          showToast('📋 Copied invite code: ' + codeVal);
        }).catch(function () {
          showToast('Invite Code: ' + codeVal);
        });
      } else {
        showToast('Invite Code: ' + codeVal);
      }
    }
    return;
  }

  var verBtn = e.target.closest('[data-admin-verify-rider]');
  if (verBtn) {
    var vrId = verBtn.getAttribute('data-admin-verify-rider');
    var targetR = null;
    state.settings.riders = getConfiguredRidersList().map(function (r) {
      if (r.id !== vrId) return r;
      var updated = Object.assign({}, r, {
        name: r.selfName || r.name,
        verificationStatus: 'verified',
        verifiedAt: new Date().toISOString()
      });
      targetR = updated;
      return updated;
    });
    if (targetR) {
      state.settings.riderName = targetR.selfName || targetR.name;
      if (targetR.selfPhone) state.settings.riderPhone = targetR.selfPhone;
      if (typeof riderSelfPhotosCache !== 'undefined' && riderSelfPhotosCache[targetR.id]) {
        state.settings.riderPhoto = riderSelfPhotosCache[targetR.id];
      }
      if (typeof recordStaffInPermanentLedger === 'function') recordStaffInPermanentLedger('rider', targetR, 'verified');
    }
    pushStaffRosterToCloud(function () {
      renderAdminPortal();
      showToast('✅ Rider verified! Their Rider Portal is now unlocked.');
    });
    return;
  }

  var rejBtn = e.target.closest('[data-admin-reject-rider]');
  if (rejBtn) {
    var rrId = rejBtn.getAttribute('data-admin-reject-rider');
    state.settings.riders = getConfiguredRidersList().map(function (r) {
      if (r.id !== rrId) return r;
      return Object.assign({}, r, { verificationStatus: 'rejected' });
    });
    pushStaffRosterToCloud(function () {
      renderAdminPortal();
      showToast('Rider access locked / sent back for re-verification.');
    });
    return;
  }
});


/* =========================================================
   ADMIN PERMANENT STAFF MAP PINS MANAGEMENT (EDIT / REMOVE) (v23.39)
   ========================================================= */
function buildAdminPinnedStaffMapListHtml() {
  var pinned = (typeof getAllPinnedStaffLocations === 'function') ? getAllPinnedStaffLocations() : [];
  var rowsHtml = pinned.length
    ? pinned.map(function (p) {
        var roleTag = (p.role === 'rider') ? '🛵 Rider' : '🏭 Vendor';
        return (
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 10px;border-radius:10px;background:var(--pearl);border:1px solid var(--border);margin-bottom:6px;flex-wrap:wrap;">' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="font-size:13px;font-weight:900;">' + sakuraDropPinHtml(13) + ' ' + esc(p.label) + ' <span class="royal-badge" style="font-size:10px;margin-left:4px;">' + roleTag + '</span></div>' +
              '<div style="font-size:11px;color:var(--muted);margin-top:2px;">' + (p.phone ? ('📞 ' + esc(p.phone) + ' • ') : '') + p.lat.toFixed(5) + ', ' + p.lng.toFixed(5) + (p.addressText ? (' • ' + esc(p.addressText)) : '') + '</div>' +
            '</div>' +
            '<div style="display:flex;gap:6px;flex-shrink:0;">' +
              '<button type="button" class="btn btn-outline btn-sm" style="padding:5px 9px;font-size:11px;" data-admin-edit-staff-pin="' + esc(p.role + '::' + p.id) + '">✏️ Edit</button>' +
              '<button type="button" class="btn btn-subtle btn-sm" style="padding:5px 9px;font-size:11px;color:var(--red);border-color:var(--danger-border);" data-admin-remove-staff-pin="' + esc(p.role + '::' + p.id) + '">🗑️ Remove</button>' +
            '</div>' +
          '</div>'
        );
      }).join('')
    : '<div style="font-size:12px;color:var(--muted);padding:8px 0;">No Vendor/Rider map pins saved yet. Vendors &amp; Riders can pin their location in their Settings, or you can set/edit pins in Manage Vendors &amp; Riders.</div>';

  return (
    '<div class="card card-royal" style="margin-bottom:14px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
        '<div style="font-size:14px;font-weight:900;">' + sakuraDropPinHtml(14) + ' Pinned Vendors &amp; Riders on Map (' + pinned.length + ')</div>' +
      '</div>' +
      rowsHtml +
    '</div>'
  );
}

document.addEventListener('click', function (e) {
  var editBtn = e.target.closest('[data-admin-edit-staff-pin]');
  if (editBtn) {
    var parts = String(editBtn.getAttribute('data-admin-edit-staff-pin') || '').split('::');
    if (parts.length === 2 && typeof openStaffProfileEditModal === 'function') {
      openStaffProfileEditModal(parts[0], parts[1], true);
    }
    return;
  }
  var remBtn = e.target.closest('[data-admin-remove-staff-pin]');
  if (remBtn) {
    var rParts = String(remBtn.getAttribute('data-admin-remove-staff-pin') || '').split('::');
    if (rParts.length !== 2) return;
    var rRole = rParts[0];
    var rId = rParts[1];
    if (rRole === 'rider') {
      state.settings.riders = getConfiguredRidersList().map(function (r) {
        return r.id === rId ? Object.assign({}, r, { pinLat: null, pinLng: null, pinMapsUrl: '', locationPinnedAt: '' }) : r;
      });
    } else {
      state.settings.vendors = getConfiguredVendorsList().map(function (v) {
        return v.id === rId ? Object.assign({}, v, { pinLat: null, pinLng: null, pinMapsUrl: '', locationPinnedAt: '' }) : v;
      });
    }
    pushStaffRosterToCloud(function () {
      if (typeof refreshAllTrackedStaffMaps === 'function') refreshAllTrackedStaffMaps();
      renderAdminPortal();
      showToast('🗑️ Location pin removed from Admin & Rider maps.');
    });
    return;
  }
});
