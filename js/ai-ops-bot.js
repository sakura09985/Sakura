'use strict';
/* =====================================================================
   Sakura Dry Cleaners — Isolated Admin AI Ops Manager & Bug Catcher
   File: ./js/ai-ops-bot.js (100% Decoupled from Customer chatbot.js)
   - Zero-Crash Architecture: full try/catch isolation; core app never
     depends on this file even if removed or offline.
   - Silent Global Bug/Crash Telemetry across ALL phones -> Firebase
   - Sub-Admin Intelligence Panel (Admin Portal ONLY): monitors Panipat
     live Rider GPS, SLA delays, Vendor issues, Unpaid Bills, Ratings &
     Complaints, and Live App Crashes — plus optional Gemini Worker AI.
   ===================================================================== */
(function SakuraAiOpsBotModule() {
  try {
    var DEFAULT_CFG = {
      botName: 'Sakura AI Ops Manager',
      city: 'Panipat, Haryana',
      thresholds: {
        pickupPendingAlertMins: 60,
        vendorReceiptAlertMins: 45,
        vendorExpressWarnHrs: 15,
        vendorExpressLateHrs: 18,
        customerExpressWarnHrs: 20,
        customerExpressLateHrs: 24,
        readyNotPickedMins: 90,
        unpaidBillAlertHrs: 6,
        lowRatingThreshold: 3
      },
      telemetry: {
        bugLogPath: 'orderPhotos/__sakura_bug_logs__',
        memoryPath: 'orderPhotos/__sakura_ai_memory__',
        maxBugLogs: 40,
        bugDedupeMins: 15
      },
      quickPrompts: [
        { label: '🚨 Live Issues & Delays', query: 'Aaj kya dikkat, late orders, ya issues hain?' },
        { label: '🐛 Phone Bugs & Crashes', query: 'Kisi phone mein koi live bug ya crash aaya hai?' },
        { label: '📊 Aaj Ka Hisaab', query: 'Aaj ka complete daily report aur Cash/UPI hisaab batao' },
        { label: '⭐ Complaints & Ratings', query: 'Customer complaints aur ratings report dikhao' },
        { label: '🛵 Panipat Rider & Vendors', query: 'Rider kahan hai aur vendors ki performance kaisi hai?' }
      ]
    };

    var opsCfg = DEFAULT_CFG;
    var cachedBugLogs = [];
    var cachedAiMemory = [];
    var localBugDedupe = {};
    var opsChatMessages = [];

    try {
      fetch('./js/ai-ops-config.json?v=23-30', { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (j && typeof j === 'object') {
            opsCfg = Object.assign({}, DEFAULT_CFG, j);
            opsCfg.thresholds = Object.assign({}, DEFAULT_CFG.thresholds, j.thresholds || {});
            opsCfg.telemetry = Object.assign({}, DEFAULT_CFG.telemetry, j.telemetry || {});
          }
        })
        .catch(function () {});
    } catch (e) {}

    function safeEsc(s) {
      if (typeof esc === 'function') return esc(s);
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    function getCurrentRoleTag() {
      try {
        if (typeof state !== 'undefined' && state.staffRole) {
          return state.staffRole + (state.staffMemberName ? (' (' + state.staffMemberName + ')') : '');
        }
        if (typeof state !== 'undefined' && state.activePhone) {
          return 'customer (' + String(state.activePhone).slice(-4) + ')';
        }
      } catch (e) {}
      return 'guest';
    }

    function reportLiveBugSilently(kind, msg, src, line) {
      try {
        var cleanMsg = String(msg || '').trim().slice(0, 220);
        if (!cleanMsg) return;
        if (/ResizeObserver|Script error\.?$/i.test(cleanMsg)) return;
        var sig = kind + '|' + cleanMsg + '|' + String(line || '');
        var now = Date.now();
        var dedupeMs = Number((opsCfg.telemetry && opsCfg.telemetry.bugDedupeMins) || 15) * 60000;
        if (localBugDedupe[sig] && (now - localBugDedupe[sig]) < dedupeMs) return;
        localBugDedupe[sig] = now;

        if (typeof sendDirectFirebase !== 'function' || typeof getFirebaseBaseUrl !== 'function' || !getFirebaseBaseUrl()) return;
        var path = (opsCfg.telemetry && opsCfg.telemetry.bugLogPath) || 'orderPhotos/__sakura_bug_logs__';
        var entry = {
          id: 'bug_' + now + '_' + Math.floor(Math.random() * 999),
          kind: String(kind || 'error'),
          message: cleanMsg,
          file: String(src || '').split('/').pop().split('?')[0].slice(0, 60),
          line: Number(line || 0),
          role: getCurrentRoleTag(),
          deviceId: (typeof getDeviceNotifId === 'function') ? String(getDeviceNotifId()).slice(0, 24) : '',
          ua: /iPhone|iPad/i.test(navigator.userAgent || '') ? 'iPhone/iOS' : (/Android/i.test(navigator.userAgent || '') ? 'Android' : 'Web'),
          at: new Date(now).toISOString()
        };

        sendDirectFirebase('GET', path, null, function (doc, ok) {
          var list = (ok && doc && Array.isArray(doc.logs)) ? doc.logs.slice() : [];
          list.unshift(entry);
          var cap = Number((opsCfg.telemetry && opsCfg.telemetry.maxBugLogs) || 40);
          list = list.slice(0, cap);
          sendDirectFirebase('PUT', path, { logs: list, updatedAt: entry.at });
        });
      } catch (e) {}
    }

    window.addEventListener('error', function (ev) {
      try {
        if (!ev) return;
        reportLiveBugSilently('JS_ERROR', ev.message || (ev.error && ev.error.message), ev.filename, ev.lineno);
      } catch (e) {}
    });

    window.addEventListener('unhandledrejection', function (ev) {
      try {
        var reason = ev && ev.reason;
        var msg = (reason && reason.message) ? reason.message : String(reason || '');
        if (msg && !/AbortError|Failed to fetch/i.test(msg)) {
          reportLiveBugSilently('PROMISE_ERR', msg, '', 0);
        }
      } catch (e) {}
    });

    function computeLiveOpsSnapshot() {
      var orders = (typeof state !== 'undefined' && Array.isArray(state.orders)) ? state.orders : [];
      var now = Date.now();
      var th = opsCfg.thresholds || DEFAULT_CFG.thresholds;
      var todayStr = new Date().toDateString();

      var issues = [];
      var complaints = [];
      var vendorStats = {};
      var todayOrders = 0;
      var todayDelivered = 0;
      var activeCount = 0;
      var expressActive = 0;
      var paidCash = 0, paidUpi = 0, unpaidAmt = 0, unpaidCount = 0;
      var ratingSum = 0, ratingCnt = 0;

      for (var i = 0; i < orders.length; i++) {
        var o = orders[i];
        if (!o) continue;
        var isToday = o.createdAt && new Date(o.createdAt).toDateString() === todayStr;
        if (isToday && o.status !== 'Cancelled') todayOrders++;
        if (o.status === 'Delivered' && o.deliveredAt && new Date(o.deliveredAt).toDateString() === todayStr) todayDelivered++;

        var amt = (o.finalBillAmount != null && Number(o.finalBillAmount) > 0)
          ? Number(o.finalBillAmount)
          : (typeof getOrderEstimatedAmount === 'function' ? Number(getOrderEstimatedAmount(o).min || 0) : 0);

        if (o.status !== 'Cancelled') {
          if (o.paymentStatus === 'Paid') {
            if (String(o.paymentMode || '').toLowerCase() === 'upi') paidUpi += amt;
            else paidCash += amt;
          } else if (o.finalBillAmount != null && Number(o.finalBillAmount) > 0) {
            unpaidAmt += amt;
            unpaidCount++;
            var billAgeHrs = o.billPhotoSentAt ? ((now - Date.parse(o.billPhotoSentAt)) / 3600000) : 0;
            if (billAgeHrs >= Number(th.unpaidBillAlertHrs || 6)) {
              issues.push({ level: 'warn', type: 'UNPAID', orderId: o.orderId, text: o.orderId + ' (' + (o.customerName || 'Customer') + '): ₹' + amt + ' bill unpaid for ' + billAgeHrs.toFixed(1) + 'h' });
            }
          }
        }

        if (o.customerFeedback && Number(o.customerFeedback.rating) > 0) {
          var rVal = Number(o.customerFeedback.rating);
          ratingSum += rVal;
          ratingCnt++;
          if (rVal <= Number(th.lowRatingThreshold || 3) || (o.customerFeedback.comment && String(o.customerFeedback.comment).trim())) {
            complaints.push({
              orderId: o.orderId,
              customer: o.customerName || 'Customer',
              rating: rVal,
              comment: String(o.customerFeedback.comment || '').trim(),
              tags: Array.isArray(o.customerFeedback.tags) ? o.customerFeedback.tags : [],
              at: o.customerFeedback.submittedAt || o.deliveredAt || ''
            });
          }
        }

        if (o.handoverConfirmed || o.vendorReceived) {
          var vName = (typeof getVendorDisplayName === 'function')
            ? getVendorDisplayName(o.assignedEmployeeId, o.assignedVendorName)
            : (o.assignedVendorName || o.assignedEmployeeId || 'Vendor');
          if (!vendorStats[vName]) vendorStats[vName] = { pending: 0, ready: 0, late: 0, issues: 0 };
          if (o.status === 'Delivered' || o.shopReturnConfirmed || o.vendorReadyAt) vendorStats[vName].ready++;
          else if (o.status !== 'Cancelled') vendorStats[vName].pending++;
          if (o.vendorIssueNote) vendorStats[vName].issues++;
        }

        if (o.status !== 'Delivered' && o.status !== 'Cancelled') {
          activeCount++;
          if (o.deliveryType === 'Express') expressActive++;

          var createdMs = Date.parse(o.createdAt || '') || 0;
          var ageMins = createdMs ? ((now - createdMs) / 60000) : 0;
          var ageHrs = ageMins / 60;

          if (o.status === 'Pickup Requested' && !o.riderAppointed && ageMins >= Number(th.pickupPendingAlertMins || 60)) {
            issues.push({ level: 'high', type: 'PICKUP_DELAY', orderId: o.orderId, text: o.orderId + ' (' + (o.customerName || '') + '): Pickup pending ' + Math.round(ageMins) + ' min (Rider not started!)' });
          }
          if (o.handoverConfirmed && !o.vendorReceived && o.handoverAt) {
            var hoMins = (now - Date.parse(o.handoverAt)) / 60000;
            if (hoMins >= Number(th.vendorReceiptAlertMins || 45)) {
              issues.push({ level: 'warn', type: 'VENDOR_UNRECEIVED', orderId: o.orderId, text: o.orderId + ': Handed over ' + Math.round(hoMins) + ' min ago, Vendor has not confirmed receipt yet.' });
            }
          }
          if (o.vendorIssueNote) {
            issues.push({ level: 'high', type: 'VENDOR_ISSUE', orderId: o.orderId, text: o.orderId + ' Vendor Issue: ' + o.vendorIssueNote });
          }
          if (o.vendorReadyAt && !o.shopReturnConfirmed && !o.outForDelivery) {
            var readyMins = (now - Date.parse(o.vendorReadyAt)) / 60000;
            if (readyMins >= Number(th.readyNotPickedMins || 90)) {
              issues.push({ level: 'warn', type: 'READY_WAITING', orderId: o.orderId, text: o.orderId + ': Ready at Vendor for ' + Math.round(readyMins) + ' min, awaiting Rider pickup.' });
            }
          }
          if (o.deliveryType === 'Express') {
            if (ageHrs >= Number(th.customerExpressLateHrs || 24)) {
              issues.push({ level: 'high', type: 'EXPRESS_OVERDUE', orderId: o.orderId, text: '⚡ ' + o.orderId + ' EXPRESS OVERDUE (' + ageHrs.toFixed(1) + 'h / 24h) — Status: ' + o.status });
            } else if (ageHrs >= Number(th.customerExpressWarnHrs || 20)) {
              issues.push({ level: 'high', type: 'EXPRESS_RISK', orderId: o.orderId, text: '⚡ ' + o.orderId + ' Express deadline close (' + ageHrs.toFixed(1) + 'h / 24h) — Status: ' + o.status });
            }
            if (o.vendorReceivedAt && !o.vendorReadyAt) {
              var vHrs = (now - Date.parse(o.vendorReceivedAt)) / 3600000;
              if (vHrs >= Number(th.vendorExpressWarnHrs || 15)) {
                var vn = (typeof getVendorDisplayName === 'function') ? getVendorDisplayName(o.assignedEmployeeId, o.assignedVendorName) : 'Vendor';
                if (vendorStats[vn]) vendorStats[vn].late++;
                issues.push({ level: 'high', type: 'VENDOR_SLA', orderId: o.orderId, text: '🏭 ' + o.orderId + ' (' + vn + ') Express at ' + vHrs.toFixed(1) + 'h / 18h Vendor SLA!' });
              }
            }
          }
          if (Array.isArray(o.pendingPhotos) && o.pendingPhotos.length > 0) {
            issues.push({ level: 'warn', type: 'PENDING_PHOTO', orderId: o.orderId, text: '📷 ' + o.orderId + ': ' + o.pendingPhotos.length + ' garment photo(s) waiting for Admin Accept/Reject.' });
          }
        }
      }

      var rl = (typeof state !== 'undefined' && state.riderLive) ? state.riderLive : {};
      var riderInfo = { active: !!rl.active, orderId: rl.orderId || '', distFromShopKm: null, updatedMinsAgo: null };
      if (rl.lat != null && rl.lng != null && typeof computeDistanceKm === 'function') {
        var sLat = Number((state.settings && state.settings.shopLat) || 29.3854421);
        var sLng = Number((state.settings && state.settings.shopLng) || 76.9487159);
        riderInfo.distFromShopKm = Number(computeDistanceKm(sLat, sLng, Number(rl.lat), Number(rl.lng)).toFixed(2));
      }
      if (rl.updatedAt) {
        riderInfo.updatedMinsAgo = Math.max(0, Math.round((now - Date.parse(rl.updatedAt)) / 60000));
      }

      var recentBugs = cachedBugLogs.filter(function (b) {
        return b && b.at && (now - Date.parse(b.at)) <= (48 * 3600000);
      });

      return {
        generatedAt: new Date(now).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        totalOrders: orders.length,
        todayOrders: todayOrders,
        todayDelivered: todayDelivered,
        activeCount: activeCount,
        expressActive: expressActive,
        paidCash: Math.round(paidCash),
        paidUpi: Math.round(paidUpi),
        unpaidAmt: Math.round(unpaidAmt),
        unpaidCount: unpaidCount,
        avgRating: ratingCnt ? Number((ratingSum / ratingCnt).toFixed(2)) : 0,
        ratingCount: ratingCnt,
        issues: issues,
        complaints: complaints,
        vendorStats: vendorStats,
        riderInfo: riderInfo,
        recentBugs: recentBugs,
        customersCount: Object.keys((typeof state !== 'undefined' && state.customers) || {}).length
      };
    }

    function buildLocalManagerAnswer(queryText, snap) {
      var q = String(queryText || '').toLowerCase();
      var lines = [];

      if (/bug|crash|error|glitch|phone|dikkat.*app/.test(q)) {
        lines.push('🐛 <strong>Live Phone Bugs &amp; Crashes (Last 48h): ' + snap.recentBugs.length + '</strong>');
        if (!snap.recentBugs.length) {
          lines.push('✅ Kisi bhi phone (Customer, Rider, Vendor, Admin) par koi live crash ya JS bug log nahi hua hai.');
        } else {
          for (var b = 0; b < Math.min(8, snap.recentBugs.length); b++) {
            var bg = snap.recentBugs[b];
            var bt = bg.at ? new Date(bg.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '';
            lines.push('• <strong>[' + safeEsc(bg.ua) + ' • ' + safeEsc(bg.role) + ']</strong> ' + safeEsc(bg.message) + (bg.file ? (' (' + safeEsc(bg.file) + ':' + bg.line + ')') : '') + (bt ? (' • ' + bt) : ''));
          }
        }
        return lines.join('<br/>');
      }

      if (/rating|complain|feedback|review|star/.test(q)) {
        lines.push('⭐ <strong>Customer Ratings &amp; Complaints Report</strong>');
        lines.push('• Average Score: <strong>' + (snap.ratingCount ? (snap.avgRating + '★ (' + snap.ratingCount + ' ratings)') : 'No ratings yet') + '</strong>');
        if (!snap.complaints.length) {
          lines.push('✅ Koi low rating (≤3★) ya customer complaint nahi hai!');
        } else {
          lines.push('⚠️ <strong>Low Ratings / Comments (' + snap.complaints.length + '):</strong>');
          for (var c = 0; c < Math.min(8, snap.complaints.length); c++) {
            var cm = snap.complaints[c];
            lines.push('• <strong>' + safeEsc(cm.orderId) + '</strong> (' + safeEsc(cm.customer) + ') — <strong>' + cm.rating + '★</strong>' + (cm.comment ? (': ' + safeEsc(cm.comment)) : '') + (cm.tags.length ? (' [' + safeEsc(cm.tags.join(', ')) + ']') : ''));
          }
        }
        return lines.join('<br/>');
      }

      if (/hisaab|daily|report|revenue|cash|upi|collection|summary|today/.test(q)) {
        lines.push('📊 <strong>Sakura Daily Executive Report (' + snap.generatedAt + ')</strong>');
        lines.push('• Today Orders: <strong>' + snap.todayOrders + '</strong> | Delivered Today: <strong>' + snap.todayDelivered + '</strong>');
        lines.push('• Active Queue: <strong>' + snap.activeCount + '</strong> (⚡ Express Active: <strong>' + snap.expressActive + '</strong>)');
        lines.push('• Collected: <strong>₹' + (snap.paidCash + snap.paidUpi) + '</strong> (Cash ₹' + snap.paidCash + ' • UPI ₹' + snap.paidUpi + ')');
        lines.push('• Unpaid Final Bills: <strong>' + snap.unpaidCount + '</strong> (₹' + snap.unpaidAmt + ' pending)');
        lines.push('• Synced Customers: <strong>' + snap.customersCount + '</strong> | Avg Rating: <strong>' + (snap.ratingCount ? (snap.avgRating + '★') : '—') + '</strong>');
        lines.push('• Active Alerts: <strong>' + snap.issues.length + '</strong> | Live App Bugs: <strong>' + snap.recentBugs.length + '</strong>');
        return lines.join('<br/>');
      }

      if (/rider|vendor|panipat|kahan|location|chauhan|performance/.test(q)) {
        lines.push('🛵 <strong>Panipat Live Rider &amp; Vendor Status</strong>');
        var ri = snap.riderInfo;
        lines.push('• Rider Duty: <strong>' + (ri.active ? '🟢 ONLINE' : '🔴 OFFLINE') + '</strong>' +
          (ri.distFromShopKm != null ? (' • ' + ri.distFromShopKm + ' km from Virat Nagar Shop') : '') +
          (ri.orderId ? (' • Active Order: <strong>' + safeEsc(ri.orderId) + '</strong>') : '') +
          (ri.updatedMinsAgo != null ? (' (GPS ' + ri.updatedMinsAgo + 'm ago)') : ''));
        var vKeys = Object.keys(snap.vendorStats || {});
        if (!vKeys.length) {
          lines.push('• Vendors: Abhi koi vendor handover active nahi hai.');
        } else {
          for (var vk = 0; vk < vKeys.length; vk++) {
            var vs = snap.vendorStats[vKeys[vk]];
            lines.push('• 🏭 <strong>' + safeEsc(vKeys[vk]) + '</strong>: Pending <strong>' + vs.pending + '</strong> • Ready/Done <strong>' + vs.ready + '</strong>' + (vs.late ? (' • ❌ SLA Risk: ' + vs.late) : '') + (vs.issues ? (' • ⚠️ Issues: ' + vs.issues) : ''));
          }
        }
        return lines.join('<br/>');
      }

      lines.push('🛡️ <strong>Sakura AI Ops Live Watchdog (' + snap.generatedAt + ')</strong>');
      lines.push('Active Orders: <strong>' + snap.activeCount + '</strong> (⚡ ' + snap.expressActive + ' Express) • Rider: <strong>' + (snap.riderInfo.active ? '🟢 ON' : '🔴 OFF') + '</strong> • Bugs: <strong>' + snap.recentBugs.length + '</strong>');
      if (!snap.issues.length && !snap.recentBugs.length) {
        lines.push('✅ <strong>Sab kuch smooth aur time par chal raha hai!</strong> Koi pending delay, SLA risk, ya live phone bug nahi mila.');
      } else {
        if (snap.issues.length) {
          lines.push('<br/>🚨 <strong>Attention Required (' + snap.issues.length + '):</strong>');
          for (var k = 0; k < Math.min(10, snap.issues.length); k++) {
            lines.push('• ' + safeEsc(snap.issues[k].text));
          }
        }
        if (snap.recentBugs.length) {
          lines.push('<br/>🐛 <strong>Recent Phone Bugs (' + snap.recentBugs.length + '):</strong>');
          lines.push('• ' + safeEsc(snap.recentBugs[0].role) + ': ' + safeEsc(snap.recentBugs[0].message));
        }
      }
      if (cachedAiMemory.length) {
        lines.push('<br/>🧠 <strong>AI Learned Insights (' + cachedAiMemory.length + '):</strong> ' + safeEsc(cachedAiMemory[0]));
      }
      return lines.join('<br/>');
    }

    function syncAiOpsCloudFeeds(onDone) {
      try {
        if (typeof sendDirectFirebase !== 'function' || typeof getFirebaseBaseUrl !== 'function' || !getFirebaseBaseUrl()) {
          if (onDone) onDone();
          return;
        }
        var bugPath = (opsCfg.telemetry && opsCfg.telemetry.bugLogPath) || 'orderPhotos/__sakura_bug_logs__';
        var memPath = (opsCfg.telemetry && opsCfg.telemetry.memoryPath) || 'orderPhotos/__sakura_ai_memory__';
        var rem = 2;
        function doneOne() { rem--; if (rem <= 0 && onDone) onDone(); }
        sendDirectFirebase('GET', bugPath, null, function (d, ok) {
          cachedBugLogs = (ok && d && Array.isArray(d.logs)) ? d.logs : [];
          doneOne();
        });
        sendDirectFirebase('GET', memPath, null, function (d, ok) {
          cachedAiMemory = (ok && d && Array.isArray(d.learnings)) ? d.learnings : [];
          doneOne();
        });
      } catch (e) { if (onDone) onDone(); }
    }

    function ensureAdminAiOpsButtonAndModal() {
      try {
        var topActions = document.getElementById('admin-topbar-actions');
        if (topActions && !document.getElementById('admin-open-ai-ops-btn')) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.id = 'admin-open-ai-ops-btn';
          btn.className = 'admin-top-pill is-ai-ops';
          btn.title = 'Sakura AI Ops Manager';
          btn.innerHTML = '<span>🤖 AI</span><span id="aiops-top-badge" class="aiops-alert-dot">0</span>';
          topActions.appendChild(btn);
        }

        if (!document.getElementById('modal-ai-ops-bot')) {
          var wrap = document.createElement('div');
          wrap.id = 'modal-ai-ops-bot';
          wrap.className = 'modal-backdrop fullpage-modal';
          wrap.style.zIndex = '983';
          wrap.innerHTML =
            '<div class="modal-card gemini-chat-card fullpage-card">' +
              '<div class="gemini-chat-header" style="background:linear-gradient(135deg,#0A0E1A 0%,#1E3A8A 60%,#4C1D95 100%);">' +
                '<div style="min-width:0;flex:1;">' +
                  '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
                    '<strong style="font-size:16px;color:#FFFFFF;">🤖 Sakura AI Ops Manager</strong>' +
                    '<span class="gemini-powered-pill" style="background:rgba(16,185,129,0.25);color:#A7F3D0;">Sub-Admin • Live</span>' +
                  '</div>' +
                  '<div id="aiops-header-sub" style="font-size:11px;color:#BFDBFE;margin-top:2px;">Panipat Live Watchdog • Delays, Complaints &amp; Phone Bugs</div>' +
                '</div>' +
                '<button type="button" id="aiops-refresh-scan-btn" class="btn btn-subtle btn-sm" style="background:rgba(255,255,255,0.14);color:#FFFFFF;border-color:rgba(255,255,255,0.25);padding:6px 10px;font-size:11.5px;">🔄 Scan</button>' +
              '</div>' +
              '<div id="aiops-chat-messages" class="gemini-chat-messages" style="display:flex;flex-direction:column;gap:9px;"></div>' +
              '<div class="gemini-quick-chips" id="aiops-quick-chips"></div>' +
              '<div id="aiops-bug-clear-bar" style="display:none;padding:6px 12px;background:var(--pearl);border-top:1px solid var(--border);justify-content:space-between;align-items:center;gap:8px;">' +
                '<span id="aiops-bug-cnt-lbl" style="font-size:11.5px;font-weight:800;color:var(--red);"></span>' +
                '<button type="button" id="aiops-clear-bugs-btn" class="btn btn-subtle btn-sm" style="padding:4px 9px;font-size:11px;">🧹 Clear Bug Logs</button>' +
              '</div>' +
              '<form id="aiops-chat-form" class="gemini-chat-input-row">' +
                '<input type="text" id="aiops-chat-input" class="form-input" style="padding:9px 11px;font-size:13px;" placeholder="Ask Ops Manager (delays, bugs, hisaab, ratings)..." maxlength="280" autocomplete="off" />' +
                '<button type="submit" id="aiops-send-btn" class="btn btn-royal btn-sm" style="padding:9px 14px;white-space:nowrap;">Ask</button>' +
              '</form>' +
            '</div>';
          document.body.appendChild(wrap);
        }
      } catch (e) {}
    }

    function updateAiOpsBadge() {
      try {
        if (typeof state === 'undefined' || state.staffRole !== 'admin') return;
        ensureAdminAiOpsButtonAndModal();
        var snap = computeLiveOpsSnapshot();
        var totalAlerts = snap.issues.length + snap.recentBugs.length;
        var bEl = document.getElementById('aiops-top-badge');
        if (bEl) {
          bEl.textContent = String(totalAlerts);
          bEl.classList.toggle('visible', totalAlerts > 0);
        }
      } catch (e) {}
    }

    function renderAiOpsMessages() {
      var box = document.getElementById('aiops-chat-messages');
      if (!box) return;
      box.innerHTML = opsChatMessages.map(function (m) {
        return '<div class="aiops-msg-bubble ' + (m.role === 'user' ? 'user' : 'bot') + '">' + m.html + '</div>';
      }).join('');
      box.scrollTop = box.scrollHeight;
    }

    function askAiOpsManager(questionText) {
      var q = String(questionText || '').trim();
      if (!q) return;
      opsChatMessages.push({ role: 'user', html: safeEsc(q) });
      renderAiOpsMessages();

      var snap = computeLiveOpsSnapshot();
      var proxyUrl = String((typeof state !== 'undefined' && state.settings && state.settings.aiProxyUrl) || '').trim();

      if (proxyUrl && navigator.onLine !== false) {
        var thinkingIdx = opsChatMessages.length;
        opsChatMessages.push({ role: 'bot', html: '⏳ <em>Analyzing Panipat live orders, Rider GPS &amp; phone logs...</em>' });
        renderAiOpsMessages();

        var endpoint = proxyUrl.replace(/\/+$/, '') + '/ai-ops';
        fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: q, snapshot: snap, memory: cachedAiMemory.slice(0, 20) })
        })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (j) {
            if (j && j.reply) {
              opsChatMessages[thinkingIdx] = { role: 'bot', html: safeEsc(j.reply).replace(/\n/g, '<br/>') };
            } else {
              opsChatMessages[thinkingIdx] = { role: 'bot', html: buildLocalManagerAnswer(q, snap) };
            }
            renderAiOpsMessages();
          })
          .catch(function () {
            opsChatMessages[thinkingIdx] = { role: 'bot', html: buildLocalManagerAnswer(q, snap) };
            renderAiOpsMessages();
          });
        return;
      }

      opsChatMessages.push({ role: 'bot', html: buildLocalManagerAnswer(q, snap) });
      renderAiOpsMessages();
    }

    function openAdminAiOpsModal() {
      try {
        ensureAdminAiOpsButtonAndModal();
        var chipsBox = document.getElementById('aiops-quick-chips');
        if (chipsBox) {
          var qps = Array.isArray(opsCfg.quickPrompts) ? opsCfg.quickPrompts : DEFAULT_CFG.quickPrompts;
          chipsBox.innerHTML = qps.map(function (qp) {
            return '<button type="button" class="gemini-chip" data-aiops-q="' + safeEsc(qp.query) + '">' + safeEsc(qp.label) + '</button>';
          }).join('');
        }
        if (typeof openModal === 'function') openModal('modal-ai-ops-bot');
        else {
          var m = document.getElementById('modal-ai-ops-bot');
          if (m) m.classList.add('open');
        }
        opsChatMessages = [{ role: 'bot', html: '⏳ <em>Scanning live Firebase orders, Rider GPS &amp; phone crash logs...</em>' }];
        renderAiOpsMessages();

        syncAiOpsCloudFeeds(function () {
          var snap = computeLiveOpsSnapshot();
          opsChatMessages = [{ role: 'bot', html: buildLocalManagerAnswer('live issues', snap) }];
          renderAiOpsMessages();
          var bugBar = document.getElementById('aiops-bug-clear-bar');
          var bugLbl = document.getElementById('aiops-bug-cnt-lbl');
          if (bugBar && bugLbl) {
            bugBar.style.display = cachedBugLogs.length > 0 ? 'flex' : 'none';
            bugLbl.textContent = '🐛 ' + cachedBugLogs.length + ' bug log(s) stored';
          }
          updateAiOpsBadge();
        });
      } catch (e) {}
    }

    document.addEventListener('click', function (e) {
      try {
        if (!e || !e.target || !e.target.closest) return;
        if (e.target.closest('#admin-open-ai-ops-btn')) {
          openAdminAiOpsModal();
          return;
        }
        if (e.target.closest('#aiops-refresh-scan-btn')) {
          openAdminAiOpsModal();
          return;
        }
        var chip = e.target.closest('[data-aiops-q]');
        if (chip) {
          askAiOpsManager(chip.getAttribute('data-aiops-q'));
          return;
        }
        if (e.target.closest('#aiops-clear-bugs-btn')) {
          var bugPath = (opsCfg.telemetry && opsCfg.telemetry.bugLogPath) || 'orderPhotos/__sakura_bug_logs__';
          cachedBugLogs = [];
          if (typeof sendDirectFirebase === 'function') {
            sendDirectFirebase('PUT', bugPath, { logs: [], updatedAt: new Date().toISOString() });
          }
          var bugBar = document.getElementById('aiops-bug-clear-bar');
          if (bugBar) bugBar.style.display = 'none';
          updateAiOpsBadge();
          if (typeof showToast === 'function') showToast('🧹 Live bug logs cleared!');
          return;
        }
      } catch (err) {}
    });

    document.addEventListener('submit', function (e) {
      try {
        if (e && e.target && e.target.id === 'aiops-chat-form') {
          e.preventDefault();
          var inp = document.getElementById('aiops-chat-input');
          var txt = inp ? inp.value.trim() : '';
          if (!txt) return;
          if (inp) inp.value = '';
          askAiOpsManager(txt);
        }
      } catch (err) {}
    });

    setTimeout(function () {
      ensureAdminAiOpsButtonAndModal();
      syncAiOpsCloudFeeds(updateAiOpsBadge);
    }, 2400);
    setInterval(function () {
      if (typeof state !== 'undefined' && state.staffRole === 'admin') {
        syncAiOpsCloudFeeds(updateAiOpsBadge);
      }
    }, 45000);

    window.SakuraAiOpsBot = {
      open: openAdminAiOpsModal,
      scan: computeLiveOpsSnapshot,
      reportBug: reportLiveBugSilently
    };
  } catch (fatalErr) {
    // Hard isolation: NEVER let AI Ops Bot break core Sakura app!
  }
})();
