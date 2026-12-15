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

function ensureStaffModuleLoaded(onReady) {
  if (window.__SAKURA_STAFF_LOADED && window.__SAKURA_HITECH_LOADED && typeof enterStaffRole === 'function') {
    if (onReady) onReady();
    return;
  }
  if (onReady) __staffLoadQueue.push(onReady);
  if (__staffLoadingNow) return;
  __staffLoadingNow = true;

  function doneOk() {
    __staffLoadingNow = false;
    var q = __staffLoadQueue.slice();
    __staffLoadQueue = [];
    for (var i = 0; i < q.length; i++) {
      try { q[i](); } catch (err) {}
    }
  }
  function doneErr() {
    __staffLoadingNow = false;
    __staffLoadQueue = [];
    showToast('Could not load Staff portal module. Please check your connection.');
  }

  function loadStaffAfterHitech() {
    if (window.__SAKURA_STAFF_LOADED && typeof enterStaffRole === 'function') { doneOk(); return; }
    loadSingleScriptOnce('./js/staff.js?v=21-4', doneOk, doneErr);
  }

  if (window.__SAKURA_HITECH_LOADED) {
    loadStaffAfterHitech();
  } else {
    loadSingleScriptOnce('./js/hitech.js?v=21-4', loadStaffAfterHitech, doneErr);
  }
}

state.cart = normalizeCartState(readJSON(KEYS.CART, {}));
writeJSON(KEYS.CART, state.cart);

if (state.staffRole && (state.staffRole === 'admin' || state.staffRole === 'employee' || state.staffRole === 'rider')) {
  ensureStaffModuleLoaded();
}

function routeAfterSplash() {
  var splash = document.getElementById('splash-screen');
  var shell = document.getElementById('app-shell');
  if (splash) splash.classList.add('splash-fade-out');
  if (shell) shell.style.display = 'block';
  setTimeout(function () { if (splash) splash.style.display = 'none'; }, 280);

  if (state.staffRole && (state.staffRole === 'admin' || state.staffRole === 'employee' || state.staffRole === 'rider')) {
    ensureStaffModuleLoaded(function () {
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
    if (cancelOrderById(oid, 'Customer')) {
      renderCustomerOrders();
      showToast('Pickup ' + oid + ' canceled.');
    }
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
  if (e.target.classList.contains('modal-backdrop') && e.target.id !== 'modal-mandatory-location' && e.target.id !== 'modal-enable-notifications' && e.target.id !== 'modal-booking-gps-gate') {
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
      ensureStaffModuleLoaded(function () { enterStaffRole(chosenRole); });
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
  if (e.target.id === 'refresh-live-rider-btn') {
    acquireDeviceGpsOnce(
      function (fix) {
        publishRiderLiveCoords(fix.lat, fix.lng, { orderId: activeTrackerOrderId, accuracy: fix.accuracy });
        showToast('Live GPS updated!');
      },
      function () {
        updateLiveRiderModalMap(activeTrackerOrderId);
        showToast('Showing latest synced rider location.');
      }
    );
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
      !!(tgt.closest && tgt.closest('label.photo-picker-btn, [data-order-photo-file], [data-rider-flow-photo-file], [data-admin-bill-photo-file], #admin-logo-upload'));
    if (isPhotoTrigger) {
      var br = window.SakuraAndroid || window.Android || window.AndroidInterface;
      if (br && typeof br.ensureCameraAndGalleryPermissions === 'function') {
        br.ensureCameraAndGalleryPermissions();
      }
    }
  } catch (e) {}
}, true);

applyThemeMode(state.theme);
updateApkInstallButtons();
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
  if (getFirebaseBaseUrl()) {
    flushSyncQueue();
    if (document.visibilityState === 'visible') {
      pullAllFromCloud(false);
    }
  }
}, 8000);
