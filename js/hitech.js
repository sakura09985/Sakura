'use strict';
/* Sakura Dry Cleaners — Hitech BillSoft Excel Sync Module (./js/hitech.js v21) */
/* =========================================================
   HITECH BILLSOFT EXCEL (.XLSX / .CSV / PASTE) IMPORT & EXPORT
   1. Built-in Zero-CDN .xlsx Parser (works offline & in Android APK!) + SheetJS fallback
   2. Ignores Discounts & Duplicate Print Names
   3. Same Item + Different Rates ((H)/(M)/(L), Heavy/Light, Big/Mid/Small) -> Hyphen Range (min - max)
   4. Same Group + Same Rate -> Slash Merge (" / ")
   ========================================================= */
var hitechImportPreview = null;
var __xlsxLoadQueue = [];
var __xlsxLoadingNow = false;

function ensureXlsxLibLoaded(onReady) {
  if (typeof window.XLSX !== 'undefined') { if (onReady) onReady(true); return; }
  if (onReady) __xlsxLoadQueue.push(onReady);
  if (__xlsxLoadingNow) return;
  __xlsxLoadingNow = true;
  var cdns = [
    'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
    'https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js'
  ];
  function finish(ok) {
    __xlsxLoadingNow = false;
    var q = __xlsxLoadQueue.slice();
    __xlsxLoadQueue = [];
    for (var i = 0; i < q.length; i++) { try { q[i](ok); } catch (e) {} }
  }
  function tryIdx(idx) {
    if (typeof window.XLSX !== 'undefined') { finish(true); return; }
    if (idx >= cdns.length) { finish(false); return; }
    var sc = document.createElement('script');
    sc.src = cdns[idx];
    sc.onload = function () { if (typeof window.XLSX !== 'undefined') finish(true); else tryIdx(idx + 1); };
    sc.onerror = function () { tryIdx(idx + 1); };
    document.head.appendChild(sc);
  }
  tryIdx(0);
}

function inflateRawBytesBuiltin(compressedBytes) {
  return new Promise(function (resolve, reject) {
    if (typeof DecompressionStream === 'undefined') { reject(new Error('No DecompressionStream')); return; }
    try {
      var ds = new DecompressionStream('deflate-raw');
      var stream = new Blob([compressedBytes]).stream().pipeThrough(ds);
      new Response(stream).arrayBuffer().then(function (ab) { resolve(new Uint8Array(ab)); }).catch(reject);
    } catch (err) { reject(err); }
  });
}

function readZipEntriesForXlsx(u8) {
  var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  var eocd = -1;
  for (var p = u8.length - 22; p >= Math.max(0, u8.length - 65560); p--) {
    if (dv.getUint32(p, true) === 0x06054b50) { eocd = p; break; }
  }
  if (eocd === -1) return null;
  var cdOffset = dv.getUint32(eocd + 16, true);
  var totalEntries = dv.getUint16(eocd + 10, true);
  var td = new TextDecoder('utf-8');
  var entries = {};
  var pos = cdOffset;
  for (var i = 0; i < totalEntries && pos + 46 <= u8.length; i++) {
    if (dv.getUint32(pos, true) !== 0x02014b50) break;
    var method = dv.getUint16(pos + 10, true);
    var compSize = dv.getUint32(pos + 20, true);
    var nameLen = dv.getUint16(pos + 28, true);
    var extraLen = dv.getUint16(pos + 30, true);
    var commLen = dv.getUint16(pos + 32, true);
    var localOff = dv.getUint32(pos + 42, true);
    var name = td.decode(u8.subarray(pos + 46, pos + 46 + nameLen));
    entries[name] = { method: method, compSize: compSize, localOff: localOff };
    pos += 46 + nameLen + extraLen + commLen;
  }
  return entries;
}

function extractZipTextEntry(u8, entry) {
  if (!entry) return Promise.resolve('');
  var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  var off = entry.localOff;
  if (off + 30 > u8.length || dv.getUint32(off, true) !== 0x04034b50) return Promise.resolve('');
  var fnLen = dv.getUint16(off + 26, true);
  var exLen = dv.getUint16(off + 28, true);
  var dataStart = off + 30 + fnLen + exLen;
  var slice = u8.subarray(dataStart, dataStart + entry.compSize);
  var td = new TextDecoder('utf-8');
  if (entry.method === 0) return Promise.resolve(td.decode(slice).replace(/^\uFEFF/, ''));
  if (entry.method === 8) return inflateRawBytesBuiltin(slice).then(function (out) { return td.decode(out).replace(/^\uFEFF/, ''); });
  return Promise.reject(new Error('Unsupported zip method ' + entry.method));
}

