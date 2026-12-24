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
  if (!window.__SAKURA_STAFF_SHARED_LOADED) needed.push('./js/staff-shared.js?v=23-43');
  if (role === 'rider') {
    if (!window.__SAKURA_RIDER_LOADED) needed.push('./js/rider.js?v=23-43');
  } else if (role === 'employee') {
    if (!window.__SAKURA_VENDOR_LOADED) needed.push('./js/vendor.js?v=23-43');
  } else {
    if (!window.__SAKURA_HITECH_LOADED) needed.push('./js/hitech.js?v=23-43');
    if (!window.__SAKURA_ADMIN_LOADED) needed.push('./js/admin.js?v=23-43');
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
  var staffRelogin = (typeof getStaffPinReloginHint === 'function') ? getStaffPinReloginHint() : null;
  if (staffRelogin && (staffRelogin.role === 'rider' || staffRelogin.role === 'employee')) {
    renderLoginScreen();
    showScreen('screen-login');
    setTimeout(function () {
      openStaffPinReloginModal(staffRelogin.role, staffRelogin.name);
    }, 150);
    return;
  }
  var customer = getCurrentCustomer();
  if (!customer) {
    renderLoginScreen();
    showScreen('screen-login');
    return;
  }
  enterCustomerApp();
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
  var unlocked = false;
  try { unlocked = localStorage.getItem(KEYS.ADMIN_LOGOUT_UNLOCKED) === '1'; } catch (e) {}
  if (!unlocked) return;

  window.__sakuraPinModalMode = 'admin';
  state.pinRole = 'admin';
  state.pinBuffer = '';
  var tEl = document.getElementById('pin-modal-title');
  var sEl = document.getElementById('pin-modal-sub');
  var tabsEl = document.getElementById('pin-role-tabs');
  var swBtn = document.getElementById('pin-switch-customer-btn');
  var errEl = document.getElementById('pin-error-msg');
  if (tEl) tEl.textContent = '🛡️ Admin Portal Access';
  if (sEl) sEl.textContent = 'Enter your 6-digit Admin PIN.';
  if (tabsEl) tabsEl.style.display = 'none';
  if (swBtn) swBtn.style.display = 'none';
  if (errEl) errEl.textContent = '';
  updatePinModalUI();
  openModal('modal-staff-pin');
}

function openStaffPinReloginModal(role, memberName) {
  var rClean = (role === 'employee') ? 'employee' : 'rider';
  window.__sakuraPinModalMode = 'staff_relogin';
  state.pinRole = rClean;
  state.pinBuffer = '';
  var tEl = document.getElementById('pin-modal-title');
  var sEl = document.getElementById('pin-modal-sub');
  var tabsEl = document.getElementById('pin-role-tabs');
  var swBtn = document.getElementById('pin-switch-customer-btn');
  var errEl = document.getElementById('pin-error-msg');
  var roleLabel = rClean === 'employee' ? 'Employee / Vendor' : 'Rider';
  if (tEl) tEl.textContent = '🔑 ' + roleLabel + ' PIN Required';
  if (sEl) sEl.textContent = 'Enter the new 6-digit PIN provided by Admin' + (memberName ? (' for ' + memberName) : '') + '.';
  if (tabsEl) tabsEl.style.display = 'none';
  if (swBtn) swBtn.style.display = 'block';
  if (errEl) errEl.textContent = '';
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
    applyThemeMode(mode, true);
    showToast(mode === 'dark' ? 'Dark theme & icon enabled' : 'Light theme & icon enabled');
    return;
  }

  var billViewBtn = e.target.closest('[data-open-bill-lightbox]');
  if (billViewBtn) {
    openBillLightboxForOrder(billViewBtn.getAttribute('data-open-bill-lightbox'));
    return;
  }

  var billSaveBtn = e.target.closest('[data-save-bill-order]');
  if (billSaveBtn) {
    if (typeof downloadOrSaveBillForOrder === 'function') {
      downloadOrSaveBillForOrder(billSaveBtn.getAttribute('data-save-bill-order'));
    }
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
    var mTarget = closeBtn.getAttribute('data-close-modal');
    closeModal(mTarget);
    if (mTarget === 'modal-rider-flow') {
      if (typeof clearRiderSwipeLocks === 'function') clearRiderSwipeLocks();
      if (typeof stopRiderFlowGpsWatch === 'function') stopRiderFlowGpsWatch();
    }
    return;
  }
  if (e.target.classList.contains('modal-backdrop') && e.target.id !== 'modal-mandatory-location' && e.target.id !== 'modal-enable-notifications' && e.target.id !== 'modal-booking-gps-gate' && e.target.id !== 'modal-customer-feedback') {
    e.target.classList.remove('open');
    if (e.target.id === 'modal-rider-flow') {
      if (typeof clearRiderSwipeLocks === 'function') clearRiderSwipeLocks();
      if (typeof stopRiderFlowGpsWatch === 'function') stopRiderFlowGpsWatch();
    }
    if (e.target.id === 'modal-customer-edit-order' && typeof resumeCustomerEditOrderTimer === 'function') {
      resumeCustomerEditOrderTimer();
    }
  }
});

