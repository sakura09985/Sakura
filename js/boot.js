'use strict';
/* Sakura Dry Cleaners — App Bootloader & Lazy Staff Loader */
var __staffLoadQueue = [];
var __staffLoadingNow = false;

function loadSingleScriptOnce(src, onOk, onErr) {
  var sc = document.createElement('script');
  sc.src = src;
  sc.onload = function () { if (onOk) onOk(); };
  sc.onerror = function () { if (onErr) onErr(); };
  document.body.appendChild(sc);
}

var __loadedScriptsMap = {};

function loadScriptsSequential(urls, onOk, onErr) {
  var list = (urls || []).slice();
  function next() {
    if (!list.length) { if (onOk) onOk(); return; }
    var u = list.shift();
    if (__loadedScriptsMap[u]) { next(); return; }
    loadSingleScriptOnce(u, function () {
      __loadedScriptsMap[u] = true;
      next();
    }, function () {
      if (onErr) onErr();
    });
  }
  next();
}

function ensureStaffModuleLoaded(roleArg, onReadyArg) {
  var role = (typeof roleArg === 'string' && roleArg) ? roleArg.toLowerCase() : String(state.staffRole || 'admin').toLowerCase();
  var onReady = (typeof roleArg === 'function') ? roleArg : onReadyArg;
  var needed = [];
  if (!window.__SAKURA_STAFF_SHARED_LOADED) needed.push('./js/staff-shared.js?v=23-19');
  if (role === 'rider') {
    if (!window.__SAKURA_RIDER_LOADED) needed.push('./js/rider.js?v=23-19');
  } else if (role === 'employee') {
    if (!window.__SAKURA_VENDOR_LOADED) needed.push('./js/vendor.js?v=23-19');
  } else {
    if (!window.__SAKURA_HITECH_LOADED) needed.push('./js/hitech.js?v=23-19');
    if (!window.__SAKURA_ADMIN_LOADED) needed.push('./js/admin.js?v=23-19');
  }
  if (!needed.length) {
    if (onReady) onReady();
    return;
  }
  loadScriptsSequential(needed, function () {
    if (onReady) { try { onReady(); } catch (err) {} }
  }, function () {
    showToast('Could not load Staff portal module. Please check your connection.');
  });
}

state.cart = normalizeCartState(readJSON(KEYS.CART, {}));
writeJSON(KEYS.CART, state.cart);

if (state.staffRole && (state.staffRole === 'admin' || state.staffRole === 'employee' || state.staffRole === 'rider')) {
  ensureStaffModuleLoaded(state.staffRole);
}

function routeAfterSplash() {
  var splash = document.getElementById('splash-screen');
  var shell = document.getElementById('app-shell');
  if (splash) splash.classList.add('splash-fade-out');
  if (shell) shell.style.display = 'block';
  setTimeout(function () { if (splash) splash.style.display = 'none'; }, 280);

  if (state.staffRole && (state.staffRole === 'admin' || state.staffRole === 'employee' || state.staffRole === 'rider')) {
    ensureStaffModuleLoaded(state.staffRole, function () {
      enterStaffRole(state.staffRole);
      ensureMandatoryLocationPermission(state.staffRole.toUpperCase());
    });
    return;
  }
  if (localStorage.getItem(KEYS.TERMS) !== 'true') {
    showScreen('screen-terms');
    return;
  }
  var customer = getCurrentCustomer();
  if (!customer) {
    renderLoginScreen();
    showScreen('screen-login');
    ensureMandatoryLocationPermission('Customer');
    return;
  }
  enterCustomerApp();
  ensureMandatoryLocationPermission('Customer');
}

(function detectUrlReferral() {
  try {
    var params = new URLSearchParams(window.location.search);
    var ref = params.get('ref');
    if (ref && ref.trim()) localStorage.setItem(KEYS.PENDING_REF, ref.trim().toUpperCase());
  } catch (e) {}
})();

