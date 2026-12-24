'use strict';
/* Sakura Dry Cleaners — Customer Module */
(function initTermsGate() {
  var cb = document.getElementById('terms-accept-checkbox');
  var btn = document.getElementById('terms-continue-btn');
  cb.addEventListener('change', function () { btn.disabled = !cb.checked; });
  btn.addEventListener('click', function () {
    if (!cb.checked) return;
    localStorage.setItem(KEYS.TERMS, 'true');
    if (getCurrentCustomer()) {
      enterCustomerApp();
    } else {
      renderLoginScreen();
      showScreen('screen-login');
    }
  });
})();

/* =========================================================
   LOGIN SCREEN & MANDATORY INTERACTIVE MAP PINNING
   ========================================================= */
function updateLoginPinBanner(lat, lng) {
  state.loginPinCoords = { lat: lat, lng: lng };
  var dKm = computeDistanceKm(state.settings.shopLat, state.settings.shopLng, lat, lng);
  var info = calculateDeliveryCharge(dKm);
  var st = document.getElementById('login-pin-status');
  if (info.outOfRange) {
    st.className = 'pin-status-pill';
    st.style.borderColor = 'var(--red)';
    st.style.color = 'var(--red)';
    st.textContent = '🚫 Pinned (' + lat.toFixed(5) + ', ' + lng.toFixed(5) + ') • ' + info.label + ' — You can browse rates, but pickup is unavailable beyond ' + info.maxKm + ' km.';
  } else {
    st.className = 'pin-status-pill pinned';
    st.style.borderColor = '';
    st.style.color = '';
    st.textContent = '✓ Pinned (' + lat.toFixed(5) + ', ' + lng.toFixed(5) + ') • ' + info.label;
  }
}

function renderLoginScreen() {
  state.loginPinCoords = null;
  var titleEl = document.getElementById('login-title');
  var firstNameEl = document.getElementById('login-first-name');
  var lastNameEl = document.getElementById('login-last-name');
  if (titleEl) titleEl.value = '';
  if (firstNameEl) firstNameEl.value = '';
  if (lastNameEl) lastNameEl.value = '';
  var st = document.getElementById('login-pin-status');
  if (st) {
    st.className = 'pin-status-pill';
    st.textContent = 'Optional during signup — pin anytime or directly when booking.';
  }
  var optDet = document.getElementById('login-optional-loc-details');
  if (optDet) optDet.open = false;

  var pendingRef = localStorage.getItem(KEYS.PENDING_REF) || '';
  document.getElementById('login-ref').value = pendingRef;

  var phones = Object.keys(state.customers);
  var box = document.getElementById('saved-profiles-box');
  var list = document.getElementById('saved-profiles-list');
  if (phones.length > 0) {
    box.style.display = 'block';
    list.innerHTML = phones.map(function (ph) {
      var c = state.customers[ph];
      var addr = getActiveAddress(c);
      return (
        '<div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px;">' +
          '<div style="min-width:0;">' +
            '<div style="font-weight:800;font-size:14px;">' + esc(c.name) + ' (' + esc(c.phone) + ')</div>' +
            '<div style="font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(addr ? addr.text : '') + '</div>' +
          '</div>' +
          '<button type="button" class="btn btn-royal btn-sm" data-quick-login="' + esc(c.phone) + '">Login</button>' +
        '</div>'
      );
    }).join('');
  } else {
    box.style.display = 'none';
  }
  

requestNotificationPermissionSilent();

applyThemeMode(state.theme);
  var optDetEl = document.getElementById('login-optional-loc-details');
  if (optDetEl && !optDetEl.__sakuraBound) {
    optDetEl.__sakuraBound = true;
    optDetEl.addEventListener('toggle', function () {
      if (optDetEl.open) {
        setTimeout(function () {
          initInteractiveMap('login-map-box', state.settings.shopLat, state.settings.shopLng, !!(state.loginPinCoords && state.loginPinCoords.lat != null), function (lat, lng) {
            updateLoginPinBanner(lat, lng);
          }, { allowManualTap: true });
        }, 80);
      }
    });
  }
}

document.getElementById('login-gps-btn').addEventListener('click', function () {
  var st = document.getElementById('login-pin-status');
  st.className = 'pin-status-pill';
  st.textContent = '🛰️ Locking accurate live GPS location...';
  acquireDeviceGpsOnce(
    function (fix) {
      if (!fix || fix.source === 'network') {
        st.textContent = '⚠️ Accurate GPS signal required. Please turn ON High-Accuracy GPS and try again.';
        return;
      }
      var inst = mapInstances['login-map-box'];
      if (inst && inst.setPin) inst.setPin(fix.lat, fix.lng, true);
      else updateLoginPinBanner(fix.lat, fix.lng);
      showToast('Live GPS location verified & pinned!');
    },
    function (err) {
      var reason = (err && err.code === 1)
        ? '🚫 Location permission denied. Please allow Location permission and turn ON GPS to continue.'
        : '⚠️ Accurate GPS unavailable. Please turn ON phone GPS/Location and tap "Locate Me" again.';
      st.textContent = reason;
      showToast('Please enable Location permission & GPS to continue.');
    },
    { allowNetworkFallback: false, strictGpsOnly: true, userInitiated: true }
  );
});

document.getElementById('saved-profiles-list').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-quick-login]');
  if (!btn) return;
  var ph = btn.getAttribute('data-quick-login');
  if (state.customers[ph]) {
    state.activePhone = ph;
    localStorage.setItem(KEYS.ACTIVE_PHONE, ph);
    enterCustomerApp();
  }
});

function recordReferralSignup(refCode, newPhone, newName) {
  if (!refCode || !newPhone) return;
  var entry = state.referrals[refCode] || { code: refCode, count: 0, invitedUsers: [] };
  entry.invitedUsers = entry.invitedUsers || [];
  var exists = entry.invitedUsers.some(function (u) { return u.phone === newPhone; });
  if (!exists) {
    entry.invitedUsers.push({ phone: newPhone, name: newName || 'Customer', joinedAt: new Date().toISOString() });
    entry.count = entry.invitedUsers.length;
  }
  state.referrals[refCode] = entry;
  writeJSON(KEYS.REFERRALS, state.referrals);
  pushReferralToCloud(refCode, entry);
}

document.getElementById('login-form').addEventListener('submit', function (e) {
  e.preventDefault();
  var titleSel = document.getElementById('login-title').value.trim();
  var rawFirstName = document.getElementById('login-first-name').value.trim();
  var rawLastName = document.getElementById('login-last-name').value.trim();
  var rawPhone = document.getElementById('login-phone').value.trim();
  var phoneDigits = normalizeIndianPhone10(rawPhone);
  var label = document.getElementById('login-addr-label').value;
  var addressText = document.getElementById('login-address').value.trim();
  var refUsed = document.getElementById('login-ref').value.trim().toUpperCase();

  // Check if Referral Code is a Staff Invite Code: SAKURA + 6-digit PIN (separate from normal 4-char customer referral!)
  var compactStaffCode = refUsed.replace(/[\s-]+/g, '').toUpperCase();
  var staffCodeMatch = compactStaffCode.match(/^SAKURA(\d{6})$/);
  if (staffCodeMatch) {
    var enteredStaffPin = staffCodeMatch[1];
    var tryStaffCodeLogin = function (alreadyPulled) {
      var matchedRole = '';
      var matchedMember = null;
      var rList = typeof getConfiguredRidersList === 'function' ? getConfiguredRidersList() : [];
      for (var ri = 0; ri < rList.length; ri++) {
        if (String(rList[ri].pin) === enteredStaffPin) { matchedRole = 'rider'; matchedMember = rList[ri]; break; }
      }
      if (!matchedMember) {
        var vList = typeof getConfiguredVendorsList === 'function' ? getConfiguredVendorsList() : [];
        for (var vi = 0; vi < vList.length; vi++) {
          if (String(vList[vi].pin) === enteredStaffPin) { matchedRole = 'employee'; matchedMember = vList[vi]; break; }
        }
      }
      if (!matchedMember) {
        if (!alreadyPulled && typeof pullAllFromCloud === 'function' && !isAppOffline()) {
          showToast('Checking Sakura staff code...');
          pullAllFromCloud(false, function () { tryStaffCodeLogin(true); });
          return;
        }
        showToast('Invalid 6-digit Sakura staff code. Please check with Admin.');
        return;
      }

      var myDevId = typeof getDeviceNotifId === 'function' ? getDeviceNotifId() : '';
      if (matchedMember.lockedDeviceId && myDevId && matchedMember.lockedDeviceId !== myDevId) {
        showToast((matchedMember.selfName || matchedMember.name) + ' is already appointed.');
        return;
      }

      if (myDevId) matchedMember.lockedDeviceId = myDevId;
      if (matchedRole === 'rider') {
        var typedFull = ((rawFirstName || '') + (rawLastName ? (' ' + rawLastName) : '')).trim();
        if (!matchedMember.selfName && typedFull) matchedMember.selfName = typedFull;
        if (!matchedMember.selfPhone && isValidIndianMobile(phoneDigits)) matchedMember.selfPhone = phoneDigits;
        state.settings.riders = rList.map(function (r) { return r.id === matchedMember.id ? matchedMember : r; });
      } else {
        state.settings.vendors = vList.map(function (v) { return v.id === matchedMember.id ? matchedMember : v; });
      }
      if (typeof recordStaffInPermanentLedger === 'function') recordStaffInPermanentLedger(matchedRole, matchedMember, 'active');
      if (typeof pushStaffRosterToCloud === 'function') pushStaffRosterToCloud();

      state.staffMemberId = matchedMember.id;
      state.staffMemberName = (matchedRole === 'rider' && matchedMember.selfName) ? matchedMember.selfName : matchedMember.name;
      try {
        localStorage.setItem(KEYS.STAFF_ROLE, matchedRole);
        localStorage.setItem(KEYS.STAFF_MEMBER_ID, matchedMember.id);
        localStorage.setItem(KEYS.STAFF_MEMBER_NAME, state.staffMemberName);
        localStorage.setItem(KEYS.STAFF_SESSION_PIN, enteredStaffPin);
        if (typeof clearStaffPinReloginHint === 'function') clearStaffPinReloginHint();
      } catch (err) {}

      if (matchedRole === 'rider') {
        showRoleNotification('admin', '🔑 Rider Logged In', state.staffMemberName + ' (' + matchedMember.id + ') logged into Rider Portal.', { orderId: '__RIDER_DUTY__', eventType: 'rider_login' });
      }
      showToast('Opening ' + state.staffMemberName + '...');
      ensureStaffModuleLoaded(matchedRole, function () { enterStaffRole(matchedRole); });
    };
    tryStaffCodeLogin(false);
    return;
  }

  if (!titleSel) {
    showToast('Please select a title (Mr., Mrs., or Miss).');
    document.getElementById('login-title').focus();
    return;
  }
  if (!rawFirstName) {
    showToast('First name is required.');
    document.getElementById('login-first-name').focus();
    return;
  }
  if (!isValidIndianMobile(phoneDigits)) {
    showToast('Please enter a real 10-digit Indian mobile number (starts with 6, 7, 8 or 9).');
    document.getElementById('login-phone').focus();
    return;
  }
  if (isPhoneBlocked(phoneDigits)) {
    showToast('This number is temporarily restricted. Please contact Sakura Dry Cleaners.');
    return;
  }
  var cleanFirst = rawFirstName.replace(/^(mr\.?|mrs\.?|miss)\s+/i, '').trim();
  var cleanLast = rawLastName.trim();
  var combinedName = (cleanFirst + (cleanLast ? (' ' + cleanLast) : '')).trim();
  var name = titleSel + ' ' + combinedName;

  var hasLoginPin = !!(state.loginPinCoords && state.loginPinCoords.lat != null && state.loginPinCoords.lng != null);
  var lat = hasLoginPin ? state.loginPinCoords.lat : null;
  var lng = hasLoginPin ? state.loginPinCoords.lng : null;
  var mapsUrl = hasLoginPin ? ('https://maps.google.com/?q=' + lat + ',' + lng) : '';
  var addrId = (addressText || hasLoginPin) ? ('addr_' + Date.now()) : '';
  var newAddrObj = addrId ? {
    id: addrId,
    label: label || 'Home',
    text: addressText || '',
    lat: lat,
    lng: lng,
    mapsUrl: mapsUrl
  } : null;

  var existing = state.customers[phoneDigits];
  if (existing) {
    existing.name = name;
    existing.createdAt = existing.createdAt || new Date().toISOString();
    existing.addresses = existing.addresses || [];
    if (newAddrObj) {
      existing.addresses.unshift(newAddrObj);
      existing.activeAddressId = addrId;
    }
    if (!existing.referralCode) existing.referralCode = generateReferralCode(phoneDigits);
    if (refUsed && !existing.referredBy && refUsed !== existing.referralCode) {
      existing.referredBy = refUsed;
      recordReferralSignup(refUsed, phoneDigits, name);
    }
  } else {
    var archivedMap = readJSON(ARCHIVED_PROFILES_KEY, {});
    var prevArch = archivedMap[phoneDigits] || null;
    var myCode = (prevArch && prevArch.referralCode) ? prevArch.referralCode : generateReferralCode(phoneDigits);
    var prevRefBy = (prevArch && prevArch.referredBy) ? prevArch.referredBy : '';
    var validRef = (refUsed && refUsed !== myCode) ? refUsed : prevRefBy;
    var mergedAddrs = newAddrObj ? [newAddrObj] : [];
    if (prevArch && Array.isArray(prevArch.addresses)) {
      for (var aIdx = 0; aIdx < prevArch.addresses.length; aIdx++) {
        var oldA = prevArch.addresses[aIdx];
        if (oldA && oldA.text && (!newAddrObj || oldA.text !== newAddrObj.text)) {
          mergedAddrs.push(oldA);
        }
      }
    }
    var resolvedActiveAddrId = addrId || (mergedAddrs.length ? mergedAddrs[0].id : '');
    state.customers[phoneDigits] = {
      name: name,
      phone: phoneDigits,
      addresses: mergedAddrs,
      activeAddressId: resolvedActiveAddrId,
      referralCode: myCode,
      referredBy: validRef,
      createdAt: new Date().toISOString(),
      restoredFromPreviousData: !!prevArch
    };
    if (prevArch) {
      delete archivedMap[phoneDigits];
      writeJSON(ARCHIVED_PROFILES_KEY, archivedMap);
    }
    if (validRef && !prevRefBy) recordReferralSignup(validRef, phoneDigits, name);
  }

  writeJSON(KEYS.CUSTOMERS, state.customers);
  pushCustomerToCloud(state.customers[phoneDigits]);
  state.activePhone = phoneDigits;
  localStorage.setItem(KEYS.ACTIVE_PHONE, phoneDigits);
  if (window.__sakuraLatestKnownResetAt && typeof setLocalFullResetVer === 'function') {
    setLocalFullResetVer(window.__sakuraLatestKnownResetAt);
  }
  localStorage.removeItem(KEYS.PENDING_REF);
  enterCustomerApp();
});


function enterCustomerApp() {
  syncAllLogos(window.SAKURA_ACTIVE_LOGO, true);
  applyThemeMode(state.theme);
  showScreen('screen-customer');
  switchCustomerTab('home');
  refreshCustomerUI();
  syncNativeNotificationConfig();
  window.__sakuraPwaNotifLaterSession = false;
  setTimeout(function () { checkAndPromptNotificationPermission(true); }, 950);
  setTimeout(function () {
    if (typeof autoSyncCustomerBillPhotosToGallery === 'function') autoSyncCustomerBillPhotosToGallery();
  }, 1900);
  setTimeout(consumePendingAndroidNotifTap, 350);
  setTimeout(function () {
    if (typeof checkAndShowPendingFeedbackModal === 'function') checkAndShowPendingFeedbackModal();
  }, 550);
  scrollAppToTop();
  setTimeout(scrollAppToTop, 60);
  setTimeout(scrollAppToTop, 220);
}

var currentCustomerTab = 'home';

function syncCustomerTopbarHeader() {
  var logoEl = document.getElementById('cust-topbar-logo');
  var titleEl = document.getElementById('cust-topbar-title');
  var addrSub = document.getElementById('topbar-address-trigger');
  if (!titleEl) return;

  var isHome = currentCustomerTab === 'home';

  if (isHome) {
    if (logoEl) logoEl.style.display = '';
    titleEl.textContent = 'Sakura Dry Cleaners';
    if (addrSub) addrSub.style.display = '';
  } else {
    var tabTitles = {
      cart: 'My Garment Bag',
      orders: 'My Orders',
      account: 'My Account'
    };
    if (logoEl) logoEl.style.display = 'none';
    titleEl.textContent = tabTitles[currentCustomerTab] || 'Sakura';
    if (addrSub) addrSub.style.display = (currentCustomerTab === 'cart') ? '' : 'none';
  }
}

function switchCustomerTab(tabName) {
  currentCustomerTab = tabName || 'home';
  var topbar = document.querySelector('#screen-customer .app-topbar');
  if (topbar) {
    topbar.classList.toggle('topbar-plain', currentCustomerTab !== 'home');
  }
  var panes = document.querySelectorAll('.tab-pane');
  for (var i = 0; i < panes.length; i++) panes[i].classList.remove('active');
  var target = document.getElementById('tab-' + currentCustomerTab);
  if (target) target.classList.add('active');

  var navBtns = document.querySelectorAll('.nav-btn');
  for (var j = 0; j < navBtns.length; j++) {
    navBtns[j].classList.toggle('active', navBtns[j].getAttribute('data-tab') === currentCustomerTab);
  }

  syncCustomerTopbarHeader();
  if (currentCustomerTab === 'cart') renderCart();
  if (currentCustomerTab === 'orders') renderCustomerOrders();
  if (currentCustomerTab === 'account') renderAccountTab();
  scrollAppToTop();
}


/* Weather engine in ./js/weather.js?v=16-2 */
function refreshCustomerUI() {
  var cust = getCurrentCustomer();
  if (!cust) return;
  var addr = getActiveAddress(cust);
  var addrSummary = (addr && addr.text) ? (addr.label + ': ' + addr.text) : ((addr && addr.lat != null) ? (addr.label + ': Location Pinned') : 'Set doorstep pin on booking');
  var delInfo = getAddressDeliveryInfo(addr);

  document.getElementById('topbar-address-text').textContent = addrSummary;
  document.getElementById('instant-addr-preview').textContent = addrSummary;
  var instLine = document.getElementById('instant-delivery-fee-line');
  var instBtn = document.getElementById('instant-pickup-btn');
  var shopClosed = state.settings && state.settings.bookingOpen === false;
  var pausedBanner = document.getElementById('shop-paused-banner');
  if (pausedBanner) {
    if (shopClosed) {
      pausedBanner.style.display = 'block';
      pausedBanner.textContent = '⏸️ ' + (state.settings.bookingClosedMsg || 'Pickups are temporarily paused. You can browse rates.');
    } else {
      pausedBanner.style.display = 'none';
    }
  }
  var promoBanner = document.getElementById('home-promo-banner');
  if (promoBanner) {
    var hasPromo = !!(state.settings && state.settings.promoBannerActive && String(state.settings.promoBannerText || '').trim());
    if (hasPromo) {
      promoBanner.style.display = 'block';
      promoBanner.textContent = '📢 ' + String(state.settings.promoBannerText).trim();
    } else {
      promoBanner.style.display = 'none';
    }
  }
  if (shopClosed) {
    instLine.style.color = '#FCA5A5';
    instLine.textContent = '⏸️ Bookings temporarily paused by Sakura Dry Cleaners';
    if (instBtn) {
      instBtn.disabled = true;
      instBtn.textContent = '⏸️ Bookings Paused';
    }
  } else if (delInfo.outOfRange) {
    instLine.style.color = '#FCA5A5';
    instLine.textContent = '🚫 ' + delInfo.label;
    if (instBtn) {
      instBtn.disabled = true;
      instBtn.textContent = '🚫 Pickup Unavailable (Outside ' + delInfo.maxKm + ' km)';
    }
  } else {
    instLine.style.color = '#93C5FD';
    instLine.textContent = '🚚 ' + delInfo.label;
    if (instBtn) {
      instBtn.disabled = false;
      instBtn.textContent = (state.pickupMode === 'scheduled') ? '📅 Schedule Pickup' : '⚡ Book Instant Pickup';
    }
  }
  document.getElementById('home-express-pct').textContent = state.settings.expressSurchargePct;
  document.getElementById('cart-express-pct').textContent = state.settings.expressSurchargePct;
  updateCloudBadgeUI();
  applyThemeMode(state.theme);

  if (window.SakuraWeather && typeof window.SakuraWeather.updateForContext === 'function') window.SakuraWeather.updateForContext(addr, false);
  syncDeliveryToggles();
  syncPickupScheduleUI();
  updateCartBadge();
  renderQuickCategoryGrid();
  renderCatalog();
  updateFloatingRiderTrackerBar();
}

function syncDeliveryToggles() {
  var opts = document.querySelectorAll('.delivery-toggle .delivery-opt[data-delivery]');
  for (var i = 0; i < opts.length; i++) {
    opts[i].classList.toggle('active', opts[i].getAttribute('data-delivery') === state.deliveryType);
  }
}

