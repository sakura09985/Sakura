'use strict';
/* Sakura Dry Cleaners — Core Engine */
function purgeHostingBadges() {
  try {
    var bad = document.querySelectorAll('iframe[src*="netlify"], a[href*="netlify.com"], [id*="netlify"], [class*="netlify"]');
    for (var i = 0; i < bad.length; i++) {
      if (bad[i] && bad[i].parentNode) bad[i].parentNode.removeChild(bad[i]);
    }
  } catch (e) {}
}
purgeHostingBadges();
try {
  var obs = new MutationObserver(function () { purgeHostingBadges(); });
  obs.observe(document.documentElement, { childList: true, subtree: true });
} catch (e) {}

var KEYS = {
  TERMS: 'sakura_terms_accepted',
  CUSTOMERS: 'sakura_customers_v1',
  ACTIVE_PHONE: 'sakura_active_phone_v1',
  CART: 'sakura_cart_v1',
  ORDERS: 'sakura_orders_v1',
  CATALOG: 'sakura_catalog_v1',
  CATALOG_VER: 'sakura_catalog_ver_v1',
  CATALOG_DIRTY: 'sakura_catalog_dirty_v1',
  CATALOG_ERR: 'sakura_catalog_err_v1',
  CATALOG_BUNDLE_VER: 'sakura_catalog_bundle_ver_v1',
  FEEDBACK_DISMISSED: 'sakura_feedback_dismissed_v1',
  CACHE_BUST_VER: 'sakura_cache_bust_ver_v1',
  FULL_RESET_VER: 'sakura_full_reset_ver_v1',
  SETTINGS: 'sakura_settings_v1',
  PINS: 'sakura_pins_v1',
  STAFF_ROLE: 'sakura_staff_role_v1',
  STAFF_MEMBER_ID: 'sakura_staff_member_id_v1',
  STAFF_MEMBER_NAME: 'sakura_staff_member_name_v1',
  NOTIF_EVENT_DEDUPE: 'sakura_notif_event_dedupe_v1',
  NOTIF_GATE_DISMISSED: 'sakura_notif_gate_dismissed_v1',
  LOGO: 'sakura_custom_logo',
  PENDING_REF: 'sakura_pending_ref_v1',
  FIREBASE_URL: 'sakura_firebase_db_url_v1',
  FIREBASE_AUTH: 'sakura_firebase_auth_v1',
  DELETED_ORDERS: 'sakura_deleted_orders_v1',
  SEASONAL_PRESET: 'sakura_seasonal_preset_v1',
  REFERRALS: 'sakura_referrals_v1',
  THEME: 'sakura_theme_mode_v1',
  STAFF_SESSION_PIN: 'sakura_staff_session_pin_v1',
  STAFF_PIN_RELOGIN: 'sakura_staff_pin_relogin_v1',
  ADMIN_LOGOUT_UNLOCKED: 'sakura_admin_logout_unlocked_v1',
  PERMANENT_LEDGER: 'sakura_permanent_ledger_v1',
  RIDER_PROFILES_CACHE: 'sakura_rider_profiles_cache_v1'
};

// Exact Sakura Dry Cleaners coordinates: 29.3854421, 76.9487159
var PERSONAL_RIDER_LANG_KEY = 'sakura_personal_rider_lang_v1';
var PERSONAL_EMP_LANG_KEY = 'sakura_personal_emp_lang_v1';

function getPersonalPortalLang(role) {
  try {
    var key = (role === 'rider') ? PERSONAL_RIDER_LANG_KEY : PERSONAL_EMP_LANG_KEY;
    var saved = localStorage.getItem(key);
    if (saved === 'en' || saved === 'hi') return saved;
  } catch (e) {}
  return 'hi';
}

function setPersonalPortalLang(role, lang) {
  var clean = (lang === 'en') ? 'en' : 'hi';
  try {
    var key = (role === 'rider') ? PERSONAL_RIDER_LANG_KEY : PERSONAL_EMP_LANG_KEY;
    localStorage.setItem(key, clean);
  } catch (e) {}
  return clean;
}

(function detectLowPowerDeviceMode() {
  try {
    var mem = Number(navigator.deviceMemory || 0);
    var cores = Number(navigator.hardwareConcurrency || 0);
    var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
    var slowNet = !!(conn && (conn.saveData || conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g' || conn.effectiveType === '3g'));
    var isLow = (mem > 0 && mem <= 3) || (cores > 0 && cores <= 4) || slowNet;
    if (isLow) document.documentElement.classList.add('low-ram-mode');
  } catch (e) {}
})();

function getRiderGpsIntervalSec() {
  var raw = Number(state && state.settings && state.settings.riderGpsIntervalSec);
  if (isNaN(raw) || raw < 5) return 5;
  if (raw > 60) return 60;
  return Math.round(raw);
}

function getRiderGpsIntervalMs() {
  return getRiderGpsIntervalSec() * 1000;
}

var DEFAULT_SETTINGS = {
  businessName: 'Sakura Dry Cleaners',
  address: 'Virat Nagar Phase 2, Panipat, Haryana, India',
  whatsappNumber: '919350726785',
  displayPhone: '9350726785',
  whatsappHandle: '@sakuradrycleaners',
  instagram: '@sakuradrycleaner',
  gmail: 'sakuradrycleaner@gmail.com',
  websiteUrl: '',
  googleReviewUrl: '',
  expressSurchargePct: 30,
  shopLat: 29.3854421,
  shopLng: 76.9487159,
  freeDeliveryKm: 1.0,
  perKmRate: 15,
  maxDeliveryKm: 10,
  smartShareUrl: 'https://sakura09985.github.io/Sakura/go.html',
  aiProxyUrl: '',
  weatherApiKey: '',
  riderName: 'Sakura Delivery Partner',
  riderPhone: '',
  riderPhoto: '',
  riderLang: 'hi',
  employeeLang: 'hi',
  bookingOpen: true,
  bookingClosedMsg: 'Sakura Dry Cleaners is currently closed for pickups. You can browse rates and book once we reopen!',
  riderGpsIntervalSec: 5,
  promoBannerActive: false,
  promoBannerText: '',
  showAllFileDiscounts: false,
  customItemDiscounts: {},
  discountConfigUpdatedAt: '',
  blockedPhones: [],
  vendors: [
    { id: 'VENDOR-01', name: 'Chauhan', pin: '111111', lockedDeviceId: '' },
    { id: 'VENDOR-02', name: 'Vendor 2', pin: '112233', lockedDeviceId: '' }
  ],
  riders: [
    { id: 'RDR-01', name: 'Rider 1', pin: '222222', lockedDeviceId: '' }
  ]
};

function getConfiguredVendorsList() {
  var raw = (typeof state !== 'undefined' && state.settings && Array.isArray(state.settings.vendors) && state.settings.vendors.length)
    ? state.settings.vendors
    : DEFAULT_SETTINGS.vendors;
  var fallbackPin = (typeof state !== 'undefined' && state.pins && state.pins.employee) ? String(state.pins.employee) : '111111';
  var out = [];
  for (var i = 0; i < raw.length; i++) {
    var v = raw[i];
    if (!v || !v.id || !v.name) continue;
    var p = String(v.pin || '').replace(/\D/g, '');
    if (p.length !== 6) p = (i === 0 ? fallbackPin : String(110000 + ((i + 1) * 1111)).slice(0, 6));
    var hasPin = (v.pinLat != null && v.pinLng != null && !isNaN(Number(v.pinLat)) && !isNaN(Number(v.pinLng)));
    out.push({
      id: String(v.id),
      name: String(v.name),
      pin: p,
      lockedDeviceId: String(v.lockedDeviceId || ''),
      pinUpdatedAt: String(v.pinUpdatedAt || ''),
      selfName: String(v.selfName || ''),
      selfPhone: String(v.selfPhone || ''),
      addressText: String(v.addressText || ''),
      pinLat: hasPin ? Number(v.pinLat) : null,
      pinLng: hasPin ? Number(v.pinLng) : null,
      pinMapsUrl: hasPin ? String(v.pinMapsUrl || ('https://maps.google.com/?q=' + Number(v.pinLat) + ',' + Number(v.pinLng))) : '',
      locationPinnedAt: String(v.locationPinnedAt || '')
    });
  }
  return out;
}

function getConfiguredRidersList() {
  if (typeof state !== 'undefined' && state.settings && state.settings.ridersCustomized && Array.isArray(state.settings.riders) && state.settings.riders.length === 0) {
    return [];
  }
  var raw = (typeof state !== 'undefined' && state.settings && Array.isArray(state.settings.riders) && state.settings.riders.length)
    ? state.settings.riders
    : DEFAULT_SETTINGS.riders;
  var fallbackPin = (typeof state !== 'undefined' && state.pins && state.pins.rider) ? String(state.pins.rider) : '222222';
  var out = [];
  for (var i = 0; i < raw.length; i++) {
    var r = raw[i];
    if (!r || !r.id || !r.name) continue;
    var p = String(r.pin || '').replace(/\D/g, '');
    if (p.length !== 6) p = (i === 0 ? fallbackPin : String(220000 + ((i + 1) * 1111)).slice(0, 6));
    var hasPin = (r.pinLat != null && r.pinLng != null && !isNaN(Number(r.pinLat)) && !isNaN(Number(r.pinLng)));
    out.push({
      id: String(r.id),
      name: String(r.name),
      pin: p,
      lockedDeviceId: String(r.lockedDeviceId || ''),
      pinUpdatedAt: String(r.pinUpdatedAt || ''),
      selfName: String(r.selfName || ''),
      selfPhone: String(r.selfPhone || ''),
      addressText: String(r.addressText || ''),
      pinLat: hasPin ? Number(r.pinLat) : null,
      pinLng: hasPin ? Number(r.pinLng) : null,
      pinMapsUrl: hasPin ? String(r.pinMapsUrl || ('https://maps.google.com/?q=' + Number(r.pinLat) + ',' + Number(r.pinLng))) : '',
      locationPinnedAt: String(r.locationPinnedAt || ''),
      hasSelfPhoto: !!r.hasSelfPhoto,
      verificationStatus: String(r.verificationStatus || ''),
      verifiedAt: String(r.verifiedAt || ''),
      submittedAt: String(r.submittedAt || '')
    });
  }
  return out;
}

function getStaffPinReloginHint() {
  try {
    var raw = localStorage.getItem(KEYS.STAFF_PIN_RELOGIN);
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    if (parsed && (parsed.role === 'rider' || parsed.role === 'employee')) return parsed;
  } catch (e) {}
  return null;
}

function setStaffPinReloginHint(role, memberId, name) {
  try {
    localStorage.setItem(KEYS.STAFF_PIN_RELOGIN, JSON.stringify({
      role: String(role || ''),
      memberId: String(memberId || ''),
      name: String(name || ''),
      at: new Date().toISOString()
    }));
  } catch (e) {}
}

function clearStaffPinReloginHint() {
  try { localStorage.removeItem(KEYS.STAFF_PIN_RELOGIN); } catch (e) {}
}

function openSakuraGmailSupport(emailRaw) {
  var toEmail = String(emailRaw || (state && state.settings && state.settings.gmail) || 'sakuradrycleaner@gmail.com').trim();
  var subj = 'Sakura Dry Cleaners Support';
  var webGmailUrl = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(toEmail) + '&su=' + encodeURIComponent(subj);
  var ua = String(navigator.userAgent || '');
  var isIos = /iPhone|iPad|iPod/i.test(ua);
  if (isIos) {
    var iosGmailUrl = 'googlegmail:///co?to=' + encodeURIComponent(toEmail) + '&subject=' + encodeURIComponent(subj);
    var leftPage = false;
    var onVis = function () { if (document.hidden) leftPage = true; };
    document.addEventListener('visibilitychange', onVis, { once: true });
    window.location.href = iosGmailUrl;
    setTimeout(function () {
      document.removeEventListener('visibilitychange', onVis);
      if (!leftPage && document.visibilityState === 'visible') {
        window.open(webGmailUrl, '_blank', 'noopener');
      }
    }, 750);
    return;
  }
  window.open(webGmailUrl, '_blank', 'noopener');
}

function enforceStaffDeviceLockSession() {
  if (typeof state === 'undefined') return;
  if (state.staffRole !== 'employee' && state.staffRole !== 'rider') return;
  var prevRole = state.staffRole;
  var myMemberId = String(state.staffMemberId || '').trim();
  if (!myMemberId) return;
  var myDev = typeof getDeviceNotifId === 'function' ? getDeviceNotifId() : '';
  var savedSessionPin = '';
  try { savedSessionPin = String(localStorage.getItem(KEYS.STAFF_SESSION_PIN) || '').trim(); } catch (e) {}

  var roster = prevRole === 'employee' ? getConfiguredVendorsList() : getConfiguredRidersList();
  var found = null;
  for (var i = 0; i < roster.length; i++) {
    if (roster[i].id === myMemberId) { found = roster[i]; break; }
  }

  var pinChanged = !!(found && savedSessionPin && String(found.pin) !== savedSessionPin);
  var deviceMismatch = !!(found && found.lockedDeviceId && myDev && found.lockedDeviceId !== myDev);
  var adminClearedLock = !!(found && !found.lockedDeviceId && savedSessionPin && String(found.pin) !== savedSessionPin);

  if (!found || pinChanged || deviceMismatch || adminClearedLock) {
    if (typeof destroyRiderFullMap === 'function') destroyRiderFullMap();
    if (typeof stopRiderFlowGpsWatch === 'function') stopRiderFlowGpsWatch();
    if (typeof closeStaffAccountView === 'function') closeStaffAccountView();
    state.staffRole = '';
    state.staffMemberId = '';
    state.staffMemberName = '';
    try {
      localStorage.removeItem(KEYS.STAFF_ROLE);
      localStorage.removeItem(KEYS.STAFF_MEMBER_ID);
      localStorage.removeItem(KEYS.STAFF_MEMBER_NAME);
      localStorage.removeItem(KEYS.STAFF_SESSION_PIN);
    } catch (e) {}
    if (typeof syncNativeNotificationConfig === 'function') syncNativeNotificationConfig();
    var rNav = document.getElementById('rider-bottom-nav');
    if (rNav) rNav.style.display = 'none';
    var eNav = document.getElementById('employee-bottom-nav');
    if (eNav) eNav.style.display = 'none';

    if (found && (pinChanged || adminClearedLock)) {
      setStaffPinReloginHint(prevRole, found.id, found.selfName || found.name);
      if (typeof renderLoginScreen === 'function') {
        renderLoginScreen();
        showScreen('screen-login');
      }
      if (typeof openStaffPinReloginModal === 'function') {
        openStaffPinReloginModal(prevRole, found.selfName || found.name);
      }
      showToast('🔐 PIN updated by Admin. Enter your new 6-digit PIN to continue.');
      return;
    }

    clearStaffPinReloginHint();
    if (typeof getCurrentCustomer === 'function' && getCurrentCustomer()) {
      if (typeof enterCustomerApp === 'function') enterCustomerApp();
    } else if (typeof renderLoginScreen === 'function') {
      renderLoginScreen();
      showScreen('screen-login');
    }
    showToast(!found ? '🔒 Access removed by Admin.' : '🔒 Session ended because another device took over.');
    return;
  }

  var dispName = (prevRole === 'rider' && found.selfName) ? found.selfName : found.name;
  if (dispName && dispName !== state.staffMemberName) {
    state.staffMemberName = dispName;
    try { localStorage.setItem(KEYS.STAFF_MEMBER_NAME, dispName); } catch (e) {}
  }
}

function getVendorDisplayName(vendorId, fallbackName) {
  if (fallbackName && String(fallbackName).trim()) return String(fallbackName).trim();
  var cleanId = String(vendorId || '').trim().toUpperCase();
  if (!cleanId) return 'Vendor';
  var list = getConfiguredVendorsList();
  for (var i = 0; i < list.length; i++) {
    if (String(list[i].id || '').toUpperCase() === cleanId) return list[i].name;
  }
  return cleanId;
}

var DEFAULT_PINS = {
  admin: '123456',
  employee: '111111',
  rider: '222222'
};

/* =========================================================
   ANTI-FAKE CUSTOMER SECURITY GUARD (₹0 COST)
   - Strict Indian 10-digit phone check
   - 90s order spam cooldown
   - Admin 1-tap Block/Unblock (Firebase synced)
   - First-Order Call-to-Confirm badge for Staff/Rider
   ========================================================= */
var LAST_ORDER_COOLDOWN_KEY = 'sakura_last_order_ts_v1';
var ORDER_COOLDOWN_MS = 10000;        // 10s minimum gap between consecutive / instant orders
var ORDER_CONFIRM_WINDOW_MS = 30000;  // 30s order confirmation window
var ORDER_EDIT_WINDOW_MS = 30000;     // 30s customer edit order window (pauses while editing!)


/* =========================================================
   SCHEDULE PICKUP DATE & TIME SLOT ENGINE (v23.35)
   ========================================================= */
var SAKURA_PICKUP_SLOTS = [
  { id: '10_12', label: '10:00 AM – 12:00 PM', startHour: 10, endHour: 12 },
  { id: '12_14', label: '12:00 PM – 02:00 PM', startHour: 12, endHour: 14 },
  { id: '14_16', label: '02:00 PM – 04:00 PM', startHour: 14, endHour: 16 },
  { id: '16_18', label: '04:00 PM – 06:00 PM', startHour: 16, endHour: 18 },
  { id: '18_20', label: '06:00 PM – 08:00 PM', startHour: 18, endHour: 20 }
];

function getLocalIsoDateByOffset(daysOffset) {
  var d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + Number(daysOffset || 0));
  var y = d.getFullYear();
  var m = String(d.getMonth() + 1).padStart(2, '0');
  var day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function isSundayIsoDate(isoDate) {
  if (!isoDate) return false;
  var parts = String(isoDate).split('-');
  if (parts.length !== 3) return false;
  var dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return dt.getDay() === 0;
}

function getAvailablePickupSlotsForDate(isoDate) {
  if (!isoDate || isSundayIsoDate(isoDate)) return [];
  var todayIso = getLocalIsoDateByOffset(0);
  if (isoDate !== todayIso) return SAKURA_PICKUP_SLOTS.slice();
  var now = new Date();
  var nowMins = (now.getHours() * 60) + now.getMinutes();
  // Allow booking a slot for Today if at least 45 minutes remain before slot end
  return SAKURA_PICKUP_SLOTS.filter(function (s) {
    return (s.endHour * 60) - nowMins >= 45;
  });
}

function getAvailablePickupDates(daysCount) {
  var count = Number(daysCount || 7);
  var out = [];
  var monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var maxLookahead = count + 6;
  for (var i = 0; i < maxLookahead && out.length < count; i++) {
    var iso = getLocalIsoDateByOffset(i);
    var parts = iso.split('-');
    var dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (dt.getDay() === 0) continue;
    if (i === 0 && getAvailablePickupSlotsForDate(iso).length === 0) continue;
    var shortDate = dt.getDate() + ' ' + monthNames[dt.getMonth()];
    var chipLabel = (i === 0) ? ('Today, ' + shortDate) : ((i === 1) ? ('Tomorrow, ' + shortDate) : (dayNames[dt.getDay()] + ', ' + shortDate));
    out.push({ iso: iso, label: chipLabel });
  }
  return out;
}

function formatScheduledPickupLabel(isoDate, slotLabel) {
  if (!isoDate || !slotLabel) return '';
  var dates = getAvailablePickupDates(14);
  for (var i = 0; i < dates.length; i++) {
    if (dates[i].iso === isoDate) return dates[i].label + ' • ' + slotLabel;
  }
  try {
    var parts = String(isoDate).split('-');
    var dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    var nice = dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    return nice + ' • ' + slotLabel;
  } catch (e) {
    return isoDate + ' • ' + slotLabel;
  }
}

function ensureValidScheduledPickupSelection() {
  var dates = getAvailablePickupDates(7);
  if (!dates.length) return { date: '', slot: '', label: '' };
  var curDate = String(state.scheduledPickupDate || '');
  var dateOk = dates.some(function (d) { return d.iso === curDate; });
  if (!dateOk) {
    curDate = dates[0].iso;
    state.scheduledPickupDate = curDate;
  }
  var slots = getAvailablePickupSlotsForDate(curDate);
  if (!slots.length && dates.length > 1) {
    curDate = dates[1].iso;
    state.scheduledPickupDate = curDate;
    slots = getAvailablePickupSlotsForDate(curDate);
  }
  var curSlot = String(state.scheduledPickupSlot || '');
  var slotOk = slots.some(function (s) { return s.label === curSlot; });
  if (!slotOk && slots.length) {
    curSlot = slots[0].label;
    state.scheduledPickupSlot = curSlot;
  }
  return {
    date: curDate,
    slot: curSlot,
    label: formatScheduledPickupLabel(curDate, curSlot)
  };
}

function getOrderScheduledPickupText(ord) {
  if (!ord) return '';
  if (ord.pickupMode === 'scheduled') {
    if (ord.scheduledPickupLabel) return String(ord.scheduledPickupLabel);
    if (ord.scheduledPickupDate && ord.scheduledPickupSlot) {
      return formatScheduledPickupLabel(ord.scheduledPickupDate, ord.scheduledPickupSlot);
    }
  }
  return '';
}


/* =========================================================
   v23.39: RED WATER-DROP PIN (GREEN CENTER DOT),
   PERMANENT NAMED STAFF MAP PINS & UPHOLSTERY SPLIT HELPERS
   ========================================================= */
function sakuraDropPinHtml(sizePx) {
  var w = Number(sizePx || 14);
  var h = Math.round(w * 1.25);
  return '<span class="sakura-drop-pin-ico" aria-hidden="true"><svg viewBox="0 0 24 30" width="' + w + '" height="' + h + '" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 1.5C6.48 1.5 2 5.98 2 11.5C2 18.75 10.65 27.3 11.4 28.02C11.74 28.35 12.26 28.35 12.6 28.02C13.35 27.3 22 18.75 22 11.5C22 5.98 17.52 1.5 12 1.5Z" fill="#DC2626" stroke="#FFFFFF" stroke-width="1.8"/><circle cx="12" cy="11.5" r="4.3" fill="#FFFFFF"/></svg></span>';
}

function upgradePinEmojisInElement(rootEl) {
  if (!rootEl || !rootEl.querySelectorAll) return;
  try {
    var walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null, false);
    var toReplace = [];
    var node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue || node.nodeValue.indexOf('📍') === -1) continue;
      var p = node.parentElement;
      if (!p) continue;
      var tn = p.tagName;
      if (tn === 'SCRIPT' || tn === 'STYLE' || tn === 'TEXTAREA' || tn === 'INPUT' || tn === 'OPTION') continue;
      toReplace.push(node);
    }
    for (var i = 0; i < toReplace.length; i++) {
      var tNode = toReplace[i];
      var parts = tNode.nodeValue.split('📍');
      var frag = document.createDocumentFragment();
      for (var k = 0; k < parts.length; k++) {
        if (parts[k]) frag.appendChild(document.createTextNode(parts[k]));
        if (k < parts.length - 1) {
          var tmp = document.createElement('span');
          tmp.innerHTML = sakuraDropPinHtml(14);
          if (tmp.firstChild) frag.appendChild(tmp.firstChild);
        }
      }
      if (tNode.parentNode) tNode.parentNode.replaceChild(frag, tNode);
    }
  } catch (e) {}
}

function getOrderDisplayStatus(ord) {
  if (!ord) return 'Pickup Requested';
  var raw = String(ord.status || 'Pickup Requested');
  var uphMode = ord.upholsteryMode || getOrderUpholsteryKind(ord.items);
  if (raw === 'Pickup Requested' && uphMode === 'upholstery_only') {
    return 'Booking Requested';
  }
  return raw;
}

function splitOrderItemsByUpholstery(items) {
  var pickupItems = [];
  var upholsteryItems = [];
  if (!Array.isArray(items)) return { pickupItems: pickupItems, upholsteryItems: upholsteryItems };
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (!it) continue;
    if (isOnsiteUpholsteryItem(it)) upholsteryItems.push(it);
    else pickupItems.push(it);
  }
  return { pickupItems: pickupItems, upholsteryItems: upholsteryItems };
}

function getAllPinnedStaffLocations() {
  var out = [];
  try {
    var vendors = getConfiguredVendorsList();
    for (var i = 0; i < vendors.length; i++) {
      var v = vendors[i];
      if (v && v.pinLat != null && v.pinLng != null && !isNaN(Number(v.pinLat)) && !isNaN(Number(v.pinLng))) {
        out.push({
          key: 'staff_pin_vendor_' + v.id,
          role: 'employee',
          id: v.id,
          label: String(v.selfName || v.name || v.id).trim(),
          phone: String(v.selfPhone || '').trim(),
          addressText: String(v.addressText || '').trim(),
          lat: Number(v.pinLat),
          lng: Number(v.pinLng)
        });
      }
    }
    var riders = getConfiguredRidersList();
    for (var j = 0; j < riders.length; j++) {
      var r = riders[j];
      if (r && r.pinLat != null && r.pinLng != null && !isNaN(Number(r.pinLat)) && !isNaN(Number(r.pinLng))) {
        out.push({
          key: 'staff_pin_rider_' + r.id,
          role: 'rider',
          id: r.id,
          label: String(r.selfName || r.name || r.id).trim(),
          phone: String(r.selfPhone || '').trim(),
          addressText: String(r.addressText || '').trim(),
          lat: Number(r.pinLat),
          lng: Number(r.pinLng)
        });
      }
    }
  } catch (e) {}
  return out;
}

function buildStaffNamedDropPinHtml(displayName) {
  var safeName = esc(String(displayName || 'Staff'));
  return (
    '<div class="staff-named-pin-wrap">' +
      '<div class="staff-named-pin-tag">' + safeName + '</div>' +
      '<svg viewBox="0 0 24 30" width="26" height="32" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 6px rgba(0,0,0,0.45));">' +
        '<path d="M12 1.5C6.48 1.5 2 5.98 2 11.5C2 18.75 10.65 27.3 11.4 28.02C11.74 28.35 12.26 28.35 12.6 28.02C13.35 27.3 22 18.75 22 11.5C22 5.98 17.52 1.5 12 1.5Z" fill="#DC2626" stroke="#FFFFFF" stroke-width="1.8"/>' +
        '<circle cx="12" cy="11.5" r="4.4" fill="#FFFFFF"/>' +
      '</svg>' +
    '</div>'
  );
}

function applyPinnedStaffMarkersToMap(mapInst) {
  if (!mapInst || typeof mapInst.setMarker !== 'function') return;
  try {
    var pinned = getAllPinnedStaffLocations();
    var nextKeys = {};
    for (var i = 0; i < pinned.length; i++) {
      var p = pinned[i];
      nextKeys[p.key] = true;
      mapInst.setMarker(p.key, p.lat, p.lng, buildStaffNamedDropPinHtml(p.label), 14, 34, '');
    }
    var prevKeys = Array.isArray(mapInst.__sakuraStaffPinKeys) ? mapInst.__sakuraStaffPinKeys : [];
    for (var k = 0; k < prevKeys.length; k++) {
      if (!nextKeys[prevKeys[k]]) {
        if (typeof mapInst.removeMarker === 'function') {
          mapInst.removeMarker(prevKeys[k]);
        } else {
          mapInst.setMarker(prevKeys[k], 0, 0, '', 0, 0, '');
        }
      }
    }
    mapInst.__sakuraStaffPinKeys = Object.keys(nextKeys);
  } catch (e) {}
}

function refreshAllTrackedStaffMaps() {
  try {
    if (window.__sakuraTrackedStaffMaps) {
      var ids = Object.keys(window.__sakuraTrackedStaffMaps);
      for (var i = 0; i < ids.length; i++) {
        applyPinnedStaffMarkersToMap(window.__sakuraTrackedStaffMaps[ids[i]]);
      }
    }
    if (typeof adminEmbeddedRiderMap !== 'undefined' && adminEmbeddedRiderMap) {
      applyPinnedStaffMarkersToMap(adminEmbeddedRiderMap);
    }
    if (typeof liveTrackerMapInst !== 'undefined' && liveTrackerMapInst && (state.staffRole === 'admin' || state.staffRole === 'rider')) {
      applyPinnedStaffMarkersToMap(liveTrackerMapInst);
    }
  } catch (e) {}
}

