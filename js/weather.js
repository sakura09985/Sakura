'use strict';
/* Sakura Dry Cleaners — Dedicated Weather Module (./js/weather.js) */
(function () {
  var WEATHER_CACHE_KEY = 'sakura_weather_cache_v3';
  var weatherCache = readJSON(WEATHER_CACHE_KEY, {});
  var CACHE_TTL_MS = 120000;

  var ALL_WX_CLASSES = [
    'wx-sunny', 'wx-cloudy', 'wx-fog', 'wx-haze', 'wx-rain', 'wx-storm',
    'wx-snow', 'wx-hail', 'wx-hailstorm', 'wx-wind', 'wx-windstorm', 'wx-cold-dry',
    'sky-night', 'sky-day'
  ];

  var lastLiveGpsFix = null;
  var shooterScheduleTimer = null;

  function isLocationPermissionEnabled() {
    try { return localStorage.getItem(LOC_PERM_GRANTED_KEY) === 'true'; } catch (e) { return false; }
  }

  function resolveEffectiveCoords(addrObj, allowGpsLookup, onResolved) {
    var pinLat = (addrObj && addrObj.lat != null && !isNaN(Number(addrObj.lat)))
      ? Number(addrObj.lat)
      : Number(state.settings.shopLat || 29.3854421);
    var pinLng = (addrObj && addrObj.lng != null && !isNaN(Number(addrObj.lng)))
      ? Number(addrObj.lng)
      : Number(state.settings.shopLng || 76.9487159);
    var pinResult = { lat: pinLat, lng: pinLng, source: 'pin' };

    if (state.riderLive && state.riderLive.active && state.riderLive.lat != null && state.riderLive.lng != null) {
      onResolved({ lat: Number(state.riderLive.lat), lng: Number(state.riderLive.lng), source: 'live_gps' });
      return;
    }

    if (lastLiveGpsFix && (Date.now() - lastLiveGpsFix.ts) < 300000) {
      onResolved({ lat: lastLiveGpsFix.lat, lng: lastLiveGpsFix.lng, source: 'live_gps' });
      return;
    }

    if (allowGpsLookup && isLocationPermissionEnabled() && typeof acquireDeviceGpsOnce === 'function') {
      acquireDeviceGpsOnce(
        function (fix) {
          if (fix && fix.lat != null && fix.lng != null && fix.source !== 'network') {
            lastLiveGpsFix = { lat: Number(fix.lat), lng: Number(fix.lng), ts: Date.now() };
            onResolved({ lat: Number(fix.lat), lng: Number(fix.lng), source: 'live_gps' });
          } else {
            onResolved(pinResult);
          }
        },
        function () { onResolved(pinResult); },
        { allowNetworkFallback: false, strictGpsOnly: false }
      );
      return;
    }

    onResolved(pinResult);
  }

  function getCurrentSeasonInfo(dateObj) {
    var m = (dateObj || new Date()).getMonth() + 1;
    if (m === 12 || m === 1 || m === 2) return { key: 'winter', label: 'Winter' };
    if (m >= 3 && m <= 6) return { key: 'summer', label: 'Summer' };
    if (m >= 7 && m <= 9) return { key: 'monsoon', label: 'Monsoon' };
    return { key: 'autumn', label: 'Autumn' };
  }

  function getLunarPhaseInfo(dateObj) {
    var d = dateObj || new Date();
    var refUtc = Date.UTC(2026, 11, 9, 0, 52, 0);
    var nowUtc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
    var synodicMonth = 29.530588853;
    var phaseFrac = ((nowUtc - refUtc) / 86400000 % synodicMonth + synodicMonth) % synodicMonth / synodicMonth;
    var illum = 0.5 * (1 - Math.cos(2 * Math.PI * phaseFrac));
    var isWaxing = phaseFrac < 0.5;
    var isCappedHalf = illum >= 0.5;
    var visibleFrac = isCappedHalf ? 0.5 : Math.max(0.06, illum);
    return { illum: illum, visibleFrac: visibleFrac, isCappedHalf: isCappedHalf, isWaxing: isWaxing };
  }

  function buildMoonPathD(lunar, cx, cy, r) {
    var info = lunar || getLunarPhaseInfo(new Date());
    var topY = cy - r, botY = cy + r;
    if (info.isCappedHalf) {
      return info.isWaxing
        ? ('M ' + cx + ' ' + topY + ' A ' + r + ' ' + r + ' 0 0 1 ' + cx + ' ' + botY + ' Z')
        : ('M ' + cx + ' ' + topY + ' A ' + r + ' ' + r + ' 0 0 0 ' + cx + ' ' + botY + ' Z');
    }
    var frac = Math.max(0.06, Math.min(0.49, info.visibleFrac));
    var rx = Math.max(3.0, (1 - frac * 1.6) * r);
    return info.isWaxing
      ? ('M ' + cx + ' ' + topY + ' A ' + r + ' ' + r + ' 0 0 1 ' + cx + ' ' + botY + ' A ' + rx.toFixed(2) + ' ' + r + ' 0 0 0 ' + cx + ' ' + topY + ' Z')
      : ('M ' + cx + ' ' + topY + ' A ' + r + ' ' + r + ' 0 0 0 ' + cx + ' ' + botY + ' A ' + rx.toFixed(2) + ' ' + r + ' 0 0 1 ' + cx + ' ' + topY + ' Z');
  }

  function buildNightWeatherSvg(wxKey, lunar) {
    var moonMain = '<circle cx="23" cy="23" r="19" fill="url(#sakuraMoonSoftGlow)" /><path d="' + buildMoonPathD(lunar, 23, 23, 12.2) + '" fill="#F8FAFC" />';
    var moonCorner = '<circle cx="30" cy="14" r="11" fill="url(#sakuraMoonSoftGlow)" /><path d="' + buildMoonPathD(lunar, 30, 14, 7.6) + '" fill="#F8FAFC" />';
    var cloudSvg = '<g class="wx-anim-cloud"><path d="M12 33 H34 A6.2 6.2 0 0 0 34.5 20.6 A8.6 8.6 0 0 0 17.6 18.8 A5.8 5.8 0 0 0 12 33 Z" fill="#E2E8F0" stroke="#94A3B8" stroke-width="0.9" /></g>';
    var mistSvg = '<g class="wx-anim-cloud" stroke="#CBD5E1" stroke-width="2" stroke-linecap="round"><line x1="9" y1="31" x2="31" y2="31" opacity="0.88" /><line x1="14" y1="36" x2="37" y2="36" opacity="0.72" /><line x1="11" y1="41" x2="33" y2="41" opacity="0.58" /></g>';
    var rainOverlay = '<g class="wx-anim-rain" stroke="#38BDF8" stroke-width="2" stroke-linecap="round"><line x1="16" y1="35" x2="14" y2="41" /><line x1="23" y1="35" x2="21" y2="41" /><line x1="30" y1="35" x2="28" y2="41" /></g>';
    var snowOverlay = '<g class="wx-anim-rain" fill="#FFFFFF"><circle cx="16" cy="37" r="1.8" /><circle cx="23" cy="39" r="1.8" /><circle cx="30" cy="37" r="1.8" /></g>';
    var hailOverlay = '<g class="wx-anim-rain" fill="#E0F2FE" stroke="#0284C7" stroke-width="0.8"><polygon points="16,35 18.5,38 16,41 13.5,38" /><polygon points="24,36 26.5,39 24,42 21.5,39" /><polygon points="31,35 33.5,38 31,41 28.5,38" /></g>';
    var windOverlay = '<g class="wx-anim-cloud" fill="none" stroke="#BAE6FD" stroke-width="1.8" stroke-linecap="round"><path d="M8 29 H32 A3.2 3.2 0 1 0 29.8 25.8" /><path d="M12 36 H36 A2.8 2.8 0 1 1 34 38.8" /></g>';

    var inner = moonMain;
    if (wxKey === 'cloudy') inner = moonCorner + cloudSvg;
    else if (wxKey === 'fog' || wxKey === 'haze') inner = moonCorner + '<g class="wx-anim-cloud"><path d="M12 27 H33 A5.2 5.2 0 0 0 33.4 17.2 A7.2 7.2 0 0 0 19.2 15.8 A4.8 4.8 0 0 0 12 27 Z" fill="#CBD5E1" opacity="0.86" /></g>' + mistSvg;
    else if (wxKey === 'rain') inner = cloudSvg + rainOverlay;
    else if (wxKey === 'hail' || wxKey === 'hailstorm') inner = cloudSvg + hailOverlay;
    else if (wxKey === 'snow') inner = cloudSvg + snowOverlay;
    else if (wxKey === 'wind' || wxKey === 'windstorm') inner = moonCorner + windOverlay;
    else if (wxKey === 'cold-dry') inner = moonMain + '<g fill="none" stroke="#BAE6FD" stroke-width="1.4" stroke-linecap="round"><path d="M8 12 L12 16 M12 12 L8 16" /><path d="M34 32 L38 36 M38 32 L34 36" /></g>';

    return (
      '<svg class="topbar-wx-svg" viewBox="0 0 46 46" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><radialGradient id="sakuraMoonSoftGlow" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#E0F2FE" stop-opacity="0.38" /><stop offset="100%" stop-color="#38BDF8" stop-opacity="0" /></radialGradient></defs>' +
        inner +
      '</svg>'
    );
  }

  function buildDayWeatherSvg(wxKey) {
    var rays = '';
    for (var deg = 0; deg < 360; deg += 30) {
      rays += '<line x1="23" y1="4" x2="23" y2="7.8" stroke="#FACC15" stroke-width="2" stroke-linecap="round" transform="rotate(' + deg + ' 23 23)" />';
    }
    var sunCore = '<circle cx="23" cy="23" r="19" fill="url(#sakuraSunSoftGlow)" /><g class="wx-anim-sun-rays">' + rays + '</g><circle cx="23" cy="23" r="10" fill="url(#sakuraSunGrad)" />';
    var coldDrySvg = '<circle cx="23" cy="23" r="19" fill="url(#sakuraFrostGlow)" /><g class="wx-anim-sun-rays" opacity="0.72">' + rays + '</g><circle cx="23" cy="23" r="9.5" fill="#BAE6FD" stroke="#E0F2FE" stroke-width="1.4" /><g fill="none" stroke="#E0F2FE" stroke-width="1.3" stroke-linecap="round"><path d="M9 11 L13 15 M13 11 L9 15" /><path d="M33 31 L37 35 M37 31 L33 35" /></g>';
    var cloudSvg = '<g class="wx-anim-cloud"><path d="M12 33 H34 A6.2 6.2 0 0 0 34.5 20.6 A8.6 8.6 0 0 0 17.6 18.8 A5.8 5.8 0 0 0 12 33 Z" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="0.9" /></g>';
    var fogMistSvg = '<g class="wx-anim-cloud"><path d="M12 27 H33 A5.2 5.2 0 0 0 33.4 17.2 A7.2 7.2 0 0 0 19.2 15.8 A4.8 4.8 0 0 0 12 27 Z" fill="#E2E8F0" stroke="#CBD5E1" stroke-width="0.8" /></g><g stroke="#E2E8F0" stroke-width="2" stroke-linecap="round"><line x1="9" y1="32" x2="32" y2="32" opacity="0.92" /><line x1="14" y1="37" x2="37" y2="37" opacity="0.76" /><line x1="11" y1="42" x2="33" y2="42" opacity="0.58" /></g>';
    var hazeSvg = '<circle cx="23" cy="18" r="8.5" fill="url(#sakuraSunGrad)" opacity="0.86" /><g class="wx-anim-cloud" stroke="#FDE68A" stroke-width="2" stroke-linecap="round"><line x1="8" y1="29" x2="34" y2="29" opacity="0.85" /><line x1="13" y1="34" x2="38" y2="34" opacity="0.7" /><line x1="10" y1="39" x2="33" y2="39" opacity="0.55" /></g>';
    var rainOverlay = '<g class="wx-anim-rain" stroke="#38BDF8" stroke-width="2" stroke-linecap="round"><line x1="16" y1="35" x2="14" y2="41" /><line x1="23" y1="35" x2="21" y2="41" /><line x1="30" y1="35" x2="28" y2="41" /></g>';
    var snowOverlay = '<g class="wx-anim-rain" fill="#FFFFFF"><circle cx="16" cy="37" r="1.8" /><circle cx="23" cy="39" r="1.8" /><circle cx="30" cy="37" r="1.8" /></g>';
    var hailOverlay = '<g class="wx-anim-rain" fill="#E0F2FE" stroke="#0284C7" stroke-width="0.8"><polygon points="16,35 18.5,38 16,41 13.5,38" /><polygon points="24,36 26.5,39 24,42 21.5,39" /><polygon points="31,35 33.5,38 31,41 28.5,38" /></g>';
    var windOverlay = '<g class="wx-anim-cloud" fill="none" stroke="#E0F2FE" stroke-width="1.8" stroke-linecap="round"><path d="M9 13 H33 A3.2 3.2 0 1 0 30.8 9.8" /><path d="M11 35 H35 A2.8 2.8 0 1 1 33 37.8" /></g>';

    var inner = sunCore;
    if (wxKey === 'cold-dry') inner = coldDrySvg;
    else if (wxKey === 'cloudy') inner = '<circle cx="30" cy="14" r="6.8" fill="url(#sakuraSunGrad)" />' + cloudSvg;
    else if (wxKey === 'fog') inner = fogMistSvg;
    else if (wxKey === 'haze') inner = hazeSvg;
    else if (wxKey === 'rain') inner = cloudSvg + rainOverlay;
    else if (wxKey === 'hail' || wxKey === 'hailstorm') inner = cloudSvg + hailOverlay;
    else if (wxKey === 'snow') inner = cloudSvg + snowOverlay;
    else if (wxKey === 'wind' || wxKey === 'windstorm') inner = sunCore + windOverlay;

    return (
      '<svg class="topbar-wx-svg" viewBox="0 0 46 46" xmlns="http://www.w3.org/2000/svg">' +
        '<defs>' +
          '<radialGradient id="sakuraSunSoftGlow" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#FDE047" stop-opacity="0.42" /><stop offset="100%" stop-color="#F59E0B" stop-opacity="0" /></radialGradient>' +
          '<radialGradient id="sakuraFrostGlow" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#BAE6FD" stop-opacity="0.38" /><stop offset="100%" stop-color="#38BDF8" stop-opacity="0" /></radialGradient>' +
          '<linearGradient id="sakuraSunGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#FEF08A" /><stop offset="55%" stop-color="#FACC15" /><stop offset="100%" stop-color="#EA580C" /></linearGradient>' +
        '</defs>' + inner +
      '</svg>'
    );
  }

  function stopRandomShootingStars() {
    if (shooterScheduleTimer) { clearTimeout(shooterScheduleTimer); shooterScheduleTimer = null; }
    var sc = document.getElementById('sky-shooters-container');
    if (sc) sc.innerHTML = '';
  }

  function spawnSingleShootingStar() {
    var sc = document.getElementById('sky-shooters-container');
    var header = document.querySelector('#screen-customer .app-topbar');
    if (!sc || !header) return;
    var w = header.clientWidth || 360, h = header.clientHeight || 76;
    var maxTravelByHeight = Math.max(44, Math.floor((h * 0.56) / 0.4384));
    var travelPx = Math.round(48 + Math.random() * Math.min(48, Math.max(12, maxTravelByHeight - 48)));
    // Strictly start on right half (66%..97%) so meteor streaks visibly inside the weather half
    var sx = Math.round(w * (0.68 + Math.random() * 0.28));
    var sy = Math.round(6 + Math.random() * Math.max(4, h * 0.22));
    var durMs = Math.round(880 + Math.random() * 260);
    var el = document.createElement('div');
    el.className = 'sky-shooting-star';
    el.style.setProperty('--sx', sx + 'px');
    el.style.setProperty('--sy', sy + 'px');
    el.style.setProperty('--travel', travelPx + 'px');
    el.style.animation = 'sakuraMeteorFlight ' + durMs + 'ms cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards';
    sc.appendChild(el);
    setTimeout(function () { if (el && el.parentNode) el.parentNode.removeChild(el); }, durMs + 120);
  }

  function scheduleNextShootingWave() {
    if (shooterScheduleTimer) clearTimeout(shooterScheduleTimer);
    var waveGapMs = Math.round(1600 + Math.random() * 3400);
    shooterScheduleTimer = setTimeout(function () {
      var header = document.querySelector('#screen-customer .app-topbar');
      if (header && header.classList.contains('sky-night')) {
        spawnSingleShootingStar();
        if (Math.random() > 0.55) {
          setTimeout(function () {
            var hNow = document.querySelector('#screen-customer .app-topbar');
            if (hNow && hNow.classList.contains('sky-night')) spawnSingleShootingStar();
          }, Math.round(550 + Math.random() * 1800));
        }
      }
      scheduleNextShootingWave();
    }, waveGapMs);
  }

  function renderNightStars(showStars, allowMeteors) {
    var box = document.getElementById('sky-stars-container');
    if (!box) return;
    if (!showStars) { box.innerHTML = ''; stopRandomShootingStars(); return; }
    if (box.childElementCount === 0) {
      // All stars concentrated on right half (50%..97%) so they shine crisp and bright on the weather side
      var coords = [
        [52, 20, 1.8, '2.3s', '0.1s'], [58, 56, 1.5, '3.0s', '0.6s'], [64, 16, 2.2, '2.1s', '1.0s'],
        [69, 44, 1.7, '2.8s', '0.4s'], [74, 68, 1.5, '3.2s', '1.2s'], [79, 22, 2.3, '2.0s', '0.2s'],
        [84, 52, 1.8, '2.9s', '0.8s'], [89, 18, 2.1, '2.4s', '1.4s'], [93, 62, 1.7, '3.1s', '0.5s'],
        [96, 32, 1.9, '2.5s', '0.9s'], [61, 34, 1.5, '2.7s', '1.1s'], [77, 36, 1.6, '2.2s', '0.3s']
      ];
      box.innerHTML = coords.map(function (pt) {
        return '<span class="sky-star-dot" style="left:' + pt[0] + '%;top:' + pt[1] + '%;width:' + pt[2] + 'px;height:' + pt[2] + 'px;--tw-dur:' + pt[3] + ';--tw-delay:' + pt[4] + ';"></span>';
      }).join('');
    }
    if (allowMeteors && !shooterScheduleTimer) scheduleNextShootingWave();
    if (!allowMeteors) stopRandomShootingStars();
  }

  function renderRightHalfCloudsAndFog(wxKey) {
    var band = document.querySelector('#topbar-weather-fx .sky-cloud-band');
    if (!band) return;
    if (wxKey === 'fog') {
      band.innerHTML =
        '<span class="wx-fog-ribbon" style="left:46%;top:14%;width:48%;height:18px;--fg-dur:7.5s;--fg-delay:0s;--fg-dx:16px;--fg-dy:1px;"></span>' +
        '<span class="wx-fog-ribbon" style="left:54%;top:42%;width:52%;height:22px;--fg-dur:9.5s;--fg-delay:0.8s;--fg-dx:-20px;--fg-dy:-2px;"></span>' +
        '<span class="wx-fog-ribbon" style="left:48%;top:68%;width:56%;height:20px;--fg-dur:6.8s;--fg-delay:1.4s;--fg-dx:18px;--fg-dy:2px;"></span>' +
        '<span class="wx-fog-ribbon" style="left:62%;top:26%;width:40%;height:14px;--fg-dur:11s;--fg-delay:0.4s;--fg-dx:-14px;--fg-dy:1px;"></span>';
      return;
    }
    if (wxKey === 'cloudy' || wxKey === 'rain' || wxKey === 'snow' || wxKey === 'hail' || wxKey === 'hailstorm') {
      band.innerHTML =
        '<span class="wx-cloud-puff" style="left:50%;top:-8px;width:94px;height:44px;--cp-dur:9s;--cp-delay:0s;--cp-dx:16px;--cp-dy:2px;"></span>' +
        '<span class="wx-cloud-puff" style="left:66%;top:12px;width:112px;height:52px;--cp-dur:11.5s;--cp-delay:0.7s;--cp-dx:-18px;--cp-dy:-3px;"></span>' +
        '<span class="wx-cloud-puff" style="left:78%;top:-10px;width:96px;height:46px;--cp-dur:8.5s;--cp-delay:1.2s;--cp-dx:14px;--cp-dy:2px;"></span>' +
        '<span class="wx-cloud-puff" style="left:58%;top:38px;width:104px;height:42px;--cp-dur:10.5s;--cp-delay:0.4s;--cp-dx:-14px;--cp-dy:-2px;"></span>';
      return;
    }
    band.innerHTML = '';
  }

  function renderCafeGlassDrops(isRainy) {
    var wrap = document.getElementById('sky-glass-drops');
    if (!wrap) return;
    if (!isRainy) { wrap.innerHTML = ''; return; }
    if (wrap.childElementCount > 0) return;
    var beads = [
      [54, 12, 7, '3px', '18px', '4.2s', '0.2s', true], [62, 28, 5, '2px', '0px', '4.9s', '1.0s', false],
      [68, 10, 8, '4px', '24px', '3.8s', '0.6s', true], [74, 34, 6, '2px', '0px', '5.3s', '1.6s', false],
      [80, 14, 9, '5px', '26px', '4.1s', '0.3s', true], [86, 26, 6, '2px', '0px', '4.7s', '2.0s', false],
      [92, 12, 7, '3px', '20px', '4.4s', '1.2s', true], [58, 42, 6, '2px', '14px', '5.0s', '2.3s', true],
      [78, 46, 5, '2px', '0px', '4.5s', '0.8s', false], [90, 48, 7, '3px', '18px', '4.8s', '1.5s', true]
    ];
    wrap.innerHTML = beads.map(function (b) {
      var cls = 'glass-drop-bead' + (b[7] ? ' is-sliding' : '');
      return '<span class="' + cls + '" style="--d-x:' + b[0] + '%;--d-y:' + b[1] + 'px;--d-sz:' + b[2] + 'px;--d-cling:' + b[3] + ';--d-slide:' + b[4] + ';--d-dur:' + b[5] + ';--d-delay:' + b[6] + ';--d-drift:' + (b[7] ? '2px' : '0px') + ';"></span>';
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
    if (!isColdDry) { box.innerHTML = ''; return; }
    if (box.childElementCount > 0) return;
    var motes = [
      [54, 16, 2.4, '5.2s', '0.1s', '2px'], [62, 44, 2.0, '6.0s', '0.9s', '-2px'],
      [69, 20, 2.2, '4.8s', '1.7s', '1.5px'], [75, 52, 1.9, '5.8s', '0.6s', '-1.5px'],
      [82, 18, 2.4, '5.1s', '1.4s', '2px'], [88, 42, 2.1, '6.3s', '0.4s', '-2px'],
      [94, 26, 2.2, '5.5s', '2.0s', '1.5px']
    ];
    box.innerHTML = motes.map(function (m) {
      return '<span class="cold-still-mote" style="left:' + m[0] + '%;top:' + m[1] + 'px;width:' + m[2] + 'px;height:' + m[2] + 'px;--cm-dur:' + m[3] + ';--cm-delay:' + m[4] + ';--cm-dx:' + m[5] + ';"></span>';
    }).join('');
  }

  function classifyWeatherForecast(code, windKmh, isDay, tempC, cloudCoverPct, humidityPct, visibilityM, precipMm) {
    var c = Number(code);
    var w = Number(windKmh || 0);
    var day = !!isDay;
    var t = (tempC != null && !isNaN(Number(tempC))) ? Number(tempC) : null;
    var cc = (cloudCoverPct != null && !isNaN(Number(cloudCoverPct))) ? Number(cloudCoverPct) : null;
    var hum = (humidityPct != null && !isNaN(Number(humidityPct))) ? Number(humidityPct) : null;
    var visM = (visibilityM != null && !isNaN(Number(visibilityM))) ? Number(visibilityM) : null;
    var pr = (precipMm != null && !isNaN(Number(precipMm))) ? Number(precipMm) : 0;

    if (c === 96 || c === 99) return { key: 'hailstorm', isStorm: true, label: 'Hailstorm', scene: 'linear-gradient(135deg, #0D1429 0%, #172554 55%, #1E3A8A 100%)' };
    if (c === 95) return { key: 'rain', isStorm: true, label: 'Thunderstorm', scene: 'linear-gradient(135deg, #0B1122 0%, #1E1B4B 55%, #1E3A8A 100%)' };
    if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || pr >= 0.2) {
      var rLbl = (c >= 51 && c <= 57) ? 'Drizzle' : 'Rain';
      return { key: 'rain', isStorm: false, label: rLbl, scene: 'linear-gradient(135deg, #0B152B 0%, #172554 55%, #1D4ED8 100%)' };
    }
    if (c === 77 || (c >= 85 && c <= 86)) return { key: 'hail', isStorm: false, label: 'Hail', scene: 'linear-gradient(135deg, #0D162C 0%, #1E293B 55%, #1D4ED8 100%)' };
    if (c >= 71 && c <= 75) return { key: 'snow', isStorm: false, label: 'Snow', scene: 'linear-gradient(135deg, #0F172A 0%, #1E3A8A 56%, #3B82F6 100%)' };

    // Accurate Fog / Mist detection using WMO code + real visibility + humidity
    if (c === 45 || c === 48 || (visM != null && visM <= 2200) || (visM != null && visM <= 4200 && hum != null && hum >= 78)) {
      var fLbl = (c === 45 || c === 48 || (visM != null && visM <= 2200)) ? 'Foggy' : 'Misty';
      return {
        key: 'fog',
        isStorm: false,
        label: fLbl,
        scene: day
          ? 'linear-gradient(135deg, #1E293B 0%, #334155 56%, #475569 100%)'
          : 'linear-gradient(135deg, #16132E 0%, #272047 56%, #3B3166 100%)'
      };
    }

    if (w >= 55) return { key: 'windstorm', isStorm: true, label: 'Windstorm', scene: 'linear-gradient(135deg, #0B1324 0%, #1E293B 55%, #0369A1 100%)' };
    if (w >= 34) return { key: 'wind', isStorm: false, label: 'Windy', scene: 'linear-gradient(135deg, #0C152B 0%, #172554 55%, #1D4ED8 100%)' };

    // Accurate Overcast / Cloudy / Partly Cloudy detection
    if (c === 3 || (cc != null && cc >= 72)) {
      return {
        key: 'cloudy',
        isStorm: false,
        label: day ? 'Cloudy' : 'Cloudy Night',
        scene: day
          ? 'linear-gradient(135deg, #162038 0%, #243452 56%, #334155 100%)'
          : 'linear-gradient(135deg, #14112B 0%, #241D42 56%, #362C5E 100%)'
      };
    }

    if (c === 2 || (cc != null && cc >= 28) || (c === 1 && cc != null && cc >= 20)) {
      return {
        key: 'cloudy',
        isStorm: false,
        label: 'Partly Cloudy',
        scene: day
          ? 'linear-gradient(135deg, #0F2047 0%, #1E3A8A 56%, #2563EB 100%)'
          : 'linear-gradient(135deg, #121029 0%, #231C42 56%, #352B5C 100%)'
      };
    }

    // North India winter/summer dry haze
    if (visM != null && visM <= 5500) {
      return {
        key: 'haze',
        isStorm: false,
        label: 'Hazy',
        scene: day
          ? 'linear-gradient(135deg, #1E2333 0%, #37303C 56%, #574B45 100%)'
          : 'linear-gradient(135deg, #141726 0%, #23273D 56%, #333852 100%)'
      };
    }

    // Cold & Dry ONLY when truly clear sky + low humidity + cool temp
    if ((c === 0 || c === 1) && (cc == null || cc < 20) && t != null && t <= 15 && w < 14 && (hum == null || hum < 62)) {
      return {
        key: 'cold-dry',
        isStorm: false,
        label: day ? 'Cold & Dry' : 'Cold Night',
        scene: day
          ? 'linear-gradient(135deg, #0B1B36 0%, #163A6B 56%, #1D4ED8 100%)'
          : 'linear-gradient(135deg, #071022 0%, #0F2547 56%, #1B3B6F 100%)'
      };
    }

    if (day) return { key: 'sunny', isStorm: false, label: 'Clear Sky', scene: 'linear-gradient(135deg, #0E2556 0%, #1D4ED8 56%, #2563EB 100%)' };
    return { key: 'sunny', isStorm: false, label: 'Clear Night', scene: 'linear-gradient(135deg, #080E20 0%, #111E42 56%, #1E3263 100%)' };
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
      header.style.removeProperty('--weather-scene');
    }

    var wx = (data && data.temp != null)
      ? classifyWeatherForecast(data.code, data.wind, isDay, data.temp, data.cloudCover, data.humidity, data.visibility, data.precip)
      : null;

    var showNightStars = !isDay && wx && (wx.key === 'sunny' || wx.key === 'cold-dry' || wx.key === 'cloudy' || wx.key === 'haze');
    var allowMeteors = !isDay && wx && (wx.key === 'sunny' || wx.key === 'cold-dry');
    renderNightStars(showNightStars, allowMeteors);
    renderRightHalfCloudsAndFog(wx ? wx.key : '');
    renderColdDryStillAir(wx && wx.key === 'cold-dry');
    renderCafeGlassDrops(wx && (wx.key === 'rain' || wx.key === 'hailstorm'));

    if (!data || data.temp == null || !wx) {
      mainEl.textContent = '--°';
      metaEl.textContent = season.label;
      if (header) header.classList.add(isDay ? 'sky-day' : 'sky-night');
      if (artBox) artBox.innerHTML = isDay ? buildDayWeatherSvg('sunny') : buildNightWeatherSvg('sunny', lunar);
      return;
    }

    var srcBadge = data.source === 'live_gps' ? 'GPS' : 'Pin';
    mainEl.textContent = Math.round(Number(data.temp)) + '° ' + wx.label;
    metaEl.textContent = season.label + ' • ' + srcBadge;

    if (header) {
      header.style.setProperty('--weather-scene', wx.scene);
      header.classList.add(isDay ? 'sky-day' : 'sky-night');
      header.classList.add('wx-' + wx.key);
      if (wx.isStorm) header.classList.add('wx-storm');
    }

    if (artBox) artBox.innerHTML = isDay ? buildDayWeatherSvg(wx.key) : buildNightWeatherSvg(wx.key, lunar);
  }

  function extractCurrentVisibility(json) {
    try {
      if (!json || !json.hourly || !Array.isArray(json.hourly.time) || !Array.isArray(json.hourly.visibility)) return null;
      var curIso = (json.current && json.current.time) ? String(json.current.time).slice(0, 13) : '';
      if (curIso) {
        for (var i = 0; i < json.hourly.time.length; i++) {
          if (String(json.hourly.time[i]).slice(0, 13) === curIso && json.hourly.visibility[i] != null) {
            return Number(json.hourly.visibility[i]);
          }
        }
      }
      var hr = new Date().getHours();
      if (json.hourly.visibility[hr] != null) return Number(json.hourly.visibility[hr]);
    } catch (e) {}
    return null;
  }

  function fetchWeatherForCoords(coordsObj, forceFresh, onDone) {
    var lat = Number(coordsObj.lat);
    var lng = Number(coordsObj.lng);
    var src = coordsObj.source || 'pin';
    var coordKey = lat.toFixed(3) + ',' + lng.toFixed(3);

    var cached = weatherCache[coordKey];
    if (!forceFresh && cached && cached.temp != null && (Date.now() - Number(cached.fetchedAt || 0)) < CACHE_TTL_MS) {
      renderWeatherPill(Object.assign({}, cached, { source: src }));
      if (onDone) onDone(cached, true);
      return;
    }
    if (cached && cached.temp != null) {
      renderWeatherPill(Object.assign({}, cached, { source: src }));
    }

    var richUrl = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(lat) +
                  '&longitude=' + encodeURIComponent(lng) +
                  '&current=temperature_2m,relative_humidity_2m,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,wind_speed_10m' +
                  '&hourly=visibility&forecast_days=1&timezone=auto';
    var fallbackUrl = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(lat) +
                      '&longitude=' + encodeURIComponent(lng) +
                      '&current=temperature_2m,weather_code,wind_speed_10m,cloud_cover,is_day&current_weather=true&timezone=auto';

    function handleJson(json) {
      var cur = (json && json.current) || (json && json.current_weather) || null;
      if (!cur) return;
      var tempVal = cur.temperature_2m != null ? cur.temperature_2m : cur.temperature;
      var codeVal = cur.weather_code != null ? cur.weather_code : cur.weathercode;
      var windVal = cur.wind_speed_10m != null ? cur.wind_speed_10m : cur.windspeed;
      var dayVal = cur.is_day != null ? cur.is_day : 0;
      var ccVal = cur.cloud_cover != null ? cur.cloud_cover : null;
      var humVal = cur.relative_humidity_2m != null ? cur.relative_humidity_2m : null;
      var prVal = Math.max(Number(cur.precipitation || 0), Number(cur.rain || 0), Number(cur.showers || 0));
      var visVal = extractCurrentVisibility(json);
      if (tempVal == null) return;

      var entry = {
        temp: Number(tempVal),
        code: Number(codeVal),
        wind: Number(windVal || 0),
        isDay: Number(dayVal),
        cloudCover: ccVal != null ? Number(ccVal) : null,
        humidity: humVal != null ? Number(humVal) : null,
        visibility: visVal,
        precip: prVal,
        source: src,
        fetchedAt: Date.now()
      };
      weatherCache[coordKey] = entry;
      try { localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(weatherCache)); } catch (e) {}
      renderWeatherPill(entry);
      if (onDone) onDone(entry, false);
    }

    try {
      fetch(richUrl, { cache: 'no-store' })
        .then(function (res) {
          if (!res.ok) throw new Error('Rich Weather HTTP ' + res.status);
          return res.json();
        })
        .then(handleJson)
        .catch(function () {
          fetch(fallbackUrl, { cache: 'no-store' })
            .then(function (r2) { if (!r2.ok) throw new Error('Fallback Weather HTTP ' + r2.status); return r2.json(); })
            .then(handleJson)
            .catch(function () { if (onDone) onDone(cached || null, false); });
        });
    } catch (e) {
      if (onDone) onDone(cached || null, false);
    }
  }

  window.SakuraWeather = {
    updateForContext: function (addrObj, forceFresh) {
      resolveEffectiveCoords(addrObj, true, function (coords) {
        fetchWeatherForCoords(coords, !!forceFresh);
      });
    },
    onPillTap: function (addrObj) {
      showToast('Refreshing live weather...');
      resolveEffectiveCoords(addrObj, true, function (coords) {
        fetchWeatherForCoords(coords, true, function (entry) {
          if (entry && entry.temp != null) {
            var now = new Date();
            var isDay = resolveIsDaytime(entry.isDay, now);
            var wx = classifyWeatherForecast(entry.code, entry.wind, isDay, entry.temp, entry.cloudCover, entry.humidity, entry.visibility, entry.precip);
            var modeLbl = coords.source === 'live_gps' ? 'Live GPS' : 'Pinned Location';
            showToast(Math.round(entry.temp) + '°C • ' + wx.label + ' (' + modeLbl + ')');
          }
        });
      });
    }
  };
})();