function syncPickupScheduleUI() {
  var isSched = state.pickupMode === 'scheduled';
  var modeBtns = document.querySelectorAll('[data-pickup-mode]');
  for (var i = 0; i < modeBtns.length; i++) {
    modeBtns[i].classList.toggle('active', modeBtns[i].getAttribute('data-pickup-mode') === (isSched ? 'scheduled' : 'instant'));
  }

  var homeBox = document.getElementById('home-schedule-picker-box');
  var cartBox = document.getElementById('cart-schedule-picker-box');
  if (homeBox) homeBox.style.display = isSched ? 'block' : 'none';
  if (cartBox) cartBox.style.display = isSched ? 'block' : 'none';

  if (isSched && typeof ensureValidScheduledPickupSelection === 'function') {
    var sel = ensureValidScheduledPickupSelection();
    var dates = getAvailablePickupDates(7);
    var slots = getAvailablePickupSlotsForDate(sel.date);

    var datesHtml = dates.map(function (d) {
      return '<button type="button" class="sched-date-chip' + (d.iso === sel.date ? ' active' : '') + '" data-sched-date="' + esc(d.iso) + '">' + esc(d.label) + '</button>';
    }).join('');
    var slotsHtml = slots.map(function (s) {
      return '<button type="button" class="sched-slot-chip' + (s.label === sel.slot ? ' active' : '') + '" data-sched-slot="' + esc(s.label) + '">' + esc(s.label) + '</button>';
    }).join('');

    var hDates = document.getElementById('home-sched-dates');
    var hSlots = document.getElementById('home-sched-slots');
    var cDates = document.getElementById('cart-sched-dates');
    var cSlots = document.getElementById('cart-sched-slots');
    if (hDates) hDates.innerHTML = datesHtml;
    if (hSlots) hSlots.innerHTML = slotsHtml;
    if (cDates) cDates.innerHTML = datesHtml;
    if (cSlots) cSlots.innerHTML = slotsHtml;
  }

  var instBtn = document.getElementById('instant-pickup-btn');
  if (instBtn && !instBtn.disabled) {
    instBtn.textContent = isSched ? '📅 Schedule Pickup' : '⚡ Book Instant Pickup';
  }
  var cartBtn = document.getElementById('submit-whatsapp-order-btn');
  if (cartBtn && !cartBtn.disabled) {
    var cItems = Object.keys(state.cart || {}).map(function (k) { return state.cart[k]; }).filter(function (x) { return x && Number(x.qty || 0) > 0; });
    var cMode = getOrderUpholsteryKind(cItems);
    if (cMode === 'upholstery_only') {
      cartBtn.textContent = '🛋️ Request Upholstery Booking';
      if (cartBox) cartBox.style.display = 'none';
    } else if (cMode === 'mixed') {
      cartBtn.textContent = isSched ? '📅 Schedule Pickup & Upholstery Booking' : '✓ Place Pickup & Booking Order';
    } else {
      cartBtn.textContent = isSched ? '📅 Schedule Pickup Order' : '✓ Place Pickup Order';
    }
  }
}

function updateCartBadge() {
  var totalQty = 0;
  var keys = Object.keys(state.cart);
  for (var i = 0; i < keys.length; i++) totalQty += getCartItemQty(keys[i]);
  var badge = document.getElementById('nav-cart-badge');
  badge.textContent = totalQty;
  badge.classList.toggle('visible', totalQty > 0);
}

function renderQuickCategoryGrid() {
  var grid = document.getElementById('quick-category-grid');
  var visibleCats = state.catalog.filter(function (c) { return c.visible !== false; });
  grid.innerHTML = visibleCats.map(function (cat) {
    var count = cat.items.filter(function (it) { return it.visible !== false; }).length;
    var isActive = state.selectedCategoryId === cat.id;
    return (
      '<button type="button" class="quick-cat-btn' + (isActive ? ' active' : '') + '" data-select-cat="' + esc(cat.id) + '">' +
        getCategoryIconPillHtml(cat.id) +
        '<span style="font-size:11.5px;font-weight:800;color:var(--black);line-height:1.25;">' + esc(cat.name) + '</span>' +
        '<span style="font-size:10.5px;color:var(--royal-deep);font-weight:700;">' + count + ' items</span>' +
      '</button>'
    );
  }).join('');
  var showAllBtn = document.getElementById('toggle-show-all-cat-btn');
  if (showAllBtn) {
    var isShowingAll = state.selectedCategoryId === 'SHOW_ALL';
    showAllBtn.textContent = isShowingAll ? 'Hide All' : 'Show All';
    showAllBtn.classList.toggle('btn-royal', isShowingAll);
    showAllBtn.classList.toggle('btn-outline', !isShowingAll);
  }
}

function renderCatalog() {
  var container = document.getElementById('catalog-container');
  if (!container) return;
  var catFilter = state.selectedCategoryId || 'ALL';

  // Keep Home clean: when no category is selected (ALL), hide the full price list until user taps a category or "Show All"
  if (catFilter === 'ALL') {
    container.innerHTML = '';
    return;
  }

  var htmlParts = [];
  for (var c = 0; c < state.catalog.length; c++) {
    var cat = state.catalog[c];
    if (cat.visible === false) continue;
    if (catFilter !== 'SHOW_ALL' && cat.id !== catFilter) continue;

    var matchedItems = [];
    for (var i = 0; i < cat.items.length; i++) {
      var it = cat.items[i];
      if (it.visible === false) continue;
      matchedItems.push(it);
    }

    if (!matchedItems.length) continue;

    var rowsHtml = matchedItems.map(function (item) {
      var qty = getCartItemQty(item.id);
      var isRange = item.maxPrice != null && Number(item.maxPrice) > Number(item.minPrice);
      var isPerSqFt = !!item.unitLabel;
      var discPct = getCustomerEffectiveDiscountPct(item);
      var priceHtml = formatPriceHtml(item.minPrice, item.maxPrice, item.unitLabel, discPct);

      var actionHtml = qty > 0
        ? '<div class="qty-stepper">' +
            '<button type="button" data-cart-action="dec" data-item-id="' + esc(item.id) + '" aria-label="Decrease">−</button>' +
            '<span>' + qty + '</span>' +
            '<button type="button" data-cart-action="inc" data-item-id="' + esc(item.id) + '" aria-label="Increase">+</button>' +
          '</div>'
        : '<button type="button" class="add-btn" data-cart-action="inc" data-item-id="' + esc(item.id) + '">+ Add</button>';

      var codeHelpType = detectItemCodeHelpType(item.name);
      var infoBadgeHtml = codeHelpType
        ? '<button type="button" class="info-q-badge" data-item-code-help="' + esc(codeHelpType) + '" data-item-code-name="' + esc(item.name) + '" aria-label="Meaning of short codes">?</button>'
        : '';

      return (
        '<div class="item-row">' +
          '<div class="item-info">' +
            '<div class="item-name">' + esc(item.name) + infoBadgeHtml + '</div>' +
            '<div class="item-meta">' +
              (item.showPriceTag !== false ? '<span class="item-price">' + priceHtml + '</span>' : '') +
              (item.showServiceTag !== false && item.service ? '<span class="royal-badge" style="padding:1px 7px;font-size:10.5px;">' + esc(item.service) + '</span>' : '') +
              (item.showNoteTag !== false ? (
                (item.customNote && String(item.customNote).trim())
                  ? '<span class="range-note">' + esc(String(item.customNote).trim()) + '</span>'
                  : (isPerSqFt ? '<span class="range-note">Measured in sq. ft. at pickup</span>' : '')
              ) : '') +
            '</div>' +
            (isRange
              ? '<div style="margin-top:3px;font-size:10.5px;font-weight:700;color:var(--muted);line-height:1.3;">ℹ️ Final rate confirmed by staff after checking piece (weight &amp; dirt level)</div>'
              : '') +
            (/bean\s*bag/i.test(String(item.name || ''))
              ? '<div class="item-guideline-pill">🫘 Remove all beans — empty bag/cover only</div>'
              : '') +
          '</div>' +
          actionHtml +
        '</div>'
      );
    }).join('');

    htmlParts.push(
      '<div class="category-block">' +
        '<div class="category-header">' +
          '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
            '<span class="cat-hdr-icon">' + getCategoryIconSvg(cat.id, 18) + '</span>' +
            '<h3 style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(cat.name) + '</h3>' +
          '</div>' +
          '<span style="font-size:11px;color:#93C5FD;font-weight:700;">' + matchedItems.length + ' items</span>' +
        '</div>' +
        ((cat.id === 'cat_upholstery' || /upholstery/i.test(String(cat.name || '')))
          ? '<div class="cat-guideline-strip">🏠 <strong>Onsite Home Wash:</strong> Team comes to your home • Drying takes time • Please keep space ready (shifting to balcony/sun is customer&rsquo;s responsibility).</div>'
          : '') +
        rowsHtml +
      '</div>'
    );
  }

  if (!htmlParts.length) {
    container.innerHTML =
      '<div class="card" style="text-align:center;margin-top:16px;padding:24px;">' +
        '<div style="font-weight:800;margin-bottom:4px;">No matching garments found</div>' +
        '<div style="font-size:12.5px;color:var(--muted);">Try clearing your search or switching the service filter chip.</div>' +
      '</div>';
  } else {
    container.innerHTML = htmlParts.join('');
  }
}

/* =========================================================
   CART, DISTANCE DELIVERY FEE & WHATSAPP CHECKOUT
   ========================================================= */
function isCartObjectMap(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return false;
  var ks = Object.keys(c);
  for (var i = 0; i < ks.length; i++) {
    var v = c[ks[i]];
    if (v && typeof v === 'object' && v.qty != null) return true;
  }
  return false;
}

function normalizeCartState(rawCart) {
  var out = {};
  if (!rawCart || typeof rawCart !== 'object') return out;
  var keys = Object.keys(rawCart);
  for (var i = 0; i < keys.length; i++) {
    var id = keys[i];
    var val = rawCart[id];
    if (val && typeof val === 'object' && val.qty != null) {
      var q = Number(val.qty || 0);
      if (q > 0) {
        var liveCatMatch = findCatalogItem(val.itemId || id);
        var liveEffDisc = getCustomerEffectiveDiscountPct(liveCatMatch ? liveCatMatch.item : val);
        out[id] = {
          itemId: val.itemId || id,
          name: String(val.name || ''),
          categoryName: String(val.categoryName || ''),
          service: String(val.service || 'Dry Clean'),
          unitLabel: String(val.unitLabel || ''),
          qty: q,
          minPrice: Number(val.minPrice || 0),
          maxPrice: (val.maxPrice != null && Number(val.maxPrice) > Number(val.minPrice || 0)) ? Number(val.maxPrice) : null,
          discountPct: liveEffDisc,
          lockedAt: val.lockedAt || new Date().toISOString()
        };
      }
    } else {
      var numQty = Number(val || 0);
      if (numQty > 0) {
        var found = findCatalogItem(id);
        if (found) {
          var it = found.item;
          var isRng = it.maxPrice != null && Number(it.maxPrice) > Number(it.minPrice);
          out[id] = {
            itemId: it.id,
            name: it.name,
            categoryName: found.category.name,
            service: it.service,
            unitLabel: it.unitLabel || '',
            qty: numQty,
            minPrice: Number(it.minPrice),
            maxPrice: isRng ? Number(it.maxPrice) : null,
            discountPct: getCustomerEffectiveDiscountPct(it),
            lockedAt: new Date().toISOString()
          };
        }
      }
    }
  }
  return out;
}

function getCartItemQty(itemId) {
  var entry = state.cart[itemId];
  if (!entry) return 0;
  if (typeof entry === 'object') return Number(entry.qty || 0);
  return Number(entry || 0);
}

function updateCartQty(itemId, delta) {
  state.cart = normalizeCartState(state.cart);
  var cur = state.cart[itemId];
  var curQty = cur ? Number(cur.qty || 0) : 0;
  var next = curQty + Number(delta || 0);

  if (next <= 0) {
    delete state.cart[itemId];
  } else if (cur && typeof cur === 'object') {
    cur.qty = next;
  } else {
    var found = findCatalogItem(itemId);
    if (!found) return;
    var it = found.item;
    var isRng = it.maxPrice != null && Number(it.maxPrice) > Number(it.minPrice);
    state.cart[itemId] = {
      itemId: it.id,
      name: it.name,
      categoryName: found.category.name,
      service: it.service,
      unitLabel: it.unitLabel || '',
      qty: next,
      minPrice: Number(it.minPrice),
      maxPrice: isRng ? Number(it.maxPrice) : null,
      discountPct: getCustomerEffectiveDiscountPct(it),
      lockedAt: new Date().toISOString()
    };
  }

  writeJSON(KEYS.CART, state.cart);
  updateCartBadge();
  renderCatalog();
  if (document.getElementById('tab-cart').classList.contains('active')) renderCart();
}

function calcExpressChargeForAmount(amount, pct) {
  var amt = Number(amount || 0);
  if (amt <= 0) return 0;
  var ratePct = Number(pct != null ? pct : (state.settings.expressSurchargePct != null ? state.settings.expressSurchargePct : 30));
  var computed = Math.round((amt * ratePct) / 100);
  return computed < 50 ? 50 : computed;
}

function computeCartTotals(cartItemsList, deliveryType, deliveryFeeOverride) {
  var mrpMin = 0;
  var mrpMax = 0;
  var baseMin = 0;
  var baseMax = 0;
  var hasRange = false;

  for (var i = 0; i < cartItemsList.length; i++) {
    var row = cartItemsList[i];
    var dPct = Number(row.discountPct || 0);
    var origMin = Number(row.minPrice || 0);
    var origMax = (row.maxPrice != null && Number(row.maxPrice) > origMin) ? Number(row.maxPrice) : origMin;

    var unitMin = row.confirmedUnitPrice != null ? Number(row.confirmedUnitPrice) : getDiscountedPrice(origMin, dPct);
    var unitMax = row.confirmedUnitPrice != null ? Number(row.confirmedUnitPrice) : getDiscountedPrice(origMax, dPct);

    if (row.confirmedUnitPrice == null && ((row.maxPrice != null && Number(row.maxPrice) > origMin) || row.unitLabel)) {
      hasRange = true;
    }
    var q = Number(row.qty || 1);
    mrpMin += (row.confirmedUnitPrice != null ? unitMin : origMin) * q;
    mrpMax += (row.confirmedUnitPrice != null ? unitMax : origMax) * q;
    baseMin += unitMin * q;
    baseMax += unitMax * q;
  }

  var discountMin = Math.max(0, mrpMin - baseMin);
  var discountMax = Math.max(0, mrpMax - baseMax);

  var pct = deliveryType === 'Express' ? Number(state.settings.expressSurchargePct != null ? state.settings.expressSurchargePct : 30) : 0;
  var surchargeMin = deliveryType === 'Express' ? calcExpressChargeForAmount(baseMin, pct) : 0;
  var surchargeMax = deliveryType === 'Express' ? calcExpressChargeForAmount(baseMax, pct) : 0;

  var delFee = 0;
  if (deliveryFeeOverride != null) {
    delFee = Number(deliveryFeeOverride || 0);
  } else {
    var cust = getCurrentCustomer();
    var addr = getActiveAddress(cust);
    delFee = getAddressDeliveryInfo(addr).fee;
  }

  return {
    mrpMin: mrpMin,
    mrpMax: mrpMax,
    discountMin: discountMin,
    discountMax: discountMax,
    baseMin: baseMin,
    baseMax: baseMax,
    surchargePct: pct,
    surchargeMin: surchargeMin,
    surchargeMax: surchargeMax,
    deliveryFee: delFee,
    totalMin: baseMin + surchargeMin + delFee,
    totalMax: baseMax + surchargeMax + delFee,
    hasRange: hasRange
  };
}

