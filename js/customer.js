/* Sakura Dry Cleaners — Customer Portal Module (Home, Weather, Catalog, Bag, Orders, Account) */
'use strict';

(function initTermsGate() {
  var cb = document.getElementById('terms-accept-checkbox');
  var btn = document.getElementById('terms-continue-btn');
  cb.addEventListener('change', function () { btn.disabled = !cb.checked; });
  btn.addEventListener('click', function () {
    if (!cb.checked) return;
    localStorage.setItem(KEYS.TERMS, 'true');
    if (getCurrentCustomer()) {
      enterCustomerApp();
      ensureMandatoryLocationPermission('Customer');
    } else {
      renderLoginScreen();
      showScreen('screen-login');
      ensureMandatoryLocationPermission('Customer');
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
  st.className = 'pin-status-pill';
  st.textContent = '⚠️ Location pin required: Tap "Locate Me" or tap your house on the map above.';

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
  updateApkInstallButtons();
  var apkCard = document.getElementById('pwa-apk-install-card');
  if (apkCard) {
    apkCard.style.display = isInstalledApkOrStandaloneApp() ? 'none' : 'flex';
  }
  setTimeout(function () {
    initInteractiveMap('login-map-box', state.settings.shopLat, state.settings.shopLng, true, function (lat, lng) {
      updateLoginPinBanner(lat, lng);
    }, { scrollShield: true });
    acquireDeviceGpsOnce(
      function (fix) {
        var inst = mapInstances['login-map-box'];
        if (inst && inst.setPin) inst.setPin(fix.lat, fix.lng, true);
        else updateLoginPinBanner(fix.lat, fix.lng);
      },
      function () {},
      { allowNetworkFallback: true }
    );
  }, 120);
}

document.getElementById('login-gps-btn').addEventListener('click', function () {
  var st = document.getElementById('login-pin-status');
  st.textContent = 'Fetching GPS location...';
  acquireDeviceGpsOnce(
    function (fix) {
      var inst = mapInstances['login-map-box'];
      if (inst && inst.setPin) inst.setPin(fix.lat, fix.lng, true);
      else updateLoginPinBanner(fix.lat, fix.lng);
      showToast(fix.source === 'network' ? 'Approximate network location pinned—drag pin to exact house!' : 'GPS location pinned!');
    },
    function (err) {
      var reason = (err && err.code === 1)
        ? 'Location permission denied. Enable Location in phone/browser settings OR tap directly on the map above.'
        : '⚠️ GPS unavailable/timed out. Please turn ON phone GPS or tap directly on the map above.';
      st.textContent = reason;
      showToast('Tap directly on map to drop pin if GPS is off.');
    },
    { allowNetworkFallback: true }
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
  var phoneDigits = rawPhone.replace(/\D/g, '');
  var label = document.getElementById('login-addr-label').value;
  var addressText = document.getElementById('login-address').value.trim();
  var refUsed = document.getElementById('login-ref').value.trim().toUpperCase();

  if (!titleSel) {
    showToast('Naam se pehle Mr. / Mrs. / Miss select karna zaruri hai.');
    document.getElementById('login-title').focus();
    return;
  }
  if (!rawFirstName) {
    showToast('First Name daalna zaruri hai.');
    document.getElementById('login-first-name').focus();
    return;
  }
  if (phoneDigits.length < 10 || !addressText) {
    showToast('Please enter valid 10-digit Mobile Number and Address.');
    return;
  }
  var cleanFirst = rawFirstName.replace(/^(mr\.?|mrs\.?|miss)\s+/i, '').trim();
  var cleanLast = rawLastName.trim();
  var combinedName = (cleanFirst + (cleanLast ? (' ' + cleanLast) : '')).trim();
  var name = titleSel + ' ' + combinedName;
  if (!state.loginPinCoords || state.loginPinCoords.lat == null) {
    showToast('Location pin is mandatory! Tap "Locate Me" or drop a pin on the map.');
    return;
  }

  var lat = state.loginPinCoords.lat;
  var lng = state.loginPinCoords.lng;
  var mapsUrl = 'https://maps.google.com/?q=' + lat + ',' + lng;
  var addrId = 'addr_' + Date.now();
  var newAddrObj = {
    id: addrId,
    label: label || 'Home',
    text: addressText,
    lat: lat,
    lng: lng,
    mapsUrl: mapsUrl
  };

  var existing = state.customers[phoneDigits];
  if (existing) {
    existing.name = name;
    existing.addresses = existing.addresses || [];
    existing.addresses.unshift(newAddrObj);
    existing.activeAddressId = addrId;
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
    var mergedAddrs = [newAddrObj];
    if (prevArch && Array.isArray(prevArch.addresses)) {
      for (var aIdx = 0; aIdx < prevArch.addresses.length; aIdx++) {
        var oldA = prevArch.addresses[aIdx];
        if (oldA && oldA.text && oldA.text !== newAddrObj.text) {
          mergedAddrs.push(oldA);
        }
      }
    }
    state.customers[phoneDigits] = {
      name: name,
      phone: phoneDigits,
      addresses: mergedAddrs,
      activeAddressId: addrId,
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
  localStorage.removeItem(KEYS.PENDING_REF);
  enterCustomerApp();
});


function enterCustomerApp() {
  syncAllLogos(window.SAKURA_ACTIVE_LOGO, true);
  applyThemeMode(state.theme);
  showScreen('screen-customer');
  switchCustomerTab('home');
  refreshCustomerUI();
  scrollAppToTop();
  setTimeout(scrollAppToTop, 60);
  setTimeout(scrollAppToTop, 220);
}

function switchCustomerTab(tabName) {
  var topbar = document.querySelector('#screen-customer .app-topbar');
  if (topbar) {
    topbar.classList.toggle('topbar-plain', tabName !== 'home');
  }
  var panes = document.querySelectorAll('.tab-pane');
  for (var i = 0; i < panes.length; i++) panes[i].classList.remove('active');
  var target = document.getElementById('tab-' + tabName);
  if (target) target.classList.add('active');

  var navBtns = document.querySelectorAll('.nav-btn');
  for (var j = 0; j < navBtns.length; j++) {
    navBtns[j].classList.toggle('active', navBtns[j].getAttribute('data-tab') === tabName);
  }

  if (tabName === 'cart') renderCart();
  if (tabName === 'orders') renderCustomerOrders();
  if (tabName === 'account') renderAccountTab();
  scrollAppToTop();
}


/* =========================================================
   FREE LOCATION-BASED WEATHER (OPEN-METEO, NO API KEY)
   Uses saved address pin lat/lng — works even without GPS prompt
   ========================================================= */
var WEATHER_CACHE_KEY = 'sakura_weather_cache_v1';
var weatherCache = readJSON(WEATHER_CACHE_KEY, {});

var ALL_WX_CLASSES = [
  'wx-sunny', 'wx-cloudy', 'wx-fog', 'wx-rain',
  'wx-snow', 'wx-hail', 'wx-hailstorm', 'wx-wind', 'wx-windstorm', 'wx-cold-dry',
  'sky-night', 'sky-day'
];

function getCurrentSeasonInfo(dateObj) {
  var m = (dateObj || new Date()).getMonth() + 1;
  if (m === 12 || m === 1 || m === 2) return { key: 'winter', label: 'Winter' };
  if (m >= 3 && m <= 6) return { key: 'summer', label: 'Summer' };
  if (m >= 7 && m <= 9) return { key: 'monsoon', label: 'Monsoon' };
  return { key: 'autumn', label: 'Autumn' };
}

/* Calendar lunar cycle calculation:
   - Below or equal to half moon: shows only the lit portion (crescent / half)
   - Half moon or more: capped as a half moon with a clean side cut (no full/gibbous circle) */
function getLunarPhaseInfo(dateObj) {
  var d = dateObj || new Date();
  // Accurate reference New Moon: Dec 9, 2026 00:52 UTC (~06:22 IST)
  var refUtc = Date.UTC(2026, 11, 9, 0, 52, 0);
  var nowUtc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
  var synodicMonth = 29.530588853;
  var daysSince = (nowUtc - refUtc) / 86400000;
  var phaseFrac = ((daysSince % synodicMonth) + synodicMonth) % synodicMonth / synodicMonth; // 0 = New Moon, 0.5 = Full Moon
  var illum = 0.5 * (1 - Math.cos(2 * Math.PI * phaseFrac)); // 0..1
  var isWaxing = phaseFrac < 0.5;
  // If illumination is below half, display actual visible sliver/crescent (at least ~4% crescent for clear visual);
  // if half or above, cap at half moon with a clean side cut.
  var isCappedHalf = illum >= 0.5;
  var visibleFrac = isCappedHalf ? 0.5 : Math.max(0.06, illum);
  return {
    illum: illum,
    visibleFrac: visibleFrac,
    isCappedHalf: isCappedHalf,
    isWaxing: isWaxing
  };
}

/* Renders visible crescent or side-cut half moon without full circle or covered-disc look */
function buildMoonPhaseSvg(lunar) {
  var info = lunar || getLunarPhaseInfo(new Date());
  var cx = 23, cy = 23, r = 12.5;
  var topY = cy - r;
  var botY = cy + r;
  var pathD = '';

  if (info.isCappedHalf) {
    if (info.isWaxing) {
      pathD = 'M ' + cx + ' ' + topY + ' A ' + r + ' ' + r + ' 0 0 1 ' + cx + ' ' + botY + ' Z';
    } else {
      pathD = 'M ' + cx + ' ' + topY + ' A ' + r + ' ' + r + ' 0 0 0 ' + cx + ' ' + botY + ' Z';
    }
  } else {
    // Crescent: outer arc + inner arc offset in X so a thin bright crescent sliver is clearly visible
    var frac = Math.max(0.06, Math.min(0.49, info.visibleFrac));
    var rx = Math.max(3.5, (1 - frac * 1.6) * r);
    if (info.isWaxing) {
      pathD =
        'M ' + cx + ' ' + topY +
        ' A ' + r + ' ' + r + ' 0 0 1 ' + cx + ' ' + botY +
        ' A ' + rx.toFixed(2) + ' ' + r + ' 0 0 0 ' + cx + ' ' + topY + ' Z';
    } else {
      pathD =
        'M ' + cx + ' ' + topY +
        ' A ' + r + ' ' + r + ' 0 0 0 ' + cx + ' ' + botY +
        ' A ' + rx.toFixed(2) + ' ' + r + ' 0 0 1 ' + cx + ' ' + topY + ' Z';
    }
  }

  return (
    '<svg class="topbar-wx-svg" viewBox="0 0 46 46" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<radialGradient id="sakuraMoonSoftGlow" cx="50%" cy="50%" r="55%">' +
          '<stop offset="0%" stop-color="#E0F2FE" stop-opacity="0.34" />' +
          '<stop offset="100%" stop-color="#38BDF8" stop-opacity="0" />' +
        '</radialGradient>' +
      '</defs>' +
      '<circle cx="23" cy="23" r="19" fill="url(#sakuraMoonSoftGlow)" />' +
      '<path d="' + pathD + '" fill="#F8FAFC" />' +
    '</svg>'
  );
}

/* Physics-aware animated weather visuals for every sky & air condition */
function buildDayWeatherSvg(wxKey) {
  var rays = '';
  for (var deg = 0; deg < 360; deg += 30) {
    rays += '<line x1="23" y1="4" x2="23" y2="7.8" stroke="#FACC15" stroke-width="2" stroke-linecap="round" transform="rotate(' + deg + ' 23 23)" />';
  }
  var sunCore =
    '<circle cx="23" cy="23" r="19" fill="url(#sakuraSunSoftGlow)" />' +
    '<g class="wx-anim-sun-rays">' + rays + '</g>' +
    '<circle cx="23" cy="23" r="10" fill="url(#sakuraSunGrad)" />';

  // Crisp cold winter/dry sun: pale icy-gold disc + still frost crystals around it (no gale wind)
  var coldDrySvg =
    '<circle cx="23" cy="23" r="19" fill="url(#sakuraFrostGlow)" />' +
    '<g class="wx-anim-sun-rays" opacity="0.72">' + rays + '</g>' +
    '<circle cx="23" cy="23" r="9.5" fill="#BAE6FD" stroke="#E0F2FE" stroke-width="1.4" />' +
    '<g fill="none" stroke="#E0F2FE" stroke-width="1.3" stroke-linecap="round">' +
      '<path d="M9 11 L13 15 M13 11 L9 15" />' +
      '<path d="M33 31 L37 35 M37 31 L33 35" />' +
    '</g>';

  var cloudSvg =
    '<g class="wx-anim-cloud">' +
      '<path d="M13 33 H34 A6.2 6.2 0 0 0 34.5 20.6 A8.6 8.6 0 0 0 17.6 18.8 A5.8 5.8 0 0 0 13 33 Z" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="0.9" />' +
    '</g>';

  var rainOverlay =
    '<g class="wx-anim-rain" stroke="#38BDF8" stroke-width="1.9" stroke-linecap="round">' +
      '<line x1="16" y1="35" x2="14" y2="40" />' +
      '<line x1="23" y1="35" x2="21" y2="40" />' +
      '<line x1="30" y1="35" x2="28" y2="40" />' +
    '</g>';

  var snowOverlay =
    '<g class="wx-anim-rain" fill="#FFFFFF">' +
      '<circle cx="16" cy="37" r="1.7" />' +
      '<circle cx="23" cy="39" r="1.7" />' +
      '<circle cx="30" cy="37" r="1.7" />' +
    '</g>';

  var hailOverlay =
    '<g class="wx-anim-rain" fill="#E0F2FE" stroke="#0284C7" stroke-width="0.8">' +
      '<polygon points="16,35 18.5,38 16,41 13.5,38" />' +
      '<polygon points="24,36 26.5,39 24,42 21.5,39" />' +
      '<polygon points="31,35 33.5,38 31,41 28.5,38" />' +
    '</g>';

  var windOverlay =
    '<g class="wx-anim-cloud" fill="none" stroke="#E0F2FE" stroke-width="1.7" stroke-linecap="round">' +
      '<path d="M9 13 H33 A3.2 3.2 0 1 0 30.8 9.8" />' +
      '<path d="M11 35 H35 A2.8 2.8 0 1 1 33 37.8" />' +
    '</g>';

  var inner = sunCore;
  if (wxKey === 'cold-dry') {
    inner = coldDrySvg;
  } else if (wxKey === 'cloudy' || wxKey === 'fog') {
    inner = '<circle cx="30" cy="14" r="6.5" fill="#FACC15" opacity="0.88" />' + cloudSvg;
  } else if (wxKey === 'rain') {
    inner = cloudSvg + rainOverlay;
  } else if (wxKey === 'hail' || wxKey === 'hailstorm') {
    inner = cloudSvg + hailOverlay;
  } else if (wxKey === 'snow') {
    inner = cloudSvg + snowOverlay;
  } else if (wxKey === 'wind' || wxKey === 'windstorm') {
    inner = sunCore + windOverlay;
  }

  return (
    '<svg class="topbar-wx-svg" viewBox="0 0 46 46" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<radialGradient id="sakuraSunSoftGlow" cx="50%" cy="50%" r="55%">' +
          '<stop offset="0%" stop-color="#FDE047" stop-opacity="0.38" />' +
          '<stop offset="100%" stop-color="#F59E0B" stop-opacity="0" />' +
        '</radialGradient>' +
        '<radialGradient id="sakuraFrostGlow" cx="50%" cy="50%" r="55%">' +
          '<stop offset="0%" stop-color="#BAE6FD" stop-opacity="0.35" />' +
          '<stop offset="100%" stop-color="#38BDF8" stop-opacity="0" />' +
        '</radialGradient>' +
        '<linearGradient id="sakuraSunGrad" x1="0%" y1="0%" x2="100%" y2="100%">' +
          '<stop offset="0%" stop-color="#FEF08A" />' +
          '<stop offset="55%" stop-color="#FACC15" />' +
          '<stop offset="100%" stop-color="#EA580C" />' +
        '</linearGradient>' +
      '</defs>' +
      inner +
    '</svg>'
  );
}

var shooterScheduleTimer = null;

function stopRandomShootingStars() {
  if (shooterScheduleTimer) {
    clearTimeout(shooterScheduleTimer);
    shooterScheduleTimer = null;
  }
  var sc = document.getElementById('sky-shooters-container');
  if (sc) sc.innerHTML = '';
}

/* Launch one smooth shooting star along a fixed single angle (154 deg) */
function spawnSingleShootingStar() {
  var sc = document.getElementById('sky-shooters-container');
  var header = document.querySelector('#screen-customer .app-topbar');
  if (!sc || !header) return;
  var w = header.clientWidth || 360;
  var h = header.clientHeight || 76;

  // Keep travel distance well inside the 76px bar height so it glides smoothly like a shooting star
  var maxTravelByHeight = Math.max(46, Math.floor((h * 0.56) / 0.4384));
  var travelPx = Math.round(52 + Math.random() * Math.min(54, Math.max(14, maxTravelByHeight - 52)));
  var horizSpan = Math.round(travelPx * 0.8988);
  var vertSpan = Math.round(travelPx * 0.4384);

  var sx = Math.round(Math.max(horizSpan + 24, w * (0.55 + Math.random() * 0.36)));
  var sy = Math.round(6 + Math.random() * Math.max(4, h * 0.22));
  var durMs = Math.round(920 + Math.random() * 280); // smooth ~0.92s to 1.2s glide

  var el = document.createElement('div');
  el.className = 'sky-shooting-star';
  el.style.setProperty('--sx', sx + 'px');
  el.style.setProperty('--sy', sy + 'px');
  el.style.setProperty('--travel', travelPx + 'px');
  el.style.animation = 'sakuraMeteorFlight ' + durMs + 'ms cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards';
  sc.appendChild(el);

  setTimeout(function () {
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }, durMs + 120);
}

/* Random timing & random count (max 2), with 0.5s–3.0s gap between two stars */
function scheduleNextShootingWave() {
  if (shooterScheduleTimer) clearTimeout(shooterScheduleTimer);
  var waveGapMs = Math.round(1400 + Math.random() * 3800);
  shooterScheduleTimer = setTimeout(function () {
    var header = document.querySelector('#screen-customer .app-topbar');
    if (header && header.classList.contains('sky-night')) {
      var count = Math.floor(Math.random() * 2) + 1; // 1 or 2 stars max
      spawnSingleShootingStar();
      if (count === 2) {
        var betweenGapMs = Math.round(500 + Math.random() * 2500); // strictly 0.5s to 3.0s
        setTimeout(function () {
          var hNow = document.querySelector('#screen-customer .app-topbar');
          if (hNow && hNow.classList.contains('sky-night')) {
            spawnSingleShootingStar();
          }
        }, betweenGapMs);
      }
    }
    scheduleNextShootingWave();
  }, waveGapMs);
}

/* Populate twinkling stars + random shooting star waves at night */
function renderNightStars(showStars) {
  var box = document.getElementById('sky-stars-container');
  if (!box) return;
  if (!showStars) {
    box.innerHTML = '';
    stopRandomShootingStars();
    return;
  }
  if (box.childElementCount === 0) {
    var coords = [
      [14, 18, 2.0, '2.2s', '0.1s'], [28, 52, 1.5, '3.1s', '0.6s'], [44, 24, 2.2, '2.5s', '1.1s'],
      [56, 60, 1.6, '3.4s', '0.3s'], [68, 18, 2.0, '2.7s', '0.9s'], [76, 48, 1.7, '3.0s', '1.4s'],
      [84, 22, 2.2, '2.4s', '0.2s'], [91, 64, 1.8, '3.2s', '0.8s'], [95, 30, 1.5, '2.9s', '1.2s'],
      [38, 68, 1.4, '3.5s', '0.5s'], [62, 34, 1.5, '2.6s', '1.0s'], [72, 72, 1.4, '3.3s', '0.4s']
    ];
    box.innerHTML = coords.map(function (pt) {
      return (
        '<span class="sky-star-dot" style="left:' + pt[0] + '%;top:' + pt[1] + '%;width:' + pt[2] + 'px;height:' + pt[2] + 'px;--tw-dur:' + pt[3] + ';--tw-delay:' + pt[4] + ';"></span>'
      );
    }).join('');
  }
  if (!shooterScheduleTimer) {
    scheduleNextShootingWave();
  }
}

/* Cafe glass window raindrops: droplets cling on glass, some slide down leaving thin wet trails */
function renderCafeGlassDrops(isRainy) {
  var wrap = document.getElementById('sky-glass-drops');
  if (!wrap) return;
  if (!isRainy) {
    wrap.innerHTML = '';
    return;
  }
  if (wrap.childElementCount > 0) return;

  var beads = [
    [18, 10, 7, '3px', '18px', '4.6s', '0.2s', true],
    [34, 26, 5, '2px', '0px',  '5.4s', '1.1s', false],
    [52, 14, 8, '4px', '24px', '4.2s', '0.7s', true],
    [66, 34, 6, '2px', '0px',  '6.0s', '1.9s', false],
    [78, 12, 9, '5px', '28px', '4.5s', '0.4s', true],
    [88, 28, 5, '2px', '0px',  '5.1s', '2.4s', false],
    [94, 16, 7, '3px', '20px', '4.9s', '1.5s', true],
    [42, 42, 6, '2px', '14px', '5.7s', '2.8s', true],
    [72, 46, 5, '2px', '0px',  '4.8s', '0.9s', false],
    [84, 52, 7, '3px', '18px', '5.3s', '1.7s', true]
  ];
  wrap.innerHTML = beads.map(function (b) {
    var cls = 'glass-drop-bead' + (b[7] ? ' is-sliding' : '');
    return (
      '<span class="' + cls + '" style="' +
        '--d-x:' + b[0] + '%;' +
        '--d-y:' + b[1] + 'px;' +
        '--d-sz:' + b[2] + 'px;' +
        '--d-cling:' + b[3] + ';' +
        '--d-slide:' + b[4] + ';' +
        '--d-dur:' + b[5] + ';' +
        '--d-delay:' + b[6] + ';' +
        '--d-drift:' + (b[7] ? '2px' : '0px') + ';' +
      '"></span>'
    );
  }).join('');
}

function resolveIsDaytime(apiIsDay, dateObj) {
  if (apiIsDay === 1 || apiIsDay === true) return true;
  if (apiIsDay === 0 || apiIsDay === false) return false;
  var hr = (dateObj || new Date()).getHours();
  return hr >= 6 && hr < 18;
}

function renderColdDryStillAir(isColdDry) {
  var box = document.getElementById('sky-cold-air-layer');
  if (!box) return;
  if (!isColdDry) {
    box.innerHTML = '';
    return;
  }
  if (box.childElementCount > 0) return;
  var motes = [
    [16, 16, 2.2, '6.4s', '0.2s', '1.5px'],
    [32, 44, 1.8, '7.2s', '1.1s', '-1.5px'],
    [48, 22, 2.0, '5.8s', '2.0s', '1px'],
    [62, 54, 1.7, '6.9s', '0.8s', '-1px'],
    [74, 18, 2.2, '6.1s', '1.7s', '2px'],
    [85, 42, 1.9, '7.5s', '0.5s', '-1.5px'],
    [92, 26, 2.0, '6.6s', '2.4s', '1px']
  ];
  box.innerHTML = motes.map(function (m) {
    return (
      '<span class="cold-still-mote" style="left:' + m[0] + '%;top:' + m[1] + 'px;width:' + m[2] + 'px;height:' + m[2] + 'px;--cm-dur:' + m[3] + ';--cm-delay:' + m[4] + ';--cm-dx:' + m[5] + ';"></span>'
    );
  }).join('');
}

function classifyWeatherForecast(code, windKmh, isDay, tempC) {
  var c = Number(code);
  var w = Number(windKmh || 0);
  var day = !!isDay;
  var t = (tempC != null && !isNaN(Number(tempC))) ? Number(tempC) : null;

  if (c === 96 || c === 99) {
    return { key: 'hailstorm', label: 'Hailstorm', scene: 'linear-gradient(125deg, #0B1020 0%, #172554 55%, #1E3A8A 100%)' };
  }
  if (w >= 65 || (c >= 95 && w >= 45)) {
    return { key: 'windstorm', label: 'Windstorm', scene: 'linear-gradient(125deg, #0B1120 0%, #1E293B 55%, #0369A1 100%)' };
  }
  if (w >= 38) {
    return { key: 'wind', label: 'High Winds', scene: 'linear-gradient(125deg, #0B1120 0%, #172554 55%, #1D4ED8 100%)' };
  }
  if (c === 77 || (c >= 85 && c <= 86)) {
    return { key: 'hail', label: 'Hail', scene: 'linear-gradient(125deg, #0B1120 0%, #1E293B 55%, #1D4ED8 100%)' };
  }
  if (c >= 71 && c <= 75) {
    return { key: 'snow', label: 'Snow', scene: 'linear-gradient(125deg, #0F172A 0%, #1E3A8A 58%, #3B82F6 100%)' };
  }
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c === 95) {
    return { key: 'rain', label: c === 95 ? 'Storm Rain' : 'Rain', scene: 'linear-gradient(125deg, #090E1A 0%, #172554 55%, #1E40AF 100%)' };
  }
  if (c === 45 || c === 48) {
    return { key: 'fog', label: 'Foggy', scene: 'linear-gradient(125deg, #0F172A 0%, #1E293B 58%, #334155 100%)' };
  }
  // Calm, dry, cold air: clear sky + low temperature (<= 16°C) + calm/light air (< 14 km/h)
  if ((c === 0 || c === 1) && t != null && t <= 16 && w < 14) {
    return {
      key: 'cold-dry',
      label: day ? 'Cold & Dry' : 'Still Cold Night',
      scene: day
        ? 'linear-gradient(125deg, #0B172A 0%, #16325B 56%, #1E40AF 100%)'
        : 'linear-gradient(125deg, #060B17 0%, #0F2342 56%, #1A365D 100%)'
    };
  }
  if (c === 0 || c === 1) {
    if (day) {
      return { key: 'sunny', label: 'Clear Sky', scene: 'linear-gradient(125deg, #0F172A 0%, #1D4ED8 58%, #2563EB 100%)' };
    }
    return { key: 'cloudy', label: 'Clear Night', scene: 'linear-gradient(125deg, #070A14 0%, #101935 55%, #1E293B 100%)' };
  }
  return {
    key: 'cloudy',
    label: day ? 'Cloudy' : 'Cloudy Night',
    scene: day
      ? 'linear-gradient(125deg, #0F172A 0%, #1E293B 55%, #2563EB 100%)'
      : 'linear-gradient(125deg, #070A14 0%, #111827 55%, #1E293B 100%)'
  };
}

function renderWeatherPill(data) {
  var mainEl = document.getElementById('topbar-wx-main');
  var metaEl = document.getElementById('topbar-wx-meta');
  var artBox = document.getElementById('topbar-wx-art-box');
  var header = document.querySelector('#screen-customer .app-topbar');
  if (!mainEl || !metaEl) return;

  var now = new Date();
  var season = getCurrentSeasonInfo(now);
  var isDay = resolveIsDaytime(data && data.isDay, now);
  var lunar = getLunarPhaseInfo(now);

  if (header) {
    for (var i = 0; i < ALL_WX_CLASSES.length; i++) header.classList.remove(ALL_WX_CLASSES[i]);
    header.classList.remove('wx-cold-dry');
    header.style.removeProperty('--weather-scene');
  }

  var wxCode = (data && data.code != null) ? Number(data.code) : 0;
  var clearNight = !isDay && (wxCode === 0 || wxCode === 1);
  renderNightStars(clearNight);
  var currentWxKey = (data && data.temp != null) ? classifyWeatherForecast(data.code, data.wind, isDay, data.temp).key : 'none';
  renderColdDryStillAir(currentWxKey === 'cold-dry');
  renderCafeGlassDrops(currentWxKey === 'rain' || currentWxKey === 'hailstorm');

  if (!data || data.temp == null) {
    mainEl.textContent = '--°';
    metaEl.textContent = season.label;
    if (header) header.classList.add(isDay ? 'sky-day' : 'sky-night');
    if (artBox) artBox.innerHTML = isDay ? buildDayWeatherSvg('sunny') : buildMoonPhaseSvg(lunar);
    return;
  }

  var wx = classifyWeatherForecast(data.code, data.wind, isDay, data.temp);
  var tempRound = Math.round(Number(data.temp));
  mainEl.textContent = tempRound + '° ' + wx.label;
  metaEl.textContent = season.label;

  if (header) {
    header.style.setProperty('--weather-scene', wx.scene);
    header.classList.add(isDay ? 'sky-day' : 'sky-night');
    header.classList.add('wx-' + wx.key);
  }

  if (artBox) {
    if (isDay) {
      artBox.innerHTML = buildDayWeatherSvg(wx.key);
    } else {
      artBox.innerHTML = buildMoonPhaseSvg(lunar);
    }
  }
}

function updateWeatherForSavedPin(addrObj) {
  var lat = (addrObj && addrObj.lat != null && !isNaN(Number(addrObj.lat)))
    ? Number(addrObj.lat)
    : Number(state.settings.shopLat || 29.3854421);
  var lng = (addrObj && addrObj.lng != null && !isNaN(Number(addrObj.lng)))
    ? Number(addrObj.lng)
    : Number(state.settings.shopLng || 76.9487159);

  var coordKey = lat.toFixed(3) + ',' + lng.toFixed(3);
  var cached = weatherCache[coordKey];
  if (cached && cached.temp != null) {
    renderWeatherPill(cached);
    if (Date.now() - Number(cached.fetchedAt || 0) < 900000) {
      return;
    }
  }

  var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(lat) +
            '&longitude=' + encodeURIComponent(lng) + '&current_weather=true';
  try {
    fetch(url, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('Weather HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) {
        var cw = json && json.current_weather;
        if (!cw || cw.temperature == null) return;
        var entry = {
          temp: cw.temperature,
          code: cw.weathercode,
          wind: cw.windspeed,
          isDay: cw.is_day,
          fetchedAt: Date.now()
        };
        weatherCache[coordKey] = entry;
        try {
          localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(weatherCache));
        } catch (e) {}
        renderWeatherPill(entry);
      })
      .catch(function () {});
  } catch (e) {}
}

function refreshCustomerUI() {
  var cust = getCurrentCustomer();
  if (!cust) return;
  var addr = getActiveAddress(cust);
  var addrSummary = addr ? (addr.label + ': ' + addr.text) : 'No address saved';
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
      instBtn.textContent = '⚡ Book Instant Pickup';
    }
  }
  document.getElementById('home-express-pct').textContent = state.settings.expressSurchargePct;
  document.getElementById('cart-express-pct').textContent = state.settings.expressSurchargePct;
  updateCloudBadgeUI();
  applyThemeMode(state.theme);

  updateWeatherForSavedPin(addr);
  syncDeliveryToggles();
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
        '<span class="cat-icon-pill">' + esc(getCategoryIcon(cat.id)) + '</span>' +
        '<span style="font-size:11.5px;font-weight:800;color:var(--black);line-height:1.25;">' + esc(cat.name) + '</span>' +
        '<span style="font-size:10.5px;color:var(--royal-deep);font-weight:700;">' + count + ' items</span>' +
      '</button>'
    );
  }).join('');
}

