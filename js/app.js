/* Sakura Dry Cleaners — App Bootloader & Lazy Staff Loader */
'use strict';

/* Lazy-load js/staff.js ONLY when Admin, Employee, or Rider logs in (keeps Customer phones 100% light!) */
var __staffLoadQueue = [];
var __staffLoadingNow = false;

function ensureStaffModuleLoaded(onReady) {
  if (window.__SAKURA_STAFF_LOADED && typeof enterStaffRole === 'function') {
    if (onReady) onReady();
    return;
  }
  if (onReady) __staffLoadQueue.push(onReady);
  if (__staffLoadingNow) return;
  __staffLoadingNow = true;
  var sc = document.createElement('script');
  sc.src = './js/staff.js?v=16';
  sc.onload = function () {
    __staffLoadingNow = false;
    var q = __staffLoadQueue.slice();
    __staffLoadQueue = [];
    for (var i = 0; i < q.length; i++) {
      try { q[i](); } catch (err) {}
    }
  };
  sc.onerror = function () {
    __staffLoadingNow = false;
    __staffLoadQueue = [];
    showToast('Could not load Staff module. Check internet connection.');
  };
  document.body.appendChild(sc);
}

// Normalize saved cart once customer.js is loaded
state.cart = normalizeCartState(readJSON(KEYS.CART, {}));
writeJSON(KEYS.CART, state.cart);

// If device is already logged in as Admin/Employee/Rider, preload staff.js immediately during splash!
if (state.staffRole && (state.staffRole === 'admin' || state.staffRole === 'employee' || state.staffRole === 'rider')) {
  ensureStaffModuleLoaded();
}

function routeAfterSplash() {
  requestNotificationPermissionSilent();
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

  var custCancelBtn = e.target.closest('[data-cust-cancel-order]');
  if (custCancelBtn) {
    var oid = custCancelBtn.getAttribute('data-cust-cancel-order');
    if (cancelOrderById(oid, 'Customer')) {
      renderCustomerOrders();
      showToast('Pickup ' + oid + ' cancelled.');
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
  if (e.target.classList.contains('modal-backdrop') && e.target.id !== 'modal-mandatory-location') {
    e.target.classList.remove('open');
  }
});

setupTapTrigger(document.getElementById('login-secret-trigger'), 5, 3000, openStaffPinModal);
setupTapTrigger(document.getElementById('help-contact-card'), 10, 4000, openStaffPinModal);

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

applyThemeMode(state.theme);
syncAllLogos(window.SAKURA_ACTIVE_LOGO, true);
updateCloudBadgeUI();
initSilentPWA();
pullAllFromCloud(false);
startFirebaseLiveStream();

setInterval(function () {
  if (getFirebaseBaseUrl()) {
    flushSyncQueue();
    if (document.visibilityState === 'visible') {
      pullAllFromCloud(false);
    }
  }
}, 12000);