function isOnsiteUpholsteryItem(entry) {
  if (!entry) return false;
  var nm = String(entry.name || '');
  if (/sofa\s*cover/i.test(nm)) return false;
  if (/sofa|mattress|carpet/i.test(nm)) return true;
  var cid = String(entry.categoryId || '');
  var srv = String(entry.service || '').toLowerCase();
  var cname = String(entry.categoryName || '').toLowerCase();
  if (cid === 'cat_upholstery' || srv === 'upholstery' || cname.indexOf('upholstery') !== -1) return true;
  return false;
}

function getOrderUpholsteryKind(itemsArr) {
  if (!Array.isArray(itemsArr) || !itemsArr.length) return 'none';
  var hasUph = false;
  var hasNormal = false;
  for (var i = 0; i < itemsArr.length; i++) {
    if (isOnsiteUpholsteryItem(itemsArr[i])) hasUph = true;
    else hasNormal = true;
  }
  if (hasUph && !hasNormal) return 'upholstery_only';
  if (hasUph && hasNormal) return 'mixed';
  return 'none';
}

function normalizeIndianPhone10(raw) {
  var d = String(raw || '').replace(/\D/g, '');
  if (d.length === 12 && d.indexOf('91') === 0) d = d.slice(2);
  if (d.length === 11 && d.indexOf('0') === 0) d = d.slice(1);
  return d;
}

function isValidIndianMobile(raw) {
  var d = normalizeIndianPhone10(raw);
  if (!/^[6-9]\d{9}$/.test(d)) return false;
  if (/^(\d)\1{9}$/.test(d)) return false;
  if (d === '9876543210' || d === '9123456789' || d === '8765432109' || d === '7654321098' || d === '6543210987') return false;
  return true;
}

function getBlockedPhonesList() {
  var arr = (state && state.settings && Array.isArray(state.settings.blockedPhones)) ? state.settings.blockedPhones : [];
  return arr.map(function (p) { return normalizeIndianPhone10(p); }).filter(Boolean);
}

function isPhoneBlocked(phone) {
  var d = normalizeIndianPhone10(phone);
  if (!d) return false;
  return getBlockedPhonesList().indexOf(d) !== -1;
}

function toggleBlockedPhone(phone) {
  var d = normalizeIndianPhone10(phone);
  if (!d) return false;
  var list = getBlockedPhonesList();
  var idx = list.indexOf(d);
  var nowBlocked = false;
  if (idx !== -1) {
    list.splice(idx, 1);
    nowBlocked = false;
  } else {
    list.push(d);
    nowBlocked = true;
  }
  state.settings.blockedPhones = list;
  writeJSON(KEYS.SETTINGS, state.settings);
  pushConfigToCloud();
  return nowBlocked;
}

function isCustomerFirstOrder(ord) {
  if (!ord || !ord.customerPhone) return false;
  var ph = normalizeIndianPhone10(ord.customerPhone);
  var validOrders = (state.orders || []).filter(function (o) {
    return o && normalizeIndianPhone10(o.customerPhone) === ph && o.status !== 'Cancelled';
  });
  if (validOrders.length === 0) return false;
  if (validOrders.length === 1) return true;
  var earliest = validOrders[0];
  for (var i = 1; i < validOrders.length; i++) {
    if (String(validOrders[i].createdAt || '') < String(earliest.createdAt || '')) earliest = validOrders[i];
  }
  return earliest && earliest.orderId === ord.orderId;
}

function renderFirstOrderBadgeHtml(ord, isHindi) {
  if (!isCustomerFirstOrder(ord)) return '';
  var txt = isHindi ? '🆕 पहला ऑर्डर — पहले कॉल करें' : '🆕 First Order — Call to Confirm';
  return '<div style="display:inline-flex;align-items:center;gap:4px;margin:4px 0 6px;padding:3px 8px;border-radius:999px;background:#FEF3C7;border:1px solid #F59E0B;color:#92400E;font-size:11px;font-weight:800;">' + txt + '</div>';
}


/* =========================================================
   PROFESSIONAL CUSTOM VECTOR SVG ICONS PER CATEGORY (NO EMOJIS)
   ========================================================= */
var CATEGORY_SVG_THEMES = {
  mens: {
    bg: '#EFF6FF', bd: '#BFDBFE', bgDark: 'rgba(59,130,246,0.18)', bdDark: 'rgba(147,197,253,0.38)',
    svg: '<path d="M9 3l3 2.5L15 3l4.5 2.5L21 9.5l-3.2 1.8V21H6.2v-9.7L3 9.5l1.5-4L9 3z" fill="#BFDBFE" stroke="#1D4ED8" stroke-width="1.7"/><path d="M9 3l3 2.8L15 3" fill="none" stroke="#1E3A8A" stroke-width="1.8"/><path d="M12 5.8v2.2" stroke="#DC2626" stroke-width="1.8"/><path d="M10.7 8.4L12 17.5l1.3-9.1z" fill="#EF4444" stroke="#B91C1C" stroke-width="1.2"/>'
  },
  ladies: {
    bg: '#FDF2F8', bd: '#FBCFE8', bgDark: 'rgba(236,72,153,0.18)', bdDark: 'rgba(249,168,212,0.38)',
    svg: '<path d="M9.5 3.5L12 6l2.5-2.5 2 2-1.8 4.2L19 20.5H5l4.3-10.8-1.8-4.2 2-2z" fill="#FBCFE8" stroke="#BE185D" stroke-width="1.7"/><path d="M9.1 9.8h5.8" stroke="#F59E0B" stroke-width="2.1"/><path d="M12 11.5v8.5" stroke="#DB2777" stroke-width="1.2" opacity="0.55"/>'
  },
  kids: {
    bg: '#FFFBEB', bd: '#FDE68A', bgDark: 'rgba(245,158,11,0.18)', bdDark: 'rgba(252,211,77,0.38)',
    svg: '<path d="M8.5 4h7l2.5 3.5-2 1.8V14l-1.5 6.5h-5L8 14V9.3L6 7.5 8.5 4z" fill="#FDE68A" stroke="#D97706" stroke-width="1.7"/><circle cx="12" cy="10.2" r="1.9" fill="#38BDF8" stroke="#0284C7" stroke-width="1.3"/><path d="M9.8 15.2h4.4" stroke="#EA580C" stroke-width="1.8"/>'
  },
  unisex: {
    bg: '#F0FDFA', bd: '#99F6E4', bgDark: 'rgba(20,184,166,0.18)', bdDark: 'rgba(94,234,212,0.38)',
    svg: '<path d="M8 4.5a4 4 0 0 1 8 0l3.5 3-1.5 3.5-1.5-.8V20.5h-9V10.2L6 11 4.5 7.5 8 4.5z" fill="#99F6E4" stroke="#0F766E" stroke-width="1.7"/><path d="M10 7.2v4M14 7.2v4" stroke="#0D9488" stroke-width="1.6"/><rect x="9.3" y="14.8" width="5.4" height="3.4" rx="1" fill="#5EEAD4" stroke="#0F766E" stroke-width="1.4"/>'
  },
  winter: {
    bg: '#F0F9FF', bd: '#BAE6FD', bgDark: 'rgba(14,165,233,0.18)', bdDark: 'rgba(125,211,252,0.38)',
    svg: '<path d="M8.5 3.5h7L20 7.5l-1.8 3.5-1.7-.7V20.5h-9V10.3l-1.7.7L4 7.5l4.5-4z" fill="#BAE6FD" stroke="#0369A1" stroke-width="1.7"/><path d="M8.5 3.5h7v2.4h-7z" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.3"/><path d="M12 5.9v14.6" stroke="#0C4A6E" stroke-width="1.7"/><path d="M7.8 11.2h8.4M7.8 15.2h8.4" stroke="#0284C7" stroke-width="1.35" opacity="0.8"/>'
  },
  steam_iron: {
    bg: '#ECFEFF', bd: '#A5F3FC', bgDark: 'rgba(6,182,212,0.18)', bdDark: 'rgba(103,232,249,0.38)',
    svg: '<path d="M4 17.5h16.5l-1.8-6.2a4.5 4.5 0 0 0-4.3-3.3H8.5" fill="#CFFAFE" stroke="#0E7490" stroke-width="1.7"/><path d="M4 17.5c0-3.3 2.5-6 6-6h8.7l1.8 6H4z" fill="#38BDF8" fill-opacity="0.45" stroke="#0369A1" stroke-width="1.7"/><path d="M4 17.8h16.5" stroke="#334155" stroke-width="2.2"/><path d="M9 4.2v2.2M12.5 3.2v2.8M16 4.2v2.2" stroke="#06B6D4" stroke-width="1.9"/>'
  },
  iron: {
    bg: '#FFF7ED', bd: '#FED7AA', bgDark: 'rgba(249,115,22,0.18)', bdDark: 'rgba(253,186,116,0.38)',
    svg: '<path d="M3.5 17.5h17l-1.7-5.8a4.2 4.2 0 0 0-4-3H9.5" fill="#FED7AA" stroke="#C2410C" stroke-width="1.7"/><path d="M3.5 17.5c0-3 2.4-5.5 5.6-5.5h9.4l2 5.5H3.5z" fill="#FB923C" fill-opacity="0.45" stroke="#EA580C" stroke-width="1.7"/><path d="M7.5 15h2.2M12.2 15h2.2" stroke="#9A3412" stroke-width="1.8"/>'
  },
  laundry: {
    bg: '#EEF2FF', bd: '#C7D2FE', bgDark: 'rgba(99,102,241,0.18)', bdDark: 'rgba(165,180,252,0.38)',
    svg: '<rect x="4" y="3" width="16" height="18" rx="2.5" fill="#E0E7FF" stroke="#3730A3" stroke-width="1.7"/><path d="M4 7.5h16" stroke="#4338CA" stroke-width="1.5"/><circle cx="7.4" cy="5.3" r="0.95" fill="#EF4444"/><circle cx="10.4" cy="5.3" r="0.95" fill="#22C55E"/><circle cx="12" cy="14" r="4.4" fill="#FFFFFF" stroke="#2563EB" stroke-width="1.7"/><path d="M8.5 14.3c1.1-1.1 2.3-1.1 3.5 0s2.4 1.1 3.5 0a3.8 3.8 0 0 1-7 0z" fill="#60A5FA" stroke="#1D4ED8" stroke-width="1.2"/>'
  },
  charak: {
    bg: '#FEFCE8', bd: '#FEF08A', bgDark: 'rgba(234,179,8,0.18)', bdDark: 'rgba(253,224,71,0.38)',
    svg: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" fill="#FDE047" stroke="#CA8A04" stroke-width="1.6"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z" fill="#F59E0B" stroke="#B45309" stroke-width="1.1"/><path d="M5.5 15.5l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6.6-1.5z" fill="#FBBF24" stroke="#B45309" stroke-width="1.1"/>'
  },
  upholstery: {
    bg: '#ECFDF5', bd: '#A7F3D0', bgDark: 'rgba(16,185,129,0.18)', bdDark: 'rgba(110,231,183,0.38)',
    svg: '<path d="M5 10.5V7.5a2.5 2.5 0 0 1 2.5-2.5h9A2.5 2.5 0 0 1 19 7.5v3" fill="#A7F3D0" stroke="#047857" stroke-width="1.7"/><path d="M3.5 11.5a1.5 1.5 0 0 1 3 0v2.5h11v-2.5a1.5 1.5 0 0 1 3 0v5.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5v-5.5z" fill="#6EE7B7" stroke="#065F46" stroke-width="1.7"/><path d="M6 18.5v2M18 18.5v2" stroke="#92400E" stroke-width="2.1"/>'
  },
  house_care: {
    bg: '#EEF2FF', bd: '#C7D2FE', bgDark: 'rgba(79,70,229,0.18)', bdDark: 'rgba(165,180,252,0.38)',
    svg: '<path d="M6 9.5V20h12V9.5L12 4.2 6 9.5z" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="1.6"/><path d="M3.5 11L12 3.8l8.5 7.2" fill="none" stroke="#4338CA" stroke-width="2"/><path d="M12 11.2l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1z" fill="#FACC15" stroke="#CA8A04" stroke-width="1.1"/>'
  },
  bags: {
    bg: '#FEF3C7', bd: '#FDE68A', bgDark: 'rgba(217,119,6,0.20)', bdDark: 'rgba(251,191,36,0.38)',
    svg: '<path d="M9 7.5V5.8A2.3 2.3 0 0 1 11.3 3.5h1.4A2.3 2.3 0 0 1 15 5.8v1.7" fill="none" stroke="#92400E" stroke-width="1.8"/><rect x="5" y="7.5" width="14" height="12.5" rx="2.5" fill="#FCD34D" stroke="#B45309" stroke-width="1.7"/><path d="M5 12h14" stroke="#92400E" stroke-width="1.6"/><rect x="10.5" y="11.2" width="3" height="3" rx="0.6" fill="#FFFFFF" stroke="#92400E" stroke-width="1.3"/>'
  },
  footwear: {
    bg: '#FEF2F2', bd: '#FECACA', bgDark: 'rgba(239,68,68,0.18)', bdDark: 'rgba(252,165,165,0.38)',
    svg: '<path d="M3.5 15.5v2a1.5 1.5 0 0 0 1.5 1.5h14.5a1.5 1.5 0 0 0 1.5-1.5v-.7a2.5 2.5 0 0 0-1.9-2.4l-4.2-1.1-2.6-4.1-2.3.8a3.2 3.2 0 0 1-3.4-.8L5.3 8 3.5 12v3.5z" fill="#FCA5A5" stroke="#B91C1C" stroke-width="1.7"/><path d="M3.5 16.5h17v1a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5v-1z" fill="#F8FAFC" stroke="#334155" stroke-width="1.4"/><path d="M12.5 11.2l1.6 1.1" stroke="#FFFFFF" stroke-width="1.6"/>'
  },
  blankets: {
    bg: '#F5F3FF', bd: '#DDD6FE', bgDark: 'rgba(139,92,246,0.20)', bdDark: 'rgba(196,181,253,0.40)',
    svg: '<rect x="4" y="5" width="16" height="5.5" rx="2.2" fill="#DDD6FE" stroke="#6D28D9" stroke-width="1.7"/><rect x="4" y="10.5" width="16" height="5.5" rx="2.2" fill="#C4B5FD" stroke="#5B21B6" stroke-width="1.7"/><path d="M6 16h12a2 2 0 0 1 2 2v1H4v-1a2 2 0 0 1 2-2z" fill="#A78BFA" stroke="#4C1D95" stroke-width="1.6"/><path d="M9 7.7h6M9 13.2h6" stroke="#FFFFFF" stroke-width="1.5"/>'
  },
  accessories: {
    bg: '#FDF2F8', bd: '#FBCFE8', bgDark: 'rgba(190,24,93,0.18)', bdDark: 'rgba(244,114,182,0.38)',
    svg: '<path d="M4.5 9.2L10.5 12l-6 2.8V9.2zM19.5 9.2L13.5 12l6 2.8V9.2z" fill="#F472B6" stroke="#9D174D" stroke-width="1.6"/><circle cx="12" cy="12" r="2.3" fill="#FBBF24" stroke="#B45309" stroke-width="1.5"/><path d="M12 14.3v5.2" stroke="#9D174D" stroke-width="1.8"/>'
  },
  curtains: {
    bg: '#FAF5FF', bd: '#E9D5FF', bgDark: 'rgba(168,85,247,0.18)', bdDark: 'rgba(216,180,254,0.38)',
    svg: '<path d="M5.5 4.5v15.5c2.2-1.2 4-3.5 4.5-7.5V4.5H5.5z" fill="#E9D5FF" stroke="#7E22CE" stroke-width="1.6"/><path d="M18.5 4.5v15.5c-2.2-1.2-4-3.5-4.5-7.5V4.5h4.5z" fill="#D8B4FE" stroke="#7E22CE" stroke-width="1.6"/><path d="M3.5 4.5h17" stroke="#D97706" stroke-width="2.1"/>'
  },
  default_hanger: {
    bg: '#EFF6FF', bd: '#BFDBFE', bgDark: 'rgba(59,130,246,0.18)', bdDark: 'rgba(147,197,253,0.38)',
    svg: '<path d="M12 6.5a2 2 0 1 0-2-2" fill="none" stroke="#1D4ED8" stroke-width="1.8"/><path d="M12 6.5v2L3.8 14.3a1.5 1.5 0 0 0 .9 2.7h14.6a1.5 1.5 0 0 0 .9-2.7L12 8.5z" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="1.7"/>'
  }
};

function resolveCategoryIconKey(catId) {
  var name = '';
  if (typeof state !== 'undefined' && Array.isArray(state.catalog)) {
    for (var i = 0; i < state.catalog.length; i++) {
      if (state.catalog[i] && state.catalog[i].id === catId) {
        name = String(state.catalog[i].name || '').toLowerCase();
        break;
      }
    }
  }
  if (!name) name = String(catId || '').toLowerCase();
  if (name.indexOf('ladies') !== -1 || name.indexOf('women') !== -1 || name.indexOf('saree') !== -1) return 'ladies';
  if (name.indexOf('men') !== -1) return 'mens';
  if (name.indexOf('kid') !== -1 || name.indexOf('child') !== -1 || name.indexOf('baby') !== -1) return 'kids';
  if (name.indexOf('unisex') !== -1) return 'unisex';
  if (name.indexOf('winter') !== -1 || name.indexOf('woolen') !== -1 || name.indexOf('jacket') !== -1) return 'winter';
  if (name.indexOf('steam') !== -1) return 'steam_iron';
  if (name.indexOf('iron') !== -1 || name.indexOf('press') !== -1) return 'iron';
  if (name.indexOf('laundry') !== -1 || name.indexOf('wash') !== -1) return 'laundry';
  if (name.indexOf('charak') !== -1 || name.indexOf('polish') !== -1) return 'charak';
  if (name.indexOf('upholstery') !== -1 || name.indexOf('sofa') !== -1 || name.indexOf('mattress') !== -1 || name.indexOf('carpet') !== -1) return 'upholstery';
  if (name.indexOf('house') !== -1 || name.indexOf('home') !== -1) return 'house_care';
  if (name.indexOf('bag') !== -1 || name.indexOf('trolley') !== -1 || name.indexOf('luggage') !== -1) return 'bags';
  if (name.indexOf('foot') !== -1 || name.indexOf('shoe') !== -1 || name.indexOf('sneaker') !== -1) return 'footwear';
  if (name.indexOf('blanket') !== -1 || name.indexOf('quilt') !== -1 || name.indexOf('rajai') !== -1) return 'blankets';
  if (name.indexOf('accessor') !== -1 || name.indexOf('tie') !== -1 || name.indexOf('cap') !== -1 || name.indexOf('scarf') !== -1) return 'accessories';
  if (name.indexOf('curtain') !== -1) return 'curtains';
  return 'default_hanger';
}

function getCategoryIconTheme(catId) {
  var key = resolveCategoryIconKey(catId);
  return CATEGORY_SVG_THEMES[key] || CATEGORY_SVG_THEMES.default_hanger;
}

function getCategoryIconSvg(catId, sizePx) {
  var t = getCategoryIconTheme(catId);
  var sz = Number(sizePx || 24);
  return '<svg viewBox="0 0 24 24" width="' + sz + '" height="' + sz + '" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + t.svg + '</svg>';
}

function getCategoryIconPillHtml(catId) {
  var t = getCategoryIconTheme(catId);
  var styleStr = '--cat-bg:' + t.bg + ';--cat-bd:' + t.bd + ';--cat-bg-dark:' + t.bgDark + ';--cat-bd-dark:' + t.bdDark + ';';
  return '<span class="cat-icon-pill" style="' + styleStr + '">' + getCategoryIconSvg(catId, 24) + '</span>';
}

function getCategoryIcon(catId) {
  return getCategoryIconSvg(catId, 20);
}

function buildDefaultCatalog() {
  if (typeof window !== 'undefined' && Array.isArray(window.SAKURA_DEFAULT_CATALOG) && window.SAKURA_DEFAULT_CATALOG.length > 0) {
    try { return JSON.parse(JSON.stringify(window.SAKURA_DEFAULT_CATALOG)); } catch (e) {}
  }
  return [
    {
      id: 'cat_men_s_wear',
      name: "Men's Wear",
      visible: true,
      items: [
        { id: 'itm_1', name: 'Shirt / T-Shirt / Pant', minPrice: 100, maxPrice: null, discountPct: 20, service: 'Dry Clean', visible: true }
      ]
    }
  ];
}

function readJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

function writeJSON(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (e) {
    showToast('Storage limit reached on device.');
  }
}

function normalizeCatalog(catList) {
  if (!Array.isArray(catList) || !catList.length) return buildDefaultCatalog();
  for (var c = 0; c < catList.length; c++) {
    var items = catList[c].items || [];
    for (var i = 0; i < items.length; i++) {
      if (items[i].id === 'itm_73' && !items[i].unitLabel) {
        items[i].unitLabel = '/ sq. ft.';
      }
      if (items[i].id === 'itm_78' && items[i].service === true) {
        items[i].service = 'Upholstery';
      }
      var d = Number(items[i].discountPct != null ? items[i].discountPct : (items[i].billSoftDiscountPct || 0));
      items[i].discountPct = (!isNaN(d) && d > 0 && d < 100) ? Math.round(d * 100) / 100 : 0;
    }
  }
  return catList;
}

var state = {
  theme: window.SAKURA_INITIAL_THEME || 'light',
  settings: (function () { var savedS = readJSON(KEYS.SETTINGS, {}); var mergedS = Object.assign({}, DEFAULT_SETTINGS, savedS); if (savedS && savedS.ridersCustomized && Array.isArray(savedS.riders)) mergedS.riders = savedS.riders; return mergedS; })(),
  pins: Object.assign({}, DEFAULT_PINS, readJSON(KEYS.PINS, {})),
  catalog: (function () {
    var saved = readJSON(KEYS.CATALOG, null);
    var bundleVer = (typeof window !== 'undefined' && window.SAKURA_DEFAULT_CATALOG_VER) ? String(window.SAKURA_DEFAULT_CATALOG_VER) : '';
    var seenBundle = '';
    var hasCloudVer = '';
    var hasDirty = '';
    try {
      seenBundle = String(localStorage.getItem(KEYS.CATALOG_BUNDLE_VER) || '');
      hasCloudVer = String(localStorage.getItem(KEYS.CATALOG_VER) || '');
      hasDirty = String(localStorage.getItem(KEYS.CATALOG_DIRTY) || '');
    } catch (e) {}
    if (!saved || (bundleVer && seenBundle !== bundleVer && !hasCloudVer && !hasDirty)) {
      var fresh = buildDefaultCatalog();
      try {
        if (bundleVer) localStorage.setItem(KEYS.CATALOG_BUNDLE_VER, bundleVer);
        localStorage.setItem(KEYS.CATALOG, JSON.stringify(fresh));
      } catch (e) {}
      return normalizeCatalog(fresh);
    }
    return normalizeCatalog(saved);
  })(),
  customers: readJSON(KEYS.CUSTOMERS, {}),
  referrals: readJSON(KEYS.REFERRALS, {}),
  activePhone: localStorage.getItem(KEYS.ACTIVE_PHONE) || '',
  cart: readJSON(KEYS.CART, {}),
  orders: readJSON(KEYS.ORDERS, []),
  staffRole: localStorage.getItem(KEYS.STAFF_ROLE) || '',
  staffMemberId: localStorage.getItem(KEYS.STAFF_MEMBER_ID) || '',
  staffMemberName: localStorage.getItem(KEYS.STAFF_MEMBER_NAME) || '',
  deliveryType: 'Standard',
  pickupMode: 'instant',
  scheduledPickupDate: '',
  scheduledPickupSlot: '',
  selectedCategoryId: 'ALL',
  selectedService: 'All',
  searchQuery: '',
  loginPinCoords: null,
  modalPinCoords: null,
  adminPinCoords: null,
  pinRole: 'admin',
  pinBuffer: '',
  adminTab: 'orders',
  adminUnlockedOrders: {},
  seasonalPreset: (function () { try { return localStorage.getItem(KEYS.SEASONAL_PRESET) || 'none'; } catch (e) { return 'none'; } })(),
  cloudConnected: false
};

if (!readJSON(KEYS.CATALOG, null)) {
  writeJSON(KEYS.CATALOG, state.catalog);
}
// Cart normalized in app.js

function getSakuraResolvedLogoForTheme(themeMode) {
  var m = themeMode || (typeof state !== 'undefined' && state.theme) || document.documentElement.getAttribute('data-theme') || 'light';
  var defLight = window.SAKURA_DEFAULT_LOGO_LIGHT || './icon-192.png';
  var defDark = window.SAKURA_DEFAULT_LOGO_DARK || './icon-dark.png';
  var themeDef = m === 'dark' ? defDark : defLight;
  window.SAKURA_DEFAULT_LOGO = themeDef;
  var cur = window.SAKURA_ACTIVE_LOGO || '';
  var hasCustomLogo = !!(cur && cur !== defLight && cur !== defDark);
  return hasCustomLogo ? cur : themeDef;
}

function applyThemeMode(mode, userTriggered) {
  var resolved = mode === 'dark' ? 'dark' : 'light';
  state.theme = resolved;
  try {
    document.documentElement.setAttribute('data-theme', resolved);
    localStorage.setItem(KEYS.THEME, resolved);
  } catch (e) {}
  var activeLogoNow = getSakuraResolvedLogoForTheme(resolved);
  window.SAKURA_ACTIVE_LOGO = activeLogoNow;
  var logoImgs = document.querySelectorAll('[data-sakura-logo]');
  for (var li = 0; li < logoImgs.length; li++) {
    logoImgs[li].src = activeLogoNow;
  }
  if (window.sakuraApplyHeadIcons) {
    window.sakuraApplyHeadIcons(activeLogoNow);
  }
  if (userTriggered) {
    try {
      var brIcon = window.SakuraAndroid || window.Android || window.AndroidInterface;
      if (brIcon && typeof brIcon.setAppIconMode === 'function') {
        brIcon.setAppIconMode(resolved);
      }
    } catch (e) {}
  }
  var btns = document.querySelectorAll('[data-set-theme]');
  for (var i = 0; i < btns.length; i++) {
    btns[i].classList.toggle('active', btns[i].getAttribute('data-set-theme') === resolved);
  }
}

/* =========================================================
   DISTANCE & DELIVERY CHARGE CALCULATOR
   First 1.0 km = Free (₹0), >1 km starts at ₹15, 2 km = ₹30, +₹15 per km
   ========================================================= */
