'use strict';
/* Sakura Dry Cleaners — Customer Support Chatbot (./js/chatbot.js v23.1)
   - 99% bundled & cached inside app on install
   - 1% STRICT ONLINE-ONLY execution (disabled offline — never fakes replies without internet)
   - Real order status awareness (non-PII only: orderId, status, deliveryType, canCancel)
   - Pre-pickup cancellation ONLY on explicit customer request + explicit Confirm tap */

var sakuraChatHistory = [];
var sakuraChatBusy = false;

function getSakuraSupportPhone() {
  return (state.settings && state.settings.displayPhone) ? String(state.settings.displayPhone).trim() : '9350726785';
}

function getSakuraSupportWaLink() {
  var raw = (state.settings && state.settings.whatsappNumber) ? String(state.settings.whatsappNumber).replace(/\D/g, '') : '919350726785';
  if (raw.length === 10) raw = '91' + raw;
  return 'https://wa.me/' + raw;
}

function getCustomerNonPiiOrdersForChat() {
  var cust = (typeof getCurrentCustomer === 'function') ? getCurrentCustomer() : null;
  if (!cust || !cust.phone || !Array.isArray(state.orders)) return [];
  var myPh = normalizeIndianPhone10(cust.phone);
  return state.orders
    .filter(function (o) {
      return o && !o.hiddenForCustomer && normalizeIndianPhone10(o.customerPhone) === myPh;
    })
    .slice(0, 6)
    .map(function (o) {
      var st = String(o.status || 'Pickup Requested');
      return {
        orderId: String(o.orderId || ''),
        status: st,
        deliveryType: String(o.deliveryType || 'Standard'),
        canCancel: st === 'Pickup Requested'
      };
    });
}

function isBotOnlineReady() {
  return !isAppOffline();
}

function syncGeminiChatOnlineUI() {
  var online = isBotOnlineReady();
  var banner = document.getElementById('gemini-offline-banner');
  var inp = document.getElementById('gemini-chat-input');
  var sendBtn = document.getElementById('gemini-chat-send-btn');
  var chipsWrap = document.getElementById('gemini-quick-chips');

  if (banner) banner.style.display = online ? 'none' : 'block';
  if (inp) {
    inp.disabled = !online || sakuraChatBusy;
    inp.placeholder = online
      ? 'Ask about your order, cancellation, or garment care...'
      : 'Connect to the internet to chat...';
  }
  if (sendBtn) sendBtn.disabled = !online || sakuraChatBusy;
  if (chipsWrap) {
    var btns = chipsWrap.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      btns[i].disabled = !online || sakuraChatBusy;
    }
  }
}

function findMatchingCancellableOrders(userText, ordersList) {
  var cancellable = (ordersList || []).filter(function (o) { return o && o.canCancel; });
  if (!cancellable.length) return [];
  var idMatch = String(userText || '').toUpperCase().match(/SKR-[0-9A-Z]+/);
  if (idMatch) {
    var exact = cancellable.filter(function (o) { return o.orderId.toUpperCase() === idMatch[0]; });
    if (exact.length) return exact;
  }
  return cancellable.slice(0, 3);
}