window.__sakuraSplashDone = false;
function safeLaunchApp() {
  if (window.__sakuraSplashDone) return;
  window.__sakuraSplashDone = true;
  try { routeAfterSplash(); } catch (err) {
    var sp = document.getElementById('splash-screen'), sh = document.getElementById('app-shell');
    if (sp) sp.style.display = 'none';
    if (sh) sh.style.display = 'block';
    showScreen('screen-terms');
  }
}
setTimeout(safeLaunchApp, 1500);
setTimeout(safeLaunchApp, 2600);


function setupTapTrigger(el, requiredTaps, windowMs, onUnlocked) {
  var count = 0, timer = null;
  el.addEventListener('click', function () {
    count++;
    clearTimeout(timer);
    if (count >= requiredTaps) { count = 0; onUnlocked(); return; }
    timer = setTimeout(function () { count = 0; }, windowMs);
  });
}

function openStaffPinModal() {
  state.pinRole = 'admin';
  state.pinBuffer = '';
  updatePinModalUI();
  openModal('modal-staff-pin');
}

function updatePinModalUI() {
  var tabs = document.querySelectorAll('#pin-role-tabs .delivery-opt');
  for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('active', tabs[i].getAttribute('data-pin-role') === state.pinRole);
  var dots = document.querySelectorAll('#pin-dots .pin-dot');
  for (var j = 0; j < dots.length; j++) dots[j].classList.toggle('filled', j < state.pinBuffer.length);
}


document.addEventListener('click', function (e) {
  var themeBtn = e.target.closest('[data-set-theme]');
  if (themeBtn) {
    var mode = themeBtn.getAttribute('data-set-theme');
    applyThemeMode(mode);
    showToast(mode === 'dark' ? 'Dark theme enabled' : 'Light theme enabled');
    return;
  }

  var billViewBtn = e.target.closest('[data-open-bill-lightbox]');
  if (billViewBtn) {
    openBillLightboxForOrder(billViewBtn.getAttribute('data-open-bill-lightbox'));
    return;
  }

  var custCancelBtn = e.target.closest('[data-cust-cancel-order]');
  if (custCancelBtn) {
    var oid = custCancelBtn.getAttribute('data-cust-cancel-order');
    if (typeof startUndoableCustomerCancel === 'function') {
      startUndoableCustomerCancel(oid);
    } else if (cancelOrderById(oid, 'Customer')) {
      renderCustomerOrders();
      showToast('Pickup ' + oid + ' canceled.');
    }
    return;
  }

  var custUndoCancelBtn = e.target.closest('[data-cust-undo-cancel]');
  if (custUndoCancelBtn) {
    var uOid = custUndoCancelBtn.getAttribute('data-cust-undo-cancel');
    if (typeof undoCustomerCancel === 'function') undoCustomerCancel(uOid);
    return;
  }

  var custEditOrdBtn = e.target.closest('[data-cust-edit-order]');
  if (custEditOrdBtn) {
    var eOid = custEditOrdBtn.getAttribute('data-cust-edit-order');
    if (typeof openCustomerEditOrderModal === 'function') openCustomerEditOrderModal(eOid);
    return;
  }

  var custDelOrdBtn = e.target.closest('[data-cust-delete-order]');
  if (custDelOrdBtn) {
    var oid = custDelOrdBtn.getAttribute('data-cust-delete-order');
    var cust = getCurrentCustomer();
    if (!cust) return;
    for (var i = 0; i < state.orders.length; i++) {
      var o = state.orders[i];
      if (o && o.orderId === oid && o.customerPhone === cust.phone && (o.status === 'Delivered' || o.status === 'Cancelled')) {
        o.hiddenForCustomer = true;
        pushOrderToCloud(o);
        break;
      }
    }
    writeJSON(KEYS.ORDERS, state.orders);
    renderCustomerOrders();
    showToast('Order ' + oid + ' deleted from your history.');
    return;
  }

  var custClearHistBtn = e.target.closest('[data-cust-clear-history]');
  if (custClearHistBtn) {
    var mode = custClearHistBtn.getAttribute('data-cust-clear-history');
    var cust = getCurrentCustomer();
    if (!cust) return;
    var removedCount = 0;
    for (var i = 0; i < state.orders.length; i++) {
      var o = state.orders[i];
      if (!o || o.customerPhone !== cust.phone || o.hiddenForCustomer) continue;
      var match = mode === 'cancelled'
        ? (o.status === 'Cancelled')
        : (o.status === 'Delivered' || o.status === 'Cancelled');
      if (match) {
        o.hiddenForCustomer = true;
        removedCount++;
        pushOrderToCloud(o);
      }
    }
    writeJSON(KEYS.ORDERS, state.orders);
    renderCustomerOrders();
    showToast(removedCount + ' order(s) deleted from history.');
    return;
  }

  var closeBtn = e.target.closest('[data-close-modal]');
  if (closeBtn) {
    closeModal(closeBtn.getAttribute('data-close-modal'));
    return;
  }
  if (e.target.classList.contains('modal-backdrop') && e.target.id !== 'modal-mandatory-location' && e.target.id !== 'modal-enable-notifications' && e.target.id !== 'modal-booking-gps-gate' && e.target.id !== 'modal-customer-feedback') {
    e.target.classList.remove('open');
  }
});