function colRefToZeroIdx(ref) {
  var letters = String(ref || '').replace(/[^A-Za-z]/g, '').toUpperCase();
  var idx = 0;
  for (var i = 0; i < letters.length; i++) idx = idx * 26 + (letters.charCodeAt(i) - 64);
  return idx > 0 ? idx - 1 : -1;
}

function parseXlsxArrayBufferBuiltin(arrayBuffer) {
  var u8 = new Uint8Array(arrayBuffer);
  var entries = readZipEntriesForXlsx(u8);
  if (!entries) return Promise.reject(new Error('Not a valid .xlsx zip'));
  var sheetKey = entries['xl/worksheets/sheet1.xml']
    ? 'xl/worksheets/sheet1.xml'
    : Object.keys(entries).find(function (k) { return /^xl\/worksheets\/sheet\d+\.xml$/i.test(k); });
  if (!sheetKey) return Promise.reject(new Error('No worksheet XML found'));

  var ssPromise = entries['xl/sharedStrings.xml'] ? extractZipTextEntry(u8, entries['xl/sharedStrings.xml']) : Promise.resolve('');
  return Promise.all([ssPromise, extractZipTextEntry(u8, entries[sheetKey])]).then(function (parts) {
    var parser = new DOMParser();
    var shared = [];
    if (parts[0]) {
      var ssDoc = parser.parseFromString(parts[0], 'application/xml');
      var sis = ssDoc.getElementsByTagName('si');
      for (var i = 0; i < sis.length; i++) {
        var ts = sis[i].getElementsByTagName('t');
        var buf = '';
        for (var j = 0; j < ts.length; j++) buf += (ts[j].textContent || '');
        shared.push(buf);
      }
    }
    var shDoc = parser.parseFromString(parts[1], 'application/xml');
    var rowEls = shDoc.getElementsByTagName('row');
    var outRows = [];
    for (var r = 0; r < rowEls.length; r++) {
      var cEls = rowEls[r].getElementsByTagName('c');
      var cellMap = {};
      var maxC = -1;
      for (var c = 0; c < cEls.length; c++) {
        var cel = cEls[c];
        var ref = cel.getAttribute('r') || '';
        var cIdx = ref ? colRefToZeroIdx(ref) : (maxC + 1);
        if (cIdx < 0) cIdx = maxC + 1;
        if (cIdx > maxC) maxC = cIdx;
        var cType = cel.getAttribute('t') || '';
        var val = '';
        if (cType === 'inlineStr') {
          var its = cel.getElementsByTagName('t');
          for (var itI = 0; itI < its.length; itI++) val += (its[itI].textContent || '');
        } else {
          var vEls = cel.getElementsByTagName('v');
          if (vEls.length > 0 && vEls[0].textContent != null) {
            if (cType === 's') {
              var sIdx = parseInt(vEls[0].textContent, 10);
              val = (sIdx >= 0 && sIdx < shared.length) ? shared[sIdx] : '';
            } else {
              val = vEls[0].textContent;
            }
          }
        }
        cellMap[cIdx] = val;
      }
      if (maxC >= 0) {
        var arr = [];
        for (var k = 0; k <= maxC; k++) arr.push(cellMap[k] != null ? cellMap[k] : '');
        outRows.push(arr);
      }
    }
    return outRows;
  });
}

function parseDelimitedSheetText(rawText) {
  var text = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!text) return [];
  var firstChunk = text.slice(0, 600);
  var tabCount = (firstChunk.match(/\t/g) || []).length;
  var commaCount = (firstChunk.match(/,/g) || []).length;
  var delim = tabCount >= 2 ? '\t' : (commaCount >= 2 ? ',' : '\t');
  var rows = [], row = [], cell = '', inQuotes = false;
  for (var i = 0; i < text.length; i++) {
    var ch = text[i], nxt = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && nxt === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else {
      if (ch === '"' && cell === '') inQuotes = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
  }
  row.push(cell);
  if (row.some(function (v) { return String(v || '').trim() !== ''; })) rows.push(row);
  return rows;
}

function normSheetHeader(h) {
  return String(h || '').toLowerCase().replace(/\s+/g, ' ').replace(/\*/g, '').trim();
}

function detectHitechService(rawName, groupName) {
  var txt = (String(rawName || '') + ' ' + String(groupName || '')).toLowerCase();
  if (txt.indexOf('steam iron') !== -1 || txt.indexOf('steam-iron') !== -1) return 'Steam Iron';
  if (txt.indexOf('charak') !== -1) return 'Charak';
  if (txt.indexOf('laundry') !== -1) return 'Laundry';
  if (txt.indexOf('shoe') !== -1 || txt.indexOf('footwear') !== -1) return 'Footwear';
  if (txt.indexOf('upholstery') !== -1 || txt.indexOf('sofa') !== -1 || txt.indexOf('mattress') !== -1 || txt.indexOf('carpet') !== -1 || txt.indexOf('headboard') !== -1) return 'Upholstery';
  if (/\biron\b/.test(txt)) return 'Steam Iron';
  return 'Dry Clean';
}

