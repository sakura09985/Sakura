'use strict';
/* Sakura Dry Cleaners — Blinkit-Style Rider Portal (./js/rider.js v22) */
/* =========================================================
   RIDER PORTAL: FULL-SCREEN LIVE MAP + SINGLE / MULTI-ORDER TRIP + 15-DAY HISTORY
   ========================================================= */
var riderFullMapInst = null;
var RIDER_VIEW_MODE_KEY = 'sakura_rider_view_mode_v1';
var riderViewMode = (function () {
  try {
    var saved = localStorage.getItem(RIDER_VIEW_MODE_KEY);
    return saved === 'map' ? 'map' : 'list';
  } catch (e) {
    return 'list';
  }
})();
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
    syncNativeNotificationConfig();
    showRoleNotification('admin', '🔴 Rider Duty OFF', (state.staffMemberName || 'Rider') + ' (' + (state.staffMemberId || (state.staffMemberId || 'RDR-01')) + ') went off duty.', { orderId: '__RIDER_DUTY__', eventType: 'rider_duty_off' });
    renderRiderPortal();
    showToast(tRider('r_duty_off'));
    return;
  }
  showToast(tRider('r_gps_checking'));
  acquireDeviceGpsOnce(
    function (fix) {
      publishRiderLiveCoords(fix.lat, fix.lng, { accuracy: fix.accuracy, speed: fix.speed });
      startContinuousRiderLiveLocation((state.riderLive && state.riderLive.orderId) || '', (state.staffMemberId || 'RDR-01'));
      syncNativeNotificationConfig();
      showRoleNotification('admin', '🟢 Rider Duty ON', (state.staffMemberName || 'Rider') + ' (' + (state.staffMemberId || (state.staffMemberId || 'RDR-01')) + ') is now on duty.', { orderId: '__RIDER_DUTY__', eventType: 'rider_duty_on' });
      triggerRiderDutyGreenFlash();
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

function getRiderStartCoords() {
  var rl = state.riderLive || {};
  if (rl.lat != null && rl.lng != null && !isNaN(Number(rl.lat)) && !isNaN(Number(rl.lng))) {
    return { lat: Number(rl.lat), lng: Number(rl.lng), isLive: true };
  }
  return {
    lat: Number(state.settings.shopLat || 29.3854421),
    lng: Number(state.settings.shopLng || 76.9487159),
    isLive: false
  };
}

function buildSakuraReturnMapUrl() {
  var shopLat = Number(state.settings.shopLat || 29.3854421);
  var shopLng = Number(state.settings.shopLng || 76.9487159);
  return 'https://www.google.com/maps/dir/?api=1&destination=' + shopLat + ',' + shopLng + '&travelmode=driving';
}

function buildCustomerDirectMapUrl(ord) {
  if (ord && ord.lat != null && ord.lng != null && !isNaN(Number(ord.lat)) && !isNaN(Number(ord.lng))) {
    return 'https://www.google.com/maps/dir/?api=1&destination=' + Number(ord.lat) + ',' + Number(ord.lng) + '&travelmode=driving';
  }
  if (ord && ord.addressText) {
    return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(ord.addressText) + '&travelmode=driving';
  }
  return (ord && ord.mapsUrl) ? ord.mapsUrl : 'https://maps.google.com';
}

function getRiderVendorLockState(ord) {
  if (!ord) return null;
  if (ord.status === 'Delivered' || ord.status === 'Cancelled') return null;
  if (ord.shopReturnConfirmed) return null;
  if (ord.handoverConfirmed) {
    // Stage 1: Rider handed over, Vendor has NOT clicked Confirm Receipt yet
    if (!ord.vendorReceived) return 'awaiting_receipt';
    // Stage 2: Vendor confirmed receipt, waiting for Vendor to mark Ready/Done
    if (!ord.vendorReadyAt) return 'in_processing';
    return null;
  }
  if ((ord.vendorReceived || ord.status === 'In Processing') && !(ord.vendorReadyAt || ord.status === 'Ready for Delivery')) {
    return 'in_processing';
  }
  return null;
}

function isOrderWaitingForVendorDone(ord) {
  return !!getRiderVendorLockState(ord);
}

function isOrderGoingBackToSakura(ord) {
  if (!ord) return false;
  return (ord.status === 'Picked Up' || ord.status === 'In Processing') && !ord.shopReturnConfirmed;
}

function getSmartOrderMapLink(ord) {
  if (isOrderGoingBackToSakura(ord)) {
    return { url: buildSakuraReturnMapUrl(), label: tRider('r_map_sakura'), isReturn: true };
  }
  return { url: buildCustomerDirectMapUrl(ord), label: tRider('r_map'), isReturn: false };
}

function buildGoogleMapsMultiTripUrls(selectedOrders) {
  var ref = getRiderStartCoords();

  // Extract and deduplicate selected customer stops (never force Sakura Shop into the route)
  var coordStops = [];
  var addrOnlyStops = [];
  var seenTokens = {};
  for (var idx = 0; idx < (selectedOrders || []).length; idx++) {
    var o = selectedOrders[idx];
    if (!o) continue;
    var hasCoord = (o.lat != null && o.lng != null && !isNaN(Number(o.lat)) && !isNaN(Number(o.lng)));
    var latNum = hasCoord ? Number(o.lat) : null;
    var lngNum = hasCoord ? Number(o.lng) : null;
    var stopToken = hasCoord
      ? (latNum.toFixed(6) + ',' + lngNum.toFixed(6))
      : String(o.addressText || '').trim();
    if (!stopToken) continue;
    var dedupKey = hasCoord
      ? (latNum.toFixed(4) + ',' + lngNum.toFixed(4))
      : stopToken.toLowerCase();
    if (seenTokens[dedupKey]) continue;
    seenTokens[dedupKey] = true;
    var item = { ord: o, lat: latNum, lng: lngNum, token: stopToken };
    if (hasCoord) coordStops.push(item);
    else addrOnlyStops.push(item);
  }

  // Chain stops smartly from Rider's LIVE current GPS location (nearest next stop first)
  var orderedStops = [];
  var curLat = ref.lat;
  var curLng = ref.lng;
  while (coordStops.length > 0) {
    var bestIdx = 0;
    var bestDist = Infinity;
    for (var k = 0; k < coordStops.length; k++) {
      var d = computeDistanceKm(curLat, curLng, coordStops[k].lat, coordStops[k].lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = k;
      }
    }
    var picked = coordStops.splice(bestIdx, 1)[0];
    orderedStops.push(picked);
    curLat = picked.lat;
    curLng = picked.lng;
  }
  for (var a = 0; a < addrOnlyStops.length; a++) {
    orderedStops.push(addrOnlyStops[a]);
  }

  var trips = [];
  // Omitting `origin` tells Google Maps to start directly from Rider's LIVE current location!
  // Up to 10 customer stops per link (max 9 waypoints + 1 final customer destination, NO Sakura Shop added)
  for (var i = 0; i < orderedStops.length; i += 10) {
    var chunk = orderedStops.slice(i, i + 10);
    var lastStop = chunk[chunk.length - 1];
    var destToken = lastStop.lat != null ? lastStop.token : encodeURIComponent(lastStop.token);
    var url = 'https://www.google.com/maps/dir/?api=1&destination=' + destToken;
    if (chunk.length > 1) {
      var wpRaw = chunk.slice(0, chunk.length - 1).map(function (c) {
        return c.lat != null ? c.token : encodeURIComponent(c.token);
      }).join('%7C');
      url += '&waypoints=' + wpRaw;
    }
    url += '&travelmode=driving';
    trips.push({ url: url, count: chunk.length, startNum: i + 1, endNum: i + chunk.length });
  }
  return trips;
}

function recordRiderMultiTripLaunch() {
  var unpicked = getUnpickedLiveOrdersForMap();
  var chosen = unpicked.filter(function (o) { return riderTripSelectedIds.indexOf(o.orderId) !== -1; });
  if (!chosen.length) return;
  for (var i = 0; i < chosen.length; i++) {
    if (!chosen[i].riderAppointed) {
      chosen[i].riderAppointed = true;
      chosen[i].riderAppointedAt = new Date().toISOString();
      pushOrderToCloud(chosen[i]);
    }
  }
  writeJSON(KEYS.ORDERS, state.orders);
  startContinuousRiderLiveLocation(chosen[0].orderId, (state.staffMemberId || 'RDR-01'));
  showRoleNotification('admin', '🛣️ Rider Started Trip (' + chosen.length + ' stops)', 'Rider opened Google Maps route for ' + chosen.length + ' pickup stop(s) from current location.', { orderId: chosen[0].orderId, eventType: 'rider_trip' });
  setTimeout(function () {
    renderRiderMapBottomOverlay();
  }, 220);
}

function renderRiderMapBottomOverlay() {
  var box = document.getElementById('rider-fs-bottom-box');
  if (!box) return;
  var unpicked = getUnpickedLiveOrdersForMap();

  riderTripSelectedIds = riderTripSelectedIds.filter(function (id) {
    return unpicked.some(function (o) { return o.orderId === id; });
  });

  if (riderTripMode) {
    var selOrders = unpicked.filter(function (o) { return riderTripSelectedIds.indexOf(o.orderId) !== -1; });
    var trips = selOrders.length ? buildGoogleMapsMultiTripUrls(selOrders) : [];
    var multiButtons = '';
    if (selOrders.length > 0 && trips.length > 0) {
      if (trips.length === 1) {
        multiButtons =
          '<div style="margin-top:8px;">' +
            '<a href="' + esc(trips[0].url) + '" target="_blank" rel="noopener" class="btn btn-royal btn-block btn-sm" style="padding:10px 10px;font-size:12.5px;text-decoration:none;text-align:center;" data-rider-launch-trip="0">' + esc(tRider('r_trip_open_maps')) + '</a>' +
          '</div>';
      } else {
        multiButtons = '<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">' +
          trips.map(function (t, idx) {
            return '<a href="' + esc(t.url) + '" target="_blank" rel="noopener" class="btn btn-royal btn-block btn-sm" style="padding:9px 10px;font-size:12px;text-decoration:none;text-align:center;" data-rider-launch-trip="' + idx + '">🗺️ ' + esc(tRider('r_trip_part')) + ' ' + (idx + 1) + ' (' + t.startNum + '–' + t.endNum + ') — Google Maps</a>';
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
    var singleMapUrl = buildCustomerDirectMapUrl(selOrd);
    var refStart = getRiderStartCoords();
    var dKm = (selOrd.lat != null && selOrd.lng != null) ? computeDistanceKm(refStart.lat, refStart.lng, Number(selOrd.lat), Number(selOrd.lng)).toFixed(2) : null;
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
  var pts = [];

  riderFullMapInst.setMarker('shop', shopLat, shopLng,
    '<div style="width:28px;height:28px;border-radius:50%;background:#0A0A0E;border:2.5px solid #D4AF37;display:flex;align-items:center;justify-content:center;font-size:14px;box-shadow:0 3px 10px rgba(0,0,0,0.45);">🌸</div>',
    14, 14, 'Sakura');

  if (state.riderLive && state.riderLive.lat != null && state.riderLive.lng != null) {
    var rLat = Number(state.riderLive.lat);
    var rLng = Number(state.riderLive.lng);
    pts.push({ lat: rLat, lng: rLng });
    riderFullMapInst.setMarker('rider_self', rLat, rLng,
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

  if (!pts.length) pts.push({ lat: shopLat, lng: shopLng });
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
  var startPt = getRiderStartCoords();
  riderFullMapInst = createSakuraSlippyMap('rider-fullscreen-map-box', {
    lat: startPt.lat,
    lng: startPt.lng,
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
var RIDER_GEOFENCE_CUSTOMER_M = 150;
var RIDER_GEOFENCE_SHOP_M = 150;
var activeRiderFlowOrderId = null;
var riderFlowDamageMode = {};
var riderHandoverVendorPick = {};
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
  // Fast-path: match computeRiderGeofenceState's 90s freshness window so an unlocked slider ALWAYS passes cleanly!
  var rl = state.riderLive || {};
  var updMs = rl.updatedAt ? Date.parse(rl.updatedAt) : 0;
  if (rl.lat != null && rl.lng != null && updMs > 0 && (Date.now() - updMs) <= 120000) {
    var curDistM = Math.round(computeDistanceKm(Number(rl.lat), Number(rl.lng), Number(targetLat), Number(targetLng)) * 1000);
    if (curDistM <= maxM) {
      if (onAllowed) onAllowed({ lat: Number(rl.lat), lng: Number(rl.lng), accuracy: rl.accuracy || 15, distM: curDistM });
      return;
    }
  }

  // Otherwise fetch fresh device GPS (using native bridge + geolocation fallback so it works cleanly at doorsteps)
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
    { allowNetworkFallback: false, strictGpsOnly: false, userInitiated: true }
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
  var unlockedLbl = cfg.unlockedLabel || cfg.label;
  var lockedLbl = cfg.lockedLabel || tRider('bp_slide_locked');
  return (
    '<div class="bp-swipe-track' + toneCls + lockCls + '" data-bp-swipe="1" data-swipe-action="' + esc(cfg.action) + '" data-order-id="' + esc(cfg.orderId || '') + '" data-swipe-extra="' + esc(cfg.extra || '') + '" data-swipe-locked="' + (locked ? '1' : '0') + '" data-unlocked-label="' + esc(unlockedLbl) + '" data-locked-label="' + esc(lockedLbl) + '" data-locked-msg="' + esc(cfg.lockedMsg || tRider('bp_geo_too_far_toast')) + '">' +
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
  function fetchIfNeeded(forceNow) {
    if (window.__sakuraSwipeDragging || window.__sakuraSwipeBusy) return;
    var modal = document.getElementById('modal-rider-flow');
    if (!modal || !modal.classList.contains('open')) {
      stopRiderFlowGpsWatch();
      return;
    }
    // Only poll GPS if this modal step actually shows a live geofence radar card!
    if (!document.getElementById('bp-live-geo-card')) return;
    var rl = state.riderLive || {};
    var ageMs = rl.updatedAt ? (Date.now() - Date.parse(rl.updatedAt)) : 999999;
    if (!forceNow && ageMs < 6000) {
      updateRiderFlowGeofenceInPlace();
      return;
    }
    acquireDeviceGpsOnce(function (fix) {
      if (fix && fix.source !== 'network') {
        publishRiderLiveCoords(fix.lat, fix.lng, { accuracy: fix.accuracy, speed: fix.speed });
      }
    }, function () {}, { allowNetworkFallback: false });
  }
  fetchIfNeeded(true);
  riderFlowGpsPollTimer = setInterval(function () { fetchIfNeeded(false); }, 6000);
}

function updateRiderFlowGeofenceInPlace() {
  if (window.__sakuraSwipeDragging || window.__sakuraSwipeBusy) return;
  var modal = document.getElementById('modal-rider-flow');
  if (!modal || !modal.classList.contains('open')) return;
  var card = document.getElementById('bp-live-geo-card');
  if (!card) return;
  var latStr = card.getAttribute('data-geo-lat');
  var lngStr = card.getAttribute('data-geo-lng');
  var maxM = Number(card.getAttribute('data-geo-max') || RIDER_GEOFENCE_CUSTOMER_M);
  if (!latStr || !lngStr) return;

  var geo = computeRiderGeofenceState(Number(latStr), Number(lngStr), maxM);
  card.classList.toggle('unlocked', geo.inside);
  card.classList.toggle('no-gps', !geo.hasGps);
  var headEl = document.getElementById('bp-live-geo-head');
  var fillEl = document.getElementById('bp-live-geo-fill');
  var subEl = document.getElementById('bp-live-geo-sub');
  if (headEl) {
    headEl.style.color = geo.inside ? '#15803D' : (!geo.hasGps ? 'var(--red)' : '#B45309');
    headEl.textContent = !geo.hasGps
      ? ('⚠️ ' + tRider('bp_geo_no_gps'))
      : (geo.inside ? ('✅ ' + geo.distLabel + ' • ' + tRider('bp_geo_at_spot')) : ('🔒 ' + geo.distLabel + ' ' + tRider('bp_geo_away')));
  }
  if (fillEl) fillEl.style.width = geo.pct + '%';
  if (subEl && geo.hasGps) {
    subEl.textContent = geo.inside ? tRider('bp_geo_unlocked') : (maxM === RIDER_GEOFENCE_SHOP_M ? tRider('bp_geo_locked_shop') : tRider('bp_geo_locked_cust'));
  }

  // Smoothly unlock/lock slider or Shop Return button IN-PLACE without wiping modal DOM!
  var body = document.getElementById('rider-flow-body');
  if (!body) return;
  var track = body.querySelector('[data-bp-swipe="1"]');
  if (track) {
    var shouldLock = !geo.inside;
    track.setAttribute('data-swipe-locked', shouldLock ? '1' : '0');
    track.classList.toggle('locked', shouldLock);
    var thumbEl = track.querySelector('.bp-swipe-thumb');
    var lblEl = track.querySelector('.bp-swipe-label');
    if (thumbEl) thumbEl.textContent = shouldLock ? '🔒' : '»';
    if (lblEl) {
      lblEl.textContent = shouldLock
        ? (track.getAttribute('data-locked-label') || tRider('bp_slide_locked'))
        : (track.getAttribute('data-unlocked-label') || lblEl.textContent);
    }
  }
  var shopBtn = body.querySelector('[data-confirm-shop-return]');
  if (shopBtn) {
    shopBtn.classList.toggle('btn-royal', geo.inside);
    shopBtn.classList.toggle('btn-subtle', !geo.inside);
    shopBtn.textContent = geo.inside ? tRider('r_step_5b_btn') : tRider('bp_slide_locked_shop');
  }
}

window.__sakuraOnRiderGpsTick = function () {
  if (state.staffRole !== 'rider') return;
  refreshRiderFullMapInPlace();
  updateRiderFlowGeofenceInPlace();
};

function openRiderFlowModal(orderId) {
  var ordCheck = state.orders.find(function (o) { return o && o.orderId === orderId; });
  var vLock = getRiderVendorLockState(ordCheck);
  if (vLock === 'awaiting_receipt') {
    showToast(tRider('r_vendor_not_received_msg'));
    return;
  }
  if (vLock === 'in_processing') {
    showToast('⏳ In Processing');
    return;
  }
  clearRiderSwipeLocks();
  activeRiderFlowOrderId = orderId;
  if (!riderFlowDamageMode[orderId]) riderFlowDamageMode[orderId] = 'none';
  try {
    renderRiderFlowModalContent();
  } catch (err) {
    showToast('Refreshing order view...');
  }
  openModal('modal-rider-flow');
  startRiderFlowGpsWatch();
}

function clearRiderSwipeLocks() {
  window.__sakuraSwipeBusy = false;
  window.__sakuraSwipeDragging = false;
  if (window.__sakuraSwipeWatchdog) {
    clearTimeout(window.__sakuraSwipeWatchdog);
    window.__sakuraSwipeWatchdog = null;
  }
}

function executeBlinkitSwipeAction(action, oid, extra) {
  var ord = state.orders.find(function (o) { return o && o.orderId === oid; });
  if (!ord) {
    clearRiderSwipeLocks();
    return;
  }

  function finishSwipeUi() {
    clearRiderSwipeLocks();
    try { renderRiderFlowModalContent(); } catch (err1) {}
    try { renderRiderPortal(); } catch (err2) {}
  }

  if (action === 'appoint') {
    ord.riderAppointed = true;
    ord.riderAppointedAt = new Date().toISOString();
    ord.assignedRiderId = state.staffMemberId || 'RDR-01';
    ord.assignedRiderName = state.staffMemberName || 'Rider';
    writeJSON(KEYS.ORDERS, state.orders);
    pushOrderToCloud(ord);
    startContinuousRiderLiveLocation(oid, (state.staffMemberId || 'RDR-01'));
    showRoleNotification('admin', '🛵 Rider Started Pickup (' + oid + ')', 'Rider started pickup for ' + oid + '.', { orderId: oid, eventType: 'rider_appoint' });
    finishSwipeUi();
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
      finishSwipeUi();
    }, function (_, errMsg) {
      clearRiderSwipeLocks();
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
    finishSwipeUi();
    showToast(oid + ' • ' + tRider('st_picked_up'));
    return;
  }

  if (action === 'start_delivery') {
    ord.outForDelivery = true;
    ord.outForDeliveryAt = new Date().toISOString();
    if (ord.status !== 'Delivered' && ord.status !== 'Cancelled') ord.status = 'Ready for Delivery';
    writeJSON(KEYS.ORDERS, state.orders);
    pushOrderToCloud(ord);
    startContinuousRiderLiveLocation(oid, (state.staffMemberId || 'RDR-01'));
    showRoleNotification('customer', '🛵 Out for Delivery (' + oid + ')', 'Your Sakura rider is on the way to deliver your cleaned garments! Track live in the app.', { orderId: oid, targetPhone: ord.customerPhone, eventType: 'out_for_delivery' });
    showRoleNotification('admin', '🛵 Rider Out for Delivery (' + oid + ')', 'Rider started final doorstep delivery for ' + oid + '.', { orderId: oid, eventType: 'out_for_delivery' });
    finishSwipeUi();
    showToast(tRider('r_out_for_del_toast'));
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
      finishSwipeUi();
      showToast(tRider('bp_del_arrived_toast'));
    }, function (_, errMsg) {
      clearRiderSwipeLocks();
      showToast(errMsg || tRider('bp_geo_too_far_toast'));
      renderRiderFlowModalContent();
    });
    return;
  }

  if (action === 'delivered') {
    // Arrival GPS geofence was already verified in Step 6A (delivery_arrived), so complete delivery immediately without indoor GPS glitches!
    ord.status = 'Delivered';
    ord.deliveredAt = new Date().toISOString();
    ord.outForDelivery = false;
    writeJSON(KEYS.ORDERS, state.orders);
    pushOrderToCloud(ord);
    if (state.riderLive && state.riderLive.orderId === oid) {
      state.riderLive.orderId = '';
      state.riderLive.updatedAt = new Date().toISOString();
      writeJSON(RIDER_LIVE_KEY, state.riderLive);
      fbRequest('PUT', 'riderLive', state.riderLive);
    }
    if (typeof updateFloatingRiderTrackerBar === 'function') updateFloatingRiderTrackerBar();
    showRoleNotification('customer', '✅ Order Delivered (' + oid + ')', 'Your order ' + oid + ' has been delivered! Tap to rate your Sakura experience.', { orderId: oid, targetPhone: ord.customerPhone, eventType: 'order_delivered' });
    showRoleNotification('admin', '✅ Order Delivered (' + oid + ')', 'Rider delivered order ' + oid + ' (GPS verified).', { orderId: oid });
    stopRiderFlowGpsWatch();
    finishSwipeUi();
    showToast(oid + ' • ' + tRider('st_delivered'));
    return;
  }

  clearRiderSwipeLocks();
}

function initBlinkitSwipeSliders(container) {
  if (!container) return;
  var tracks = container.querySelectorAll('[data-bp-swipe="1"]');
  for (var i = 0; i < tracks.length; i++) {
    (function (track) {
      var thumb = track.querySelector('.bp-swipe-thumb');
      var fill = track.querySelector('.bp-swipe-fill');
      var lbl = track.querySelector('.bp-swipe-label');
      if (!thumb || !fill) return;
      var dragging = false;
      var triggered = false;
      var activePointerId = null;
      var startX = 0;
      var baseOffset = 0;
      var curDx = 0;
      var maxDx = 0;

      function isLocked() { return track.getAttribute('data-swipe-locked') === '1'; }

      function beginDrag(clientX) {
        if (triggered || window.__sakuraSwipeBusy) return false;
        if (isLocked()) {
          try { if (navigator.vibrate) navigator.vibrate([30, 40, 30]); } catch (e) {}
          showToast(track.getAttribute('data-locked-msg') || tRider('bp_geo_too_far_toast'));
          return false;
        }
        var rect = track.getBoundingClientRect();
        maxDx = Math.max(40, Math.round(rect.width - 54));
        startX = clientX;
        // If finger starts slightly past the thumb on the track, keep thumb smoothly following without cutting off max reach
        var relX = clientX - rect.left;
        baseOffset = (relX > 56 && relX < rect.width * 0.55) ? Math.min(maxDx * 0.35, relX - 30) : 0;
        curDx = baseOffset;
        dragging = true;
        window.__sakuraSwipeDragging = true;
        thumb.style.transition = 'none';
        fill.style.transition = 'none';
        if (baseOffset > 0) {
          thumb.style.transform = 'translate3d(' + curDx + 'px, 0, 0)';
          fill.style.width = (52 + curDx) + 'px';
        }
        return true;
      }

      function moveDrag(clientX) {
        if (!dragging || triggered) return;
        curDx = Math.max(0, Math.min(maxDx, baseOffset + (clientX - startX)));
        thumb.style.transform = 'translate3d(' + curDx + 'px, 0, 0)';
        fill.style.width = (52 + curDx) + 'px';
      }

      function endDrag() {
        if (!dragging) return;
        dragging = false;
        activePointerId = null;
        window.__sakuraSwipeDragging = false;
        if (!triggered && maxDx > 0 && curDx >= maxDx * 0.56) {
          triggered = true;
          window.__sakuraSwipeBusy = true;
          if (window.__sakuraSwipeWatchdog) clearTimeout(window.__sakuraSwipeWatchdog);
          window.__sakuraSwipeWatchdog = setTimeout(function () {
            if (window.__sakuraSwipeBusy) {
              clearRiderSwipeLocks();
              try { renderRiderFlowModalContent(); } catch (e) {}
            }
          }, 5500);
          track.classList.add('busy');
          thumb.style.transition = 'transform 0.12s ease';
          thumb.style.transform = 'translate3d(' + maxDx + 'px, 0, 0)';
          fill.style.width = '100%';
          thumb.textContent = '✓';
          if (lbl) lbl.textContent = '✓ ...';
          try { if (navigator.vibrate) navigator.vibrate(55); } catch (e) {}
          var act = track.getAttribute('data-swipe-action');
          var oid = track.getAttribute('data-order-id');
          var ext = track.getAttribute('data-swipe-extra');
          setTimeout(function () { executeBlinkitSwipeAction(act, oid, ext); }, 80);
        } else if (!triggered) {
          thumb.style.transition = 'transform 0.2s ease';
          fill.style.transition = 'width 0.2s ease';
          thumb.style.transform = 'translate3d(0px, 0, 0)';
          fill.style.width = '52px';
        }
      }

      if (window.PointerEvent) {
        track.addEventListener('pointerdown', function (ev) {
          if (ev.button != null && ev.button !== 0) return;
          if (!beginDrag(ev.clientX)) return;
          activePointerId = ev.pointerId;
          try { track.setPointerCapture(ev.pointerId); } catch (e) {}
          ev.preventDefault();
        });
        track.addEventListener('pointermove', function (ev) {
          if (!dragging || (activePointerId !== null && ev.pointerId !== activePointerId)) return;
          ev.preventDefault();
          moveDrag(ev.clientX);
        });
        track.addEventListener('pointerup', function (ev) {
          if (activePointerId !== null && ev.pointerId !== activePointerId) return;
          try { track.releasePointerCapture(ev.pointerId); } catch (e) {}
          endDrag();
        });
        track.addEventListener('pointercancel', function (ev) {
          if (activePointerId !== null && ev.pointerId !== activePointerId) return;
          endDrag();
        });
      } else {
        track.addEventListener('touchstart', function (ev) {
          if (ev.touches.length === 1 && beginDrag(ev.touches[0].clientX)) {
            ev.preventDefault();
          }
        }, { passive: false });
        track.addEventListener('touchmove', function (ev) {
          if (dragging && ev.touches.length === 1) {
            ev.preventDefault();
            moveDrag(ev.touches[0].clientX);
          }
        }, { passive: false });
        track.addEventListener('touchend', endDrag);
        track.addEventListener('touchcancel', endDrag);

        track.addEventListener('mousedown', function (ev) {
          if (ev.button !== 0) return;
          ev.preventDefault();
          if (!beginDrag(ev.clientX)) return;
          var mm = function (e2) { moveDrag(e2.clientX); };
          var mu = function () {
            window.removeEventListener('mousemove', mm);
            window.removeEventListener('mouseup', mu);
            endDrag();
          };
          window.addEventListener('mousemove', mm);
          window.addEventListener('mouseup', mu);
        });
      }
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
  var rMapTarget = buildCustomerDirectMapUrl(ord);
  var smartMap = getSmartOrderMapLink(ord);
  var shopLat = Number(state.settings.shopLat || 29.3854421);
  var shopLng = Number(state.settings.shopLng || 76.9487159);
  var shopNavUrl = buildSakuraReturnMapUrl();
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
  else if (isShopReturnDone) activeStepIdx = 4;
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
        '<a href="' + esc(smartMap.url) + '" target="_blank" rel="noopener" class="btn ' + (smartMap.isReturn ? 'btn-royal' : 'btn-outline') + ' btn-sm">' + esc(smartMap.label) + '</a>' +
      '</div>' +
    '</div>';

  var stepHtml = '';
  if (isDelivered) {
    stepHtml =
      '<div class="bp-delivered-celebration">' +
        '<div class="bp-deliv-check">✓</div>' +
        '<div style="font-size:17px;font-weight:900;color:#15803D;margin-bottom:4px;">' + esc(tRider('r_done_msg')) + '</div>' +
        '<div style="font-size:12px;color:var(--muted);margin-bottom:14px;">Customer has been notified &amp; live tracking stopped.</div>' +
        '<button type="button" class="btn btn-royal rider-step-big-btn" style="background:#0C831F;border-color:#0C831F;" data-close-modal="modal-rider-flow">' + esc(tRider('r_with_vendor_close_btn')) + '</button>' +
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
        unlockedLabel: tRider('bp_slide_arrived'),
        lockedLabel: tRider('bp_slide_locked'),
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
    var vendorsList = typeof getConfiguredVendorsList === 'function' ? getConfiguredVendorsList() : [{ id: 'VENDOR-01', name: 'Chauhan' }, { id: 'VENDOR-02', name: 'Vendor 2' }];
    var pickedVId = riderHandoverVendorPick[ord.orderId] || ord.assignedEmployeeId || (vendorsList[0] ? vendorsList[0].id : 'VENDOR-01');
    if (!vendorsList.some(function (v) { return v.id === pickedVId; }) && vendorsList.length) {
      pickedVId = vendorsList[0].id;
    }
    riderHandoverVendorPick[ord.orderId] = pickedVId;

    var vendorPickerHtml =
      '<div style="font-size:12px;font-weight:800;color:var(--muted);margin:10px 0 6px;">' + esc(tRider('r_step_5_choose_vendor')) + '</div>' +
      '<div class="rider-vendor-pick-grid">' +
        vendorsList.map(function (v) {
          var isSelV = v.id === pickedVId;
          return '<button type="button" class="rider-vendor-pick-btn' + (isSelV ? ' active' : '') + '" data-rider-pick-vendor="' + esc(ord.orderId + '::' + v.id) + '">' +
            '<span style="font-size:15px;">🏭</span>' +
            '<span>' + esc(v.name) + '</span>' +
          '</button>';
        }).join('') +
      '</div>';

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
      vendorPickerHtml +
      '<button type="button" class="btn btn-primary rider-step-big-btn" data-confirm-employee-handover="' + esc(ord.orderId) + '">' + esc(tRider('r_step_5_btn')) + '</button>';
  } else if (!isShopReturnDone) {
    var vLockModal = getRiderVendorLockState(ord);
    if (vLockModal) {
      var lockMsgModal = (vLockModal === 'awaiting_receipt') ? tRider('r_vendor_not_received_msg') : '⏳ In Processing';
      var lockColModal = (vLockModal === 'awaiting_receipt') ? '#B45309' : 'var(--royal-deep)';
      var lockBgModal = (vLockModal === 'awaiting_receipt') ? '#FEF3C7' : 'var(--pearl)';
      var lockBdModal = (vLockModal === 'awaiting_receipt') ? '#F59E0B' : 'var(--border)';
      stepHtml =
        '<div style="padding:16px 14px;border-radius:12px;background:' + lockBgModal + ';border:1.5px solid ' + lockBdModal + ';text-align:center;margin-bottom:10px;">' +
          '<div style="font-size:15px;font-weight:900;color:' + lockColModal + ';">' + esc(lockMsgModal) + '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-subtle rider-step-big-btn" data-close-modal="modal-rider-flow">' + esc(tRider('r_with_vendor_close_btn')) + '</button>';
    } else {
      // Vendor marked Ready -> Rider can pick up cleaned garments from Vendor ANYWHERE (NO Sakura Shop geofence!)
      var vName5b = typeof getVendorDisplayName === 'function' ? getVendorDisplayName(ord.assignedEmployeeId, ord.assignedVendorName) : (ord.assignedEmployeeId || 'Vendor');
      stepHtml =
        '<div style="font-size:13.5px;font-weight:800;margin-bottom:8px;">' + esc(tRider('r_step_5b_title')) + '</div>' +
        '<div style="padding:10px 12px;border-radius:11px;background:rgba(22,163,74,0.10);border:1.5px solid #16A34A;margin-bottom:10px;font-size:12.5px;font-weight:800;color:var(--green);">' +
          '✅ ' + esc(tRider('r_step_5b_ready_banner')) + ' <strong>' + esc(vName5b) + '</strong>' +
        '</div>' +
        '<button type="button" class="btn btn-royal rider-step-big-btn" data-confirm-shop-return="' + esc(ord.orderId) + '">' +
          esc(tRider('r_step_5b_btn')) +
        '</button>';
    }
  } else if (!ord.outForDelivery && !isDelArrived) {
    // Step 5C: Rider explicitly starts Final Delivery to Customer (Customer live tracking unlocks ONLY after this!)
    stepHtml =
      '<div style="font-size:13.5px;font-weight:800;margin-bottom:8px;">' + esc(tRider('r_step_5c_title')) + '</div>' +
      '<div style="padding:10px 12px;border-radius:11px;background:var(--royal-soft);border:1.5px solid var(--royal-border);margin-bottom:10px;font-size:12px;font-weight:700;color:var(--royal-deep);">' +
        esc(tRider('r_step_5c_hint')) +
      '</div>' +
      buildBlinkitSwipeSliderHtml({
        action: 'start_delivery',
        orderId: ord.orderId,
        label: tRider('bp_slide_start_delivery'),
        unlockedLabel: tRider('bp_slide_start_delivery'),
        locked: false
      });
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
        unlockedLabel: tRider('bp_slide_del_arrived'),
        lockedLabel: tRider('bp_slide_locked'),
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
    stepHtml =
      payBoxHtml +
      '<div style="font-size:13.5px;font-weight:800;margin-bottom:10px;">' + esc(tRider('r_step_6_title')) + '</div>' +
      buildBlinkitSwipeSliderHtml({
        action: 'delivered',
        orderId: ord.orderId,
        label: tRider('bp_slide_delivered'),
        unlockedLabel: tRider('bp_slide_delivered'),
        locked: false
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
      var cardMap = getSmartOrderMapLink(ord);
      var itemsCount = getOrderTotalPiecesCount(ord);
      var started = !!(ord.riderAppointed || ord.status !== 'Pickup Requested');
      var isDelivered = ord.status === 'Delivered';
      var vendorLockState = getRiderVendorLockState(ord);
      var statusLabel = vendorLockState === 'awaiting_receipt'
        ? tRider('r_status_await_recv')
        : (vendorLockState === 'in_processing' ? 'In Processing' : translateStatusForRole(ord.status, 'rider'));
      var distPill = (ord.lat != null && ord.lng != null)
        ? '<span class="bp-dist-badge">📍 ' + esc(formatDistanceMeters(computeDistanceKm(refLat, refLng, Number(ord.lat), Number(ord.lng)) * 1000)) + '</span>'
        : '';
      var collectAmt = ord.finalBillAmount != null && Number(ord.finalBillAmount) > 0 ? Number(ord.finalBillAmount) : 0;
      var payTag = collectAmt > 0
        ? (ord.paymentStatus === 'Paid'
            ? '<div style="font-size:11.5px;font-weight:800;color:var(--green);margin-bottom:6px;">✅ ' + esc(tRider('r_paid_already')) + ' • ' + formatINR(collectAmt) + '</div>'
            : '<div style="font-size:12px;font-weight:900;color:#B45309;margin-bottom:6px;">💰 ' + esc(tRider('r_collect_cash_lbl')) + ': ' + formatINR(collectAmt) + '</div>')
        : '';

      var actionAreaHtml = '';
      if (isDelivered) {
        actionAreaHtml = ord.deliveredAt
          ? '<div style="font-size:11.5px;color:var(--green);font-weight:800;">✅ ' + esc(new Date(ord.deliveredAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })) + '</div>'
          : '';
      } else if (vendorLockState === 'awaiting_receipt') {
        actionAreaHtml =
          '<div style="width:100%;padding:11px 12px;border-radius:10px;background:#FEF3C7;border:1.5px solid #F59E0B;color:#92400E;font-size:13px;font-weight:900;text-align:center;">' + esc(tRider('r_vendor_not_received_msg')) + '</div>';
      } else if (vendorLockState === 'in_processing') {
        actionAreaHtml =
          '<div style="width:100%;padding:11px 12px;border-radius:10px;background:var(--pearl);border:1.5px solid var(--border);color:var(--royal-deep);font-size:13.5px;font-weight:900;text-align:center;">⏳ In Processing</div>';
      } else {
        var isEnR = getPersonalPortalLang('rider') === 'en';
        var smartCtaTxt = !ord.riderAppointed
          ? tRider('r_start_btn')
          : (!ord.riderArrivedAtLocation
              ? (isEnR ? '📍 Arrived at Pickup? →' : '📍 पिकअप पते पर पहुँचे? →')
              : ((ord.status === 'Pickup Requested')
                  ? (isEnR ? '📦 Inspect & Pick Up →' : '📦 जांचें और कपड़े उठाएं →')
                  : (!ord.handoverConfirmed
                      ? (isEnR ? '🏭 Handover to Vendor →' : '🏭 वेंडर को सौंपें →')
                      : (!ord.shopReturnConfirmed
                          ? (isEnR ? '✅ Collect from Vendor →' : '✅ वेंडर से साफ कपड़े उठाएं →')
                          : (!ord.outForDelivery && !ord.riderDeliveryArrived
                              ? (isEnR ? '🛵 Start Customer Delivery →' : '🛵 डिलीवरी शुरू करें →')
                              : (!ord.riderDeliveryArrived
                                  ? (isEnR ? '📍 Arrived for Delivery? →' : '📍 डिलीवरी लोकेशन पर पहुँचे? →')
                                  : (isEnR ? '🎉 Collect Payment & Deliver →' : '🎉 पेमेंट लें और डिलीवर करें →')))))));
        var ctaBg = ord.riderDeliveryArrived ? '#15803D' : (ord.outForDelivery ? '#1D4ED8' : '#0C831F');
        actionAreaHtml =
          '<div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:6px;margin-bottom:9px;">' +
            '<a href="tel:+91' + esc(cleanPh) + '" class="btn btn-primary btn-sm">' + esc(tRider('r_call')) + '</a>' +
            '<a href="https://wa.me/' + esc(waPhone) + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">' + esc(tRider('r_wa')) + '</a>' +
            '<a href="' + esc(cardMap.url) + '" target="_blank" rel="noopener" class="btn ' + (cardMap.isReturn ? 'btn-royal' : 'btn-outline') + ' btn-sm">' + esc(cardMap.label) + '</a>' +
          '</div>' +
          '<button type="button" class="btn btn-royal rider-step-big-btn bp-card-cta" style="padding:12px 14px;background:' + ctaBg + ';border-color:' + ctaBg + ';" data-open-rider-flow="' + esc(ord.orderId) + '">' +
            esc(smartCtaTxt) +
          '</button>';
      }

      return (
        '<div class="card bp-order-card' + (ord.deliveryType === 'Express' ? ' is-express' : '') + '">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;flex-wrap:wrap;">' +
            '<div style="display:flex;align-items:center;gap:6px;">' +
              '<strong style="font-size:14px;">' + esc(ord.orderId) + '</strong>' +
              distPill +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:6px;">' +
              renderStaffDeliveryBadge(ord.deliveryType, ord.createdAt, 24) +
              '<span class="status-pill">' + esc(statusLabel) + '</span>' +
            '</div>' +
          '</div>' +
          '<div style="font-size:15px;font-weight:800;">' + esc(ord.customerName) + (itemsCount ? (' • ' + itemsCount + ' ' + esc(tRider('r_pieces_unit'))) : '') + '</div>' +
          renderFirstOrderBadgeHtml(ord, getPersonalPortalLang('rider') !== 'en') +
          '<div style="font-size:12.5px;color:var(--muted);margin:3px 0 6px;">📍 ' + esc(ord.addressText) + '</div>' +
          payTag +
          actionAreaHtml +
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
      startContinuousRiderLiveLocation(oid, (state.staffMemberId || 'RDR-01'));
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

    var pickVBtn = e.target.closest('[data-rider-pick-vendor]');
    if (pickVBtn) {
      var vp = pickVBtn.getAttribute('data-rider-pick-vendor').split('::');
      if (vp[0] && vp[1]) {
        riderHandoverVendorPick[vp[0]] = vp[1];
        renderRiderFlowModalContent();
      }
      return;
    }

    var hoBtn = e.target.closest('[data-confirm-employee-handover]');
    if (hoBtn) {
      var oid = hoBtn.getAttribute('data-confirm-employee-handover');
      var vendorsList = typeof getConfiguredVendorsList === 'function' ? getConfiguredVendorsList() : [];
      var empId = riderHandoverVendorPick[oid] || (vendorsList[0] ? vendorsList[0].id : 'VENDOR-01');
      var vendorName = typeof getVendorDisplayName === 'function' ? getVendorDisplayName(empId) : empId;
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
          '<label style="display:flex;align-items:center;gap:8px;padding:8px 4px;font-size:13px;font-weight:800;"><input type="checkbox" data-hv-chk="1" style="width:18px;height:18px;accent-color:var(--royal);" /><span>' + (isEn ? ('Counted & handed all garments to ' + esc(vendorName) + '.') : ('सभी कपड़े गिनती करके ' + esc(vendorName) + ' को सौंप दिए।')) + '</span></label>'
        : '<label style="display:flex;align-items:center;gap:8px;padding:6px 4px;font-size:13px;font-weight:800;"><input type="checkbox" data-hv-chk="1" style="width:18px;height:18px;accent-color:var(--royal);" /><span>' + (isEn ? ('Double-checked & handed bag to ' + esc(vendorName) + '.') : ('बैग डबल चेक करके ' + esc(vendorName) + ' को सौंप दिया।')) + '</span></label>';

      openRiderStepConfirmModal({
        title: tRider('r_confirm_handover_title'),
        desc: isEn
          ? ('Tick all boxes to confirm handover of <strong>' + esc(oid) + '</strong> to <strong>' + esc(vendorName) + '</strong>:')
          : ('ऑर्डर <strong>' + esc(oid) + '</strong> को <strong>' + esc(vendorName) + '</strong> को सौंपने से पहले सभी बॉक्स टिक करें:'),
        checklistHtml: checklistHtml,
        requireAllChecked: true,
        okLabel: tRider('r_confirm_handover_ok'),
        onConfirm: function () {
          var targetOrd = state.orders.find(function (o) { return o.orderId === oid; });
          if (targetOrd) {
            targetOrd.assignedEmployeeId = empId;
            targetOrd.assignedVendorName = vendorName;
            targetOrd.handoverConfirmed = true;
            targetOrd.handoverAt = new Date().toISOString();
            writeJSON(KEYS.ORDERS, state.orders);
            pushOrderToCloud(targetOrd);
          }
          showRoleNotification('employee', tEmp('emp_notif_handover_title') + ' (' + oid + ')', tEmp('emp_notif_handover_body') + ' — ' + vendorName, { orderId: oid, employeeId: empId, eventType: 'handover' });
          showRoleNotification('admin', 'Handover to ' + vendorName + ' (' + oid + ')', 'Rider handed over ' + oid + ' to ' + vendorName + '.', { orderId: oid });
          closeModal('modal-rider-flow');
          stopRiderFlowGpsWatch();
          renderRiderPortal();
          showToast(tRider('r_confirm_handover_done'));
        }
      });
    }
  });
}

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

document.addEventListener('click', function (e) {
  var rNavBtn = e.target.closest('[data-rider-nav]');
  if (rNavBtn && state.staffRole === 'rider') {
    state.riderPage = rNavBtn.getAttribute('data-rider-nav') || 'queue';
    closeStaffAccountView();
    renderRiderPortal();
    scrollAppToTop();
    return;
  }
  if (e.target.closest('[data-rider-toggle-duty]')) { toggleRiderDutySwitch(); return; }
  var flowBtn = e.target.closest('[data-open-rider-flow]');
  if (flowBtn) { openRiderFlowModal(flowBtn.getAttribute('data-open-rider-flow')); return; }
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
    if (!draft || !draft.dataUrl) { showToast(tRider('r_step_3_need_photo')); return; }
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
  if (e.target.closest('[data-rider-refresh-geo]')) {
    showToast(tRider('bp_geo_verifying'));
    acquireDeviceGpsOnce(function (fix) {
      if (fix && fix.source !== 'network') {
        publishRiderLiveCoords(fix.lat, fix.lng, { accuracy: fix.accuracy, speed: fix.speed });
        renderRiderFlowModalContent();
      } else { showToast(tRider('bp_geo_no_gps')); }
    }, function () { showToast(tRider('bp_geo_no_gps')); }, { allowNetworkFallback: false, strictGpsOnly: true, userInitiated: true });
    return;
  }
  var rViewBtn = e.target.closest('[data-rider-view-mode]');
  if (rViewBtn) {
    riderViewMode = (rViewBtn.getAttribute('data-rider-view-mode') === 'map') ? 'map' : 'list';
    try { localStorage.setItem(RIDER_VIEW_MODE_KEY, riderViewMode); } catch (er) {}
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
    recordRiderMultiTripLaunch();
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

window.__SAKURA_RIDER_LOADED = true;