function computeDistanceKm(lat1, lng1, lat2, lng2) {
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return null;
  var R = 6371;
  var dLat = ((Number(lat2) - Number(lat1)) * Math.PI) / 180;
  var dLng = ((Number(lng2) - Number(lng1)) * Math.PI) / 180;
  var a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((Number(lat1) * Math.PI) / 180) *
    Math.cos((Number(lat2) * Math.PI) / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  // 1.18x road-winding factor over straight-line Haversine
  var roadKm = R * c * 1.18;
  return Math.round(roadKm * 100) / 100;
}

function calculateDeliveryCharge(distanceKm) {
  var freeKm = Number(state.settings.freeDeliveryKm != null ? state.settings.freeDeliveryKm : 1.0);
  var perKm = Number(state.settings.perKmRate != null ? state.settings.perKmRate : 15);
  var maxKm = Number(state.settings.maxDeliveryKm != null ? state.settings.maxDeliveryKm : 10);
  if (distanceKm == null || isNaN(distanceKm)) {
    return { distanceKm: null, fee: 0, outOfRange: false, maxKm: maxKm, label: 'Pin location to calculate delivery fee' };
  }
  if (distanceKm > maxKm) {
    return {
      distanceKm: distanceKm,
      fee: 0,
      outOfRange: true,
      maxKm: maxKm,
      label: distanceKm.toFixed(2) + ' km from Sakura — Outside ' + maxKm + ' km Pickup Range (Browse Only)'
    };
  }
  if (distanceKm <= freeKm) {
    return {
      distanceKm: distanceKm,
      fee: 0,
      outOfRange: false,
      maxKm: maxKm,
      label: distanceKm.toFixed(2) + ' km from Sakura — Free Delivery (First ' + freeKm + ' km Free)'
    };
  }
  // >1.00 km to 1.99 km = 1 slab (₹15); 2.00 to 2.99 km = 2 slabs (₹30); +₹15 per km
  var slabs = Math.floor(distanceKm);
  if (slabs < 1) slabs = 1;
  var fee = slabs * perKm;
  return {
    distanceKm: distanceKm,
    fee: fee,
    outOfRange: false,
    maxKm: maxKm,
    label: distanceKm.toFixed(2) + ' km from Sakura — ₹' + fee + ' Delivery (₹' + perKm + '/km after 1 km)'
  };
}

function getAddressDeliveryInfo(addr) {
  var maxKm = Number(state.settings.maxDeliveryKm != null ? state.settings.maxDeliveryKm : 10);
  if (!addr || addr.lat == null || addr.lng == null) {
    return { distanceKm: null, fee: 0, outOfRange: false, maxKm: maxKm, label: 'Location pin not set (₹0 est.)' };
  }
  var d = computeDistanceKm(state.settings.shopLat, state.settings.shopLng, addr.lat, addr.lng);
  return calculateDeliveryCharge(d);
}

/* =========================================================
   DIVIDED FIREBASE CLOUD SYNC + LIVE STREAMING (SSE)
   ========================================================= */
function normalizeFirebaseUrl(raw) {
  var u = String(raw || '').trim().replace(/\/+$/, '');
  if (!u) return '';
  if (u.indexOf('http://') !== 0 && u.indexOf('https://') !== 0) u = 'https://' + u;
  return u;
}

var DEFAULT_FIREBASE_URL = 'https://sakura-25c41-default-rtdb.asia-southeast1.firebasedatabase.app';

function getFirebaseBaseUrl() {
  try {
    var saved = localStorage.getItem(KEYS.FIREBASE_URL);
    if (saved && saved.trim()) return normalizeFirebaseUrl(saved);
  } catch (e) {}
  return DEFAULT_FIREBASE_URL;
}

function getFirebaseAuthToken() {
  try {
    return String(localStorage.getItem(KEYS.FIREBASE_AUTH) || '').trim();
  } catch (e) {
    return '';
  }
}

function setFirebaseAuthToken(raw) {
  var clean = String(raw || '').trim();
  try {
    if (clean) localStorage.setItem(KEYS.FIREBASE_AUTH, clean);
    else localStorage.removeItem(KEYS.FIREBASE_AUTH);
  } catch (e) {}
  startFirebaseLiveStream();
  return clean;
}

function buildFirebaseJsonUrl(subPath) {
  var base = getFirebaseBaseUrl();
  if (!base) return '';
  var url = base + '/sakura/' + subPath + '.json';
  var tok = getFirebaseAuthToken();
  if (tok) url += '?auth=' + encodeURIComponent(tok);
  return url;
}

function setFirebaseBaseUrl(raw) {
  var clean = normalizeFirebaseUrl(raw);
  try {
    if (clean) localStorage.setItem(KEYS.FIREBASE_URL, clean);
    else localStorage.removeItem(KEYS.FIREBASE_URL);
  } catch (e) {}
  updateCloudBadgeUI();
  startFirebaseLiveStream();
  return clean;
}

function isAppOffline() {
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  } catch (e) {}
  return false;
}

function updateCloudBadgeUI() {
  var el = document.getElementById('cloud-live-indicator');
  if (!el) return;
  var offline = isAppOffline();
  if (offline) {
    el.innerHTML = '<span style="width:9px;height:9px;border-radius:50%;background:#EF4444;box-shadow:0 0 8px rgba(239,68,68,0.8);display:inline-block;flex-shrink:0;"></span>';
    el.setAttribute('title', 'Offline');
    el.setAttribute('aria-label', 'Offline');
  } else {
    el.innerHTML = '<span style="width:9px;height:9px;border-radius:50%;background:#22C55E;box-shadow:0 0 8px rgba(34,197,94,0.8);display:inline-block;flex-shrink:0;"></span>';
    el.setAttribute('title', 'Online');
    el.setAttribute('aria-label', 'Online');
  }
}

var PENDING_QUEUE_KEY = 'sakura_sync_queue_v1';
var syncQueue = readJSON(PENDING_QUEUE_KEY, []);
var deletedOrdersMap = readJSON(KEYS.DELETED_ORDERS, {});
var localOrderWriteTimestamps = {}; // orderId -> timestamp ms (12s merge protection)
var lastLocalConfigWriteAt = 0;
var lastCloudFingerprint = '';
var isPullingCloud = false;

function markOrderUpdatedLocally(orderId) {
  if (orderId) localOrderWriteTimestamps[orderId] = Date.now();
}

function markOrderDeletedLocally(orderId) {
  if (!orderId) return;
  deletedOrdersMap[orderId] = Date.now();
  var ks = Object.keys(deletedOrdersMap);
  if (ks.length > 300) {
    ks.sort(function (a, b) { return (deletedOrdersMap[a] || 0) - (deletedOrdersMap[b] || 0); });
    for (var i = 0; i < ks.length - 300; i++) delete deletedOrdersMap[ks[i]];
  }
  writeJSON(KEYS.DELETED_ORDERS, deletedOrdersMap);
}

function saveSyncQueue() {
  try {
    // Keep queue lean (max 30 entries) to prevent localStorage slowdowns
    localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(syncQueue.slice(-30)));
    updateOfflineSyncQueuePill();
} catch (e) {
    syncQueue = syncQueue.slice(-10);
    try { localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(syncQueue)); } catch (er) {}
  }
}

function enqueueCloudWrite(method, subPath, bodyObj) {
  if (!subPath) return;
  // Deduplicate by method + subPath so latest version always wins
  syncQueue = syncQueue.filter(function (entry) {
    return !(entry.method === method && entry.subPath === subPath);
  });
  syncQueue.push({
    method: method,
    subPath: subPath,
    bodyObj: bodyObj,
    retries: 0,
    queuedAt: Date.now()
  });
  saveSyncQueue();
  flushSyncQueue();
}

var isFlushingQueue = false;
function flushSyncQueue(onDone) {
  if (isFlushingQueue) {
    if (onDone) onDone(true);
    return;
  }
  if (!syncQueue.length) {
    if (onDone) onDone(true);
    return;
  }
  if (!getFirebaseBaseUrl() || isAppOffline()) {
    if (onDone) onDone(false);
    return;
  }

  isFlushingQueue = true;
  var item = syncQueue[0];
  sendDirectFirebase(item.method, item.subPath, item.bodyObj, function (_, ok, errMsg) {
    isFlushingQueue = false;
    if (ok) {
      syncQueue.shift();
      saveSyncQueue();
      if (syncQueue.length > 0) {
        setTimeout(function () { flushSyncQueue(onDone); }, 80);
      } else if (onDone) {
        onDone(true);
      }
    } else {
      // Prevent permanent head-of-line blocking: drop 4xx rejected items or after 3 failed attempts
      item.retries = Number(item.retries || 0) + 1;
      var isClientErr = String(errMsg || '').indexOf('HTTP 4') !== -1;
      if (isClientErr || item.retries >= 3) {
        syncQueue.shift();
        saveSyncQueue();
        if (syncQueue.length > 0) {
          setTimeout(function () { flushSyncQueue(onDone); }, 120);
          return;
        }
      } else {
        saveSyncQueue();
      }
      if (onDone) onDone(false);
    }
  });
}

function sendDirectFirebase(method, subPath, bodyObj, onResult) {
  var url = buildFirebaseJsonUrl(subPath);
  if (!url) {
    if (onResult) onResult(null, false, 'No Firebase URL');
    return;
  }
  var opts = { method: method, cache: 'no-store' };
  if (bodyObj !== undefined && bodyObj !== null) {
    opts.headers = { 'Content-Type': 'application/json' };
    opts.body = JSON.stringify(bodyObj);
  }
  try {
    fetch(url, opts)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        state.cloudConnected = true;
        updateCloudBadgeUI();
        if (onResult) onResult(data, true, '');
      })
      .catch(function (err) {
        if (onResult) onResult(null, false, String(err && err.message ? err.message : 'Network/Rules error'));
      });
  } catch (e) {
    if (onResult) onResult(null, false, 'Fetch failed');
  }
}

function fbRequest(method, subPath, bodyObj, onResult) {
  if (method === 'GET') {
    sendDirectFirebase('GET', subPath, null, onResult);
    return;
  }
  enqueueCloudWrite(method, subPath, bodyObj);
  if (onResult) onResult(null, true, '');
}

var lastLocalCatalogWriteAt = 0;
var CATALOG_MIRROR_PATH = 'orderPhotos/__sakura_catalog_mirror__';
var CATALOG_VER_PATH = 'orderPhotos/__sakura_catalog_ver__';
var CACHE_BUST_PATH = 'orderPhotos/__sakura_cache_bust__';
var STAFF_ROSTER_PATH = 'orderPhotos/__sakura_staff_roster__';
var DISCOUNT_CONFIG_PATH = 'orderPhotos/__sakura_discount_config__';
var PERMANENT_LEDGER_PATH = 'orderPhotos/__sakura_permanent_ledger__';
var RIDER_PROFILES_PATH = 'orderPhotos/__sakura_rider_profiles__';

var permanentLedgerCache = readJSON(KEYS.PERMANENT_LEDGER, { orders: {}, staffDirectory: {} });
if (!permanentLedgerCache || typeof permanentLedgerCache !== 'object') permanentLedgerCache = { orders: {}, staffDirectory: {} };
if (!permanentLedgerCache.orders || typeof permanentLedgerCache.orders !== 'object') permanentLedgerCache.orders = {};
if (!permanentLedgerCache.staffDirectory || typeof permanentLedgerCache.staffDirectory !== 'object') permanentLedgerCache.staffDirectory = {};

var riderSelfPhotosCache = readJSON(KEYS.RIDER_PROFILES_CACHE, {});
if (!riderSelfPhotosCache || typeof riderSelfPhotosCache !== 'object') riderSelfPhotosCache = {};

function getPermanentLedger() {
  return permanentLedgerCache;
}

function savePermanentLedgerLocal() {
  writeJSON(KEYS.PERMANENT_LEDGER, permanentLedgerCache);
}

