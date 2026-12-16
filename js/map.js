'use strict';
/* Sakura Dry Cleaners — Built-In Map Engine (./js/map.js v21) */
/* =========================================================
   100% BUILT-IN INTERACTIVE SLIPPY MAP ENGINE (INSIDE HTML)
   Zero External JS/CSS CDN • Works in PWA & Android APK
   Normal Touch/Tap/Drag + Street & Satellite Toggle
   ========================================================= */
var mapInstances = {};

function destroyMapInstance(containerId) {
  if (mapInstances[containerId]) {
    try { mapInstances[containerId].destroy(); } catch (e) {}
    delete mapInstances[containerId];
  }
}

function sakuraLatLngToPx(lat, lng, zoom) {
  var world = 256 * Math.pow(2, zoom);
  var x = ((Number(lng) + 180) / 360) * world;
  var s = Math.sin((Number(lat) * Math.PI) / 180);
  if (s > 0.9999) s = 0.9999;
  if (s < -0.9999) s = -0.9999;
  var y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * world;
  return { x: x, y: y };
}

function sakuraPxToLatLng(x, y, zoom) {
  var world = 256 * Math.pow(2, zoom);
  var lng = (x / world) * 360 - 180;
  var mercY = Math.PI * (1 - (2 * y) / world);
  var lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(mercY) - Math.exp(-mercY)));
  return { lat: lat, lng: lng };
}