function renderCart() {
  var cust = getCurrentCustomer();
  var addr = getActiveAddress(cust);
  var delInfo = getAddressDeliveryInfo(addr);
  state.cart = normalizeCartState(state.cart);
  var itemIds = Object.keys(state.cart).filter(function (id) { return getCartItemQty(id) > 0; });

  var emptyEl = document.getElementById('cart-empty-state');
  var filledEl = document.getElementById('cart-filled-state');

  if (!itemIds.length) {
    emptyEl.style.display = 'block';
    filledEl.style.display = 'none';
    return;
  }

  emptyEl.style.display = 'none';
  filledEl.style.display = 'block';
  var cartItemsPreviewList = itemIds.map(function (id) { return state.cart[id]; }).filter(Boolean);
  var cartUphMode = getOrderUpholsteryKind(cartItemsPreviewList);
  document.getElementById('cart-address-display').textContent = (addr && addr.text) ? (addr.label + ': ' + addr.text) : 'Location will be pinned when placing order';
  var cartDistEl = document.getElementById('cart-distance-display');
  var cartSubmitBtn = document.getElementById('submit-whatsapp-order-btn');
  var cartPickupToggleWrap = document.getElementById('cart-pickup-mode-toggle');
  if (cartPickupToggleWrap) {
    cartPickupToggleWrap.style.display = (cartUphMode === 'upholstery_only') ? 'none' : '';
  }
  if (delInfo.outOfRange) {
    cartDistEl.style.color = 'var(--red)';
    cartDistEl.textContent = '🚫 ' + delInfo.label;
    if (cartSubmitBtn) {
      cartSubmitBtn.disabled = true;
      cartSubmitBtn.textContent = '🚫 Service Unavailable (Outside ' + delInfo.maxKm + ' km Range)';
    }
  } else {
    cartDistEl.style.color = 'var(--royal-deep)';
    cartDistEl.textContent = delInfo.label;
    if (cartSubmitBtn) {
      cartSubmitBtn.disabled = false;
      if (cartUphMode === 'upholstery_only') {
        cartSubmitBtn.textContent = '🛋️ Request Upholstery Booking';
      } else if (cartUphMode === 'mixed') {
        cartSubmitBtn.textContent = (state.pickupMode === 'scheduled') ? '📅 Schedule Pickup & Upholstery Booking' : '✓ Place Pickup & Booking Order';
      } else {
        cartSubmitBtn.textContent = (state.pickupMode === 'scheduled') ? '📅 Schedule Pickup Order' : '✓ Place Pickup Order';
      }
    }
    syncPickupScheduleUI();
    if (cartUphMode === 'upholstery_only') {
      var cbBox = document.getElementById('cart-schedule-picker-box');
      if (cbBox) cbBox.style.display = 'none';
    }
  }

  state.cart = normalizeCartState(state.cart);
  var snapshotItems = [];
  var listHtml = [];

  for (var i = 0; i < itemIds.length; i++) {
    var cEntry = state.cart[itemIds[i]];
    if (!cEntry || Number(cEntry.qty || 0) <= 0) continue;
    var qty = Number(cEntry.qty);
    var isRange = cEntry.maxPrice != null && Number(cEntry.maxPrice) > Number(cEntry.minPrice);

    snapshotItems.push({
      itemId: cEntry.itemId || itemIds[i],
      name: cEntry.name,
      categoryName: cEntry.categoryName,
      service: cEntry.service,
      unitLabel: cEntry.unitLabel || '',
      qty: qty,
      minPrice: Number(cEntry.minPrice),
      maxPrice: isRange ? Number(cEntry.maxPrice) : null,
      discountPct: Number(cEntry.discountPct || 0),
      confirmedUnitPrice: null
    });

    listHtml.push(
      '<div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;">' +
        '<div style="min-width:0;flex:1;">' +
          '<div style="font-size:14px;font-weight:800;">' + esc(cEntry.name) + (detectItemCodeHelpType(cEntry.name) ? '<button type="button" class="info-q-badge" data-item-code-help="' + esc(detectItemCodeHelpType(cEntry.name)) + '" data-item-code-name="' + esc(cEntry.name) + '" aria-label="Code info">?</button>' : '') + '</div>' +
          '<div style="font-size:11.5px;color:var(--muted);">' + esc(cEntry.categoryName) + ' • ' + esc(cEntry.service) + '</div>' +
          '<div style="font-size:13px;font-weight:800;margin-top:3px;">' +
            formatPriceHtml(cEntry.minPrice, cEntry.maxPrice, cEntry.unitLabel, cEntry.discountPct) + ' × ' + qty +
            (isRange ? ' <span class="range-note">Range</span>' : '') +
            (cEntry.unitLabel ? ' <span class="range-note">sq. ft.</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="qty-stepper">' +
          '<button type="button" data-cart-action="dec" data-item-id="' + esc(cEntry.itemId || itemIds[i]) + '">−</button>' +
          '<span>' + qty + '</span>' +
          '<button type="button" data-cart-action="inc" data-item-id="' + esc(cEntry.itemId || itemIds[i]) + '">+</button>' +
        '</div>' +
      '</div>'
    );
  }

  document.getElementById('cart-items-list').innerHTML = listHtml.join('');

  var totals = computeCartTotals(snapshotItems, state.deliveryType, delInfo.fee);
  var subtotalStr = totals.hasRange
    ? (formatINR(totals.baseMin) + ' – ' + formatINR(totals.baseMax))
    : formatINR(totals.baseMin);
  var totalStr = totals.hasRange
    ? (formatINR(totals.totalMin) + ' – ' + formatINR(totals.totalMax) + ' (Est.)')
    : formatINR(totals.totalMin);

  var distText = delInfo.distanceKm != null ? ('Distance Delivery (' + delInfo.distanceKm.toFixed(2) + ' km)') : 'Distance Delivery';
  var feeStr = delInfo.fee === 0 ? 'FREE (₹0)' : ('+' + formatINR(delInfo.fee));

  var billRows = [];
  if (totals.discountMin > 0 || totals.discountMax > 0) {
    var mrpStr = totals.hasRange ? (formatINR(totals.mrpMin) + ' – ' + formatINR(totals.mrpMax)) : formatINR(totals.mrpMin);
    var saveStr = totals.hasRange && totals.discountMax !== totals.discountMin
      ? (formatINR(totals.discountMin) + ' – ' + formatINR(totals.discountMax))
      : formatINR(totals.discountMin);
    billRows.push('<div style="display:flex;justify-content:space-between;color:var(--muted);"><span>Items Total (MRP)</span><span style="text-decoration:line-through;">' + mrpStr + '</span></div>');
    billRows.push('<div style="display:flex;justify-content:space-between;color:var(--green);font-weight:800;"><span>Sakura Discount</span><strong>−' + saveStr + '</strong></div>');
  }
  billRows.push('<div style="display:flex;justify-content:space-between;"><span>Items Subtotal</span><strong>' + subtotalStr + '</strong></div>');
  billRows.push('<div style="display:flex;justify-content:space-between;color:var(--royal-deep);"><span>' + distText + '</span><strong>' + feeStr + '</strong></div>');
  if (state.deliveryType === 'Express') {
    var surStr = totals.hasRange
      ? (formatINR(totals.surchargeMin) + ' – ' + formatINR(totals.surchargeMax))
      : formatINR(totals.surchargeMin);
    billRows.push(
      '<div style="display:flex;justify-content:space-between;color:var(--royal-deep);"><span>Express Delivery (+' + totals.surchargePct + '%)</span><strong>+' + surStr + '</strong></div>'
    );
  }
  billRows.push(
    '<div style="display:flex;justify-content:space-between;padding-top:8px;border-top:1px solid var(--border);font-size:15px;"><strong>Estimated Total</strong><strong>' + totalStr + '</strong></div>'
  );

  document.getElementById('cart-bill-breakdown').innerHTML = billRows.join('');
  document.getElementById('cart-range-disclaimer').style.display = totals.hasRange ? 'block' : 'none';
}

function buildWhatsAppOrderUrl(order) {
  var delFee = Number(order.deliveryFee || 0);
  var distStr = order.distanceKm != null ? (Number(order.distanceKm).toFixed(2) + ' km') : 'N/A';
  var feeLine = delFee === 0 ? ('FREE (' + distStr + ')') : ('₹' + delFee + ' (' + distStr + ')');

  var placedFmt = order.createdAt
    ? new Date(order.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : 'N/A';
  var offlineFlag = order.bookedOffline ? 'Yes (Offline)' : 'No (Online)';
  var reachedIso = order.receivedAt || (!order.bookedOffline ? order.createdAt : new Date().toISOString());
  var reachedFmt = new Date(reachedIso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

  var lines = [
    '*SAKURA DRY CLEANERS — NEW PICKUP ORDER*',
    'Order ID: *' + order.orderId + '*',
    'Order Placed At: *' + placedFmt + '*',
    'Booked Offline: *' + offlineFlag + '*',
    'Reached You At: *' + reachedFmt + '*',
    'Customer: *' + order.customerName + '*',
    'Phone: ' + order.customerPhone,
    'Delivery Speed: *' + order.deliveryType + ' Delivery*',
    'Distance & Delivery Charge: *' + feeLine + '*',
    'Address (' + order.addressLabel + '): ' + order.addressText
  ];
  if (order.mapsUrl) lines.push('Google Maps Pin: ' + order.mapsUrl);
  if (order.note) lines.push('Pickup Note: ' + order.note);
  lines.push('');

  if (order.items && order.items.length > 0) {
    lines.push('*Garments / Services:*');
    for (var i = 0; i < order.items.length; i++) {
      var it = order.items[i];
      var unitText = it.confirmedUnitPrice != null
        ? (formatINR(it.confirmedUnitPrice) + ' (Confirmed)')
        : formatPriceDisplay(it.minPrice, it.maxPrice, it.unitLabel, it.discountPct);
      lines.push((i + 1) + '. ' + it.name + ' [' + it.service + '] × ' + it.qty + ' — ' + unitText);
    }
    var totals = computeCartTotals(order.items, order.deliveryType, delFee);
    var totText = totals.hasRange
      ? (formatINR(totals.totalMin) + ' – ' + formatINR(totals.totalMax) + ' (Est.)')
      : formatINR(totals.totalMin);
    lines.push('');
    lines.push('*Estimated Total (incl. Delivery):* ' + totText);
  } else {
    lines.push('*Service:* Instant Doorstep Pickup (Items itemized at pickup)');
  }
  lines.push('');
  lines.push('Shop Location: ' + state.settings.address);

  var waPhone = String(state.settings.whatsappNumber || '919350726785').replace(/\D/g, '');
  return 'https://wa.me/' + waPhone + '?text=' + encodeURIComponent(lines.join('\n'));
}

function playSakuraConfirmChime() {
  try {
    if (navigator.vibrate) navigator.vibrate(40);
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    var ctx = new AC();
    var now = ctx.currentTime;
    var notes = [783.99, 1046.50]; // Clean, soft crystalline G5 -> C6 chime
    for (var i = 0; i < notes.length; i++) {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[i], now + i * 0.085);
      gain.gain.setValueAtTime(0.001, now + i * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.085 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.085 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.085);
      osc.stop(now + i * 0.085 + 0.30);
    }
  } catch (e) {}
}

function showOrderConfirmedOverlay(orderId, deliveryType, deliveryFee, upholsteryMode, scheduledLabel) {
  var ov = document.getElementById('order-confirm-overlay');
  var hl = document.getElementById('confirm-overlay-headline');
  var pill = document.getElementById('confirm-overlay-pill');
  var tag = document.getElementById('confirm-overlay-tagline');
  var isUphOnly = upholsteryMode === 'upholstery_only';
  var isMixed = upholsteryMode === 'mixed';
  var isSched = !!scheduledLabel;
  if (hl) {
    hl.textContent = isUphOnly
      ? 'Booking Requested!'
      : (isMixed ? 'Pickup & Booking Requested!' : (isSched ? 'Pickup Scheduled!' : 'Pickup Confirmed!'));
  }
  if (pill) {
    pill.textContent = isUphOnly
      ? (orderId + ' • Booking Requested • Onsite Upholstery (2-Member Team)')
      : (orderId + (isMixed ? ' • Pickup + Upholstery Booking' : '') + (isSched ? (' • 📅 ' + scheduledLabel) : '') + ' • ' + (deliveryType || 'Standard') + ' • ' + (Number(deliveryFee || 0) === 0 ? 'Free Delivery' : ('₹' + Number(deliveryFee) + ' Delivery')));
  }
  if (tag) {
    if (isUphOnly) {
      tag.textContent = 'Booking Requested! Your onsite upholstery slot will be assigned as soon as available. A 2-member specialist team will visit your home with a 1-hour prior alert.';
    } else if (isMixed) {
      tag.textContent = 'Your garment pickup is requested' + (isSched ? (' for ' + scheduledLabel) : '') + ', and your onsite upholstery booking has been logged separately in the same order.';
    } else if (isSched) {
      tag.textContent = 'Your doorstep pickup is scheduled for ' + scheduledLabel + '. Our Sakura rider will arrive during your chosen time slot.';
    } else {
      tag.textContent = (deliveryType === 'Express')
        ? 'Sit back & relax — our Sakura rider is on priority dispatch for your doorstep pickup.'
        : 'Sit back & relax — our Sakura rider is getting ready for your doorstep pickup.';
    }
  }
  playSakuraConfirmChime();
  if (ov) {
    ov.classList.add('open');
    ov.onclick = function () {
      ov.classList.remove('open');
    };
  }
}

var pendingPickupBookingPayload = null;
var pendingBookingGpsPayload = null;

function isOnsiteUpholsteryCartEntry(entry) {
  if (!entry) return false;
  var nm = String(entry.name || '');
  if (/sofa\s*cover/i.test(nm)) return false;
  if (/sofa|mattress|carpet/i.test(nm)) return true;
  if (String(entry.categoryId || '') === 'cat_upholstery' || String(entry.service || '').toLowerCase() === 'upholstery') {
    return true;
  }
  return false;
}

function openPrePickupInstructionsGate(isInstantPickup, noteText, onAfterConfirm, verifiedGpsFix) {
  pendingPickupBookingPayload = {
    isInstantPickup: !!isInstantPickup,
    noteText: String(noteText || ''),
    onAfterConfirm: typeof onAfterConfirm === 'function' ? onAfterConfirm : null,
    verifiedGpsFix: verifiedGpsFix || null
  };

  var hasOnsiteUpholstery = false;
  var hasBeanBag = false;
  var hasNormalGarments = !!isInstantPickup;

  if (!isInstantPickup && state.cart && typeof state.cart === 'object') {
    var cIds = Object.keys(state.cart);
    for (var i = 0; i < cIds.length; i++) {
      var ce = state.cart[cIds[i]];
      if (!ce || !(Number(ce.qty) > 0)) continue;
      if (isOnsiteUpholsteryCartEntry(ce)) {
        hasOnsiteUpholstery = true;
      } else {
        hasNormalGarments = true;
      }
      if (/bean\s*bag/i.test(String(ce.name || ''))) {
        hasBeanBag = true;
      }
    }
  }
  if (!hasOnsiteUpholstery && !hasBeanBag) hasNormalGarments = true;

  var cDamage = document.getElementById('inst-card-damage');
  var cPockets = document.getElementById('inst-card-pockets');
  var cPack = document.getElementById('inst-card-pack');
  var cUph = document.getElementById('inst-card-upholstery');
  var cBean = document.getElementById('inst-card-beanbag');
  var agreeTxt = document.getElementById('pickup-instructions-agree-text');
  var titleEl = document.getElementById('pickup-inst-modal-title');

  if (cDamage) cDamage.style.display = 'flex';
  if (cPockets) cPockets.style.display = hasNormalGarments ? 'flex' : 'none';
  if (cPack) cPack.style.display = hasNormalGarments ? 'flex' : 'none';
  if (cUph) cUph.style.display = hasOnsiteUpholstery ? 'flex' : 'none';
  if (cBean) cBean.style.display = hasBeanBag ? 'flex' : 'none';

  if (titleEl) {
    titleEl.textContent = (hasOnsiteUpholstery && !hasNormalGarments)
      ? '🛋️ Onsite Upholstery Guidelines'
      : '📋 Important Service Guidelines';
  }
  if (agreeTxt) {
    if (hasOnsiteUpholstery && !hasNormalGarments) {
      agreeTxt.textContent = 'I understand this is onsite home wash, takes time to dry, and I will keep space ready (and arrange shifting if outside/sun wash is needed).';
    } else if (hasBeanBag && hasOnsiteUpholstery) {
      agreeTxt.textContent = 'I have checked pockets/damage, packed clothes, emptied bean bag beans, and agree to onsite upholstery space & drying guidelines.';
    } else if (hasBeanBag) {
      agreeTxt.textContent = 'I have removed all beans from the bean bag (empty bag only), checked pockets/damage, and packed my items securely.';
    } else if (hasOnsiteUpholstery) {
      agreeTxt.textContent = 'I have checked pockets/packed clothes AND agree to onsite upholstery drying & space/shifting guidelines.';
    } else {
      agreeTxt.textContent = 'I have checked all pockets, inspected existing wear & tear, and packed my garments securely.';
    }
  }

  var cb = document.getElementById('pickup-instructions-agree-cb');
  var btn = document.getElementById('confirm-pickup-instructions-btn');
  if (cb) cb.checked = false;
  if (btn) btn.disabled = true;
  openModal('modal-pickup-instructions');
}

var bookingModalPinCoords = null;

function syncBookingGateConfirmState() {
  var confirmBtn = document.getElementById('booking-gps-confirm-btn');
  var addrInp = document.getElementById('booking-gps-address-input');
  if (!confirmBtn) return;
  var hasPin = !!(bookingModalPinCoords && bookingModalPinCoords.lat != null && bookingModalPinCoords.lng != null);
  var outRange = false;
  if (hasPin) {
    var dKm = computeDistanceKm(state.settings.shopLat, state.settings.shopLng, bookingModalPinCoords.lat, bookingModalPinCoords.lng);
    outRange = calculateDeliveryCharge(dKm).outOfRange;
  }
  var hasAddr = !!(addrInp && addrInp.value.trim().length >= 3);
  confirmBtn.disabled = !(hasPin && !outRange && hasAddr);
}

function updateBookingGatePinBanner(lat, lng) {
  bookingModalPinCoords = { lat: Number(lat), lng: Number(lng), accuracy: 20, source: 'map_pin' };
  var dKm = computeDistanceKm(state.settings.shopLat, state.settings.shopLng, lat, lng);
  var info = calculateDeliveryCharge(dKm);
  var st = document.getElementById('booking-gps-status');
  if (st) {
    if (info.outOfRange) {
      st.className = 'pin-status-pill';
      st.style.borderColor = 'var(--red)';
      st.style.color = 'var(--red)';
      st.textContent = '🚫 Outside service area (' + dKm.toFixed(2) + ' km • max ' + info.maxKm + ' km).';
    } else {
      st.className = 'pin-status-pill pinned';
      st.style.borderColor = '';
      st.style.color = '';
      st.textContent = '✓ Pinned (' + Number(lat).toFixed(5) + ', ' + Number(lng).toFixed(5) + ') • ' + info.label;
    }
  }
  syncBookingGateConfirmState();
}

function showInteractiveBookingPinModal(errorMsg, isBlocked) {
  var cust = getCurrentCustomer();
  var addr = getActiveAddress(cust);
  var addrInp = document.getElementById('booking-gps-address-input');
  var lblSel = document.getElementById('booking-gps-label-select');
  var st = document.getElementById('booking-gps-status');
  var settingsBtn = document.getElementById('booking-gps-settings-btn');
  var retryBtn = document.getElementById('booking-gps-retry-btn');

  if (retryBtn) {
    retryBtn.disabled = false;
    retryBtn.innerHTML = sakuraDropPinHtml(13) + ' Locate Me (GPS)';
  }
  if (settingsBtn) {
    var isNativeApk = (typeof isRunningAsNativeApk === 'function') && isRunningAsNativeApk();
    settingsBtn.style.display = (isBlocked && isNativeApk) ? 'block' : 'none';
  }
  if (addrInp && !addrInp.value.trim() && addr && addr.text) {
    addrInp.value = addr.text;
  }
  if (lblSel && addr && addr.label) {
    lblSel.value = addr.label;
  }

  var hasSaved = !!(addr && addr.lat != null && addr.lng != null);
  var startLat = (bookingModalPinCoords && bookingModalPinCoords.lat != null)
    ? bookingModalPinCoords.lat
    : (hasSaved ? Number(addr.lat) : state.settings.shopLat);
  var startLng = (bookingModalPinCoords && bookingModalPinCoords.lng != null)
    ? bookingModalPinCoords.lng
    : (hasSaved ? Number(addr.lng) : state.settings.shopLng);
  if (!bookingModalPinCoords && hasSaved) {
    bookingModalPinCoords = { lat: Number(addr.lat), lng: Number(addr.lng), accuracy: 25, source: 'saved_pin' };
  }

  openModal('modal-booking-gps-gate');
  setTimeout(function () {
    try {
      initInteractiveMap('booking-gps-map-box', startLat, startLng, !!(bookingModalPinCoords && bookingModalPinCoords.lat != null), function (lat, lng) {
        updateBookingGatePinBanner(lat, lng);
      }, { allowManualTap: true });
    } catch (e) {}
    if (errorMsg && st) {
      st.className = 'pin-status-pill';
      st.style.borderColor = 'var(--red)';
      st.style.color = 'var(--red)';
      st.textContent = errorMsg;
    } else if (bookingModalPinCoords && bookingModalPinCoords.lat != null) {
      updateBookingGatePinBanner(bookingModalPinCoords.lat, bookingModalPinCoords.lng);
    } else if (st) {
      st.className = 'pin-status-pill';
      st.style.borderColor = '';
      st.style.color = '';
      st.textContent = 'Tap "Locate Me (GPS)" or tap directly on the map to pin your doorstep.';
    }
    syncBookingGateConfirmState();
  }, 90);
}

function proceedAfterVerifiedBookingGps(fix, payload, overrideAddrText, overrideLabel) {
  var cust = getCurrentCustomer();
  var addr = getActiveAddress(cust);
  if (cust) {
    cust.addresses = Array.isArray(cust.addresses) ? cust.addresses : [];
    if (!addr) {
      var newId = 'addr_' + Date.now();
      addr = {
        id: newId,
        label: overrideLabel || 'Home',
        text: overrideAddrText || 'Pinned Location',
        lat: fix.lat,
        lng: fix.lng,
        mapsUrl: 'https://maps.google.com/?q=' + fix.lat + ',' + fix.lng,
        gpsVerifiedAt: new Date().toISOString()
      };
      cust.addresses.unshift(addr);
      cust.activeAddressId = newId;
    } else {
      if (overrideLabel) addr.label = overrideLabel;
      if (overrideAddrText) addr.text = overrideAddrText;
      addr.lat = fix.lat;
      addr.lng = fix.lng;
      addr.mapsUrl = 'https://maps.google.com/?q=' + fix.lat + ',' + fix.lng;
      addr.gpsVerifiedAt = new Date().toISOString();
    }
    writeJSON(KEYS.CUSTOMERS, state.customers);
    pushCustomerToCloud(cust);
    refreshCustomerUI();
  }
  bookingModalPinCoords = null;
  pendingBookingGpsPayload = null;
  closeModal('modal-booking-gps-gate');
  if (payload) {
    openPrePickupInstructionsGate(
      payload.isInstantPickup,
      payload.noteText,
      payload.onAfterConfirm,
      fix
    );
  }
}

function runBookingLiveGpsCheck(isSilentFirstAttempt) {
  var st = document.getElementById('booking-gps-status');
  var retryBtn = document.getElementById('booking-gps-retry-btn');
  var settingsBtn = document.getElementById('booking-gps-settings-btn');
  if (settingsBtn) settingsBtn.style.display = 'none';
  if (!isSilentFirstAttempt) {
    if (st) {
      st.className = 'pin-status-pill';
      st.style.borderColor = '';
      st.style.color = '';
      st.textContent = '🛰️ Fetching live GPS... Please keep Location/GPS turned ON.';
    }
    if (retryBtn) { retryBtn.disabled = true; retryBtn.textContent = '🛰️ Locating...'; }
  }

  acquireDeviceGpsOnce(
    function (fix) {
      if (retryBtn) {
        retryBtn.disabled = false;
        retryBtn.innerHTML = sakuraDropPinHtml(13) + ' Locate Me (GPS)';
      }
      if (!fix || fix.lat == null || fix.lng == null || fix.source === 'network') {
        showInteractiveBookingPinModal('⚠️ GPS unavailable — tap directly on the map or turn ON GPS.', false);
        return;
      }
      var liveDist = computeDistanceKm(state.settings.shopLat, state.settings.shopLng, fix.lat, fix.lng);
      var liveDelInfo = calculateDeliveryCharge(liveDist);
      if (liveDelInfo.outOfRange) {
        showInteractiveBookingPinModal('🚫 Out of service area: Your GPS is ' + liveDist.toFixed(2) + ' km away (max ' + liveDelInfo.maxKm + ' km).', false);
        return;
      }

      var curCust = getCurrentCustomer();
      var savedAddr = getActiveAddress(curCust);
      var hasCompleteAddr = !!(savedAddr && savedAddr.lat != null && savedAddr.lng != null && String(savedAddr.text || '').trim().length >= 3);
      if (isSilentFirstAttempt && hasCompleteAddr) {
        proceedAfterVerifiedBookingGps(fix, pendingBookingGpsPayload);
        return;
      }

      bookingModalPinCoords = { lat: Number(fix.lat), lng: Number(fix.lng), accuracy: fix.accuracy || 20, source: 'gps' };
      var m = document.getElementById('modal-booking-gps-gate');
      if (m && m.classList.contains('open')) {
        var inst = mapInstances['booking-gps-map-box'];
        if (inst && inst.setPin) inst.setPin(fix.lat, fix.lng, true);
        else updateBookingGatePinBanner(fix.lat, fix.lng);
      } else {
        showInteractiveBookingPinModal('', false);
      }
    },
    function (err) {
      var isDenied = !!(err && err.code === 1);
      var errTxt = isDenied
        ? 'Location permission blocked — allow in Settings or tap directly on the map to pin your doorstep.'
        : 'GPS is OFF — turn ON GPS or tap directly on the map to drop your pin.';
      showInteractiveBookingPinModal(errTxt, isDenied);
    },
    { allowNetworkFallback: false, strictGpsOnly: true, userInitiated: true }
  );
}

function openBookingLiveGpsGate(isInstantPickup, noteText, onAfterConfirm) {
  pendingBookingGpsPayload = {
    isInstantPickup: !!isInstantPickup,
    noteText: String(noteText || ''),
    onAfterConfirm: typeof onAfterConfirm === 'function' ? onAfterConfirm : null
  };
  bookingModalPinCoords = null;

  var cust = getCurrentCustomer();
  var addr = getActiveAddress(cust);
  var hasPinnedAddr = !!(addr && addr.lat != null && addr.lng != null && String(addr.text || '').trim().length >= 3);

  if (!hasPinnedAddr) {
    var addrInp = document.getElementById('booking-gps-address-input');
    if (addrInp) addrInp.value = (addr && addr.text) ? addr.text : '';
    showInteractiveBookingPinModal('', false);
    return;
  }

  var cached = window.__sakuraLastGpsFix;
  if (cached && cached.lat != null && cached.lng != null && cached.source !== 'network' && (Date.now() - Number(cached.ts || 0)) < 120000) {
    var dKm = computeDistanceKm(state.settings.shopLat, state.settings.shopLng, cached.lat, cached.lng);
    var dInfo = calculateDeliveryCharge(dKm);
    if (!dInfo.outOfRange) {
      proceedAfterVerifiedBookingGps(cached, pendingBookingGpsPayload);
      return;
    }
  }

  runBookingLiveGpsCheck(true);
}

function createAndDispatchOrder(isInstantPickup, noteText, skipInstructionsGate, onDispatched, verifiedGpsFix) {
  if (state.settings && state.settings.bookingOpen === false) {
    showToast(state.settings.bookingClosedMsg || 'Bookings are temporarily paused.');
    return;
  }
  var cust = getCurrentCustomer();
  var addr = getActiveAddress(cust);
  if (!cust) {
    showToast('Please log in first.');
    return;
  }
  if (isPhoneBlocked(cust.phone)) {
    showToast('This number is temporarily restricted. Please contact Sakura Dry Cleaners.');
    return;
  }
  try {
    var lastOrdTs = Number(localStorage.getItem(LAST_ORDER_COOLDOWN_KEY) || 0);
    var elapsedMs = Date.now() - lastOrdTs;
    if (lastOrdTs > 0 && elapsedMs >= 0 && elapsedMs < ORDER_COOLDOWN_MS) {
      var waitSec = Math.ceil((ORDER_COOLDOWN_MS - elapsedMs) / 1000);
      showToast('Please wait ' + waitSec + 's before placing another pickup request.');
      return;
    }
  } catch (e) {}
  state.cart = normalizeCartState(state.cart);
  var cartIds = Object.keys(state.cart).filter(function (id) { return getCartItemQty(id) > 0; });
  var snapshotItems = [];
  for (var i = 0; i < cartIds.length; i++) {
    var cEntry = state.cart[cartIds[i]];
    if (!cEntry) continue;
    var isRange = cEntry.maxPrice != null && Number(cEntry.maxPrice) > Number(cEntry.minPrice);
    snapshotItems.push({
      itemId: cEntry.itemId || cartIds[i],
      name: cEntry.name,
      categoryName: cEntry.categoryName,
      service: cEntry.service,
      unitLabel: cEntry.unitLabel || '',
      qty: Number(cEntry.qty),
      minPrice: Number(cEntry.minPrice),
      maxPrice: isRange ? Number(cEntry.maxPrice) : null,
      discountPct: Number(cEntry.discountPct || 0),
      confirmedUnitPrice: null
    });
  }
  if (!isInstantPickup && !snapshotItems.length) {
    showToast('Your garment bag is empty.');
    return;
  }

  if (!verifiedGpsFix || verifiedGpsFix.lat == null || verifiedGpsFix.lng == null) {
    openBookingLiveGpsGate(isInstantPickup, noteText, onDispatched);
    return;
  }

  if (!skipInstructionsGate) {
    openPrePickupInstructionsGate(isInstantPickup, noteText, onDispatched, verifiedGpsFix);
    return;
  }

  var liveAddrSnapshot = Object.assign({}, addr, {
    lat: verifiedGpsFix.lat,
    lng: verifiedGpsFix.lng,
    mapsUrl: 'https://maps.google.com/?q=' + verifiedGpsFix.lat + ',' + verifiedGpsFix.lng
  });
  var delInfo = getAddressDeliveryInfo(liveAddrSnapshot);
  if (delInfo.outOfRange) {
    showToast('Sorry! Doorstep pickup is only available within ' + delInfo.maxKm + ' km of Sakura Dry Cleaners.');
    return;
  }
  addr = liveAddrSnapshot;

  var wasOffline = isAppOffline();
  var placedIso = new Date().toISOString();
  var orderId = 'SKR-' + String(Date.now()).slice(-5) + String(Math.floor(10 + Math.random() * 89));
  var lockedExpressPct = state.deliveryType === 'Express'
    ? Number(state.settings.expressSurchargePct != null ? state.settings.expressSurchargePct : 30)
    : 0;
  var lockedExpressRule = state.deliveryType === 'Express' ? 'pct_or_min50' : 'none';
  var uphMode = getOrderUpholsteryKind(snapshotItems);
  var isSchedPickup = (state.pickupMode === 'scheduled') && (uphMode !== 'upholstery_only');
  var schedInfo = isSchedPickup ? ensureValidScheduledPickupSelection() : { date: '', slot: '', label: '' };
  var nowPlacedMs = Date.now();
  var orderObj = {
    orderId: orderId,
    createdAt: placedIso,
    confirmWindowEndMs: nowPlacedMs + ORDER_CONFIRM_WINDOW_MS,
    editWindowEndMs: nowPlacedMs + ORDER_EDIT_WINDOW_MS,
    upholsteryMode: uphMode,
    pickupMode: (isSchedPickup && schedInfo.label) ? 'scheduled' : 'instant',
    scheduledPickupDate: (isSchedPickup && schedInfo.date) ? schedInfo.date : '',
    scheduledPickupSlot: (isSchedPickup && schedInfo.slot) ? schedInfo.slot : '',
    scheduledPickupLabel: (isSchedPickup && schedInfo.label) ? schedInfo.label : '',
    pickupInstructionsAcceptedAt: placedIso,
    gpsVerifiedAt: placedIso,
    gpsAccuracyM: verifiedGpsFix.accuracy != null ? Math.round(Number(verifiedGpsFix.accuracy)) : null,
    bookedOffline: wasOffline,
    receivedAt: wasOffline ? null : placedIso,
    pendingOnlineAlert: wasOffline,
    status: 'Pickup Requested',
    deliveryType: state.deliveryType,
    expressSurchargePct: lockedExpressPct,
    expressRule: lockedExpressRule,
    distanceKm: delInfo.distanceKm,
    deliveryFee: delInfo.fee,
    customerName: cust.name,
    customerPhone: cust.phone,
    addressLabel: addr.label,
    addressText: addr.text,
    lat: addr.lat,
    lng: addr.lng,
    mapsUrl: addr.mapsUrl || ('https://maps.google.com/?q=' + addr.lat + ',' + addr.lng),
    note: noteText || '',
    items: snapshotItems
  };

  state.orders.unshift(orderObj);
  writeJSON(KEYS.ORDERS, state.orders);
  pushOrderToCloud(orderObj);

  if (uphMode === 'upholstery_only') {
    showRoleNotification(
      'customer',
      'Booking Requested',
      'Your onsite service slot will be assigned soon. A 2-member specialist team will visit your location, with a 1-hour prior alert.',
      { orderId: orderId, targetPhone: cust.phone, eventType: 'order_placed', fireLocally: true, forceWhenVisible: true }
    );
    showRoleNotification('admin', '🛋️ New Upholstery Booking (' + orderId + ')', cust.name + ' (' + cust.phone + ') • Onsite 2-Member Team • ' + addr.text, { orderId: orderId, eventType: 'order_placed' });
  } else {
    var schedTxtNotif = orderObj.scheduledPickupLabel || '';
    showRoleNotification(
      'customer',
      schedTxtNotif ? 'Pickup Scheduled' : 'Order Confirmed',
      schedTxtNotif
        ? ('Your pickup order (' + orderId + ') is scheduled for ' + schedTxtNotif + '.')
        : ('Your pickup order (' + orderId + ') has been scheduled.'),
      { orderId: orderId, targetPhone: cust.phone, eventType: 'order_placed', fireLocally: true, forceWhenVisible: true }
    );
    showRoleNotification(
      'admin',
      (schedTxtNotif ? '📅 Scheduled Order (' : '🆕 New Order (') + orderId + ')',
      cust.name + ' (' + cust.phone + ')' + (schedTxtNotif ? (' • 📅 ' + schedTxtNotif) : '') + ' • ' + orderObj.deliveryType + (uphMode === 'mixed' ? ' + Upholstery' : '') + ' • ' + addr.text,
      { orderId: orderId, eventType: 'order_placed' }
    );
    var __rNewLbl = (typeof tRider === 'function') ? tRider('r_notif_new_pickup') : ((state.settings && state.settings.riderLang === 'en') ? '🆕 New Pickup Order' : '🆕 नया पिकअप ऑर्डर');
    showRoleNotification(
      'rider',
      (schedTxtNotif ? '📅 ' : '') + __rNewLbl + ' (' + orderId + ')',
      cust.name + ' (' + cust.phone + ')' + (schedTxtNotif ? (' • 📅 ' + schedTxtNotif) : '') + ' • ' + addr.text,
      { orderId: orderId, eventType: 'new_pickup' }
    );
  }
  updateFloatingRiderTrackerBar();

  if (snapshotItems.length > 0) {
    state.cart = {};
    writeJSON(KEYS.CART, state.cart);
    updateCartBadge();
    renderCatalog();
    renderCart();
  }

  try { localStorage.setItem(LAST_ORDER_COOLDOWN_KEY, String(Date.now())); } catch (e) {}
  if (typeof onDispatched === 'function') { try { onDispatched(orderObj); } catch (e) {} }
  if (state.pickupMode === 'scheduled') {
    state.pickupMode = 'instant';
    syncPickupScheduleUI();
  }
  showOrderConfirmedOverlay(orderId, orderObj.deliveryType, delInfo.fee, uphMode, orderObj.scheduledPickupLabel || '');
}

var CANCEL_UNDO_WINDOW_MS = 30000;
var customerEditDraft = null;

function cancelOrderById(orderId, actorLabel) {
  var updatedOrd = null;
  for (var i = 0; i < state.orders.length; i++) {
    if (state.orders[i] && state.orders[i].orderId === orderId) {
      var curSt = String(state.orders[i].status || 'Pickup Requested');
      if (curSt === 'Cancelled') {
        showToast('Order is already canceled.');
        return false;
      }
      if (actorLabel === 'Customer' && curSt !== 'Pickup Requested') {
        showToast('Orders can only be canceled before pickup.');
        return false;
      }
      if (curSt === 'Delivered') {
        showToast('Delivered orders cannot be canceled.');
        return false;
      }
      state.orders[i].status = 'Cancelled';
      state.orders[i].cancelledBy = actorLabel;
      state.orders[i].cancelledAt = new Date().toISOString();
      delete state.orders[i].cancelPendingUntil;
      updatedOrd = state.orders[i];
      break;
    }
  }
  if (!updatedOrd) return false;
  writeJSON(KEYS.ORDERS, state.orders);
  pushOrderToCloud(updatedOrd);
  if (actorLabel === 'Customer') {
    showRoleNotification('admin', '❌ Order Cancelled by Customer (' + orderId + ')', (updatedOrd.customerName || 'Customer') + ' cancelled order ' + orderId + '.', { orderId: orderId, eventType: 'order_cancelled' });
  } else {
    showRoleNotification('customer', '❌ Order Canceled (' + orderId + ')', 'Your order ' + orderId + ' has been canceled.', { orderId: orderId, targetPhone: updatedOrd.customerPhone, eventType: 'order_cancelled' });
    if (actorLabel !== 'Admin') {
      showRoleNotification('admin', '❌ Order Cancelled by ' + actorLabel + ' (' + orderId + ')', actorLabel + ' cancelled order ' + orderId + '.', { orderId: orderId, eventType: 'order_cancelled' });
    }
  }
  updateFloatingRiderTrackerBar();
  return true;
}

function startUndoableCustomerCancel(orderId) {
  var ord = state.orders.find(function (o) { return o && o.orderId === orderId; });
  if (!ord) return;
  if (ord.status !== 'Pickup Requested') {
    showToast('Orders can only be canceled before pickup.');
    return;
  }
  ord.cancelPendingUntil = Date.now() + CANCEL_UNDO_WINDOW_MS;
  writeJSON(KEYS.ORDERS, state.orders);
  renderCustomerOrders();
  showToast('Canceling in 30s — tap Undo Cancel anytime to keep your pickup.');
}

function undoCustomerCancel(orderId) {
  var ord = state.orders.find(function (o) { return o && o.orderId === orderId; });
  if (!ord) return;
  if (ord.cancelPendingUntil && ord.status === 'Pickup Requested') {
    delete ord.cancelPendingUntil;
    writeJSON(KEYS.ORDERS, state.orders);
    renderCustomerOrders();
    showToast('✅ Cancel undone! Your pickup ' + orderId + ' is still active.');
  }
}

function getOrderConfirmRemainingMs(ord, nowMs) {
  if (!ord || ord.status !== 'Pickup Requested' || ord.cancelPendingUntil) return 0;
  if (ord.editPausedRemainingMs != null) {
    return Math.max(0, Number(ord.editPausedRemainingMs));
  }
  var endMs = ord.confirmWindowEndMs ? Number(ord.confirmWindowEndMs) : ((Date.parse(ord.createdAt || '') || 0) + ORDER_CONFIRM_WINDOW_MS);
  if (!endMs) return 0;
  return Math.max(0, endMs - (nowMs || Date.now()));
}

function getOrderEditRemainingMs(ord, nowMs) {
  if (!ord || ord.status !== 'Pickup Requested' || ord.riderArrivedAtLocation || ord.cancelPendingUntil) return 0;
  if (ord.editPausedRemainingMs != null) {
    return Math.max(0, Number(ord.editPausedRemainingMs));
  }
  var endMs = ord.editWindowEndMs ? Number(ord.editWindowEndMs) : ((Date.parse(ord.createdAt || '') || 0) + ORDER_EDIT_WINDOW_MS);
  if (!endMs) return 0;
  return Math.max(0, endMs - (nowMs || Date.now()));
}

function pauseCustomerEditOrderTimer(ord) {
  if (!ord) return 0;
  var nowMs = Date.now();
  var remMs = getOrderEditRemainingMs(ord, nowMs);
  if (remMs <= 0) return 0;
  ord.editPausedRemainingMs = remMs;
  writeJSON(KEYS.ORDERS, state.orders);
  return remMs;
}

function resumeCustomerEditOrderTimer(explicitOrderId) {
  var targetId = explicitOrderId || (customerEditDraft && customerEditDraft.orderId) || window.__sakuraActiveEditOrderId || '';
  if (!targetId) return;
  window.__sakuraActiveEditOrderId = '';
  var ord = (state.orders || []).find(function (o) { return o && o.orderId === targetId; });
  if (ord && ord.editPausedRemainingMs != null) {
    var rem = Math.max(0, Number(ord.editPausedRemainingMs));
    var nowMs = Date.now();
    ord.editWindowEndMs = nowMs + rem;
    ord.confirmWindowEndMs = nowMs + rem;
    delete ord.editPausedRemainingMs;
    writeJSON(KEYS.ORDERS, state.orders);
  }
  customerEditDraft = null;
  var ordersTabActive = !!(document.getElementById('tab-orders') && document.getElementById('tab-orders').classList.contains('active'));
  if (ordersTabActive) renderCustomerOrders();
}

function tickCustomerOrderTimers() {
  var now = Date.now();
  var finalizedAny = false;
  var hasLiveTimer = false;
  for (var i = 0; i < state.orders.length; i++) {
    var o = state.orders[i];
    if (!o) continue;
    if (o.status === 'Pickup Requested' && o.cancelPendingUntil) {
      if (now >= Number(o.cancelPendingUntil)) {
        cancelOrderById(o.orderId, 'Customer');
        finalizedAny = true;
      } else {
        hasLiveTimer = true;
      }
    } else if (o.status === 'Pickup Requested' && o.createdAt) {
      if (getOrderConfirmRemainingMs(o, now) > 0 || getOrderEditRemainingMs(o, now) > 0) {
        hasLiveTimer = true;
      }
    }
  }
  var ordersTabActive = !!(document.getElementById('tab-orders') && document.getElementById('tab-orders').classList.contains('active'));
  if (finalizedAny) {
    if (ordersTabActive) renderCustomerOrders();
    showToast('Pickup cancel confirmed.');
    return;
  }
  if (!ordersTabActive || !hasLiveTimer) return;

  var undoNodes = document.querySelectorAll('[data-undo-sec-for]');
  for (var u = 0; u < undoNodes.length; u++) {
    var oid = undoNodes[u].getAttribute('data-undo-sec-for');
    var ord = state.orders.find(function (x) { return x && x.orderId === oid; });
    if (!ord || !ord.cancelPendingUntil) { renderCustomerOrders(); return; }
    var left = Math.max(1, Math.ceil((Number(ord.cancelPendingUntil) - now) / 1000));
    undoNodes[u].textContent = left + 's';
  }

  var confNodes = document.querySelectorAll('[data-confirm-sec-for]');
  for (var c = 0; c < confNodes.length; c++) {
    var cOid = confNodes[c].getAttribute('data-confirm-sec-for');
    var cOrd = state.orders.find(function (x) { return x && x.orderId === cOid; });
    if (!cOrd) continue;
    if (cOrd.editPausedRemainingMs != null) {
      confNodes[c].textContent = Math.max(1, Math.ceil(Number(cOrd.editPausedRemainingMs) / 1000)) + 's (Paused)';
      continue;
    }
    var leftC = Math.ceil(getOrderConfirmRemainingMs(cOrd, now) / 1000);
    if (leftC <= 0) {
      renderCustomerOrders();
      return;
    }
    confNodes[c].textContent = leftC + 's';
  }

  var editNodes = document.querySelectorAll('[data-edit-sec-for]');
  for (var eIdx = 0; eIdx < editNodes.length; eIdx++) {
    var eOid = editNodes[eIdx].getAttribute('data-edit-sec-for');
    var eOrd = state.orders.find(function (x) { return x && x.orderId === eOid; });
    if (!eOrd) continue;
    if (eOrd.editPausedRemainingMs != null) {
      editNodes[eIdx].textContent = Math.max(1, Math.ceil(Number(eOrd.editPausedRemainingMs) / 1000)) + 's';
      continue;
    }
    var leftE = Math.ceil(getOrderEditRemainingMs(eOrd, now) / 1000);
    if (leftE <= 0) {
      renderCustomerOrders();
      return;
    }
    editNodes[eIdx].textContent = leftE + 's';
  }
}

function openCustomerEditOrderModal(orderId) {
  var cust = getCurrentCustomer();
  var ord = state.orders.find(function (o) { return o && o.orderId === orderId; });
  if (!cust || !ord) return;
  if (ord.status !== 'Pickup Requested' || ord.riderArrivedAtLocation) {
    showToast('Order can only be edited before rider arrives for pickup.');
    return;
  }
  if (ord.cancelPendingUntil) {
    showToast('Tap Undo Cancel first to edit this order.');
    return;
  }
  var pausedRemMs = pauseCustomerEditOrderTimer(ord);
  if (pausedRemMs <= 0) {
    showToast('The 30-second edit window has ended for this order.');
    renderCustomerOrders();
    return;
  }
  window.__sakuraActiveEditOrderId = ord.orderId;
  customerEditDraft = {
    orderId: ord.orderId,
    pausedSec: Math.max(1, Math.ceil(pausedRemMs / 1000)),
    deliveryType: ord.deliveryType || 'Standard',
    pickupMode: ord.pickupMode === 'scheduled' ? 'scheduled' : 'instant',
    scheduledPickupDate: ord.scheduledPickupDate || '',
    scheduledPickupSlot: ord.scheduledPickupSlot || '',
    addressLabel: ord.addressLabel || '',
    addressText: ord.addressText || '',
    lat: ord.lat,
    lng: ord.lng,
    mapsUrl: ord.mapsUrl || '',
    note: ord.note || '',
    items: JSON.parse(JSON.stringify(Array.isArray(ord.items) ? ord.items : []))
  };
  var tEl = document.getElementById('cust-edit-order-title');
  if (tEl) tEl.textContent = '✏️ Edit Order ' + ord.orderId;
  renderCustomerEditOrderModalBody();
  openModal('modal-customer-edit-order');
}

function renderCustomerEditOrderModalBody() {
  var body = document.getElementById('cust-edit-order-body');
  var cust = getCurrentCustomer();
  if (!body || !cust || !customerEditDraft) return;
  var d = customerEditDraft;

  var addrs = Array.isArray(cust.addresses) ? cust.addresses : [];
  var addrOpts = addrs.map(function (a, idx) {
    var sel = (a.text === d.addressText && a.label === d.addressLabel) ? ' selected' : '';
    var dInfo = getAddressDeliveryInfo(a);
    return '<option value="' + idx + '"' + sel + '>' + esc(a.label + ': ' + a.text + (dInfo.fee === 0 ? ' (Free)' : (' (₹' + dInfo.fee + ')'))) + '</option>';
  }).join('');

  var catOpts = '<option value="">+ Add garment from rate list...</option>';
  for (var c = 0; c < state.catalog.length; c++) {
    var cat = state.catalog[c];
    if (!cat || cat.visible === false) continue;
    for (var i = 0; i < (cat.items || []).length; i++) {
      var it = cat.items[i];
      if (!it || it.visible === false) continue;
      catOpts += '<option value="' + esc(it.id) + '">' + esc(cat.name + ' — ' + it.name + ' (' + formatPriceDisplay(it.minPrice, it.maxPrice, it.unitLabel, getCustomerEffectiveDiscountPct(it)) + ')') + '</option>';
    }
  }

  var itemsListHtml = d.items.length
    ? d.items.map(function (it, idx) {
        return '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:10px;background:var(--pearl);border:1px solid var(--border);margin-bottom:6px;">' +
          '<div style="min-width:0;flex:1;">' +
            '<div style="font-size:13px;font-weight:800;">' + esc(it.name) + '</div>' +
            '<div style="font-size:11.5px;color:var(--muted);">' + formatPriceHtml(it.minPrice, it.maxPrice, it.unitLabel, it.discountPct) + '</div>' +
          '</div>' +
          '<div class="qty-stepper">' +
            '<button type="button" data-ce-qty="-1" data-ce-idx="' + idx + '">−</button>' +
            '<span>' + it.qty + '</span>' +
            '<button type="button" data-ce-qty="1" data-ce-idx="' + idx + '">+</button>' +
          '</div>' +
        '</div>';
      }).join('')
    : '<div style="font-size:12px;color:var(--muted);padding:8px;background:var(--pearl);border-radius:8px;margin-bottom:6px;">Instant Doorstep Pickup (No specific items listed — you can add garments below or leave empty).</div>';

  var expressPct = Number(state.settings.expressSurchargePct != null ? state.settings.expressSurchargePct : 30);

  body.innerHTML =
    '<div class="edit-timer-pause-pill">⏸️ Edit timer paused (' + Number(d.pausedSec || 30) + 's left until Save or Close)</div>' +
    (function () {
      var ceIsSched = d.pickupMode === 'scheduled';
      var ceDates = getAvailablePickupDates(7);
      if (ceIsSched && (!d.scheduledPickupDate || !ceDates.some(function (x) { return x.iso === d.scheduledPickupDate; })) && ceDates.length) {
        d.scheduledPickupDate = ceDates[0].iso;
      }
      var ceSlots = d.scheduledPickupDate ? getAvailablePickupSlotsForDate(d.scheduledPickupDate) : [];
      if (ceIsSched && (!d.scheduledPickupSlot || !ceSlots.some(function (x) { return x.label === d.scheduledPickupSlot; })) && ceSlots.length) {
        d.scheduledPickupSlot = ceSlots[0].label;
      }
      return (
        '<div class="form-group">' +
          '<label class="form-label">Pickup Time</label>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:' + (ceIsSched ? '8px' : '0') + ';">' +
            '<button type="button" class="btn ' + (!ceIsSched ? 'btn-royal' : 'btn-outline') + ' btn-sm" data-ce-pickup-mode="instant">⚡ Instant Pickup</button>' +
            '<button type="button" class="btn ' + (ceIsSched ? 'btn-royal' : 'btn-outline') + ' btn-sm" data-ce-pickup-mode="scheduled">📅 Schedule Pickup</button>' +
          '</div>' +
          (ceIsSched
            ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">' +
                '<select id="ce-sched-date-select" class="form-select" style="padding:7px 8px;font-size:12px;">' +
                  ceDates.map(function (dt) {
                    return '<option value="' + esc(dt.iso) + '"' + (dt.iso === d.scheduledPickupDate ? ' selected' : '') + '>' + esc(dt.label) + '</option>';
                  }).join('') +
                '</select>' +
                '<select id="ce-sched-slot-select" class="form-select" style="padding:7px 8px;font-size:12px;">' +
                  ceSlots.map(function (sl) {
                    return '<option value="' + esc(sl.label) + '"' + (sl.label === d.scheduledPickupSlot ? ' selected' : '') + '>' + esc(sl.label) + '</option>';
                  }).join('') +
                '</select>' +
              '</div>'
            : '') +
        '</div>'
      );
    })() +
    '<div class="form-group">' +
      '<label class="form-label">Delivery Speed</label>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
        '<button type="button" class="btn ' + (d.deliveryType !== 'Express' ? 'btn-royal' : 'btn-outline') + ' btn-sm" data-ce-speed="Standard">Standard Delivery</button>' +
        '<button type="button" class="btn ' + (d.deliveryType === 'Express' ? 'btn-royal' : 'btn-outline') + ' btn-sm" data-ce-speed="Express">⚡ Express (+' + expressPct + '%)</button>' +
      '</div>' +
    '</div>' +
    (addrs.length > 0
      ? '<div class="form-group"><label class="form-label">Pickup Address</label><select id="ce-addr-select" class="form-select" style="font-size:12.5px;">' + addrOpts + '</select></div>'
      : '') +
    '<div class="form-group">' +
      '<label class="form-label">Garments / Items</label>' +
      itemsListHtml +
      '<div style="display:flex;gap:6px;margin-top:6px;">' +
        '<select id="ce-add-item-select" class="form-select" style="padding:7px 9px;font-size:12px;">' + catOpts + '</select>' +
        '<button type="button" id="ce-add-item-btn" class="btn btn-primary btn-sm" style="white-space:nowrap;">+ Add</button>' +
      '</div>' +
    '</div>' +
    '<div class="form-group">' +
      '<label class="form-label">Pickup Note (Optional)</label>' +
      '<input id="ce-note-input" type="text" class="form-input" style="font-size:13px;" placeholder="e.g. Call before arriving, gate code..." value="' + esc(d.note || '') + '" />' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1.4fr;gap:8px;margin-top:12px;">' +
      '<button type="button" class="btn btn-subtle btn-sm" data-close-modal="modal-customer-edit-order">Close</button>' +
      '<button type="button" id="ce-save-order-btn" class="btn btn-royal btn-sm">✓ Save Changes</button>' +
    '</div>';
}

function deleteOrderEverywhereById(orderId) {
  var idx = -1;
  for (var i = 0; i < state.orders.length; i++) {
    if (state.orders[i] && state.orders[i].orderId === orderId) {
      idx = i;
      break;
    }
  }
  if (idx === -1) return false;
  state.orders.splice(idx, 1);
  markOrderDeletedLocally(orderId);
  writeJSON(KEYS.ORDERS, state.orders);
  fbRequest('DELETE', 'orders/' + encodeURIComponent(orderId), null);
  sendDirectFirebase('DELETE', 'orders/' + encodeURIComponent(orderId), null);
  sendDirectFirebase('DELETE', 'orderPhotos/' + encodeURIComponent(orderId), null);
  pushConfigToCloud();
  updateFloatingRiderTrackerBar();
  return true;
}

function renderCustomerOrders() {
  var cust = getCurrentCustomer();
  var list = document.getElementById('customer-orders-list');
  if (!cust) return;

  var myOrders = state.orders.filter(function (o) { return o.customerPhone === cust.phone && !o.hiddenForCustomer; });
  if (!myOrders.length) {
    list.innerHTML =
      '<div class="card" style="text-align:center;padding:28px 16px;">' +
        '<div style="font-weight:800;margin-bottom:4px;">No orders yet</div>' +
        '<div style="font-size:12.5px;color:var(--muted);">Book an Instant Pickup or add garments from the Home rate list.</div>' +
      '</div>';
    return;
  }

  var deletableOrders = myOrders.filter(function (o) {
    return o.status === 'Delivered' || o.status === 'Cancelled';
  });
  var cancelledOrders = myOrders.filter(function (o) {
    return o.status === 'Cancelled';
  });

  var historyToolbarHtml = '';
  if (deletableOrders.length > 0) {
    historyToolbarHtml =
      '<div class="card" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
        '<span style="font-size:12px;font-weight:700;color:var(--muted);">Manage History (' + deletableOrders.length + ' old/cancelled)</span>' +
        '<div style="display:flex;gap:6px;">' +
          (cancelledOrders.length > 0
            ? '<button type="button" class="btn btn-subtle btn-sm" style="padding:5px 9px;font-size:11.5px;" data-cust-clear-history="cancelled">🗑️ Delete Cancelled (' + cancelledOrders.length + ')</button>'
            : '') +
          '<button type="button" class="btn btn-danger btn-sm" style="padding:5px 9px;font-size:11.5px;" data-cust-clear-history="all_old">🗑️ Clear Old History</button>' +
        '</div>' +
      '</div>';
  }

  var supportHelpBarHtml =
    '<div class="card card-royal" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
      '<div style="min-width:0;flex:1;">' +
        '<div style="font-size:12.5px;font-weight:900;color:var(--black);">✨ Need help with an order?</div>' +
        '<div style="font-size:11px;color:var(--muted);">24/7 AI Support • Powered by Gemini</div>' +
      '</div>' +
      '<button type="button" class="btn btn-royal btn-sm" style="white-space:nowrap;padding:7px 11px;font-size:11.5px;" data-open-gemini-support="1">💬 Support</button>' +
    '</div>';

  var unpaidBillOrders = myOrders.filter(function (o) {
    return o && o.status !== 'Cancelled' && o.paymentStatus !== 'Paid' && o.finalBillAmount != null && Number(o.finalBillAmount) > 0;
  });
  var pendingBillsSummaryHtml = '';
  if (unpaidBillOrders.length > 0) {
    var totalUnpaidDue = 0;
    var unpaidRowsHtml = unpaidBillOrders.map(function (uo) {
      var uAmt = Number(uo.finalBillAmount || 0);
      totalUnpaidDue += uAmt;
      var uDate = uo.createdAt ? new Date(uo.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
      return (
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 8px;border-radius:8px;background:rgba(255,255,255,0.65);border:1px solid rgba(245,158,11,0.35);font-size:12px;">' +
          '<span style="font-weight:800;color:#78350F;">' + esc(uo.orderId) + (uDate ? (' <span style="font-weight:600;color:#92400E;">(' + esc(uDate) + ')</span>') : '') + '</span>' +
          '<strong style="color:#92400E;">' + formatINR(uAmt) + '</strong>' +
        '</div>'
      );
    }).join('');
    var waPayNum = String((state.settings && state.settings.whatsappNumber) || '919350726785').replace(/\D/g, '');
    var shareReceiptMsg = 'Hi Sakura Dry Cleaners, sharing payment receipt for my pending bill(s) totaling ' + formatINR(totalUnpaidDue) + ' (' + unpaidBillOrders.map(function (x) { return x.orderId; }).join(', ') + ').';
    pendingBillsSummaryHtml =
      '<div class="card" style="padding:12px;background:#FFFBEB;border:1.5px solid #F59E0B;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">' +
          '<div>' +
            '<div style="font-size:13.5px;font-weight:900;color:#92400E;">⏳ Pending Bills (' + unpaidBillOrders.length + ')</div>' +
            '<div style="font-size:11px;color:#B45309;font-weight:700;">Total unpaid balance across your bills</div>' +
          '</div>' +
          '<div style="font-size:17px;font-weight:900;color:#B45309;">' + formatINR(totalUnpaidDue) + '</div>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:5px;margin-bottom:8px;">' + unpaidRowsHtml + '</div>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
          '<span style="font-size:11px;color:#92400E;font-weight:700;">Paid already? Share receipt on WhatsApp to update status.</span>' +
          '<a href="https://wa.me/' + esc(waPayNum) + '?text=' + encodeURIComponent(shareReceiptMsg) + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm" style="padding:5px 10px;font-size:11px;text-decoration:none;">💬 Share Receipt</a>' +
        '</div>' +
      '</div>';
  }

  list.innerHTML = pendingBillsSummaryHtml + supportHelpBarHtml + historyToolbarHtml + myOrders.map(function (ord) {
    var dateStr = new Date(ord.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
    var isCancelled = ord.status === 'Cancelled';
    var isDelivered = ord.status === 'Delivered';
    var nowMs = Date.now();
    var cancelPendingMs = (ord.status === 'Pickup Requested' && ord.cancelPendingUntil) ? (Number(ord.cancelPendingUntil) - nowMs) : 0;
    var isCancelPending = cancelPendingMs > 0;
    var confirmLeftSec = Math.ceil(getOrderConfirmRemainingMs(ord, nowMs) / 1000);
    var editLeftSec = Math.ceil(getOrderEditRemainingMs(ord, nowMs) / 1000);
    var canCustomerEdit = ord.status === 'Pickup Requested' && !ord.riderArrivedAtLocation && !isCancelPending && editLeftSec > 0;
    var uphModeOrd = ord.upholsteryMode || getOrderUpholsteryKind(ord.items);
    var canCustomerCancel = ord.status === 'Pickup Requested' && !isCancelPending;
    var canCustomerDelete = isCancelled || isDelivered;
    var delFee = Number(ord.deliveryFee || 0);
    var delBadge = ord.distanceKm != null
      ? (Number(ord.distanceKm).toFixed(2) + ' km • ' + (delFee === 0 ? 'Free Delivery' : '₹' + delFee + ' Delivery'))
      : (delFee === 0 ? 'Free Delivery' : '₹' + delFee + ' Delivery');

    var itemsHtml = '';
    var totalHtml = '';

    function renderSingleCustItemRow(it) {
      var unitHtml = it.confirmedUnitPrice != null
        ? ('<span>' + esc(formatINR(it.confirmedUnitPrice) + ' (Confirmed)') + '</span>')
        : formatPriceHtml(it.minPrice, it.maxPrice, it.unitLabel, it.discountPct);
      return '<div style="font-size:12.5px;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px 0;">' +
        '<span>' + esc(it.name) + ' <span style="color:var(--muted);">(' + esc(it.service) + ')</span> × ' + it.qty + '</span>' +
        '<strong style="display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap;justify-content:flex-end;">' + unitHtml + '</strong>' +
      '</div>';
    }
    if (ord.items && ord.items.length > 0) {
      if (uphModeOrd === 'mixed') {
        var splitC = splitOrderItemsByUpholstery(ord.items);
        var pickupStLbl = isCancelPending ? 'Canceling...' : ord.status;
        itemsHtml =
          '<div class="order-split-section">' +
            '<div class="order-split-head">' +
              '<span style="font-size:11.5px;font-weight:900;color:var(--black);">🧺 Doorstep Garments</span>' +
              '<span class="order-split-pill">' + esc(pickupStLbl) + '</span>' +
            '</div>' +
            splitC.pickupItems.map(renderSingleCustItemRow).join('') +
          '</div>' +
          '<div class="order-split-section is-upholstery">' +
            '<div class="order-split-head">' +
              '<span style="font-size:11.5px;font-weight:900;color:var(--black);">🛋️ Onsite Upholstery</span>' +
              '<span class="order-split-pill is-upholstery">' + esc(isCancelled ? 'Cancelled' : (isDelivered ? 'Completed' : 'Booking Requested')) + '</span>' +
            '</div>' +
            splitC.upholsteryItems.map(renderSingleCustItemRow).join('') +
          '</div>';
      } else if (uphModeOrd === 'upholstery_only') {
        itemsHtml =
          '<div class="order-split-section is-upholstery">' +
            '<div class="order-split-head">' +
              '<span style="font-size:11.5px;font-weight:900;color:var(--black);">🛋️ Onsite Home Upholstery</span>' +
              '<span class="order-split-pill is-upholstery">' + esc(isCancelPending ? 'Canceling...' : getOrderDisplayStatus(ord)) + '</span>' +
            '</div>' +
            ord.items.map(renderSingleCustItemRow).join('') +
          '</div>';
      } else {
        itemsHtml = ord.items.map(renderSingleCustItemRow).join('');
      }

      var ordPct = ord.deliveryType === 'Express'
        ? (ord.expressSurchargePct != null ? Number(ord.expressSurchargePct) : 30)
        : 0;
      var ordMrpMin = 0, ordBaseMin = 0, ordBaseMax = 0, ordHasRange = false;
      for (var k = 0; k < ord.items.length; k++) {
        var r = ord.items[k];
        var dP = Number(r.discountPct || 0);
        var rawMin = Number(r.minPrice || 0);
        var rawMax = (r.maxPrice != null && Number(r.maxPrice) > rawMin) ? Number(r.maxPrice) : rawMin;
        var uMin = r.confirmedUnitPrice != null ? Number(r.confirmedUnitPrice) : getDiscountedPrice(rawMin, dP);
        var uMax = r.confirmedUnitPrice != null ? Number(r.confirmedUnitPrice) : getDiscountedPrice(rawMax, dP);
        if (r.confirmedUnitPrice == null && ((r.maxPrice != null && Number(r.maxPrice) > rawMin) || r.unitLabel)) {
          ordHasRange = true;
        }
        ordMrpMin += (r.confirmedUnitPrice != null ? uMin : rawMin) * r.qty;
        ordBaseMin += uMin * r.qty;
        ordBaseMax += uMax * r.qty;
      }
      var ordSaved = Math.max(0, ordMrpMin - ordBaseMin);
      var ordSurMin = ord.deliveryType === 'Express' ? calcExpressChargeForAmount(ordBaseMin, ordPct) : 0;
      var ordSurMax = ord.deliveryType === 'Express' ? calcExpressChargeForAmount(ordBaseMax, ordPct) : 0;
      var tot = {
        totalMin: ordBaseMin + ordSurMin + delFee,
        totalMax: ordBaseMax + ordSurMax + delFee,
        hasRange: ordHasRange
      };
      var totVal = tot.hasRange
        ? (formatINR(tot.totalMin) + ' – ' + formatINR(tot.totalMax) + ' (Est.)')
        : formatINR(tot.totalMin);
      totalHtml =
        (ordSaved > 0 ? '<div style="margin-top:6px;display:flex;justify-content:space-between;font-size:12px;color:var(--green);font-weight:800;"><span>Discount Saved</span><strong>−' + formatINR(ordSaved) + '</strong></div>' : '') +
        '<div style="margin-top:6px;padding-top:8px;border-top:1px solid var(--border);display:flex;justify-content:space-between;font-size:13.5px;">' +
          '<span>Total (' + esc(ord.deliveryType) + ')</span><strong>' + totVal + '</strong>' +
        '</div>';
    } else {
      itemsHtml = '<div style="font-size:12.5px;color:var(--muted);">' + (ord.pickupMode === 'scheduled' ? 'Scheduled Doorstep Pickup' : 'Instant Doorstep Pickup') + ' (' + esc(ord.deliveryType) + ' Delivery)</div>';
    }

    var custBillHtml = '';
    var hasBillImg = !!(ord.billPhotoDataUrl || ord.hasBillPhoto);
    var hasFinalAmt = ord.finalBillAmount != null && Number(ord.finalBillAmount) > 0;
    if (hasBillImg || hasFinalAmt) {
      var isPaidC = ord.paymentStatus === 'Paid';
      var payPillC = isPaidC
        ? '<span style="font-size:11px;font-weight:800;color:var(--green);background:rgba(22,163,74,0.12);border:1px solid rgba(22,163,74,0.35);padding:2px 8px;border-radius:999px;">✅ Paid' + (ord.paymentMode ? (' (' + esc(ord.paymentMode) + ')') : '') + '</span>'
        : '<span style="font-size:11px;font-weight:800;color:#B45309;background:#FEF3C7;border:1px solid #F59E0B;padding:2px 8px;border-radius:999px;">⏳ Unpaid</span>';
      custBillHtml =
        '<div style="margin-top:8px;padding:9px 10px;border-radius:10px;background:var(--pearl);border:1.5px solid var(--royal-border);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
          '<div>' +
            (hasFinalAmt ? '<div style="font-size:13.5px;font-weight:900;color:var(--black);">🧾 Final Bill: ' + formatINR(ord.finalBillAmount) + '</div>' : '<div style="font-size:13px;font-weight:800;">🧾 Official Bill Attached</div>') +
            '<div style="margin-top:3px;">' + payPillC + '</div>' +
          '</div>' +
          (hasBillImg
            ? '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
                '<button type="button" class="btn btn-royal btn-sm" data-open-bill-lightbox="' + esc(ord.orderId) + '">🧾 View Bill</button>' +
                '<button type="button" class="btn btn-outline btn-sm" data-save-bill-order="' + esc(ord.orderId) + '">⬇️ Save Bill</button>' +
              '</div>'
            : '') +
        '</div>';
    }
    var pieceSummaryHtml = (!ord.items || !ord.items.length) && Number(ord.pieceCount || 0) > 0
      ? '<div style="font-size:12px;font-weight:800;color:var(--royal-deep);margin-top:4px;">👕 Picked Up Count: ' + Number(ord.pieceCount) + ' piece(s)</div>'
      : '';
    var approvedPhotosHtml = pieceSummaryHtml + custBillHtml + buildCustomerApprovedPhotosHtml(ord);
    var actionRowHtml = '';
    if (isCancelPending) {
      var uLeft = Math.max(1, Math.ceil(cancelPendingMs / 1000));
      actionRowHtml =
        '<div class="undo-cancel-card">' +
          '<div style="font-size:12.5px;font-weight:800;color:var(--red);">⏳ Canceling ' + (uphModeOrd === 'upholstery_only' ? 'booking' : 'pickup') + ' in <span data-undo-sec-for="' + esc(ord.orderId) + '">' + uLeft + 's</span></div>' +
          '<button type="button" class="btn btn-royal btn-sm" style="padding:7px 14px;font-size:12px;white-space:nowrap;" data-cust-undo-cancel="' + esc(ord.orderId) + '">↩️ Undo Cancel</button>' +
        '</div>';
    } else if (canCustomerEdit || canCustomerCancel) {
      actionRowHtml =
        '<div style="display:grid;grid-template-columns:' + (canCustomerEdit && canCustomerCancel ? '1fr 1fr' : '1fr') + ';gap:8px;margin-top:10px;">' +
          (canCustomerEdit ? '<button type="button" class="btn btn-outline btn-sm" data-cust-edit-order="' + esc(ord.orderId) + '">✏️ Edit Order (<span data-edit-sec-for="' + esc(ord.orderId) + '">' + editLeftSec + 's</span>)</button>' : '') +
          (canCustomerCancel ? '<button type="button" class="btn btn-danger btn-sm" data-cust-cancel-order="' + esc(ord.orderId) + '">' + (uphModeOrd === 'upholstery_only' ? 'Cancel Booking' : 'Cancel Pickup') + '</button>' : '') +
        '</div>';
    }
    var feedbackOrdHtml = '';
    if (isDelivered) {
      if (ord.customerFeedback && ord.customerFeedback.rating) {
        var fStars = '';
        for (var fs = 0; fs < 5; fs++) fStars += fs < Number(ord.customerFeedback.rating) ? '★' : '☆';
        var isFiveStar = Number(ord.customerFeedback.rating) === 5;
        var gRevUrl = typeof getSakuraGoogleReviewUrl === 'function' ? getSakuraGoogleReviewUrl() : 'https://www.google.com/maps/search/?api=1&query=Sakura+Dry+Cleaners+Panipat';
        feedbackOrdHtml =
          '<div style="margin-top:8px;padding:8px 10px;border-radius:9px;background:rgba(245,158,11,0.10);border:1px solid rgba(245,158,11,0.35);font-size:12px;font-weight:800;color:#B45309;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">' +
              '<span>Your Rating: <strong style="color:#D97706;letter-spacing:1px;">' + fStars + '</strong> (' + Number(ord.customerFeedback.rating) + '/5)</span>' +
              '<span style="font-size:11px;color:var(--green);">✓ Submitted</span>' +
            '</div>' +
            (isFiveStar
              ? '<a href="' + esc(gRevUrl) + '" target="_blank" rel="noopener" class="btn btn-royal btn-sm btn-block" style="margin-top:7px;padding:6px 10px;font-size:11.5px;text-decoration:none;text-align:center;">⭐ Loved Sakura? Share on Google Maps</a>'
              : '') +
          '</div>';
      } else {
        feedbackOrdHtml =
          '<div style="margin-top:8px;"><button type="button" class="btn btn-royal btn-sm btn-block" data-open-feedback-order="' + esc(ord.orderId) + '">⭐ Rate This Order</button></div>';
      }
    }
    var deleteHistoryBtnHtml = canCustomerDelete
      ? '<div style="margin-top:8px;"><button type="button" class="btn btn-subtle btn-sm btn-block" data-cust-delete-order="' + esc(ord.orderId) + '">🗑️ Delete from History</button></div>'
      : '';

    var progressMap = {
      'Pickup Requested': (uphModeOrd === 'upholstery_only')
        ? '✓ Booking Requested — A 2-member specialist team will be assigned to the next open slot (1-hr prior alert)'
        : (uphModeOrd === 'mixed'
            ? '✓ Pickup Requested + Onsite Upholstery Booking Requested'
            : '✓ Order Confirmed — Rider & shop notified'),
      'Picked Up': 'Step 2/5: Garments picked up from your doorstep',
      'In Processing': 'Step 3/5: Cleaning & care in progress at Sakura',
      'Ready for Delivery': 'Step 4/5: Ready & packed for delivery',
      'Delivered': 'Step 5/5: Delivered — Thank you for choosing Sakura!',
      'Cancelled': 'Order canceled'
    };
    var progText = progressMap[ord.status] || ord.status;
    var mixedUphCornerNoteHtml = (uphModeOrd === 'mixed')
      ? '<div class="upholstery-subtle-corner-note">*Upholstery onsite team (2 specialists) will be scheduled separately with a 1-hr prior alert.</div>'
      : '';
    var progBannerHtml = (confirmLeftSec > 0)
      ? '<div class="order-confirm-bar"><span>⏳ Confirming order in <strong data-confirm-sec-for="' + esc(ord.orderId) + '">' + confirmLeftSec + 's</strong></span><span style="font-size:11px;font-weight:700;">Edit / Cancel available</span></div>'
      : '<div style="font-size:12px;font-weight:700;color:var(--royal-deep);background:var(--royal-soft);border:1px solid var(--royal-border);padding:6px 10px;border-radius:8px;margin-bottom:6px;">🔔 ' + esc(progText) + '</div>';
    return (
      '<div class="card">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
          '<strong style="font-size:14.5px;">' + esc(ord.orderId) + '</strong>' +
          '<span class="status-pill' + (isCancelled ? ' cancelled' : '') + '">' + esc(isCancelPending ? 'Canceling...' : getOrderDisplayStatus(ord)) + '</span>' +
        '</div>' +
        progBannerHtml +
        '<div style="font-size:11.5px;color:var(--muted);margin-bottom:4px;">' + esc(dateStr) + ' • ' + esc(ord.addressLabel) + (ord.editedAt ? ' • Edited' : '') + '</div>' +
        (getOrderScheduledPickupText(ord) ? '<div class="sched-order-pill">📅 Scheduled Pickup: ' + esc(getOrderScheduledPickupText(ord)) + '</div>' : '') +
        '<div style="font-size:11.5px;color:var(--royal-deep);font-weight:700;margin-bottom:8px;">🚚 ' + esc(delBadge) + '</div>' +
        (ord.note ? '<div style="font-size:11.5px;color:#B45309;font-weight:700;margin-bottom:6px;">📝 ' + esc(ord.note) + '</div>' : '') +
        itemsHtml +
        totalHtml +
        approvedPhotosHtml +
        mixedUphCornerNoteHtml +
        actionRowHtml +
        feedbackOrdHtml +
        deleteHistoryBtnHtml +
      '</div>'
    );
  }).join('');
}

/* =========================================================
   ACCOUNT TAB (REFER & SHARE WITHOUT MONEY/COUPONS)
   ========================================================= */
function getReferralShareUrl(code) {
  return getSmartShareUrl(code);
}

function renderAccountTab() {
  var cust = getCurrentCustomer();
  if (!cust) return;

  document.getElementById('acc-cust-name').textContent = cust.name;
  document.getElementById('acc-cust-phone').textContent = '+91 ' + cust.phone;
  applyThemeMode(state.theme);

  document.getElementById('contact-addr-val').textContent = state.settings.address;
  var waNum = String(state.settings.whatsappNumber || '919350726785').replace(/\D/g, '');
  var pLink = document.getElementById('contact-phone-link');
  pLink.href = 'https://wa.me/' + waNum;
  pLink.textContent = state.settings.displayPhone + ' (' + state.settings.whatsappHandle + ')';

  var igHandle = state.settings.instagram.replace(/^@/, '');
  var igLink = document.getElementById('contact-ig-link');
  igLink.href = 'https://instagram.com/' + igHandle;
  igLink.textContent = '@' + igHandle;

  var emLink = document.getElementById('contact-email-link');
  var gmailAddr = String(state.settings.gmail || 'sakuradrycleaner@gmail.com').trim();
  emLink.href = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(gmailAddr) + '&su=' + encodeURIComponent('Sakura Dry Cleaners Support');
  emLink.setAttribute('target', '_blank');
  emLink.setAttribute('rel', 'noopener');
  emLink.textContent = gmailAddr;
  if (!emLink.__sakuraGmailBound) {
    emLink.__sakuraGmailBound = true;
    emLink.addEventListener('click', function (ev) {
      ev.preventDefault();
      if (typeof openSakuraGmailSupport === 'function') openSakuraGmailSupport(state.settings.gmail);
    });
  }

  var webRow = document.getElementById('contact-website-row');
  var webLink = document.getElementById('contact-website-link');
  var rawWebUrl = String((state.settings && state.settings.websiteUrl) || '').trim();
  if (webRow && webLink) {
    if (rawWebUrl) {
      var lowW = rawWebUrl.toLowerCase();
      var cleanWebUrl = (lowW.indexOf('http://') === 0 || lowW.indexOf('https://') === 0) ? rawWebUrl : ('https://' + rawWebUrl);
      var dispWeb = cleanWebUrl.replace('https://', '').replace('http://', '');
      while (dispWeb.length > 0 && dispWeb.charAt(dispWeb.length - 1) === '/') {
        dispWeb = dispWeb.slice(0, -1);
      }
      webLink.href = cleanWebUrl;
      webLink.textContent = dispWeb || cleanWebUrl;
      webRow.style.display = 'block';
    } else {
      webRow.style.display = 'none';
    }
  }

  var activeA = getActiveAddress(cust);
  var activeAddrEl = document.getElementById('acc-active-addr-line');
  if (activeAddrEl) {
    activeAddrEl.textContent = activeA ? (activeA.label + ': ' + activeA.text) : '';
  }

  var code = cust.referralCode || generateReferralCode(cust.phone);
  var refCodeEl = document.getElementById('referral-code-display');
  if (refCodeEl) refCodeEl.textContent = code;
  var refEntry = state.referrals && state.referrals[code] ? state.referrals[code] : null;
  var refCount = refEntry ? Number(refEntry.count || 0) : 0;
  var refStatsEl = document.getElementById('referral-stats-text');
  if (refStatsEl) refStatsEl.textContent = refCount > 0 ? ('Referred: ' + refCount) : '1-tap invite';

  var verEl = document.getElementById('acc-app-version-line');
  if (verEl) {
    var nativeVer = '';
    try {
      var brV = window.SakuraAndroid || window.Android || window.AndroidInterface;
      if (brV && typeof brV.getNativeAppVersion === 'function') nativeVer = String(brV.getNativeAppVersion() || '').trim();
    } catch (e) {}
    verEl.textContent = nativeVer ? ('Version v23.43 • App ' + nativeVer) : 'Version v23.43 (Web/PWA)';
  }
  var repBtn = document.getElementById('report-issue-wa-btn');
  if (repBtn && !repBtn.__sakuraReportBound) {
    repBtn.__sakuraReportBound = true;
    repBtn.addEventListener('click', function () {
      var waNumR = String((state.settings && state.settings.whatsappNumber) || '919350726785').replace(/\D/g, '');
      var verTxt = (document.getElementById('acc-app-version-line') && document.getElementById('acc-app-version-line').textContent) || 'v23.43';
      var custNow = getCurrentCustomer();
      var dbgMsg =
        'Hi Sakura Support, I want to report an app issue.\n' +
        'Name: ' + (custNow ? custNow.name : 'Customer') + '\n' +
        'Phone: ' + (custNow ? custNow.phone : '') + '\n' +
        'Build: ' + verTxt + '\n' +
        'Theme: ' + (state.theme || 'light') + '\n' +
        'Issue details: ';
      window.open('https://wa.me/' + waNumR + '?text=' + encodeURIComponent(dbgMsg), '_blank', 'noopener');
    });
  }

}

function renderAddressModalList() {
  var cust = getCurrentCustomer();
  if (!cust) return;
  var box = document.getElementById('modal-address-list');
  box.innerHTML = (cust.addresses || []).map(function (a) {
    var isSel = a.id === cust.activeAddressId;
    var delInfo = getAddressDeliveryInfo(a);
    return (
      '<div style="padding:10px;border-radius:10px;border:1.5px solid ' + (isSel ? 'var(--royal)' : 'var(--border)') + ';display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
        '<div style="min-width:0;">' +
          '<div style="font-weight:800;font-size:13px;">' + esc(a.label) + (isSel ? ' (Selected)' : '') + '</div>' +
          '<div style="font-size:12px;color:var(--muted);">' + esc(a.text) + '</div>' +
          '<div style="font-size:11px;color:var(--royal-deep);font-weight:700;">' + esc(delInfo.label) + '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-royal btn-sm" data-modal-pick-addr="' + esc(a.id) + '">Select</button>' +
      '</div>'
    );
  }).join('');
}


document.querySelector('.bottom-nav').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-tab]');
  if (btn) switchCustomerTab(btn.getAttribute('data-tab'));
});

document.addEventListener('click', function (e) {
  var gotoBtn = e.target.closest('[data-goto-tab]');
  if (gotoBtn) switchCustomerTab(gotoBtn.getAttribute('data-goto-tab'));
});

document.addEventListener('click', function (e) {
  var delBtn = e.target.closest('.delivery-toggle .delivery-opt[data-delivery]');
  if (!delBtn) return;
  state.deliveryType = delBtn.getAttribute('data-delivery');
  syncDeliveryToggles();
  if (document.getElementById('tab-cart').classList.contains('active')) renderCart();
});

document.getElementById('instant-pickup-btn').addEventListener('click', function () {
  var noteEl = document.getElementById('instant-note-input');
  var note = noteEl ? noteEl.value.trim() : '';
  createAndDispatchOrder(true, note, false, function () {
    if (noteEl) noteEl.value = '';
  });
});

(function initPrePickupInstructionsGate() {
  var cb = document.getElementById('pickup-instructions-agree-cb');
  var confirmBtn = document.getElementById('confirm-pickup-instructions-btn');
  if (cb && confirmBtn) {
    cb.addEventListener('change', function () {
      confirmBtn.disabled = !cb.checked;
    });
    confirmBtn.addEventListener('click', function () {
      if (!cb.checked || !pendingPickupBookingPayload) return;
      var payload = pendingPickupBookingPayload;
      pendingPickupBookingPayload = null;
      closeModal('modal-pickup-instructions');
      createAndDispatchOrder(payload.isInstantPickup, payload.noteText, true, payload.onAfterConfirm, payload.verifiedGpsFix);
    });
  }
  var gpsRetryBtn = document.getElementById('booking-gps-retry-btn');
  var gpsCancelBtn = document.getElementById('booking-gps-cancel-btn');
  var gpsXBtn = document.getElementById('booking-gps-x-btn');
  var gpsConfirmBtn = document.getElementById('booking-gps-confirm-btn');
  var gpsAddrInp = document.getElementById('booking-gps-address-input');
  if (gpsAddrInp) {
    gpsAddrInp.addEventListener('input', syncBookingGateConfirmState);
  }
  if (gpsConfirmBtn) {
    gpsConfirmBtn.addEventListener('click', function () {
      if (!bookingModalPinCoords || bookingModalPinCoords.lat == null) {
        showToast('Please pin your location on the map first.');
        return;
      }
      var addrTxt = gpsAddrInp ? gpsAddrInp.value.trim() : '';
      if (addrTxt.length < 3) {
        showToast('Please enter your house / street / landmark address.');
        if (gpsAddrInp) gpsAddrInp.focus();
        return;
      }
      var lblSel = document.getElementById('booking-gps-label-select');
      var lblVal = lblSel ? lblSel.value : 'Home';
      var dKm = computeDistanceKm(state.settings.shopLat, state.settings.shopLng, bookingModalPinCoords.lat, bookingModalPinCoords.lng);
      if (calculateDeliveryCharge(dKm).outOfRange) {
        showToast('Pinned location is outside our Panipat delivery area.');
        return;
      }
      proceedAfterVerifiedBookingGps(bookingModalPinCoords, pendingBookingGpsPayload, addrTxt, lblVal);
    });
  }
  if (gpsRetryBtn) {
    gpsRetryBtn.addEventListener('click', function () {
      runBookingLiveGpsCheck(false);
    });
  }
  var cancelBookingGateFn = function () {
    bookingModalPinCoords = null;
    pendingBookingGpsPayload = null;
    closeModal('modal-booking-gps-gate');
  };
  if (gpsCancelBtn) gpsCancelBtn.addEventListener('click', cancelBookingGateFn);
  if (gpsXBtn) gpsXBtn.addEventListener('click', cancelBookingGateFn);
  var gpsSettingsBtn = document.getElementById('booking-gps-settings-btn');
  if (gpsSettingsBtn) {
    gpsSettingsBtn.addEventListener('click', function () {
      if (typeof openNativeAppSettings === 'function' && openNativeAppSettings('location')) {
        showToast('Enable Location permission in App Settings, then tap Retry.');
      } else {
        showToast('Open your browser/phone Settings -> Location -> Allow for Sakura.');
      }
    });
  }
})();

var showAllCatBtn = document.getElementById('toggle-show-all-cat-btn');
if (showAllCatBtn) {
  showAllCatBtn.addEventListener('click', function () {
    state.selectedCategoryId = (state.selectedCategoryId === 'SHOW_ALL') ? 'ALL' : 'SHOW_ALL';
    syncCustomerTopbarHeader();
    renderQuickCategoryGrid();
    renderCatalog();
    var catBox = document.getElementById('catalog-container');
    if (catBox && state.selectedCategoryId === 'SHOW_ALL') {
      requestAnimationFrame(function () {
        var targetEl = catBox.firstElementChild || catBox;
        var topbar = document.querySelector('#screen-customer .app-topbar');
        var topbarH = topbar ? Math.ceil(topbar.getBoundingClientRect().height) : 68;
        var rect = targetEl.getBoundingClientRect();
        var currentY = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
        var destY = Math.max(0, Math.round(currentY + rect.top - topbarH - 12));
        window.scrollTo({ top: destY, behavior: 'smooth' });
      });
    }
  });
}

document.getElementById('quick-category-grid').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-select-cat]');
  if (!btn) return;
  var id = btn.getAttribute('data-select-cat');
  state.selectedCategoryId = (state.selectedCategoryId === id) ? 'ALL' : id;
  syncCustomerTopbarHeader();
  renderQuickCategoryGrid();
  renderCatalog();
  var catBox = document.getElementById('catalog-container');
  if (catBox && state.selectedCategoryId !== 'ALL') {
    requestAnimationFrame(function () {
      var targetEl = catBox.firstElementChild || catBox;
      var topbar = document.querySelector('#screen-customer .app-topbar');
      var topbarH = topbar ? Math.ceil(topbar.getBoundingClientRect().height) : 68;
      var rect = targetEl.getBoundingClientRect();
      var currentY = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
      var destY = Math.max(0, Math.round(currentY + rect.top - topbarH - 12));
      try {
        window.scrollTo({ top: destY, behavior: 'smooth' });
      } catch (err) {
        window.scrollTo(0, destY);
      }
    });
  }
});