function normalizeSlashesOutsideParens(str) {
  var parts = String(str || '').split(/(\([^)]*\))/g);
  for (var i = 0; i < parts.length; i++) {
    if (!(parts[i].charAt(0) === '(' && parts[i].charAt(parts[i].length - 1) === ')')) {
      parts[i] = parts[i].replace(/\s*\/\s*/g, ' / ');
    }
  }
  return parts.join('').replace(/\s{2,}/g, ' ').trim();
}

function cleanHitechBaseItemName(rawName, groupName, service, doClean) {
  var s = String(rawName || '').replace(/\s+/g, ' ').trim();
  if (!doClean) return s;
  if (/\s*[-–—]\s*shoe\s*clean$/i.test(s)) {
    return s.replace(/\s*[-–—]\s*shoe\s*clean$/i, ' Shoe Cleaning').trim();
  }
  s = s.replace(/\s*[\(\[]\s*(H|M|L|Heavy|Medium|Med|Mid|Light|Small|Big)\s*[\)\]]\s*$/i, '').trim();
  var grpL = String(groupName || '').toLowerCase();
  var keepSteamTag = (service === 'Steam Iron' && grpL.indexOf('steam') === -1 && grpL.indexOf('iron') === -1);
  if (keepSteamTag) s = s.replace(/\s*[-–—]\s*steam\s*iron\b/ig, '').trim();
  else s = s.replace(/\s*[-–—]\s*(dry\s*clean|dryclean|steam\s*iron|laundry|charak|iron)\b/ig, '').trim();
  s = s.replace(/\s*[\(\[]\s*(H|M|L|Heavy|Medium|Med|Mid|Light|Small|Big)\s*[\)\]]\s*$/i, '').trim();
  var wordVar = s.match(/^(.{3,}?)\s+(Heavy|Light|Big|Mid|Medium|Small)$/i);
  if (wordVar) s = wordVar[1].trim();
  s = normalizeSlashesOutsideParens(s);
  if (keepSteamTag) s = s + ' – Steam Iron';
  return s.length >= 2 ? s : String(rawName || '').trim();
}

function parseNumericPrice(val) {
  if (val == null || val === '') return 0;
  var n = Number(String(val).replace(/[^0-9.]/g, ''));
  return (!isNaN(n) && n > 0) ? Math.round(n * 100) / 100 : 0;
}