setupTapTrigger(document.getElementById('login-secret-trigger'), 15, 7000, openStaffPinModal);

document.getElementById('pin-role-tabs').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-pin-role]');
  if (!btn) return;
  state.pinRole = btn.getAttribute('data-pin-role');
  state.pinBuffer = '';
  document.getElementById('pin-error-msg').textContent = '';
  updatePinModalUI();
});

var pinFailedAttempts = 0;
var pinLockUntilTs = 0;

document.getElementById('pin-keypad').addEventListener('click', function (e) {
  var key = e.target.closest('[data-digit]');
  if (!key) return;
  var nowMs = Date.now();
  if (pinLockUntilTs > nowMs) {
    var remSec = Math.ceil((pinLockUntilTs - nowMs) / 1000);
    document.getElementById('pin-error-msg').textContent = 'Too many wrong attempts. Try again in ' + remSec + 's.';
    return;
  }
  var d = key.getAttribute('data-digit');
  document.getElementById('pin-error-msg').textContent = '';

  if (d === 'clear') state.pinBuffer = '';
  else if (d === 'back') state.pinBuffer = state.pinBuffer.slice(0, -1);
  else if (state.pinBuffer.length < 6) state.pinBuffer += d;
  updatePinModalUI();

  if (state.pinBuffer.length === 6) {
    var expected = state.pins[state.pinRole];
    if (state.pinBuffer === expected) {
      pinFailedAttempts = 0;
      pinLockUntilTs = 0;
      state.pinBuffer = '';
      var chosenRole = state.pinRole;
      if (chosenRole === 'rider') {
        showRoleNotification('admin', '🔑 Rider Logged In', 'Rider has logged into the Rider Portal.', { orderId: '__RIDER_DUTY__', eventType: 'rider_login' });
      }
      showToast('Opening ' + chosenRole.toUpperCase() + ' portal...');
      ensureStaffModuleLoaded(chosenRole, function () { enterStaffRole(chosenRole); });
    } else {
      pinFailedAttempts++;
      if (pinFailedAttempts >= 5) {
        pinLockUntilTs = Date.now() + 30000;
        pinFailedAttempts = 0;
        document.getElementById('pin-error-msg').textContent = 'Locked for 30 seconds after 5 failed attempts.';
      } else {
        document.getElementById('pin-error-msg').textContent = 'Incorrect PIN (' + (5 - pinFailedAttempts) + ' tries left)';
      }
      state.pinBuffer = '';
      setTimeout(updatePinModalUI, 250);
    }
  }
});