document.addEventListener('click', function (e) {
  var actBtn = e.target.closest('[data-cart-action]');
  if (!actBtn) return;
  updateCartQty(actBtn.getAttribute('data-item-id'), actBtn.getAttribute('data-cart-action') === 'inc' ? 1 : -1);
});

document.getElementById('clear-cart-btn').addEventListener('click', function () {
  state.cart = {};
  writeJSON(KEYS.CART, state.cart);
  updateCartBadge();
  renderCatalog();
  renderCart();
});

document.getElementById('submit-whatsapp-order-btn').addEventListener('click', function () {
  createAndDispatchOrder(false, '');
});

function updateModalPinBanner(lat, lng) {
  state.modalPinCoords = { lat: lat, lng: lng };
  var dKm = computeDistanceKm(state.settings.shopLat, state.settings.shopLng, lat, lng);
  var info = calculateDeliveryCharge(dKm);
  var st = document.getElementById('modal-pin-status');
  if (info.outOfRange) {
    st.className = 'pin-status-pill';
    st.style.borderColor = 'var(--red)';
    st.style.color = 'var(--red)';
    st.textContent = '🚫 Pinned (' + lat.toFixed(5) + ', ' + lng.toFixed(5) + ') • ' + info.label;
  } else {
    st.className = 'pin-status-pill pinned';
    st.style.borderColor = '';
    st.style.color = '';
    st.textContent = '✓ Pinned (' + lat.toFixed(5) + ', ' + lng.toFixed(5) + ') • ' + info.label;
  }
}