function createSakuraSlippyMap(containerId, cfg) {
  cfg = cfg || {};
  var el = (typeof containerId === 'string') ? document.getElementById(containerId) : containerId;
  if (!el) return null;

  var rawLat = (cfg.lat != null) ? cfg.lat : cfg.centerLat;
  var rawLng = (cfg.lng != null) ? cfg.lng : cfg.centerLng;
  var centerLat = (rawLat != null && !isNaN(Number(rawLat))) ? Number(rawLat) : Number(state.settings.shopLat || 29.3854421);
  var centerLng = (rawLng != null && !isNaN(Number(rawLng))) ? Number(rawLng) : Number(state.settings.shopLng || 76.9487159);
  var MIN_ZOOM = 8, MAX_ZOOM = 18;
  var zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(cfg.zoom || 16)));
  var mode = 'street'; // 'street' | 'satellite'
  var streetProviderIdx = 0;
  var streetFailCount = 0;

  var STREET_PROVIDERS = [
    function (z, x, y) {
      return 'https://tile.openstreetmap.org/' + z + '/' + x + '/' + y + '.png';
    },
    function (z, x, y) {
      var cz = Math.min(z, 17);
      var scale = Math.pow(2, z - cz);
      return 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/' + cz + '/' + Math.floor(y / scale) + '/' + Math.floor(x / scale);
    },
    function (z, x, y) {
      var cz = Math.min(z, 17);
      var scale = Math.pow(2, z - cz);
      return 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/' + cz + '/' + Math.floor(y / scale) + '/' + Math.floor(x / scale);
    }
  ];

  function getTileUrl(z, x, y, provIdx) {
    if (mode === 'satellite') {
      var sz = Math.min(z, 17);
      var sScale = Math.pow(2, z - sz);
      return 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + sz + '/' + Math.floor(y / sScale) + '/' + Math.floor(x / sScale);
    }
    var fn = STREET_PROVIDERS[provIdx != null ? provIdx : streetProviderIdx] || STREET_PROVIDERS[0];
    return fn(z, x, y);
  }

  el.innerHTML = '';
  el.style.position = 'relative';
  el.style.overflow = 'hidden';

  var stage = document.createElement('div');
  stage.className = 'sakura-map-stage';

  var tilesLayer = document.createElement('div');
  tilesLayer.className = 'sakura-map-tiles street-clean-white';

  var svgNS = 'http://www.w3.org/2000/svg';
  var routeSvg = document.createElementNS(svgNS, 'svg');
  routeSvg.setAttribute('class', 'sakura-map-route');
  var routeGlowLine = document.createElementNS(svgNS, 'polyline');
  routeGlowLine.setAttribute('fill', 'none');
  routeGlowLine.setAttribute('stroke', 'rgba(12, 131, 31, 0.24)');
  routeGlowLine.setAttribute('stroke-width', '10');
  routeGlowLine.setAttribute('stroke-linecap', 'round');
  routeGlowLine.setAttribute('stroke-linejoin', 'round');
  var routeMainLine = document.createElementNS(svgNS, 'polyline');
  routeMainLine.setAttribute('fill', 'none');
  routeMainLine.setAttribute('stroke', '#0C831F');
  routeMainLine.setAttribute('stroke-width', '4.5');
  routeMainLine.setAttribute('stroke-linecap', 'round');
  routeMainLine.setAttribute('stroke-linejoin', 'round');
  routeSvg.appendChild(routeGlowLine);
  routeSvg.appendChild(routeMainLine);

  var markersLayer = document.createElement('div');
  markersLayer.className = 'sakura-map-markers';

  var ctrlLeft = document.createElement('div');
  ctrlLeft.className = 'sakura-map-ctrl';
  var btnZoomIn = document.createElement('button');
  btnZoomIn.type = 'button';
  btnZoomIn.className = 'sakura-map-btn';
  btnZoomIn.textContent = '+';
  btnZoomIn.title = 'Zoom In';
  var btnZoomOut = document.createElement('button');
  btnZoomOut.type = 'button';
  btnZoomOut.className = 'sakura-map-btn';
  btnZoomOut.textContent = '−';
  btnZoomOut.title = 'Zoom Out';
  ctrlLeft.appendChild(btnZoomIn);
  ctrlLeft.appendChild(btnZoomOut);

  var ctrlRight = document.createElement('div');
  ctrlRight.className = 'sakura-map-ctrl-right';
  var btnSat = document.createElement('button');
  btnSat.type = 'button';
  btnSat.className = 'sakura-map-btn';
  btnSat.textContent = '🛰️';
  btnSat.title = 'Switch Street / Satellite';
  btnSat.style.fontSize = '14px';
  ctrlRight.appendChild(btnSat);

  var btnRecenter = document.createElement('button');
  btnRecenter.type = 'button';
  btnRecenter.className = 'sakura-map-btn';
  btnRecenter.textContent = '🎯';
  btnRecenter.title = 'Center on Pin';
  btnRecenter.style.fontSize = '14px';
  ctrlRight.appendChild(btnRecenter);

  stage.appendChild(tilesLayer);
  stage.appendChild(routeSvg);
  stage.appendChild(markersLayer);
  el.appendChild(stage);
  el.appendChild(ctrlLeft);
  el.appendChild(ctrlRight);

  if (cfg.hintText) {
    var hintEl = document.createElement('div');
    hintEl.className = 'sakura-map-hint';
    hintEl.textContent = cfg.hintText;
    el.appendChild(hintEl);
  }

  var tileNodes = {}; // key -> <img>
  var routePoints = []; // [{lat, lng}, ...]
  var routeDashed = false;
  var markers = {};   // id -> { lat, lng, el, anchorX, anchorY }
  var destroyed = false;

  function clearAllTiles() {
    tilesLayer.innerHTML = '';
    tileNodes = {};
  }

  function render() {
    if (destroyed) return;
    var W = el.clientWidth || 320;
    var H = el.clientHeight || 200;
    var cPx = sakuraLatLngToPx(centerLat, centerLng, zoom);
    var vx = cPx.x - W / 2;
    var vy = cPx.y - H / 2;

    var maxTile = Math.pow(2, zoom);
    var txMin = Math.floor(vx / 256) - 1;
    var txMax = Math.floor((vx + W) / 256) + 1;
    var tyMin = Math.max(0, Math.floor(vy / 256) - 1);
    var tyMax = Math.min(maxTile - 1, Math.floor((vy + H) / 256) + 1);

    var needed = {};
    for (var tx = txMin; tx <= txMax; tx++) {
      var wrapX = ((tx % maxTile) + maxTile) % maxTile;
      for (var ty = tyMin; ty <= tyMax; ty++) {
        var key = mode + '_' + streetProviderIdx + '_' + zoom + '_' + tx + '_' + ty;
        needed[key] = true;
        var img = tileNodes[key];
        var screenX = Math.round(tx * 256 - vx);
        var screenY = Math.round(ty * 256 - vy);
        if (!img) {
          img = document.createElement('img');
          img.className = 'sakura-map-tile';
          img.alt = '';
          img.decoding = 'async';
          img._prov = streetProviderIdx;
          img._tx = wrapX;
          img._ty = ty;
          img._z = zoom;
          img.onload = function () {
            this.classList.add('loaded');
          };
          img.onerror = function () {
            if (mode === 'street' && this._prov + 1 < STREET_PROVIDERS.length) {
              this._prov = this._prov + 1;
              streetFailCount++;
              if (streetFailCount >= 3 && streetProviderIdx < this._prov) {
                streetProviderIdx = this._prov;
              }
              this.src = getTileUrl(this._z, this._tx, this._ty, this._prov);
            }
          };
          img.src = getTileUrl(zoom, wrapX, ty, streetProviderIdx);
          if (img.complete && img.naturalWidth > 0) img.classList.add('loaded');
          tileNodes[key] = img;
          tilesLayer.appendChild(img);
        }
        img.style.transform = 'translate3d(' + screenX + 'px, ' + screenY + 'px, 0)';
      }
    }

    var existingKeys = Object.keys(tileNodes);
    for (var k = 0; k < existingKeys.length; k++) {
      if (!needed[existingKeys[k]]) {
        var oldImg = tileNodes[existingKeys[k]];
        if (oldImg && oldImg.parentNode) oldImg.parentNode.removeChild(oldImg);
        delete tileNodes[existingKeys[k]];
      }
    }

    // Draw live road route SVG polyline cleanly
    if (routePoints.length >= 2) {
      var ptsStr = [];
      for (var ri = 0; ri < routePoints.length; ri++) {
        var rp = sakuraLatLngToPx(routePoints[ri].lat, routePoints[ri].lng, zoom);
        ptsStr.push((rp.x - vx).toFixed(1) + ',' + (rp.y - vy).toFixed(1));
      }
      var joinedPts = ptsStr.join(' ');
      routeGlowLine.setAttribute('points', joinedPts);
      routeMainLine.setAttribute('points', joinedPts);
      routeMainLine.setAttribute('stroke-dasharray', routeDashed ? '8 7' : 'none');
      routeSvg.style.display = 'block';
    } else {
      routeGlowLine.setAttribute('points', '');
      routeMainLine.setAttribute('points', '');
      routeSvg.style.display = 'none';
    }

    if (cfg.hideTagsAtZoom != null) {
      markersLayer.classList.toggle('hide-zoom-tags', zoom >= Number(cfg.hideTagsAtZoom));
    }
    // Position all markers cleanly
    var mKeys = Object.keys(markers);
    for (var mi = 0; mi < mKeys.length; mi++) {
      var mk = markers[mKeys[mi]];
      var mPx = sakuraLatLngToPx(mk.lat, mk.lng, zoom);
      var sx = Math.round(mPx.x - vx - mk.anchorX);
      var sy = Math.round(mPx.y - vy - mk.anchorY);
      mk.el.style.transform = 'translate3d(' + sx + 'px, ' + sy + 'px, 0)';
    }
  }

  function setMarker(id, lat, lng, htmlInner, anchorX, anchorY, labelText, onClickCb, smoothGlide) {
    var cleanLat = Number(Number(lat).toFixed(7));
    var cleanLng = Number(Number(lng).toFixed(7));
    var fullHtml = htmlInner + (labelText ? ('<div class="sakura-map-tag">' + esc(labelText) + '</div>') : '');
    if (!markers[id]) {
      var wrap = document.createElement('div');
      wrap.className = 'sakura-map-marker' + (typeof onClickCb === 'function' ? ' is-clickable' : '') + (smoothGlide ? ' smooth-glide' : '');
      wrap.innerHTML = fullHtml;
      markersLayer.appendChild(wrap);
      markers[id] = { lat: cleanLat, lng: cleanLng, el: wrap, anchorX: anchorX || 12, anchorY: anchorY || 12, onClick: onClickCb || null, htmlCache: fullHtml };
      wrap.addEventListener('click', function (ev) {
        if (markers[id] && typeof markers[id].onClick === 'function') {
          ev.stopPropagation();
          markers[id].onClick(id);
        }
      });
    } else {
      markers[id].lat = cleanLat;
      markers[id].lng = cleanLng;
      markers[id].anchorX = anchorX != null ? anchorX : markers[id].anchorX;
      markers[id].anchorY = anchorY != null ? anchorY : markers[id].anchorY;
      if (markers[id].htmlCache !== fullHtml) {
        markers[id].el.innerHTML = fullHtml;
        markers[id].htmlCache = fullHtml;
      }
      markers[id].onClick = onClickCb || null;
      markers[id].el.classList.toggle('is-clickable', typeof onClickCb === 'function');
      markers[id].el.classList.toggle('smooth-glide', !!smoothGlide);
    }
    render();
  }

  function setRoute(points, opts) {
    opts = opts || {};
    routePoints = Array.isArray(points) ? points : [];
    routeDashed = !!opts.dashed;
    if (opts.color) routeMainLine.setAttribute('stroke', opts.color);
    render();
  }

  function clearRoute() {
    routePoints = [];
    render();
  }

  function clearMarkers() {
    var ks = Object.keys(markers);
    for (var i = 0; i < ks.length; i++) {
      var m = markers[ks[i]];
      if (m && m.el && m.el.parentNode) m.el.parentNode.removeChild(m.el);
    }
    markers = {};
  }

  function fitPoints(points) {
    if (!Array.isArray(points) || !points.length) return;
    if (points.length === 1) { setView(points[0].lat, points[0].lng, 16); return; }
    var minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
    for (var i = 0; i < points.length; i++) {
      var pt = points[i];
      if (!pt || pt.lat == null || pt.lng == null) continue;
      if (pt.lat < minLat) minLat = pt.lat;
      if (pt.lat > maxLat) maxLat = pt.lat;
      if (pt.lng < minLng) minLng = pt.lng;
      if (pt.lng > maxLng) maxLng = pt.lng;
    }
    var cLat = (minLat + maxLat) / 2;
    var cLng = (minLng + maxLng) / 2;
    var span = Math.max(Math.abs(maxLat - minLat), Math.abs(maxLng - minLng));
    var z = 16;
    if (span > 0.12) z = 12;
    else if (span > 0.06) z = 13;
    else if (span > 0.03) z = 14;
    else if (span > 0.012) z = 15;
    setView(cLat, cLng, z);
  }

  function setView(lat, lng, newZoom) {
    if (lat != null && !isNaN(Number(lat))) centerLat = Number(lat);
    if (lng != null && !isNaN(Number(lng))) centerLng = Number(lng);
    if (newZoom != null) {
      var clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(newZoom)));
      if (clamped !== zoom) {
        zoom = clamped;
        clearAllTiles();
      }
    }
    render();
  }

  // Smooth touch & mouse pan + tap-to-pin (works identically on Android Chrome, iOS Safari, Capacitor APK & Desktop!)
  var dragging = false;
  var startX = 0, startY = 0;
  var movedPx = 0;
  var startCenterPx = null;

  function onStart(clientX, clientY) {
    dragging = true;
    startX = clientX;
    startY = clientY;
    movedPx = 0;
    startCenterPx = sakuraLatLngToPx(centerLat, centerLng, zoom);
    stage.classList.add('dragging');
  }

  var rafPending = false;
  function scheduleRender() {
    if (rafPending || destroyed) return;
    rafPending = true;
    var raf = window.requestAnimationFrame || function (cb) { return setTimeout(cb, 16); };
    raf(function () {
      rafPending = false;
      render();
    });
  }

  function onMove(clientX, clientY) {
    if (!dragging || !startCenterPx) return;
    var dx = clientX - startX;
    var dy = clientY - startY;
    movedPx = Math.max(movedPx, Math.abs(dx) + Math.abs(dy));
    var ll = sakuraPxToLatLng(startCenterPx.x - dx, startCenterPx.y - dy, zoom);
    centerLat = Math.max(-85, Math.min(85, ll.lat));
    centerLng = ll.lng;
    scheduleRender();
  }

  function onEnd(clientX, clientY) {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove('dragging');
    if (movedPx < 8 && typeof cfg.onMapTap === 'function') {
      var rect = el.getBoundingClientRect();
      var W = el.clientWidth || rect.width || 320;
      var H = el.clientHeight || rect.height || 200;
      var tapX = clientX - rect.left;
      var tapY = clientY - rect.top;
      var cPx = sakuraLatLngToPx(centerLat, centerLng, zoom);
      var worldX = (cPx.x - W / 2) + tapX;
      var worldY = (cPx.y - H / 2) + tapY;
      var ll = sakuraPxToLatLng(worldX, worldY, zoom);
      cfg.onMapTap(Number(ll.lat.toFixed(7)), Number(ll.lng.toFixed(7)));
    }
  }

  var pinching = false;
  var pinchBaseDist = 0;

  function getTouchDist(t1, t2) {
    var dx = t1.clientX - t2.clientX;
    var dy = t1.clientY - t2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function stepZoomAroundClientPoint(delta, clientX, clientY) {
    var nextZ = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom + delta));
    if (nextZ === zoom) return false;
    try {
      var rect = el.getBoundingClientRect();
      var W = el.clientWidth || rect.width || 320;
      var H = el.clientHeight || rect.height || 200;
      var pxX = (clientX != null ? (clientX - rect.left) : W / 2);
      var pxY = (clientY != null ? (clientY - rect.top) : H / 2);
      var cPxOld = sakuraLatLngToPx(centerLat, centerLng, zoom);
      var anchorLL = sakuraPxToLatLng((cPxOld.x - W / 2) + pxX, (cPxOld.y - H / 2) + pxY, zoom);
      zoom = nextZ;
      var anchorNewPx = sakuraLatLngToPx(anchorLL.lat, anchorLL.lng, zoom);
      var newCenterLL = sakuraPxToLatLng(anchorNewPx.x - pxX + W / 2, anchorNewPx.y - pxY + H / 2, zoom);
      centerLat = Math.max(-85, Math.min(85, newCenterLL.lat));
      centerLng = newCenterLL.lng;
    } catch (e) {
      zoom = nextZ;
    }
    clearAllTiles();
    render();
    return true;
  }

  stage.addEventListener('touchstart', function (ev) {
    if (ev.target && ev.target.closest && ev.target.closest('.sakura-map-marker.is-clickable')) return;
    if (ev.touches.length === 2) {
      ev.preventDefault();
      dragging = false;
      stage.classList.remove('dragging');
      pinching = true;
      pinchBaseDist = getTouchDist(ev.touches[0], ev.touches[1]);
      return;
    }
    if (ev.touches.length === 1 && !pinching) {
      ev.preventDefault();
      onStart(ev.touches[0].clientX, ev.touches[0].clientY);
    }
  }, { passive: false });

  stage.addEventListener('touchmove', function (ev) {
    if (ev.touches.length === 2) {
      ev.preventDefault();
      var curDist = getTouchDist(ev.touches[0], ev.touches[1]);
      if (!pinching || pinchBaseDist <= 0) {
        pinching = true;
        pinchBaseDist = curDist;
        return;
      }
      var ratio = curDist / pinchBaseDist;
      var midX = (ev.touches[0].clientX + ev.touches[1].clientX) / 2;
      var midY = (ev.touches[0].clientY + ev.touches[1].clientY) / 2;
      if (ratio >= 1.28) {
        stepZoomAroundClientPoint(1, midX, midY);
        pinchBaseDist = curDist;
      } else if (ratio <= 0.76) {
        stepZoomAroundClientPoint(-1, midX, midY);
        pinchBaseDist = curDist;
      }
      return;
    }
    if (ev.touches.length === 1 && dragging && !pinching) {
      ev.preventDefault();
      onMove(ev.touches[0].clientX, ev.touches[0].clientY);
    }
  }, { passive: false });

  stage.addEventListener('touchend', function (ev) {
    if (pinching) {
      if (ev.touches.length < 2) {
        pinching = false;
        pinchBaseDist = 0;
        dragging = false;
        stage.classList.remove('dragging');
      }
      return;
    }
    var t = ev.changedTouches && ev.changedTouches[0];
    if (t) onEnd(t.clientX, t.clientY);
    else { dragging = false; stage.classList.remove('dragging'); }
  });

  stage.addEventListener('touchcancel', function () {
    pinching = false;
    pinchBaseDist = 0;
    dragging = false;
    stage.classList.remove('dragging');
  });

  stage.addEventListener('wheel', function (ev) {
    ev.preventDefault();
    if (ev.deltaY < 0) stepZoomAroundClientPoint(1, ev.clientX, ev.clientY);
    else if (ev.deltaY > 0) stepZoomAroundClientPoint(-1, ev.clientX, ev.clientY);
  }, { passive: false });

  stage.addEventListener('mousedown', function (ev) {
    if (ev.button !== 0) return;
    ev.preventDefault();
    onStart(ev.clientX, ev.clientY);
  });

  var onWinMouseMove = function (ev) { if (dragging) onMove(ev.clientX, ev.clientY); };
  var onWinMouseUp = function (ev) { if (dragging) onEnd(ev.clientX, ev.clientY); };
  window.addEventListener('mousemove', onWinMouseMove);
  window.addEventListener('mouseup', onWinMouseUp);

  btnZoomIn.addEventListener('click', function (ev) {
    ev.preventDefault();
    ev.stopPropagation();
    stepZoomAroundClientPoint(1);
  });

  btnZoomOut.addEventListener('click', function (ev) {
    ev.preventDefault();
    ev.stopPropagation();
    stepZoomAroundClientPoint(-1);
  });

  btnSat.addEventListener('click', function (ev) {
    ev.stopPropagation();
    mode = (mode === 'street') ? 'satellite' : 'street';
    btnSat.classList.toggle('active', mode === 'satellite');
    tilesLayer.classList.toggle('street-clean-white', mode === 'street');
    clearAllTiles();
    render();
  });

  btnRecenter.addEventListener('click', function (ev) {
    ev.stopPropagation();
    if (typeof cfg.getFocusCoords === 'function') {
      var f = cfg.getFocusCoords();
      if (f && f.lat != null && f.lng != null) {
        setView(f.lat, f.lng, Math.max(zoom, 16));
        return;
      }
    }
    setView(Number(state.settings.shopLat || 29.3854421), Number(state.settings.shopLng || 76.9487159), 16);
  });

  var ro = null;
  try {
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(function () { render(); });
      ro.observe(el);
    }
  } catch (e) {}

  render();
  setTimeout(render, 120);
  setTimeout(render, 420);

  return {
    render: render,
    setView: setView,
    setMarker: setMarker,
    setRoute: setRoute,
    clearRoute: clearRoute,
    clearMarkers: clearMarkers,
    fitPoints: fitPoints,
    destroy: function () {
      destroyed = true;
      window.removeEventListener('mousemove', onWinMouseMove);
      window.removeEventListener('mouseup', onWinMouseUp);
      if (ro) { try { ro.disconnect(); } catch (e) {} }
      clearAllTiles();
      el.innerHTML = '';
    }
  };
}

