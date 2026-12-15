'use strict';
/* Sakura Dry Cleaners — Customer Support Chatbot (./js/chatbot.js v23)
   Read-Only Reassuring Support Assistant (Powered by Gemini via Cloudflare Proxy + Smart Built-in Fallback)
   Zero private data sent to AI • Cannot modify or cancel orders */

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

function buildSmartLocalSupportReply(userText) {
  var q = String(userText || '').toLowerCase();
  var ph = getSakuraSupportPhone();

  if (/\b(cancel|refund|stop|delete)\b/.test(q)) {
    return 'I completely understand your concern. For active orders, our system locks cancellation once pickup assignment begins so your garments are safely tracked. If your order is still in "Pickup Requested" status, you can use the Cancel button in the Orders tab — otherwise, our Sakura support team has been alerted to review your request personally. You can also reach us directly at ' + ph + '.';
  }
  if (/\b(where|status|track|rider|late|delay|pickup|delivery|time)\b/.test(q)) {
    return 'You are in safe hands! Our Sakura team actively monitors every pickup and delivery in real time. You can check your latest status in the Orders tab, and as soon as a rider is assigned, live tracking appears automatically on your screen. Standard orders are processed with full care, and Express orders follow our 24-hour priority turnaround.';
  }
  if (/\b(express|price|rate|cost|charge|bill|fee|discount)\b/.test(q)) {
    var pct = (state.settings && state.settings.expressSurchargePct != null) ? state.settings.expressSurchargePct : 30;
    var freeKm = (state.settings && state.settings.freeDeliveryKm != null) ? state.settings.freeDeliveryKm : 1;
    return 'All item rates are listed cleanly on the Home tab. Doorstep pickup & delivery is free within ' + freeKm + ' km of Sakura Dry Cleaners. Express 24-hour priority delivery carries a ' + pct + '% surcharge (minimum ₹50), and your official bill is uploaded right inside your Orders tab once garments are checked.';
  }
  if (/\b(stain|wash|dry clean|iron|fabric|silk|wool|damage|pack|bag|pocket)\b/.test(q)) {
    return 'Before handing over garments, please empty all pockets and pack or wrap your clothes in a bag or cloth. If any garment has delicate embroidery, color-bleed risk, or stubborn stains, mention it in the pickup note — our specialists inspect every piece carefully before cleaning.';
  }
  if (/\b(contact|call|phone|whatsapp|human|agent|support|help|talk)\b/.test(q)) {
    return 'Our Sakura Dry Cleaners support team is always here to help! While I assist you here, you can also call or WhatsApp our counter directly at ' + ph + ' for immediate assistance from a team member.';
  }
  return 'Thank you for reaching out to Sakura Dry Cleaners! Your message is noted — our support team is here to make sure your order goes smoothly. You can ask me about order tracking, cancellation policy, Express 24-hour delivery, rates, or garment care, or call/WhatsApp our team anytime at ' + ph + '.';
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
        contactRow +
      '</div>'
    );
  }).join('') + (sakuraChatBusy
    ? '<div class="gemini-msg bot"><div class="gemini-msg-meta">✨ Sakura Assistant • Gemini</div><div style="color:var(--muted);font-weight:700;">Typing a response...</div></div>'
    : '');

  try { box.scrollTop = box.scrollHeight; } catch (e) {}
}

function sendGeminiSupportMessage(rawText) {
  var text = String(rawText || '').trim();
  if (!text || sakuraChatBusy) return;

  sakuraChatHistory.push({ role: 'user', text: text });
  if (sakuraChatHistory.length > 24) sakuraChatHistory = sakuraChatHistory.slice(-24);
  sakuraChatBusy = true;
  renderGeminiChatMessages();

  var proxyUrl = (state.settings && state.settings.aiProxyUrl) ? String(state.settings.aiProxyUrl).trim() : '';
  var wantsContact = /\b(cancel|refund|contact|call|phone|whatsapp|human|agent|support|complaint|damage|late|missing)\b/i.test(text);

  function finishReply(replyText, viaGemini) {
    sakuraChatBusy = false;
    sakuraChatHistory.push({
      role: 'bot',
      text: String(replyText || '').trim() || buildSmartLocalSupportReply(text),
      viaGemini: !!viaGemini,
      showContact: wantsContact
    });
    renderGeminiChatMessages();
  }

  if (!proxyUrl || isAppOffline()) {
    setTimeout(function () {
      finishReply(buildSmartLocalSupportReply(text), false);
    }, 450);
    return;
  }

  // Send ONLY the generic chat message + short recent chat context (NEVER phone/address/personal data!)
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
      shopPhone: getSakuraSupportPhone()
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
        finishReply(buildSmartLocalSupportReply(text), false);
      }
    })
    .catch(function () {
      clearTimeout(timer);
      finishReply(buildSmartLocalSupportReply(text), false);
    });
}

function openGeminiSupportChat() {
  if (!sakuraChatHistory.length) {
    sakuraChatHistory.push({
      role: 'bot',
      text: 'Hi! Welcome to Sakura Dry Cleaners Support, powered by Google Gemini. You are in safe hands — ask me anything about your order status, Express 24h delivery, rates, or garment care while our Sakura support team stays ready to assist you.',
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
      if (!btn) return;
      sendGeminiSupportMessage(btn.getAttribute('data-gemini-q'));
    });
  }
})();

window.__SAKURA_CHATBOT_LOADED = true;