function openAddressBookModal() {
  state.modalPinCoords = null;
  var st = document.getElementById('modal-pin-status');
  st.className = 'pin-status-pill';
  st.textContent = '🔒 Turn ON GPS and tap "Locate Me" to lock your live location.';
  document.getElementById('new-addr-text').value = '';
  renderAddressModalList();
  openModal('modal-address');
  setTimeout(function () {
    initInteractiveMap('modal-map-box', state.settings.shopLat, state.settings.shopLng, false, updateModalPinBanner, { allowManualTap: false });
  }, 120);
}

document.getElementById('topbar-address-trigger').addEventListener('click', openAddressBookModal);

document.getElementById('cart-switch-addr-btn').addEventListener('click', openAddressBookModal);
var openAddAddrBtnEl = document.getElementById('open-add-address-btn');
if (openAddAddrBtnEl) openAddAddrBtnEl.addEventListener('click', openAddressBookModal);

document.getElementById('modal-gps-btn').addEventListener('click', function () {
  var st = document.getElementById('modal-pin-status');
  st.className = 'pin-status-pill';
  st.textContent = '🛰️ Locking accurate live GPS location...';
  acquireDeviceGpsOnce(
    function (fix) {
      if (!fix || fix.source === 'network') {
        st.textContent = '⚠️ Accurate GPS required. Turn ON High-Accuracy GPS and retry.';
        return;
      }
      var inst = mapInstances['modal-map-box'];
      if (inst && inst.setPin) inst.setPin(fix.lat, fix.lng, true);
      else updateModalPinBanner(fix.lat, fix.lng);
      showToast('Live GPS location verified & pinned!');
    },
    function (err) {
      var reason = (err && err.code === 1)
        ? '🚫 Location permission denied. Enable Location permission and turn ON GPS.'
        : '⚠️ Accurate GPS unavailable. Please turn ON phone GPS and tap "Locate Me".';
      st.textContent = reason;
      showToast('Turn ON GPS & allow Location permission to pin address.');
    },
    { allowNetworkFallback: false, strictGpsOnly: true, userInitiated: true }
  );
});