document.addEventListener('click', function (e) {
  var ackBtn = e.target.closest('[data-ack-notif-id]');
  if (ackBtn) {
    ackNotificationById(ackBtn.getAttribute('data-ack-notif-id'));
    rerenderActiveViews();
    return;
  }
  if (e.target.closest('#floating-rider-view-btn')) {
    var bar = document.getElementById('floating-rider-bar');
    var oid = bar ? bar.getAttribute('data-track-order-id') : '';
    openLiveRiderTrackerModal(oid);
    return;
  }
  var openLiveBtn = e.target.closest('[data-open-live-rider]');
  if (openLiveBtn) {
    openLiveRiderTrackerModal(openLiveBtn.getAttribute('data-open-live-rider') || '');
    return;
  }
  if (e.target.closest('#refresh-live-rider-btn')) {
    showToast('Syncing live rider location...');
    pullRiderLiveOnly(function () {
      updateLiveRiderModalMap(activeTrackerOrderId);
    });
    return;
  }
});


window.__sakuraOnNativeGpsResult = function (ok, lat, lng, errMsg, acc) {
  if (typeof window.__sakuraNativeGpsCallback === 'function') {
    window.__sakuraNativeGpsCallback(!!ok, lat, lng, errMsg || '', acc);
  }
};

document.addEventListener('click', function (ev) {
  try {
    var tgt = ev.target;
    if (!tgt) return;
    var isImageFileInput = (tgt.tagName === 'INPUT' && tgt.type === 'file' && String(tgt.accept || '').toLowerCase().indexOf('image') !== -1);
    var isPhotoTrigger = isImageFileInput ||
      !!(tgt.closest && tgt.closest('label.photo-picker-btn, [data-order-photo-file], [data-rider-flow-photo-file], [data-admin-bill-photo-file], #admin-logo-upload, #admin-rider-photo-upload'));
    if (isPhotoTrigger) {
      var br = window.SakuraAndroid || window.Android || window.AndroidInterface;
      if (br && typeof br.ensureCameraAndGalleryPermissions === 'function') {
        br.ensureCameraAndGalleryPermissions();
      }
    }
  } catch (e) {}
}, true);

applyThemeMode(state.theme);
syncAllLogos(window.SAKURA_ACTIVE_LOGO, true);
updateCloudBadgeUI();
initSilentPWA();
syncNativeNotificationConfig();
pullAllFromCloud(false);
startFirebaseLiveStream();
setTimeout(consumePendingAndroidNotifTap, 1900);

try {
  if (navigator.serviceWorker && navigator.serviceWorker.addEventListener) {
    navigator.serviceWorker.addEventListener('message', function (ev) {
      if (ev && ev.data && ev.data.type === 'SAKURA_NOTIF_CLICK') {
        handleSakuraNotificationTap(ev.data.targetRole, ev.data.orderId);
      }
    });
  }
} catch (e) {}

setInterval(function () {
  if (getFirebaseBaseUrl() && document.visibilityState === 'visible') {
    flushSyncQueue();
    pullAllFromCloud(false);
  }
}, 15000);

function ensureChatbotModuleLoaded(onReady) {
  if (window.__SAKURA_CHATBOT_LOADED && typeof openGeminiSupportChat === 'function') {
    if (onReady) onReady();
    return;
  }
  loadScriptsSequential(['./js/chatbot.js?v=23-19'], function () {
    if (onReady) { try { onReady(); } catch (err) {} }
  }, function () {
    showToast('Could not open support chat. Please check your connection.');
  });
}

// Confirm healthy boot to Native Android BGMI-Style OTA Watchdog (prevents rollback!)
try {
  var __otaBr = window.SakuraAndroid || window.Android || window.AndroidInterface;
  if (__otaBr && typeof __otaBr.confirmOtaBootOk === 'function') {
    __otaBr.confirmOtaBootOk();
  }
} catch (e) {}

window.__sakuraOnOtaReady = function (newVer) {
  try {
    showToast('New update (v' + newVer + ') downloaded! It will apply on next app open.');
  } catch (e) {}
};