function renderCatalog() {
  var container = document.getElementById('catalog-container');
  var catFilter = state.selectedCategoryId;

  var htmlParts = [];
  for (var c = 0; c < state.catalog.length; c++) {
    var cat = state.catalog[c];
    if (cat.visible === false) continue;
    if (catFilter !== 'ALL' && cat.id !== catFilter) continue;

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
      var priceStr = formatPriceDisplay(item.minPrice, item.maxPrice, item.unitLabel);

      var actionHtml = qty > 0
        ? '<div class="qty-stepper">' +
            '<button type="button" data-cart-action="dec" data-item-id="' + esc(item.id) + '" aria-label="Decrease">−</button>' +
            '<span>' + qty + '</span>' +
            '<button type="button" data-cart-action="inc" data-item-id="' + esc(item.id) + '" aria-label="Increase">+</button>' +
          '</div>'
        : '<button type="button" class="add-btn" data-cart-action="inc" data-item-id="' + esc(item.id) + '">+ Add</button>';

      return (
        '<div class="item-row">' +
          '<div class="item-info">' +
            '<div class="item-name">' + esc(item.name) + '</div>' +
            '<div class="item-meta">' +
              (item.showPriceTag !== false ? '<span class="item-price">' + esc(priceStr) + '</span>' : '') +
              (item.showServiceTag !== false && item.service ? '<span class="royal-badge" style="padding:1px 7px;font-size:10.5px;">' + esc(item.service) + '</span>' : '') +
              (item.showNoteTag !== false ? (
                (item.customNote && String(item.customNote).trim())
                  ? '<span class="range-note">' + esc(String(item.customNote).trim()) + '</span>'
                  : ((isRange ? '<span class="range-note">Max price shown • Staff confirms discount</span>' : '') +
                     (isPerSqFt ? '<span class="range-note">Measured in sq. ft. at pickup</span>' : ''))
              ) : '') +
            '</div>' +
          '</div>' +
          actionHtml +
        '</div>'
      );
    }).join('');

    htmlParts.push(
      '<div class="category-block">' +
        '<div class="category-header">' +
          '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
            '<span style="font-size:17px;line-height:1;">' + esc(getCategoryIcon(cat.id)) + '</span>' +
            '<h3 style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(cat.name) + '</h3>' +
          '</div>' +
          '<span style="font-size:11px;color:#93C5FD;font-weight:700;">' + matchedItems.length + ' items</span>' +
        '</div>' +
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
        out[id] = {
          itemId: val.itemId || id,
          name: String(val.name || ''),
          categoryName: String(val.categoryName || ''),
          service: String(val.service || 'Dry Clean'),
          unitLabel: String(val.unitLabel || ''),
          qty: q,
          minPrice: Number(val.minPrice || 0),
          maxPrice: (val.maxPrice != null && Number(val.maxPrice) > Number(val.minPrice || 0)) ? Number(val.maxPrice) : null,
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
  var baseMin = 0;
  var baseMax = 0;
  var hasRange = false;

  for (var i = 0; i < cartItemsList.length; i++) {
    var row = cartItemsList[i];
    var unitMin = row.confirmedUnitPrice != null ? Number(row.confirmedUnitPrice) : Number(row.minPrice);
    var unitMax = row.confirmedUnitPrice != null
      ? Number(row.confirmedUnitPrice)
      : (row.maxPrice != null && Number(row.maxPrice) > Number(row.minPrice) ? Number(row.maxPrice) : unitMin);

    if (row.confirmedUnitPrice == null && ((row.maxPrice != null && Number(row.maxPrice) > Number(row.minPrice)) || row.unitLabel)) {
      hasRange = true;
    }
    baseMin += unitMin * row.qty;
    baseMax += unitMax * row.qty;
  }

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
  document.getElementById('cart-address-display').textContent = addr ? (addr.label + ': ' + addr.text) : '';
  var cartDistEl = document.getElementById('cart-distance-display');
  var cartSubmitBtn = document.getElementById('submit-whatsapp-order-btn');
  if (delInfo.outOfRange) {
    cartDistEl.style.color = 'var(--red)';
    cartDistEl.textContent = '🚫 ' + delInfo.label;
    if (cartSubmitBtn) {
      cartSubmitBtn.disabled = true;
      cartSubmitBtn.textContent = '🚫 Pickup Unavailable (Outside ' + delInfo.maxKm + ' km Range)';
    }
  } else {
    cartDistEl.style.color = 'var(--royal-deep)';
    cartDistEl.textContent = delInfo.label;
    if (cartSubmitBtn) {
      cartSubmitBtn.disabled = false;
      cartSubmitBtn.textContent = '✓ Place Pickup Order';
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
      confirmedUnitPrice: null
    });

    listHtml.push(
      '<div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;">' +
        '<div style="min-width:0;flex:1;">' +
          '<div style="font-size:14px;font-weight:800;">' + esc(cEntry.name) + '</div>' +
          '<div style="font-size:11.5px;color:var(--muted);">' + esc(cEntry.categoryName) + ' • ' + esc(cEntry.service) + '</div>' +
          '<div style="font-size:13px;font-weight:800;margin-top:3px;">' +
            esc(formatPriceDisplay(cEntry.minPrice, cEntry.maxPrice, cEntry.unitLabel)) + ' × ' + qty +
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

  var billRows = [
    '<div style="display:flex;justify-content:space-between;"><span>Items Subtotal</span><strong>' + subtotalStr + '</strong></div>',
    '<div style="display:flex;justify-content:space-between;color:var(--royal-deep);"><span>' + distText + '</span><strong>' + feeStr + '</strong></div>'
  ];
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
        : formatPriceDisplay(it.minPrice, it.maxPrice, it.unitLabel);
      lines.push((i + 1) + '. ' + it.name + ' [' + it.service + '] × ' + it.qty + ' — ' + unitText);
    }
    var totals = computeCartTotals(order.items, order.deliveryType, delFee);
    var totText = totals.hasRange
      ? (formatINR(totals.totalMin) + ' – ' + formatINR(totals.totalMax) + ' (Max price shown • Staff confirms discount)')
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

function showOrderConfirmedOverlay(orderId, deliveryType, deliveryFee) {
  var ov = document.getElementById('order-confirm-overlay');
  var pill = document.getElementById('confirm-overlay-pill');
  var tag = document.getElementById('confirm-overlay-tagline');
  var feeTxt = Number(deliveryFee || 0) === 0 ? 'Free Delivery' : ('₹' + Number(deliveryFee) + ' Delivery');
  if (pill) pill.textContent = orderId + ' • ' + (deliveryType || 'Standard') + ' • ' + feeTxt;
  if (tag) {
    tag.textContent = (deliveryType === 'Express')
      ? 'Sit back & relax — our Sakura rider is on priority dispatch for your doorstep pickup.'
      : 'Sit back & relax — our Sakura rider is getting ready for your doorstep pickup.';
  }
  playSakuraConfirmChime();
  if (ov) {
    ov.classList.add('open');
    ov.onclick = function () {
      ov.classList.remove('open');
    };
  }
}

function createAndDispatchOrder(isInstantPickup, noteText) {
  if (state.settings && state.settings.bookingOpen === false) {
    showToast(state.settings.bookingClosedMsg || 'Bookings are temporarily paused.');
    return;
  }
  var cust = getCurrentCustomer();
  var addr = getActiveAddress(cust);
  if (!cust || !addr) {
    showToast('Please select a saved pickup address first.');
    return;
  }
  if (addr.lat == null || addr.lng == null) {
    showToast('Please pin your doorstep location on the map first.');
    openAddressBookModal();
    return;
  }

  var delInfo = getAddressDeliveryInfo(addr);
  if (delInfo.outOfRange) {
    showToast('Sorry! Doorstep pickup is only available within ' + delInfo.maxKm + ' km of Sakura Dry Cleaners.');
    return;
  }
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
      confirmedUnitPrice: null
    });
  }
  if (!isInstantPickup && !snapshotItems.length) {
    showToast('Your garment bag is empty.');
    return;
  }

  var wasOffline = isAppOffline();
  var placedIso = new Date().toISOString();
  var orderId = 'SKR-' + String(Date.now()).slice(-5) + String(Math.floor(10 + Math.random() * 89));
  var lockedExpressPct = state.deliveryType === 'Express'
    ? Number(state.settings.expressSurchargePct != null ? state.settings.expressSurchargePct : 30)
    : 0;
  var lockedExpressRule = state.deliveryType === 'Express' ? 'pct_or_min50' : 'none';
  var orderObj = {
    orderId: orderId,
    createdAt: placedIso,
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
  showRoleNotification('admin', 'New Order ' + orderId, cust.name + ' booked ' + orderObj.deliveryType + ' pickup.', { orderId: orderId });
  showRoleNotification('rider', 'New Pickup ' + orderId, 'Address: ' + addr.text, { orderId: orderId });
  showRoleNotification('employee', 'Order Logged ' + orderId, orderObj.deliveryType + ' order added to queue.', { orderId: orderId });
  updateFloatingRiderTrackerBar();

  if (snapshotItems.length > 0) {
    state.cart = {};
    writeJSON(KEYS.CART, state.cart);
    updateCartBadge();
    renderCatalog();
    renderCart();
  }

  showOrderConfirmedOverlay(orderId, orderObj.deliveryType, delInfo.fee);
}