function recordStaffInPermanentLedger(role, memberObj, statusTag) {
  if (!memberObj || !memberObj.id) return;
  var key = String(memberObj.id);
  var prev = permanentLedgerCache.staffDirectory[key] || {};
  var entry = {
    id: key,
    role: String(role || prev.role || 'rider'),
    name: String(memberObj.selfName || memberObj.name || prev.name || key),
    phone: String(memberObj.selfPhone || memberObj.phone || prev.phone || ''),
    status: String(statusTag || prev.status || 'active'),
    firstSeenAt: prev.firstSeenAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  permanentLedgerCache.staffDirectory[key] = entry;
  savePermanentLedgerLocal();
  if (getFirebaseBaseUrl()) {
    var p = PERMANENT_LEDGER_PATH + '/staffDirectory/' + encodeURIComponent(key);
    sendDirectFirebase('PUT', p, entry, function (_, ok) {
      if (!ok) enqueueCloudWrite('PUT', p, entry);
    });
  }
}

function recordOrderInPermanentLedger(ord, extraEventText) {
  if (!ord || !ord.orderId) return;
  var oid = String(ord.orderId);
  var prev = permanentLedgerCache.orders[oid] || {};
  var nowIso = new Date().toISOString();

  var itemsCompact = (Array.isArray(ord.items) && ord.items.length)
    ? ord.items.map(function (it) {
        return {
          name: String(it.name || ''),
          service: String(it.service || ''),
          qty: Number(it.qty || 1)
        };
      })
    : (Array.isArray(prev.items) ? prev.items : []);

  var curVendorId = String(ord.assignedEmployeeId || prev.vendorId || '');
  var curVendorName = String(ord.assignedVendorName || (curVendorId ? getVendorDisplayName(curVendorId, '') : '') || prev.vendorName || '');
  var curRiderId = String(ord.appointedRiderId || ord.riderId || ((ord.riderAppointed || ord.pickedUpAt || ord.deliveredAt) ? ((state.riderLive && state.riderLive.riderId) || (state.staffRole === 'rider' && state.staffMemberId) || 'RDR-01') : '') || prev.riderId || '');
  var curRiderName = String(ord.appointedRiderName || (curRiderId ? getRiderDisplayName(curRiderId, '') : '') || prev.riderName || '');

  var events = Array.isArray(prev.events) ? prev.events.slice(-24) : [];
  function appendEventOnce(tag, label) {
    if (!label) return;
    for (var i = 0; i < events.length; i++) {
      if (events[i] && events[i].tag === tag) return;
    }
    events.push({ tag: tag, text: label, at: nowIso });
  }

  if (curRiderId && (ord.riderAppointed || ord.riderAppointedAt)) {
    appendEventOnce('rider_app_' + curRiderId, 'Rider appointed: ' + (curRiderName || curRiderId));
  }
  if (ord.status === 'Picked Up' || ord.pickedUpAt) {
    appendEventOnce('picked_' + curRiderId, 'Picked up by ' + (curRiderName || curRiderId || 'Rider') + (itemsCompact.length ? (' (' + itemsCompact.length + ' item types)') : ''));
  }
  if (curVendorId && (ord.handoverConfirmed || ord.handoverAt || ord.assignedEmployeeId)) {
    appendEventOnce('vendor_hand_' + curVendorId, 'Sent to Vendor: ' + (curVendorName || curVendorId));
  }
  if (ord.vendorReceived || ord.vendorReceivedAt) {
    appendEventOnce('vendor_recv_' + curVendorId, 'Confirmed received by Vendor: ' + (curVendorName || curVendorId || 'Vendor'));
  }
  if (ord.vendorReadyAt) {
    appendEventOnce('vendor_ready_' + curVendorId, 'Marked Ready by Vendor: ' + (curVendorName || curVendorId));
  }
  if (ord.shopReturnConfirmed || ord.shopReturnConfirmedAt) {
    appendEventOnce('shop_return_' + curVendorId, 'Returned to Sakura Shop from ' + (curVendorName || curVendorId || 'Vendor'));
  }
  if (ord.status === 'Delivered' || ord.deliveredAt) {
    appendEventOnce('delivered_' + curRiderId, 'Delivered to customer by ' + (curRiderName || curRiderId || 'Rider'));
  }
  if (ord.status === 'Cancelled') {
    appendEventOnce('cancelled', 'Order canceled');
  }
  if (extraEventText) {
    events.push({ tag: 'note_' + Date.now(), text: String(extraEventText), at: nowIso });
  }

  var entry = {
    orderId: oid,
    createdAt: ord.createdAt || prev.createdAt || nowIso,
    updatedAt: nowIso,
    status: ord.status || prev.status || 'Pickup Requested',
    deliveryType: ord.deliveryType || prev.deliveryType || 'Standard',
    pickupMode: ord.pickupMode || prev.pickupMode || 'instant',
    scheduledPickupLabel: ord.scheduledPickupLabel || prev.scheduledPickupLabel || '',
    customerName: ord.customerName || prev.customerName || '',
    customerPhone: ord.customerPhone || prev.customerPhone || '',
    addressText: ord.addressText || prev.addressText || '',
    pieceCount: Number(ord.pieceCount || prev.pieceCount || 0),
    finalBillAmount: ord.finalBillAmount != null ? Number(ord.finalBillAmount) : (prev.finalBillAmount != null ? prev.finalBillAmount : null),
    paymentStatus: ord.paymentStatus || prev.paymentStatus || '',
    items: itemsCompact,
    riderId: curRiderId,
    riderName: curRiderName,
    vendorId: curVendorId,
    vendorName: curVendorName,
    handoverAt: ord.handoverAt || prev.handoverAt || '',
    vendorReceivedAt: ord.vendorReceivedAt || prev.vendorReceivedAt || '',
    vendorReadyAt: ord.vendorReadyAt || prev.vendorReadyAt || '',
    shopReturnConfirmedAt: ord.shopReturnConfirmedAt || prev.shopReturnConfirmedAt || '',
    deliveredAt: ord.deliveredAt || prev.deliveredAt || '',
    events: events
  };

  permanentLedgerCache.orders[oid] = entry;
  savePermanentLedgerLocal();

  if (getFirebaseBaseUrl()) {
    var path = PERMANENT_LEDGER_PATH + '/orders/' + encodeURIComponent(oid);
    sendDirectFirebase('PUT', path, entry, function (_, ok) {
      if (!ok) enqueueCloudWrite('PUT', path, entry);
    });
  }
}

function snapshotAllOrdersToPermanentLedger() {
  var list = Array.isArray(state.orders) ? state.orders : [];
  for (var i = 0; i < list.length; i++) {
    if (list[i] && list[i].orderId) recordOrderInPermanentLedger(list[i]);
  }
  var rList = getConfiguredRidersList();
  for (var r = 0; r < rList.length; r++) recordStaffInPermanentLedger('rider', rList[r], 'active');
  var vList = getConfiguredVendorsList();
  for (var v = 0; v < vList.length; v++) recordStaffInPermanentLedger('employee', vList[v], 'active');
}

function getRiderDisplayName(riderId, fallbackName) {
  if (fallbackName && String(fallbackName).trim()) return String(fallbackName).trim();
  var cleanId = String(riderId || '').trim().toUpperCase();
  if (!cleanId) return 'Rider';
  var list = getConfiguredRidersList();
  for (var i = 0; i < list.length; i++) {
    if (String(list[i].id || '').toUpperCase() === cleanId) return list[i].selfName || list[i].name;
  }
  var arch = permanentLedgerCache.staffDirectory && permanentLedgerCache.staffDirectory[cleanId];
  if (arch && arch.name) return arch.name;
  return cleanId;
}

function saveRiderSelfPhotoToCloud(riderId, dataUrl, onDone) {
  if (!riderId) { if (onDone) onDone(false); return; }
  riderSelfPhotosCache[riderId] = dataUrl || '';
  writeJSON(KEYS.RIDER_PROFILES_CACHE, riderSelfPhotosCache);
  if (!getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  var path = RIDER_PROFILES_PATH + '/' + encodeURIComponent(riderId);
  sendDirectFirebase('PUT', path, { photo: dataUrl || '', updatedAt: new Date().toISOString() }, function (_, ok) {
    if (!ok) enqueueCloudWrite('PUT', path, { photo: dataUrl || '', updatedAt: new Date().toISOString() });
    if (onDone) onDone(ok);
  });
}

function pullRiderSelfPhotosFromCloud(onDone) {
  if (!getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  sendDirectFirebase('GET', RIDER_PROFILES_PATH, null, function (doc, ok) {
    if (ok && doc && typeof doc === 'object') {
      var ks = Object.keys(doc);
      for (var i = 0; i < ks.length; i++) {
        var entry = doc[ks[i]];
        if (entry && typeof entry.photo === 'string') {
          riderSelfPhotosCache[ks[i]] = entry.photo;
        }
      }
      writeJSON(KEYS.RIDER_PROFILES_CACHE, riderSelfPhotosCache);
    }
    if (onDone) onDone(ok);
  });
}

function pullPermanentLedgerFromCloud(onDone) {
  if (!getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  sendDirectFirebase('GET', PERMANENT_LEDGER_PATH, null, function (doc, ok) {
    if (ok && doc && typeof doc === 'object') {
      if (doc.orders && typeof doc.orders === 'object') {
        var oKs = Object.keys(doc.orders);
        for (var i = 0; i < oKs.length; i++) {
          var ro = doc.orders[oKs[i]];
          if (ro && ro.orderId) permanentLedgerCache.orders[ro.orderId] = ro;
        }
      }
      if (doc.staffDirectory && typeof doc.staffDirectory === 'object') {
        var sKs = Object.keys(doc.staffDirectory);
        for (var j = 0; j < sKs.length; j++) {
          var rs = doc.staffDirectory[sKs[j]];
          if (rs && rs.id) permanentLedgerCache.staffDirectory[rs.id] = rs;
        }
      }
      savePermanentLedgerLocal();
    }
    if (onDone) onDone(ok);
  });
}
var FULL_RESET_PATH = 'orderPhotos/__sakura_full_reset__';

function getLocalFullResetVer() {
  try { return String(localStorage.getItem(KEYS.FULL_RESET_VER) || ''); } catch (e) { return ''; }
}

function setLocalFullResetVer(ver) {
  try { if (ver) localStorage.setItem(KEYS.FULL_RESET_VER, String(ver)); } catch (e) {}
}

// Neutralizes ALL customer accounts, saved profiles, archived profiles, orders, cart, referrals,
// notifications & pending sync queue on THIS phone — while keeping 100% of app structure,
// Catalog Rates/Discounts, Shop Pin, Logo, Settings, PINs & Firebase Config intact!
function wipeLocalUserDataToNeutral(wipeStaffNonAdmin, keepAdminOpen) {
  // 1. Clear pending sync queue first so old offline data can NEVER re-upload to Firebase!
  syncQueue = [];
  try { saveSyncQueue(); } catch (e) {}

  // 2. Wipe in-memory user/order state
  state.activePhone = '';
  state.customers = {};
  state.orders = [];
  state.cart = {};
  state.referrals = {};
  state.notifications = [];
  state.riderLive = { active: false, lat: null, lng: null, orderId: '', riderId: '', updatedAt: '' };
  deletedOrdersMap = {};
  localOrderWriteTimestamps = {};
  window.__sakuraSessionFeedbackDismissed = {};

  // 3. Wipe ALL user/order/login localStorage keys (NEVER touches CATALOG, SETTINGS, PINS, LOGO, FIREBASE_URL!)
  var wipeKeys = [
    KEYS.ACTIVE_PHONE,
    KEYS.CUSTOMERS,
    KEYS.ORDERS,
    KEYS.CART,
    KEYS.REFERRALS,
    KEYS.PENDING_REF,
    KEYS.DELETED_ORDERS,
    KEYS.FEEDBACK_DISMISSED,
    KEYS.NOTIF_EVENT_DEDUPE,
    'sakura_archived_profiles_v1',
    'sakura_notifications_v1',
    'sakura_seen_notif_ids_v1',
    'sakura_notif_boot_seeded_v1',
    'sakura_resolved_photo_ids_v1',
    'sakura_rider_live_v1',
    'sakura_last_order_ts_v1',
    'sakura_sync_queue_v1',
    'sakura_admin_express_reminded_v1',
    'sakura_admin_pending_actions_v1',
    'sakura_vendor_ready_pending_v1',
    'sakura_weather_cache_v3',
    'sakura_weather_cache_v4'
  ];
  for (var i = 0; i < wipeKeys.length; i++) {
    try { localStorage.removeItem(wipeKeys[i]); } catch (e) {}
  }

  // 4. Optional: also log out non-Admin staff sessions (Vendor/Rider) on test phones!
  var shouldLogoutStaff = !!(wipeStaffNonAdmin && state.staffRole && state.staffRole !== 'admin');
  if (shouldLogoutStaff) {
    if (typeof destroyRiderFullMap === 'function') destroyRiderFullMap();
    if (typeof stopRiderFlowGpsWatch === 'function') stopRiderFlowGpsWatch();
    if (typeof closeStaffAccountView === 'function') closeStaffAccountView();
    state.staffRole = '';
    state.staffMemberId = '';
    state.staffMemberName = '';
    try {
      localStorage.removeItem(KEYS.STAFF_ROLE);
      localStorage.removeItem(KEYS.STAFF_MEMBER_ID);
      localStorage.removeItem(KEYS.STAFF_MEMBER_NAME);
    } catch (e) {}
    var rNav = document.getElementById('rider-bottom-nav');
    if (rNav) rNav.style.display = 'none';
    var eNav = document.getElementById('employee-bottom-nav');
    if (eNav) eNav.style.display = 'none';
  }

  // 5. Close any open modals & hide floating rider bar
  try {
    var openModals = document.querySelectorAll('.modal-backdrop.open');
    for (var m = 0; m < openModals.length; m++) openModals[m].classList.remove('open');
  } catch (e) {}
  if (typeof updateFloatingRiderTrackerBar === 'function') updateFloatingRiderTrackerBar();
  if (typeof syncNativeNotificationConfig === 'function') syncNativeNotificationConfig();

  // 6. If NOT keeping Admin Portal open, send device straight to clean Brand-New Login Screen!
  if (!(keepAdminOpen && state.staffRole === 'admin')) {
    if (!state.staffRole) {
      if (typeof renderLoginScreen === 'function') renderLoginScreen();
      if (typeof showScreen === 'function') showScreen('screen-login');
    }
  }
}

function handleRemoteFullResetSignal(resetDoc) {
  if (!resetDoc || !resetDoc.resetAt) return false;
  var remoteResetAt = String(resetDoc.resetAt);
  window.__sakuraLatestKnownResetAt = remoteResetAt;
  var localResetVer = getLocalFullResetVer();
  if (localResetVer && localResetVer >= remoteResetAt) return false;

  // Check if this phone has ANY pre-reset local user/order/profile data
  var hasActivePh = !!String(state.activePhone || '').trim();
  var custKeys = Object.keys(state.customers || {});
  var hasCustomers = custKeys.length > 0;
  var hasOrders = Array.isArray(state.orders) && state.orders.length > 0;
  var hasArchived = false;
  try {
    var archObj = readJSON('sakura_archived_profiles_v1', {});
    hasArchived = archObj && Object.keys(archObj).length > 0;
  } catch (e) {}
  var isNonAdminStaff = !!(resetDoc.wipeStaffNonAdmin && state.staffRole && state.staffRole !== 'admin');

  // Protect genuine BRAND-NEW post-launch customers who signed up AFTER remoteResetAt!
  if (!localResetVer && !isNonAdminStaff && hasActivePh && !hasOrders && !hasArchived) {
    var activeCustObj = state.customers && state.customers[state.activePhone];
    if (activeCustObj && activeCustObj.createdAt && String(activeCustObj.createdAt) > remoteResetAt) {
      setLocalFullResetVer(remoteResetAt);
      return false;
    }
  }

  // Before wiping local data, clean up any local customer phone records from Firebase too
  // (works even without Firebase Auth Secret because customers/$phone allows direct write!)
  try {
    var selfPhones = {};
    if (hasActivePh) selfPhones[normalizeIndianPhone10(state.activePhone) || state.activePhone] = true;
    for (var ck = 0; ck < custKeys.length; ck++) {
      if (custKeys[ck]) selfPhones[custKeys[ck]] = true;
    }
    var archClean = readJSON('sakura_archived_profiles_v1', {});
    var aKeys = Object.keys(archClean || {});
    for (var ak = 0; ak < aKeys.length; ak++) {
      if (aKeys[ak]) selfPhones[aKeys[ak]] = true;
    }
    var spList = Object.keys(selfPhones);
    for (var sp = 0; sp < spList.length; sp++) {
      sendDirectFirebase('DELETE', 'customers/' + encodeURIComponent(spList[sp]), null);
    }
  } catch (e) {}

  setLocalFullResetVer(remoteResetAt);

  // If phone is already completely empty & not logged into non-admin staff, nothing to kick!
  if (!hasActivePh && !hasCustomers && !hasOrders && !hasArchived && !isNonAdminStaff) {
    return false;
  }

  var keepAdm = (state.staffRole === 'admin');
  wipeLocalUserDataToNeutral(!!resetDoc.wipeStaffNonAdmin, keepAdm);
  if (keepAdm && typeof renderAdminPortal === 'function') {
    renderAdminPortal();
    if (typeof syncAdminBottomNavUI === 'function') syncAdminBottomNavUI();
  } else if (!keepAdm) {
    showToast('✨ Sakura app relaunched fresh — please sign in!');
  }
  return true;
}

function pushStaffRosterToCloud(onDone) {
  writeJSON(KEYS.SETTINGS, state.settings);
  if (!getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  var rosterPayload = {
    vendors: getConfiguredVendorsList(),
    riders: getConfiguredRidersList(),
    ridersCustomized: !!(state.settings && state.settings.ridersCustomized),
    updatedAt: new Date().toISOString()
  };
  sendDirectFirebase('PUT', STAFF_ROSTER_PATH, rosterPayload, function (_, okMirror) {
    if (!okMirror) enqueueCloudWrite('PUT', STAFF_ROSTER_PATH, rosterPayload);
    pushConfigToCloud(function (okCfg) {
      if (onDone) onDone(okMirror || okCfg);
    });
  });
}

function pushDiscountConfigToCloud(onDone) {
  lastLocalConfigWriteAt = Date.now();
  var nowIso = new Date().toISOString();
  var cleanCustom = {};
  var rawCustom = (state.settings && state.settings.customItemDiscounts && typeof state.settings.customItemDiscounts === 'object')
    ? state.settings.customItemDiscounts : {};
  var cKeys = Object.keys(rawCustom);
  for (var i = 0; i < cKeys.length; i++) {
    var k = String(cKeys[i] || '').trim();
    var v = Number(rawCustom[k]);
    if (k && !isNaN(v) && v > 0 && v < 100) {
      cleanCustom[k] = Math.round(v * 100) / 100;
    }
  }
  state.settings.showAllFileDiscounts = state.settings.showAllFileDiscounts === true;
  state.settings.customItemDiscounts = cleanCustom;
  state.settings.discountConfigUpdatedAt = nowIso;
  writeJSON(KEYS.SETTINGS, state.settings);
  if (!getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  var discPayload = {
    showAllFileDiscounts: state.settings.showAllFileDiscounts,
    customItemDiscounts: cleanCustom,
    updatedAt: nowIso
  };
  sendDirectFirebase('PUT', DISCOUNT_CONFIG_PATH, discPayload, function (_, okMirror) {
    if (!okMirror) enqueueCloudWrite('PUT', DISCOUNT_CONFIG_PATH, discPayload);
    pushConfigToCloud(function (okCfg) {
      if (onDone) onDone(okMirror || okCfg);
    });
  });
}

function getLocalCacheBustVer() {
  try { return String(localStorage.getItem(KEYS.CACHE_BUST_VER) || ''); } catch (e) { return ''; }
}

function setLocalCacheBustVer(ver) {
  try { if (ver) localStorage.setItem(KEYS.CACHE_BUST_VER, String(ver)); } catch (e) {}
}

function clearDeviceSafeCachesOnly(resetCatalogVer) {
  try {
    localStorage.removeItem('sakura_weather_cache_v3');
    localStorage.removeItem('sakura_weather_cache_v4');
    if (resetCatalogVer && !getLocalCatalogDirtyVer()) {
      localStorage.removeItem(KEYS.CATALOG_VER);
    }
  } catch (e) {}
  try {
    if (typeof caches !== 'undefined' && caches && typeof caches.keys === 'function') {
      caches.keys().then(function (keys) {
        for (var i = 0; i < keys.length; i++) caches.delete(keys[i]);
      }).catch(function () {});
    }
  } catch (e) {}
}

function getLastCatalogCloudError() {
  try { return String(localStorage.getItem(KEYS.CATALOG_ERR) || ''); } catch (e) { return ''; }
}

function setLastCatalogCloudError(msg) {
  try {
    if (msg) localStorage.setItem(KEYS.CATALOG_ERR, String(msg));
    else localStorage.removeItem(KEYS.CATALOG_ERR);
  } catch (e) {}
}

function getLocalCatalogVer() {
  try { return String(localStorage.getItem(KEYS.CATALOG_VER) || ''); } catch (e) { return ''; }
}

function setLocalCatalogVer(ver) {
  try { if (ver) localStorage.setItem(KEYS.CATALOG_VER, String(ver)); } catch (e) {}
}

function getLocalCatalogDirtyVer() {
  try { return String(localStorage.getItem(KEYS.CATALOG_DIRTY) || ''); } catch (e) { return ''; }
}

function setLocalCatalogDirtyVer(ver) {
  try {
    if (ver) localStorage.setItem(KEYS.CATALOG_DIRTY, String(ver));
    else localStorage.removeItem(KEYS.CATALOG_DIRTY);
  } catch (e) {}
}

// Lightweight /sakura/config (does NOT resend heavy catalog on every settings change!)
function pushConfigToCloud(onDone) {
  if (!getFirebaseBaseUrl()) { if (onDone) onDone(false, 'No Firebase URL'); return; }
  lastLocalConfigWriteAt = Date.now();
  var payload = {
    catalogUpdatedAt: getLocalCatalogVer() || new Date().toISOString(),
    settings: state.settings,
    pins: state.pins,
    deletedOrderIds: Object.keys(deletedOrdersMap || {}).slice(-150),
    updatedAt: new Date().toISOString()
  };
  sendDirectFirebase('PUT', 'config', payload, function (_, ok, errMsg) {
    if (!ok) enqueueCloudWrite('PUT', 'config', payload);
    if (onDone) onDone(ok, errMsg || '');
  });
}

// Dual-Path Bulletproof Catalog Sync:
// 1. Tries /sakura/catalog first; if Firebase rules block it (HTTP 401), automatically syncs via writable mirror node!
// 2. Writes a tiny 60-byte version ping so all customer/staff phones auto-pull new Excel rates within 30 seconds!
function pushCatalogToCloud(onDone) {
  lastLocalCatalogWriteAt = Date.now();
  var ver = new Date().toISOString();
  setLocalCatalogDirtyVer(ver);
  writeJSON(KEYS.CATALOG, state.catalog);
  if (!getFirebaseBaseUrl()) {
    setLastCatalogCloudError('Firebase URL not configured');
    if (onDone) onDone(false, 'Firebase URL not configured');
    return;
  }
  var catPayload = {
    catalog: state.catalog,
    updatedAt: ver
  };

  function finalizeCloudOk(sourceName) {
    setLastCatalogCloudError('');
    setLocalCatalogDirtyVer('');
    setLocalCatalogVer(ver);
    // Clear any old failed catalog writes from sync queue
    syncQueue = syncQueue.filter(function (entry) {
      return entry.subPath !== 'catalog' && entry.subPath !== CATALOG_MIRROR_PATH;
    });
    saveSyncQueue();
    // Publish tiny ~60-byte version marker so every phone detects the update immediately
    sendDirectFirebase('PUT', CATALOG_VER_PATH, { updatedAt: ver, source: sourceName }, function () {});
    // Also ping /sakura/config (best-effort; does not fail sync if config requires auth)
    pushConfigToCloud(function () {
      if (onDone) onDone(true, '');
    });
  }

  sendDirectFirebase('PUT', 'catalog', catPayload, function (_, okCat, errCat) {
    if (okCat) {
      // Also keep mirror in sync (best-effort)
      sendDirectFirebase('PUT', CATALOG_MIRROR_PATH, catPayload, function () {});
      finalizeCloudOk('catalog');
      return;
    }
    // Primary /sakura/catalog blocked (e.g. HTTP 401 auth rule) -> Automatic fallback to writable mirror node!
    sendDirectFirebase('PUT', CATALOG_MIRROR_PATH, catPayload, function (_, okMirror, errMirror) {
      if (okMirror) {
        finalizeCloudOk('mirror');
        return;
      }
      var finalErr = errMirror || errCat || 'Could not reach Firebase';
      setLastCatalogCloudError(finalErr);
      enqueueCloudWrite('PUT', CATALOG_MIRROR_PATH, catPayload);
      if (onDone) onDone(false, finalErr);
    });
  });
}

function pushLogoToCloud(logoSrc, onDone) {
  if (!getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  var payload = {
    src: logoSrc || '',
    updatedAt: new Date().toISOString()
  };
  sendDirectFirebase('PUT', 'logo', payload, function (_, ok) {
    if (!ok) enqueueCloudWrite('PUT', 'logo', payload);
    if (onDone) onDone(ok);
  });
}

var orderPhotosFetchedMap = {};
function stripHeavyPhotosForOrderNode(orderObj) {
  var copy = Object.assign({}, orderObj);
  var ap = Array.isArray(orderObj.photos) ? orderObj.photos : [];
  var pp = Array.isArray(orderObj.pendingPhotos) ? orderObj.pendingPhotos : [];
  copy.photoCount = ap.length || Number(orderObj.photoCount || 0);
  copy.pendingPhotoCount = pp.length || Number(orderObj.pendingPhotoCount || 0);
  if (orderObj.billPhotoDataUrl) copy.hasBillPhoto = true;
  else if (orderObj.hasBillPhoto === false) copy.hasBillPhoto = false;
  delete copy.photos;
  delete copy.pendingPhotos;
  delete copy.billPhotoDataUrl;
  delete copy.billPhotoLoadedSentAt;
  return copy;
}
function pushOrderPhotosToCloud(orderObj, onDone) {
  if (!orderObj || !orderObj.orderId || !getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  var payload = {
    photos: Array.isArray(orderObj.photos) ? orderObj.photos : [],
    pendingPhotos: Array.isArray(orderObj.pendingPhotos) ? orderObj.pendingPhotos : [],
    resolvedPhotoIds: Array.isArray(orderObj.resolvedPhotoIds) ? orderObj.resolvedPhotoIds : [],
    billPhotoDataUrl: orderObj.billPhotoDataUrl || '',
    billPhotoSentAt: orderObj.billPhotoSentAt || '',
    updatedAt: new Date().toISOString()
  };
  var path = 'orderPhotos/' + encodeURIComponent(orderObj.orderId);
  sendDirectFirebase('PUT', path, payload, function (_, ok) {
    if (!ok) enqueueCloudWrite('PUT', path, payload);
    if (onDone) onDone(ok);
  });
}
function fetchOrderPhotosFromCloud(orderId, onDone) {
  if (!orderId || !getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  var nowMs = Date.now();
  if (orderPhotosFetchedMap[orderId] && (nowMs - orderPhotosFetchedMap[orderId]) < 15000) {
    if (onDone) onDone(true);
    return;
  }
  orderPhotosFetchedMap[orderId] = nowMs;
  sendDirectFirebase('GET', 'orderPhotos/' + encodeURIComponent(orderId), null, function (doc, ok) {
    if (ok && doc && typeof doc === 'object') {
      var ord = (state.orders || []).find(function (o) { return o && o.orderId === orderId; });
      if (ord) {
        if (Array.isArray(doc.resolvedPhotoIds)) {
          ord.resolvedPhotoIds = doc.resolvedPhotoIds;
          for (var r = 0; r < doc.resolvedPhotoIds.length; r++) markPhotoIdResolved(doc.resolvedPhotoIds[r]);
        }
        ord.photos = Array.isArray(doc.photos) ? doc.photos : [];
        ord.pendingPhotos = Array.isArray(doc.pendingPhotos) ? doc.pendingPhotos : [];
        if (doc.billPhotoDataUrl) {
          ord.billPhotoDataUrl = doc.billPhotoDataUrl;
          ord.hasBillPhoto = true;
          if (doc.billPhotoSentAt) ord.billPhotoSentAt = doc.billPhotoSentAt;
          ord.billPhotoLoadedSentAt = String(doc.billPhotoSentAt || ord.billPhotoSentAt || 'loaded');
        } else {
          ord.billPhotoDataUrl = '';
          ord.hasBillPhoto = false;
          ord.billPhotoSentAt = '';
          ord.billPhotoLoadedSentAt = '';
        }
        sanitizeOrderPendingPhotos(ord);
        ord.photoCount = ord.photos.length;
        ord.pendingPhotoCount = ord.pendingPhotos.length;
        writeJSON(KEYS.ORDERS, state.orders);
      }
    }
    if (onDone) onDone(ok);
  });
}
var SAVED_BILLS_GALLERY_KEY = 'sakura_saved_bills_gallery_v1';
var sakuraBillGalleryInFlight = {};
var activeLightboxBillPayload = null;

function getBillPhotoSignature(ord) {
  if (!ord || !ord.orderId) return '';
  var ts = String(ord.billPhotoSentAt || ord.billPhotoLoadedSentAt || '').trim();
  if (!ts && ord.billPhotoDataUrl) {
    ts = 'len' + String(ord.billPhotoDataUrl.length) + '_' + String(ord.billPhotoDataUrl.slice(-16));
  }
  return ord.orderId + '|' + (ts || 'v1');
}

function getSavedBillsGalleryMap() {
  var m = readJSON(SAVED_BILLS_GALLERY_KEY, {});
  return (m && typeof m === 'object' && !Array.isArray(m)) ? m : {};
}

function markBillSignatureSavedInGallery(sig) {
  if (!sig) return;
  var m = getSavedBillsGalleryMap();
  m[sig] = Date.now();
  var ks = Object.keys(m);
  if (ks.length > 220) {
    ks.sort(function (a, b) { return Number(m[b] || 0) - Number(m[a] || 0); });
    var trimmed = {};
    for (var i = 0; i < 160; i++) trimmed[ks[i]] = m[ks[i]];
    m = trimmed;
  }
  writeJSON(SAVED_BILLS_GALLERY_KEY, m);
}

function triggerWebDataUrlDownload(orderId, dataUrl) {
  if (!dataUrl) return false;
  try {
    var safeId = String(orderId || 'Order').replace(/[^A-Za-z0-9_-]/g, '');
    var ext = 'jpg';
    if (dataUrl.indexOf('image/png') !== -1) ext = 'png';
    else if (dataUrl.indexOf('image/webp') !== -1) ext = 'webp';
    var a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'Sakura_Bill_' + safeId + '.' + ext;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { try { document.body.removeChild(a); } catch (e) {} }, 250);
    return true;
  } catch (e) {
    return false;
  }
}

function saveBillPhotoToDeviceGallery(ord, forceManual) {
  if (!ord || !ord.orderId || !ord.billPhotoDataUrl) return;
  var sig = getBillPhotoSignature(ord);
  var savedMap = getSavedBillsGalleryMap();
  if (!forceManual && savedMap[sig]) return;

  var br = null;
  try { br = window.SakuraAndroid || window.Android || window.AndroidInterface; } catch (e) {}
  if (br && typeof br.saveBillPhotoToGallery === 'function') {
    try {
      br.saveBillPhotoToGallery(String(ord.orderId), String(ord.billPhotoDataUrl), String(sig), !!forceManual);
      return;
    } catch (e) {}
  }

  if (forceManual) {
    if (triggerWebDataUrlDownload(ord.orderId, ord.billPhotoDataUrl)) {
      markBillSignatureSavedInGallery(sig);
      showToast('🧾 Bill downloaded! Open Downloads/Gallery to scan QR in GPay.');
    } else {
      showToast('Long-press the bill image to save it to your gallery.');
    }
  }
}

window.__sakuraOnBillSavedToGallery = function (orderId, billSig, ok, alreadySaved) {
  try {
    if (billSig) delete sakuraBillGalleryInFlight[billSig];
    if (ok) {
      if (billSig) markBillSignatureSavedInGallery(billSig);
      if (!alreadySaved) {
        showToast('🧾 Bill (' + (orderId || '') + ') saved to Gallery — ready for GPay/UPI scan!');
      }
    } else {
      showToast('Could not save bill to Gallery. Please allow Storage permission and try again.');
    }
  } catch (e) {}
};

function downloadOrSaveBillForOrder(orderId) {
  var ord = (state.orders || []).find(function (o) { return o && o.orderId === orderId; });
  if (!ord) return;
  var expectedSentAt = String(ord.billPhotoSentAt || '');
  var loadedSentAt = String(ord.billPhotoLoadedSentAt || '');
  var isFreshCached = !!ord.billPhotoDataUrl && (!expectedSentAt || loadedSentAt === expectedSentAt);
  if (isFreshCached) {
    saveBillPhotoToDeviceGallery(ord, true);
    return;
  }
  showToast('Saving bill to Gallery...');
  orderPhotosFetchedMap[orderId] = 0;
  fetchOrderPhotosFromCloud(orderId, function () {
    var latestOrd = (state.orders || []).find(function (x) { return x && x.orderId === orderId; }) || ord;
    if (latestOrd && latestOrd.billPhotoDataUrl) {
      saveBillPhotoToDeviceGallery(latestOrd, true);
    } else {
      showToast('Bill photo could not be loaded. Please try again.');
    }
  });
}

function autoSyncCustomerBillPhotosToGallery() {
  try {
    if (state.staffRole || !state.activePhone || !Array.isArray(state.orders)) return;
    var myPh = normalizeIndianPhone10(state.activePhone);
    if (!myPh) return;
    var br = null;
    try { br = window.SakuraAndroid || window.Android || window.AndroidInterface; } catch (e) {}
    var hasNativeGallerySave = !!(br && typeof br.saveBillPhotoToGallery === 'function');
    var savedMap = getSavedBillsGalleryMap();

    var fetchedCount = 0;
    for (var i = 0; i < state.orders.length; i++) {
      var ord = state.orders[i];
      if (!ord || !ord.orderId || ord.status === 'Cancelled' || ord.hiddenForCustomer) continue;
      if (normalizeIndianPhone10(ord.customerPhone || '') !== myPh) continue;
      var hasBill = !!(ord.billPhotoDataUrl || ord.hasBillPhoto);
      if (!hasBill) continue;

      var expectedTs = String(ord.billPhotoSentAt || '');
      var loadedTs = String(ord.billPhotoLoadedSentAt || '');
      var sig = getBillPhotoSignature(ord);
      if (hasNativeGallerySave && savedMap[sig]) continue;
      if (sakuraBillGalleryInFlight[sig]) continue;

      var isFresh = !!ord.billPhotoDataUrl && (!expectedTs || loadedTs === expectedTs);
      if (isFresh) {
        if (hasNativeGallerySave) {
          sakuraBillGalleryInFlight[sig] = Date.now();
          saveBillPhotoToDeviceGallery(ord, false);
        }
      } else if (fetchedCount < 3 && !isAppOffline()) {
        fetchedCount++;
        sakuraBillGalleryInFlight[sig] = Date.now();
        (function (targetOrd, targetSig) {
          orderPhotosFetchedMap[targetOrd.orderId] = 0;
          fetchOrderPhotosFromCloud(targetOrd.orderId, function () {
            var latestOrd = (state.orders || []).find(function (x) { return x && x.orderId === targetOrd.orderId; }) || targetOrd;
            if (latestOrd && latestOrd.billPhotoDataUrl) {
              var finalSig = getBillPhotoSignature(latestOrd);
              if (hasNativeGallerySave) {
                saveBillPhotoToDeviceGallery(latestOrd, false);
              } else {
                delete sakuraBillGalleryInFlight[targetSig];
              }
              if (finalSig !== targetSig) delete sakuraBillGalleryInFlight[targetSig];
            } else {
              delete sakuraBillGalleryInFlight[targetSig];
            }
          });
        })(ord, sig);
      }
    }
  } catch (e) {}
}

function requestAppStoragePermissionOnStartup() {
  if (window.__sakuraStartupStorageRequested) return;
  window.__sakuraStartupStorageRequested = true;
  try {
    var br = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (br && typeof br.requestStartupStoragePermission === 'function') {
      br.requestStartupStoragePermission();
      return;
    }
  } catch (e) {}
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(function () {});
    }
  } catch (e) {}
}

function openDirectPhotoLightbox(titleText, metaText, dataUrl, saveOrderObj) {
  if (!dataUrl) return;
  var img = document.getElementById('bill-lightbox-img');
  var ttl = document.getElementById('bill-lightbox-title');
  var meta = document.getElementById('bill-lightbox-meta');
  var saveBtn = document.getElementById('bill-lightbox-save-btn');
  if (ttl) ttl.textContent = titleText || '🧾 Bill Preview';
  if (meta) meta.textContent = metaText || '';
  if (img) img.src = dataUrl;
  activeLightboxBillPayload = saveOrderObj ? { orderObj: saveOrderObj, dataUrl: dataUrl } : null;
  if (saveBtn) {
    saveBtn.style.display = saveOrderObj ? 'inline-flex' : 'none';
    saveBtn.onclick = function () {
      if (activeLightboxBillPayload && activeLightboxBillPayload.orderObj) {
        saveBillPhotoToDeviceGallery(activeLightboxBillPayload.orderObj, true);
      }
    };
  }
  openModal('modal-bill-lightbox');
}
function openBillLightboxForOrder(orderId, forceFresh) {
  var ord = (state.orders || []).find(function (o) { return o && o.orderId === orderId; });
  if (!ord) return;
  function showNow() {
    var amtPart = ord.finalBillAmount != null && Number(ord.finalBillAmount) > 0 ? ('Final Amount: ' + formatINR(ord.finalBillAmount) + ' • ') : '';
    var payPart = ord.paymentStatus === 'Paid' ? ('✅ Paid' + (ord.paymentMode ? (' (' + ord.paymentMode + ')') : '')) : '⏳ Unpaid';
    var sentPart = ord.billPhotoSentAt ? (' • Updated ' + new Date(ord.billPhotoSentAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })) : '';
    openDirectPhotoLightbox('🧾 Bill • ' + ord.orderId, amtPart + payPart + sentPart, ord.billPhotoDataUrl || '', ord);
    if (!state.staffRole) saveBillPhotoToDeviceGallery(ord, false);
  }
  var expectedSentAt = String(ord.billPhotoSentAt || '');
  var loadedSentAt = String(ord.billPhotoLoadedSentAt || '');
  var isFreshCached = !forceFresh && !!ord.billPhotoDataUrl && (!expectedSentAt || loadedSentAt === expectedSentAt);
  if (isFreshCached) {
    showNow();
    return;
  }
  showToast('Loading latest HD bill photo...');
  orderPhotosFetchedMap[orderId] = 0;
  fetchOrderPhotosFromCloud(orderId, function () {
    if (ord.billPhotoDataUrl) showNow();
    else showToast('Bill photo could not be loaded. Please try again.');
  });
}
function pushOrderToCloud(orderObj, onDone) {
  if (!orderObj || !orderObj.orderId) { if (onDone) onDone(false); return; }
  try { recordOrderInPermanentLedger(orderObj); } catch (e) {}
  if (!getFirebaseBaseUrl()) { if (onDone) onDone(false); return; }
  markOrderUpdatedLocally(orderObj.orderId);
  orderObj.updatedAt = new Date().toISOString();
  var lightObj = stripHeavyPhotosForOrderNode(orderObj);
  var path = 'orders/' + encodeURIComponent(orderObj.orderId);
  sendDirectFirebase('PUT', path, lightObj, function (_, ok) {
    if (!ok) enqueueCloudWrite('PUT', path, lightObj);
    if (onDone) onDone(ok);
  });
}

function pushCustomerToCloud(custObj) {
  if (!custObj || !custObj.phone || !getFirebaseBaseUrl()) return;
  var path = 'customers/' + encodeURIComponent(custObj.phone);
  sendDirectFirebase('PUT', path, custObj, function (_, ok) {
    if (!ok) enqueueCloudWrite('PUT', path, custObj);
  });
}

function pushReferralToCloud(code, refEntry) {
  if (!code || !getFirebaseBaseUrl()) return;
  var path = 'referrals/' + encodeURIComponent(code);
  sendDirectFirebase('PUT', path, refEntry, function (_, ok) {
    if (!ok) enqueueCloudWrite('PUT', path, refEntry);
  });
}

function pushAllToCloud(onDone) {
  if (!getFirebaseBaseUrl()) { if (onDone) onDone(false, 'No URL'); return; }
  var isCustom = !!(window.SAKURA_ACTIVE_LOGO && window.SAKURA_ACTIVE_LOGO !== (window.SAKURA_DEFAULT_LOGO_LIGHT || './icon-192.png') && window.SAKURA_ACTIVE_LOGO !== (window.SAKURA_DEFAULT_LOGO_DARK || './icon-dark.png'));
  pushCatalogToCloud(function (okCfg) {
    pushLogoToCloud(isCustom ? window.SAKURA_ACTIVE_LOGO : '', function (okLogo) {
      var recent = (state.orders || []).slice(0, 80);
      var ordersMap = {};
      for (var i = 0; i < recent.length; i++) {
        if (recent[i] && recent[i].orderId) ordersMap[recent[i].orderId] = stripHeavyPhotosForOrderNode(recent[i]);
      }
      if (Object.keys(ordersMap).length) sendDirectFirebase('PATCH', 'orders', ordersMap);
      if (state.customers && Object.keys(state.customers).length) {
        sendDirectFirebase('PATCH', 'customers', state.customers);
      }
      if (onDone) onDone(okCfg && okLogo);
    });
  });
}

function computeStateFingerprint() {
  try {
    return JSON.stringify({
      s: state.settings,
      cLen: (state.catalog || []).length, cVer: getLocalCatalogVer(),
      o: (state.orders || []).map(function (x) {
        return [x.orderId, x.status, x.hiddenForCustomer, x.editedAt, x.cancelPendingUntil, x.deliveryType, x.pickupMode, x.scheduledPickupLabel, x.addressText, x.note, x.riderAppointed, x.riderArrivedAtLocation, x.riderDamageChecked, x.handoverConfirmed, x.vendorReceived, x.vendorReadyAt, x.shopReturnConfirmed, x.vendorIssueNote, !!x.outForDelivery, x.riderDeliveryArrived, x.paymentStatus, x.paymentMode, x.finalBillAmount, !!x.hasBillPhoto, x.billPhotoSentAt, x.assignedEmployeeId, x.assignedVendorName, !!(x.customerFeedback && x.customerFeedback.rating), !!x.feedbackDismissedByCustomer, (x.items || []).length, Number(x.photoCount || (x.photos || []).length), Number(x.pendingPhotoCount || (x.pendingPhotos || []).length)];
      }),
      rl: state.riderLive ? [state.riderLive.active, state.riderLive.lat, state.riderLive.lng, state.riderLive.updatedAt] : null,
      rCnt: Object.keys(state.referrals || {}).length,
      uCnt: Object.keys(state.customers || {}).length
    });
  } catch (e) {
    return String(Date.now());
  }
}

var lastConfigPullAt = 0;
var lastLogoPullAt = 0;
var lastCustomersPullAt = 0;

function pullRiderLiveOnly(onDone) {
  if (!getFirebaseBaseUrl() || isAppOffline() || state.staffRole === 'rider') {
    if (onDone) onDone(false);
    return;
  }
  sendDirectFirebase('GET', 'riderLive', null, function (rlDoc, okRl) {
    if (okRl && rlDoc && typeof rlDoc === 'object') {
      var prevUpd = state.riderLive ? state.riderLive.updatedAt : '';
      state.riderLive = Object.assign({}, state.riderLive || {}, rlDoc);
      writeJSON(RIDER_LIVE_KEY, state.riderLive);
      if (state.riderLive.updatedAt !== prevUpd) {
        updateFloatingRiderTrackerBar();
        if (state.staffRole === 'admin' && state.adminPage === 'rider' && typeof updateAdminEmbeddedRiderMapCoords === 'function') {
          updateAdminEmbeddedRiderMapCoords();
        }
        if (document.getElementById('modal-live-rider') && document.getElementById('modal-live-rider').classList.contains('open')) {
          updateLiveRiderModalMap(activeTrackerOrderId);
        }
      }
    }
    if (onDone) onDone(okRl);
  });
}

function pullAllFromCloud(showFeedback, onComplete) {
  if (!getFirebaseBaseUrl() || isAppOffline()) {
    if (showFeedback) showToast(isAppOffline() ? 'Device is offline.' : 'Enter Firebase Database URL first.');
    if (onComplete) onComplete(false);
    return;
  }
  if (window.__sakuraResetInProgress) { if (onComplete) onComplete(false); return; }
  if (isPullingCloud && !showFeedback) return;
  isPullingCloud = true;

  var nowMs = Date.now();
  var beforeFp = lastCloudFingerprint || computeStateFingerprint();
  var configProtected = (nowMs - lastLocalConfigWriteAt) < 12000;
  var hasDirtyCatalog = !!getLocalCatalogDirtyVer();
  var catalogProtected = hasDirtyCatalog || ((nowMs - lastLocalCatalogWriteAt) < 15000);
  var activeRole = getCurrentActiveRoleForNotif();

  var needConfig = !!showFeedback || (nowMs - lastConfigPullAt) > ((activeRole === 'rider' || activeRole === 'employee') ? 8000 : 30000);
  var needLogo = !!showFeedback || (nowMs - lastLogoPullAt) > 300000;
  var needCustomers = (activeRole === 'admin') && (!!showFeedback || (nowMs - lastCustomersPullAt) > 45000);
  var needRiderLive = (activeRole === 'admin') || (activeRole === 'customer' && (state.orders || []).some(function (o) {
    return o && normalizeIndianPhone10(o.customerPhone) === normalizeIndianPhone10(state.activePhone) && isOrderLiveTrackableByCustomer(o);
  }));
  var needNotifs = !!activeRole && !(activeRole === 'rider' && !(state.riderLive && state.riderLive.active));

  function finishPull(okFlag) {
    isPullingCloud = false;
    var afterFp = computeStateFingerprint();
    var actuallyChanged = (afterFp !== beforeFp);
    lastCloudFingerprint = afterFp;
    if (actuallyChanged || showFeedback) {
      rerenderActiveViews();
    } else {
      updateFloatingRiderTrackerBar();
    }
    if (showFeedback) showToast(okFlag ? 'Synced latest data from Firebase!' : 'Could not reach Firebase—check URL/Auth/Rules.');
    if (onComplete) onComplete(okFlag);
  }

  function stepPullOrdersAndTail(cfgOk) {
    if (needLogo) {
      lastLogoPullAt = Date.now();
      sendDirectFirebase('GET', 'logo', null, function (logoDoc, okLogo) {
        if (okLogo && logoDoc && typeof logoDoc.src === 'string') {
          var targetLogo = logoDoc.src.trim() ? logoDoc.src : window.SAKURA_DEFAULT_LOGO;
          if (targetLogo !== window.SAKURA_ACTIVE_LOGO) syncAllLogos(logoDoc.src, true);
        }
      });
    }

    if (needRiderLive) {
      sendDirectFirebase('GET', 'riderLive', null, function (rlDoc, okRl) {
        if (okRl && rlDoc && typeof rlDoc === 'object' && state.staffRole !== 'rider') {
          state.riderLive = Object.assign({}, state.riderLive || {}, rlDoc);
          writeJSON(RIDER_LIVE_KEY, state.riderLive);
        }
      });
    }

    if (needNotifs) {
      sendDirectFirebase('GET', 'notifications', null, function (notifMap, okNtf) {
        if (okNtf && notifMap && typeof notifMap === 'object') {
          processIncomingCloudNotifications(notifMap);
        }
      });
    }

    sendDirectFirebase('GET', 'orders', null, function (ordersMap, okOrd) {
      if (okOrd) {
        var localById = {};
        for (var li = 0; li < state.orders.length; li++) {
          if (state.orders[li] && state.orders[li].orderId) localById[state.orders[li].orderId] = state.orders[li];
        }
        var mergedById = {};
        var mergeNow = Date.now();
        if (ordersMap && typeof ordersMap === 'object') {
          var keys = Object.keys(ordersMap);
          for (var i = 0; i < keys.length; i++) {
            var o = ordersMap[keys[i]];
            if (!o || !o.orderId || deletedOrdersMap[o.orderId]) continue;
            var activeResetEpoch = getLocalFullResetVer();
            if (activeResetEpoch && o.createdAt && String(o.createdAt) < activeResetEpoch) {
              // Stale pre-relaunch order -> ignore & silently clean from cloud
              sendDirectFirebase('DELETE', 'orders/' + encodeURIComponent(o.orderId), null);
              continue;
            }
            var locTs = localOrderWriteTimestamps[o.orderId] || 0;
            if (localById[o.orderId] && (mergeNow - locTs) < 12000) {
              mergedById[o.orderId] = localById[o.orderId];
            } else {
              if (localById[o.orderId]) {
                if (!Array.isArray(o.photos) && Array.isArray(localById[o.orderId].photos)) o.photos = localById[o.orderId].photos;
                if (!Array.isArray(o.pendingPhotos) && Array.isArray(localById[o.orderId].pendingPhotos)) o.pendingPhotos = localById[o.orderId].pendingPhotos;
                var locOrd = localById[o.orderId];
                var cloudBillTs = String(o.billPhotoSentAt || '');
                var locBillTs = String(locOrd.billPhotoSentAt || '');
                if (o.hasBillPhoto === false) {
                  o.billPhotoDataUrl = '';
                  o.billPhotoLoadedSentAt = '';
                  orderPhotosFetchedMap[o.orderId] = 0;
                } else if (cloudBillTs && cloudBillTs !== locBillTs) {
                  o.billPhotoDataUrl = '';
                  o.billPhotoLoadedSentAt = '';
                  orderPhotosFetchedMap[o.orderId] = 0;
                } else if (!o.billPhotoDataUrl && locOrd.billPhotoDataUrl) {
                  o.billPhotoDataUrl = locOrd.billPhotoDataUrl;
                  o.billPhotoLoadedSentAt = locOrd.billPhotoLoadedSentAt || locBillTs;
                }
              }
              mergedById[o.orderId] = o;
            }
          }
        }
        for (var j = 0; j < state.orders.length; j++) {
          var loc = state.orders[j];
          if (!loc || !loc.orderId || deletedOrdersMap[loc.orderId]) continue;
          var recentlyTouched = (mergeNow - (localOrderWriteTimestamps[loc.orderId] || 0)) < 12000;
          if ((loc.pendingOnlineAlert || recentlyTouched) && !mergedById[loc.orderId]) {
            mergedById[loc.orderId] = loc;
          }
        }
        state.orders = Object.keys(mergedById).map(function (k) {
          var ordItem = mergedById[k];
          if (ordItem && Array.isArray(ordItem.resolvedPhotoIds)) {
            for (var rIdx = 0; rIdx < ordItem.resolvedPhotoIds.length; rIdx++) markPhotoIdResolved(ordItem.resolvedPhotoIds[rIdx]);
          }
          sanitizeOrderPendingPhotos(ordItem);
          return ordItem;
        }).sort(function (a, b) {
          return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
        });
        writeJSON(KEYS.ORDERS, state.orders);

        // Single-event US English Customer notification when a Rider is assigned (never repeats!)
        if (!state.staffRole && state.activePhone) {
          var myNormPh = normalizeIndianPhone10(state.activePhone);
          for (var ra = 0; ra < state.orders.length; ra++) {
            var curO = state.orders[ra];
            if (!curO || !curO.orderId || curO.status !== 'Pickup Requested') continue;
            if (normalizeIndianPhone10(curO.customerPhone || '') !== myNormPh) continue;
            var uphMode = curO.upholsteryMode || getOrderUpholsteryKind(curO.items);
            if (uphMode === 'upholstery_only') continue;
            var prevO = localById[curO.orderId];
            if (prevO && !prevO.riderAppointed && curO.riderAppointed) {
              fireSingleBeepDeviceNotification({
                id: 'ntf_rider_assigned_' + curO.orderId,
                targetRole: 'customer',
                targetPhone: myNormPh,
                orderId: curO.orderId,
                eventType: 'rider_appointed',
                title: 'Rider Assigned',
                body: 'Your Sakura rider has been assigned and is on the way.',
                forceWhenVisible: true
              });
            }
          }
        }
        autoSyncCustomerBillPhotosToGallery();
      }

      if (!needCustomers) {
        finishPull(cfgOk && okOrd);
        return;
      }

      lastCustomersPullAt = Date.now();
      sendDirectFirebase('GET', 'customers', null, function (custMap, okCust) {
        if (okCust) {
          var resetCut = getLocalFullResetVer();
          var cleanCusts = {};
          if (custMap && typeof custMap === 'object') {
            var cks = Object.keys(custMap);
            for (var ci = 0; ci < cks.length; ci++) {
              var cObj = custMap[cks[ci]];
              if (!cObj) continue;
              if (resetCut && cObj.createdAt && String(cObj.createdAt) < resetCut) {
                sendDirectFirebase('DELETE', 'customers/' + encodeURIComponent(cks[ci]), null);
                continue;
              }
              cleanCusts[cks[ci]] = cObj;
            }
          }
          // Replace cleanly so deleted customers NEVER stick around in Admin Directory!
          state.customers = cleanCusts;
          writeJSON(KEYS.CUSTOMERS, state.customers);
        }
        sendDirectFirebase('GET', 'referrals', null, function (refMap, okRef) {
          if (okRef) {
            state.referrals = (refMap && typeof refMap === 'object') ? refMap : {};
            writeJSON(KEYS.REFERRALS, state.referrals);
          }
          finishPull(cfgOk && okOrd);
        });
      });
    });
  }

  if (!needConfig) {
    if (!window.__sakuraFullResetCheckedOnce) {
      window.__sakuraFullResetCheckedOnce = true;
      sendDirectFirebase('GET', FULL_RESET_PATH, null, function (resetDoc, okReset) {
        if (okReset && resetDoc && resetDoc.resetAt) handleRemoteFullResetSignal(resetDoc);
      });
    }
    stepPullOrdersAndTail(true);
    return;
  }
  window.__sakuraFullResetCheckedOnce = true;

  lastConfigPullAt = nowMs;
  sendDirectFirebase('GET', 'config', null, function (cfg, ok) {
    var remoteCatVer = '';
    if (ok && cfg && typeof cfg === 'object' && !configProtected) {
      // NEVER read legacy cfg.catalog here — old stale config.catalog used to overwrite new Excel uploads after 15-30s!
      remoteCatVer = String(cfg.catalogUpdatedAt || '');
      if (cfg.settings && typeof cfg.settings === 'object') {
        var prevShowAllDisc = state.settings.showAllFileDiscounts === true;
        var prevCustomDisc = (state.settings.customItemDiscounts && typeof state.settings.customItemDiscounts === 'object') ? state.settings.customItemDiscounts : {};
        var prevDiscUpd = String(state.settings.discountConfigUpdatedAt || '');
        var cfgDiscUpd = String(cfg.settings.discountConfigUpdatedAt || '');
        state.settings = Object.assign({}, DEFAULT_SETTINGS, cfg.settings);
        if (state.settings.ridersCustomized && (!cfg.settings || !Array.isArray(cfg.settings.riders))) {
          state.settings.riders = [];
        }
        if (prevDiscUpd && (!cfgDiscUpd || prevDiscUpd > cfgDiscUpd)) {
          state.settings.showAllFileDiscounts = prevShowAllDisc;
          state.settings.customItemDiscounts = prevCustomDisc;
          state.settings.discountConfigUpdatedAt = prevDiscUpd;
        } else {
          state.settings.showAllFileDiscounts = cfg.settings.showAllFileDiscounts === true;
          state.settings.customItemDiscounts = (cfg.settings.customItemDiscounts && typeof cfg.settings.customItemDiscounts === 'object' && !Array.isArray(cfg.settings.customItemDiscounts))
            ? cfg.settings.customItemDiscounts : {};
        }
        writeJSON(KEYS.SETTINGS, state.settings);
      }
      if (cfg.pins && typeof cfg.pins === 'object') {
        state.pins = Object.assign({}, DEFAULT_PINS, cfg.pins);
        writeJSON(KEYS.PINS, state.pins);
      }
      if (Array.isArray(cfg.deletedOrderIds)) {
        for (var dI = 0; dI < cfg.deletedOrderIds.length; dI++) {
          if (cfg.deletedOrderIds[dI]) deletedOrdersMap[cfg.deletedOrderIds[dI]] = Date.now();
        }
        writeJSON(KEYS.DELETED_ORDERS, deletedOrdersMap);
      }
    }

    // Sync Multi-Vendor & Multi-Rider Roster from writable mirror so Rider/Vendor phones always see Admin's latest names!
    if (!configProtected) {
      sendDirectFirebase('GET', STAFF_ROSTER_PATH, null, function (rDoc, okR) {
        if (okR && rDoc && typeof rDoc === 'object') {
          var rosterChanged = false;
          if (Array.isArray(rDoc.vendors) && rDoc.vendors.length) {
            if (JSON.stringify(state.settings.vendors) !== JSON.stringify(rDoc.vendors)) {
              state.settings.vendors = rDoc.vendors;
              rosterChanged = true;
            }
          }
          if (rDoc.ridersCustomized) {
            var syncedRiders = Array.isArray(rDoc.riders) ? rDoc.riders : [];
            if (!state.settings.ridersCustomized || JSON.stringify(state.settings.riders) !== JSON.stringify(syncedRiders)) {
              state.settings.ridersCustomized = true;
              state.settings.riders = syncedRiders;
              rosterChanged = true;
            }
          } else if (Array.isArray(rDoc.riders) && rDoc.riders.length) {
            if (JSON.stringify(state.settings.riders) !== JSON.stringify(rDoc.riders)) {
              state.settings.riders = rDoc.riders;
              rosterChanged = true;
            }
          }
          if (rosterChanged) {
            writeJSON(KEYS.SETTINGS, state.settings);
            if (typeof refreshAllTrackedStaffMaps === 'function') refreshAllTrackedStaffMaps();
            enforceStaffDeviceLockSession();
            rerenderActiveViews();
          } else {
            enforceStaffDeviceLockSession();
          }
        }
      });
      sendDirectFirebase('GET', DISCOUNT_CONFIG_PATH, null, function (dDoc, okD) {
        if (okD && dDoc && typeof dDoc === 'object') {
          var nextShowAll = dDoc.showAllFileDiscounts === true;
          var nextCustom = (dDoc.customItemDiscounts && typeof dDoc.customItemDiscounts === 'object' && !Array.isArray(dDoc.customItemDiscounts))
            ? dDoc.customItemDiscounts : {};
          var prevCustom = (state.settings.customItemDiscounts && typeof state.settings.customItemDiscounts === 'object')
            ? state.settings.customItemDiscounts : {};
          var discChanged = (state.settings.showAllFileDiscounts === true) !== nextShowAll ||
            JSON.stringify(prevCustom) !== JSON.stringify(nextCustom);
          if (discChanged) {
            state.settings.showAllFileDiscounts = nextShowAll;
            state.settings.customItemDiscounts = nextCustom;
            if (dDoc.updatedAt) state.settings.discountConfigUpdatedAt = String(dDoc.updatedAt);
            writeJSON(KEYS.SETTINGS, state.settings);
            rerenderActiveViews();
          } else if (dDoc.updatedAt && String(dDoc.updatedAt) > String(state.settings.discountConfigUpdatedAt || '')) {
            state.settings.discountConfigUpdatedAt = String(dDoc.updatedAt);
            writeJSON(KEYS.SETTINGS, state.settings);
          }
        }
      });
      if (activeRole === 'admin') {
        pullRiderSelfPhotosFromCloud(function () {
          if (state.staffRole === 'admin' && state.adminPage === 'rider' && typeof renderAdminPortal === 'function') renderAdminPortal();
        });
        pullPermanentLedgerFromCloud(function () {
          if (state.staffRole === 'admin' && state.adminTab === 'archive' && typeof renderAdminPortal === 'function') renderAdminPortal();
        });
      }
    }

    // Check Admin Global Neutral-Reset Signal FIRST (wipes all test logins, saved profiles & orders on every phone!)
    sendDirectFirebase('GET', FULL_RESET_PATH, null, function (resetDoc, okReset) {
      if (okReset && resetDoc && resetDoc.resetAt) {
        handleRemoteFullResetSignal(resetDoc);
      }
    });

    // Check Admin Remote Safe Cache-Bust Signal (flushes stale phone caches safely without logout or data loss)
    sendDirectFirebase('GET', CACHE_BUST_PATH, null, function (bustDoc, okBust) {
      var didBust = false;
      if (okBust && bustDoc && bustDoc.updatedAt) {
        var remoteBust = String(bustDoc.updatedAt);
        var localBust = getLocalCacheBustVer();
        if (remoteBust && remoteBust > localBust) {
          setLocalCacheBustVer(remoteBust);
          clearDeviceSafeCachesOnly(true);
          didBust = true;
        }
      }

      if (!catalogProtected) {
        var applyIncomingCatalogDoc = function (catDoc, fallbackVer, forceApply) {
          if (!catDoc || !Array.isArray(catDoc.catalog) || !catDoc.catalog.length || getLocalCatalogDirtyVer()) return false;
          var incomingVer = String(catDoc.updatedAt || fallbackVer || '');
          var curVer = getLocalCatalogVer();
          // Strictly only accept if newer than local version (or local has no version / forced refresh with >= version)
          var isNewer = !curVer || (incomingVer && incomingVer > curVer);
          var isSameOrNewerForce = (forceApply || showFeedback || didBust) && (!curVer || !incomingVer || incomingVer >= curVer);
          if (isNewer || isSameOrNewerForce) {
            state.catalog = normalizeCatalog(catDoc.catalog);
            writeJSON(KEYS.CATALOG, state.catalog);
            if (incomingVer) setLocalCatalogVer(incomingVer);
            rerenderActiveViews();
            return true;
          }
          return false;
        };

        // Check lightweight ~60-byte mirror version ping first (works on every phone even without Firebase Auth!)
        sendDirectFirebase('GET', CATALOG_VER_PATH, null, function (verDoc, okVer) {
          var mirrorVer = (okVer && verDoc && verDoc.updatedAt) ? String(verDoc.updatedAt) : '';
          var mirrorSrc = (okVer && verDoc && verDoc.source === 'catalog') ? 'catalog' : CATALOG_MIRROR_PATH;
          var curVer = getLocalCatalogVer();
          var bestRemoteVer = mirrorVer > remoteCatVer ? mirrorVer : remoteCatVer;
          var needDownload = showFeedback || didBust || !curVer || (bestRemoteVer && bestRemoteVer > curVer);
          if (!needDownload) return;

          var primaryPath = (mirrorVer && mirrorVer >= remoteCatVer) ? mirrorSrc : 'catalog';
          var secondaryPath = (primaryPath === 'catalog') ? CATALOG_MIRROR_PATH : 'catalog';
          sendDirectFirebase('GET', primaryPath, null, function (doc1, ok1) {
            if (ok1 && doc1 && Array.isArray(doc1.catalog) && doc1.catalog.length > 0) {
              applyIncomingCatalogDoc(doc1, bestRemoteVer, didBust);
              return;
            }
            sendDirectFirebase('GET', secondaryPath, null, function (doc2, ok2) {
              if (ok2 && doc2 && Array.isArray(doc2.catalog) && doc2.catalog.length > 0) {
                applyIncomingCatalogDoc(doc2, bestRemoteVer, didBust);
              }
            });
          });
        });
      }
    });

    stepPullOrdersAndTail(ok);
  });
}

// Lightweight SSE stream ONLY on /sakura/config/updatedAt (tiny string, NEVER downloads full DB/photos!)
var liveEventSource = null;
function startFirebaseLiveStream() {
  if (liveEventSource) {
    try { liveEventSource.close(); } catch (e) {}
    liveEventSource = null;
  }
  // Smart polling every 12s handles orders/rider smoothly without WebView EventSource freeze!
}

function flushOfflineOrderAlertsOnOnline() {
  var reachedIso = new Date().toISOString();
  var changed = false;
  var pendingOrders = [];
  for (var i = 0; i < state.orders.length; i++) {
    var o = state.orders[i];
    if (o && o.pendingOnlineAlert) {
      o.pendingOnlineAlert = false;
      if (!o.receivedAt) o.receivedAt = reachedIso;
      changed = true;
      pendingOrders.push(o);
      pushOrderToCloud(o);
    }
  }
  if (changed) {
    writeJSON(KEYS.ORDERS, state.orders);
    rerenderActiveViews();
    var firstOrd = pendingOrders[0];
    var placedTxt = firstOrd.createdAt
      ? new Date(firstOrd.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
      : '';
    var reachedTxt = new Date(firstOrd.receivedAt || reachedIso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
    var sumEl = document.getElementById('order-sent-summary');
    var linkEl = document.getElementById('order-sent-wa-link');
    if (sumEl) {
      sumEl.innerHTML =
        'Order <strong>' + esc(firstOrd.orderId) + '</strong> was placed <strong>Offline</strong> at <strong>' + esc(placedTxt) +
        '</strong> and synced to app database at <strong>' + esc(reachedTxt) + '</strong>.';
    }
    if (linkEl) linkEl.style.display = 'none';
    showOrderConfirmedOverlay(firstOrd.orderId, firstOrd.deliveryType, firstOrd.deliveryFee);
    showToast('Online now! Offline order ' + firstOrd.orderId + ' synced & message ready.');
  }
}

window.addEventListener('online', function () {
  state.cloudConnected = true;
  updateCloudBadgeUI();
  flushSyncQueue(function () {
    flushOfflineOrderAlertsOnOnline();
  });
  flushOfflineOrderAlertsOnOnline();
  pullAllFromCloud(false);
  startFirebaseLiveStream();
});

window.addEventListener('offline', function () {
  state.cloudConnected = false;
  updateCloudBadgeUI();
});

document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'visible') {
    flushSyncQueue();
    pullAllFromCloud(false);
    if (!liveEventSource) startFirebaseLiveStream();
  }
});

function isUserEditingStaffForm() {
  var staffScreen = document.getElementById('screen-staff');
  if (!staffScreen || !staffScreen.classList.contains('active')) return false;
  var activeEl = document.activeElement;
  if (activeEl && staffScreen.contains(activeEl)) {
    var tag = activeEl.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return true;
  }
  if (window.__sakuraResetInProgress) return true;
  var preDet = document.getElementById('admin-prelaunch-details');
  if (preDet && preDet.open) return true;
  var draftNames = ['admin-new-cat-name', 'admin-new-item-name', 'admin-new-item-min', 'admin-new-item-max', 'admin-prelaunch-pin-input'];
  for (var i = 0; i < draftNames.length; i++) {
    var el = document.getElementById(draftNames[i]);
    if (el && String(el.value || '').trim() !== '') return true;
  }
  return false;
}

function rerenderActiveViews() {
  if (document.getElementById('screen-customer') && document.getElementById('screen-customer').classList.contains('active')) {
    refreshCustomerUI();
    if (document.getElementById('tab-cart').classList.contains('active')) renderCart();
    if (document.getElementById('tab-orders').classList.contains('active')) renderCustomerOrders();
    if (document.getElementById('tab-account').classList.contains('active')) renderAccountTab();
    if (typeof checkAndShowPendingFeedbackModal === 'function') checkAndShowPendingFeedbackModal();
  }
  if (document.getElementById('screen-staff') && document.getElementById('screen-staff').classList.contains('active')) {
    if (window.staffAccountOpen || isUserEditingStaffForm()) return;
    // Do not destroy active map/forms on Admin Controls branding/cloud/security tabs during background sync
    if (state.staffRole === 'admin' && state.adminPage === 'rider') {
      if (typeof updateAdminEmbeddedRiderMapCoords === 'function') updateAdminEmbeddedRiderMapCoords();
      return;
    }
    if (state.staffRole === 'admin' && state.adminPage === 'controls' && state.adminTab !== 'orders') return;
    if (state.staffRole === 'admin' && typeof renderAdminPortal === 'function') renderAdminPortal();
    if (state.staffRole === 'employee' && typeof renderEmployeePortal === 'function') renderEmployeePortal();
    if (state.staffRole === 'rider') {
      if (!window.__sakuraSwipeDragging && !window.__sakuraSwipeBusy && typeof renderRiderFlowModalContent === 'function' && document.getElementById('modal-rider-flow') && document.getElementById('modal-rider-flow').classList.contains('open')) {
        renderRiderFlowModalContent();
      }
      if (typeof refreshRiderFullMapInPlace === 'function' && refreshRiderFullMapInPlace()) return;
      if (typeof renderRiderPortal === 'function') renderRiderPortal();
    }
  }
}

function generatePresetSeasonLogo(preset) {
  var baseSrc = window.SAKURA_DEFAULT_LOGO;
  var canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  var ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0A0E1A';
  ctx.fillRect(0, 0, 256, 256);

  var img = new Image();
  img.onload = function () {
    ctx.drawImage(img, 36, 44, 184, 176);
    if (preset === 'christmas') {
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(138, 44);
      ctx.lineTo(206, 20);
      ctx.lineTo(188, 72);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(208, 20, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(132, 42, 62, 11);
    } else if (preset === 'diwali') {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(198, 42, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(198, 36, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (preset === 'monsoon') {
      ctx.fillStyle = '#3B82F6';
      ctx.beginPath();
      ctx.arc(198, 42, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    var dataUrl = canvas.toDataURL('image/png');
    syncAllLogos(dataUrl, false);
    pushLogoToCloud(dataUrl);
    pushConfigToCloud();
    if (state.staffRole === 'admin' && typeof renderAdminPortal === 'function') renderAdminPortal();
    showToast('Seasonal logo updated & synced!');
  };
  img.src = baseSrc;
}

function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatINR(num) {
  return '₹' + Number(num || 0).toLocaleString('en-IN');
}

function getCustomerEffectiveDiscountPct(itemOrId) {
  if (!itemOrId) return 0;
  var item = null;
  var itemId = '';
  if (typeof itemOrId === 'string') {
    itemId = String(itemOrId).trim();
    if (typeof findCatalogItem === 'function') {
      var foundByStr = findCatalogItem(itemId);
      if (foundByStr && foundByStr.item) item = foundByStr.item;
    }
  } else if (typeof itemOrId === 'object') {
    item = itemOrId;
    itemId = String(item.id || item.itemId || '').trim();
  }
  var s = (typeof state !== 'undefined' && state && state.settings) ? state.settings : {};
  var customMap = (s.customItemDiscounts && typeof s.customItemDiscounts === 'object') ? s.customItemDiscounts : {};
  if (itemId && Object.prototype.hasOwnProperty.call(customMap, itemId)) {
    var cv = Number(customMap[itemId]);
    if (!isNaN(cv) && cv > 0 && cv < 100) return Math.round(cv * 100) / 100;
  }
  if (s.showAllFileDiscounts === true && item) {
    var rawFileDisc = item.discountPct != null ? item.discountPct : (item.billSoftDiscountPct || 0);
    if (!(Number(rawFileDisc) > 0) && itemId && typeof findCatalogItem === 'function') {
      var foundCat = findCatalogItem(itemId);
      if (foundCat && foundCat.item) {
        rawFileDisc = foundCat.item.discountPct != null ? foundCat.item.discountPct : (foundCat.item.billSoftDiscountPct || 0);
      }
    }
    var fv = Number(rawFileDisc || 0);
    if (!isNaN(fv) && fv > 0 && fv < 100) return Math.round(fv * 100) / 100;
  }
  return 0;
}

function getDiscountedPrice(price, discountPct) {
  var p = Number(price || 0);
  var d = Number(discountPct || 0);
  if (!(p > 0) || !(d > 0) || d >= 100) return p;
  return Math.round(p * (100 - d) / 100);
}

function getOrderEstimatedAmount(ord) {
  if (!ord) return { min: 0, max: 0, hasRange: false, pieces: 0, surchargeMin: 0, deliveryFee: 0 };
  var items = Array.isArray(ord.items) ? ord.items : [];
  var pieces = 0;
  var baseMin = 0, baseMax = 0, hasRange = false;
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (!it) continue;
    var q = Number(it.qty || 1);
    pieces += q;
    var dPct = Number(it.discountPct || 0);
    var rawMin = Number(it.minPrice || 0);
    var rawMax = (it.maxPrice != null && Number(it.maxPrice) > rawMin) ? Number(it.maxPrice) : rawMin;
    var uMin = it.confirmedUnitPrice != null ? Number(it.confirmedUnitPrice) : getDiscountedPrice(rawMin, dPct);
    var uMax = it.confirmedUnitPrice != null ? Number(it.confirmedUnitPrice) : getDiscountedPrice(rawMax, dPct);
    if (it.confirmedUnitPrice == null && ((it.maxPrice != null && Number(it.maxPrice) > rawMin) || it.unitLabel)) {
      hasRange = true;
    }
    baseMin += uMin * q;
    baseMax += uMax * q;
  }
  var pct = ord.deliveryType === 'Express'
    ? (ord.expressSurchargePct != null ? Number(ord.expressSurchargePct) : Number((state.settings && state.settings.expressSurchargePct) || 30))
    : 0;
  var calcExp = function (amt, p) {
    if (typeof calcExpressChargeForAmount === 'function') return calcExpressChargeForAmount(amt, p);
    var a = Number(amt || 0);
    if (a <= 0) return 0;
    var c = Math.round((a * Number(p || 30)) / 100);
    return c < 50 ? 50 : c;
  };
  var surMin = ord.deliveryType === 'Express' ? calcExp(baseMin, pct) : 0;
  var surMax = ord.deliveryType === 'Express' ? calcExp(baseMax, pct) : 0;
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

function formatPriceDisplay(minPrice, maxPrice, unitLabel, discountPct) {
  var d = Number(discountPct || 0);
  var suffix = unitLabel ? (' ' + unitLabel) : '';
  var mn = (d > 0 && d < 100) ? getDiscountedPrice(minPrice, d) : Number(minPrice || 0);
  var hasRange = maxPrice != null && Number(maxPrice) > Number(minPrice);
  var mx = hasRange ? ((d > 0 && d < 100) ? getDiscountedPrice(maxPrice, d) : Number(maxPrice)) : null;
  var baseStr = hasRange ? (formatINR(mn) + ' - ' + formatINR(mx) + suffix) : (formatINR(mn) + suffix);
  if (d > 0 && d < 100) {
    var dLbl = (Math.round(d) === d) ? String(d) : d.toFixed(1);
    return baseStr + ' (' + dLbl + '% OFF)';
  }
  return baseStr;
}

function formatPriceHtml(minPrice, maxPrice, unitLabel, discountPct) {
  var d = Number(discountPct || 0);
  var suffix = unitLabel ? (' ' + unitLabel) : '';
  var hasRange = maxPrice != null && Number(maxPrice) > Number(minPrice);
  if (d > 0 && d < 100) {
    var discMin = getDiscountedPrice(minPrice, d);
    var discMax = hasRange ? getDiscountedPrice(maxPrice, d) : null;
    var finalStr = hasRange ? (formatINR(discMin) + ' - ' + formatINR(discMax) + suffix) : (formatINR(discMin) + suffix);
    var mrpStr = hasRange ? (formatINR(minPrice) + ' - ' + formatINR(maxPrice)) : formatINR(minPrice);
    var dLbl = (Math.round(d) === d) ? String(d) : d.toFixed(1);
    return '<span>' + esc(finalStr) + '</span>' +
      '<span class="item-price-mrp">' + esc(mrpStr) + '</span>' +
      '<span class="discount-off-badge">' + esc(dLbl) + '% OFF</span>';
  }
  var plain = hasRange ? (formatINR(minPrice) + ' - ' + formatINR(maxPrice) + suffix) : (formatINR(minPrice) + suffix);
  return '<span>' + esc(plain) + '</span>';
}

function formatAmountPlainINR(num) {
  var n = Math.round(Number(num || 0) * 100) / 100;
  return n.toLocaleString('en-IN');
}

function buildPendingBillReminderText(amount) {
  var amtStr = formatAmountPlainINR(amount);
  return (
    "Hello, hope you're doing well. Just a gentle reminder regarding the pending payment of ₹" + amtStr + ".\n" +
    "Whenever you get a moment, please clear it or share the receipt if already paid.\n" +
    "Thank you!\n" +
    "Team Sakura Dry Cleaners🌸"
  );
}

function buildPendingBillWaUrl(phone, amount) {
  var clean = String(phone || '').replace(/\D/g, '');
  var waPh = clean.length === 10 ? ('91' + clean) : clean;
  return 'https://wa.me/' + waPh + '?text=' + encodeURIComponent(buildPendingBillReminderText(amount));
}

function buildPendingBillSmsUrl(phone, amount) {
  var clean = String(phone || '').replace(/\D/g, '');
  var dialPh = clean.length === 10 ? ('+91' + clean) : (clean.indexOf('91') === 0 && clean.length === 12 ? ('+' + clean) : clean);
  var isIos = /iPad|iPhone|iPod/i.test(navigator.userAgent || '');
  var sep = isIos ? '&body=' : '?body=';
  return 'sms:' + dialPh + sep + encodeURIComponent(buildPendingBillReminderText(amount));
}

function getSakuraGoogleReviewUrl() {
  var custom = String((typeof state !== 'undefined' && state.settings && state.settings.googleReviewUrl) || '').trim();
  if (custom) {
    return /^https?:\/\//i.test(custom) ? custom : ('https://' + custom);
  }
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Sakura Dry Cleaners Virat Nagar Phase 2 Panipat');
}

function updateOfflineSyncQueuePill() {
  try {
    var pill = document.getElementById('offline-sync-queue-pill');
    if (!pill) return;
    var cnt = Array.isArray(syncQueue) ? syncQueue.length : 0;
    if (cnt > 0) {
      pill.textContent = '⏳ Pending Sync (' + cnt + ') — auto-syncing when online';
      pill.style.display = 'block';
    } else {
      pill.style.display = 'none';
    }
  } catch (e) {}
}

function showToast(msg) {
  var el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(function () {
    el.classList.remove('show');
  }, 2600);
}

function syncAllLogos(newLogoSrc, fromCloud) {
  var defLight = window.SAKURA_DEFAULT_LOGO_LIGHT || './icon-192.png';
  var defDark = window.SAKURA_DEFAULT_LOGO_DARK || './icon-dark.png';
  var themeDef = (typeof state !== 'undefined' && state.theme === 'dark') ? defDark : defLight;
  window.SAKURA_DEFAULT_LOGO = themeDef;
  var rawSrc = (newLogoSrc && newLogoSrc.trim()) ? newLogoSrc.trim() : '';
  var resolved = (rawSrc && rawSrc !== defLight && rawSrc !== defDark) ? rawSrc : themeDef;
  window.SAKURA_ACTIVE_LOGO = resolved;
  if (!fromCloud) {
    try {
      if (newLogoSrc && newLogoSrc.trim()) localStorage.setItem(KEYS.LOGO, newLogoSrc);
      else localStorage.removeItem(KEYS.LOGO);
    } catch (e) {
      showToast('Logo too large for browser storage. Try a smaller image.');
      return;
    }
  }
  var imgs = document.querySelectorAll('[data-sakura-logo]');
  for (var i = 0; i < imgs.length; i++) imgs[i].src = resolved;
  if (window.sakuraApplyHeadIcons) window.sakuraApplyHeadIcons(resolved);
}

function getCurrentCustomer() {
  if (!state.activePhone || !state.customers[state.activePhone]) return null;
  return state.customers[state.activePhone];
}

function getActiveAddress(customer) {
  if (!customer || !customer.addresses || !customer.addresses.length) return null;
  for (var i = 0; i < customer.addresses.length; i++) {
    if (customer.addresses[i].id === customer.activeAddressId) return customer.addresses[i];
  }
  return customer.addresses[0];
}

function generateReferralCode(phone) {
  var clean = String(phone || '').replace(/\D/g, '');
  var suffix = clean.slice(-4);
  if (suffix.length < 4) suffix = String(Math.floor(1000 + Math.random() * 9000));
  return 'SAKURA-' + suffix;
}

function findCatalogItem(itemId) {
  for (var c = 0; c < state.catalog.length; c++) {
    var cat = state.catalog[c];
    for (var i = 0; i < cat.items.length; i++) {
      if (cat.items[i].id === itemId) return { category: cat, item: cat.items[i] };
    }
  }
  return null;
}

/* =========================================================
   PURE-JS QR CODE GENERATOR
   ========================================================= */
var QRGenerator = (function () {
  var EXP = new Array(256);
  var LOG = new Array(256);
  (function initGalois() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    EXP[255] = EXP[0];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[(LOG[a] + LOG[b]) % 255];
  }

  function rsGeneratorPoly(ecLen) {
    var poly = [1];
    for (var i = 0; i < ecLen; i++) {
      var next = new Array(poly.length + 1).fill(0);
      var factor = EXP[i];
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(dataBytes, ecLen) {
    var gen = rsGeneratorPoly(ecLen);
    var msg = dataBytes.slice();
    for (var k = 0; k < ecLen; k++) msg.push(0);
    for (var i = 0; i < dataBytes.length; i++) {
      var coef = msg[i];
      if (coef !== 0) {
        for (var j = 0; j < gen.length; j++) msg[i + j] ^= gfMul(gen[j], coef);
      }
    }
    return msg.slice(dataBytes.length);
  }

  var VERSIONS = [
    null,
    { size: 21, totalData: 19, ecPerBlock: 7, blocks: 1, align: [] },
    { size: 25, totalData: 34, ecPerBlock: 10, blocks: 1, align: [6, 18] },
    { size: 29, totalData: 55, ecPerBlock: 15, blocks: 1, align: [6, 22] },
    { size: 33, totalData: 80, ecPerBlock: 20, blocks: 1, align: [6, 26] },
    { size: 37, totalData: 108, ecPerBlock: 26, blocks: 1, align: [6, 30] },
    { size: 41, totalData: 136, ecPerBlock: 18, blocks: 2, align: [6, 34] },
    { size: 45, totalData: 156, ecPerBlock: 20, blocks: 2, align: [6, 22, 38] }
  ];

  function encodeTextBytes(text) {
    var utf8 = unescape(encodeURIComponent(text));
    var bytes = [];
    for (var i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i));
    var verIdx = 1;
    while (verIdx < VERSIONS.length && VERSIONS[verIdx].totalData < bytes.length + 2) verIdx++;
    if (verIdx >= VERSIONS.length) {
      verIdx = VERSIONS.length - 1;
      bytes = bytes.slice(0, VERSIONS[verIdx].totalData - 2);
    }
    var spec = VERSIONS[verIdx];
    var bits = [];
    function pushBits(val, len) {
      for (var b = len - 1; b >= 0; b--) bits.push((val >> b) & 1);
    }
    pushBits(4, 4);
    pushBits(bytes.length, 8);
    for (var i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
    var maxBits = spec.totalData * 8;
    pushBits(0, Math.min(4, maxBits - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);
    var codewords = [];
    for (var p = 0; p < bits.length; p += 8) {
      var cw = 0;
      for (var q = 0; q < 8; q++) cw = (cw << 1) | bits[p + q];
      codewords.push(cw);
    }
    var padBytes = [0xec, 0x11], padIdx = 0;
    while (codewords.length < spec.totalData) codewords.push(padBytes[padIdx++ % 2]);
    var blocksData = [], blocksEc = [], perBlock = Math.floor(spec.totalData / spec.blocks), offset = 0;
    for (var b = 0; b < spec.blocks; b++) {
      var slice = codewords.slice(offset, offset + perBlock);
      offset += perBlock;
      blocksData.push(slice);
      blocksEc.push(rsRemainder(slice, spec.ecPerBlock));
    }
    var finalStream = [];
    for (var i = 0; i < perBlock; i++) for (var b = 0; b < spec.blocks; b++) finalStream.push(blocksData[b][i]);
    for (var i = 0; i < spec.ecPerBlock; i++) for (var b = 0; b < spec.blocks; b++) finalStream.push(blocksEc[b][i]);
    return { spec: spec, version: verIdx, stream: finalStream };
  }

  function buildMatrix(text) {
    var enc = encodeTextBytes(text);
    var N = enc.spec.size;
    var grid = Array.from({ length: N }, function () { return new Array(N).fill(null); });
    var fixed = Array.from({ length: N }, function () { return new Array(N).fill(false); });
    function setMod(r, c, val, isFixed) {
      if (r < 0 || c < 0 || r >= N || c >= N) return;
      grid[r][c] = val ? 1 : 0;
      if (isFixed) fixed[r][c] = true;
    }
    function placeFinder(r0, c0) {
      for (var r = -1; r <= 7; r++) {
        for (var c = -1; c <= 7; c++) {
          var inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          var inBorder = r === 0 || r === 6 || c === 0 || c === 6;
          var inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          setMod(r0 + r, c0 + c, inOuter && (inBorder || inCore), true);
        }
      }
    }
    placeFinder(0, 0); placeFinder(0, N - 7); placeFinder(N - 7, 0);
    var al = enc.spec.align;
    for (var i = 0; i < al.length; i++) {
      for (var j = 0; j < al.length; j++) {
        var ar = al[i], ac = al[j];
        if (fixed[ar][ac]) continue;
        for (var dr = -2; dr <= 2; dr++) for (var dc = -2; dc <= 2; dc++) setMod(ar + dr, ac + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1, true);
      }
    }
    for (var i = 8; i < N - 8; i++) {
      if (!fixed[6][i]) setMod(6, i, i % 2 === 0, true);
      if (!fixed[i][6]) setMod(i, 6, i % 2 === 0, true);
    }
    setMod(N - 8, 8, 1, true);
    for (var i = 0; i < 9; i++) { if (!fixed[8][i]) setMod(8, i, 0, true); if (!fixed[i][8]) setMod(i, 8, 0, true); }
    for (var i = 0; i < 8; i++) { if (!fixed[8][N - 1 - i]) setMod(8, N - 1 - i, 0, true); if (!fixed[N - 1 - i][8]) setMod(N - 1 - i, 8, 0, true); }
    if (enc.version >= 7) {
      for (var r = 0; r < 6; r++) for (var c = 0; c < 3; c++) { setMod(r, N - 11 + c, 0, true); setMod(N - 11 + c, r, 0, true); }
    }
    var bitList = [];
    for (var s = 0; s < enc.stream.length; s++) for (var b = 7; b >= 0; b--) bitList.push((enc.stream[s] >> b) & 1);
    var bitIdx = 0, upward = true;
    for (var col = N - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (var step = 0; step < N; step++) {
        var row = upward ? N - 1 - step : step;
        for (var dx = 0; dx < 2; dx++) {
          var c = col - dx;
          if (!fixed[row][c]) {
            var rawBit = bitIdx < bitList.length ? bitList[bitIdx++] : 0;
            grid[row][c] = ((row + c) % 2 === 0) ? (rawBit ^ 1) : rawBit;
          }
        }
      }
      upward = !upward;
    }
    var fmt = 0x77c4;
    var f1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
    var f2 = [[N-1,8],[N-2,8],[N-3,8],[N-4,8],[N-5,8],[N-6,8],[N-7,8],[8,N-8],[8,N-7],[8,N-6],[8,N-5],[8,N-4],[8,N-3],[8,N-2],[8,N-1]];
    for (var i = 0; i < 15; i++) {
      var bit = (fmt >> (14 - i)) & 1;
      grid[f1[i][0]][f1[i][1]] = bit;
      grid[f2[i][0]][f2[i][1]] = bit;
    }
    if (enc.version >= 7) {
      var vBits = 0x07c94;
      for (var i = 0; i < 18; i++) {
        var vb = (vBits >> i) & 1, vr = Math.floor(i / 3), vc = N - 11 + (i % 3);
        grid[vr][vc] = vb; grid[vc][vr] = vb;
      }
    }
    return grid;
  }

  function renderToCanvas(canvas, text) {
    if (!canvas) return;
    var matrix = buildMatrix(text), n = matrix.length, quiet = 3, total = n + quiet * 2;
    var pxSize = canvas.width || 180, scale = Math.max(2, Math.floor(pxSize / total)), actual = total * scale;
    canvas.width = actual; canvas.height = actual;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, actual, actual);
    ctx.fillStyle = '#0A0A0A';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (matrix[r][c] === 1) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
  }
  return { renderToCanvas: renderToCanvas };
})();

function initSilentPWA() {
  try {
    if ('serviceWorker' in navigator && window.location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
    }
  } catch (e) {}
}

function showScreen(screenId) {
  var screens = document.querySelectorAll('.screen');
  for (var i = 0; i < screens.length; i++) screens[i].classList.remove('active');
  var target = document.getElementById(screenId);
  if (target) target.classList.add('active');
}

function scrollAppToTop() {
  try { window.scrollTo(0, 0); } catch (e) {}
  try { document.documentElement.scrollTop = 0; } catch (e) {}
  try { document.body.scrollTop = 0; } catch (e) {}
  try {
    var shell = document.getElementById('app-shell');
    if (shell) shell.scrollTop = 0;
  } catch (e) {}
}


var pendingOrderPhotoDrafts = {}; // key: orderId -> { dataUrl, caption, fileName }

function compressOrderPhotoFile(file, onReady) {
  if (!file) { if (onReady) onReady(null); return; }
  var reader = new FileReader();
  reader.onload = function (ev) {
    var img = new Image();
    img.onload = function () {
      var maxDim = 640;
      var w = img.width || 600;
      var h = img.height || 600;
      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = Math.max(1, Math.round((h * maxDim) / w));
          w = maxDim;
        } else {
          w = Math.max(1, Math.round((w * maxDim) / h));
          h = maxDim;
        }
      }
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      try {
        var outUrl = canvas.toDataURL('image/jpeg', 0.65);
        if (onReady) onReady(outUrl);
      } catch (err) {
        if (onReady) onReady(ev.target.result);
      }
    };
    img.onerror = function () {
      if (onReady) onReady(null);
    };
    img.src = ev.target.result;
  };
  reader.onerror = function () {
    if (onReady) onReady(null);
  };
  reader.readAsDataURL(file);
}

// Dedicated High-Definition Bill Photo Compressor (crisp readable receipt text, 1600px max, 0.88 JPEG)
function compressBillPhotoFile(file, onReady) {
  if (!file) { if (onReady) onReady(null); return; }
  var reader = new FileReader();
  reader.onload = function (ev) {
    var img = new Image();
    img.onload = function () {
      var maxDim = 1600;
      var w = img.width || 1200;
      var h = img.height || 1600;
      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = Math.max(1, Math.round((h * maxDim) / w));
          w = maxDim;
        } else {
          w = Math.max(1, Math.round((w * maxDim) / h));
          h = maxDim;
        }
      }
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);
      try {
        var outUrl = canvas.toDataURL('image/jpeg', 0.88);
        if (outUrl.length > 1250000) {
          outUrl = canvas.toDataURL('image/jpeg', 0.78);
        }
        if (onReady) onReady(outUrl);
      } catch (err) {
        if (onReady) onReady(ev.target.result);
      }
    };
    img.onerror = function () {
      if (onReady) onReady(null);
    };
    img.src = ev.target.result;
  };
  reader.onerror = function () {
    if (onReady) onReady(null);
  };
  reader.readAsDataURL(file);
}

var RESOLVED_PHOTOS_KEY = 'sakura_resolved_photo_ids_v1';
var resolvedPhotoIdsMap = readJSON(RESOLVED_PHOTOS_KEY, {});

function markPhotoIdResolved(photoId) {
  if (!photoId) return;
  resolvedPhotoIdsMap[photoId] = Date.now();
  var keys = Object.keys(resolvedPhotoIdsMap);
  if (keys.length > 500) {
    keys.sort(function (a, b) { return (resolvedPhotoIdsMap[a] || 0) - (resolvedPhotoIdsMap[b] || 0); });
    for (var i = 0; i < keys.length - 500; i++) delete resolvedPhotoIdsMap[keys[i]];
  }
  writeJSON(RESOLVED_PHOTOS_KEY, resolvedPhotoIdsMap);
}

function isPhotoIdResolved(ord, photoId) {
  if (!photoId) return false;
  if (resolvedPhotoIdsMap[photoId]) return true;
  if (ord && Array.isArray(ord.resolvedPhotoIds) && ord.resolvedPhotoIds.indexOf(photoId) !== -1) return true;
  if (ord && Array.isArray(ord.photos) && ord.photos.some(function (ap) { return ap && ap.id === photoId; })) return true;
  return false;
}

function sanitizeOrderPendingPhotos(ord) {
  if (!ord) return;
  if (!Array.isArray(ord.pendingPhotos)) {
    ord.pendingPhotos = [];
    return;
  }
  ord.pendingPhotos = ord.pendingPhotos.filter(function (p) {
    return p && p.id && !isPhotoIdResolved(ord, p.id);
  });
}


function buildCustomerApprovedPhotosHtml(ord) {
  var approvedList = Array.isArray(ord.photos) ? ord.photos : [];
  if (!approvedList.length && Number(ord.photoCount || 0) > 0) {
    fetchOrderPhotosFromCloud(ord.orderId, function (ok) {
      if (ok && document.getElementById('tab-orders') && document.getElementById('tab-orders').classList.contains('active')) {
        if (typeof renderCustomerOrders === 'function') renderCustomerOrders();
      }
    });
    return '<div style="margin-top:8px;font-size:11.5px;color:var(--royal-deep);font-weight:700;">📷 Loading ' + Number(ord.photoCount) + ' verified garment photo(s)...</div>';
  }
  if (!approvedList.length) return '';
  return (
    '<div style="margin-top:8px;padding:8px 10px;background:var(--pearl);border:1px solid var(--border);border-radius:10px;">' +
      '<div style="font-size:11.5px;font-weight:800;color:var(--black);margin-bottom:6px;">📷 Verified Garment Photos (' + approvedList.length + ')</div>' +
      '<div style="display:grid;grid-template-columns:repeat(2, 1fr);gap:8px;">' +
      approvedList.map(function (p) {
        return (
          '<div style="background:var(--white);border:1px solid var(--border);border-radius:8px;padding:5px;">' +
            '<img src="' + esc(p.dataUrl) + '" alt="Garment Photo" style="width:100%;height:105px;object-fit:cover;border-radius:6px;" />' +
            (p.caption ? '<div style="font-size:11px;color:var(--text-secondary);font-weight:700;margin-top:4px;">' + esc(p.caption) + '</div>' : '') +
          '</div>'
        );
      }).join('') +
      '</div>' +
    '</div>'
  );
}


/* =========================================================
   UNIFIED ROLE NOTIFICATIONS, LIVE RIDER GPS & PIECE HANDOVER
   ========================================================= */
var NOTIF_LOG_KEY = 'sakura_notifications_v1';
var RIDER_LIVE_KEY = 'sakura_rider_live_v1';
var liveRiderWatchId = null;
var activeTrackerOrderId = null;

state.notifications = readJSON(NOTIF_LOG_KEY, []);
state.riderLive = readJSON(RIDER_LIVE_KEY, {
  active: false,
  lat: null,
  lng: null,
  speed: null,
  heading: null,
  accuracy: null,
  riderId: 'RDR-01',
  orderId: '',
  arrivedOrderId: '',
  updatedAt: ''
});

var SAKURA_DEVICE_ID_KEY = 'sakura_device_id_v1';
var SAKURA_SEEN_NOTIFS_KEY = 'sakura_seen_notif_ids_v1';
var SAKURA_NOTIF_SEEDED_KEY = 'sakura_notif_boot_seeded_v1';

function getDeviceNotifId() {
  try {
    var id = localStorage.getItem(SAKURA_DEVICE_ID_KEY);
    if (!id) {
      id = 'dev_' + Date.now() + '_' + Math.floor(Math.random() * 1000000);
      localStorage.setItem(SAKURA_DEVICE_ID_KEY, id);
    }
    return id;
  } catch (e) {
    return 'dev_mem';
  }
}

function getSeenNotifMap() {
  var map = readJSON(SAKURA_SEEN_NOTIFS_KEY, {});
  return (map && typeof map === 'object') ? map : {};
}

function isNotifAlreadySeen(notifId) {
  if (!notifId) return true;
  var map = getSeenNotifMap();
  if (map[notifId]) return true;
  try {
    var br = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (br && typeof br.isNotificationSeen === 'function' && br.isNotificationSeen(String(notifId))) {
      map[notifId] = Date.now();
      writeJSON(SAKURA_SEEN_NOTIFS_KEY, map);
      return true;
    }
  } catch (e) {}
  return false;
}

function markNotifSeenEverywhere(notifId) {
  if (!notifId) return;
  var map = getSeenNotifMap();
  map[notifId] = Date.now();
  var keys = Object.keys(map);
  if (keys.length > 250) {
    keys.sort(function (a, b) { return Number(map[a] || 0) - Number(map[b] || 0); });
    for (var i = 0; i < keys.length - 250; i++) delete map[keys[i]];
  }
  writeJSON(SAKURA_SEEN_NOTIFS_KEY, map);
  try {
    var br = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (br && typeof br.markNotificationSeen === 'function') {
      br.markNotificationSeen(String(notifId));
    }
  } catch (e) {}
}

function getCurrentActiveRoleForNotif() {
  var staffScr = document.getElementById('screen-staff');
  if (staffScr && staffScr.classList.contains('active')) {
    return String(state.staffRole || 'admin').toLowerCase();
  }
  if (state.staffRole && (state.staffRole === 'admin' || state.staffRole === 'employee' || state.staffRole === 'rider')) {
    return String(state.staffRole).toLowerCase();
  }
  var custScr = document.getElementById('screen-customer');
  if ((custScr && custScr.classList.contains('active')) || state.activePhone) {
    return 'customer';
  }
  return '';
}

function syncNativeNotificationConfig() {
  try {
    var br = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (!br) return;
    if (typeof br.configureNotificationSync === 'function') {
      var fbUrl = getFirebaseBaseUrl() || '';
      var fbAuth = typeof getFirebaseAuthToken === 'function' ? getFirebaseAuthToken() : '';
      var activeRole = getCurrentActiveRoleForNotif();
      if (activeRole === 'rider' && !(state.riderLive && state.riderLive.active)) {
        activeRole = '';
      }
      var custPhone = activeRole === 'customer' ? normalizeIndianPhone10(state.activePhone || '') : '';
      br.configureNotificationSync(fbUrl, fbAuth, activeRole, custPhone, getDeviceNotifId());
    }
  } catch (e) {}
}

window.__sakuraNotifDismissedThisSession = false;

function isNotificationPermissionGrantedNow() {
  try {
    var br = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (br && typeof br.hasNotificationPermission === 'function') {
      return !!br.hasNotificationPermission();
    }
  } catch (e) {}
  try {
    if (typeof Notification !== 'undefined') return Notification.permission === 'granted';
  } catch (e) {}
  return true;
}

function isNotificationPermissionSupportedHere() {
  try {
    var br = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (br && typeof br.hasNotificationPermission === 'function') return true;
  } catch (e) {}
  return typeof Notification !== 'undefined';
}

function getNotifGateCopyForCurrentRole() {
  var activeRole = getCurrentActiveRoleForNotif();
  var isStaffHindi = (activeRole === 'rider' && getPersonalPortalLang('rider') !== 'en') ||
                     (activeRole === 'employee' && getPersonalPortalLang('employee') !== 'en');
  if (isStaffHindi) {
    return {
      title: 'नोटिफिकेशन चालू करें',
      desc: 'नए ऑर्डर, पिकअप और हैंडओवर के तुरंत अलर्ट पाने के लिए नोटिफिकेशन की अनुमति दें।',
      allow: 'नोटिफिकेशन चालू करें',
      settings: 'सेटिंग्स खोलें',
      later: 'अभी नहीं',
      blockedMsg: 'नोटिफिकेशन बंद हैं। कृपया सेटिंग्स में जाकर नोटिफिकेशन चालू करें।',
      grantedToast: 'नोटिफिकेशन चालू हो गए!'
    };
  }
  return {
    title: 'Enable Notifications',
    desc: 'Turn on notifications to receive instant order, pickup, and doorstep delivery alerts.',
    allow: 'Allow Notifications',
    settings: 'Open Notification Settings',
    later: 'Not Now',
    blockedMsg: 'Notifications are currently blocked. Please enable them in your device or browser settings.',
    grantedToast: 'Notifications enabled!'
  };
}

function openNativeAppSettings(kind) {
  var k = String(kind || 'app').toLowerCase();
  try {
    var br = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (br) {
      if (k === 'notification' && typeof br.openNotificationSettings === 'function') {
        br.openNotificationSettings();
        return true;
      }
      if (k === 'location' && typeof br.openLocationSettings === 'function') {
        br.openLocationSettings();
        return true;
      }
      if (typeof br.openAppSettings === 'function') {
        br.openAppSettings();
        return true;
      }
      if (typeof br.openNotificationSettings === 'function') {
        br.openNotificationSettings();
        return true;
      }
    }
  } catch (e) {}
  return false;
}

function openPwaTwoStepNotificationCard(isBlocked) {
  var modal = document.getElementById('modal-enable-notifications');
  if (!modal) return;
  var copy = getNotifGateCopyForCurrentRole();
  var titleEl = document.getElementById('notif-gate-title');
  var descEl = document.getElementById('notif-gate-desc');
  var statusEl = document.getElementById('notif-gate-status');
  var allowBtn = document.getElementById('enable-notif-allow-btn');
  var settingsBtn = document.getElementById('enable-notif-settings-btn');
  var laterBtn = document.getElementById('enable-notif-later-btn');

  if (titleEl) titleEl.textContent = copy.title;
  if (descEl) descEl.textContent = copy.desc;
  if (settingsBtn) settingsBtn.style.display = 'none'; // Never show dead Settings button in PWA!

  if (isBlocked) {
    var isIos = (typeof isIosDeviceUser === 'function') ? isIosDeviceUser() : /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    var guideTxt = isIos
      ? 'Notifications are blocked. Open iPhone Settings -> Notifications -> Sakura Dry Cleaners -> Allow Notifications.'
      : 'Notifications are blocked. Open Browser Site Settings -> Notifications -> Allow for Sakura.';
    if (statusEl) {
      statusEl.textContent = guideTxt;
      statusEl.style.display = 'block';
    }
    if (allowBtn) allowBtn.style.display = 'none';
    if (laterBtn) laterBtn.textContent = 'OK';
  } else {
    if (statusEl) {
      statusEl.textContent = '';
      statusEl.style.display = 'none';
    }
    if (allowBtn) {
      allowBtn.textContent = copy.allow;
      allowBtn.style.display = 'block';
    }
    if (laterBtn) laterBtn.textContent = copy.later;
  }
  modal.classList.add('open');
}

// Android APK -> Direct Native OS Dialog / Settings (NO 2-step modal!)
// Web / PWA / iOS Safari -> 2-Step Safe Pre-Prompt Card (prevents accidental permanent Block!)
function checkAndPromptNotificationPermission(forceShow) {
  syncNativeNotificationConfig();
  var modal = document.getElementById('modal-enable-notifications');

  // Clear legacy persisted dismiss flag so prompt keeps working on every app open / login until granted
  try { localStorage.removeItem(KEYS.NOTIF_GATE_DISMISSED); } catch (e) {}

  if (!isNotificationPermissionSupportedHere() || isNotificationPermissionGrantedNow()) {
    if (modal) modal.classList.remove('open');
    return;
  }
  var termsScr = document.getElementById('screen-terms');
  if (termsScr && termsScr.classList.contains('active')) return;

  // 1. Native Android APK -> NEVER show 2-step modal; call direct OS System Dialog / Notification Settings!
  var br = null;
  try { br = window.SakuraAndroid || window.Android || window.AndroidInterface; } catch (e) {}
  var isNativeApk = (typeof isRunningAsNativeApk === 'function' && isRunningAsNativeApk()) ||
    !!(br && (typeof br.requestNotificationPermissionPrompt === 'function' || typeof br.ensureNotificationPermission === 'function'));

  if (isNativeApk) {
    if (modal) modal.classList.remove('open');
    var nowTs = Date.now();
    if (!forceShow && window.__sakuraLastNotifPromptAt && (nowTs - window.__sakuraLastNotifPromptAt) < 2500) {
      return;
    }
    window.__sakuraLastNotifPromptAt = nowTs;
    try {
      if (br && typeof br.requestNotificationPermissionPrompt === 'function') {
        br.requestNotificationPermissionPrompt();
        return;
      }
      if (br && typeof br.ensureNotificationPermission === 'function') {
        br.ensureNotificationPermission();
        return;
      }
    } catch (e) {}
    return;
  }

  // 2. Web / PWA / iOS Safari ONLY -> 2-Step Soft Pre-Prompt Card!
  if (typeof Notification === 'undefined') return;
  if (!forceShow && window.__sakuraPwaNotifLaterSession) return;
  if (modal && modal.classList.contains('open')) return;

  if (Notification.permission === 'denied') {
    // Only remind blocked users on explicit login/forceShow so browsing stays smooth
    if (forceShow) openPwaTwoStepNotificationCard(true);
    return;
  }
  if (Notification.permission === 'default') {
    openPwaTwoStepNotificationCard(false);
  }
}

// Step 2: Trigger real native browser/iOS Notification.requestPermission() ONLY when user taps "Allow Notifications"
function triggerAllowNotificationsAction() {
  var modal = document.getElementById('modal-enable-notifications');
  var br = null;
  try { br = window.SakuraAndroid || window.Android || window.AndroidInterface; } catch (e) {}
  if (br && typeof br.requestNotificationPermissionPrompt === 'function') {
    if (modal) modal.classList.remove('open');
    window.__sakuraLastNotifPromptAt = 0;
    br.requestNotificationPermissionPrompt();
    return;
  }

  if (typeof Notification === 'undefined') {
    if (modal) modal.classList.remove('open');
    return;
  }
  if (Notification.permission === 'granted') {
    if (modal) modal.classList.remove('open');
    showToast(getNotifGateCopyForCurrentRole().grantedToast);
    return;
  }
  if (Notification.permission === 'denied') {
    openPwaTwoStepNotificationCard(true);
    return;
  }

  // Synchronous call inside click handler (required by iOS Safari 16.4+ PWA!)
  try {
    var handlePermResult = function (perm) {
      if (perm === 'granted') {
        if (modal) modal.classList.remove('open');
        window.__sakuraPwaNotifLaterSession = false;
        showToast(getNotifGateCopyForCurrentRole().grantedToast);
      } else if (perm === 'denied') {
        openPwaTwoStepNotificationCard(true);
      } else {
        if (modal) modal.classList.remove('open');
        window.__sakuraPwaNotifLaterSession = true;
      }
    };
    var reqRes = Notification.requestPermission(handlePermResult);
    if (reqRes && typeof reqRes.then === 'function') {
      reqRes.then(handlePermResult).catch(function () {
        if (modal) modal.classList.remove('open');
      });
    }
  } catch (e) {
    if (modal) modal.classList.remove('open');
  }
}

window.__sakuraOnNotifPermChanged = function (granted, permanentlyDenied) {
  try {
    var modal = document.getElementById('modal-enable-notifications');
    if (modal) modal.classList.remove('open');
    if (granted) {
      showToast('Notifications enabled!');
    } else if (permanentlyDenied) {
      var nowS = Date.now();
      if (!window.__sakuraLastNotifSettingsAt || (nowS - window.__sakuraLastNotifSettingsAt) > 3000) {
        window.__sakuraLastNotifSettingsAt = nowS;
        openNativeAppSettings('notification');
      }
    }
  } catch (e) {}
};

function requestNotificationPermissionSilent() {
  syncNativeNotificationConfig();
  checkAndPromptNotificationPermission(false);
}

function normalizeNotifEventKey(nObj) {
  if (!nObj) return '';
  var ev = String(nObj.eventType || '').trim().toLowerCase();
  if (ev) return ev;
  // Infer eventType even if a legacy caller omitted it (zero duplicate spam!)
  var t = String(nObj.title || '').toLowerCase();
  var b = String(nObj.body || '').toLowerCase();
  var comb = t + ' ' + b;
  if (/order confirmed|upholstery booking confirmed|order booked|order placed/.test(comb)) return 'order_placed';
  if (/rider assigned|rider appointed|rider is on the way|on the way for pickup/.test(comb)) return 'rider_appointed';
  if (/delivered/.test(comb)) return 'delivered';
  if (/ready for delivery/.test(comb)) return 'ready_delivery';
  if (/bill updated|official.*bill/.test(comb)) return 'bill_updated';
  if (/cancel/.test(comb)) return 'order_cancelled';
  return t.replace(/[^a-z0-9]+/g, '_').slice(0, 32);
}

function buildNotifEventDedupeKey(nObj) {
  if (!nObj) return '';
  var role = String(nObj.targetRole || '').toLowerCase();
  var oid = String(nObj.orderId || '').trim();
  var ev = normalizeNotifEventKey(nObj);
  if (!ev) return '';
  return role + '|' + (oid || '__global__') + '|' + ev;
}

// Permanent 30-day single-event lock per (role | orderId | eventType) — ZERO repeat spam!
var NOTIF_DEDUPE_TTL_MS = 30 * 24 * 3600000;

function isNotifEventRecentlyFired(nObj) {
  var key = buildNotifEventDedupeKey(nObj);
  if (!key) return false;
  var map = readJSON(KEYS.NOTIF_EVENT_DEDUPE, {});
  var ts = Number(map[key] || 0);
  return ts > 0 && (Date.now() - ts) < NOTIF_DEDUPE_TTL_MS;
}

function markNotifEventFired(nObj) {
  var key = buildNotifEventDedupeKey(nObj);
  if (!key) return;
  var map = readJSON(KEYS.NOTIF_EVENT_DEDUPE, {});
  var now = Date.now();
  map[key] = now;
  var ks = Object.keys(map);
  if (ks.length > 400) {
    for (var i = 0; i < ks.length; i++) {
      if ((now - Number(map[ks[i]] || 0)) > NOTIF_DEDUPE_TTL_MS) delete map[ks[i]];
    }
  }
  writeJSON(KEYS.NOTIF_EVENT_DEDUPE, map);
}

function normalizeCustomerNotifUsEnglish(nObj) {
  if (!nObj || String(nObj.targetRole || '').toLowerCase() !== 'customer') return nObj;
  var ev = normalizeNotifEventKey(nObj);
  var copy = Object.assign({}, nObj, { eventType: ev });
  if (ev === 'rider_appointed') {
    copy.title = 'Rider Assigned';
    copy.body = 'Your Sakura rider has been assigned and is on the way.';
    copy.forceWhenVisible = true;
  } else if (ev === 'order_placed') {
    if (!/upholstery/i.test(String(copy.title || ''))) {
      copy.title = 'Order Confirmed';
      copy.body = 'Your pickup order (' + (copy.orderId || '') + ') has been scheduled.';
    }
    copy.forceWhenVisible = true;
  } else if (ev === 'delivered') {
    copy.title = 'Order Delivered';
    copy.body = 'Your order ' + (copy.orderId ? ('(' + copy.orderId + ') ') : '') + 'has been delivered. Tap to rate your experience.';
  } else if (ev === 'order_cancelled') {
    copy.title = 'Order Canceled';
    copy.body = 'Your order ' + (copy.orderId ? ('(' + copy.orderId + ') ') : '') + 'has been canceled.';
  }
  return copy;
}

function shouldCurrentDeviceReceiveNotif(nObj) {
  if (!nObj || !nObj.targetRole) return false;
  var activeRole = getCurrentActiveRoleForNotif();
  if (!activeRole) return false;
  var tRole = String(nObj.targetRole || '').toLowerCase();
  if (tRole !== activeRole && tRole !== 'all') return false;
  var evType = String(nObj.eventType || '');

  if (activeRole === 'rider') {
    if (!(state.riderLive && state.riderLive.active)) return false;
    if (evType && evType !== 'new_pickup' && evType !== 'emp_done') return false;
  }
  if (activeRole === 'employee') {
    var myVId = String(state.staffMemberId || '').trim();
    var targetVId = String(nObj.employeeId || '').trim();
    if (myVId && targetVId && targetVId.toUpperCase() !== myVId.toUpperCase()) return false;
  }
  if (activeRole === 'customer') {
    var myPhone = normalizeIndianPhone10(state.activePhone || '');
    var targetPh = normalizeIndianPhone10(nObj.targetPhone || '');
    if (!myPhone || !targetPh || myPhone !== targetPh) return false;
    if (evType === 'feedback_request') return false;
  }
  return true;
}

function fireSingleBeepDeviceNotification(nObj) {
  if (!nObj || !nObj.id) return;
  nObj = normalizeCustomerNotifUsEnglish(nObj);
  if (isNotifAlreadySeen(nObj.id)) return;
  markNotifSeenEverywhere(nObj.id);
  if (isNotifEventRecentlyFired(nObj)) return;
  markNotifEventFired(nObj);

  // Foreground Suppression: when app is ALREADY open on screen, never spam noisy system pop-up alerts!
  var isAppVisibleOnScreen = false;
  try { isAppVisibleOnScreen = (document.visibilityState === 'visible'); } catch (e) {}
  if (isAppVisibleOnScreen && !nObj.forceWhenVisible) {
    return;
  }

  // 1. Native Android APK Notification (Single Beep + Heads-up + Tap-to-Open)
  try {
    var br = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (br && typeof br.showNativeNotification === 'function') {
      br.showNativeNotification(
        String(nObj.title || 'Sakura Dry Cleaners'),
        String(nObj.body || ''),
        String(nObj.id),
        String(nObj.targetRole || ''),
        String(nObj.orderId || '')
      );
      return;
    }
  } catch (e) {}

  // 2. PWA / Browser System Notification (Single Beep + Tap-to-Open via Service Worker)
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      var swOpts = {
        body: String(nObj.body || ''),
        icon: window.SAKURA_ACTIVE_LOGO || './icon-192.png',
        badge: './icon-192.png',
        tag: String(nObj.id),
        renotify: false,
        silent: false,
        data: {
          targetRole: String(nObj.targetRole || ''),
          orderId: String(nObj.orderId || '')
        }
      };
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then(function (reg) {
          if (reg && reg.showNotification) {
            reg.showNotification(String(nObj.title || 'Sakura Dry Cleaners'), swOpts);
          }
        }).catch(function () {});
      } else {
        var n = new Notification(String(nObj.title || 'Sakura Dry Cleaners'), { body: swOpts.body, icon: swOpts.icon, tag: swOpts.tag });
        n.onclick = function () {
          try { window.focus(); } catch (er) {}
          handleSakuraNotificationTap(nObj.targetRole, nObj.orderId);
        };
      }
    }
  } catch (e) {}
}

function handleSakuraNotificationTap(targetRole, orderId) {
  var role = String(targetRole || '').toLowerCase();
  var oid = String(orderId || '').trim();
  var activeRole = getCurrentActiveRoleForNotif();

  if (role === 'customer' && activeRole === 'customer') {
    showScreen('screen-customer');
    switchCustomerTab('orders');
    renderCustomerOrders();
    if (typeof checkAndShowPendingFeedbackModal === 'function') {
      setTimeout(function () { checkAndShowPendingFeedbackModal(oid, true); }, 280);
    }
    return;
  }

  if ((role === 'rider' || role === 'admin' || role === 'employee') && activeRole === role && typeof ensureStaffModuleLoaded === 'function') {
    ensureStaffModuleLoaded(role, function () {
      if (typeof closeStaffAccountView === 'function') closeStaffAccountView();
      if (role === 'rider') {
        state.riderPage = 'queue';
        if (typeof renderRiderPortal === 'function') renderRiderPortal();
        if (oid && oid !== '__RIDER_DUTY__' && typeof openRiderFlowModal === 'function') {
          var hasOrd = state.orders.some(function (o) { return o && o.orderId === oid; });
          if (hasOrd) {
            openRiderFlowModal(oid);
          } else {
            pullAllFromCloud(false, function () {
              if (typeof renderRiderPortal === 'function') renderRiderPortal();
              if (state.orders.some(function (o) { return o && o.orderId === oid; })) {
                openRiderFlowModal(oid);
              }
            });
          }
        }
      } else if (role === 'admin') {
        if (oid === '__RIDER_DUTY__') {
          state.adminPage = 'rider';
        } else if (oid && oid.indexOf('__FB__') === 0) {
          state.adminPage = 'ratings';
        } else {
          state.adminPage = 'controls';
          state.adminTab = 'orders';
          if (oid && typeof openAdminOrderFullPage === 'function') {
            openAdminOrderFullPage(oid);
            return;
          }
        }
        if (typeof renderAdminPortal === 'function') renderAdminPortal();
      } else if (role === 'employee') {
        state.empQueueFilter = 'pending';
        if (typeof renderEmployeePortal === 'function') renderEmployeePortal();
      }
    });
  }
}

window.__sakuraOnNotificationTap = function (targetRole, orderId) {
  try { handleSakuraNotificationTap(targetRole, orderId); } catch (e) {}
};

function consumePendingAndroidNotifTap() {
  try {
    var br = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (br && typeof br.consumePendingNotificationTap === 'function') {
      var raw = String(br.consumePendingNotificationTap() || '').trim();
      if (raw && raw.indexOf('|') !== -1) {
        var parts = raw.split('|');
        handleSakuraNotificationTap(parts[0], parts.slice(1).join('|'));
      }
    }
  } catch (e) {}
}

function processIncomingCloudNotifications(notifMap) {
  if (!notifMap || typeof notifMap !== 'object') return;
  var nowMs = Date.now();
  var isSeeded = false;
  try { isSeeded = localStorage.getItem(SAKURA_NOTIF_SEEDED_KEY) === 'true'; } catch (e) {}

  var arr = [];
  var keys = Object.keys(notifMap);
  for (var i = 0; i < keys.length; i++) {
    var item = notifMap[keys[i]];
    if (item && item.id) arr.push(item);
  }
  arr.sort(function (a, b) {
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });

  var byId = {};
  for (var j = 0; j < arr.length; j++) byId[arr[j].id] = arr[j];
  for (var k = 0; k < (state.notifications || []).length; k++) {
    var loc = state.notifications[k];
    if (loc && loc.id && !byId[loc.id]) byId[loc.id] = loc;
  }
  state.notifications = Object.keys(byId).map(function (id) { return byId[id]; }).sort(function (a, b) {
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  }).slice(0, 120);
  writeJSON(NOTIF_LOG_KEY, state.notifications);

  var myDev = getDeviceNotifId();
  for (var m = arr.length - 1; m >= 0; m--) {
    var n = arr[m];
    if (!n || !n.id) continue;
    var ageMs = nowMs - (Date.parse(n.createdAt || '') || 0);
    if (!isSeeded && ageMs > 120000) {
      markNotifSeenEverywhere(n.id);
      continue;
    }
    if (ageMs > 20 * 60 * 1000) {
      markNotifSeenEverywhere(n.id);
      continue;
    }
    if (isNotifAlreadySeen(n.id)) continue;
    if (n.senderDeviceId && n.senderDeviceId === myDev) {
      markNotifSeenEverywhere(n.id);
      continue;
    }
    if (shouldCurrentDeviceReceiveNotif(n)) {
      fireSingleBeepDeviceNotification(n);
    }
  }

  if (!isSeeded) {
    try { localStorage.setItem(SAKURA_NOTIF_SEEDED_KEY, 'true'); } catch (e) {}
  }
  if (typeof syncAdminBottomNavUI === 'function') syncAdminBottomNavUI();
  if (state.staffRole === 'admin' && state.adminPage === 'notifications' && !window.staffAccountOpen && typeof renderAdminPortal === 'function') {
    renderAdminPortal();
  }
}

function showRoleNotification(targetRole, title, body, opts) {
  opts = opts || {};
  var tRole = String(targetRole || 'customer').toLowerCase();
  var targetPhone = opts.targetPhone ? normalizeIndianPhone10(opts.targetPhone) : '';
  if (tRole === 'customer' && !targetPhone && opts.orderId) {
    var foundOrd = (state.orders || []).find(function (o) { return o && o.orderId === opts.orderId; });
    if (foundOrd && foundOrd.customerPhone) targetPhone = normalizeIndianPhone10(foundOrd.customerPhone);
  }
  var nObj = {
    id: 'ntf_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
    targetRole: tRole,
    targetPhone: targetPhone,
    title: String(title || 'Sakura Update'),
    body: String(body || ''),
    orderId: opts.orderId || '',
    employeeId: opts.employeeId || '',
    eventType: opts.eventType || '',
    senderDeviceId: getDeviceNotifId(),
    createdAt: new Date().toISOString(),
    acked: false
  };
  state.notifications.unshift(nObj);
  state.notifications = state.notifications.slice(0, 120);
  writeJSON(NOTIF_LOG_KEY, state.notifications);
  fbRequest('PUT', 'notifications/' + encodeURIComponent(nObj.id), nObj);

  if (opts.fireLocally && shouldCurrentDeviceReceiveNotif(nObj)) {
    fireSingleBeepDeviceNotification(nObj);
  } else {
    markNotifSeenEverywhere(nObj.id);
  }
}

function ackNotificationById(notifId) {
  for (var i = 0; i < state.notifications.length; i++) {
    if (state.notifications[i].id === notifId) {
      state.notifications[i].acked = true;
      state.notifications[i].ackedAt = new Date().toISOString();
    }
  }
  writeJSON(NOTIF_LOG_KEY, state.notifications);
  var box = document.getElementById('sakura-notif-toast');
  if (box) box.classList.remove('show');
}

function buildRoleNotificationsPanelHtml(roleName) {
  var rLower = String(roleName || 'customer').toLowerCase();
  var list = (state.notifications || []).filter(function (n) {
    return n.targetRole === rLower || n.targetRole === 'all';
  }).slice(0, 8);
  if (!list.length) return '';
  return (
    '<div class="card card-royal" style="margin-bottom:12px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">' +
        '<div style="font-size:14px;font-weight:800;">🔔 Notifications (' + esc(roleName.toUpperCase()) + ')</div>' +
        '<span class="royal-badge">' + list.length + ' updates</span>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:8px;">' +
      list.map(function (n) {
        var tm = '';
        try { tm = new Date(n.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }); } catch (e) {}
        return (
          '<div style="padding:9px 11px;border-radius:10px;border:1px solid ' + (n.acked ? 'var(--border)' : 'var(--royal-border)') + ';background:' + (n.acked ? 'var(--pearl)' : 'var(--royal-soft)') + ';display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="font-size:12.5px;font-weight:800;">' + esc(n.title) + (tm ? ' <span style="font-size:10.5px;color:var(--muted);font-weight:600;">• ' + esc(tm) + '</span>' : '') + '</div>' +
              '<div style="font-size:12px;color:var(--text-secondary);">' + esc(n.body) + '</div>' +
            '</div>' +
            (!n.acked
              ? '<button type="button" class="btn btn-royal btn-sm" style="padding:5px 10px;font-size:11.5px;white-space:nowrap;" data-ack-notif-id="' + esc(n.id) + '">OK</button>'
              : '<span style="font-size:11px;color:var(--muted);font-weight:700;">✓ OK</span>') +
          '</div>'
        );
      }).join('') +
      '</div>' +
    '</div>'
  );
}


function isInstalledApkOrStandaloneApp() {
  try {
    var bridge = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (bridge) return true;
    var ua = String(navigator.userAgent || '');
    if (/SakuraAndroidApp|\bwv\b/i.test(ua) && /Android/i.test(ua)) return true;
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    if (navigator.standalone === true) return true;
  } catch (e) {}
  return false;
}

var LOC_PERM_GRANTED_KEY = 'sakura_loc_perm_granted_v1';

function tryNetworkApproxLocation(onNetOk, onNetFail) {
  try {
    fetch('https://ipwho.is/', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.success !== false && d.latitude != null && d.longitude != null) {
          onNetOk({
            lat: Number(Number(d.latitude).toFixed(7)),
            lng: Number(Number(d.longitude).toFixed(7)),
            accuracy: 1500,
            source: 'network'
          });
        } else if (onNetFail) {
          onNetFail();
        }
      })
      .catch(function () { if (onNetFail) onNetFail(); });
  } catch (e) {
    if (onNetFail) onNetFail();
  }
}

/* Smart GPS helper for Web, PWA, and Android APK WebView */
function acquireDeviceGpsOnce(onSuccess, onFail, opts) {
  opts = opts || {};
  var settled = false;
  function finishOk(fix) {
    if (settled) return;
    settled = true;
    try { localStorage.setItem(LOC_PERM_GRANTED_KEY, 'true'); } catch (e) {}
    if (fix && fix.lat != null && fix.lng != null && fix.source !== 'network' && (fix.accuracy == null || Number(fix.accuracy) <= 450)) {
      window.__sakuraLastGpsFix = Object.assign({}, fix, { ts: Date.now() });
    }
    onSuccess(fix);
  }
  function finishErr(err) {
    if (settled) return;
    settled = true;
    if (onFail) onFail(err);
  }

  // 1. Native Android APK Bridge (Blinkit-style GPS Auto-ON Popup + FusedLocation)
  try {
    var bridge = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (bridge && typeof bridge.ensureGpsAndFetch === 'function' && opts.userInitiated) {
      var nativeTimer = setTimeout(function () {
        if (!settled) startWebGeolocationFallback();
      }, 15000);
      window.__sakuraNativeGpsCallback = function (ok, lat, lng, errMsg, acc) {
        clearTimeout(nativeTimer);
        window.__sakuraNativeGpsCallback = null;
        if (ok && lat != null && lng != null && !isNaN(Number(lat)) && !isNaN(Number(lng))) {
          finishOk({
            lat: Number(Number(lat).toFixed(7)),
            lng: Number(Number(lng).toFixed(7)),
            accuracy: (acc != null && !isNaN(Number(acc))) ? Number(acc) : 15,
            source: 'android_native_gps'
          });
        } else if (ok && !opts.strictGpsOnly) {
          startWebGeolocationFallback();
        } else {
          finishErr({ code: 1, message: errMsg || 'GPS turned off or permission denied.' });
        }
      };
      bridge.ensureGpsAndFetch();
      return;
    }
    if (!opts.strictGpsOnly && bridge && typeof bridge.getLastKnownLocation === 'function') {
      var raw = bridge.getLastKnownLocation();
      var parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (parsed && parsed.lat != null && parsed.lng != null) {
        finishOk({
          lat: Number(Number(parsed.lat).toFixed(7)),
          lng: Number(Number(parsed.lng).toFixed(7)),
          accuracy: parsed.accuracy || 20,
          source: 'android_bridge'
        });
        return;
      }
    }
  } catch (e) {}

  function startWebGeolocationFallback() {

  if (!navigator.geolocation) {
    if (!opts.strictGpsOnly && opts.allowNetworkFallback) {
      tryNetworkApproxLocation(finishOk, function () {
        finishErr({ code: 2, message: 'Geolocation not supported on this device.' });
      });
    } else {
      finishErr({ code: 2, message: 'Accurate GPS is not available on this device.' });
    }
    return;
  }

  if (opts.strictGpsOnly) {
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        finishOk({
          lat: Number(pos.coords.latitude.toFixed(7)),
          lng: Number(pos.coords.longitude.toFixed(7)),
          accuracy: pos.coords.accuracy || null,
          speed: pos.coords.speed || null,
          heading: pos.coords.heading || null,
          source: 'gps_high'
        });
      },
      function (err1) {
        if (err1 && err1.code === 1) {
          finishErr({ code: 1, message: 'Location permission denied. Please allow Location access.' });
          return;
        }
        navigator.geolocation.getCurrentPosition(
          function (pos2) {
            finishOk({
              lat: Number(pos2.coords.latitude.toFixed(7)),
              lng: Number(pos2.coords.longitude.toFixed(7)),
              accuracy: pos2.coords.accuracy || null,
              speed: pos2.coords.speed || null,
              heading: pos2.coords.heading || null,
              source: 'gps_high_retry'
            });
          },
          function (err2) {
            finishErr(err2 || err1 || { code: 2, message: 'Accurate GPS signal unavailable. Please turn ON Location/GPS.' });
          },
          { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 }
        );
      },
      { enableHighAccuracy: true, timeout: 14000, maximumAge: 0 }
    );
    return;
  }

  navigator.geolocation.getCurrentPosition(
    function (pos) {
      finishOk({
        lat: Number(pos.coords.latitude.toFixed(7)),
        lng: Number(pos.coords.longitude.toFixed(7)),
        accuracy: pos.coords.accuracy || null,
        speed: pos.coords.speed || null,
        heading: pos.coords.heading || null,
        source: 'gps_high'
      });
    },
    function (err1) {
      navigator.geolocation.getCurrentPosition(
        function (pos2) {
          finishOk({
            lat: Number(pos2.coords.latitude.toFixed(7)),
            lng: Number(pos2.coords.longitude.toFixed(7)),
            accuracy: pos2.coords.accuracy || null,
            speed: pos2.coords.speed || null,
            heading: pos2.coords.heading || null,
            source: 'gps_low'
          });
        },
        function (err2) {
          var finalErr = err2 || err1 || { code: 2, message: 'GPS unavailable' };
          if (opts.allowNetworkFallback && finalErr.code !== 1) {
            tryNetworkApproxLocation(finishOk, function () { finishErr(finalErr); });
          } else {
            finishErr(finalErr);
          }
        },
        { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 }
      );
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
  );
  }
  startWebGeolocationFallback();
}

