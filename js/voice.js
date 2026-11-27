/* Voice input — Web Speech API (webkitSpeechRecognition on iOS Safari 14.5+).
   Requires a secure context (HTTPS or localhost) + mic permission;
   start() must come from a user gesture.
   On iOS, audio goes to Apple's recognition service (network needed);
   processLocally is requested where the engine supports it.
   Offline alternative always available: the iPhone keyboard's dictation
   key (on-device on iPhone 15 Pro Max, incl. Arabic). */

const Voice = {
  LANGS: [
    { code: "fr-FR", key: "fr" },
    { code: "en-GB", key: "en" },
    { code: "ar-SA", key: "ar" }
  ],

  rec: null,
  ui: null,

  ctor() { return window.SpeechRecognition || window.webkitSpeechRecognition || null; },
  supported() { return !!Voice.ctor(); },

  defaultLang() {
    const pref = localStorage.getItem("sr.voicelang");
    if (pref) return pref;
    return { fr: "fr-FR", en: "en-GB", ar: "ar-SA" }[Lang.current] || "fr-FR";
  },

  /* Insert a mic bar (button + language select + status) after a field. */
  attach(field) {
    if (!field) return;
    field.dir = "auto";
    const bar = document.createElement("div");
    bar.className = "voice-bar";
    bar.innerHTML = `
      <button type="button" class="voice-mic" title="${App.esc(Lang.t("voice.start"))}">🎙</button>
      <select class="voice-lang" title="${App.esc(Lang.t("voice.lang"))}">
        ${Voice.LANGS.map(l => `<option value="${l.code}">${Lang.names[l.key]}</option>`).join("")}
      </select>
      <span class="voice-status"></span>`;
    field.insertAdjacentElement("afterend", bar);

    const btn = bar.querySelector(".voice-mic");
    const sel = bar.querySelector(".voice-lang");
    const status = bar.querySelector(".voice-status");
    sel.value = Voice.defaultLang();
    sel.onchange = () => localStorage.setItem("sr.voicelang", sel.value);
    btn.onclick = () => Voice.toggle(field, btn, status, sel.value);
  },

  toggle(field, btn, status, langCode) {
    if (Voice.rec) { Voice.rec.stop(); return; }
    const Ctor = Voice.ctor();
    if (!Ctor) {
      Voice.setStatus(status, Lang.t("voice.unsupported"), "err");
      return;
    }

    const rec = new Ctor();
    rec.lang = langCode;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    if ("processLocally" in rec) rec.processLocally = true;

    Voice.rec = rec;
    Voice.ui = { btn, status };
    btn.classList.add("rec");
    btn.textContent = "⏹";
    btn.title = Lang.t("voice.stop");
    Voice.setStatus(status, Lang.t("voice.recording"), "rec");

    rec.onresult = e => {
      let interim = "", final = "";
      for (const res of e.results) {
        if (res.isFinal) final += res[0].transcript;
        else interim += res[0].transcript;
      }
      if (final.trim()) Voice.append(field, final.trim());
      else if (interim) Voice.setStatus(status, interim, "rec");
    };

    rec.onerror = e => {
      const map = {
        "not-allowed": "voice.denied",
        "service-not-allowed": "voice.denied",
        "audio-capture": "voice.denied",
        "no-speech": "voice.noSpeech",
        "network": "voice.networkError",
        "language-not-supported": "voice.langUnsupported"
      };
      if (e.error !== "aborted") {
        Voice.setStatus(status,
          Lang.t(map[e.error] || "voice.error") + " " + Lang.t("voice.dictHint"), "err");
      }
      Voice.reset();
    };

    rec.onend = () => {
      const ui = Voice.ui;
      Voice.reset();
      if (ui && ui.status.dataset.state === "rec") Voice.setStatus(ui.status, "", "");
    };

    try { rec.start(); }
    catch (err) {
      Voice.setStatus(status, Lang.t("voice.unsupported"), "err");
      Voice.reset();
    }
  },

  /* Append recognized text to existing field content (never overwrite). */
  append(field, text) {
    const cur = field.value.replace(/\s+$/, "");
    field.value = cur ? cur + " " + text : text;
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  },

  setStatus(el, msg, state) {
    el.textContent = msg;
    el.dataset.state = state;
    el.className = "voice-status" + (state ? " " + state : "");
  },

  reset() {
    const ui = Voice.ui;
    if (ui) {
      ui.btn.classList.remove("rec");
      ui.btn.textContent = "🎙";
      ui.btn.title = Lang.t("voice.start");
    }
    Voice.rec = null;
    Voice.ui = null;
  }
};
