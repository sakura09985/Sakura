'use strict';
/* Sakura Dry Cleaners — Customer Support Chatbot (./js/chatbot.js v23.31 — Strict US English Replies)
   - Live Gemini AI via Cloudflare Worker (with chat history & customer live order context)
   - Smart Instant Fallback with Upholstery (Onsite Home Wash) & Bean Bag (Empty Beans) rules
   - Pre-pickup 1-tap Order Cancellation card inside chat
*/
(function SakuraCustomerChatbotModule() {
  var chatHistory = [];
  var isSending = false;

  function safeEsc(s) {
    if (typeof esc === 'function') return esc(s);
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function getActiveCustomerOrders() {
    if (typeof state === 'undefined' || !Array.isArray(state.orders)) return [];
    var cust = typeof getCurrentCustomer === 'function' ? getCurrentCustomer() : null;
    if (!cust || !cust.phone) return [];
    var myPh = typeof normalizeIndianPhone10 === 'function' ? normalizeIndianPhone10(cust.phone) : String(cust.phone);
    return state.orders.filter(function (o) {
      if (!o || o.hiddenForCustomer) return false;
      var oPh = typeof normalizeIndianPhone10 === 'function' ? normalizeIndianPhone10(o.customerPhone) : String(o.customerPhone || '');
      return oPh === myPh;
    }).sort(function (a, b) {
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  }

  function buildCustomerContextForAi() {
    var cust = typeof getCurrentCustomer === 'function' ? getCurrentCustomer() : null;
    var allOrds = getActiveCustomerOrders();
    var activeOrds = allOrds.filter(function (o) { return o.status !== 'Delivered' && o.status !== 'Cancelled'; });
    return {
      customerName: cust ? (cust.name || 'Customer') : 'Guest',
      activeOrdersCount: activeOrds.length,
      activeOrders: activeOrds.slice(0, 3).map(function (o) {
        return {
          orderId: o.orderId,
          status: o.status,
          deliveryType: o.deliveryType || 'Standard',
          outForDelivery: !!o.outForDelivery,
          finalBillAmount: o.finalBillAmount || null,
          paymentStatus: o.paymentStatus || 'Unpaid'
        };
      }),
      expressSurchargePct: (typeof state !== 'undefined' && state.settings && state.settings.expressSurchargePct != null)
        ? Number(state.settings.expressSurchargePct)
        : 30,
      discountsActive: (typeof state !== 'undefined' && state.settings)
        ? (state.settings.showAllFileDiscounts === true || Object.keys(state.settings.customItemDiscounts || {}).length > 0)
        : false,
      minMaxPricingPolicy: 'For items with a Min-Max rate range, final rate is confirmed by Sakura staff after checking the piece based on 2 factors: (1) Piece quality/weight (how light or heavy it is) and (2) Cleanliness/dirt level (how clean or dirty/stained it is). Rules: Heavy & completely clean -> still Heavy; Light & very dirty/stained -> Medium; Light & clean -> Light only.',
      supportPhone: (typeof state !== 'undefined' && state.settings && state.settings.displayPhone) || '9350726785'
    };
  }

  function syncOfflineUiState() {
    var banner = document.getElementById('gemini-offline-banner');
    var inp = document.getElementById('gemini-chat-input');
    var sendBtn = document.getElementById('gemini-chat-send-btn');
    var chips = document.querySelectorAll('#gemini-quick-chips .gemini-chip');
    var offline = (typeof isAppOffline === 'function') ? isAppOffline() : (navigator.onLine === false);
    if (banner) banner.style.display = offline ? 'block' : 'none';
    if (inp) inp.disabled = offline || isSending;
    if (sendBtn) sendBtn.disabled = offline || isSending;
    for (var i = 0; i < chips.length; i++) chips[i].disabled = offline || isSending;
  }

  function renderChatMessages() {
    var box = document.getElementById('gemini-chat-messages');
    if (!box) return;
    box.innerHTML = chatHistory.map(function (m) {
      if (m.role === 'user') {
        return '<div class="gemini-msg user">' + safeEsc(m.text) + '</div>';
      }
      var metaLbl = m.meta || '✨ Sakura Assistant • Gemini';
      var extraHtml = m.extraHtml || '';
      return (
        '<div class="gemini-msg bot">' +
          '<div class="gemini-msg-meta">' + safeEsc(metaLbl) + '</div>' +
          '<div>' + safeEsc(m.text).replace(/\n/g, '<br/>') + '</div>' +
          extraHtml +
        '</div>'
      );
    }).join('');
    box.scrollTop = box.scrollHeight;
  }

  function buildCancelBoxHtmlIfEligible() {
    var cancelable = getActiveCustomerOrders().filter(function (o) {
      return o.status === 'Pickup Requested' && !o.cancelPendingUntil;
    });
    if (!cancelable.length) return '';
    return (
      '<div class="gemini-cancel-box">' +
        '<div style="font-size:11.5px;font-weight:800;color:var(--red);">Cancelable Pickup Order(s):</div>' +
        cancelable.slice(0, 3).map(function (o) {
          return '<button type="button" class="btn btn-danger btn-sm btn-block" data-gemini-cancel-oid="' + safeEsc(o.orderId) + '">❌ Cancel ' + safeEsc(o.orderId) + '</button>';
        }).join('') +
      '</div>'
    );
  }

  var MIN_MAX_RATE_POLICY_TEXT =
    'For items that show a Min–Max price range, the final rate is confirmed by Sakura staff after physically checking the piece.\n\n' +
    'We decide Min–Max rates (Light / Medium / Heavy) based on 2 factors:\n' +
    '1. Piece Quality & Weight — how light or heavy the garment/work is.\n' +
    '2. Cleanliness / Dirt Level — how clean or heavily dirty/stained the piece is.\n\n' +
    'Exact Light / Medium / Heavy rule:\n' +
    '• Heavy: If a piece is heavy — even if it is completely clean — it still goes into Heavy.\n' +
    '• Medium: If a piece is light in weight but very dirty or heavily stained, it goes into Medium.\n' +
    '• Light: Only a piece that is both light in weight AND clean/normal goes into Light.';

  function isMinMaxPricingQuestion(rawText) {
    var q = String(rawText || '').toLowerCase();
    return /min[\s\-–]*max|minimum[\s\-–]*maximum|price\s*range|rate\s*range|final\s*rate|final\s*price|two\s*rate|2\s*rate|do\s*rate|light.*medium|medium.*heavy|heavy.*light|halka|bhari|ganda|saaf|dirt\s*level|weight.*dirt|मिनिमम|मैक्सिमम|फाइनल\s*रेट|हल्का|भारी|गंदा|साफ/.test(q);
  }

  function computeSmartInstantFallback(userText) {
    var q = String(userText || '').toLowerCase();
    var phone = (typeof state !== 'undefined' && state.settings && state.settings.displayPhone) || '9350726785';
    var expPct = (typeof state !== 'undefined' && state.settings && state.settings.expressSurchargePct != null) ? Number(state.settings.expressSurchargePct) : 30;

    // 1. Bean Bag rule MUST be checked BEFORE generic "bag" / "pack" keywords!
    if (/bean\s*bag|beans|thermocol|thermacol|बीन\s*बैग|बीन्स/.test(q)) {
      return {
        text: 'Before pickup, please remove all beans and fillings from the bean bag and hand over only the empty outer cover. Filled bean bags cannot be picked up.',
        extraHtml: ''
      };
    }

    // 2. Upholstery (Sofa / Mattress / Carpet) Onsite Home Wash rules
    if (/upholstery|sofa|mattress|carpet|gadda|kaleen|couch|अपहोल्स्ट्री|सोफा|गद्दा|कालीन/.test(q)) {
      return {
        text: 'Upholstery cleaning (Sofa, Mattress, Carpet) is an onsite home service performed by our 2-member specialist team (not a rider pickup).\n• Once booked, a slot is assigned as soon as available, and you will receive a message 1 hour prior to arrival.\n• Drying takes time after washing—please clear space in advance.\n• Our team moves items slightly away from walls to clean; shifting items outdoors, to a balcony, or into sunlight is the customer\'s responsibility.',
        extraHtml: ''
      };
    }

    // 3. Cancel order request
    if (/cancel|radd|hatana|कैंसल|रद्द/.test(q)) {
      var cHtml = buildCancelBoxHtmlIfEligible();
      if (cHtml) {
        return {
          text: 'Orders can only be canceled before rider pickup. Tap the button below to cancel your pending pickup (includes a 30-second Undo window):',
          extraHtml: cHtml
        };
      }
      return {
        text: 'You do not have any pending pre-pickup orders eligible for cancellation right now. Orders already picked up cannot be canceled in-app—please call or WhatsApp us at ' + phone + ' for assistance.',
        extraHtml: ''
      };
    }

    // 4. Order status / tracking
    if (/where|status|track|order|rider|kab|kahan|deliver|ऑर्डर|कहां|कब|राइडर/.test(q)) {
      var activeOrds = getActiveCustomerOrders().filter(function (o) { return o.status !== 'Delivered' && o.status !== 'Cancelled'; });
      if (!activeOrds.length) {
        return {
          text: 'You have no active orders right now. Whenever you book a pickup, you can track every live step right here or in the Orders tab.',
          extraHtml: ''
        };
      }
      var lines = activeOrds.slice(0, 3).map(function (o) {
        return '• ' + o.orderId + ' (' + (o.deliveryType || 'Standard') + '): ' + o.status + (o.outForDelivery ? ' — Rider Out for Delivery!' : '');
      });
      return {
        text: 'Your active Sakura order(s):\n' + lines.join('\n'),
        extraHtml: ''
      };
    }

    // 4b. Min-Max / Range / Light-Medium-Heavy final rate policy (detailed)
    if (isMinMaxPricingQuestion(q)) {
      return {
        text: MIN_MAX_RATE_POLICY_TEXT,
        extraHtml: ''
      };
    }

    // 5. Express delivery & rates
    if (/express|price|rate|cost|charge|kitna|fee|delivery|discount|offer|रेट|कीमत|चार्ज|कितना|एक्सप्रेस|डिस्काउंट/.test(q)) {
      var hasLiveDisc = (typeof state !== 'undefined' && state.settings)
        ? (state.settings.showAllFileDiscounts === true || Object.keys(state.settings.customItemDiscounts || {}).length > 0)
        : false;
      var discNote = hasLiveDisc
        ? 'Active item-wise rates and any live offers are shown directly on the Home tab.'
        : 'Exact item-wise rates are shown on the Home tab.';
      return {
        text: 'Express 24-hour delivery carries a +' + expPct + '% surcharge (min ₹50). ' + discNote + '\n\nFor items with a Min–Max price range, the final rate is confirmed by staff after checking the piece (weight & dirt level). Tap "Min–Max rates?" or ask me how Light, Medium & Heavy are counted for full details.',
        extraHtml: ''
      };
    }

    // 6. Packing / pockets / stains
    if (/pocket|pack|wrap|stain|tear|damage|handover/.test(q)) {
      return {
        text: 'Before garment handover: empty all pockets (zero liability for cash/valuables), check pre-existing wear/stains, and pack or wrap all clothes securely in a bag or cloth.',
        extraHtml: ''
      };
    }

    // 7. Contact / support
    if (/contact|phone|call|whatsapp|number|address|shop|talk|human|नंबर|पता|कॉल|दुकान/.test(q)) {
      return {
        text: 'You can reach Sakura Dry Cleaners (Virat Nagar Phase 2, Panipat) directly on Call / WhatsApp at ' + phone + ' or Instagram @sakuradrycleaner.',
        extraHtml: ''
      };
    }

    return {
      text: 'Sakura Dry Cleaners Support is here to help! Ask about your order status, Upholstery onsite wash, Bean Bag rules, Express 24h delivery, or contact us on WhatsApp at ' + phone + '.',
      extraHtml: ''
    };
  }

  function handleUserQuestion(rawText) {
    var text = String(rawText || '').trim();
    if (!text || isSending) return;

    var offline = (typeof isAppOffline === 'function') ? isAppOffline() : (navigator.onLine === false);
    if (offline) {
      syncOfflineUiState();
      return;
    }

    // Snapshot recent history before pushing current turn
    var recentHist = chatHistory.slice(-6).map(function (m) {
      return { role: m.role === 'user' ? 'user' : 'model', text: m.text };
    });

    chatHistory.push({ role: 'user', text: text });
    isSending = true;
    syncOfflineUiState();

    var proxyUrl = String((typeof state !== 'undefined' && state.settings && state.settings.aiProxyUrl) || '').trim();
    var wantCancelBtns = /cancel|radd/.test(text.toLowerCase());
    var cancelExtra = wantCancelBtns ? buildCancelBoxHtmlIfEligible() : '';

    // Always serve exact Sakura Min-Max / Light-Medium-Heavy pricing policy directly
    if (isMinMaxPricingQuestion(text)) {
      chatHistory.push({
        role: 'bot',
        meta: '✨ Sakura Support • Rate Policy',
        text: MIN_MAX_RATE_POLICY_TEXT,
        extraHtml: cancelExtra
      });
      isSending = false;
      renderChatMessages();
      syncOfflineUiState();
      return;
    }

    if (proxyUrl) {
      var thinkingIdx = chatHistory.length;
      chatHistory.push({ role: 'bot', meta: '✨ Sakura Assistant • Gemini', text: 'Typing...' });
      renderChatMessages();

      fetch(proxyUrl.replace(/\/+$/, ''), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: recentHist,
          context: buildCustomerContextForAi()
        })
      })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (data) {
          var aiReply = String((data && (data.reply || data.text || data.answer)) || '').trim();
          if (aiReply && data.ok !== false && data.source !== 'error') {
            chatHistory[thinkingIdx] = {
              role: 'bot',
              meta: '✨ Sakura Assistant • Gemini',
              text: aiReply,
              extraHtml: cancelExtra
            };
          } else {
            var fb = computeSmartInstantFallback(text);
            chatHistory[thinkingIdx] = {
              role: 'bot',
              meta: '✨ Sakura Support',
              text: fb.text,
              extraHtml: fb.extraHtml || cancelExtra
            };
          }
          isSending = false;
          renderChatMessages();
          syncOfflineUiState();
        })
        .catch(function () {
          var fb = computeSmartInstantFallback(text);
          chatHistory[thinkingIdx] = {
            role: 'bot',
            meta: '✨ Sakura Support',
            text: fb.text,
            extraHtml: fb.extraHtml || cancelExtra
          };
          isSending = false;
          renderChatMessages();
          syncOfflineUiState();
        });
      return;
    }

    // No Worker URL configured yet -> instant smart reply
    var localAns = computeSmartInstantFallback(text);
    chatHistory.push({
      role: 'bot',
      meta: '✨ Sakura Support',
      text: localAns.text,
      extraHtml: localAns.extraHtml || cancelExtra
    });
    isSending = false;
    renderChatMessages();
    syncOfflineUiState();
  }

  function openGeminiSupportChat() {
    if (!chatHistory.length) {
      chatHistory.push({
        role: 'bot',
        meta: '✨ Sakura Assistant • Gemini',
        text: 'Hi! Welcome to Sakura Dry Cleaners Support, powered by Google Gemini. Ask me about your order status, Min–Max / Final rate rules, Upholstery & Bean Bag rules, pre-pickup cancellation, or Express 24h delivery.'
      });
    }
    renderChatMessages();
    syncOfflineUiState();
    if (typeof openModal === 'function') openModal('modal-gemini-support');
    else {
      var m = document.getElementById('modal-gemini-support');
      if (m) m.classList.add('open');
    }
  }

  // Wire form, quick chips & cancel buttons cleanly once
  var formEl = document.getElementById('gemini-chat-form');
  if (formEl) {
    formEl.addEventListener('submit', function (e) {
      e.preventDefault();
      var inp = document.getElementById('gemini-chat-input');
      var val = inp ? inp.value.trim() : '';
      if (!val) return;
      if (inp) inp.value = '';
      handleUserQuestion(val);
    });
  }

  var chipsWrap = document.getElementById('gemini-quick-chips');
  if (chipsWrap) {
    chipsWrap.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-gemini-q]');
      if (!chip || chip.disabled) return;
      handleUserQuestion(chip.getAttribute('data-gemini-q') || chip.textContent);
    });
  }

  var msgsWrap = document.getElementById('gemini-chat-messages');
  if (msgsWrap) {
    msgsWrap.addEventListener('click', function (e) {
      var cBtn = e.target.closest('[data-gemini-cancel-oid]');
      if (!cBtn) return;
      var oid = cBtn.getAttribute('data-gemini-cancel-oid');
      if (!oid) return;
      if (typeof startUndoableCustomerCancel === 'function') {
        startUndoableCustomerCancel(oid);
        chatHistory.push({
          role: 'bot',
          meta: '✨ Sakura Support',
          text: 'Cancel timer started for ' + oid + ' (30 seconds). You can tap Undo Cancel in the Orders tab if you change your mind.'
        });
        renderChatMessages();
      }
    });
  }

  window.addEventListener('online', syncOfflineUiState);
  window.addEventListener('offline', syncOfflineUiState);

  window.openGeminiSupportChat = openGeminiSupportChat;
  window.__SAKURA_CHATBOT_LOADED = true;
})();