function handleMandatoryLocationRequest() {
  var stEl = document.getElementById('mandatory-loc-status');
  var retryBtn = document.getElementById('mandatory-loc-retry-btn');
  if (stEl) { stEl.style.display = 'block'; stEl.textContent = 'Connecting GPS...'; }
  acquireDeviceGpsOnce(
    function (fix) {
      dismissMandatoryLocationModal();
      if (document.getElementById('screen-login').classList.contains('active')) {
        var inst = mapInstances['login-map-box'];
        if (inst && inst.setPin) inst.setPin(fix.lat, fix.lng, true);
        else updateLoginPinBanner(fix.lat, fix.lng);
      }
      showToast('GPS connected & map pinned to your location!');
    },
    function (err) {
      if (retryBtn) retryBtn.style.display = 'block';
      if (stEl) {
        stEl.className = 'pin-status-pill';
        stEl.style.borderColor = 'var(--red)';
        stEl.style.color = 'var(--red)';
        stEl.textContent = (err && err.code === 1)
          ? '⚠️ Location permission required! Please turn ON Location/GPS and tap "Allow Location Now".'
          : '⚠️ GPS still turning ON — tap "I Enabled Location in Settings — Retry" or tap on the map.';
      }
      showToast('Please enable Location/GPS to continue.');
    },
    { allowNetworkFallback: false, userInitiated: true }
  );
}