function cancelOrderById(orderId, actorLabel) {
  var updatedOrd = null;
  for (var i = 0; i < state.orders.length; i++) {
    if (state.orders[i] && state.orders[i].orderId === orderId) {
      var curSt = String(state.orders[i].status || 'Pickup Requested');
      if (curSt === 'Cancelled') {
        showToast('Order is already cancelled.');
        return false;
      }
      if (actorLabel === 'Customer' && curSt !== 'Pickup Requested') {
        showToast('Order can only be cancelled before pickup.');
        return false;
      }
      if (curSt === 'Delivered') {
        showToast('Delivered order cannot be cancelled.');
        return false;
      }
      state.orders[i].status = 'Cancelled';
      state.orders[i].cancelledBy = actorLabel;
      state.orders[i].cancelledAt = new Date().toISOString();
      updatedOrd = state.orders[i];
      break;
    }
  }
  if (!updatedOrd) return false;
  writeJSON(KEYS.ORDERS, state.orders);
  pushOrderToCloud(updatedOrd);
  updateFloatingRiderTrackerBar();
  return true;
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

  list.innerHTML = historyToolbarHtml + myOrders.map(function (ord) {
    var dateStr = new Date(ord.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
    var isCancelled = ord.status === 'Cancelled';
    var isDelivered = ord.status === 'Delivered';
    var canCustomerCancel = ord.status === 'Pickup Requested';
    var canCustomerDelete = isCancelled || isDelivered;
    var delFee = Number(ord.deliveryFee || 0);
    var delBadge = ord.distanceKm != null
      ? (Number(ord.distanceKm).toFixed(2) + ' km • ' + (delFee === 0 ? 'Free Delivery' : '₹' + delFee + ' Delivery'))
      : (delFee === 0 ? 'Free Delivery' : '₹' + delFee + ' Delivery');

    var itemsHtml = '';
    var totalHtml = '';

    if (ord.items && ord.items.length > 0) {
      itemsHtml = ord.items.map(function (it) {
        var unitStr = it.confirmedUnitPrice != null
          ? (formatINR(it.confirmedUnitPrice) + ' (Confirmed)')
          : formatPriceDisplay(it.minPrice, it.maxPrice, it.unitLabel);
        return '<div style="font-size:12.5px;display:flex;justify-content:space-between;gap:8px;padding:3px 0;">' +
          '<span>' + esc(it.name) + ' <span style="color:var(--muted);">(' + esc(it.service) + ')</span> × ' + it.qty + '</span>' +
          '<strong>' + esc(unitStr) + '</strong>' +
        '</div>';
      }).join('');

      var ordPct = ord.deliveryType === 'Express'
        ? (ord.expressSurchargePct != null ? Number(ord.expressSurchargePct) : 30)
        : 0;
      var ordBaseMin = 0, ordBaseMax = 0, ordHasRange = false;
      for (var k = 0; k < ord.items.length; k++) {
        var r = ord.items[k];
        var uMin = r.confirmedUnitPrice != null ? Number(r.confirmedUnitPrice) : Number(r.minPrice);
        var uMax = r.confirmedUnitPrice != null
          ? Number(r.confirmedUnitPrice)
          : (r.maxPrice != null && Number(r.maxPrice) > Number(r.minPrice) ? Number(r.maxPrice) : uMin);
        if (r.confirmedUnitPrice == null && ((r.maxPrice != null && Number(r.maxPrice) > Number(r.minPrice)) || r.unitLabel)) {
          ordHasRange = true;
        }
        ordBaseMin += uMin * r.qty;
        ordBaseMax += uMax * r.qty;
      }
      var ordSurMin = ord.deliveryType === 'Express' ? calcExpressChargeForAmount(ordBaseMin, ordPct) : 0;
      var ordSurMax = ord.deliveryType === 'Express' ? calcExpressChargeForAmount(ordBaseMax, ordPct) : 0;
      var tot = {
        baseMin: ordBaseMin,
        baseMax: ordBaseMax,
        surchargePct: ordPct,
        surchargeMin: ordSurMin,
        surchargeMax: ordSurMax,
        deliveryFee: delFee,
        totalMin: ordBaseMin + ordSurMin + delFee,
        totalMax: ordBaseMax + ordSurMax + delFee,
        hasRange: ordHasRange
      };
      var totVal = tot.hasRange
        ? (formatINR(tot.totalMin) + ' – ' + formatINR(tot.totalMax) + ' (Pending final confirmation)')
        : formatINR(tot.totalMin);
      totalHtml = '<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);display:flex;justify-content:space-between;font-size:13.5px;">' +
        '<span>Total (' + esc(ord.deliveryType) + ')</span><strong>' + totVal + '</strong>' +
      '</div>';
    } else {
      itemsHtml = '<div style="font-size:12.5px;color:var(--muted);">Instant Doorstep Pickup (' + esc(ord.deliveryType) + ' Delivery)</div>';
    }

    var approvedPhotosHtml = buildCustomerApprovedPhotosHtml(ord);
    var cancelBtnHtml = canCustomerCancel
      ? '<button type="button" class="btn btn-danger btn-sm btn-block" data-cust-cancel-order="' + esc(ord.orderId) + '">Cancel Pickup</button>'
      : '';
    var deleteHistoryBtnHtml = canCustomerDelete
      ? '<button type="button" class="btn btn-subtle btn-sm btn-block" data-cust-delete-order="' + esc(ord.orderId) + '">🗑️ Delete from History</button>'
      : '';

    var progressMap = {
      'Pickup Requested': 'Step 1/5: Pickup requested — Rider/Shop notified',
      'Picked Up': 'Step 2/5: Garments picked up from your doorstep',
      'In Processing': 'Step 3/5: Cleaning & care in progress at Sakura',
      'Ready for Delivery': 'Step 4/5: Ready & packed for delivery',
      'Delivered': 'Step 5/5: Delivered — Thank you for choosing Sakura!',
      'Cancelled': 'Order cancelled'
    };
    var progText = progressMap[ord.status] || ord.status;
    return (
      '<div class="card">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
          '<strong style="font-size:14.5px;">' + esc(ord.orderId) + '</strong>' +
          '<span class="status-pill' + (isCancelled ? ' cancelled' : '') + '">' + esc(ord.status) + '</span>' +
        '</div>' +
        '<div style="font-size:12px;font-weight:700;color:var(--royal-deep);background:var(--royal-soft);border:1px solid var(--royal-border);padding:6px 10px;border-radius:8px;margin-bottom:6px;">🔔 ' + esc(progText) + '</div>' +
        '<div style="font-size:11.5px;color:var(--muted);margin-bottom:4px;">' + esc(dateStr) + ' • ' + esc(ord.addressLabel) + '</div>' +
        '<div style="font-size:11.5px;color:var(--royal-deep);font-weight:700;margin-bottom:8px;">🚚 ' + esc(delBadge) + '</div>' +
        itemsHtml +
        totalHtml +
        approvedPhotosHtml +
        '<div style="display:flex;flex-direction:column;gap:6px;margin-top:10px;">' +
          cancelBtnHtml +
          deleteHistoryBtnHtml +
        '</div>' +
      '</div>'
    );
  }).join('');
}

/* =========================================================
   ACCOUNT TAB (REFER & SHARE WITHOUT MONEY/COUPONS)
   ========================================================= */
function getReferralShareUrl(code) {
  var href = window.location.href.split('?')[0].split('#')[0];
  var isWebHttp = (href.indexOf('https://') === 0 || href.indexOf('http://') === 0) &&
                  href.indexOf('localhost') === -1 &&
                  href.indexOf('127.0.0.1') === -1;
  var base = isWebHttp
    ? href
    : ((state.settings && state.settings.publicAppUrl && state.settings.publicAppUrl.trim())
        ? state.settings.publicAppUrl.trim()
        : 'https://sakura09985.github.io/Sakura/');
  if (base.slice(-1) !== '/') base += '/';
  return base + '?ref=' + encodeURIComponent(code);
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
  emLink.href = 'mailto:' + state.settings.gmail;
  emLink.textContent = state.settings.gmail;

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

  updateApkInstallButtons();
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
  var note = document.getElementById('instant-note-input').value.trim();
  createAndDispatchOrder(true, note);
  document.getElementById('instant-note-input').value = '';
});