function initInteractiveMap(containerId, initialLat, initialLng, hasInitialPin, onPinChanged, opts) {
  opts = opts || {};
  var allowManualTap = opts.allowManualTap !== false;
  var el = document.getElementById(containerId);
  if (!el) return null;

  destroyMapInstance(containerId);

  var shopLatNum = Number(state.settings.shopLat || 29.3854421);
  var shopLngNum = Number(state.settings.shopLng || 76.9487159);
  var centerLat = (hasInitialPin && initialLat != null && !isNaN(Number(initialLat))) ? Number(initialLat) : shopLatNum;
  var centerLng = (hasInitialPin && initialLng != null && !isNaN(Number(initialLng))) ? Number(initialLng) : shopLngNum;
  var currentPin = hasInitialPin ? { lat: centerLat, lng: centerLng } : null;

  var mapEngine = createSakuraSlippyMap(containerId, {
    lat: centerLat,
    lng: centerLng,
    zoom: hasInitialPin ? 16 : 15,
    hintText: allowManualTap ? '👆 Tap map to pin • Drag to move' : '🛰️ Live GPS Pin Only (Manual pinning disabled)',
    getFocusCoords: function () { return currentPin || { lat: shopLatNum, lng: shopLngNum }; },
    onMapTap: allowManualTap
      ? function (lat, lng) { setPin(lat, lng, false); }
      : function () { showToast('Manual pinning is disabled. Turn ON GPS and tap "Locate Me".'); }
  });
  if (!mapEngine) return null;

  // Always show Sakura Shop marker
  mapEngine.setMarker('shop', shopLatNum, shopLngNum, '<div class="sakura-shop-pin"></div>', 12, 12, 'Sakura Shop');

  function setPin(lat, lng, recenter) {
    var cleanLat = Number(Number(lat).toFixed(7));
    var cleanLng = Number(Number(lng).toFixed(7));
    currentPin = { lat: cleanLat, lng: cleanLng };
    mapEngine.setMarker('pin', cleanLat, cleanLng, '<div class="sakura-custom-pin"></div>', 14, 28, '');
    if (recenter) mapEngine.setView(cleanLat, cleanLng, 16);
    if (typeof onPinChanged === 'function') onPinChanged(cleanLat, cleanLng);
  }

  if (hasInitialPin) {
    setPin(centerLat, centerLng, true);
  }

  var inst = { map: mapEngine, setPin: setPin, destroy: mapEngine.destroy };
  mapInstances[containerId] = inst;
  return inst;
}