document.getElementById('mandatory-loc-allow-btn').addEventListener('click', handleMandatoryLocationRequest);
document.getElementById('mandatory-loc-retry-btn').addEventListener('click', handleMandatoryLocationRequest);
document.getElementById('enable-notif-allow-btn').addEventListener('click', triggerAllowNotificationsAction);
document.getElementById('enable-notif-settings-btn').addEventListener('click', function () {
  try {
    var br = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (br && typeof br.openNotificationSettings === 'function') { br.openNotificationSettings(); return; }
  } catch (e) {}
  var stEl = document.getElementById('notif-gate-status');
  if (stEl) { stEl.textContent = getNotifGateCopyForCurrentRole().blockedMsg; stEl.style.display = 'block'; }
});
document.getElementById('enable-notif-later-btn').addEventListener('click', function () {
  window.__sakuraNotifDismissedThisSession = true;
  window.__sakuraPwaNotifLaterSession = true;
  var m = document.getElementById('modal-enable-notifications');
  if (m) m.classList.remove('open');
});

var MANDATORY_MODAL_SKIPPED_KEY = 'sakura_mandatory_modal_bypass_v1';

function dismissMandatoryLocationModal() {
  var modal = document.getElementById('modal-mandatory-location');
  if (modal) modal.classList.remove('open');
  try { localStorage.setItem(MANDATORY_MODAL_SKIPPED_KEY, 'true'); } catch (e) {}
  setTimeout(function () { checkAndPromptNotificationPermission(false); }, 450);
}