function convertHitechRowsToCatalog(rows, opts) {
  opts = opts || {};
  var doClean = opts.cleanSuffix !== false;
  if (!Array.isArray(rows) || rows.length < 2) {
    return { error: 'Sheet must contain a header row and at least 1 item row.' };
  }
  var hdrIdx = -1;
  var colMap = { group: -1, name: -1, printName: -1, price: -1, discount: -1, mrp: -1, unit: -1, desc: -1, notForSale: -1 };
  for (var r = 0; r < Math.min(6, rows.length); r++) {
    var row = rows[r] || [];
    var tmp = { group: -1, name: -1, printName: -1, price: -1, discount: -1, mrp: -1, unit: -1, desc: -1, notForSale: -1 };
    for (var c = 0; c < row.length; c++) {
      var h = normSheetHeader(row[c]);
      if (!h) continue;
      if (tmp.group === -1 && (h.indexOf('group') === 0 || h.indexOf('category') === 0)) tmp.group = c;
      else if (tmp.name === -1 && (h.indexOf('product name') === 0 || h.indexOf('item name') === 0 || h === 'name')) tmp.name = c;
      else if (tmp.printName === -1 && h.indexOf('print name') === 0) tmp.printName = c;
      else if (tmp.price === -1 && ((h.indexOf('sale price') === 0 && h.indexOf('sale price 2') === -1 && h.indexOf('sale price 3') === -1) || h === 'price' || h === 'rate')) tmp.price = c;
      else if (tmp.discount === -1 && (h.indexOf('sale discount') === 0 || h.indexOf('discount') === 0 || h === 'disc' || h === 'disc %')) tmp.discount = c;
      else if (tmp.mrp === -1 && (h.indexOf('m.r.p') === 0 || h === 'mrp')) tmp.mrp = c;
      else if (tmp.unit === -1 && h.indexOf('unit') === 0) tmp.unit = c;
      else if (tmp.desc === -1 && h.indexOf('description') === 0 && h.indexOf('print') === -1) tmp.desc = c;
      else if (tmp.notForSale === -1 && h.indexOf('not for sale') === 0) tmp.notForSale = c;
    }
    if ((tmp.name !== -1 || tmp.printName !== -1) && tmp.price !== -1) {
      hdrIdx = r;
      colMap = tmp;
      break;
    }
  }
  if (hdrIdx === -1) {
    var firstRow = rows[0] || [];
    if (firstRow.length >= 3) {
      hdrIdx = (parseNumericPrice(firstRow[2]) > 0) ? -1 : 0;
      colMap = { group: 0, name: 1, printName: -1, price: 2, discount: firstRow.length >= 4 ? 3 : -1, mrp: -1, unit: -1, desc: -1, notForSale: -1 };
    } else {
      return { error: 'Hitech BillSoft columns (Group, Product Name, Sale Price) were not detected. Please upload the full sheet with headers.' };
    }
  }

  var groupsOrder = [], groupsByKey = {}, rawRowCount = 0, skipped = 0;
  for (var i = hdrIdx + 1; i < rows.length; i++) {
    var cur = rows[i];
    if (!cur || !cur.length) continue;
    var rawGrp = colMap.group !== -1 ? String(cur[colMap.group] || '').trim() : 'General';
    if (!rawGrp) rawGrp = 'General';
    var rawName = colMap.name !== -1 ? String(cur[colMap.name] || '').trim() : '';
    if (!rawName && colMap.printName !== -1) rawName = String(cur[colMap.printName] || '').trim();
    var saleP = colMap.price !== -1 ? parseNumericPrice(cur[colMap.price]) : 0;
    if (!rawName || saleP <= 0) { if (rawName || saleP > 0) skipped++; continue; }

    rawRowCount++;
    var srv = detectHitechService(rawName, rawGrp);
    var baseName = cleanHitechBaseItemName(rawName, rawGrp, srv, doClean);
    var discPct = colMap.discount !== -1 ? parseNumericPrice(cur[colMap.discount]) : 0;
    if (!(discPct > 0 && discPct < 100)) discPct = 0;
    if (!discPct && colMap.mrp !== -1) {
      var mrpVal = parseNumericPrice(cur[colMap.mrp]);
      if (mrpVal > saleP) {
        discPct = Math.round(((mrpVal - saleP) / mrpVal) * 100);
        saleP = mrpVal;
      }
    }
    var unitRaw = colMap.unit !== -1 ? String(cur[colMap.unit] || '').trim() : '';
    var descVal = colMap.desc !== -1 ? String(cur[colMap.desc] || '').trim() : '';
    var unitLbl = '';
    if (unitRaw && !/^(nos|no|pcs|pc|piece|pieces|unit|na|-)$/i.test(unitRaw)) unitLbl = '/ ' + unitRaw.toLowerCase();
    else if (/per\/?sq\.?\s*ft/i.test(descVal) || (baseName.toLowerCase().indexOf('carpet') !== -1 && saleP <= 100)) {
      unitLbl = '/ sq. ft.';
      if (/^per\/?sq\.?\s*ft\.?$/i.test(descVal)) descVal = '';
    }
    var nfsVal = colMap.notForSale !== -1 ? String(cur[colMap.notForSale] || '').trim().toUpperCase() : 'N';
    var isVis = nfsVal.indexOf('Y') !== 0;

    var gKey = rawGrp.toLowerCase();
    if (!groupsByKey[gKey]) {
      var slug = gKey.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || ('grp_' + groupsOrder.length);
      groupsByKey[gKey] = { id: 'cat_' + slug, name: rawGrp, visible: true, byBase: {}, baseOrder: [] };
      groupsOrder.push(groupsByKey[gKey]);
    }
    var bKey = baseName.toLowerCase() + '||' + srv + '||' + unitLbl + '||' + (isVis ? '1' : '0');
    var grpBucket = groupsByKey[gKey];
    if (!grpBucket.byBase[bKey]) {
      grpBucket.byBase[bKey] = { name: baseName, billSoftName: rawName, prices: [saleP], discounts: [discPct], service: srv, unitLabel: unitLbl, customNote: descVal, visible: isVis };
      grpBucket.baseOrder.push(bKey);
    } else {
      var exist = grpBucket.byBase[bKey];
      if (exist.prices.indexOf(saleP) === -1) exist.prices.push(saleP);
      if (exist.discounts.indexOf(discPct) === -1) exist.discounts.push(discPct);
      if (descVal && !exist.customNote) exist.customNote = descVal;
    }
  }
  if (!rawRowCount) return { error: 'No valid items with a price greater than ₹0 were found.' };

  var finalCatalog = [], totalItems = 0, discountedCount = 0, stamp = Date.now();
  for (var gi = 0; gi < groupsOrder.length; gi++) {
    var gObj = groupsOrder[gi];
    var intermediate = [];
    for (var bi = 0; bi < gObj.baseOrder.length; bi++) {
      var ent = gObj.byBase[gObj.baseOrder[bi]];
      var mn = Math.min.apply(null, ent.prices);
      var mx = Math.max.apply(null, ent.prices);
      var dVal = (ent.discounts && ent.discounts.length) ? Math.max.apply(null, ent.discounts) : 0;
      intermediate.push({ name: ent.name, billSoftName: ent.billSoftName, minPrice: mn, maxPrice: mx > mn ? mx : null, discountPct: dVal, service: ent.service, unitLabel: ent.unitLabel, customNote: ent.customNote, visible: ent.visible });
    }
    var mergedItems = [], fixedPriceMap = {};
    for (var mi = 0; mi < intermediate.length; mi++) {
      var it = intermediate[mi];
      if (it.maxPrice != null) {
        mergedItems.push(it);
      } else {
        var pKey = it.minPrice + '||' + (it.discountPct || 0) + '||' + it.service + '||' + (it.unitLabel || '') + '||' + (it.visible ? '1' : '0');
        if (!fixedPriceMap[pKey]) {
          fixedPriceMap[pKey] = it;
          mergedItems.push(it);
        } else {
          var target = fixedPriceMap[pKey];
          var existingNorm = target.name.split(/\s+\/\s+/).map(function (p) { return p.trim().toLowerCase(); });
          var newParts = it.name.split(/\s+\/\s+/);
          for (var np = 0; np < newParts.length; np++) {
            var partTxt = newParts[np].trim();
            if (partTxt && existingNorm.indexOf(partTxt.toLowerCase()) === -1) {
              target.name += ' / ' + partTxt;
              existingNorm.push(partTxt.toLowerCase());
            }
          }
          if (it.customNote && !target.customNote) target.customNote = it.customNote;
        }
      }
    }
    mergedItems.sort(function (a, b) {
      if (a.minPrice !== b.minPrice) return a.minPrice - b.minPrice;
      return (a.maxPrice || 0) - (b.maxPrice || 0);
    });
    var readyItems = [];
    for (var ri = 0; ri < mergedItems.length; ri++) {
      totalItems++;
      var mIt = mergedItems[ri];
      var outItem = { id: 'itm_ht_' + stamp + '_' + totalItems, name: mIt.name, billSoftName: mIt.billSoftName, minPrice: mIt.minPrice, maxPrice: mIt.maxPrice, discountPct: mIt.discountPct || 0, service: mIt.service, visible: mIt.visible };
      if (outItem.discountPct > 0) discountedCount++;
      if (mIt.unitLabel) outItem.unitLabel = mIt.unitLabel;
      if (mIt.customNote) outItem.customNote = mIt.customNote;
      readyItems.push(outItem);
    }
    finalCatalog.push({ id: gObj.id, name: gObj.name, visible: true, items: readyItems });
  }
  return { catalog: finalCatalog, groupCount: finalCatalog.length, itemCount: totalItems, discountedCount: discountedCount, rawRowCount: rawRowCount, skipped: skipped, cleanSuffix: doClean };
}