// Lightweight 5-second riderLive-only refresh (~180 bytes) while Admin OR Customer watches Live Rider Tracking!
setInterval(function () {
  if (document.visibilityState !== 'visible' || !getFirebaseBaseUrl()) return;
  var liveModal = document.getElementById('modal-live-rider');
  var watchingModal = !!(liveModal && liveModal.classList.contains('open'));
  var watchingAdminRider = (state.staffRole === 'admin' && state.adminPage === 'rider' && !window.staffAccountOpen);
  if (watchingModal || watchingAdminRider) {
    pullRiderLiveOnly();
  }
}, 5000);


// Live 1-second timer for Customer 90s order confirmation & 30s Undo Cancel countdowns
setInterval(function () {
  if (typeof tickCustomerOrderTimers === 'function') {
    try { tickCustomerOrderTimers(); } catch (e) {}
  }
}, 1000);


/* =========================================================
   GLOBAL LEFT-EDGE SWIPE-RIGHT-TO-GO-BACK GESTURE + HARDWARE BACK HANDLER
   Works smoothly across Customer, Admin, Rider & Vendor portals!
   ========================================================= */
function performAppSmartBack() {
  // 1. Close open dismissible modal (except mandatory GPS / Notification / Locked Feedback modals)
  var openModals = document.querySelectorAll('.modal-backdrop.open');
  if (openModals.length > 0) {
    var topModal = openModals[openModals.length - 1];
    var mId = topModal.id || '';
    if (mId === 'modal-mandatory-location' || mId === 'modal-enable-notifications' || mId === 'modal-booking-gps-gate' || mId === 'modal-customer-feedback') {
      return false;
    }
    topModal.classList.remove('open');
    if (mId === 'modal-rider-flow' && typeof stopRiderFlowGpsWatch === 'function') stopRiderFlowGpsWatch();
    return true;
  }

  // 2. Close Share Sheet if open
  var shSheet = document.getElementById('share-sheet-backdrop');
  if (shSheet && shSheet.classList.contains('open')) {
    shSheet.classList.remove('open');
    return true;
  }

  // 3. Staff Portal (Admin / Rider / Vendor) sub-pages
  var staffScreen = document.getElementById('screen-staff');
  if (staffScreen && staffScreen.classList.contains('active')) {
    if (window.staffAccountOpen && typeof closeStaffAccountView === 'function') {
      closeStaffAccountView();
      if (state.staffRole === 'admin' && typeof renderAdminPortal === 'function') renderAdminPortal();
      else if (state.staffRole === 'rider' && typeof renderRiderPortal === 'function') renderRiderPortal();
      else if (state.staffRole === 'employee' && typeof renderEmployeePortal === 'function') renderEmployeePortal();
      return true;
    }
    if (state.staffRole === 'admin') {
      if (state.adminPage === 'controls' && state.adminTab === 'orders' && typeof adminActiveOrderId !== 'undefined' && adminActiveOrderId) {
        adminActiveOrderId = null;
        if (typeof renderAdminPortal === 'function') renderAdminPortal();
        scrollAppToTop();
        return true;
      }
      if (state.adminPage === 'controls' && (state.adminTab === 'branding' || state.adminTab === 'cloud' || state.adminTab === 'security' || state.adminTab === 'roster')) {
        state.adminTab = 'orders';
        if (typeof openStaffAccountView === 'function') openStaffAccountView();
        var box = document.getElementById('admin-power-expand-box');
        var arr = document.getElementById('admin-power-arrow');
        if (box) box.style.display = 'flex';
        if (arr) arr.textContent = '▴';
        return true;
      }
      if (state.adminPage === 'home' && state.adminHomeDetail) {
        state.adminHomeDetail = null;
        if (typeof renderAdminPortal === 'function') renderAdminPortal();
        scrollAppToTop();
        return true;
      }
      if (state.adminPage === 'notifications') {
        state.adminPage = 'home';
        if (typeof renderAdminPortal === 'function') renderAdminPortal();
        scrollAppToTop();
        return true;
      }
    }
    return false;
  }

  // 4. Customer Portal: Step back from filtered category to Home All Categories
  var custScreen = document.getElementById('screen-customer');
  if (custScreen && custScreen.classList.contains('active')) {
    if (typeof currentCustomerTab !== 'undefined' && currentCustomerTab === 'home' && state.selectedCategoryId && state.selectedCategoryId !== 'ALL') {
      state.selectedCategoryId = 'ALL';
      if (typeof syncCustomerTopbarHeader === 'function') syncCustomerTopbarHeader();
      if (typeof renderQuickCategoryGrid === 'function') renderQuickCategoryGrid();
      if (typeof renderCatalog === 'function') renderCatalog();
      scrollAppToTop();
      return true;
    }
  }
  return false;
}