var ONE_TIME_LOC_DONE_KEY = 'sakura_one_time_loc_prompt_done_v1';

function ensureMandatoryLocationPermission(roleContext, onGranted) {
  // Always hide legacy in-app location modal — use direct native OS / browser dialogs!
  var modal = document.getElementById('modal-mandatory-location');
  if (modal) modal.classList.remove('open');

  function applyFixToLoginMap(fix) {
    if (!fix || fix.lat == null || fix.lng == null) return;
    var loginScr = document.getElementById('screen-login');
    if (loginScr && loginScr.classList.contains('active')) {
      var inst = mapInstances['login-map-box'];
      if (inst && inst.setPin) inst.setPin(fix.lat, fix.lng, true);
      else updateLoginPinBanner(fix.lat, fix.lng);
    }
  }

  // Trigger native Android OS location dialog directly if running in APK
  try {
    var br = window.SakuraAndroid || window.Android || window.AndroidInterface;
    if (br && typeof br.requestLocationPermissionNative === 'function') {
      if (!window.__sakuraNativeLocAskedThisSession) {
        window.__sakuraNativeLocAskedThisSession = true;
        br.requestLocationPermissionNative();
      }
    }
  } catch (e) {}

  acquireDeviceGpsOnce(
    function (fix) {
      applyFixToLoginMap(fix);
      setTimeout(function () { checkAndPromptNotificationPermission(false); }, 550);
      if (onGranted) onGranted(fix);
    },
    function (err) {
      if (err && err.code === 1 && !window.__sakuraLocSettingsOpenedOnce) {
        window.__sakuraLocSettingsOpenedOnce = true;
        if (!openNativeAppSettings('location')) {
          showToast('Location permission is blocked. Please allow Location in your phone settings.');
        }
      }
      setTimeout(function () { checkAndPromptNotificationPermission(false); }, 650);
      if (onGranted) onGranted(null);
    },
    { allowNetworkFallback: false, userInitiated: true }
  );
}