document.getElementById('quick-category-grid').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-select-cat]');
  if (!btn) return;
  var id = btn.getAttribute('data-select-cat');
  state.selectedCategoryId = (state.selectedCategoryId === id) ? 'ALL' : id;
  renderQuickCategoryGrid();
  renderCatalog();
  var catBox = document.getElementById('catalog-container');
  if (catBox) catBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

document.getElementById('reset-cat-filter-btn').addEventListener('click', function () {
  state.selectedCategoryId = 'ALL';
  renderQuickCategoryGrid();
  renderCatalog();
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
  st.textContent = '⚠️ Tap "Locate Me" or tap your exact house on the map.';
  document.getElementById('new-addr-text').value = '';
  renderAddressModalList();
  openModal('modal-address');
  setTimeout(function () {
    initInteractiveMap('modal-map-box', state.settings.shopLat, state.settings.shopLng, false, updateModalPinBanner);
  }, 120);
}

document.getElementById('topbar-address-trigger').addEventListener('click', openAddressBookModal);

document.getElementById('cart-switch-addr-btn').addEventListener('click', openAddressBookModal);
var openAddAddrBtnEl = document.getElementById('open-add-address-btn');
if (openAddAddrBtnEl) openAddAddrBtnEl.addEventListener('click', openAddressBookModal);

document.getElementById('modal-gps-btn').addEventListener('click', function () {
  var st = document.getElementById('modal-pin-status');
  st.textContent = 'Fetching GPS location...';
  acquireDeviceGpsOnce(
    function (fix) {
      var inst = mapInstances['modal-map-box'];
      if (inst && inst.setPin) inst.setPin(fix.lat, fix.lng, true);
      else updateModalPinBanner(fix.lat, fix.lng);
      showToast('GPS location pinned!');
    },
    function (err) {
      var reason = (err && err.code === 1)
        ? 'Location permission denied. Enable Location permission OR tap directly on the map above.'
        : '⚠️ GPS unavailable. Please turn ON phone GPS or tap directly on the map above.';
      st.textContent = reason;
      showToast('Tap directly on map to drop pin if GPS is off.');
    },
    { allowNetworkFallback: true }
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
    showToast('Please pin your location on the map before saving.');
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
  var url = getReferralShareUrl(code);
  var shareText = 'Book doorstep dry cleaning with Sakura Dry Cleaners (Virat Nagar Phase 2, Panipat)! Use my Referral Code: ' + code + ' — ' + url;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(shareText).then(function () { showToast('Referral link & code copied!'); }).catch(function () { showToast('Code: ' + code); });
  } else {
    showToast('Code: ' + code);
  }
});


document.getElementById('topbar-weather-pill').addEventListener('click', function () {
  var cust = getCurrentCustomer();
  var addr = getActiveAddress(cust);
  var lat = (addr && addr.lat != null) ? Number(addr.lat) : Number(state.settings.shopLat || 29.3854421);
  var lng = (addr && addr.lng != null) ? Number(addr.lng) : Number(state.settings.shopLng || 76.9487159);
  var coordKey = lat.toFixed(3) + ',' + lng.toFixed(3);
  var cached = weatherCache[coordKey];
  var now = new Date();
  var season = getCurrentSeasonInfo(now);
  var isDay = resolveIsDaytime(cached && cached.isDay, now);
  if (cached && cached.temp != null) {
    var wx = classifyWeatherForecast(cached.code, cached.wind, isDay, cached.temp);
    var wxIconMap = { sunny: '☀️', cloudy: isDay ? '⛅' : '🌙', fog: '🌫️', rain: '🌧️', snow: '❄️', hail: '🌨️', hailstorm: '⛈️', wind: '💨', windstorm: '🌪️', 'cold-dry': '❄️' };
    var wxIc = wxIconMap[wx.key] || (isDay ? '☀️' : '🌙');
    showToast(wxIc + ' ' + Math.round(Number(cached.temp)) + '°C • ' + wx.label + ' • ' + (isDay ? 'Day' : 'Night') + ' • ' + season.label);
  } else {
    showToast('Updating weather for saved pin...');
  }
  updateWeatherForSavedPin(addr);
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

    var startLat = (activeAddr && activeAddr.lat != null) ? Number(activeAddr.lat) : Number(state.settings.shopLat || 29.3854421);
    var startLng = (activeAddr && activeAddr.lng != null) ? Number(activeAddr.lng) : Number(state.settings.shopLng || 76.9487159);
    updateEditProfilePin(startLat, startLng);

    var modalEl = document.getElementById('modal-edit-profile');
    if (modalEl) modalEl.classList.add('open');
    setTimeout(function () {
      try { initInteractiveMap('edit-prof-map-box', startLat, startLng, true, updateEditProfilePin); } catch (err) {}
    }, 120);
  }

  function triggerOpenShareSheet() {
    var cust2 = getCurrentCustomer();
    var code2 = (cust2 && cust2.referralCode) ? cust2.referralCode : generateReferralCode(cust2 && cust2.phone);
    var url2 = getReferralShareUrl(code2);
    var cEl = document.getElementById('sheet-ref-code');
    var lEl = document.getElementById('sheet-ref-link');
    if (cEl) cEl.textContent = code2;
    if (lEl) lEl.textContent = url2;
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
      acquireDeviceGpsOnce(function (fix) {
        var inst = mapInstances['edit-prof-map-box'];
        if (inst && inst.setPin) inst.setPin(fix.lat, fix.lng, true);
        else updateEditProfilePin(fix.lat, fix.lng);
        showToast('Location pinned!');
      }, function () {
        showToast('Tap on the map to set pin.');
      }, { allowNetworkFallback: true });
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
      var newPh = document.getElementById('edit-prof-phone').value.trim().replace(/\D/g, '');
      var addrLabel = document.getElementById('edit-prof-addr-label').value || 'Home';
      var addrText = document.getElementById('edit-prof-addr-text').value.trim();

      if (!fVal) { showToast('First Name daalna zaruri hai.'); return; }
      if (newPh.length < 10) { showToast('Valid 10-digit mobile number daalein.'); return; }
      if (!addrText) { showToast('Naya address daalna zaruri hai.'); return; }

      var oldPh = cust.phone;
      cust.name = (tVal + ' ' + fVal + (lVal ? (' ' + lVal) : '')).trim();
      cust.phone = newPh;

      var pinLat = editPinCoords ? editPinCoords.lat : Number(state.settings.shopLat || 29.3854421);
      var pinLng = editPinCoords ? editPinCoords.lng : Number(state.settings.shopLng || 76.9487159);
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
    var url = getReferralShareUrl(code);
    var text = 'Sakura Dry Cleaners — Referral Code: ' + code + ' ' + url;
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
        navigator.share({ title: 'Sakura Dry Cleaners', text: p.text, url: p.url }).catch(function () {});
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
    try { localStorage.removeItem(KEYS.ACTIVE_PHONE); } catch (e) {}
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
  });
})();