(function wireLeftEdgeSwipeBackGesture() {
  var pill = document.getElementById('edge-swipe-back-pill');
  var EDGE_ZONE_PX = 28;
  var TRIGGER_DX = 64;
  var active = false;
  var startX = 0;
  var startY = 0;
  var curDx = 0;

  function resetPill() {
    if (!pill) return;
    pill.classList.remove('dragging', 'ready');
    pill.style.opacity = '0';
    pill.style.transform = 'translate3d(0px, -50%, 0)';
  }

  document.addEventListener('touchstart', function (ev) {
    if (ev.touches.length !== 1) return;
    var t = ev.touches[0];
    if (t.clientX > EDGE_ZONE_PX) return;
    // Never fight swipe sliders or interactive maps!
    if (ev.target && ev.target.closest && ev.target.closest('.bp-swipe-track, .sakura-map, .map-picker-box, .rider-fs-wrap')) return;
    active = true;
    startX = t.clientX;
    startY = t.clientY;
    curDx = 0;
  }, { passive: true });

  document.addEventListener('touchmove', function (ev) {
    if (!active || ev.touches.length !== 1) return;
    var t = ev.touches[0];
    var dx = t.clientX - startX;
    var dy = t.clientY - startY;
    if (dx <= 0 || Math.abs(dy) > Math.abs(dx) * 0.85) {
      if (curDx === 0 && Math.abs(dy) > 14) active = false;
      return;
    }
    curDx = Math.min(96, dx);
    if (curDx > 10 && pill) {
      pill.classList.add('dragging');
      pill.classList.toggle('ready', curDx >= TRIGGER_DX);
      pill.style.opacity = String(Math.min(1, curDx / TRIGGER_DX));
      pill.style.transform = 'translate3d(' + Math.round(curDx * 0.72) + 'px, -50%, 0)';
    }
  }, { passive: true });

  function finishEdgeSwipe() {
    if (!active) return;
    active = false;
    var didSwipe = curDx >= TRIGGER_DX;
    curDx = 0;
    resetPill();
    if (didSwipe) {
      if (performAppSmartBack()) {
        try { if (navigator.vibrate) navigator.vibrate(25); } catch (e) {}
      }
    }
  }

  document.addEventListener('touchend', finishEdgeSwipe, { passive: true });
  document.addEventListener('touchcancel', finishEdgeSwipe, { passive: true });

  // Android System Back Gesture / Back Button support (keeps user inside app instead of exiting!)
  try {
    window.history.replaceState({ sakuraNav: 'root' }, '');
    window.history.pushState({ sakuraNav: 'guard' }, '');
    window.addEventListener('popstate', function () {
      var handled = performAppSmartBack();
      if (handled) {
        try { window.history.pushState({ sakuraNav: 'guard' }, ''); } catch (e) {}
      } else {
        // Re-arm guard so accidental single back doesn't abruptly close PWA/APK
        try { window.history.pushState({ sakuraNav: 'guard' }, ''); } catch (e) {}
      }
    });
  } catch (e) {}
})();
