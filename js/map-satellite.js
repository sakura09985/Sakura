'use strict';
/* Sakura Dry Cleaners — Google-Style Satellite View Toggle for All Pin-Drop Maps
   File: ./js/map-satellite.js (Non-destructive, zero-crash tile switcher)
   - Automatically adds a floating Satellite / Street toggle on every .map-picker-box
   - Supports OSM /{z}/{x}/{y}, Carto, Google Maps x=&y=&z=, and Esri /{z}/{y}/{x} tiles
   - Live MutationObserver keeps satellite tiles active while panning & zooming
*/
(function SakuraSatelliteMapEnhancer() {
  try {
    var TARGET_MAP_SELECTOR = '.map-picker-box';
    var satModeByBoxId = {};

    function parseTileCoordsFromUrl(url) {
      var u = String(url || '');
      if (!u) return null;
      // 1. Google tile URL: ...x=123&y=456&z=16
      var gx = u.match(/[?&]x=(\d+)/i);
      var gy = u.match(/[?&]y=(\d+)/i);
      var gz = u.match(/[?&]z=(\d+)/i);
      if (gx && gy && gz) {
        return { z: gz[1], x: gx[1], y: gy[1] };
      }
      // 2. Esri ArcGIS World Imagery: /tile/{z}/{y}/{x}
      var esri = u.match(/\/tile\/(\d+)\/(\d+)\/(\d+)/i);
      if (esri) {
        return { z: esri[1], x: esri[3], y: esri[2] };
      }
      // 3. Standard XYZ (OSM / Carto / MapTiler): /{z}/{x}/{y}
      var xyz = u.match(/\/(\d{1,2})\/(\d+)\/(\d+)(?:@2x)?\.(?:png|jpg|jpeg|webp)/i);
      if (xyz) {
        return { z: xyz[1], x: xyz[2], y: xyz[3] };
      }
      return null;
    }

    function buildGoogleHybridTileUrl(z, x, y) {
      var sub = (Number(x) + Number(y)) & 3;
      return 'https://mt' + sub + '.google.com/vt/lyrs=y&x=' + x + '&y=' + y + '&z=' + z;
    }

    function buildEsriSatTileUrl(z, x, y) {
      return 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + z + '/' + y + '/' + x;
    }

    function applyModeToTileImg(img, isSat) {
      if (!img || img.tagName !== 'IMG') return;
      if (isSat) {
        var curSrc = String(img.getAttribute('src') || '');
        if (!curSrc) return;
        if (img.dataset.satApplied === '1' && curSrc.indexOf('lyrs=y') !== -1) return;
        if (!img.dataset.streetSrc && curSrc.indexOf('lyrs=y') === -1 && curSrc.indexOf('World_Imagery') === -1) {
          img.dataset.streetSrc = curSrc;
        }
        var coords = parseTileCoordsFromUrl(img.dataset.streetSrc || curSrc);
        if (!coords) return;
        img.dataset.satApplied = '1';
        img.dataset.satZ = coords.z;
        img.dataset.satX = coords.x;
        img.dataset.satY = coords.y;
        img.onerror = function () {
          if (this.dataset.satFallbackTried !== '1') {
            this.dataset.satFallbackTried = '1';
            this.src = buildEsriSatTileUrl(this.dataset.satZ, this.dataset.satX, this.dataset.satY);
          }
        };
        img.src = buildGoogleHybridTileUrl(coords.z, coords.x, coords.y);
      } else {
        if (img.dataset.satApplied === '1' && img.dataset.streetSrc) {
          img.dataset.satApplied = '';
          img.dataset.satFallbackTried = '';
          img.src = img.dataset.streetSrc;
        }
      }
    }

    function syncMapBoxMode(box) {
      if (!box) return;
      var boxId = box.id || '__anon_map';
      var isSat = !!satModeByBoxId[boxId];
      box.dataset.mapMode = isSat ? 'satellite' : 'street';

      var tilesWrap = box.querySelector('.sakura-map-tiles');
      if (tilesWrap) {
        tilesWrap.classList.toggle('satellite-mode', isSat);
        var imgs = tilesWrap.querySelectorAll('img.sakura-map-tile');
        for (var i = 0; i < imgs.length; i++) {
          applyModeToTileImg(imgs[i], isSat);
        }
      }

      var btn = box.querySelector('.sakura-sat-toggle-btn');
      if (btn) {
        btn.classList.toggle('is-sat', isSat);
        btn.innerHTML = isSat ? '🗺️ Street' : '🛰️ Satellite';
        btn.setAttribute('aria-pressed', isSat ? 'true' : 'false');
      }
    }

    function enhanceMapBox(box) {
      if (!box) return;
      // Avoid duplicating if map.js already injected a satellite button of its own
      var existingNativeSat = box.querySelector('[data-map-satellite], .sakura-sat-toggle-btn');
      if (!existingNativeSat) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sakura-sat-toggle-btn';
        btn.title = 'Switch between Street and Satellite view';
        btn.innerHTML = '🛰️ Satellite';
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          ev.preventDefault();
          var boxId = box.id || '__anon_map';
          satModeByBoxId[boxId] = !satModeByBoxId[boxId];
          syncMapBoxMode(box);
        });
        box.appendChild(btn);
      }

      // Attach live tile observer whenever .sakura-map-tiles is present
      var tilesWrap = box.querySelector('.sakura-map-tiles');
      if (tilesWrap && !tilesWrap.__sakuraSatObserved) {
        tilesWrap.__sakuraSatObserved = true;
        var mo = new MutationObserver(function (mutations) {
          if (box.dataset.mapMode !== 'satellite') return;
          for (var m = 0; m < mutations.length; m++) {
            var mut = mutations[m];
            if (mut.type === 'childList') {
              for (var n = 0; n < mut.addedNodes.length; n++) {
                var node = mut.addedNodes[n];
                if (node && node.tagName === 'IMG') applyModeToTileImg(node, true);
              }
            } else if (mut.type === 'attributes' && mut.target && mut.target.tagName === 'IMG') {
              if (mut.target.dataset.satApplied !== '1') {
                applyModeToTileImg(mut.target, true);
              }
            }
          }
        });
        mo.observe(tilesWrap, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
      }

      syncMapBoxMode(box);
    }

    function scanAllPinMaps() {
      try {
        var boxes = document.querySelectorAll(TARGET_MAP_SELECTOR);
        for (var i = 0; i < boxes.length; i++) {
          enhanceMapBox(boxes[i]);
        }
      } catch (e) {}
    }

    // Wrap initInteractiveMap cleanly if present so every newly initialized pin map gets Satellite instantly!
    if (typeof window.initInteractiveMap === 'function') {
      var origInit = window.initInteractiveMap;
      window.initInteractiveMap = function () {
        var res = origInit.apply(this, arguments);
        var targetId = arguments[0];
        setTimeout(function () {
          var el = targetId ? document.getElementById(targetId) : null;
          if (el) enhanceMapBox(el);
          else scanAllPinMaps();
        }, 60);
        return res;
      };
    }

    document.addEventListener('DOMContentLoaded', scanAllPinMaps);
    setTimeout(scanAllPinMaps, 400);
    setInterval(scanAllPinMaps, 2500);
  } catch (err) {
    // Never crash core app
  }
})();