document.getElementById('modal-address-list').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-modal-pick-addr]');
  if (!btn) return;
  var cust = getCurrentCustomer();
  if (!cust) return;
  cust.activeAddressId = btn.getAttribute('data-modal-pick-addr');
  writeJSON(KEYS.CUSTOMERS, state.customers);
  pushCustomerToCloud(cust);
  refreshCustomerUI();
  if (document.getElementById('tab-cart').classList.contains('active')) renderCart();
  if (document.getElementById('tab-account').classList.contains('active')) renderAccountTab();
  closeModal('modal-address');
  showToast('Pickup address updated.');
});

document.getElementById('add-address-form').addEventListener('submit', function (e) {
  e.preventDefault();
  var cust = getCurrentCustomer();
  if (!cust) return;
  var label = document.getElementById('new-addr-label').value;
  var text = document.getElementById('new-addr-text').value.trim();
  if (!text) return;
  if (!state.modalPinCoords || state.modalPinCoords.lat == null) {
    showToast('Live GPS location pin is required. Turn ON GPS and tap "Locate Me".');
    return;
  }
  var lat = state.modalPinCoords.lat;
  var lng = state.modalPinCoords.lng;
  var id = 'addr_' + Date.now();
  cust.addresses.push({
    id: id,
    label: label,
    text: text,
    lat: lat,
    lng: lng,
    mapsUrl: 'https://maps.google.com/?q=' + lat + ',' + lng
  });
  cust.activeAddressId = id;
  writeJSON(KEYS.CUSTOMERS, state.customers);
  pushCustomerToCloud(cust);
  refreshCustomerUI();
  if (document.getElementById('tab-cart').classList.contains('active')) renderCart();
  if (document.getElementById('tab-account').classList.contains('active')) renderAccountTab();
  closeModal('modal-address');
  showToast('New address pinned & selected.');
});

var accAddrListEl = document.getElementById('account-addresses-list');
if (accAddrListEl) accAddrListEl.addEventListener('click', function (e) {
  var cust = getCurrentCustomer();
  if (!cust) return;
  var useBtn = e.target.closest('[data-set-active-addr]');
  if (useBtn) {
    cust.activeAddressId = useBtn.getAttribute('data-set-active-addr');
    writeJSON(KEYS.CUSTOMERS, state.customers);
    pushCustomerToCloud(cust);
    refreshCustomerUI();
    renderAccountTab();
    showToast('Active address switched.');
    return;
  }
  var delBtn = e.target.closest('[data-del-addr]');
  if (delBtn) {
    var delId = delBtn.getAttribute('data-del-addr');
    cust.addresses = cust.addresses.filter(function (a) { return a.id !== delId; });
    if (cust.activeAddressId === delId && cust.addresses.length) cust.activeAddressId = cust.addresses[0].id;
    writeJSON(KEYS.CUSTOMERS, state.customers);
    pushCustomerToCloud(cust);
    refreshCustomerUI();
    renderAccountTab();
    showToast('Address removed.');
  }
});