function processHitechExcelBuffer(fileName, arrayBuffer, doClean) {
  var fName = String(fileName || '').toLowerCase();
  if (fName.slice(-4) === '.csv' || fName.slice(-4) === '.tsv') {
    try {
      var txt = new TextDecoder('utf-8').decode(new Uint8Array(arrayBuffer));
      var rows = parseDelimitedSheetText(txt);
      var res = convertHitechRowsToCatalog(rows, { cleanSuffix: doClean });
      if (res.error) { showToast(res.error); return; }
      hitechImportPreview = res;
      renderAdminPortal();
      showToast('Preview ready: ' + res.groupCount + ' groups, ' + res.itemCount + ' items!');
    } catch (e) { showToast('Could not read CSV file.'); }
    return;
  }
  showToast('Reading Excel file...');
  parseXlsxArrayBufferBuiltin(arrayBuffer)
    .then(function (rows) {
      var res = convertHitechRowsToCatalog(rows, { cleanSuffix: doClean });
      if (res.error) { showToast(res.error); return; }
      hitechImportPreview = res;
      renderAdminPortal();
      showToast('Preview ready: ' + res.groupCount + ' groups, ' + res.itemCount + ' items!');
    })
    .catch(function () {
      ensureXlsxLibLoaded(function (ok) {
        if (!ok || typeof window.XLSX === 'undefined') {
          showToast('Could not read Excel file offline. Save as .xlsx/.csv or use Copy-Paste below.');
          return;
        }
        try {
          var wb = window.XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });
          var sheetName = wb.SheetNames.indexOf('Item Import') !== -1 ? 'Item Import' : wb.SheetNames[0];
          var rows2 = window.XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
          var res2 = convertHitechRowsToCatalog(rows2, { cleanSuffix: doClean });
          if (res2.error) { showToast(res2.error); return; }
          hitechImportPreview = res2;
          renderAdminPortal();
          showToast('Preview ready: ' + res2.groupCount + ' groups, ' + res2.itemCount + ' items!');
        } catch (err) { showToast('Could not read Excel file. Try Copy-Paste from Excel.'); }
      });
    });
}

