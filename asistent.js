/*
 * Asistentul MoreLeads pe site (bulina de chat din colț). Se pune în head-ul site-ului:
 *   <script src="https://crm.moreleads.ro/asistent.js" data-key="CHEIA" async></script>
 * Aspectul bulinei (iconița chat / dots / robot, colorată / albă) se alege în CRM, la asistent. Pe site se mai pot pune
 * data-icon="…" și data-bubble="light", care trec peste ce e în CRM (Nicu, 1 dec.: Reflektour „negru pe alb”).
 * Salutul poate avea traduceri pe rânduri „ru: …” (alese după limba paginii); rândul „vă sunăm noi” de sus se pornește
 * în CRM (call_bar) și trimite numărul direct ca lead (Nicu, 2 dec.: „ca la Jivo”).
 * Vorbește cu funcția `site-chat` din CRM (Claude). Stilurile stau într-un Shadow DOM, ca să nu atingă site-ul.
 * Conversația rămâne în browserul vizitatorului (localStorage), ca să continue de pe altă pagină.
 * Textele pe limbi (salut, rândul de sub nume, „vă sunăm noi”, câmpul de scris), după câte secunde apare salutul, prefixul
 * și cât de sus stă butonul vin tot din CRM (Nicu, 2 dec.: „să pot seta absolut tot de aici”).
 * Documentul (19 dec., Pretora; doar la asistenții cu „Primește documente”, deocamdată pe paginile în română): omul încarcă
 * poza sau PDF-ul unei scrisori, funcția `site-doc` o explică pe scurt, după câteva întrebări chatul cere numele și numărul.
 * Fișierele stau doar în memoria paginii și pleacă spre echipă abia când omul își lasă numărul.
 * Previzualizarea din CRM (public/asistent-previzualizare.html, data-preview) e chiar acest fișier: primește setările
 * nesalvate prin postMessage, nu întreabă funcția, nu ține minte nimic și nu trimite nimic.
 */