var copyRefBtnEl = document.getElementById('copy-ref-btn');
if (copyRefBtnEl) copyRefBtnEl.addEventListener('click', function () {
  var cust = getCurrentCustomer();
  if (!cust) return;
  var code = cust.referralCode || generateReferralCode(cust.phone);
  var url = getSmartShareUrl(code);
  var shareText = 'Sakura Dry Cleaners — Book Doorstep Pickup:\n' + url + '\n\nReferral Code: ' + code;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(shareText).then(function () { showToast('Referral link & code copied!'); }).catch(function () { showToast('Code: ' + code); });
  } else {
    showToast('Code: ' + code);
  }
});


document.getElementById('topbar-weather-pill').addEventListener('click', function () {
  var cust = getCurrentCustomer();
  var addr = getActiveAddress(cust);
  if (window.SakuraWeather && typeof window.SakuraWeather.onPillTap === 'function') window.SakuraWeather.onPillTap(addr);
});

/* Edit Profile (Name, Phone, New Address & Pin) + Half-Screen Share Sheet */
(function wireProfileAndShareHandlers() {
  var editPinCoords = null;

  function updateEditProfilePin(lat, lng) {
    editPinCoords = { lat: lat, lng: lng };
    var st = document.getElementById('edit-prof-pin-status');
    if (st) {
      st.className = 'pin-status-pill pinned';
      st.textContent = '✓ Pinned: ' + Number(lat).toFixed(5) + ', ' + Number(lng).toFixed(5);
    }
  }

  function triggerOpenEditProfile() {
    var cust = getCurrentCustomer();
    if (!cust) { showToast('Customer profile not found.'); return; }
    var full = String(cust.name || '').trim();
    var titleVal = 'Mr.';
    var rest = full;
    var m = full.match(/^(Mr\.|Mrs\.|Miss)\s+(.*)$/i);
    if (m) {
      if (/^mrs\.?$/i.test(m[1])) titleVal = 'Mrs.';
      else if (/^miss$/i.test(m[1])) titleVal = 'Miss';
      else titleVal = 'Mr.';
      rest = m[2].trim();
    }
    var parts = rest.split(/\s+/);
    var firstVal = parts.shift() || '';
    var lastVal = parts.join(' ');
    var tInp = document.getElementById('edit-prof-title');
    var fInp = document.getElementById('edit-prof-first');
    var lInp = document.getElementById('edit-prof-last');
    var pInp = document.getElementById('edit-prof-phone');
    if (tInp) tInp.value = titleVal;
    if (fInp) fInp.value = firstVal;
    if (lInp) lInp.value = lastVal;
    if (pInp) pInp.value = cust.phone || '';

    var activeAddr = getActiveAddress(cust);
    var alInp = document.getElementById('edit-prof-addr-label');
    var atInp = document.getElementById('edit-prof-addr-text');
    if (alInp) alInp.value = (activeAddr && activeAddr.label) || 'Home';
    if (atInp) atInp.value = (activeAddr && activeAddr.text) || '';

    var hasSavedPin = !!(activeAddr && activeAddr.lat != null && activeAddr.lng != null);
    var startLat = hasSavedPin ? Number(activeAddr.lat) : Number(state.settings.shopLat || 29.3854421);
    var startLng = hasSavedPin ? Number(activeAddr.lng) : Number(state.settings.shopLng || 76.9487159);
    if (hasSavedPin) {
      updateEditProfilePin(startLat, startLng);
    } else {
      editPinCoords = null;
      var epSt = document.getElementById('edit-prof-pin-status');
      if (epSt) { epSt.className = 'pin-status-pill'; epSt.textContent = '🔒 Tap "Locate Me" with GPS ON to lock your live location.'; }
    }

    var modalEl = document.getElementById('modal-edit-profile');
    if (modalEl) modalEl.classList.add('open');
    setTimeout(function () {
      try { initInteractiveMap('edit-prof-map-box', startLat, startLng, hasSavedPin, updateEditProfilePin, { allowManualTap: false }); } catch (err) {}
    }, 120);
  }

  function triggerOpenShareSheet() {
    var p = getSharePayload();
    var cEl = document.getElementById('sheet-ref-code');
    var lEl = document.getElementById('sheet-ref-link');
    if (cEl) cEl.textContent = p.code;
    if (lEl) lEl.textContent = p.url;
    var sb = document.getElementById('share-sheet-backdrop');
    if (sb) sb.classList.add('open');
  }

  document.addEventListener('click', function (e) {
    var editBtn = e.target.closest('#open-edit-profile-btn');
    if (editBtn) {
      e.preventDefault();
      e.stopPropagation();
      triggerOpenEditProfile();
      return;
    }

    var shareBtn = e.target.closest('#open-share-sheet-btn');
    if (shareBtn) {
      e.preventDefault();
      e.stopPropagation();
      triggerOpenShareSheet();
      return;
    }

    if (e.target.closest('#close-share-sheet-btn')) {
      var sb2 = document.getElementById('share-sheet-backdrop');
      if (sb2) sb2.classList.remove('open');
    }
  });

  var editGpsBtn = document.getElementById('edit-prof-gps-btn');
  if (editGpsBtn) {
    editGpsBtn.addEventListener('click', function () {
      var epSt = document.getElementById('edit-prof-pin-status');
      if (epSt) { epSt.className = 'pin-status-pill'; epSt.textContent = '🛰️ Locking accurate live GPS location...'; }
      acquireDeviceGpsOnce(function (fix) {
        if (!fix || fix.source === 'network') {
          if (epSt) epSt.textContent = '⚠️ Accurate GPS required. Turn ON GPS and retry.';
          return;
        }
        var inst = mapInstances['edit-prof-map-box'];
        if (inst && inst.setPin) inst.setPin(fix.lat, fix.lng, true);
        else updateEditProfilePin(fix.lat, fix.lng);
        showToast('Live GPS location verified & pinned!');
      }, function (err) {
        if (epSt) {
          epSt.textContent = (err && err.code === 1)
            ? '🚫 Location permission denied. Allow Location permission & turn ON GPS.'
            : '⚠️ Accurate GPS unavailable. Turn ON phone GPS and tap "Locate Me".';
        }
        showToast('Please enable Location permission & GPS.');
      }, { allowNetworkFallback: false, strictGpsOnly: true, userInitiated: true });
    });
  }

  var editForm = document.getElementById('edit-profile-form');
  if (editForm) {
    editForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var cust = getCurrentCustomer();
      if (!cust) return;
      var tVal = document.getElementById('edit-prof-title').value.trim() || 'Mr.';
      var fVal = document.getElementById('edit-prof-first').value.trim();
      var lVal = document.getElementById('edit-prof-last').value.trim();
      var newPh = normalizeIndianPhone10(document.getElementById('edit-prof-phone').value.trim());
      var addrLabel = document.getElementById('edit-prof-addr-label').value || 'Home';
      var addrText = document.getElementById('edit-prof-addr-text').value.trim();

      if (!fVal) { showToast('First name is required.'); return; }
      if (!isValidIndianMobile(newPh)) { showToast('Please enter a valid 10-digit Indian mobile number (starting with 6, 7, 8, or 9).'); return; }
      if (isPhoneBlocked(newPh)) { showToast('This number is restricted. Please contact Sakura Dry Cleaners.'); return; }
      if (!addrText) { showToast('New address is required.'); return; }

      var oldPh = cust.phone;
      cust.name = (tVal + ' ' + fVal + (lVal ? (' ' + lVal) : '')).trim();
      cust.phone = newPh;

      if (!editPinCoords || editPinCoords.lat == null || editPinCoords.lng == null) {
        showToast('Live GPS location pin is required. Turn ON GPS and tap "Locate Me".');
        return;
      }
      var pinLat = editPinCoords.lat;
      var pinLng = editPinCoords.lng;
      var newAddrId = 'addr_' + Date.now();
      var updatedAddr = {
        id: newAddrId,
        label: addrLabel,
        text: addrText,
        lat: pinLat,
        lng: pinLng,
        mapsUrl: 'https://maps.google.com/?q=' + pinLat + ',' + pinLng
      };
      cust.addresses = [updatedAddr];
      cust.activeAddressId = newAddrId;

      if (newPh !== oldPh) {
        delete state.customers[oldPh];
        state.customers[newPh] = cust;
        state.activePhone = newPh;
        localStorage.setItem(KEYS.ACTIVE_PHONE, newPh);
      } else {
        state.customers[oldPh] = cust;
      }
      writeJSON(KEYS.CUSTOMERS, state.customers);
      pushCustomerToCloud(cust);
      closeModal('modal-edit-profile');
      refreshCustomerUI();
      renderAccountTab();
      showToast('Profile & address updated!');
    });
  }

  function getSharePayload() {
    var cust = getCurrentCustomer();
    var code = (cust && cust.referralCode) ? cust.referralCode : generateReferralCode(cust && cust.phone);
    var url = getSmartShareUrl(code);
    var text = 'Sakura Dry Cleaners — Book Doorstep Pickup:\n' + url + '\n\nReferral Code: ' + code;
    return { code: code, url: url, text: text };
  }

  var sheetBackdrop = document.getElementById('share-sheet-backdrop');
  if (sheetBackdrop) {
    sheetBackdrop.addEventListener('click', function (e) {
      if (e.target === sheetBackdrop) sheetBackdrop.classList.remove('open');
    });
  }

  var copyBtn = document.getElementById('sheet-copy-btn');
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var p = getSharePayload();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(p.text).then(function () { showToast('Copied!'); }).catch(function () { showToast(p.code); });
      } else {
        showToast(p.code);
      }
    });
  }

  var waBtn = document.getElementById('sheet-wa-btn');
  if (waBtn) {
    waBtn.addEventListener('click', function () {
      var p = getSharePayload();
      window.open('https://wa.me/?text=' + encodeURIComponent(p.text), '_blank', 'noopener');
    });
  }

  var sendBtn = document.getElementById('sheet-send-btn');
  if (sendBtn) {
    sendBtn.addEventListener('click', function () {
      var p = getSharePayload();
      if (navigator.share) {
        // Pass text only (already contains the exact clean link on its own line) so Android Share NEVER glues duplicate URLs together into a 404!
        navigator.share({ title: 'Sakura Dry Cleaners', text: p.text }).catch(function () {});
      } else {
        window.open('https://wa.me/?text=' + encodeURIComponent(p.text), '_blank', 'noopener');
      }
    });
  }

  // Direct & delegated handlers for all 5 Account bottom actions
  function handleViewTermsAction() {
    var tSrc = document.getElementById('terms-scroll-area');
    var tDst = document.getElementById('modal-terms-clone');
    if (tDst) {
      tDst.innerHTML = tSrc ? tSrc.innerHTML : '<div style="padding:12px;">Terms &amp; Conditions of Sakura Dry Cleaners.</div>';
    }
    openModal('modal-terms-view');
  }

  function handleSwitchLogoutAction() {
    state.activePhone = '';
    syncNativeNotificationConfig();
    try {
      localStorage.removeItem(KEYS.ACTIVE_PHONE);
      localStorage.setItem(KEYS.ADMIN_LOGOUT_UNLOCKED, '1');
    } catch (e) {}
    renderLoginScreen();
    showScreen('screen-login');
    showToast('Switched / logged out. Select an account or enter details.');
  }



  document.addEventListener('click', function (e) {
    if (e.target.closest('#view-terms-modal-btn')) {
      e.preventDefault();
      handleViewTermsAction();
      return;
    }
    if (e.target.closest('#customer-logout-btn')) {
      e.preventDefault();
      handleSwitchLogoutAction();
      return;
    }
    function getCustomerBlockingActiveOrders(phone) {
      var myPh = normalizeIndianPhone10(phone || '');
      if (!myPh || !Array.isArray(state.orders)) return [];
      return state.orders.filter(function (o) {
        if (!o || normalizeIndianPhone10(o.customerPhone) !== myPh) return false;
        var st = String(o.status || 'Pickup Requested');
        return st !== 'Delivered' && st !== 'Cancelled';
      });
    }

    if (e.target.closest('#open-gemini-support-btn') || e.target.closest('[data-open-gemini-support]')) {
      e.preventDefault();
      if (typeof openGeminiSupportChat === 'function') {
        openGeminiSupportChat();
      } else if (typeof ensureChatbotModuleLoaded === 'function') {
        showToast('Opening Sakura Support...');
        ensureChatbotModuleLoaded(function () {
          if (typeof openGeminiSupportChat === 'function') openGeminiSupportChat();
        });
      }
      return;
    }
    if (e.target.closest('#open-delete-account-btn')) {
      e.preventDefault();
      var chkCust = getCurrentCustomer();
      var activeOrds = chkCust ? getCustomerBlockingActiveOrders(chkCust.phone) : [];
      var defDesc = document.getElementById('delete-account-default-desc');
      var blkBox = document.getElementById('delete-account-block-box');
      var goOrdBtn = document.getElementById('delete-account-goto-orders-btn');
      var confBtn = document.getElementById('confirm-delete-account-btn');

      if (activeOrds.length > 0) {
        var summaryList = activeOrds.slice(0, 4).map(function (ao) {
          return '<div style="margin-top:4px;font-weight:800;color:var(--black);">• ' + esc(ao.orderId) + ' (' + esc(ao.status || 'Pickup Requested') + ')</div>';
        }).join('') + (activeOrds.length > 4 ? ('<div style="margin-top:3px;font-weight:700;">+ ' + (activeOrds.length - 4) + ' more active order(s)</div>') : '');
        if (defDesc) defDesc.style.display = 'none';
        if (blkBox) {
          blkBox.innerHTML =
            '<strong style="color:var(--red);display:block;margin-bottom:4px;">🔒 Account Deletion Blocked</strong>' +
            'You cannot delete your account while you have <strong>' + activeOrds.length + ' active order(s)</strong> in progress (including Pickup Requested). Please cancel pending pickup requests or wait until all current orders are completed.' +
            summaryList;
          blkBox.style.display = 'block';
        }
        if (goOrdBtn) goOrdBtn.style.display = 'block';
        if (confBtn) {
          confBtn.disabled = true;
          confBtn.style.opacity = '0.45';
          confBtn.style.cursor = 'not-allowed';
        }
      } else {
        if (defDesc) defDesc.style.display = 'block';
        if (blkBox) blkBox.style.display = 'none';
        if (goOrdBtn) goOrdBtn.style.display = 'none';
        if (confBtn) {
          confBtn.disabled = false;
          confBtn.style.opacity = '';
          confBtn.style.cursor = '';
        }
      }
      openModal('modal-delete-account');
      return;
    }

    if (e.target.closest('#delete-account-goto-orders-btn')) {
      e.preventDefault();
      closeModal('modal-delete-account');
      switchCustomerTab('orders');
      renderCustomerOrders();
      return;
    }

    if (e.target.closest('#confirm-delete-account-btn')) {
      e.preventDefault();
      var delCust = getCurrentCustomer();
      var blockingNow = delCust ? getCustomerBlockingActiveOrders(delCust.phone) : [];
      if (blockingNow.length > 0) {
        showToast('Cannot delete account while ' + blockingNow.length + ' active order(s) are in progress. Cancel or complete them first.');
        return;
      }
      if (delCust && delCust.phone) {
        var delPh = delCust.phone;
        delete state.customers[delPh];
        writeJSON(KEYS.CUSTOMERS, state.customers);
        try {
          var archMap = readJSON(ARCHIVED_PROFILES_KEY, {});
          if (archMap[delPh]) { delete archMap[delPh]; writeJSON(ARCHIVED_PROFILES_KEY, archMap); }
        } catch (er) {}
        try {
          fbRequest('DELETE', 'customers/' + encodeURIComponent(delPh), null);
          sendDirectFirebase('DELETE', 'customers/' + encodeURIComponent(delPh), null);
        } catch (er2) {}
      }
      state.activePhone = '';
      syncNativeNotificationConfig();
      state.cart = {};
      writeJSON(KEYS.CART, state.cart);
      try { localStorage.removeItem(KEYS.ACTIVE_PHONE); } catch (er3) {}
      closeModal('modal-delete-account');
      updateCartBadge();
      renderLoginScreen();
      showScreen('screen-login');
      showToast('Your account and profile data have been deleted.');
      return;
    }
  });
})();


var custEditModalBody = document.getElementById('cust-edit-order-body');
if (custEditModalBody) {
  custEditModalBody.addEventListener('click', function (e) {
    if (!customerEditDraft) return;
    var spBtn = e.target.closest('[data-ce-speed]');
    if (spBtn) {
      var noteEl = document.getElementById('ce-note-input');
      if (noteEl) customerEditDraft.note = noteEl.value.trim();
      customerEditDraft.deliveryType = spBtn.getAttribute('data-ce-speed') === 'Express' ? 'Express' : 'Standard';
      renderCustomerEditOrderModalBody();
      return;
    }
    var qBtn = e.target.closest('[data-ce-qty]');
    if (qBtn) {
      var noteEl2 = document.getElementById('ce-note-input');
      if (noteEl2) customerEditDraft.note = noteEl2.value.trim();
      var idx = Number(qBtn.getAttribute('data-ce-idx'));
      var delta = Number(qBtn.getAttribute('data-ce-qty'));
      if (customerEditDraft.items[idx]) {
        var nextQ = Number(customerEditDraft.items[idx].qty || 1) + delta;
        if (nextQ <= 0) customerEditDraft.items.splice(idx, 1);
        else customerEditDraft.items[idx].qty = nextQ;
        renderCustomerEditOrderModalBody();
      }
      return;
    }
    if (e.target.id === 'ce-add-item-btn') {
      var noteEl3 = document.getElementById('ce-note-input');
      if (noteEl3) customerEditDraft.note = noteEl3.value.trim();
      var sel = document.getElementById('ce-add-item-select');
      var itemId = sel ? sel.value : '';
      if (!itemId) { showToast('Select a garment to add.'); return; }
      var found = findCatalogItem(itemId);
      if (!found) return;
      var it = found.item;
      var existing = customerEditDraft.items.find(function (x) { return x.itemId === it.id; });
      if (existing) {
        existing.qty = Number(existing.qty || 1) + 1;
      } else {
        var isRng = it.maxPrice != null && Number(it.maxPrice) > Number(it.minPrice);
        customerEditDraft.items.push({
          itemId: it.id,
          name: it.name,
          categoryName: found.category.name,
          service: it.service,
          unitLabel: it.unitLabel || '',
          qty: 1,
          minPrice: Number(it.minPrice),
          maxPrice: isRng ? Number(it.maxPrice) : null,
          discountPct: getCustomerEffectiveDiscountPct(it),
          confirmedUnitPrice: null
        });
      }
      renderCustomerEditOrderModalBody();
      return;
    }
    if (e.target.id === 'ce-save-order-btn') {
      var ord = state.orders.find(function (o) { return o && o.orderId === customerEditDraft.orderId; });
      if (!ord || ord.status !== 'Pickup Requested' || ord.riderArrivedAtLocation) {
        closeModal('modal-customer-edit-order');
        showToast('Order can no longer be edited.');
        return;
      }
      var noteEl4 = document.getElementById('ce-note-input');
      var noteVal = noteEl4 ? noteEl4.value.trim() : (customerEditDraft.note || '');
      var addrSel = document.getElementById('ce-addr-select');
      var cust = getCurrentCustomer();
      if (addrSel && cust && Array.isArray(cust.addresses)) {
        var chosenAddr = cust.addresses[Number(addrSel.value)];
        if (chosenAddr) {
          var dInfo = getAddressDeliveryInfo(chosenAddr);
          if (dInfo.outOfRange) {
            showToast('Selected address is outside our ' + dInfo.maxKm + ' km pickup range.');
            return;
          }
          ord.addressLabel = chosenAddr.label;
          ord.addressText = chosenAddr.text;
          ord.lat = chosenAddr.lat;
          ord.lng = chosenAddr.lng;
          ord.mapsUrl = chosenAddr.mapsUrl || (chosenAddr.lat != null ? ('https://maps.google.com/?q=' + chosenAddr.lat + ',' + chosenAddr.lng) : '');
          ord.distanceKm = dInfo.distanceKm;
          ord.deliveryFee = dInfo.fee;
        }
      }
      var ceDateSel = document.getElementById('ce-sched-date-select');
      var ceSlotSel = document.getElementById('ce-sched-slot-select');
      if (customerEditDraft.pickupMode === 'scheduled') {
        var finalD = (ceDateSel && ceDateSel.value) ? ceDateSel.value : customerEditDraft.scheduledPickupDate;
        var finalS = (ceSlotSel && ceSlotSel.value) ? ceSlotSel.value : customerEditDraft.scheduledPickupSlot;
        ord.pickupMode = 'scheduled';
        ord.scheduledPickupDate = finalD || '';
        ord.scheduledPickupSlot = finalS || '';
        ord.scheduledPickupLabel = formatScheduledPickupLabel(ord.scheduledPickupDate, ord.scheduledPickupSlot);
      } else {
        ord.pickupMode = 'instant';
        ord.scheduledPickupDate = '';
        ord.scheduledPickupSlot = '';
        ord.scheduledPickupLabel = '';
      }
      ord.deliveryType = customerEditDraft.deliveryType;
      ord.expressSurchargePct = ord.deliveryType === 'Express'
        ? Number(state.settings.expressSurchargePct != null ? state.settings.expressSurchargePct : 30)
        : 0;
      ord.expressRule = ord.deliveryType === 'Express' ? 'pct_or_min50' : 'none';
      ord.items = customerEditDraft.items;
      ord.upholsteryMode = getOrderUpholsteryKind(ord.items);
      ord.note = noteVal;
      ord.editedAt = new Date().toISOString();
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderToCloud(ord);
      showRoleNotification('admin', '✏️ Order Edited (' + ord.orderId + ')', (ord.customerName || 'Customer') + ' updated order ' + ord.orderId + ' (' + ord.deliveryType + ').', { orderId: ord.orderId, eventType: 'order_edited' });
      closeModal('modal-customer-edit-order');
      renderCustomerOrders();
      showToast('✅ Order ' + ord.orderId + ' updated!');
    }
  });
}


