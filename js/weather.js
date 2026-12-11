/* Sakura Dry Cleaners — Dedicated Weather Module (./js/weather.js) */
'use strict';

(function () {
  var WEATHER_CACHE_KEY = 'sakura_weather_cache_v2';
  var weatherCache = readJSON(WEATHER_CACHE_KEY, {});
  var CACHE_TTL_MS = 120000;

  var ALL_WX_CLASSES = [
    'wx-sunny', 'wx-cloudy', 'wx-fog', 'wx-rain',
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

  function buildMoonPhaseSvg(lunar) {
    var info = lunar || getLunarPhaseInfo(new Date());
    var cx = 23, cy = 23, r = 12.5, topY = cy - r, botY = cy + r, pathD = '';
    if (info.isCappedHalf) {
      pathD = info.isWaxing
        ? ('M ' + cx + ' ' + topY + ' A ' + r + ' ' + r + ' 0 0 1 ' + cx + ' ' + botY + ' Z')
        : ('M ' + cx + ' ' + topY + ' A ' + r + ' ' + r + ' 0 0 0 ' + cx + ' ' + botY + ' Z');
    } else {
      var frac = Math.max(0.06, Math.min(0.49, info.visibleFrac));
      var rx = Math.max(3.5, (1 - frac * 1.6) * r);
      pathD = info.isWaxing
        ? ('M ' + cx + ' ' + topY + ' A ' + r + ' ' + r + ' 0 0 1 ' + cx + ' ' + botY + ' A ' + rx.toFixed(2) + ' ' + r + ' 0 0 0 ' + cx + ' ' + topY + ' Z')
        : ('M ' + cx + ' ' + topY + ' A ' + r + ' ' + r + ' 0 0 0 ' + cx + ' ' + botY + ' A ' + rx.toFixed(2) + ' ' + r + ' 0 0 1 ' + cx + ' ' + topY + ' Z');
    }
    return (
      '<svg class="topbar-wx-svg" viewBox="0 0 46 46" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><radialGradient id="sakuraMoonSoftGlow" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#E0F2FE" stop-opacity="0.34" /><stop offset="100%" stop-color="#38BDF8" stop-opacity="0" /></radialGradient></defs>' +
        '<circle cx="23" cy="23" r="19" fill="url(#sakuraMoonSoftGlow)" />' +
        '<path d="' + pathD + '" fill="#F8FAFC" />' +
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
    var cloudSvg = '<g class="wx-anim-cloud"><path d="M13 33 H34 A6.2 6.2 0 0 0 34.5 20.6 A8.6 8.6 0 0 0 17.6 18.8 A5.8 5.8 0 0 0 13 33 Z" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="0.9" /></g>';
    var rainOverlay = '<g class="wx-anim-rain" stroke="#38BDF8" stroke-width="1.9" stroke-linecap="round"><line x1="16" y1="35" x2="14" y2="40" /><line x1="23" y1="35" x2="21" y2="40" /><line x1="30" y1="35" x2="28" y2="40" /></g>';
    var snowOverlay = '<g class="wx-anim-rain" fill="#FFFFFF"><circle cx="16" cy="37" r="1.7" /><circle cx="23" cy="39" r="1.7" /><circle cx="30" cy="37" r="1.7" /></g>';
    var hailOverlay = '<g class="wx-anim-rain" fill="#E0F2FE" stroke="#0284C7" stroke-width="0.8"><polygon points="16,35 18.5,38 16,41 13.5,38" /><polygon points="24,36 26.5,39 24,42 21.5,39" /><polygon points="31,35 33.5,38 31,41 28.5,38" /></g>';
    var windOverlay = '<g class="wx-anim-cloud" fill="none" stroke="#E0F2FE" stroke-width="1.7" stroke-linecap="round"><path d="M9 13 H33 A3.2 3.2 0 1 0 30.8 9.8" /><path d="M11 35 H35 A2.8 2.8 0 1 1 33 37.8" /></g>';

    var inner = sunCore;
    if (wxKey === 'cold-dry') inner = coldDrySvg;
    else if (wxKey === 'cloudy' || wxKey === 'fog') inner = '<circle cx="30" cy="14" r="6.5" fill="#FACC15" opacity="0.88" />' + cloudSvg;
    else if (wxKey === 'rain') inner = cloudSvg + rainOverlay;
    else if (wxKey === 'hail' || wxKey === 'hailstorm') inner = cloudSvg + hailOverlay;
    else if (wxKey === 'snow') inner = cloudSvg + snowOverlay;
    else if (wxKey === 'wind' || wxKey === 'windstorm') inner = sunCore + windOverlay;

    return (
      '<svg class="topbar-wx-svg" viewBox="0 0 46 46" xmlns="http://www.w3.org/2000/svg">' +
        '<defs>' +
          '<radialGradient id="sakuraSunSoftGlow" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#FDE047" stop-opacity="0.38" /><stop offset="100%" stop-color="#F59E0B" stop-opacity="0" /></radialGradient>' +
          '<radialGradient id="sakuraFrostGlow" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#BAE6FD" stop-opacity="0.35" /><stop offset="100%" stop-color="#38BDF8" stop-opacity="0" /></radialGradient>' +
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
    var maxTravelByHeight = Math.max(46, Math.floor((h * 0.56) / 0.4384));
    var travelPx = Math.round(52 + Math.random() * Math.min(54, Math.max(14, maxTravelByHeight - 52)));
    var horizSpan = Math.round(travelPx * 0.8988);
    var sx = Math.round(Math.max(horizSpan + 24, w * (0.55 + Math.random() * 0.36)));
    var sy = Math.round(6 + Math.random() * Math.max(4, h * 0.22));
    var durMs = Math.round(920 + Math.random() * 280);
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
    var waveGapMs = Math.round(1400 + Math.random() * 3800);
    shooterScheduleTimer = setTimeout(function () {
      var header = document.querySelector('#screen-customer .app-topbar');
      if (header && header.classList.contains('sky-night')) {
        var count = Math.floor(Math.random() * 2) + 1;
        spawnSingleShootingStar();
        if (count === 2) {
          var betweenGapMs = Math.round(500 + Math.random() * 2500);
          setTimeout(function () {
            var hNow = document.querySelector('#screen-customer .app-topbar');
            if (hNow && hNow.classList.contains('sky-night')) spawnSingleShootingStar();
          }, betweenGapMs);
        }
      }
      scheduleNextShootingWave();
    }, waveGapMs);
  }

  function renderNightStars(showStars) {
    var box = document.getElementById('sky-stars-container');
    if (!box) return;
    if (!showStars) { box.innerHTML = ''; stopRandomShootingStars(); return; }
    if (box.childElementCount === 0) {
      var coords = [
        [14, 18, 2.0, '2.2s', '0.1s'], [28, 52, 1.5, '3.1s', '0.6s'], [44, 24, 2.2, '2.5s', '1.1s'],
        [56, 60, 1.6, '3.4s', '0.3s'], [68, 18, 2.0, '2.7s', '0.9s'], [76, 48, 1.7, '3.0s', '1.4s'],
        [84, 22, 2.2, '2.4s', '0.2s'], [91, 64, 1.8, '3.2s', '0.8s'], [95, 30, 1.5, '2.9s', '1.2s'],
        [38, 68, 1.4, '3.5s', '0.5s'], [62, 34, 1.5, '2.6s', '1.0s'], [72, 72, 1.4, '3.3s', '0.4s']
      ];
      box.innerHTML = coords.map(function (pt) {
        return '<span class="sky-star-dot" style="left:' + pt[0] + '%;top:' + pt[1] + '%;width:' + pt[2] + 'px;height:' + pt[2] + 'px;--tw-dur:' + pt[3] + ';--tw-delay:' + pt[4] + ';"></span>';
      }).join('');
    }
    if (!shooterScheduleTimer) scheduleNextShootingWave();
  }

  function renderCafeGlassDrops(isRainy) {
    var wrap = document.getElementById('sky-glass-drops');
    if (!wrap) return;
    if (!isRainy) { wrap.innerHTML = ''; return; }
    if (wrap.childElementCount > 0) return;
    var beads = [
      [18, 10, 7, '3px', '18px', '4.6s', '0.2s', true], [34, 26, 5, '2px', '0px', '5.4s', '1.1s', false],
      [52, 14, 8, '4px', '24px', '4.2s', '0.7s', true], [66, 34, 6, '2px', '0px', '6.0s', '1.9s', false],
      [78, 12, 9, '5px', '28px', '4.5s', '0.4s', true], [88, 28, 5, '2px', '0px', '5.1s', '2.4s', false],
      [94, 16, 7, '3px', '20px', '4.9s', '1.5s', true], [42, 42, 6, '2px', '14px', '5.7s', '2.8s', true],
      [72, 46, 5, '2px', '0px', '4.8s', '0.9s', false], [84, 52, 7, '3px', '18px', '5.3s', '1.7s', true]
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
      [16, 16, 2.2, '6.4s', '0.2s', '1.5px'], [32, 44, 1.8, '7.2s', '1.1s', '-1.5px'],
      [48, 22, 2.0, '5.8s', '2.0s', '1px'], [62, 54, 1.7, '6.9s', '0.8s', '-1px'],
      [74, 18, 2.2, '6.1s', '1.7s', '2px'], [85, 42, 1.9, '7.5s', '0.5s', '-1.5px'],
      [92, 26, 2.0, '6.6s', '2.4s', '1px']
    ];
    box.innerHTML = motes.map(function (m) {
      return '<span class="cold-still-mote" style="left:' + m[0] + '%;top:' + m[1] + 'px;width:' + m[2] + 'px;height:' + m[2] + 'px;--cm-dur:' + m[3] + ';--cm-delay:' + m[4] + ';--cm-dx:' + m[5] + ';"></span>';
    }).join('');
  }

  function classifyWeatherForecast(code, windKmh, isDay, tempC, cloudCoverPct) {
    var c = Number(code);
    var w = Number(windKmh || 0);
    var day = !!isDay;
    var t = (tempC != null && !isNaN(Number(tempC))) ? Number(tempC) : null;
    var cc = (cloudCoverPct != null && !isNaN(Number(cloudCoverPct))) ? Number(cloudCoverPct) : null;

    if (c === 96 || c === 99) return { key: 'hailstorm', label: 'Hailstorm', scene: 'linear-gradient(125deg, #0B1020 0%, #172554 55%, #1E3A8A 100%)' };
    if (w >= 65 || (c >= 95 && w >= 45)) return { key: 'windstorm', label: 'Windstorm', scene: 'linear-gradient(125deg, #0B1120 0%, #1E293B 55%, #0369A1 100%)' };
    if (w >= 38) return { key: 'wind', label: 'High Winds', scene: 'linear-gradient(125deg, #0B1120 0%, #172554 55%, #1D4ED8 100%)' };
    if (c === 77 || (c >= 85 && c <= 86)) return { key: 'hail', label: 'Hail', scene: 'linear-gradient(125deg, #0B1120 0%, #1E293B 55%, #1D4ED8 100%)' };
    if (c >= 71 && c <= 75) return { key: 'snow', label: 'Snow', scene: 'linear-gradient(125deg, #0F172A 0%, #1E3A8A 58%, #3B82F6 100%)' };
    if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c === 95) return { key: 'rain', label: c === 95 ? 'Storm Rain' : 'Rain', scene: 'linear-gradient(125deg, #090E1A 0%, #172554 55%, #1E40AF 100%)' };
    if (c === 45 || c === 48) return { key: 'fog', label: 'Foggy', scene: 'linear-gradient(125deg, #0F172A 0%, #1E293B 58%, #334155 100%)' };

    if (c >= 2 || (cc != null && cc >= 45)) {
      return {
        key: 'cloudy',
        label: day ? 'Cloudy' : 'Cloudy Night',
        scene: day
          ? 'linear-gradient(125deg, #0F172A 0%, #1E293B 55%, #2563EB 100%)'
          : 'linear-gradient(125deg, #070A14 0%, #111827 55%, #1E293B 100%)'
      };
    }

    if ((c === 0 || c === 1) && t != null && t <= 16 && w < 14) {
      return {
        key: 'cold-dry',
        label: day ? 'Cold & Dry' : 'Still Cold Night',
        scene: day
          ? 'linear-gradient(125deg, #0B172A 0%, #16325B 56%, #1E40AF 100%)'
          : 'linear-gradient(125deg, #060B17 0%, #0F2342 56%, #1A365D 100%)'
      };
    }

    if (day) return { key: 'sunny', label: 'Clear Sky', scene: 'linear-gradient(125deg, #0F172A 0%, #1D4ED8 58%, #2563EB 100%)' };
    return { key: 'sunny', label: 'Clear Night', scene: 'linear-gradient(125deg, #070A14 0%, #101935 55%, #1E293B 100%)' };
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

    var wx = (data && data.temp != null)
      ? classifyWeatherForecast(data.code, data.wind, isDay, data.temp, data.cloudCover)
      : null;

    var clearNight = !isDay && wx && (wx.label === 'Clear Night' || wx.label === 'Still Cold Night');
    renderNightStars(clearNight);
    renderColdDryStillAir(wx && wx.key === 'cold-dry');
    renderCafeGlassDrops(wx && (wx.key === 'rain' || wx.key === 'hailstorm'));

    if (!data || data.temp == null || !wx) {
      mainEl.textContent = '--°';
      metaEl.textContent = season.label;
      if (header) header.classList.add(isDay ? 'sky-day' : 'sky-night');
      if (artBox) artBox.innerHTML = isDay ? buildDayWeatherSvg('sunny') : buildMoonPhaseSvg(lunar);
      return;
    }

    var srcBadge = data.source === 'live_gps' ? 'GPS' : 'Pin';
    mainEl.textContent = Math.round(Number(data.temp)) + '° ' + wx.label;
    metaEl.textContent = season.label + ' • ' + srcBadge;

    if (header) {
      header.style.setProperty('--weather-scene', wx.scene);
      header.classList.add(isDay ? 'sky-day' : 'sky-night');
      header.classList.add('wx-' + wx.key);
    }

    if (artBox) artBox.innerHTML = isDay ? buildDayWeatherSvg(wx.key) : buildMoonPhaseSvg(lunar);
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

    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(lat) +
              '&longitude=' + encodeURIComponent(lng) +
              '&current=temperature_2m,weather_code,wind_speed_10m,cloud_cover,is_day&current_weather=true&timezone=auto';

    try {
      fetch(url, { cache: 'no-store' })
        .then(function (res) {
          if (!res.ok) throw new Error('Weather HTTP ' + res.status);
          return res.json();
        })
        .then(function (json) {
          var cur = (json && json.current) || (json && json.current_weather) || null;
          if (!cur) return;
          var tempVal = cur.temperature_2m != null ? cur.temperature_2m : cur.temperature;
          var codeVal = cur.weather_code != null ? cur.weather_code : cur.weathercode;
          var windVal = cur.wind_speed_10m != null ? cur.wind_speed_10m : cur.windspeed;
          var dayVal = cur.is_day != null ? cur.is_day : 0;
          var ccVal = cur.cloud_cover != null ? cur.cloud_cover : null;
          if (tempVal == null) return;

          var entry = {
            temp: Number(tempVal),
            code: Number(codeVal),
            wind: Number(windVal || 0),
            isDay: Number(dayVal),
            cloudCover: ccVal != null ? Number(ccVal) : null,
            source: src,
            fetchedAt: Date.now()
          };
          weatherCache[coordKey] = entry;
          try { localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(weatherCache)); } catch (e) {}
          renderWeatherPill(entry);
          if (onDone) onDone(entry, false);
        })
        .catch(function () { if (onDone) onDone(cached || null, false); });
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
      showToast('Refreshing weather for active location...');
      resolveEffectiveCoords(addrObj, true, function (coords) {
        fetchWeatherForCoords(coords, true, function (entry) {
          if (entry && entry.temp != null) {
            var now = new Date();
            var isDay = resolveIsDaytime(entry.isDay, now);
            var wx = classifyWeatherForecast(entry.code, entry.wind, isDay, entry.temp, entry.cloudCover);
            var modeLbl = coords.source === 'live_gps' ? 'Live GPS' : 'Pinned Location';
            showToast(Math.round(entry.temp) + '°C • ' + wx.label + ' (' + modeLbl + ')');
          }
        });
      });
    }
  };
})();