function buildOnlineFallbackReply(userText, ordersList, cancelCandidates) {
  var q = String(userText || '').toLowerCase();
  var ph = getSakuraSupportPhone();
  var activeOrds = (ordersList || []).filter(function (o) {
    return o && o.status !== 'Delivered' && o.status !== 'Cancelled';
  });

  if (/\b(cancel|stop pickup|delete order|remove order)\b/.test(q)) {
    if (cancelCandidates.length > 0) {
      var ids = cancelCandidates.map(function (c) { return c.orderId; }).join(', ');
      return 'I found your pending pickup order (' + ids + '). Since it has not been picked up yet, I will NOT cancel it automatically — tap the Confirm Cancel button below if you want me to cancel it now.';
    }
    if (activeOrds.length > 0) {
      var first = activeOrds[0];
      return 'Order ' + first.orderId + ' is currently "' + first.status + '". Orders can only be canceled before pickup is completed. Please contact our Sakura support team at ' + ph + ' if you need urgent assistance.';
    }
    return 'You currently have no pending pickup requests to cancel. If you need help with a past order, you can reach Sakura support at ' + ph + '.';
  }

  if (/\b(where|status|track|rider|pickup|delivery|order)\b/.test(q)) {
    if (activeOrds.length > 0) {
      var listStr = activeOrds.slice(0, 3).map(function (o) {
        return o.orderId + ' (' + o.status + ', ' + o.deliveryType + ')';
      }).join(' • ');
      return 'Here is your live order status: ' + listStr + '. You can track live rider updates anytime in the Orders tab, and our Sakura team is monitoring your order closely.';
    }
    return 'You have no active orders right now. Whenever you book a pickup, you can track every step live right here or in the Orders tab.';
  }

  if (/\b(express|price|rate|cost|charge|bill|fee)\b/.test(q)) {
    var pct = (state.settings && state.settings.expressSurchargePct != null) ? state.settings.expressSurchargePct : 30;
    var freeKm = (state.settings && state.settings.freeDeliveryKm != null) ? state.settings.freeDeliveryKm : 1;
    return 'Standard item rates are shown on the Home tab. Pickup & delivery is free within ' + freeKm + ' km of Sakura Dry Cleaners. Express 24-hour priority delivery adds ' + pct + '% (minimum ₹50), and your official bill appears in the Orders tab once garments are verified.';
  }

  if (/\b(stain|wash|dry clean|iron|fabric|silk|wool|pack|bag|pocket)\b/.test(q)) {
    return 'Please empty all pockets and pack or wrap your garments securely in a bag or cloth before pickup. Mention delicate fabrics or stubborn stains in your pickup note so our specialists take extra care.';
  }

  return 'Sakura Dry Cleaners Support is here to help! Ask me about your active order status, pre-pickup cancellation, Express 24h delivery, rates, or garment care — or contact our counter directly at ' + ph + '.';
}

function renderGeminiChatMessages() {
  var box = document.getElementById('gemini-chat-messages');
  if (!box) return;
  var waUrl = getSakuraSupportWaLink();
  var ph = getSakuraSupportPhone();

  box.innerHTML = sakuraChatHistory.map(function (m) {
    if (m.role === 'user') {
      return '<div class="gemini-msg user">' + esc(m.text) + '</div>';
    }

    var cancelBtnsHtml = '';
    if (Array.isArray(m.cancelOrders) && m.cancelOrders.length > 0) {
      var btnRows = m.cancelOrders.map(function (co) {
        var liveOrd = (state.orders || []).find(function (o) { return o && o.orderId === co.orderId; });
        var stillCancellable = !!(liveOrd && liveOrd.status === 'Pickup Requested');
        if (!stillCancellable) {
          var doneLbl = (liveOrd && liveOrd.status === 'Cancelled')
            ? ('✓ ' + co.orderId + ' Canceled')
            : ('🔒 ' + co.orderId + ' (' + (liveOrd ? liveOrd.status : 'Unavailable') + ')');
          return '<button type="button" class="btn btn-subtle btn-sm btn-block" disabled style="font-size:11.5px;opacity:0.7;">' + esc(doneLbl) + '</button>';
        }
        return '<button type="button" class="btn btn-danger btn-sm btn-block" style="font-size:12px;font-weight:800;" data-bot-confirm-cancel="' + esc(co.orderId) + '">✕ Confirm Cancel (' + esc(co.orderId) + ')</button>';
      }).join('');
      cancelBtnsHtml =
        '<div class="gemini-cancel-box">' +
          '<div style="font-size:11px;font-weight:800;color:var(--red);">Tap below ONLY if you want to cancel before pickup:</div>' +
          btnRows +
        '</div>';
    }

    var contactRow = m.showContact
      ? '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">' +
          '<a href="tel:+91' + esc(ph.replace(/\D/g, '').slice(-10)) + '" class="btn btn-primary btn-sm" style="padding:5px 10px;font-size:11px;text-decoration:none;">📞 Call Support</a>' +
          '<a href="' + esc(waUrl) + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm" style="padding:5px 10px;font-size:11px;text-decoration:none;">💬 WhatsApp</a>' +
        '</div>'
      : '';

    return (
      '<div class="gemini-msg bot">' +
        '<div class="gemini-msg-meta">' + esc(m.viaGemini ? '✨ Sakura Assistant • Gemini' : '✨ Sakura Support') + '</div>' +
        '<div>' + esc(m.text) + '</div>' +
        cancelBtnsHtml +
        contactRow +
      '</div>'
    );
  }).join('') + (sakuraChatBusy
    ? '<div class="gemini-msg bot"><div class="gemini-msg-meta">✨ Sakura Assistant • Gemini</div><div style="color:var(--muted);font-weight:700;">Checking live status &amp; typing...</div></div>'
    : '');

  syncGeminiChatOnlineUI();
  try { box.scrollTop = box.scrollHeight; } catch (e) {}
}