/* =========================================================
   CIRCLED ? ITEM SHORT-CODE GUIDE (BLANKETS & MATTRESSES)
   ========================================================= */
function detectItemCodeHelpType(itemName) {
  var s = String(itemName || '');
  if (!s) return '';
  if (/\b(SB|DB)\s*[\/\-]\s*(SP|DP)\b/i.test(s) || (/blanket/i.test(s) && /\b(SB|DB|SP|DP)\b/i.test(s))) {
    return 'blanket';
  }
  if (/\(\s*(S\/S|D\/S|SS|DS|DSS)\s*\)/i.test(s) || (/mattress/i.test(s) && /\b(S\/S|D\/S|SS|DS|DSS)\b/i.test(s))) {
    return 'mattress';
  }
  return '';
}

function openItemCodeHelpModal(helpType, itemName) {
  var titleEl = document.getElementById('item-code-info-title');
  var bodyEl = document.getElementById('item-code-info-body');
  if (!bodyEl) return;
  var nm = String(itemName || '');
  var upper = nm.toUpperCase();

  if (helpType === 'blanket') {
    if (titleEl) titleEl.textContent = 'Blanket Size & Ply Guide';
    var specific = '';
    if (upper.indexOf('SB/SP') !== -1) specific = 'SB/SP = Single Bed • Single Ply (1 Layer)';
    else if (upper.indexOf('SB/DP') !== -1) specific = 'SB/DP = Single Bed • Double Ply (2 Layers / Heavy)';
    else if (upper.indexOf('DB/SP') !== -1) specific = 'DB/SP = Double Bed • Single Ply (1 Layer)';
    else if (upper.indexOf('DB/DP') !== -1) specific = 'DB/DP = Double Bed • Double Ply (2 Layers / Heavy)';

    bodyEl.innerHTML =
      (nm ? '<div style="font-size:13px;font-weight:800;color:var(--black);margin-bottom:6px;">' + esc(nm) + '</div>' : '') +
      (specific ? '<div style="padding:8px 10px;border-radius:9px;background:var(--royal-soft);border:1.5px solid var(--royal-border);font-size:12.5px;font-weight:800;color:var(--royal-deep);margin-bottom:10px;">' + esc(specific) + '</div>' : '') +
      '<div style="display:flex;flex-direction:column;gap:7px;font-size:13px;">' +
        '<div style="padding:8px 10px;border-radius:9px;background:var(--pearl);border:1px solid var(--border);"><strong style="color:var(--royal-deep);">SB</strong> — <strong>Single Bed</strong> blanket</div>' +
        '<div style="padding:8px 10px;border-radius:9px;background:var(--pearl);border:1px solid var(--border);"><strong style="color:var(--royal-deep);">DB</strong> — <strong>Double Bed</strong> blanket</div>' +
        '<div style="padding:8px 10px;border-radius:9px;background:var(--pearl);border:1px solid var(--border);"><strong style="color:var(--royal-deep);">SP</strong> — <strong>Single Ply</strong> (1 layer / lighter thickness)</div>' +
        '<div style="padding:8px 10px;border-radius:9px;background:var(--pearl);border:1px solid var(--border);"><strong style="color:var(--royal-deep);">DP</strong> — <strong>Double Ply</strong> (2 layers / thicker &amp; heavier)</div>' +
      '</div>';
  } else {
    if (titleEl) titleEl.textContent = 'Mattress Cleaning Side Guide';
    var mSpec = '';
    if (/\b(D\/S|DSS|DS)\b/i.test(upper)) mSpec = 'D/S (DS / DSS) = Double Side Cleaning (Top & Bottom Both Sides)';
    else if (/\b(S\/S|SS)\b/i.test(upper)) mSpec = 'S/S (SS) = Single Side Cleaning (Top Surface Only)';

    bodyEl.innerHTML =
      (nm ? '<div style="font-size:13px;font-weight:800;color:var(--black);margin-bottom:6px;">' + esc(nm) + '</div>' : '') +
      (mSpec ? '<div style="padding:8px 10px;border-radius:9px;background:var(--royal-soft);border:1.5px solid var(--royal-border);font-size:12.5px;font-weight:800;color:var(--royal-deep);margin-bottom:10px;">' + esc(mSpec) + '</div>' : '') +
      '<div style="display:flex;flex-direction:column;gap:7px;font-size:13px;">' +
        '<div style="padding:8px 10px;border-radius:9px;background:var(--pearl);border:1px solid var(--border);"><strong style="color:var(--royal-deep);">S/S (SS)</strong> — <strong>Single Side</strong> deep cleaning (1 side only)</div>' +
        '<div style="padding:8px 10px;border-radius:9px;background:var(--pearl);border:1px solid var(--border);"><strong style="color:var(--royal-deep);">D/S (DS / DSS)</strong> — <strong>Double Side</strong> deep cleaning (both sides)</div>' +
      '</div>';
  }
  openModal('modal-item-code-info');
}

document.addEventListener('click', function (e) {
  var qBtn = e.target.closest('[data-item-code-help]');
  if (qBtn) {
    e.preventDefault();
    e.stopPropagation();
    openItemCodeHelpModal(qBtn.getAttribute('data-item-code-help'), qBtn.getAttribute('data-item-code-name'));
    return;
  }
});

/* =========================================================
   POST-DELIVERY PERSISTENT FEEDBACK ENGINE
   - Pops up automatically after every Delivered order
   - Repeats on every app open until Submitted OR manually crossed (X) once!
   - Never repeats for that order after a single manual X or submission.
   ========================================================= */
var activeFeedbackOrderId = '';
var activeFeedbackStars = 0;
var activeFeedbackTags = [];
window.__sakuraSessionFeedbackDismissed = window.__sakuraSessionFeedbackDismissed || {};

function getFeedbackDismissedMap() {
  return readJSON(KEYS.FEEDBACK_DISMISSED, {});
}

function markFeedbackDismissedLocally(orderId) {
  if (!orderId) return;
  window.__sakuraSessionFeedbackDismissed[orderId] = true;
  var m = getFeedbackDismissedMap();
  m[orderId] = Date.now();
  writeJSON(KEYS.FEEDBACK_DISMISSED, m);
}

function isFeedbackDismissedLocally(orderId) {
  if (!orderId) return false;
  if (window.__sakuraSessionFeedbackDismissed && window.__sakuraSessionFeedbackDismissed[orderId]) return true;
  var m = getFeedbackDismissedMap();
  return !!m[orderId];
}

function updateFeedbackModalSelectionUI() {
  var starBtns = document.querySelectorAll('#cust-fb-stars-row .fb-star-btn');
  for (var i = 0; i < starBtns.length; i++) {
    var val = Number(starBtns[i].getAttribute('data-fb-star') || 0);
    starBtns[i].classList.toggle('active', val <= activeFeedbackStars);
  }
  var labels = ['', 'Poor — Tell us what went wrong', 'Fair — We can do better', 'Good — Decent experience', 'Very Good — Happy with Sakura!', 'Excellent — Loved Sakura Dry Cleaners!'];
  var lblEl = document.getElementById('cust-fb-rating-label');
  if (lblEl) lblEl.textContent = activeFeedbackStars > 0 ? labels[activeFeedbackStars] : 'Tap a star to rate';

  var tagBtns = document.querySelectorAll('#cust-fb-tags-row .fb-tag-chip');
  for (var j = 0; j < tagBtns.length; j++) {
    var tg = tagBtns[j].getAttribute('data-fb-tag');
    tagBtns[j].classList.toggle('active', activeFeedbackTags.indexOf(tg) !== -1);
  }
}

function openCustomerFeedbackModal(orderObj) {
  if (!orderObj || !orderObj.orderId) return;
  var modal = document.getElementById('modal-customer-feedback');
  if (!modal) return;
  // Don't wipe user's half-written feedback if modal is already open for this same order
  if (modal.classList.contains('open') && activeFeedbackOrderId === orderObj.orderId) return;

  activeFeedbackOrderId = orderObj.orderId;
  activeFeedbackStars = 0;
  activeFeedbackTags = [];

  var subEl = document.getElementById('cust-fb-order-sub');
  var boxEl = document.getElementById('cust-fb-items-box');
  var comEl = document.getElementById('cust-fb-comment');

  var delDate = orderObj.deliveredAt
    ? new Date(orderObj.deliveredAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Recently delivered';
  if (subEl) subEl.textContent = orderObj.orderId + ' • Delivered ' + delDate;
  if (boxEl) {
    var summary = (orderObj.items && orderObj.items.length)
      ? orderObj.items.map(function (it) { return it.name + ' × ' + it.qty; }).join(', ')
      : ('Instant Pickup (' + (orderObj.deliveryType || 'Standard') + ')');
    boxEl.textContent = 'Order: ' + summary;
  }
  if (comEl) comEl.value = '';
  updateFeedbackModalSelectionUI();
  openModal('modal-customer-feedback');
}

function checkAndShowPendingFeedbackModal(preferredOrderId, fromNotifTap) {
  var custScreen = document.getElementById('screen-customer');
  if (!custScreen || !custScreen.classList.contains('active')) return;
  if (state.staffRole) return;
  var cust = getCurrentCustomer();
  if (!cust) return;

  var modal = document.getElementById('modal-customer-feedback');
  if (!modal) return;
  if (modal.classList.contains('open')) return;
  if (document.querySelector('.modal-backdrop.open')) return;

  var myPh = normalizeIndianPhone10(cust.phone);
  var targetOrd = null;

  if (preferredOrderId) {
    var pref = (state.orders || []).find(function (o) {
      return o && o.orderId === preferredOrderId && normalizeIndianPhone10(o.customerPhone) === myPh && o.status === 'Delivered';
    });
    if (pref && !(pref.customerFeedback && pref.customerFeedback.rating)) {
      if (fromNotifTap || (!pref.feedbackDismissedByCustomer && !isFeedbackDismissedLocally(pref.orderId))) {
        targetOrd = pref;
      }
    }
  } else {
    var cutoffMs = Date.now() - (7 * 24 * 60 * 60 * 1000);
    var myDelivered = (state.orders || []).filter(function (o) {
      if (!o || normalizeIndianPhone10(o.customerPhone) !== myPh || o.status !== 'Delivered') return false;
      var ts = Date.parse(o.deliveredAt || o.updatedAt || o.createdAt) || 0;
      return ts >= cutoffMs;
    }).sort(function (a, b) {
      return String(b.deliveredAt || b.updatedAt || b.createdAt || '').localeCompare(String(a.deliveredAt || a.updatedAt || a.createdAt || ''));
    });

    if (myDelivered.length > 0) {
      var latest = myDelivered[0];
      var alreadyRated = !!(latest.customerFeedback && latest.customerFeedback.rating);
      var alreadyDismissed = !!(latest.feedbackDismissedByCustomer || isFeedbackDismissedLocally(latest.orderId));
      if (!alreadyRated && !alreadyDismissed) {
        targetOrd = latest;
      }
    }
  }
  if (targetOrd) openCustomerFeedbackModal(targetOrd);
}

(function wireCustomerFeedbackModalHandlers() {
  var starsRow = document.getElementById('cust-fb-stars-row');
  if (starsRow) {
    starsRow.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-fb-star]');
      if (!btn) return;
      activeFeedbackStars = Number(btn.getAttribute('data-fb-star') || 0);
      updateFeedbackModalSelectionUI();
    });
  }
  var tagsRow = document.getElementById('cust-fb-tags-row');
  if (tagsRow) {
    tagsRow.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-fb-tag]');
      if (!chip) return;
      var tg = chip.getAttribute('data-fb-tag');
      var idx = activeFeedbackTags.indexOf(tg);
      if (idx === -1) activeFeedbackTags.push(tg);
      else activeFeedbackTags.splice(idx, 1);
      updateFeedbackModalSelectionUI();
    });
  }
  var dismissBtn = document.getElementById('cust-feedback-dismiss-btn');
  if (dismissBtn) {
    dismissBtn.addEventListener('click', function () {
      var oid = activeFeedbackOrderId;
      if (oid) {
        markFeedbackDismissedLocally(oid);
        var ord = state.orders.find(function (o) { return o && o.orderId === oid; });
        if (ord) {
          ord.feedbackDismissedByCustomer = true;
          if (typeof markOrderUpdatedLocally === 'function') markOrderUpdatedLocally(oid);
          writeJSON(KEYS.ORDERS, state.orders);
          pushOrderToCloud(ord);
        }
      }
      activeFeedbackOrderId = '';
      closeModal('modal-customer-feedback');
    });
  }
  var submitBtn = document.getElementById('cust-feedback-submit-btn');
  if (submitBtn) {
    submitBtn.addEventListener('click', function () {
      if (!(activeFeedbackStars >= 1 && activeFeedbackStars <= 5)) {
        showToast('Please tap 1 to 5 stars first.');
        return;
      }
      var oid = activeFeedbackOrderId;
      var ord = state.orders.find(function (o) { return o && o.orderId === oid; });
      if (!ord) {
        closeModal('modal-customer-feedback');
        return;
      }
      var comEl = document.getElementById('cust-fb-comment');
      var commentTxt = comEl ? comEl.value.trim() : '';
      ord.customerFeedback = {
        rating: activeFeedbackStars,
        tags: activeFeedbackTags.slice(),
        comment: commentTxt,
        submittedAt: new Date().toISOString(),
        customerName: ord.customerName || '',
        customerPhone: ord.customerPhone || '',
        orderId: ord.orderId
      };
      ord.feedbackDismissedByCustomer = true;
      markFeedbackDismissedLocally(oid);
      writeJSON(KEYS.ORDERS, state.orders);
      pushOrderToCloud(ord);
      showRoleNotification(
        'admin',
        '⭐ New ' + activeFeedbackStars + '★ Feedback (' + oid + ')',
        (ord.customerName || 'Customer') + ' rated ' + activeFeedbackStars + '/5' + (commentTxt ? (': ' + commentTxt.slice(0, 80)) : ''),
        { orderId: '__FB__' + oid, eventType: 'customer_feedback' }
      );
      activeFeedbackOrderId = '';
      closeModal('modal-customer-feedback');
      renderCustomerOrders();
      if (Number(ord.customerFeedback.rating) === 5) {
        showToast('🌟 Thank you for 5★! Share your review on Google Maps from Orders.');
      } else {
        showToast('🙏 Thank you for your ' + ord.customerFeedback.rating + '★ feedback!');
      }
    });
  }

  document.addEventListener('click', function (e) {
    var rateBtn = e.target.closest('[data-open-feedback-order]');
    if (rateBtn) {
      var oid = rateBtn.getAttribute('data-open-feedback-order');
      var ord = state.orders.find(function (o) { return o && o.orderId === oid; });
      if (ord) openCustomerFeedbackModal(ord);
    }
  });
})();


/* =========================================================
   CUSTOMER PULL-TO-REFRESH (SWIPE DOWN FROM TOP TO SYNC FIREBASE + WEATHER)
   ========================================================= */
(function wireCustomerPullToRefresh() {
  var screenEl = document.getElementById('screen-customer');
  var barEl = document.getElementById('cust-ptr-bar');
  var lblEl = document.getElementById('cust-ptr-label');
  var iconEl = document.getElementById('cust-ptr-icon');
  if (!screenEl || !barEl) return;

  var armed = false;
  var refreshing = false;
  var startY = 0;
  var startX = 0;
  var pullPx = 0;
  var THRESHOLD = 56;
  var MAX_PULL = 82;

  function getScrollTop() {
    return window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
  }

  function isBlockedTarget(target) {
    if (!target || !target.closest) return false;
    return !!target.closest('.map-picker-box, .sakura-map, .filter-chips-bar, input, textarea, select');
  }

  function hasAnyOpenOverlay() {
    return !!document.querySelector('.modal-backdrop.open, .share-sheet-backdrop.open, #order-confirm-overlay.open');
  }

  function collapseBar() {
    barEl.classList.remove('dragging', 'visible', 'ready', 'refreshing', 'done');
    barEl.style.height = '0px';
    if (iconEl) iconEl.textContent = '↓';
    if (lblEl) lblEl.textContent = 'Pull to refresh';
  }

  function triggerCloudRefresh() {
    refreshing = true;
    barEl.classList.remove('dragging', 'ready', 'done');
    barEl.classList.add('visible', 'refreshing');
    barEl.style.height = '48px';
    if (iconEl) iconEl.textContent = '↻';
    if (lblEl) lblEl.textContent = 'Syncing latest data...';

    var settled = false;
    function finishPtr(ok) {
      if (settled) return;
      settled = true;
      barEl.classList.remove('refreshing');
      barEl.classList.add('done');
      if (iconEl) iconEl.textContent = ok ? '✓' : '!';
      if (lblEl) lblEl.textContent = ok ? 'Updated!' : 'Offline / Retry';
      setTimeout(function () {
        refreshing = false;
        collapseBar();
      }, 650);
    }

    var safetyTimer = setTimeout(function () { finishPtr(true); }, 7000);

    try {
      var cust = getCurrentCustomer();
      var addr = getActiveAddress(cust);
      if (window.SakuraWeather && typeof window.SakuraWeather.updateForContext === 'function') {
        window.SakuraWeather.updateForContext(addr, true);
      }
    } catch (e) {}

    if (typeof pullAllFromCloud === 'function') {
      pullAllFromCloud(true, function (ok) {
        clearTimeout(safetyTimer);
        finishPtr(!!ok);
      });
    } else {
      clearTimeout(safetyTimer);
      finishPtr(true);
    }
  }

  screenEl.addEventListener('touchstart', function (ev) {
    if (refreshing || !screenEl.classList.contains('active')) return;
    if (ev.touches.length !== 1) return;
    if (getScrollTop() > 2 || hasAnyOpenOverlay() || isBlockedTarget(ev.target)) return;
    armed = true;
    pullPx = 0;
    startY = ev.touches[0].clientY;
    startX = ev.touches[0].clientX;
  }, { passive: true });

  screenEl.addEventListener('touchmove', function (ev) {
    if (!armed || refreshing || ev.touches.length !== 1) return;
    var dy = ev.touches[0].clientY - startY;
    var dx = ev.touches[0].clientX - startX;
    if (dy <= 0 || Math.abs(dx) > Math.abs(dy) * 1.15) {
      if (pullPx === 0) armed = false;
      return;
    }
    if (getScrollTop() > 2) {
      armed = false;
      collapseBar();
      return;
    }
    pullPx = Math.min(MAX_PULL, Math.round(dy * 0.48));
    if (pullPx > 8) {
      if (ev.cancelable) ev.preventDefault();
      barEl.classList.add('dragging', 'visible');
      barEl.style.height = pullPx + 'px';
      var isReady = pullPx >= THRESHOLD;
      barEl.classList.toggle('ready', isReady);
      if (lblEl) lblEl.textContent = isReady ? 'Release to refresh' : 'Pull to refresh';
    }
  }, { passive: false });

  function onTouchFinish() {
    if (!armed) return;
    armed = false;
    var finalPull = pullPx;
    pullPx = 0;
    if (refreshing) return;
    if (finalPull >= THRESHOLD) {
      triggerCloudRefresh();
    } else {
      collapseBar();
    }
  }

  screenEl.addEventListener('touchend', onTouchFinish);
  screenEl.addEventListener('touchcancel', onTouchFinish);
})();


var custTopbarBackEl = document.getElementById('cust-topbar-back-btn');
if (custTopbarBackEl) {
  custTopbarBackEl.addEventListener('click', function () {
    if (state.selectedCategoryId && state.selectedCategoryId !== 'ALL') {
      state.selectedCategoryId = 'ALL';
      syncCustomerTopbarHeader();
      renderQuickCategoryGrid();
      renderCatalog();
      scrollAppToTop();
    }
  });
}


document.addEventListener('click', function (e) {
  var pmBtn = e.target.closest('[data-pickup-mode]');
  if (pmBtn) {
    state.pickupMode = pmBtn.getAttribute('data-pickup-mode') === 'scheduled' ? 'scheduled' : 'instant';
    if (state.pickupMode === 'scheduled' && typeof ensureValidScheduledPickupSelection === 'function') {
      ensureValidScheduledPickupSelection();
    }
    syncPickupScheduleUI();
    return;
  }
  var sdBtn = e.target.closest('[data-sched-date]');
  if (sdBtn) {
    state.scheduledPickupDate = sdBtn.getAttribute('data-sched-date') || '';
    if (typeof ensureValidScheduledPickupSelection === 'function') ensureValidScheduledPickupSelection();
    syncPickupScheduleUI();
    return;
  }
  var ssBtn = e.target.closest('[data-sched-slot]');
  if (ssBtn) {
    state.scheduledPickupSlot = ssBtn.getAttribute('data-sched-slot') || '';
    syncPickupScheduleUI();
    return;
  }
  var cePm = e.target.closest('[data-ce-pickup-mode]');
  if (cePm && customerEditDraft) {
    customerEditDraft.pickupMode = cePm.getAttribute('data-ce-pickup-mode') === 'scheduled' ? 'scheduled' : 'instant';
    renderCustomerEditOrderModalBody();
    return;
  }
});

document.addEventListener('change', function (e) {
  if (e.target && e.target.id === 'ce-sched-date-select' && customerEditDraft) {
    customerEditDraft.scheduledPickupDate = e.target.value || '';
    var newSlots = getAvailablePickupSlotsForDate(customerEditDraft.scheduledPickupDate);
    customerEditDraft.scheduledPickupSlot = newSlots.length ? newSlots[0].label : '';
    renderCustomerEditOrderModalBody();
  }
});