window.__sakuraOnNativeExcelPicked = function (fileName, base64Data, errMsg) {
  try {
    if (errMsg) { showToast(errMsg); return; }
    if (!base64Data) { showToast('No file selected.'); return; }
    var bin = atob(base64Data);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var cleanCb = document.getElementById('hitech-clean-names-cb');
    var doClean = cleanCb ? !!cleanCb.checked : true;
    processHitechExcelBuffer(fileName || 'Product_Master_Data.xlsx', bytes.buffer, doClean);
  } catch (e) { showToast('Could not process selected Excel file.'); }
};

function mergeImportedCatalog(existingCatalog, importedCatalog) {
  var out = JSON.parse(JSON.stringify(existingCatalog || []));
  var catByKey = {};
  for (var i = 0; i < out.length; i++) {
    catByKey[String(out[i].name || '').trim().toLowerCase()] = out[i];
  }
  var updated = 0, added = 0;
  for (var j = 0; j < importedCatalog.length; j++) {
    var impCat = importedCatalog[j];
    var gKey = String(impCat.name || '').trim().toLowerCase();
    var targetCat = catByKey[gKey];
    if (!targetCat) {
      targetCat = { id: impCat.id, name: impCat.name, visible: true, items: [] };
      out.push(targetCat);
      catByKey[gKey] = targetCat;
    }
    var itemByName = {};
    for (var k = 0; k < targetCat.items.length; k++) {
      var ek = String(targetCat.items[k].billSoftName || targetCat.items[k].name || '').trim().toLowerCase();
      itemByName[ek] = targetCat.items[k];
      itemByName[String(targetCat.items[k].name || '').trim().toLowerCase()] = targetCat.items[k];
    }
    for (var m = 0; m < impCat.items.length; m++) {
      var impIt = impCat.items[m];
      var match = itemByName[String(impIt.billSoftName || '').trim().toLowerCase()] || itemByName[String(impIt.name || '').trim().toLowerCase()];
      if (match) {
        match.minPrice = impIt.minPrice;
        match.maxPrice = impIt.maxPrice;
        match.discountPct = Number(impIt.discountPct || 0);
        match.service = impIt.service;
        match.visible = impIt.visible;
        if (impIt.unitLabel) match.unitLabel = impIt.unitLabel;
        if (impIt.customNote) match.customNote = impIt.customNote;
        if (impIt.billSoftName) match.billSoftName = impIt.billSoftName;
        updated++;
      } else {
        targetCat.items.push(impIt);
        added++;
      }
    }
  }
  return { catalog: out, updated: updated, added: added };
}

