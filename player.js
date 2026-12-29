(() => {
  const pair = {sourceLanguage:"hi", targetLanguage:"en"};
  const host = document.createElement("div");
  const ui = host.attachShadow({mode:"closed"});
  function element(parent,tag,id,text) {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  }
  element(ui,"style",null,`
      :host{all:initial;position:absolute;inset:0;z-index:65;pointer-events:none;container-type:inline-size;font-family:Arial,sans-serif}
      [hidden]{display:none!important}
      #bar{position:absolute;right:12px;top:10px;display:flex;align-items:center;gap:5px;pointer-events:auto}
      button{background:#15191ff2;color:white;border:1px solid #ffffff50;padding:7px 10px;border-radius:16px;font:600 13px Arial;cursor:pointer}
      button:hover,button:focus-visible{background:#384958}
      button[aria-pressed=true]{color:#102628;background:#88ecd2}
      #cue{position:absolute;top:15%;width:94%;left:3%;text-align:center;font:600 clamp(16px,3.1cqw,48px)/1.42 Arial;color:white;overflow-wrap:anywhere}
      #cue span,#notice{background:#05090de6;padding:.12em .38em;box-decoration-break:clone;-webkit-box-decoration-break:clone;border-radius:5px}
      #notice{position:absolute;top:55px;left:50%;transform:translateX(-50%);text-align:center;color:#fff;width:max-content;max-width:78%;font:15px/1.5 Arial;padding:7px 12px}
      #bar{max-width:97%}
      #cue{max-height:68%;overflow:hidden}
    `);
  // Build with DOM nodes so Trusted Types policies cannot reject HTML strings.
  const bar = element(ui,"div","bar");
  const power = element(bar,"button","power","HI → EN");
  power.title = "Translate Hindi CC or an open Hindi transcript";
  power.setAttribute("aria-pressed","false");
  const mirror = element(bar,"button","mirror","EN CC");
  mirror.title = "Show an existing English track at the top without translation";
  mirror.setAttribute("aria-pressed","false");
  const hide = element(bar,"button","hide","×");
  hide.setAttribute("aria-label","Hide controls. Use the extension icon to restore.");
  const overlay = element(ui,"div","cue");
  const line = element(overlay,"span");
  line.lang = "en";
  const notice = element(ui,"div","notice");
  notice.setAttribute("role","status");
  overlay.hidden = notice.hidden = true;
  let mirrorOnly = false, needCC = false, wasAd = false;
  let nextAttempt = 0, ccAttempts = 0, lastSent = 0;
  let player, video, film, translator, enabled = false, changedCC, timer, session = 0;
  let lastCue = "", lastChange = 0, lastHint = 0;
  function status(message, ms=4500) {
    clearTimeout(timer);
    notice.textContent = message;
    notice.hidden = !message;
    if (ms) timer = setTimeout(() => notice.hidden = true,ms);
  }
  function draw(text) {
    line.textContent = text;
    overlay.hidden = !text;
    if (text) status("");
  }
  const queue = createCueQueue(text => translator.translate(text), draw,
    () => { draw(""); status("Translation failed. Switch HI → EN off and on to retry."); });
  function reset() {
    lastCue = "";
    lastSent = 0;
    lastHint = lastChange = Date.now();
    queue.reset();
  }
  function inAd() {
    return player.classList.contains("ad-showing") || player.classList.contains("ad-interrupting");
  }
  function requestCC() {
    needCC = true;
    nextAttempt = ccAttempts = 0;
    enableCC();
  }
  function enableCC() {
    if (!needCC || !player || inAd() || Date.now() < nextAttempt) return;
    nextAttempt = Date.now()+750;
    const cc = player.querySelector(".ytp-subtitles-button");
    if (!cc || cc.disabled || cc.getAttribute("aria-disabled")==="true" ||
        cc.hidden || !cc.getClientRects().length) return;
    const pressed = cc.getAttribute("aria-pressed");
    if (pressed === "true") { needCC = false; return; }
    if (pressed !== "false" || ccAttempts >= 3) return;
    ccAttempts++;
    cc.click();
    changedCC = cc;
    if (cc.getAttribute("aria-pressed")==="true") needCC = false;
  }
  function visibleCue() {
    const segments = Array.from(player.querySelectorAll(".ytp-caption-segment"))
      .filter(el => el.getClientRects().length)
      .map(el => el.textContent.trim()).filter(Boolean);
    if (segments.length) return segments.join(" ");
    return Array.from(player.querySelectorAll(".ytp-caption-window-container .caption-visual-line"))
      .filter(el => el.getClientRects().length).map(el => el.innerText.trim()).join(" ");
  }
  function activeTranscript() {
    // Only the visible, highlighted transcript line, never the entire transcript.
    const segment = document.querySelector(
      "transcript-segment-view-model.ytwTranscriptSegmentViewModelHostActive, ytd-transcript-segment-renderer[active]");
    if (!segment?.getClientRects().length) return "";
    const text = segment.querySelector("span.ytAttributedStringHost, .segment-text");
    return text?.innerText.trim() || "";
  }
  const hindi = text => /[\u0900-\u097f]/u.test(text);
  const latin = text => /[A-Za-z]/.test(text) && !hindi(text);
  function readCue() {
    const matches = mirrorOnly ? latin : hindi;
    const live = visibleCue();
    if (matches(live)) return live;
    const transcript = activeTranscript();
    return matches(transcript) ? transcript : "";
  }
  function stop() {
    enabled = mirrorOnly = needCC = wasAd = false;
    mirror.setAttribute("aria-pressed","false");
    mirror.textContent = "EN CC";
    session++;
    reset();
    translator?.destroy();
    translator = null;
    if (player && !inAd() && changedCC?.isConnected && changedCC.getAttribute("aria-pressed")==="true") changedCC.click();
    changedCC = null;
    power.textContent = "HI → EN";
    power.setAttribute("aria-pressed","false");
    status("");
  }
  mirror.onclick = event => {
    event.stopPropagation();
    const off = mirrorOnly;
    stop();
    if (off) return;
    mirrorOnly = enabled = true;
    mirror.setAttribute("aria-pressed","true");
    mirror.textContent = "EN CC on";
    requestCC();
    status("Choose English CC or open an English transcript. This mode only copies text.");
  };
  power.onclick = async event => {
    event.stopPropagation();
    if (mirrorOnly) stop();
    else if (enabled) { stop(); return; }
    if (!globalThis.Translator) {
      status("Chrome Translator unavailable. Select English subtitles on YouTube and click EN CC.",8000);
      return;
    }
    const token = ++session;
    enabled = true;
    power.textContent = "Cancel";
    status("Preparing Hindi → English…",0);
    try {
      const availability = await Translator.availability(pair);
      if (session !== token) return;
      if (availability === "unavailable") throw Error("unavailable");
      const model = await Translator.create({...pair, monitor(m) {
        m.addEventListener("downloadprogress", e => {
          if (session === token) status("Downloading language pack · "+Math.round(e.loaded*100)+"%",0);
        });
      }});
      if (session !== token) { model.destroy(); return; }
      translator = model;
      power.textContent = "EN on";
      power.setAttribute("aria-pressed","true");
      reset();
      requestCC();
      status("Choose Hindi under YouTube Settings → Subtitles/CC.",4000);
    } catch {
      if (session !== token) return;
      stop();
      status("Hindi translation unavailable. Check Chrome, internet and language pack support, then retry.",8500);
    }
  };
  hide.onclick = e => { e.stopPropagation(); bar.hidden = true; };
  chrome.runtime.onMessage.addListener(message => {
    if (message === "toggle-controls") bar.hidden = !bar.hidden;
  });
  function tick() {
    const next = location.pathname === "/watch" && document.querySelector("#movie_player");
    const media = next && next.querySelector("video");
    if (!media) {
      if (player) {stop(); host.remove(); player = video = null;}
      return;
    }
    const id = new URL(location.href).searchParams.get("v");
    if (player !== next || video !== media || film !== id) {
      player = next; video = media; film = id;
      if (changedCC && !player.contains(changedCC)) changedCC = null;
      reset();
      if (translator || mirrorOnly) requestCC();
    }
    if (host.parentNode !== player) player.append(host);
    if (!translator && !mirrorOnly) return;
    if (inAd()) {
      if (!wasAd) reset();
      wasAd = true;
      return;
    }
    if (wasAd) {
      wasAd = false;
      if (needCC || changedCC) requestCC();
    }
    enableCC();
    if (video.seeking || video.ended) {
      if (lastCue) reset();
      return;
    }
    const cue = readCue();
    const now = Date.now();
    if (cue !== lastCue) { lastCue = cue; lastChange = now; }
    if (!cue) {
      if (mirrorOnly) draw(""); else queue.update("");
      lastSent = 0;
      if (now-lastHint > 10000) {
        status(mirrorOnly ? "Choose English CC or open the English transcript." :
          "Choose Hindi CC or open Show transcript and select Hindi.");
        lastHint = now;
      }
      return;
    }
    lastHint = now;
    if (mirrorOnly) {
      if (line.textContent !== cue) draw(cue);
      return;
    }
    // A rolling caption can change every frame. Don't wait forever for silence.
    if (!lastSent || now-lastChange >= 100 || now-lastSent >= 480) {
      queue.update(cue);
      lastSent = now;
    }
  }
  tick();
  setInterval(tick,120);
})();