function publishRiderLiveCoords(lat, lng, extra) {
  extra = extra || {};
  var payload = {
    active: true,
    lat: Number(Number(lat).toFixed(7)),
    lng: Number(Number(lng).toFixed(7)),
    accuracy: extra.accuracy != null ? Number(extra.accuracy) : null,
    speed: extra.speed != null ? Number(extra.speed) : null,
    heading: extra.heading != null ? Number(extra.heading) : null,
    riderId: extra.riderId || state.riderLive.riderId || 'RDR-01',
    orderId: extra.orderId || state.riderLive.orderId || '',
    arrivedOrderId: extra.arrivedOrderId != null ? extra.arrivedOrderId : (state.riderLive.arrivedOrderId || ''),
    updatedAt: new Date().toISOString()
  };
  state.riderLive = payload;
  writeJSON(RIDER_LIVE_KEY, payload);
  fbRequest('PUT', 'riderLive', payload);
  updateFloatingRiderTrackerBar();
  if (document.getElementById('modal-live-rider') && document.getElementById('modal-live-rider').classList.contains('open')) {
    updateLiveRiderModalMap(activeTrackerOrderId);
  }
  if (typeof window.__sakuraOnRiderGpsTick === 'function') {
    try { window.__sakuraOnRiderGpsTick(payload); } catch (e) {}
  }
}

var lastRiderGpsPushMs = 0;

function startContinuousRiderLiveLocation(orderId, riderId) {
  if (!navigator.geolocation) {
    showToast('GPS not supported on this device.');
    return;
  }
  if (liveRiderWatchId != null) {
    try { navigator.geolocation.clearWatch(liveRiderWatchId); } catch (e) {}
    liveRiderWatchId = null;
  }
  var rId = riderId || (state.riderLive && state.riderLive.riderId) || 'RDR-01';
  var oId = orderId || (state.riderLive && state.riderLive.orderId) || '';
  var intervalMs = getRiderGpsIntervalMs();

  acquireDeviceGpsOnce(function (fix) {
    if (fix && fix.source !== 'network') {
      lastRiderGpsPushMs = Date.now();
      publishRiderLiveCoords(fix.lat, fix.lng, { riderId: rId, orderId: oId, accuracy: fix.accuracy, speed: fix.speed });
    }
  }, function () {}, { allowNetworkFallback: false });

  try {
    liveRiderWatchId = navigator.geolocation.watchPosition(
      function (pos) {
        if (!(state.riderLive && state.riderLive.active)) return;
        var nowMs = Date.now();
        var minGap = Math.max(3500, getRiderGpsIntervalMs() - 800);
        if ((nowMs - lastRiderGpsPushMs) < minGap) return;
        lastRiderGpsPushMs = nowMs;
        publishRiderLiveCoords(pos.coords.latitude, pos.coords.longitude, {
          riderId: rId,
          orderId: oId,
          accuracy: pos.coords.accuracy,
          speed: pos.coords.speed,
          heading: pos.coords.heading
        });
      },
      function () {},
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 3000 }
    );
  } catch (e) {}

  clearInterval(window.__riderLiveHeartbeat);
  window.__riderLiveHeartbeat = setInterval(function () {
    if (state.staffRole !== 'rider' || !(state.riderLive && state.riderLive.active)) {
      clearInterval(window.__riderLiveHeartbeat);
      return;
    }
    var targetMs = getRiderGpsIntervalMs();
    if ((Date.now() - lastRiderGpsPushMs) < Math.max(3500, targetMs - 500)) return;
    acquireDeviceGpsOnce(function (fix) {
      if (fix && fix.source !== 'network' && state.riderLive && state.riderLive.active) {
        lastRiderGpsPushMs = Date.now();
        publishRiderLiveCoords(fix.lat, fix.lng, { riderId: rId, orderId: oId, accuracy: fix.accuracy, speed: fix.speed });
      }
    }, function () {}, { allowNetworkFallback: false });
  }, Math.min(5000, intervalMs));
}

window.__sakuraRiderBarMinimized = false;
window.__sakuraRiderBarArrivedNotifiedKey = '';

function setFloatingRiderBarMinimized(minimized) {
  window.__sakuraRiderBarMinimized = !!minimized;
  var bar = document.getElementById('floating-rider-bar');
  var restoreBtn = document.getElementById('floating-rider-restore-btn');
  if (!bar) return;
  var isActive = bar.classList.contains('visible');
  bar.style.transform = '';
  bar.style.transition = '';
  bar.classList.toggle('minimized', isActive && window.__sakuraRiderBarMinimized);
  if (restoreBtn) {
    restoreBtn.classList.toggle('visible', isActive && window.__sakuraRiderBarMinimized);
  }
}

// Customer can ONLY track Rider live during:
// 1) Pickup leg (status === 'Pickup Requested' AND rider started heading to pickup)
// 2) Final Delivery leg (Rider explicitly started Out for Delivery to customer's doorstep!)
// NEVER during Picked Up, In Processing, or Ready for Delivery before Rider starts delivery!
function isOrderLiveTrackableByCustomer(ord) {
  if (!ord) return false;
  if (ord.status === 'Delivered' || ord.status === 'Cancelled') return false;
  if (ord.status === 'Pickup Requested' && (ord.riderAppointed || ord.riderArrivedAtLocation)) {
    return true;
  }
  if (ord.outForDelivery || ord.riderDeliveryArrived) {
    return true;
  }
  return false;
}

function updateFloatingRiderTrackerBar() {
  var bar = document.getElementById('floating-rider-bar');
  var restoreBtn = document.getElementById('floating-rider-restore-btn');
  var titleEl = document.getElementById('floating-rider-title');
  var subEl = document.getElementById('floating-rider-sub');
  if (!bar || !titleEl || !subEl) return;

  var cust = getCurrentCustomer();
  var activeOrd = null;
  if (cust && Array.isArray(state.orders)) {
    for (var i = 0; i < state.orders.length; i++) {
      var o = state.orders[i];
      if (o && normalizeIndianPhone10(o.customerPhone) === normalizeIndianPhone10(cust.phone) && isOrderLiveTrackableByCustomer(o)) {
        activeOrd = o;
        break;
      }
    }
  }

  if (!activeOrd) {
    bar.classList.remove('visible');
    bar.classList.remove('minimized');
    if (restoreBtn) restoreBtn.classList.remove('visible');
    return;
  }

  var oid = activeOrd.orderId;
  var isDelLeg = !!(activeOrd.outForDelivery || activeOrd.riderDeliveryArrived);
  var delArrived = !!activeOrd.riderDeliveryArrived;
  var pickArrived = !isDelLeg && !!activeOrd.riderArrivedAtLocation;
  var arrived = delArrived || pickArrived;
  var arrivalKey = oid + ':' + (delArrived ? 'del_arr' : (isDelLeg ? 'del_way' : (pickArrived ? 'pick_arr' : 'pick_way')));

  if ((arrived || isDelLeg) && window.__sakuraRiderBarArrivedNotifiedKey !== arrivalKey) {
    window.__sakuraRiderBarArrivedNotifiedKey = arrivalKey;
    window.__sakuraRiderBarMinimized = false;
  }

  titleEl.textContent = delArrived
    ? ('Rider at Doorstep for Delivery (' + oid + ')')
    : (isDelLeg
        ? ('🛵 Out for Delivery (' + oid + ')')
        : (pickArrived ? ('Rider Arrived for Pickup (' + oid + ')') : ('🛵 Rider On Way for Pickup (' + oid + ')')));
  subEl.textContent = arrived
    ? 'Swipe down or tap ▾ to hide • Tap View to track'
    : (isDelLeg ? 'Your cleaned garments are on the way • Tap View to track' : 'Rider is heading to your doorstep • Swipe down to hide');
  bar.setAttribute('data-track-order-id', oid);
  bar.classList.add('visible');
  bar.classList.toggle('minimized', !!window.__sakuraRiderBarMinimized);
  if (restoreBtn) {
    restoreBtn.classList.toggle('visible', !!window.__sakuraRiderBarMinimized);
  }
}

(function initFloatingRiderBarGestures() {
  var bar = document.getElementById('floating-rider-bar');
  var hideBtn = document.getElementById('floating-rider-hide-btn');
  var restoreBtn = document.getElementById('floating-rider-restore-btn');

  if (hideBtn) {
    hideBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      setFloatingRiderBarMinimized(true);
    });
  }

  if (restoreBtn) {
    restoreBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      setFloatingRiderBarMinimized(false);
    });
    var rStartY = 0;
    restoreBtn.addEventListener('touchstart', function (ev) {
      if (ev.touches.length === 1) rStartY = ev.touches[0].clientY;
    }, { passive: true });
    restoreBtn.addEventListener('touchend', function (ev) {
      var t = ev.changedTouches && ev.changedTouches[0];
      if (t && (rStartY - t.clientY) >= 18) {
        setFloatingRiderBarMinimized(false);
      }
    });
  }

  if (bar) {
    var startY = 0;
    var curDy = 0;
    var swiping = false;
    bar.addEventListener('touchstart', function (ev) {
      if (ev.target && ev.target.closest && ev.target.closest('button')) return;
      if (ev.touches.length === 1) {
        swiping = true;
        startY = ev.touches[0].clientY;
        curDy = 0;
        bar.style.transition = 'none';
      }
    }, { passive: true });
    bar.addEventListener('touchmove', function (ev) {
      if (!swiping || ev.touches.length !== 1) return;
      var dy = ev.touches[0].clientY - startY;
      if (dy > 0) {
        curDy = Math.min(120, dy);
        bar.style.transform = 'translate3d(-50%, ' + curDy + 'px, 0)';
      }
    }, { passive: true });
    bar.addEventListener('touchend', function () {
      if (!swiping) return;
      swiping = false;
      bar.style.transition = '';
      if (curDy >= 28) {
        setFloatingRiderBarMinimized(true);
      } else {
        bar.style.transform = '';
      }
    });
    bar.addEventListener('touchcancel', function () {
      swiping = false;
      bar.style.transition = '';
      bar.style.transform = '';
    });
  }
})();

var DEFAULT_RIDER_AVATAR_SVG = 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
  '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0F172A"/><stop offset="100%" stop-color="#1D4ED8"/></linearGradient></defs>' +
  '<rect width="120" height="120" rx="60" fill="url(#g)"/>' +
  '<circle cx="60" cy="45" r="20" fill="#FDE68A"/>' +
  '<path d="M36 42 C36 22 84 22 84 42 Z" fill="#16A34A"/>' +
  '<rect x="34" y="39" width="52" height="7" rx="3.5" fill="#FFFFFF"/>' +
  '<path d="M24 114 C24 82 96 82 96 114 Z" fill="#FFFFFF"/>' +
  '<path d="M44 86 L60 100 L76 86 Z" fill="#1D4ED8"/>' +
  '</svg>'
);

var liveTrackerMapInst = null;
var liveTrackerRouteCache = { key: '', ts: 0, points: [], etaMin: null, distKm: null };
var liveTrackerRouteInFlight = false;
var liveTrackerInitialFitted = false;

function fetchLiveRoadRouteForTracker(rLat, rLng, dLat, dLng, onDone) {
  var key = rLat.toFixed(4) + ',' + rLng.toFixed(4) + '->' + dLat.toFixed(4) + ',' + dLng.toFixed(4);
  var nowMs = Date.now();
  if (liveTrackerRouteCache.key === key && liveTrackerRouteCache.points.length >= 2 && (nowMs - liveTrackerRouteCache.ts) < 20000) {
    if (onDone) onDone(liveTrackerRouteCache);
    return;
  }
  if (liveTrackerRouteInFlight) return;
  liveTrackerRouteInFlight = true;

  var url = 'https://router.project-osrm.org/route/v1/driving/' +
    rLng.toFixed(6) + ',' + rLat.toFixed(6) + ';' +
    dLng.toFixed(6) + ',' + dLat.toFixed(6) +
    '?overview=full&geometries=geojson';

  var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  var tmr = setTimeout(function () { if (ctrl) { try { ctrl.abort(); } catch (e) {} } }, 4500);

  fetch(url, { signal: ctrl ? ctrl.signal : undefined })
    .then(function (r) { clearTimeout(tmr); return r.ok ? r.json() : null; })
    .then(function (json) {
      liveTrackerRouteInFlight = false;
      var route = json && json.routes && json.routes[0];
      var coords = route && route.geometry && Array.isArray(route.geometry.coordinates) ? route.geometry.coordinates : null;
      if (coords && coords.length >= 2) {
        var pts = [];
        for (var i = 0; i < coords.length; i++) {
          pts.push({ lat: Number(coords[i][1]), lng: Number(coords[i][0]) });
        }
        liveTrackerRouteCache = {
          key: key,
          ts: Date.now(),
          points: pts,
          etaMin: Math.max(1, Math.round(Number(route.duration || 60) / 60)),
          distKm: Number(route.distance || 0) / 1000
        };
        if (onDone) onDone(liveTrackerRouteCache);
      }
    })
    .catch(function () {
      clearTimeout(tmr);
      liveTrackerRouteInFlight = false;
    });
}

function openLiveRiderTrackerModal(orderId) {
  activeTrackerOrderId = orderId || '';
  liveTrackerInitialFitted = false;
  liveTrackerRouteCache = { key: '', ts: 0, points: [], etaMin: null, distKm: null };
  if (liveTrackerMapInst) {
    try { liveTrackerMapInst.destroy(); } catch (e) {}
    liveTrackerMapInst = null;
  }
  openModal('modal-live-rider');
  // Immediately pull freshest rider GPS from Firebase while rendering map!
  if (typeof pullRiderLiveOnly === 'function') {
    pullRiderLiveOnly(function () {
      updateLiveRiderModalMap(activeTrackerOrderId);
    });
  }
  setTimeout(function () {
    updateLiveRiderModalMap(activeTrackerOrderId);
  }, 90);
}

function updateLiveRiderModalMap(orderId) {
  var modal = document.getElementById('modal-live-rider');
  if (!modal || !modal.classList.contains('open')) return;

  var titleEl = document.getElementById('live-rider-modal-title');
  var etaHeadEl = document.getElementById('live-rider-eta-headline');
  var etaBadgeEl = document.getElementById('live-rider-eta-badge');
  var infoEl = document.getElementById('live-rider-modal-info');
  var progEl = document.getElementById('live-rider-progress-fill');
  var coordsEl = document.getElementById('live-rider-coords-bar');
  var photoEl = document.getElementById('live-rider-photo-img');
  var nameEl = document.getElementById('live-rider-name-txt');
  var phoneEl = document.getElementById('live-rider-phone-txt');
  var callLink = document.getElementById('live-rider-call-link');
  var waLink = document.getElementById('live-rider-wa-link');
  var mapBoxId = 'live-rider-map-box';
  var el = document.getElementById(mapBoxId);
  if (!el) return;

  var ord = state.orders.find(function (o) { return o && o.orderId === orderId; });
  var rl = state.riderLive || {};
  var shopLat = Number(state.settings.shopLat || 29.3854421);
  var shopLng = Number(state.settings.shopLng || 76.9487159);

  var rLat = (rl.lat != null && !isNaN(Number(rl.lat)))
    ? Number(rl.lat)
    : ((ord && ord.riderLastLat != null) ? Number(ord.riderLastLat) : shopLat);
  var rLng = (rl.lng != null && !isNaN(Number(rl.lng)))
    ? Number(rl.lng)
    : ((ord && ord.riderLastLng != null) ? Number(ord.riderLastLng) : shopLng);

  var destLat = (ord && ord.lat != null) ? Number(ord.lat) : shopLat;
  var destLng = (ord && ord.lng != null) ? Number(ord.lng) : shopLng;
  var crowDistKm = computeDistanceKm(rLat, rLng, destLat, destLng);

  var isArrived = !!(ord && (ord.riderDeliveryArrived || (ord.riderArrivedAtLocation && ord.status === 'Pickup Requested')));
  var isDelPhase = !!(ord && (ord.status === 'Ready for Delivery' || ord.riderDeliveryArrived));

  // Populate Rider Identity (Name + Photo + Phone + 1-Tap Call / WhatsApp) — ZERO ADS!
  var rName = (state.settings && state.settings.riderName && state.settings.riderName.trim())
    ? state.settings.riderName.trim()
    : 'Sakura Delivery Partner';
  var rawPh = (state.settings && state.settings.riderPhone && state.settings.riderPhone.trim())
    ? state.settings.riderPhone.trim()
    : ((state.settings && state.settings.displayPhone) || '9350726785');
  var cleanPh10 = normalizeIndianPhone10(rawPh) || '9350726785';
  var rPhoto = (state.settings && state.settings.riderPhoto && state.settings.riderPhoto.trim())
    ? state.settings.riderPhoto.trim()
    : DEFAULT_RIDER_AVATAR_SVG;

  if (photoEl && photoEl.getAttribute('src') !== rPhoto) photoEl.src = rPhoto;
  if (nameEl) nameEl.textContent = rName;
  if (phoneEl) phoneEl.textContent = '+91 ' + cleanPh10;
  if (callLink) callLink.href = 'tel:+91' + cleanPh10;
  if (waLink) waLink.href = 'https://wa.me/91' + cleanPh10;

  // Compute live ETA & progress bar (prefers OSRM real road ETA when ready, falls back smoothly!)
  var useRoad = liveTrackerRouteCache.points.length >= 2 && (Date.now() - liveTrackerRouteCache.ts) < 60000;
  var showDistKm = useRoad && liveTrackerRouteCache.distKm != null ? liveTrackerRouteCache.distKm : (crowDistKm * 1.25);
  var showEtaMin = useRoad && liveTrackerRouteCache.etaMin != null
    ? liveTrackerRouteCache.etaMin
    : Math.max(1, Math.round((showDistKm / 20) * 60));

  var updTxt = rl.updatedAt ? new Date(rl.updatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Live';
  var distTxt = showDistKm < 1 ? (Math.round(showDistKm * 1000) + ' m away') : (showDistKm.toFixed(2) + ' km away');

  if (titleEl) titleEl.textContent = (orderId ? (orderId + ' • ') : '') + (isArrived ? 'ARRIVED' : 'LIVE TRACKING');
  if (etaHeadEl) {
    etaHeadEl.textContent = isArrived
      ? (isDelPhase ? '🎉 Rider arrived for delivery!' : 'Rider arrived at your doorstep!')
      : (isDelPhase ? ('🛵 Delivering in ' + showEtaMin + ' min') : ('🛵 Arriving in ' + showEtaMin + ' min'));
  }
  if (etaBadgeEl) {
    etaBadgeEl.textContent = isArrived ? 'HERE' : (showEtaMin + ' min');
    etaBadgeEl.style.background = isArrived ? '#16A34A' : '#0C831F';
  }
  if (infoEl) {
    infoEl.textContent = isArrived
      ? ('At your doorstep • Updated ' + updTxt)
      : (distTxt + ' • Live GPS updated ' + updTxt);
  }
  if (progEl) {
    var progPct = isArrived ? 100 : Math.max(18, Math.min(92, Math.round((1 - Math.min(showDistKm, 4) / 4) * 100)));
    progEl.style.width = progPct + '%';
  }
  if (coordsEl) {
    coordsEl.textContent = ord
      ? ('📦 ' + ord.orderId + ' • ' + getOrderDisplayStatus(ord) + ' • ' + (ord.addressText || ''))
      : ('Live Rider GPS • Updated ' + updTxt);
  }

  var riderPinHtml = '<div class="live-scooter-pin">🛵</div>';
  var destPinHtml = '<div class="live-home-pin"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#FFFFFF;box-shadow:0 1px 2px rgba(0,0,0,0.22);"></span></div>';

  if (!liveTrackerMapInst) {
    liveTrackerMapInst = createSakuraSlippyMap(mapBoxId, {
      lat: (rLat + destLat) / 2,
      lng: (rLng + destLng) / 2,
      zoom: 15,
      hideTagsAtZoom: 16,
      getFocusCoords: function () {
        var cur = state.riderLive || {};
        return (cur.lat != null && !isNaN(Number(cur.lat)))
          ? { lat: Number(cur.lat), lng: Number(cur.lng) }
          : { lat: rLat, lng: rLng };
      }
    });
  }

  if (liveTrackerMapInst) {
    var within100m = crowDistKm <= 0.1;
    var destLabel = within100m ? '' : 'Home';
    var riderLabel = within100m ? '' : 'Rider';
    liveTrackerMapInst.setMarker('dest', destLat, destLng, destPinHtml, 14, 28, destLabel);
    // Smooth glide enabled on Rider pin!
    liveTrackerMapInst.setMarker('rider', rLat, rLng, riderPinHtml, 19, 19, riderLabel, null, true);
    if (state.staffRole === 'admin' || state.staffRole === 'rider') {
      applyPinnedStaffMarkersToMap(liveTrackerMapInst);
    }

    if (!liveTrackerInitialFitted) {
      liveTrackerInitialFitted = true;
      liveTrackerMapInst.fitPoints([{ lat: rLat, lng: rLng }, { lat: destLat, lng: destLng }]);
    }

    // Show immediate dashed fallback line until OSRM real-road route arrives!
    if (liveTrackerRouteCache.points.length >= 2) {
      liveTrackerMapInst.setRoute(liveTrackerRouteCache.points, { dashed: false, color: '#0C831F' });
    } else if (!isArrived) {
      liveTrackerMapInst.setRoute([{ lat: rLat, lng: rLng }, { lat: destLat, lng: destLng }], { dashed: true, color: '#0C831F' });
    }

    if (!isArrived && crowDistKm > 0.04) {
      fetchLiveRoadRouteForTracker(rLat, rLng, destLat, destLng, function (routeInfo) {
        if (liveTrackerMapInst && routeInfo && routeInfo.points.length >= 2) {
          liveTrackerMapInst.setRoute(routeInfo.points, { dashed: false, color: '#0C831F' });
          if (etaBadgeEl) etaBadgeEl.textContent = routeInfo.etaMin + ' min';
          if (etaHeadEl) etaHeadEl.textContent = isDelPhase ? ('🛵 Delivering in ' + routeInfo.etaMin + ' min') : ('🛵 Arriving in ' + routeInfo.etaMin + ' min');
          if (infoEl) {
            var dStr = routeInfo.distKm < 1 ? (Math.round(routeInfo.distKm * 1000) + ' m away') : (routeInfo.distKm.toFixed(2) + ' km away');
            infoEl.textContent = dStr + ' • Live GPS updated ' + updTxt;
          }
        }
      });
    } else if (isArrived) {
      liveTrackerMapInst.clearRoute();
    }
  }
}

/* =========================================================
   MODALS & GLOBAL EVENT WIRING
   ========================================================= */
function openModal(id) {
  var m = document.getElementById(id);
  if (m) m.classList.add('open');
}

function closeModal(id) {
  var m = document.getElementById(id);
  if (m) m.classList.remove('open');
  if (id === 'modal-customer-edit-order' && typeof resumeCustomerEditOrderTimer === 'function') {
    resumeCustomerEditOrderTimer();
  }
  if (id === 'modal-live-rider' && liveTrackerMapInst) {
    try { liveTrackerMapInst.destroy(); } catch (e) {}
    liveTrackerMapInst = null;
    liveTrackerInitialFitted = false;
  }
  if (id === 'modal-booking-gps-gate') {
    try { destroyMapInstance('booking-gps-map-box'); } catch (e) {}
  }
  if (id === 'modal-staff-profile-edit') {
    try { destroyMapInstance('staff-prof-map-box'); } catch (e) {}
  }
}


function isRunningAsNativeApk() {
  try {
    if (window.SakuraAndroid || window.Android || window.AndroidInterface) return true;
    var ref = String((document && document.referrer) || '');
    if (ref.indexOf('android-app://') === 0) return true;
    if (window.location && window.location.protocol === 'file:') return true;
  } catch (e) {}
  return false;
}

function isRunningAsInstalledPwa() {
  try {
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    if (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) return true;
    if (window.navigator && window.navigator.standalone === true) return true;
  } catch (e) {}
  return false;
}

function isIosDeviceUser() {
  try {
    var ua = String((navigator && navigator.userAgent) || '');
    var plat = String((navigator && navigator.platform) || '');
    if (/iPad|iPhone|iPod/i.test(ua)) return true;
    if (plat === 'MacIntel' && navigator && navigator.maxTouchPoints > 1) return true;
  } catch (e) {}
  return false;
}

function isAndroidDeviceUser() {
  try {
    var ua = String((navigator && navigator.userAgent) || '');
    return /Android/i.test(ua) && !isIosDeviceUser();
  } catch (e) {}
  return false;
}

var DEFAULT_SMART_SHARE_URL = 'https://sakura09985.github.io/Sakura/go.html';
var DEFAULT_PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.sakuradrycleaners.app';

function getSmartShareUrl(code) {
  var raw = String((state.settings && state.settings.smartShareUrl) || '').trim();
  var base = (raw && /^https?:\/\//i.test(raw) && !/\.apk(\?|$)/i.test(raw)) ? raw : DEFAULT_SMART_SHARE_URL;
  var cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode) return base;
  if (/play\.google\.com\/store\/apps\/details/i.test(base)) {
    return base;
  }
  var sep = base.indexOf('?') === -1 ? '?' : '&';
  return base + sep + 'ref=' + encodeURIComponent(cleanCode);
}

var shareRefWaBtnEl = document.getElementById('share-ref-wa-btn');
if (shareRefWaBtnEl) shareRefWaBtnEl.addEventListener('click', function () {
  var cust = getCurrentCustomer();
  if (!cust) return;
  var code = cust.referralCode || generateReferralCode(cust.phone);
  var shareUrl = getSmartShareUrl(code);
  var msg = 'Sakura Dry Cleaners (Panipat) — Book Doorstep Pickup:\n' + shareUrl + '\n\nReferral Code: ' + code;
  window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener');
});

var ARCHIVED_PROFILES_KEY = 'sakura_archived_profiles_v1';