function exportCatalogToHitechBillSoft() {
  var headers = [
    'Type* \n(Product / Service)',
    'Group*\n(Max. 50 Chars)',
    'Brand*\n(Max. 50 Chars)',
    'Item Code\n(Max. 50 Chars)',
    'Product Name*\n(Max. 50 Chars)',
    'Print Name\n(Max. 50 Chars)',
    'Unit\n(Max. 10 Chars)',
    'Opening Stock\n(Max. 5 Chars)\n(Numeric)',
    'Opening Stock Value\n(Max. 10 Chars)\n(Numeric)',
    'Purchase Price*\n(Max. 10 Chars)\n(Numeric)',
    'Sale Price*\n(Max. 10 Chars)\n(Numeric)',
    'Min. Sale Price\n(Max. 10 Chars)\n(Numeric)',
    'M.R.P.\n(Max. 10 Chars)\n(Numeric)',
    'HSN/SAC\n(Max. 8 Chars)\n(Numeric)',
    'GST Rate (%)*\n(Max. 5 Chars)\n(Numeric)',
    'Sale Discount (%)\n(Max. 5 Chars)\n(Numeric)',
    'Reorder Level\n(Max. 5 Chars)\n(Numeric)',
    'Description\n(Max. 250 Chars)',
    'Print Description\n(Y/N)',
    'One Click Sale\n(Y/N)',
    'Enable Tracking \n(Y/N)',
    'Print Serial \n(Y/N)',
    'Not For Sale \n(Y/N)',
    'Product Type\n(General/Apparel\n/Footwear)',
    'Cess Rate\n (Max. 5 Chars)\n(Numeric)',
    'Print Expiry Date \n(Y/N)',
    'Sale Price 2\n(Max. 10 Chars)\n(Numeric)',
    'Sale Price 3\n(Max. 10 Chars)\n(Numeric)',
    'Serial No / Barcode\n(Max. 20 Chars)\n'
  ];

  var aoa = [headers];
  for (var c = 0; c < state.catalog.length; c++) {
    var cat = state.catalog[c];
    if (!cat || !Array.isArray(cat.items)) continue;
    for (var i = 0; i < cat.items.length; i++) {
      var it = cat.items[i];
      if (!it) continue;
      var pName = it.billSoftName || (it.service ? (it.name + ' - ' + it.service) : it.name);
      var saleP = (it.maxPrice != null && Number(it.maxPrice) > Number(it.minPrice)) ? Number(it.maxPrice) : Number(it.minPrice || 0);
      var minP = (it.maxPrice != null && Number(it.maxPrice) > Number(it.minPrice)) ? Number(it.minPrice || 0) : '';
      aoa.push([
        'Service',
        cat.name,
        '',
        '',
        pName,
        pName,
        'NOS',
        '',
        '',
        '',
        saleP,
        minP,
        '',
        '',
        0,
        (it.discountPct || it.billSoftDiscountPct || ''),
        '',
        it.customNote || '',
        'N',
        'N',
        'N',
        'N',
        it.visible === false ? 'Y' : 'N',
        'General',
        0,
        'N',
        '',
        '',
        ''
      ]);
    }
  }

  var dateTag = new Date().toISOString().slice(0, 10);
  showToast('Preparing Hitech BillSoft Excel...');
  ensureXlsxLibLoaded(function (ok) {
    if (ok && typeof window.XLSX !== 'undefined') {
      try {
        var wb = window.XLSX.utils.book_new();
        var ws = window.XLSX.utils.aoa_to_sheet(aoa);
        window.XLSX.utils.book_append_sheet(wb, ws, 'Item Import');
        window.XLSX.writeFile(wb, 'Sakura-Hitech-BillSoft-' + dateTag + '.xlsx');
        showToast('Hitech BillSoft Excel (.xlsx) downloaded!');
        return;
      } catch (err) {}
    }
    // Offline fallback: clean CSV download
    var csvLines = aoa.map(function (r) {
      return r.map(function (cell) {
        var s = String(cell == null ? '' : cell);
        return (s.indexOf(',') !== -1 || s.indexOf('"') !== -1 || s.indexOf('\n') !== -1)
          ? ('"' + s.replace(/"/g, '""') + '"')
          : s;
      }).join(',');
    }).join('\r\n');
    var blob = new Blob([csvLines], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'Sakura-Hitech-BillSoft-' + dateTag + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 2000);
    showToast('Hitech BillSoft CSV downloaded!');
  });
}

function downloadCatalogDataJsFile() {
  var verTag = 'custom-' + new Date().toISOString().slice(0, 10);
  var jsText = "'use strict';\n" +
    "/* Sakura Dry Cleaners — Standalone Catalog & Discounts (./js/catalog-data.js) */\n" +
    "window.SAKURA_DEFAULT_CATALOG_VER = '" + verTag + "';\n" +
    "window.SAKURA_DEFAULT_CATALOG = " + JSON.stringify(state.catalog || [], null, 2) + ";\n";
  try {
    var blob = new Blob([jsText], { type: 'application/javascript;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'catalog-data.js';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 2000);
    showToast('catalog-data.js downloaded! Upload it to GitHub js/ folder to set permanent default rates.');
  } catch (err) {
    showToast('Could not download catalog-data.js.');
  }
}

function buildHitechImportExportCardHtml() {
  var isDirty = typeof getLocalCatalogDirtyVer === 'function' && !!getLocalCatalogDirtyVer();
  var syncBannerHtml = '';
  if (isDirty) {
    syncBannerHtml =
      '<div style="margin-bottom:9px;padding:9px 10px;border-radius:10px;background:#FEF3C7;border:1.5px solid #F59E0B;font-size:11.5px;color:#92400E;">' +
        '<div style="font-weight:900;margin-bottom:3px;">⚠️ Saved on THIS phone only — Firebase Cloud sync pending!</div>' +
        '<div>' + esc((typeof getLastCatalogCloudError === 'function' && getLastCatalogCloudError()) || 'Check Internet connection or Firebase Console Rules.') + '</div>' +
        '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">' +
          '<button type="button" id="hitech-retry-cloud-push-btn" class="btn btn-royal btn-sm" style="padding:5px 10px;font-size:11px;">☁️ Retry Cloud Push</button>' +
          '<button type="button" id="hitech-export-catalog-js-btn-warn" class="btn btn-outline btn-sm" style="padding:5px 10px;font-size:11px;">⬇️ Download catalog-data.js</button>' +
        '</div>' +
      '</div>';
  }
  var previewHtml = '';
  if (hitechImportPreview && hitechImportPreview.catalog) {
    var pv = hitechImportPreview;
    var chipsHtml = pv.catalog.map(function (g) {
      return '<span class="royal-badge" style="font-size:10.5px;">' + esc(g.name) + ' (' + g.items.length + ')</span>';
    }).join('');
    previewHtml =
      '<div style="margin-top:10px;padding:10px;background:var(--pearl);border:1.5px solid var(--green);border-radius:10px;">' +
        '<div style="font-size:13px;font-weight:900;color:var(--green);margin-bottom:4px;">✅ Ready to Upload: ' + pv.groupCount + ' Groups • ' + pv.itemCount + ' Items' + (pv.discountedCount ? (' • ' + pv.discountedCount + ' Discounted') : '') + (pv.skipped ? (' (' + pv.skipped + ' skipped)') : '') + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px;">' + chipsHtml + '</div>' +
        '<div style="margin-bottom:8px;">' +
          '<label class="form-label" style="font-size:11.5px;margin-bottom:4px;">Import Mode</label>' +
          '<select id="hitech-import-mode" class="form-select" style="padding:7px 9px;font-size:12px;">' +
            '<option value="replace">Replace Full Rate List (Exact Hitech BillSoft Sheet)</option>' +
            '<option value="merge">Merge / Update Matching Prices &amp; Discounts Only</option>' +
          '</select>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:2fr 1fr;gap:6px;">' +
          '<button type="button" id="hitech-confirm-upload-btn" class="btn btn-royal btn-sm">☁️ Confirm &amp; Upload to Firebase</button>' +
          '<button type="button" id="hitech-cancel-preview-btn" class="btn btn-subtle btn-sm">✕ Cancel</button>' +
        '</div>' +
      '</div>';
  }

  return (
    '<div class="card card-royal" style="margin-bottom:14px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">' +
        '<div style="font-size:15px;font-weight:900;">📊 Hitech BillSoft Excel Sync</div>' +
        '<span class="royal-badge">' + (isDirty ? '⚠️ Local Only' : '✅ Cloud + JS Ready') + '</span>' +
      '</div>' +
      '<div style="font-size:12px;color:var(--muted);margin-bottom:10px;">Upload Hitech BillSoft <strong>.xlsx / .csv</strong> with prices &amp; <strong>Sale Discount (%)</strong> — syncs to Firebase &amp; locks against reverting on refresh.</div>' +
      syncBannerHtml +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">' +
        '<button type="button" id="hitech-upload-trigger-btn" class="btn btn-royal btn-sm" style="margin:0;text-align:center;">⬆️ Upload .xlsx / .csv</button>' +
        '<input type="file" id="hitech-excel-file-input" accept=".xlsx,.xls,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv" style="display:none;" />' +
        '<button type="button" id="hitech-export-excel-btn" class="btn btn-outline btn-sm">⬇️ Export BillSoft .xlsx</button>' +
      '</div>' +
      '<button type="button" id="hitech-export-catalog-js-btn" class="btn btn-subtle btn-block btn-sm" style="margin-bottom:8px;font-size:11.5px;">⬇️ Download catalog-data.js (for GitHub Permanent Default)</button>' +
      '<label style="display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:700;color:var(--text-secondary);margin-bottom:8px;cursor:pointer;">' +
        '<input type="checkbox" id="hitech-clean-names-cb" checked style="width:16px;height:16px;accent-color:var(--royal);" />' +
        '<span>Clean &quot;- Dry Clean / - Steam Iron&quot; suffix from display names (cleaner customer menu)</span>' +
      '</label>' +
      '<details style="border:1px dashed var(--royal-border);border-radius:10px;padding:8px 10px;background:var(--pearl);">' +
        '<summary style="font-size:12px;font-weight:800;color:var(--royal-deep);cursor:pointer;">📋 Or Copy-Paste Directly From Excel (Tap to Open)</summary>' +
        '<textarea id="hitech-paste-box" class="form-textarea" rows="4" style="margin-top:8px;font-size:11.5px;padding:8px;" placeholder="Copy rows from Excel (Ctrl+A, Ctrl+C) and paste them here..."></textarea>' +
        '<button type="button" id="hitech-parse-paste-btn" class="btn btn-primary btn-block btn-sm" style="margin-top:6px;">🔍 Preview Pasted Sheet</button>' +
      '</details>' +
      previewHtml +
    '</div>'
  );
}
window.__SAKURA_HITECH_LOADED = true;