setupTapTrigger(document.getElementById('login-secret-trigger'), 10, 7000, openStaffPinModal);
var pinSwCustBtn = document.getElementById('pin-switch-customer-btn');
if (pinSwCustBtn) {
  pinSwCustBtn.addEventListener('click', function () {
    if (typeof clearStaffPinReloginHint === 'function') clearStaffPinReloginHint();
    closeModal('modal-staff-pin');
    renderLoginScreen();
    showScreen('screen-login');
  });
}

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
    var enteredPin = state.pinBuffer;
    var chosenRole = state.pinRole;
    var matchedOk = false;
    var matchedMember = null;
    var lockBlockedMsg = '';

    if (chosenRole === 'admin') {
      matchedOk = (enteredPin === state.pins.admin);
    } else if (chosenRole === 'employee') {
      var vList = typeof getConfiguredVendorsList === 'function' ? getConfiguredVendorsList() : [];
      for (var vi = 0; vi < vList.length; vi++) {
        if (String(vList[vi].pin) === enteredPin) { matchedMember = vList[vi]; break; }
      }
      if (!matchedMember && enteredPin === state.pins.employee && vList.length > 0) {
        matchedMember = vList[0];
      }
      if (matchedMember) {
        var myDevV = typeof getDeviceNotifId === 'function' ? getDeviceNotifId() : '';
        if (matchedMember.lockedDeviceId && myDevV && matchedMember.lockedDeviceId !== myDevV) {
          lockBlockedMsg = matchedMember.name + ' is already appointed.';
        } else {
          matchedOk = true;
          if (!matchedMember.lockedDeviceId && myDevV) {
            matchedMember.lockedDeviceId = myDevV;
            state.settings.vendors = vList.map(function (v) { return v.id === matchedMember.id ? matchedMember : v; });
            if (typeof pushStaffRosterToCloud === 'function') pushStaffRosterToCloud();
          }
        }
      }
    } else if (chosenRole === 'rider') {
      var rList = typeof getConfiguredRidersList === 'function' ? getConfiguredRidersList() : [];
      for (var ri = 0; ri < rList.length; ri++) {
        if (String(rList[ri].pin) === enteredPin) { matchedMember = rList[ri]; break; }
      }
      if (!matchedMember && enteredPin === state.pins.rider && rList.length > 0) {
        matchedMember = rList[0];
      }
      if (matchedMember) {
        var myDevR = typeof getDeviceNotifId === 'function' ? getDeviceNotifId() : '';
        if (matchedMember.lockedDeviceId && myDevR && matchedMember.lockedDeviceId !== myDevR) {
          lockBlockedMsg = (matchedMember.selfName || matchedMember.name) + ' is already appointed.';
        } else {
          matchedOk = true;
          if (!matchedMember.lockedDeviceId && myDevR) {
            matchedMember.lockedDeviceId = myDevR;
            state.settings.riders = rList.map(function (r) { return r.id === matchedMember.id ? matchedMember : r; });
            if (typeof pushStaffRosterToCloud === 'function') pushStaffRosterToCloud();
          }
        }
      }
    }

    if (lockBlockedMsg) {
      state.pinBuffer = '';
      document.getElementById('pin-error-msg').textContent = lockBlockedMsg;
      setTimeout(updatePinModalUI, 250);
      return;
    }

    if (matchedOk) {
      pinFailedAttempts = 0;
      pinLockUntilTs = 0;
      state.pinBuffer = '';
      if (matchedMember) {
        state.staffMemberId = matchedMember.id;
        state.staffMemberName = (chosenRole === 'rider' && matchedMember.selfName) ? matchedMember.selfName : matchedMember.name;
        try {
          localStorage.setItem(KEYS.STAFF_MEMBER_ID, matchedMember.id);
          localStorage.setItem(KEYS.STAFF_MEMBER_NAME, state.staffMemberName);
          localStorage.setItem(KEYS.STAFF_SESSION_PIN, enteredPin);
          if (typeof clearStaffPinReloginHint === 'function') clearStaffPinReloginHint();
        } catch (e) {}
      } else {
        state.staffMemberId = '';
        state.staffMemberName = '';
        try {
          localStorage.removeItem(KEYS.STAFF_MEMBER_ID);
          localStorage.removeItem(KEYS.STAFF_MEMBER_NAME);
        } catch (e) {}
      }
      if (chosenRole === 'rider') {
        var rLbl = matchedMember ? (matchedMember.name + ' (' + matchedMember.id + ')') : 'Rider';
        showRoleNotification('admin', '🔑 Rider Logged In', rLbl + ' logged into the Rider Portal.', { orderId: '__RIDER_DUTY__', eventType: 'rider_login' });
      }
      showToast('Opening ' + (matchedMember ? matchedMember.name : chosenRole.toUpperCase()) + '...');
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
if (typeof requestAppStoragePermissionOnStartup === 'function') {
  setTimeout(requestAppStoragePermissionOnStartup, 650);
}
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
  loadScriptsSequential(['./js/chatbot.js?v=23-43'], function () {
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
   GLOBAL LEFT-EDGE SWIPE-RIGHT-TO-GO-BACK GESTURE (ZERO WHITE PAGE!)
   - Checks canAppGoBack() FIRST!
   - If user CANNOT go back (Home / Main Tab): strict 10% rubber-band peek & instant spring-back (NEVER opens a white page!)
   - Blocks iOS Safari native blank white-page swipe completely.
   ========================================================= */
function canAppGoBack() {
  var openModals = document.querySelectorAll('.modal-backdrop.open');
  if (openModals.length > 0) {
    var topModal = openModals[openModals.length - 1];
    var mId = topModal.id || '';
    if (mId === 'modal-mandatory-location' || mId === 'modal-enable-notifications' || mId === 'modal-booking-gps-gate' || mId === 'modal-customer-feedback') {
      return false;
    }
    return true;
  }
  var shSheet = document.getElementById('share-sheet-backdrop');
  if (shSheet && shSheet.classList.contains('open')) return true;

  var staffScreen = document.getElementById('screen-staff');
  if (staffScreen && staffScreen.classList.contains('active')) {
    if (window.staffAccountOpen) return true;
    if (state.staffRole === 'admin') {
      if (state.adminPage === 'controls' && state.adminTab === 'orders' && typeof adminActiveOrderId !== 'undefined' && adminActiveOrderId) return true;
      if (state.adminPage === 'controls' && (state.adminTab === 'branding' || state.adminTab === 'cloud' || state.adminTab === 'security' || state.adminTab === 'roster' || state.adminTab === 'archive')) return true;
      if (state.adminPage === 'home' && state.adminHomeDetail) return true;
      if (state.adminPage === 'notifications') return true;
    }
    return false;
  }

  var custScreen = document.getElementById('screen-customer');
  if (custScreen && custScreen.classList.contains('active')) {
    if (typeof currentCustomerTab !== 'undefined' && currentCustomerTab === 'home' && state.selectedCategoryId && state.selectedCategoryId !== 'ALL') {
      return true;
    }
  }
  return false;
}

function performAppSmartBack() {
  var openModals = document.querySelectorAll('.modal-backdrop.open');
  if (openModals.length > 0) {
    var topModal = openModals[openModals.length - 1];
    var mId = topModal.id || '';
    if (mId === 'modal-mandatory-location' || mId === 'modal-enable-notifications' || mId === 'modal-booking-gps-gate' || mId === 'modal-customer-feedback') {
      return false;
    }
    topModal.classList.remove('open');
    if (mId === 'modal-rider-flow') {
      if (typeof clearRiderSwipeLocks === 'function') clearRiderSwipeLocks();
      if (typeof stopRiderFlowGpsWatch === 'function') stopRiderFlowGpsWatch();
    }
    return true;
  }

  var shSheet = document.getElementById('share-sheet-backdrop');
  if (shSheet && shSheet.classList.contains('open')) {
    shSheet.classList.remove('open');
    return true;
  }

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
      if (state.adminPage === 'controls' && (state.adminTab === 'branding' || state.adminTab === 'cloud' || state.adminTab === 'security' || state.adminTab === 'roster' || state.adminTab === 'archive')) {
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

(function wireDualEdgeSwipeBackGesture() {
  var pill = document.getElementById('edge-swipe-back-pill');
  var EDGE_ZONE_PX = 30;
  var TRIGGER_DX = 64;
  var active = false;
  var swipeSide = 'left';
  var canBack = false;
  var lockedHorizontal = false;
  var startX = 0;
  var startY = 0;
  var curProgress = 0;

  function resetVisuals() {
    if (pill) {
      pill.classList.remove('dragging', 'ready', 'blocked', 'from-right');
      pill.style.opacity = '0';
      pill.style.transform = 'translate3d(0px, -50%, 0)';
      pill.textContent = '←';
    }
  }

  document.addEventListener('touchstart', function (ev) {
    if (ev.touches.length !== 1) return;
    var t = ev.touches[0];
    var vw = window.innerWidth || 360;
    var isLeftEdge = t.clientX <= EDGE_ZONE_PX;
    var isRightEdge = t.clientX >= (vw - EDGE_ZONE_PX);
    if (!isLeftEdge && !isRightEdge) return;

    var isLiveRiderOpen = !!(document.getElementById('modal-live-rider') && document.getElementById('modal-live-rider').classList.contains('open'));
    if (ev.target && ev.target.closest) {
      if (ev.target.closest('.bp-swipe-track, .staff-tabs, .filter-chips-bar')) return;
      if (!isLiveRiderOpen && ev.target.closest('.sakura-map, .map-picker-box, .rider-fs-wrap')) return;
    }
    active = true;
    swipeSide = isLeftEdge ? 'left' : 'right';
    lockedHorizontal = false;
    canBack = canAppGoBack();
    startX = t.clientX;
    startY = t.clientY;
    curProgress = 0;
  }, { passive: true });

  document.addEventListener('touchmove', function (ev) {
    if (!active || ev.touches.length !== 1) return;
    var t = ev.touches[0];
    var rawDx = t.clientX - startX;
    var dy = t.clientY - startY;
    var inwardDx = (swipeSide === 'left') ? rawDx : (-rawDx);

    if (!lockedHorizontal) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(rawDx)) {
        active = false;
        resetVisuals();
        return;
      }
      if (inwardDx > 8 && inwardDx > Math.abs(dy)) {
        lockedHorizontal = true;
      } else {
        return;
      }
    }

    if (ev.cancelable) ev.preventDefault();
    if (inwardDx <= 0) {
      curProgress = 0;
      resetVisuals();
      return;
    }

    var vw = window.innerWidth || 360;
    var dirSign = (swipeSide === 'left') ? 1 : -1;
    if (pill) {
      pill.classList.toggle('from-right', swipeSide === 'right');
      pill.textContent = (swipeSide === 'left') ? '←' : '→';
    }

    if (!canBack) {
      var maxBouncePx = Math.max(24, Math.round(vw * 0.10));
      var rubberPx = Math.min(maxBouncePx, Math.round(inwardDx * 0.24));
      curProgress = rubberPx;
      if (pill) {
        pill.classList.add('dragging', 'blocked');
        pill.classList.remove('ready');
        pill.style.opacity = String(Math.min(0.45, (rubberPx / maxBouncePx) * 0.45));
        pill.style.transform = 'translate3d(' + (dirSign * Math.round(rubberPx * 0.85)) + 'px, -50%, 0)';
      }
      return;
    }

    curProgress = Math.min(96, inwardDx);
    if (pill) {
      pill.classList.add('dragging');
      pill.classList.remove('blocked');
      pill.classList.toggle('ready', curProgress >= TRIGGER_DX);
      pill.style.opacity = String(Math.min(1, curProgress / TRIGGER_DX));
      pill.style.transform = 'translate3d(' + (dirSign * Math.min(72, Math.round(curProgress * 0.72))) + 'px, -50%, 0)';
    }
  }, { passive: false });

  function finishEdgeSwipe() {
    if (!active) return;
    var shouldBack = canBack && lockedHorizontal && curProgress >= TRIGGER_DX;
    active = false;
    lockedHorizontal = false;
    curProgress = 0;
    resetVisuals();
    if (shouldBack) {
      if (performAppSmartBack()) {
        try { if (navigator.vibrate) navigator.vibrate(22); } catch (e) {}
      }
    }
  }

  document.addEventListener('touchend', finishEdgeSwipe, { passive: true });
  document.addEventListener('touchcancel', finishEdgeSwipe, { passive: true });

  // Android System Back Gesture / Back Button support ONLY on non-iOS devices!
  // (Skipping pushState on iOS prevents Safari/iOS PWA from ever sliding to a blank white page!)
  try {
    var isIos = (typeof isIosDeviceUser === 'function') ? isIosDeviceUser() : /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    if (!isIos) {
      window.history.replaceState({ sakuraNav: 'root' }, '');
      window.history.pushState({ sakuraNav: 'guard' }, '');
      window.addEventListener('popstate', function () {
        performAppSmartBack();
        try { window.history.pushState({ sakuraNav: 'guard' }, ''); } catch (e) {}
      });
      if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App && typeof window.Capacitor.Plugins.App.addListener === 'function') {
        window.Capacitor.Plugins.App.addListener('backButton', function () {
          performAppSmartBack();
        });
      }
    }
  } catch (e) {}
})();


/* =========================================================
   SAFE STAFF-MAP PIN INJECTOR & PIN EMOJI UPGRADER (v23.39)
   - Never alters map coordinates, tiles, zoom, or controls!
   - Automatically displays permanent named Vendor/Rider pins
     on ALL Rider & Admin live maps (including rider.js maps).
   ========================================================= */
(function installSafeStaffMapPinDecorator() {
  if (window.__sakuraStaffMapHookInstalled) return;
  window.__sakuraStaffMapHookInstalled = true;
  var PICKER_IDS = {
    'login-map-box': 1,
    'modal-map-box': 1,
    'edit-prof-map-box': 1,
    'admin-shop-map-box': 1,
    'booking-gps-map-box': 1,
    'staff-prof-map-box': 1
  };
  window.__sakuraTrackedStaffMaps = window.__sakuraTrackedStaffMaps || {};

  function wrapCreator() {
    if (typeof window.createSakuraSlippyMap !== 'function' || window.createSakuraSlippyMap.__sakuraWrapped) return;
    var origCreate = window.createSakuraSlippyMap;
    var wrappedCreate = function (containerId, opts) {
      var inst = origCreate.apply(this, arguments);
      try {
        if (inst && containerId && !PICKER_IDS[containerId] && (state.staffRole === 'rider' || state.staffRole === 'admin')) {
          window.__sakuraTrackedStaffMaps[containerId] = inst;
          if (typeof applyPinnedStaffMarkersToMap === 'function') {
            applyPinnedStaffMarkersToMap(inst);
          }
          if (typeof inst.destroy === 'function' && !inst.__sakuraDestroyWrapped) {
            var origDestroy = inst.destroy;
            inst.destroy = function () {
              try { delete window.__sakuraTrackedStaffMaps[containerId]; } catch (e) {}
              return origDestroy.apply(this, arguments);
            };
            inst.__sakuraDestroyWrapped = true;
          }
        }
      } catch (e) {}
      return inst;
    };
    wrappedCreate.__sakuraWrapped = true;
    window.createSakuraSlippyMap = wrappedCreate;
  }

  wrapCreator();
  setTimeout(wrapCreator, 300);

  try {
    var staffPortalEl = document.getElementById('staff-portal-body');
    if (staffPortalEl && typeof MutationObserver !== 'undefined') {
      var obs = new MutationObserver(function () {
        if (typeof upgradePinEmojisInElement === 'function') {
          upgradePinEmojisInElement(staffPortalEl);
        }
      });
      obs.observe(staffPortalEl, { childList: true, subtree: true });
    }
  } catch (e) {}
})();


// Native Android Hardware Back Handler (closes modals / sub-views first; double-back on Home to exit)
window.__sakuraLastBackExitAt = 0;
window.__sakuraHandleNativeBack = function () {
  try {
    if (typeof performAppSmartBack === 'function' && performAppSmartBack()) {
      return 'handled';
    }
    var custScreen = document.getElementById('screen-customer');
    if (custScreen && custScreen.classList.contains('active') && typeof currentCustomerTab !== 'undefined' && currentCustomerTab !== 'home') {
      if (typeof switchCustomerTab === 'function') switchCustomerTab('home');
      return 'handled';
    }
    var now = Date.now();
    if (now - (window.__sakuraLastBackExitAt || 0) < 2000) {
      return 'exit';
    }
    window.__sakuraLastBackExitAt = now;
    if (typeof showToast === 'function') showToast('Press back again to exit Sakura');
    return 'handled';
  } catch (e) {
    return 'exit';
  }
};

// Home Screen Long-Press Shortcut Handler (Instant Pickup / Track Orders)
window.__sakuraHandleShortcut = function (action) {
  var sc = String(action || '').trim().toLowerCase();
  if (!sc) return;
  setTimeout(function () {
    try {
      if (state.staffRole) return;
      var custScreen = document.getElementById('screen-customer');
      if (!custScreen || !custScreen.classList.contains('active')) return;
      if (sc === 'orders') {
        if (typeof switchCustomerTab === 'function') switchCustomerTab('orders');
      } else if (sc === 'instant') {
        if (typeof switchCustomerTab === 'function') switchCustomerTab('home');
        var instBtn = document.getElementById('instant-pickup-btn');
        if (instBtn) instBtn.click();
      }
    } catch (e) {}
  }, 450);
};

// Check URL ?shortcut= or native Android shortcut extra + update sync pill on boot
try {
  if (typeof updateOfflineSyncQueuePill === 'function') updateOfflineSyncQueuePill();
  var scUrl = new URLSearchParams(window.location.search || '').get('shortcut') || '';
  var brSc = window.SakuraAndroid || window.Android || window.AndroidInterface;
  var scNative = (brSc && typeof brSc.consumePendingShortcut === 'function') ? String(brSc.consumePendingShortcut() || '') : '';
  if (scNative || scUrl) {
    window.__sakuraHandleShortcut(scNative || scUrl);
  }
} catch (e) {}