(function () {
  "use strict";
  var script = document.currentScript || document.querySelector('script[src*="asistent.js"][data-key], script[src*="asistent.js"][data-preview]');
  if (!script || window.__moreleadsAssistant) return;
  window.__moreleadsAssistant = true;
  var KEY = script.getAttribute("data-key") || "";
  var PREVIEW = script.hasAttribute("data-preview");
  var ICON_ATTR = script.getAttribute("data-icon");
  var BUBBLE_ATTR = script.getAttribute("data-bubble");
  // iconița „dots” are punctele separate (clasele d1–d3), ca să clipească pe rând ca la lucide-animated.com
  var ICONS = { chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>', dots: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path class="d1" d="M8 12h.01"/><path class="d2" d="M12 12h.01"/><path class="d3" d="M16 12h.01"/>', robot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>', headset: '<path d="M3 11h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Zm0 0a9 9 0 1 1 18 0m0 0v5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3Z"/><path d="M21 16v2a4 4 0 0 1-4 4h-5"/>', sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/>' };
  // „photo” = butonul e poza asistentului (punct verde, bulă mică de chat); fără poză devine „chat”
  var ICON = ICONS[ICON_ATTR] || ICON_ATTR === "photo" ? ICON_ATTR : "chat";
  var LIGHT_BUBBLE = BUBBLE_ATTR === "light";
  // colțul: din CRM (bubble_side) sau data-side="left" pe site
  var SIDE_ATTR = script.getAttribute("data-side");
  var LEFT = SIDE_ATTR === "left";
  var API = script.getAttribute("data-api") || "https://uarmqqfugpitwtyorpun.supabase.co/functions/v1/site-chat";
  var DOC_API = script.getAttribute("data-doc-api") || API.replace(/site-chat$/, "site-doc");
  if (!PREVIEW && !/^[0-9a-f]{32}$/.test(KEY)) return;

  // Limba paginii: din <html lang>; multe site-uri Tilda nu o au (statiunibalneare.md, 2 dec.), așa că atunci o ghicim
  // din textul paginii (chirilică → rusă, diacritice românești → română) și abia la urmă din limba browserului.
  function guessLang() {
    var text = ((document.title || "") + " " + (document.body ? document.body.innerText || "" : "")).slice(0, 5000);
    var cyr = (text.match(/[а-яё]/gi) || []).length;
    var lat = (text.match(/[a-z]/gi) || []).length;
    if (cyr > 40 && cyr > lat) return "ru";
    if (/[ăâîșțşţ]/i.test(text)) return "ro";
    return (navigator.language || "ro").slice(0, 2).toLowerCase();
  }
  var lang = (document.documentElement.lang || navigator.language || "ro").slice(0, 2).toLowerCase();
  var T = {
    ro: { name: "Asistent", placeholder: "Scrieți un mesaj…", send: "Trimite", open: "Deschide chatul", close: "Închide", online: "Răspunde imediat", hello: "Bună ziua! Cu ce vă pot ajuta?", error: "Mesajul nu a ajuns. Încercați din nou.", call: "Lăsați numărul și vă sunăm noi", callMsg: "Vă rog să mă sunați: ", callBad: "Scrieți numărul complet.", label: "Scrieți-ne" },
    ru: { name: "Ассистент", placeholder: "Напишите сообщение…", send: "Отправить", open: "Открыть чат", close: "Закрыть", online: "Отвечает сразу", hello: "Здравствуйте! Чем могу помочь?", error: "Сообщение не дошло. Попробуйте ещё раз.", call: "Оставьте номер — мы вам перезвоним", callMsg: "Перезвоните мне, пожалуйста: ", callBad: "Напишите номер полностью.", label: "Напишите нам" },
    en: { name: "Assistant", placeholder: "Write a message…", send: "Send", open: "Open chat", close: "Close", online: "Replies instantly", hello: "Hello! How can I help you?", error: "The message didn't go through. Please try again.", call: "Leave your number and we'll call you", callMsg: "Please call me: ", callBad: "Please write the full number.", label: "Chat with us" },
    de: { name: "Assistent", placeholder: "Nachricht schreiben…", send: "Senden", open: "Chat öffnen", close: "Schließen", online: "Antwortet sofort", hello: "Guten Tag! Wie kann ich Ihnen helfen?", error: "Die Nachricht kam nicht an. Bitte erneut versuchen.", call: "Nummer hinterlassen, wir rufen Sie an", callMsg: "Bitte rufen Sie mich an: ", callBad: "Bitte die vollständige Nummer eingeben.", label: "Schreiben Sie uns" },
    it: { name: "Assistente", placeholder: "Scrivi un messaggio…", send: "Invia", open: "Apri la chat", close: "Chiudi", online: "Risponde subito", hello: "Buongiorno! Come posso aiutarla?", error: "Il messaggio non è arrivato. Riprovi.", call: "Lasci il numero e la richiamiamo", callMsg: "Mi chiami, per favore: ", callBad: "Scriva il numero completo.", label: "Scrivici" },
    es: { name: "Asistente", placeholder: "Escriba un mensaje…", send: "Enviar", open: "Abrir el chat", close: "Cerrar", online: "Responde al instante", hello: "¡Hola! ¿En qué puedo ayudarle?", error: "El mensaje no llegó. Inténtelo de nuevo.", call: "Deje su número y le llamamos", callMsg: "Llámenme, por favor: ", callBad: "Escriba el número completo.", label: "Escríbanos" },
    fr: { name: "Assistant", placeholder: "Écrivez un message…", send: "Envoyer", open: "Ouvrir le chat", close: "Fermer", online: "Répond tout de suite", hello: "Bonjour ! Comment puis-je vous aider ?", error: "Le message n'est pas arrivé. Réessayez.", call: "Laissez votre numéro, on vous rappelle", callMsg: "Rappelez-moi, s'il vous plaît : ", callBad: "Écrivez le numéro complet.", label: "Écrivez-nous" },
  };
  // textele documentului, doar pentru limbile în care știe să explice (DOC_TEXT în _shared/site-doc.ts)
  var D = {
    ro: {
      start: "Trimiteți documentul", again: "Trimiteți din nou, cu toate paginile", hint: "Poză sau PDF. Vi-l explic pe scurt, gratuit.", attach: "Adaugă un document",
      title: "Documentul dumneavoastră", more: "Adaugă o pagină", remove: "Scoate", page: "Pagina", send: "Trimite documentul",
      consent: "Sunt de acord ca documentul să fie citit automat, cu inteligență artificială, ca să-mi fie explicat. Explicația rămâne salvată în conversație; fișierul ajunge la echipă numai dacă îmi las numărul.",
      needConsent: "Bifați acordul ca să putem citi documentul.", format: "Alegeți o poză (JPG, PNG) sau un PDF.", size: "Fișierele sunt prea mari. Trimiteți poze sau un PDF mai mic.", many: "Cel mult 12 fișiere.",
      reading: "Citesc documentul, durează până la jumătate de minut…", error: "Documentul nu a ajuns. Încercați din nou.",
      detail: "Vreau explicația detaliată", cardTitle: "Un coleg vă scrie pe WhatsApp", cardHint: "Cu informații detaliate despre document.", name: "Numele", phone: "Numărul de WhatsApp", go: "Trimite", needName: "Scrieți numele.", needPhone: "Scrieți numărul complet.",
      preview: "(Previzualizare) Aici omul alege poza sau PDF-ul documentului, iar asistentul îl explică pe scurt.",
    },
  };
  // bulina spune „documentul” la orice fel de document (Nicu, 19 dec.: și pe pretora.de); un fel cu alte texte își pune aici doar ce diferă
  var DK = {};
  var t = T[lang] || T.en;
  function settleLang() {
    if (document.documentElement.lang) return;
    lang = guessLang();
    t = T[lang] || T.en;
  }

  var store = "moreleads-chat-" + KEY;
  var state = null;
  if (!PREVIEW)
    try {
      state = JSON.parse(localStorage.getItem(store) || "null");
    } catch (e) {
      state = null;
    }
  if (!state || typeof state !== "object") state = {};
  if (!state.visitor) state.visitor = "v" + Math.random().toString(36).slice(2) + Date.now().toString(36);

  // De unde a intrat omul (reclama), ca la formularele Panou: utm_* / fbclid / gclid din prima vizită cu ele, 30 de zile.
  // Pe paginile Panou folosim și ce a ținut minte formularul (ml_attr); pe Tilda, cookie-ul TILDAUTM.
  var AD_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid", "gbraid", "wbraid", "ttclid"];
  function readStored(name) {
    try {
      var a = JSON.parse(localStorage.getItem(name) || "null");
      if (a && a.exp > Date.now() && a.v) return a.v;
    } catch (e) {}
    return null;
  }
  function adSource() {
    var q = new URLSearchParams(location.search), now = {}, any = false;
    AD_KEYS.forEach(function (k) {
      var x = q.get(k);
      if (x) {
        now[k] = x.slice(0, 200);
        any = true;
      }
    });
    if (any) {
      now.landing = location.pathname;
      try {
        localStorage.setItem("mla_attr", JSON.stringify({ v: now, exp: Date.now() + 30 * 864e5 }));
      } catch (e) {}
      return now;
    }
    var kept = readStored("mla_attr") || readStored("ml_attr");
    if (kept) return kept;
    var tilda = document.cookie.match(/(?:^|; )TILDAUTM=([^;]*)/);
    if (tilda) {
      var out = {};
      try {
        decodeURIComponent(tilda[1]).split("|||").forEach(function (part) {
          var i = part.indexOf("=");
          if (i > 0 && AD_KEYS.indexOf(part.slice(0, i)) >= 0) out[part.slice(0, i)] = part.slice(i + 1).slice(0, 200);
        });
      } catch (e) {}
      return out;
    }
    return {};
  }
  var AD = PREVIEW ? {} : adSource();

  // Leadul din chat se numără ca unul din formular: același „Lead” în Meta Pixel, GA4 / Google Ads, TikTok și dataLayer.
  function trackLead() {
    var id = "chat-" + (state.chat || Date.now());
    var ads = window.__ML && window.__ML.ads;
    try {
      if (window.fbq) window.fbq("track", "Lead", {}, { eventID: id });
    } catch (e) {}
    try {
      if (window.gtag) {
        window.gtag("event", "generate_lead", { lead_id: id });
        if (ads) window.gtag("event", "conversion", { send_to: ads, transaction_id: id });
      }
    } catch (e) {}
    try {
      if (window.ttq) window.ttq.track("SubmitForm", {}, { event_id: id });
    } catch (e) {}
    (window.dataLayer = window.dataLayer || []).push({ event: "ml_lead", lead_id: id, ml_form: "Asistent pe site" });
  }
  if (!Array.isArray(state.messages)) state.messages = [];
  var save = function () {
    if (PREVIEW) return;
    try {
      localStorage.setItem(store, JSON.stringify({ visitor: state.visitor, chat: state.chat || null, messages: state.messages.slice(-60), opened: state.opened, leadTracked: !!state.leadTracked, callDone: !!state.callDone, doc: state.doc || null }));
    } catch (e) {
      /* fereastră privată: conversația ține cât pagina */
    }
  };

  var config = { name: "Asistent", greeting: "", color: "#4f46e5", avatar: "", call: false, texts: {}, delay: 5, offset: 0, prefix: "", launcher: {}, documents: false, docKind: "de" };

  /** Textul ales în CRM pentru limba paginii (texts.ro.online…), altfel cel al widgetului. */
  function tx(key) {
    var own = config.texts && config.texts[lang];
    var value = own && typeof own[key] === "string" ? own[key].trim() : "";
    return value || t[key];
  }

  /**
   * Salutul în limba paginii: cel din CRM pentru limba asta (texts.ru.greeting), altfel salutul vechi `greeting` (cu
   * rânduri „ru: …” ca traduceri), altfel salutul widgetului.
   */
  function greetingFor(raw) {
    var own = config.texts && config.texts[lang];
    if (own && typeof own.greeting === "string" && own.greeting.trim()) return own.greeting.trim();
    var base = [], by = {};
    String(raw || "").split("\n").forEach(function (line) {
      var m = /^\s*(ro|ru|en|de|it|es|fr):\s*(.+)$/.exec(line);
      if (m) by[m[1]] = m[2].trim();
      else base.push(line);
    });
    return by[lang] || base.join("\n").trim() || t.hello;
  }

  // prefixul țării în rândul „vă sunăm noi”: data-prefix="+373" pe site, altfel cel din CRM, altfel după domeniu
  // (.md → +373); fix în stânga câmpului, ca la JivoChat, cu un model de număr gri după el
  var PREFIXES = { md: "+373", ro: "+40", de: "+49", at: "+43", ch: "+41", ua: "+380", it: "+39", es: "+34", fr: "+33" };
  var PREFIX = "";
  var SAMPLE = "000 000 000";
  function settlePrefix(domain) {
    PREFIX = (script.getAttribute("data-prefix") || config.prefix || PREFIXES[String(domain || "").split(".").pop()] || "").trim();
    SAMPLE = { "+373": "00 000 000", "+40": "700 000 000", "+49": "151 2345 6789" }[PREFIX] || "000 000 000";
  }

  /** Textul de pe culoarea site-ului: închis pe culori deschise (lime, galben), alb pe cele închise. */
  function inkOn(hex) {
    var n = parseInt(hex.slice(1), 16);
    var lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    return lum > 0.62 ? "#10201c" : "#ffffff";
  }
  var host = document.createElement("div");
  host.style.cssText = "position:fixed;z-index:2147483647;right:0;bottom:0;width:0;height:0;";
  var root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  /** Textul unui mesaj: linkuri și telefoane clicabile, rânduri păstrate; nimic din HTML-ul mesajului. */
  function render(text) {
    return escapeHtml(text)
      .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
      .replace(/(^|[\s(])(\+?\d[\d\s().-]{7,}\d)/g, function (m, pre, num) {
        // o dată („21.12.2026”) sau un șir prea scurt / lung nu e telefon
        var digits = num.replace(/\D/g, "").length;
        if (digits < 9 || digits > 15 || /\d{1,2}\.\s?\d{1,2}\.\s?\d{4}/.test(num)) return m;
        return pre + '<a href="tel:' + num.replace(/[^\d+]/g, "") + '">' + num + "</a>";
      })
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/\n/g, "<br>");
  }

  var dotsTimer = null;
  function build() {
    var c = config.color || "#4f46e5";
    // butonul ridicat cu `offset` pixeli (site-uri cu butoanele lor jos): salutul și chatul urcă la fel
    var off = config.offset || 0;
    var up = function (n) {
      return n + off + "px";
    };
    var ink = inkOn(c);
    var soft = ink === "#ffffff" ? "rgba(255,255,255,.22)" : "rgba(0,0,0,.1)";
    // butonul din colț, cum e ales în CRM (Nicu, 2 dec.: „să fie cât mai setabil”): mărimea, forma, punctul verde,
    // iconița mică de pe poză, textul de lângă el; salutul și chatul stau deasupra lui, oricât de mare e
    var L = config.launcher;
    var photo = ICON === "photo";
    var S = ({ s: 52, m: 60, l: 68 }[L.size] || 60) + (photo ? 2 : 0);
    var square = L.shape === "square";
    var R = square ? Math.round(S * 0.32) + "px" : "50%";
    var above = 20 + S + 12;
    var aboveP = 16 + S + 10;
    var I = Math.round(S * 0.47);
    root.innerHTML =
      "<style>" +
      ":host{all:initial}" +
      "*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}" +
      ".bubble{position:fixed;right:20px;bottom:" + up(20) + ";width:" + S + "px;height:" + S + "px;border-radius:" + R + ";border:0;cursor:pointer;background:" + c + ";color:" + ink + ";display:flex;align-items:center;justify-content:center;box-shadow:0 8px 24px rgba(0,0,0,.22);transition:transform .16s ease-out}" +
      ".bubble:hover{transform:scale(1.05)}.bubble:active{transform:scale(.96)}" +
      ".bubble svg{width:" + I + "px;height:" + I + "px}" +
      // „dots”: la fel ca animația de pe lucide-animated.com (1,5 s, punctele pe rând, de două ori)
      "@keyframes vd1{0%,20%,50%,70%,100%{opacity:1}10%,60%{opacity:0}}" +
      "@keyframes vd2{0%,30%,50%,80%,100%{opacity:1}10%,20%,60%,70%{opacity:0}}" +
      "@keyframes vd3{0%,40%,50%,90%,100%{opacity:1}10%,30%,60%,80%{opacity:0}}" +
      ".bubble.play .d1{animation:vd1 1.5s linear}.bubble.play .d2{animation:vd2 1.5s linear}.bubble.play .d3{animation:vd3 1.5s linear}" +
      // „chat” (bula pătrată): se clatină puțin și crește ușor, ca la lucide-animated.com (0,5 s)
      "@keyframes vwig{0%{transform:rotate(0) scale(1)}30%{transform:rotate(-7deg) scale(1.05)}70%{transform:rotate(7deg) scale(1.05)}100%{transform:rotate(0) scale(1)}}" +
      ".bubble svg{transform-origin:50% 50%}.bubble.play .wig{animation:vwig .5s ease-in-out}" +
      "@media (prefers-reduced-motion:reduce){.bubble.play path,.bubble.play .wig{animation:none}}" +
      ".dot{position:absolute;top:3px;right:3px;width:14px;height:14px;border-radius:50%;background:#ef4444;border:2px solid #fff;font-size:0;color:#fff;text-align:center}" +
      ".teaser{position:fixed;right:20px;bottom:" + up(above) + ";max-width:260px;background:#fff;color:#111;border-radius:16px;padding:12px 34px 12px 14px;font-size:14px;line-height:1.4;box-shadow:0 8px 28px rgba(0,0,0,.16);cursor:pointer;animation:in .25s ease-out}" +
      ".bubble .on{position:absolute;z-index:2;right:" + (square ? -3 : 0) + "px;bottom:" + (square ? -3 : 2) + "px;width:15px;height:15px;border-radius:50%;background:#22c55e;border:2.5px solid #fff}" +
      ".label{position:fixed;right:" + (20 + S + 10) + "px;bottom:" + up(20 + Math.round(S / 2) - 17) + ";height:34px;padding:0 15px;border-radius:17px;background:#fff;color:#111;font-size:14px;font-weight:600;display:flex;align-items:center;white-space:nowrap;cursor:pointer;border:0;box-shadow:0 6px 20px rgba(0,0,0,.14),0 0 0 1px rgba(0,0,0,.05);animation:in .25s ease-out}" +
      ".teaser .x{position:absolute;top:6px;right:8px;border:0;background:none;color:#888;font-size:18px;cursor:pointer;line-height:1}" +
      ".panel{position:fixed;right:20px;bottom:" + up(above) + ";width:370px;height:min(580px,calc(100vh - " + up(above + 28) + "));background:#fff;color:#111;border-radius:20px;box-shadow:0 16px 48px rgba(0,0,0,.24);display:flex;flex-direction:column;overflow:hidden;animation:in .2s ease-out}" +
      "@keyframes in{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}" +
      ".head{background:" + c + ";color:" + ink + ";padding:14px 16px;display:flex;align-items:center;gap:10px}" +
      ".avatar{width:42px;height:42px;border-radius:50%;background:" + soft + ";display:flex;align-items:center;justify-content:center;font-weight:700;font-size:16px;flex-shrink:0;overflow:hidden}" +
      ".avatar img,.teaser img{width:100%;height:100%;object-fit:cover;display:block}" +
      ".teaser.photo{padding-left:58px;min-height:60px}.teaser .pic{position:absolute;left:10px;top:10px;width:40px;height:40px;border-radius:50%;overflow:hidden}" +
      ".who{flex:1;min-width:0}.who b{display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".who span{font-size:12px;opacity:.85}.who span:before{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;background:#4ade80;margin-right:5px}" +
      ".close{border:0;background:" + soft + ";color:" + ink + ";width:32px;height:32px;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;flex-shrink:0}" +
      ".close svg{width:16px;height:16px;display:block}" +
      ".list{flex:1;overflow-y:auto;padding:16px 14px;display:flex;flex-direction:column;gap:8px;background:#f7f7f9}" +
      ".msg{max-width:84%;padding:9px 13px;border-radius:16px;font-size:14px;line-height:1.45;overflow-wrap:anywhere}" +
      ".msg a{color:inherit;text-decoration:underline}" +
      ".bot{align-self:flex-start;background:#fff;border:1px solid #ececf0;border-bottom-left-radius:5px}" +
      ".me{align-self:flex-end;background:" + c + ";color:" + ink + ";border-bottom-right-radius:5px}" +
      ".typing{align-self:flex-start;background:#fff;border:1px solid #ececf0;border-radius:16px;padding:12px 14px;display:flex;gap:4px}" +
      ".typing i{width:7px;height:7px;border-radius:50%;background:#aaa;animation:b 1s infinite}.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}" +
      "@keyframes b{0%,60%,100%{opacity:.3;transform:none}30%{opacity:1;transform:translateY(-3px)}}" +
      ".err{align-self:center;font-size:12px;color:#b91c1c}" +
      ".form{display:flex;gap:8px;padding:10px;border-top:1px solid #ececf0;background:#fff}" +
      // rândul „vă sunăm noi” (ca la JivoChat): sub bara de sus, câmpul cu prefixul țării și săgeata
      ".call{position:relative;padding:12px 14px;background:#f4f5f7;border-bottom:1px solid #ececf0}" +
      ".call p{margin:0 26px 8px 0;font-size:13px;font-weight:600;color:#111;line-height:1.3}" +
      ".call form{display:flex;border:1.5px solid " + c + ";border-radius:12px;overflow:hidden;background:#fff}" +
      ".call input{flex:1;min-width:0;border:0;outline:none;padding:10px 12px;font-size:15px;color:#111;background:#fff;font-variant-numeric:tabular-nums}" +
      ".call input::placeholder{color:#b4b4bc}.call .pre+input{padding-left:6px}" +
      ".call .pre{display:flex;align-items:center;padding-left:12px;font-size:15px;color:#111;font-variant-numeric:tabular-nums;cursor:text}" +
      ".call .go{width:46px;border:0;background:" + c + ";color:" + ink + ";cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0}" +
      ".call .go svg{width:18px;height:18px}" +
      ".call .hide{position:absolute;top:7px;right:8px;width:26px;height:26px;border:0;background:none;color:#888;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}" +
      ".call .hide svg{width:14px;height:14px}" +
      ".call small{display:block;margin-top:6px;color:#b91c1c;font-size:12px}" +
      ".form textarea{flex:1;resize:none;border:1px solid #e2e2e8;border-radius:14px;padding:10px 12px;font-size:14px;line-height:1.35;max-height:110px;outline:none;color:#111;background:#fff;overflow-y:hidden;scrollbar-width:thin}" +
      ".form textarea:focus{border-color:" + (ink === "#ffffff" ? "#9a9aa3" : "#10201c") + "}" +
      ".send{width:42px;height:42px;border-radius:50%;border:0;background:" + c + ";color:" + ink + ";cursor:pointer;flex-shrink:0;align-self:flex-end;display:flex;align-items:center;justify-content:center}" +
      ".send:disabled{opacity:.45;cursor:default}.send svg{width:18px;height:18px}" +
      // documentul: butonul de sub salut, agrafa, sertarul de jos (fișierele sau formularul pentru număr)
      ".cta{align-self:flex-start;display:flex;align-items:center;gap:10px;max-width:84%;padding:11px 15px 11px 12px;border:1.5px solid " + c + ";border-radius:14px;background:#fff;color:#111;cursor:pointer;text-align:left;font-size:14px;line-height:1.3;transition:transform .16s ease-out}" +
      ".cta:active,.main:active{transform:scale(.98)}.cta b{display:block;font-weight:600}.cta small{display:block;font-size:12.5px;color:#5f5f69;margin-top:1px}" +
      ".cta svg{width:20px;height:20px;flex-shrink:0;color:" + (ink === "#ffffff" ? c : "#111") + "}" +
      ".clip{width:42px;height:42px;border:0;border-radius:50%;background:none;color:#5f5f69;cursor:pointer;flex-shrink:0;align-self:flex-end;display:flex;align-items:center;justify-content:center;padding:0}.clip:hover{background:#f1f1f4}.clip:disabled{opacity:.4;cursor:default}.clip svg{width:20px;height:20px}" +
      ".clip+textarea{margin-left:-4px}" +
      ".typing span{font-size:13px;color:#5f5f69;margin-left:6px;line-height:1.35}.typing.doc{align-items:center;max-width:84%}.typing.doc i{flex-shrink:0}" +
      ".tray{position:relative;padding:14px;border-top:1px solid #ececf0;background:#fff;max-height:70%;overflow-y:auto}" +
      ".tray h3{margin:0 34px 2px 0;font-size:15px;font-weight:600;color:#111;line-height:1.3}.tray p{margin:0 0 10px;font-size:13px;color:#5f5f69;line-height:1.4}" +
      ".tray .hide{position:absolute;top:8px;right:8px;width:32px;height:32px;border:0;border-radius:50%;background:none;color:#5f5f69;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}.tray .hide svg{width:15px;height:15px}" +
      ".files{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 12px;padding:0;list-style:none}.files li{position:relative;width:64px;height:80px;border:1px solid #e2e2e8;border-radius:10px;background:#f7f7f9;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;color:#5f5f69}" +
      ".files img{width:100%;height:100%;object-fit:cover;border-radius:9px;display:block}" +
      ".files .rm{position:absolute;top:-8px;right:-8px;width:28px;height:28px;border:0;background:none;padding:4px;cursor:pointer}.files .rm span{display:flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;background:#111;color:#fff}.files .rm svg{width:10px;height:10px}" +
      ".files .add{width:64px;height:80px;border:1.5px dashed #b4b4bc;border-radius:10px;background:none;color:#5f5f69;font-size:12px;line-height:1.25;cursor:pointer;padding:4px}" +
      ".chk{display:flex;gap:9px;align-items:flex-start;font-size:13px;line-height:1.4;color:#33333b;cursor:pointer;margin-bottom:12px}.chk input{width:20px;height:20px;margin:0;flex-shrink:0;accent-color:" + (ink === "#ffffff" ? c : "#111") + "}" +
      ".main{width:100%;min-height:44px;border:0;border-radius:12px;background:" + c + ";color:" + ink + ";font-size:15px;font-weight:600;cursor:pointer;padding:10px 14px;transition:transform .16s ease-out}.main:disabled{opacity:.5;cursor:default}" +
      ".tray label.fld{display:block;font-size:13px;font-weight:600;color:#111;margin-bottom:10px}.tray label.fld input{display:block;width:100%;margin-top:4px;border:1px solid #cfcfd7;border-radius:10px;padding:10px 12px;font-size:16px;font-weight:400;color:#111;background:#fff;outline:none}.tray label.fld input:focus{border-color:" + (ink === "#ffffff" ? c : "#111") + "}" +
      ".tray .bad{margin:0 0 10px;color:#b91c1c;font-size:13px}.tray .bad:empty{display:none}" +
      ".cta:focus-visible,.clip:focus-visible,.main:focus-visible,.add:focus-visible,.rm:focus-visible,.tray .hide:focus-visible,.chk input:focus-visible{outline:2px solid " + (ink === "#ffffff" ? c : "#111") + ";outline-offset:2px}" +
      "@media (max-width:480px){.panel{left:0;right:0;top:0;bottom:auto;width:100%;height:100dvh;max-height:none;border-radius:0;animation:none}.form textarea{font-size:16px}.call input,.call .pre{font-size:16px}.msg{font-size:15px}.bubble{right:16px;bottom:" + up(16) + "}.teaser{right:16px;bottom:" + up(aboveP) + "}.label{right:" + (16 + S + 8) + "px}}" +
      (LEFT
        ? ".bubble{right:auto;left:20px}.teaser{right:auto;left:20px}.panel{right:auto;left:20px}.dot{right:auto;left:3px}.label{right:auto;left:" + (20 + S + 10) + "px}" +
          "@media (max-width:480px){.bubble{right:auto;left:16px}.teaser{right:auto;left:16px}.panel{left:0;right:0}.label{right:auto;left:" + (16 + S + 8) + "px}}"
        : "") +
      (LIGHT_BUBBLE
        ? ".bubble{background:#fff;color:" + c + ";box-shadow:0 6px 20px rgba(0,0,0,.16),0 0 0 1px rgba(0,0,0,.06)}" +
          ".head{background:#fff;color:#111;border-bottom:1px solid #ececf0}.head .avatar{background:#f1f1f4;color:#111}" +
          ".head .close{background:#f1f1f4;color:#111}.head .close:hover{background:#e6e6ea}"
        : "") +
      (ICON === "photo"
        ? // butonul cu poza (Nicu, 2 dec., varianta B): inel alb și umbră moale în straturi (fără inel în culoare: pe fundal
          // deschis arăta greoi), o umbră fină în interiorul pozei pentru volum, punct verde, bulă de chat sus în dreapta, care
          // dispare cât chatul e deschis (fără × pe poză); mesajul nou = „1” roșu peste bulă; din când în când un inel care se stinge
          ".bubble.photo{padding:0;background:#fff;color:" + ink + ";box-shadow:0 0 0 3px #fff,0 1px 2px rgba(0,0,0,.12),0 8px 18px -6px rgba(0,0,0,.28),0 20px 36px -16px rgba(0,0,0,.3);transition:transform .22s cubic-bezier(.23,1,.32,1)}" +
          ".bubble.photo:hover{transform:translateY(-2px) scale(1.04)}.bubble.photo:active{transform:scale(.96)}" +
          ".bubble.photo img{width:100%;height:100%;border-radius:inherit;object-fit:cover;display:block}" +
          ".bubble.photo:after{content:'';position:absolute;inset:0;border-radius:inherit;z-index:1;pointer-events:none;box-shadow:inset 0 0 0 1px rgba(0,0,0,.06),inset 0 -10px 16px -12px rgba(0,0,0,.35),inset 0 8px 14px -12px rgba(255,255,255,.5)}" +
          ".bubble.photo .tag{position:absolute;z-index:2;right:-9px;top:-7px;width:26px;height:26px;border-radius:50%;background:" + c + ";color:" + ink + ";display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2.5px #fff,0 2px 6px rgba(0,0,0,.2);transition:opacity .18s ease,transform .22s cubic-bezier(.23,1,.32,1)}" +
          ".bubble.photo .tag svg{width:14px;height:14px}" +
          ".bubble.photo.open .tag{opacity:0;transform:scale(.6)}" +
          ".bubble.photo:before{content:'';position:absolute;inset:-5px;border-radius:" + (square ? Math.round(S * 0.32) + 5 + "px" : "50%") + ";border:2px solid " + c + ";opacity:0;pointer-events:none}" +
          "@keyframes vping{0%{opacity:.6;transform:scale(1)}100%{opacity:0;transform:scale(1.32)}}" +
          ".bubble.photo.play:before{animation:vping 1.4s cubic-bezier(.23,1,.32,1)}" +
          ".bubble.photo .dot{top:-7px;right:-9px;left:auto;width:26px;height:26px;border:2.5px solid #fff;font:700 12px/21px -apple-system,'Segoe UI',Roboto,Arial,sans-serif;z-index:3}" +
          "@media (prefers-reduced-motion:reduce){.bubble.photo.play:before{animation:none}}"
        : "") +
      // previzualizarea se redesenează la fiecare literă scrisă în CRM: fără animația de intrare, ca să nu clipească
      (quiet ? ".panel,.teaser{animation:none}" : "") +
      "</style>" +
      (photo
        ? '<button class="bubble photo" aria-label="' + escapeHtml(t.open) + '"><img alt="" src="' + config.avatar + '">' + (L.online ? '<span class="on"></span>' : "") + (ICONS[L.badge] ? '<span class="tag"><svg class="wig" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + ICONS[L.badge] + "</svg></span>" : "") + "</button>"
        : '<button class="bubble" aria-label="' + escapeHtml(t.open) + '"><svg class="' + (ICON === "chat" ? "wig" : "") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICONS[ICON] + "</svg>" + (L.online ? '<span class="on"></span>' : "") + "</button>") +
      (L.label ? '<button class="label" type="button">' + escapeHtml(tx("label")) + "</button>" : "");
    // iconița se mișcă la trecerea mouse-ului și singură, din când în când, cât timp chatul e închis
    var bubbleEl = root.querySelector(".bubble");
    function playDots() {
      if (!L.motion || ICON === "robot" || state.opened) return;
      bubbleEl.classList.remove("play");
      void bubbleEl.offsetWidth; // repornește animația
      bubbleEl.classList.add("play");
    }
    bubbleEl.addEventListener("mouseenter", playDots);
    setTimeout(playDots, 1200);
    if (dotsTimer) clearInterval(dotsTimer);
    dotsTimer = setInterval(playDots, 8000);
    root.querySelector(".bubble").addEventListener("click", function () {
      state.opened ? closePanel() : openPanel();
    });
    var label = root.querySelector(".label");
    if (label) {
      label.addEventListener("click", openPanel);
      if (state.opened) label.style.display = "none";
    }
  }

  var panel = null;
  var sending = false;
  var quiet = false;

  function addMessage(role, text) {
    state.messages.push({ role: role, text: text });
    save();
    if (panel) paint();
  }

  function paint() {
    var list = panel.querySelector(".list");
    var html = "";
    html += '<div class="msg bot">' + render(greetingFor(config.greeting)) + "</div>";
    state.messages.forEach(function (m) {
      html += '<div class="msg ' + (m.role === "user" ? "me" : "bot") + '">' + render(m.text) + "</div>";
    });
    if (reading) html += '<div class="msg me">' + render(uploadedText()) + "</div>";
    if (sending) html += '<div class="typing' + (reading ? " doc" : "") + '"><i></i><i></i><i></i>' + (reading ? "<span>" + escapeHtml(docText().reading) + "</span>" : "") + "</div>";
    // sub mesaje: încărcarea (la început sau când lipseau pagini), iar după explicație formularul pentru număr
    else if (docText() && !tray) {
      if (wantsDetail()) html += cta("detail", '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>', docText().detail, "");
      if (state.doc ? state.doc.again && state.doc.left > 0 : !state.messages.length) html += cta("pick", CLIP, state.doc ? docText().again : docText().start, state.doc ? "" : docText().hint);
    }
    list.innerHTML = html;
    var pick = list.querySelector("[data-cta=pick]");
    if (pick) pick.addEventListener("click", pickFiles);
    var detail = list.querySelector("[data-cta=detail]");
    if (detail)
      detail.addEventListener("click", function () {
        openContact(true);
      });
    list.scrollTop = list.scrollHeight;
    var clip = panel.querySelector(".clip");
    if (clip) {
      clip.style.display = canUpload() ? "" : "none";
      clip.disabled = sending;
    }
  }

  /* ------------------------------ Documentul ------------------------------ */
  var CLIP = '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>';
  var CROSS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
  var DOC_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
  var DOC_MAX = 20 * 1024 * 1024; // în cererea base64 (+ o treime) încape sub cei 30 MB ai funcției
  /** documentul pregătit sau citit: [{ tipo, blob, data, url }]; doar în memorie */
  var files = [];
  var tray = null;
  var reading = false;

  /** Textele documentului, dacă asistentul primește documente și pagina e într-o limbă în care le explică. */
  function docText() {
    if (!config.documents || !D[lang]) return null;
    var own = DK[config.docKind] && DK[config.docKind][lang];
    if (!own) return D[lang];
    var all = {};
    for (var k in D[lang]) all[k] = own[k] || D[lang][k];
    return all;
  }
  /** Rândul omului în conversație (același cu DOC_TEXT.uploaded din funcție). */
  function uploadedText() {
    return files.length === 1 ? "Am trimis un document." : "Am trimis un document (" + files.length + " fișiere).";
  }
  function canUpload() {
    return Boolean(docText()) && (!state.doc || Boolean(state.doc.again));
  }
  function wantsDetail() {
    return Boolean(state.doc) && !state.doc.sent;
  }
  function cta(id, icon, title, hint) {
    return '<button class="cta" type="button" data-cta="' + id + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icon + "</svg><span><b>" + escapeHtml(title) + "</b>" + (hint ? "<small>" + escapeHtml(hint) + "</small>" : "") + "</span></button>";
  }

  function closeTray() {
    if (tray) tray.remove();
    tray = null;
  }
  function openTray(html, onClose) {
    closeTray();
    tray = document.createElement("div");
    tray.className = "tray";
    tray.innerHTML = html + '<button class="hide" type="button" aria-label="' + escapeHtml(t.close) + '">' + CROSS + "</button>";
    panel.insertBefore(tray, panel.querySelector("form.form"));
    tray.querySelector(".hide").addEventListener("click", function () {
      closeTray();
      if (onClose) onClose();
      paint();
    });
    paint();
  }
  function dropFiles() {
    files.forEach(function (f) {
      if (f.url) URL.revokeObjectURL(f.url);
    });
    files = [];
  }

  function pickFiles() {
    if (sending) return;
    if (PREVIEW) return addMessage("assistant", docText().preview);
    var input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*,application/pdf";
    input.multiple = true;
    // în Shadow DOM, ca Safari să nu piardă evenimentul unui input care nu e în pagină
    input.style.display = "none";
    root.appendChild(input);
    input.addEventListener("change", function () {
      var chosen = Array.prototype.slice.call(input.files || []);
      input.remove();
      if (chosen.length) addFiles(chosen);
    });
    input.click();
  }

  /** Pozele mari se micșorează (cel mult 2400 px, ca la pretora.de/scrisori): citirea rămâne bună, urcarea e mai rapidă. */
  function shrink(file) {
    return new Promise(function (done) {
      if (!/^image\//.test(file.type)) return done(file);
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(url);
        var k = Math.min(1, 2400 / Math.max(img.width, img.height));
        var canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * k);
        canvas.height = Math.round(img.height * k);
        var g = canvas.getContext("2d");
        g.fillStyle = "#fff";
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          function (b) {
            done(b && (b.size < file.size || DOC_TYPES.indexOf(file.type) < 0) ? b : file);
          },
          "image/jpeg",
          0.88,
        );
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        done(file);
      };
      img.src = url;
    });
  }
  function toBase64(blob) {
    return new Promise(function (done, fail) {
      var reader = new FileReader();
      reader.onload = function () {
        done(String(reader.result).split(",")[1] || "");
      };
      reader.onerror = fail;
      reader.readAsDataURL(blob);
    });
  }

  function addFiles(chosen) {
    var d = docText();
    Promise.all(chosen.map(shrink)).then(function (blobs) {
      // conversația s-a închis sau a început altceva între timp
      if (!panel || sending || !canUpload()) return;
      // documentul citit deja (cu pagini lipsă) se trimite din nou de la capăt
      if (!tray) dropFiles();
      var problem = "";
      var size = files.reduce(function (sum, f) {
        return sum + f.blob.size;
      }, 0);
      blobs.forEach(function (blob) {
        if (DOC_TYPES.indexOf(blob.type) < 0 || !blob.size) problem = d.format;
        else if (files.length >= 12) problem = d.many;
        else if (size + blob.size > DOC_MAX) problem = d.size;
        else {
          size += blob.size;
          files.push({ tipo: blob.type, blob: blob, data: "", url: blob.type === "application/pdf" ? "" : URL.createObjectURL(blob) });
        }
      });
      showFiles(problem, Boolean(tray && tray.querySelector(".chk input") && tray.querySelector(".chk input").checked));
    });
  }

  function showFiles(problem, agreed) {
    var d = docText();
    openTray(
      "<h3>" + escapeHtml(d.title) + '</h3><ul class="files">' +
        files
          .map(function (f, i) {
            return "<li>" + (f.url ? '<img alt="' + escapeHtml(d.page + " " + (i + 1)) + '" src="' + f.url + '">' : "PDF") + '<button class="rm" type="button" data-i="' + i + '" aria-label="' + escapeHtml(d.remove + " " + (i + 1)) + '"><span>' + CROSS + "</span></button></li>";
          })
          .join("") +
        (files.length < 12 ? '<li style="border:0;background:none"><button class="add" type="button">' + escapeHtml(d.more) + "</button></li>" : "") +
        '</ul><label class="chk"><input type="checkbox"' + (agreed ? " checked" : "") + "><span>" + escapeHtml(d.consent) + '</span></label><p class="bad" role="alert">' + escapeHtml(problem || "") + '</p><button class="main" type="button">' + escapeHtml(d.send) + "</button>",
      dropFiles,
    );
    var box = tray.querySelector(".chk input");
    var main = tray.querySelector(".main");
    main.disabled = !files.length;
    tray.querySelectorAll(".rm").forEach(function (b) {
      b.addEventListener("click", function () {
        var gone = files.splice(Number(b.getAttribute("data-i")), 1)[0];
        if (gone.url) URL.revokeObjectURL(gone.url);
        showFiles("", box.checked);
      });
    });
    var add = tray.querySelector(".add");
    if (add) add.addEventListener("click", pickFiles);
    main.addEventListener("click", function () {
      if (!box.checked) {
        tray.querySelector(".bad").textContent = d.needConsent;
        box.focus();
        return;
      }
      sendFiles();
    });
  }

  /** Fișierele ca base64, o singură dată; `null` = omul a reîncărcat pagina și nu mai sunt. */
  function encoded() {
    if (!files.length) return Promise.resolve(null);
    return Promise.all(
      files.map(function (f) {
        return (f.data ? Promise.resolve(f.data) : toBase64(f.blob)).then(function (data) {
          f.data = data;
          return { tipo: f.tipo, data: data };
        });
      }),
    );
  }

  function busy(on) {
    sending = on;
    if (!on) reading = false;
    if (panel) panel.querySelector(".send").disabled = on;
  }
  function fail(text) {
    if (!panel) return;
    paint();
    var err = document.createElement("div");
    err.className = "err";
    err.textContent = text;
    var list = panel.querySelector(".list");
    list.appendChild(err);
    list.scrollTop = list.scrollHeight;
  }

  function sendFiles() {
    if (sending) return;
    var d = docText();
    closeTray();
    reading = true;
    busy(true);
    paint();
    encoded()
      .then(function (list) {
        return fetch(DOC_API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ k: KEY, chat: state.chat || null, visitor: state.visitor, files: list, consent: true, page: location.href, lang: lang }),
        });
      })
      .then(function (r) {
        return r.json();
      })
      .then(function (data) {
        if (!data || !data.replies) throw new Error("fără răspuns");
        busy(false);
        state.chat = data.chat;
        state.doc = data.doc || null;
        state.messages.push({ role: "user", text: uploadedText() });
        data.replies.forEach(function (text) {
          state.messages.push({ role: "assistant", text: text });
        });
        // nerecunoscut sau neclar: fișierele nu mai folosesc la nimic
        if (!state.doc) dropFiles();
        save();
        if (!panel) return;
        paint();
        showLastAnswer(data.replies.length);
        if (state.doc && state.doc.left === 0) openContact(false);
      })
      .catch(function () {
        busy(false);
        // fișierele rămân: omul poate apăsa din nou „Trimite”
        if (panel) {
          showFiles("", true);
          fail(d.error);
        }
      });
  }

  /** Explicația e mai lungă decât fereastra: o arătăm de la începutul ei, nu de la sfârșit. */
  function showLastAnswer(count) {
    var list = panel.querySelector(".list");
    var all = list.querySelectorAll(".msg");
    var first = all[all.length - count - 1];
    if (first) list.scrollTop = Math.max(0, first.offsetTop - list.offsetTop - 8);
  }

  /** „Un coleg vă scrie pe WhatsApp”: numele și numărul, apoi documentul ajunge la echipă. */
  function openContact(focus) {
    var d = docText();
    if (!panel || !d || !wantsDetail()) return;
    var kept = panel.querySelector(".list").scrollTop;
    openTray(
      "<h3>" + escapeHtml(d.cardTitle) + "</h3><p>" + escapeHtml(d.cardHint) + '</p><form novalidate><label class="fld">' + escapeHtml(d.name) + '<input type="text" autocomplete="name" maxlength="80"></label><label class="fld">' + escapeHtml(d.phone) + '<input type="tel" inputmode="tel" autocomplete="tel" maxlength="24" placeholder="' + escapeHtml(PREFIX ? PREFIX + " " + SAMPLE : "+") + '"></label><p class="bad" role="alert"></p><button class="main" type="submit">' + escapeHtml(d.go) + "</button></form>",
    );
    if (!focus) panel.querySelector(".list").scrollTop = kept;
    var name = tray.querySelector("[type=text]");
    var phone = tray.querySelector("[type=tel]");
    var bad = tray.querySelector(".bad");
    if (focus) name.focus();
    tray.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      if (sending) return;
      var typed = phone.value.replace(/\s+/g, " ").trim();
      var full = !PREFIX || /^(\+|00)/.test(typed) ? typed : PREFIX + " " + typed.replace(/^0+/, "");
      if (!name.value.trim()) {
        bad.textContent = d.needName;
        return name.focus();
      }
      if (typed.replace(/\D/g, "").length < 6 || full.replace(/\D/g, "").length < 8) {
        bad.textContent = d.needPhone;
        return phone.focus();
      }
      closeTray();
      ask(name.value.trim() + ", " + full, { contact: true, name: name.value.trim(), phone: full });
    });
  }

  function openPanel() {
    state.opened = true;
    save();
    var teaser = root.querySelector(".teaser");
    if (teaser) teaser.remove();
    var dot = root.querySelector(".dot");
    if (dot) dot.remove();
    var launcher = root.querySelector(".bubble");
    if (launcher) launcher.classList.add("open");
    var label = root.querySelector(".label");
    if (label) label.style.display = "none";
    if (panel) return;
    // deschis = deasupra a tot (statiunibalneare.md, 2 dec.: butoanele JivoChat stăteau peste chat și peste „Trimite” pe
    // telefon): același z-index maxim, iar la egalitate câștigă ultimul element din pagină
    if (host.parentNode && host !== document.body.lastElementChild) document.body.appendChild(host);
    panel = document.createElement("div");
    panel.className = "panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", config.name);
    panel.innerHTML =
      '<div class="head"><div class="avatar">' + (config.avatar ? '<img alt="" src="' + config.avatar + '">' : escapeHtml((config.name || "A").trim().charAt(0).toUpperCase())) + '</div><div class="who"><b>' + escapeHtml(config.name) + "</b><span>" + escapeHtml(tx("online")) + '</span></div><button class="close" aria-label="' + escapeHtml(t.close) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></div>' +
      (config.call && !state.callDone && !state.leadTracked
        ? '<div class="call"><p>' + escapeHtml(tx("call")) + '</p><form novalidate>' + (PREFIX ? '<span class="pre">' + escapeHtml(PREFIX) + "</span>" : "") + '<input type="tel" inputmode="tel" autocomplete="tel-national" maxlength="20" aria-label="' + escapeHtml(tx("call")) + '" placeholder="' + escapeHtml(PREFIX ? SAMPLE : "+") + '"><button class="go" type="submit" aria-label="' + escapeHtml(t.send) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></form><button class="hide" type="button" aria-label="' + escapeHtml(t.close) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></div>'
        : "") +
      '<div class="list" aria-live="polite"></div>' +
      '<form class="form">' + (docText() ? '<button class="clip" type="button" aria-label="' + escapeHtml(docText().attach) + '" title="' + escapeHtml(docText().attach) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + CLIP + "</svg></button>" : "") + '<textarea rows="1" maxlength="1000" placeholder="' + escapeHtml(tx("placeholder")) + '"></textarea><button class="send" type="submit" aria-label="' + escapeHtml(t.send) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></form>';
    root.appendChild(panel);
    panel.querySelector(".close").addEventListener("click", closePanel);
    if (docText()) panel.querySelector(".clip").addEventListener("click", pickFiles);
    var call = panel.querySelector(".call");
    if (call) {
      call.querySelector(".hide").addEventListener("click", function () {
        state.callDone = true;
        save();
        call.remove();
      });
      var pre = call.querySelector(".pre");
      if (pre)
        pre.addEventListener("click", function () {
          call.querySelector("input").focus();
        });
      call.querySelector("form").addEventListener("submit", function (e) {
        e.preventDefault();
        if (sending) return;
        var input = call.querySelector("input");
        var typed = input.value.replace(/\s+/g, " ").trim();
        // scris cu prefix (+40…, 0049…) rămâne cum e; altfel prefixul site-ului, fără zeroul din față (069… → +373 69…)
        var phone = !PREFIX || /^(\+|00)/.test(typed) ? typed : PREFIX + " " + typed.replace(/^0+/, "");
        var old = call.querySelector("small");
        if (old) old.remove();
        if (typed.replace(/\D/g, "").length < 6 || phone.replace(/\D/g, "").length < 8) {
          var bad = document.createElement("small");
          bad.textContent = t.callBad;
          call.appendChild(bad);
          input.focus();
          return;
        }
        state.callDone = true;
        call.remove();
        ask(t.callMsg + phone, { callback: true, phone: phone });
      });
    }
    var area = panel.querySelector("textarea");
    // „form.form”: cu rândul „vă sunăm noi” pornit, primul form din chat e al lui (Trimite reîncărca pagina)
    var form = panel.querySelector("form.form");
    area.addEventListener("input", function () {
      area.style.height = "auto";
      area.style.height = Math.min(area.scrollHeight, 110) + "px";
      area.style.overflowY = area.scrollHeight > 110 ? "auto" : "hidden";
    });
    area.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        form.requestSubmit ? form.requestSubmit() : send();
      }
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      send();
    });
    paint();
    // a închis chatul înainte să trimită documentul sau numărul: continuă de unde era
    if (files.length && !state.doc && !sending) showFiles("", false);
    else if (state.doc && state.doc.left === 0 && !sending) openContact(false);
    if (sending) panel.querySelector(".send").disabled = true;
    if (window.innerWidth > 480 && !PREVIEW && !tray) area.focus();
    fit();
  }

  /**
   * Telefon: fereastra chatului ține cât partea de ecran care se vede (fără tastatură) și rămâne lipită de ea, ca
   * antetul și mesajele să nu fugă sub tastatură pe iPhone; pagina de dedesubt nu se mai derulează cât e deschis.
   */
  function fit() {
    var vv = window.visualViewport;
    var phone = window.innerWidth <= 480;
    document.documentElement.style.overflow = panel && phone ? "hidden" : "";
    // pe telefon chatul e pe tot ecranul: butonul rotund ar sta peste „Trimite” (se închide din × de sus)
    var bubble = root.querySelector(".bubble");
    if (bubble) bubble.style.display = panel && phone ? "none" : "";
    if (!panel) return;
    if (!phone || !vv) {
      panel.style.height = "";
      panel.style.top = "";
      return;
    }
    panel.style.height = vv.height + "px";
    panel.style.top = vv.offsetTop + "px";
    var list = panel.querySelector(".list");
    if (list) list.scrollTop = list.scrollHeight;
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", fit);
    window.visualViewport.addEventListener("scroll", fit);
  }
  window.addEventListener("resize", fit);

  function closePanel() {
    state.opened = false;
    save();
    closeTray();
    if (panel) panel.remove();
    panel = null;
    var launcher = root.querySelector(".bubble");
    if (launcher) launcher.classList.remove("open");
    var label = root.querySelector(".label");
    if (label) label.style.display = "";
    fit();
  }

  function send() {
    if (!panel || sending) return;
    var area = panel.querySelector("textarea");
    var text = area.value.trim();
    if (!text) return;
    area.value = "";
    area.style.height = "auto";
    ask(text, {});
  }

  /** Trimite mesajul omului (sau numărul din rândul „vă sunăm noi”, cu `callback`) și pune răspunsul în chat. */
  function ask(text, extra) {
    addMessage("user", text);
    busy(true);
    paint();
    if (PREVIEW) {
      // în previzualizare nu pleacă nimic: nici la Claude, nici ca lead
      setTimeout(function () {
        busy(false);
        addMessage("assistant", extra.callback ? "(Previzualizare) Aici vine mulțumirea, iar numărul ajunge ca lead în CRM." : "(Previzualizare) Aici răspunde asistentul. Din CRM nu se trimite nimic.");
      }, 700);
      return;
    }
    // un document citit pleacă împreună cu numărul (din formular sau scris în chat), ca să ajungă la echipă
    var withFiles = wantsDetail() && files.length && (extra.contact || extra.callback || /@|(\d[\s().-]*){7,}/.test(text));
    (withFiles ? encoded() : Promise.resolve(null))
      .then(function (list) {
        return fetch(API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(Object.assign({ k: KEY, chat: state.chat || null, visitor: state.visitor, text: text, page: location.href, lang: lang, attr: AD }, extra, list ? { files: list } : {})),
        });
      })
      .then(function (r) {
        return r.json();
      })
      .then(function (data) {
        busy(false);
        if (data && data.chat) state.chat = data.chat;
        if (data && data.doc) state.doc = data.doc;
        if (state.doc && state.doc.sent) dropFiles();
        if (data && data.lead && !state.leadTracked) {
          state.leadTracked = true;
          trackLead();
        }
        if (!data || !data.reply) throw new Error("fără răspuns");
        addMessage("assistant", data.reply);
        if (state.doc && state.doc.left === 0 && panel && !tray) {
          openContact(false);
          panel.querySelector(".list").scrollTop = panel.querySelector(".list").scrollHeight;
        }
      })
      .catch(function () {
        busy(false);
        fail(t.error);
      });
  }

  /** Setările asistentului (din funcție sau, în previzualizare, din CRM) → config, iconiță, colț, prefix. */
  function applyConfig(data, domain) {
    var whole = function (v, min, max, dflt) {
      v = Math.round(Number(v));
      return isFinite(v) && v >= min && v <= max ? v : dflt;
    };
    config = {
      name: !data.name || data.name === "Asistent" ? t.name : data.name,
      greeting: data.greeting || "",
      color: /^#[0-9a-f]{6}$/i.test(data.color || "") ? data.color : "#4f46e5",
      avatar: /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data.avatar || "") ? data.avatar : "",
      call: data.call === true,
      texts: data.texts && typeof data.texts === "object" ? data.texts : {},
      delay: whole(data.delay, 0, 60, 5),
      offset: whole(data.offset, 0, 200, 0),
      prefix: /^\+\d{1,4}$/.test(data.prefix || "") ? data.prefix : "",
      launcher: {},
      documents: data.documents === true,
      docKind: data.docKind === "it" ? "it" : "de",
    };
    ICON = ICONS[ICON_ATTR] || ICON_ATTR === "photo" ? ICON_ATTR : ICONS[data.icon] || data.icon === "photo" ? data.icon : "chat";
    if (ICON === "photo" && !config.avatar) ICON = "chat";
    LIGHT_BUBBLE = BUBBLE_ATTR ? BUBBLE_ATTR === "light" : data.bubble === "light";
    // butonul: ce lipsește rămâne ca înainte (poza cu punct verde și bulă, iconița fără punct; albul = pătrat rotunjit)
    var l = data.launcher && typeof data.launcher === "object" ? data.launcher : {};
    config.launcher = {
      size: l.size === "s" || l.size === "l" ? l.size : "m",
      shape: l.shape === "round" || l.shape === "square" ? l.shape : LIGHT_BUBBLE && ICON !== "photo" ? "square" : "round",
      badge: l.badge === "none" || ICONS[l.badge] ? l.badge : "chat",
      online: typeof l.online === "boolean" ? l.online : ICON === "photo",
      motion: l.motion !== false,
      label: l.label === true,
    };
    LEFT = SIDE_ATTR ? SIDE_ATTR === "left" : data.side === "left";
    settlePrefix(domain);
  }

  /** Salutul lângă buton, cu „1” roșu pe buton. */
  function showTeaser() {
    if (state.opened || root.querySelector(".teaser")) return;
    var teaser = document.createElement("div");
    // cu butonul-poză, poza e deja chiar sub salut: salutul rămâne doar text
    var pic = config.avatar && ICON !== "photo";
    teaser.className = pic ? "teaser photo" : "teaser";
    teaser.innerHTML = (pic ? '<span class="pic"><img alt="" src="' + config.avatar + '"></span>' : "") + render(greetingFor(config.greeting)) + '<button class="x" aria-label="' + escapeHtml(t.close) + '">×</button>';
    teaser.addEventListener("click", function (e) {
      if (e.target.className === "x") {
        teaser.remove();
        var d = root.querySelector(".dot");
        if (d) d.remove();
      } else openPanel();
    });
    root.appendChild(teaser);
    var dot = document.createElement("span");
    dot.className = "dot";
    dot.textContent = "1";
    root.querySelector(".bubble").appendChild(dot);
  }

  function start() {
    fetch(API + "?k=" + KEY)
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        if (!data || !data.name) return;
        applyConfig(data, location.hostname);
        document.body.appendChild(host);
        build();
        if (state.opened) openPanel();
        else if (!state.messages.length && config.delay > 0) {
          // salutul apare singur după câteva secunde (cât e setat în CRM), o dată pe sesiune
          var shown = false;
          try {
            shown = sessionStorage.getItem(store + "-teaser") === "1";
          } catch (e) {
            shown = false;
          }
          if (!shown)
            setTimeout(function () {
              showTeaser();
              try {
                sessionStorage.setItem(store + "-teaser", "1");
              } catch (e) {
                /* fără sessionStorage: salutul poate reapărea */
              }
            }, config.delay * 1000);
        }
      })
      .catch(function () {
        /* asistentul nu e pornit sau site-ul nu e permis: nu arătăm nimic */
      });
  }

  /**
   * Previzualizarea din CRM: { type: "ml-preview", config, lang, domain, view: "closed" | "teaser" | "open", animate }.
   * Fiecare mesaj redesenează totul de la zero (conversația de probă se pierde la orice schimbare din CRM).
   */
  function preview(msg) {
    if (T[msg.lang]) {
      lang = msg.lang;
      t = T[lang];
    }
    applyConfig(msg.config || {}, msg.domain);
    state = { visitor: "proba", messages: [], opened: false };
    sending = false;
    closeTray();
    quiet = !msg.animate;
    if (panel) panel.remove();
    panel = null;
    if (!host.parentNode) document.body.appendChild(host);
    build();
    if (msg.view === "open") openPanel();
    else if (msg.view === "teaser") showTeaser();
    fit();
  }

  if (PREVIEW) {
    window.addEventListener("message", function (e) {
      if (e.origin === location.origin && e.data && e.data.type === "ml-preview") preview(e.data);
    });
    if (window.parent !== window) window.parent.postMessage({ type: "ml-preview-ready" }, location.origin);
  } else if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", function () {
      settleLang();
      start();
    });
  else {
    settleLang();
    start();
  }
})();