function sendGeminiSupportMessage(rawText) {
  var text = String(rawText || '').trim();
  if (!text || sakuraChatBusy) return;

  // STRICT 1% ONLINE-ONLY RULE: Do NOT work offline!
  if (!isBotOnlineReady()) {
    syncGeminiChatOnlineUI();
    showToast('Internet connection required to chat with Sakura Support.');
    return;
  }

  sakuraChatHistory.push({ role: 'user', text: text });
  if (sakuraChatHistory.length > 24) sakuraChatHistory = sakuraChatHistory.slice(-24);
  sakuraChatBusy = true;
  renderGeminiChatMessages();

  var ordersList = getCustomerNonPiiOrdersForChat();
  var wantsCancel = /\b(cancel|stop pickup|delete order|remove order)\b/i.test(text);
  var cancelCandidates = wantsCancel ? findMatchingCancellableOrders(text, ordersList) : [];
  var wantsContact = /\b(refund|contact|call|phone|whatsapp|human|agent|support|complaint|damage|late|missing)\b/i.test(text) || (wantsCancel && !cancelCandidates.length);
  var proxyUrl = (state.settings && state.settings.aiProxyUrl) ? String(state.settings.aiProxyUrl).trim() : '';

  function finishReply(replyText, viaGemini) {
    sakuraChatBusy = false;
    sakuraChatHistory.push({
      role: 'bot',
      text: String(replyText || '').trim() || buildOnlineFallbackReply(text, ordersList, cancelCandidates),
      viaGemini: !!viaGemini,
      cancelOrders: cancelCandidates,
      showContact: wantsContact
    });
    renderGeminiChatMessages();
  }

  if (!proxyUrl) {
    // Still requires internet (checked above), uses real live order status + pre-pickup cancel buttons until Gemini Worker URL is saved
    setTimeout(function () {
      if (!isBotOnlineReady()) {
        sakuraChatBusy = false;
        renderGeminiChatMessages();
        showToast('Connection lost. Please reconnect to the internet.');
        return;
      }
      finishReply(buildOnlineFallbackReply(text, ordersList, cancelCandidates), false);
    }, 350);
    return;
  }

  var shortHistory = sakuraChatHistory.slice(-6).map(function (m) {
    return { role: m.role === 'user' ? 'user' : 'model', text: String(m.text || '').slice(0, 260) };
  });

  var controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  var timer = setTimeout(function () {
    if (controller) { try { controller.abort(); } catch (e) {} }
  }, 12000);

  fetch(proxyUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: text,
      history: shortHistory,
      shopPhone: getSakuraSupportPhone(),
      activeOrders: ordersList
    }),
    signal: controller ? controller.signal : undefined
  })
    .then(function (res) {
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then(function (data) {
      if (data && data.reply && String(data.reply).trim()) {
        finishReply(String(data.reply).trim(), true);
      } else {
        finishReply(buildOnlineFallbackReply(text, ordersList, cancelCandidates), false);
      }
    })
    .catch(function () {
      clearTimeout(timer);
      if (!isBotOnlineReady()) {
        sakuraChatBusy = false;
        renderGeminiChatMessages();
        showToast('No internet connection. Please reconnect and try again.');
        return;
      }
      finishReply(buildOnlineFallbackReply(text, ordersList, cancelCandidates), false);
    });
}

function handleBotConfirmCancelOrder(orderId) {
  if (!orderId) return;
  if (!isBotOnlineReady()) {
    syncGeminiChatOnlineUI();
    showToast('Connect to the internet to cancel your pickup.');
    return;
  }
  var cust = (typeof getCurrentCustomer === 'function') ? getCurrentCustomer() : null;
  if (!cust) return;
  var myPh = normalizeIndianPhone10(cust.phone);
  var ord = (state.orders || []).find(function (o) {
    return o && o.orderId === orderId && normalizeIndianPhone10(o.customerPhone) === myPh;
  });
  if (!ord) {
    showToast('Order not found.');
    return;
  }
  if (ord.status !== 'Pickup Requested') {
    sakuraChatHistory.push({
      role: 'bot',
      text: 'Order ' + orderId + ' is already "' + ord.status + '", so it can no longer be canceled. Please contact Sakura support at ' + getSakuraSupportPhone() + ' if you need help.',
      viaGemini: false,
      showContact: true
    });
    renderGeminiChatMessages();
    return;
  }
  if (typeof cancelOrderById === 'function' && cancelOrderById(orderId, 'Customer')) {
    if (typeof renderCustomerOrders === 'function') renderCustomerOrders();
    sakuraChatHistory.push({
      role: 'bot',
      text: '✅ Done! Your pickup order ' + orderId + ' has been canceled as requested. You can book a fresh pickup anytime.',
      viaGemini: false,
      showContact: false
    });
    renderGeminiChatMessages();
    showToast('Order ' + orderId + ' canceled.');
  }
}

function openGeminiSupportChat() {
  if (!sakuraChatHistory.length) {
    sakuraChatHistory.push({
      role: 'bot',
      text: 'Hi! Welcome to Sakura Dry Cleaners Support, powered by Google Gemini. Ask me about your order status, cancel a pending pickup (before rider pickup), or get help with Express delivery & garment care.',
      viaGemini: true,
      showContact: false
    });
  }
  renderGeminiChatMessages();
  openModal('modal-gemini-support');
}

(function bindGeminiChatEvents() {
  var form = document.getElementById('gemini-chat-form');
  var inp = document.getElementById('gemini-chat-input');
  var chips = document.getElementById('gemini-quick-chips');
  var msgBox = document.getElementById('gemini-chat-messages');

  if (form && inp) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var val = inp.value.trim();
      if (!val) return;
      inp.value = '';
      sendGeminiSupportMessage(val);
    });
  }

  if (chips) {
    chips.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-gemini-q]');
      if (!btn || btn.disabled) return;
      sendGeminiSupportMessage(btn.getAttribute('data-gemini-q'));
    });
  }

  if (msgBox) {
    msgBox.addEventListener('click', function (e) {
      var cBtn = e.target.closest('[data-bot-confirm-cancel]');
      if (!cBtn || cBtn.disabled) return;
      handleBotConfirmCancelOrder(cBtn.getAttribute('data-bot-confirm-cancel'));
    });
  }

  window.addEventListener('online', syncGeminiChatOnlineUI);
  window.addEventListener('offline', syncGeminiChatOnlineUI);
})();

window.__SAKURA_CHATBOT_LOADED = true;
