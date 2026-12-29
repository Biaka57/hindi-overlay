(() => {
  const pair = {sourceLanguage:"hi", targetLanguage:"en"};
  const host = document.createElement("div");
  const ui = host.attachShadow({mode:"closed"});
  ui.innerHTML = `
    <style>
      :host{all:initial;position:absolute;inset:0;z-index:65;pointer-events:none;container-type:inline-size;font-family:Arial,sans-serif}
      [hidden]{display:none!important}
      #bar{position:absolute;right:12px;top:10px;display:flex;align-items:center;gap:5px;pointer-events:auto}
      button{background:#15191ff2;color:white;border:1px solid #ffffff50;padding:7px 10px;border-radius:16px;font:600 13px Arial;cursor:pointer}
      button:hover,button:focus-visible{background:#384958}
      button[aria-pressed=true]{color:#102628;background:#88ecd2}
      #cue{position:absolute;top:15%;width:94%;left:3%;text-align:center;font:600 clamp(16px,3.1cqw,48px)/1.42 Arial;color:white;overflow-wrap:anywhere}
      #cue span,#notice{background:#05090de6;padding:.12em .38em;box-decoration-break:clone;-webkit-box-decoration-break:clone;border-radius:5px}
      #notice{position:absolute;top:55px;left:50%;transform:translateX(-50%);text-align:center;color:#fff;width:max-content;max-width:78%;font:15px/1.5 Arial;padding:7px 12px}
    </style>
    <div id="bar"><button id="power" aria-pressed="false" title="Translate Hindi captions into English">HI → EN</button>
    <button id="hide" aria-label="Hide controls. Click the extension toolbar icon to show them again">×</button></div>
    <div id="cue" hidden><span lang="en"></span></div>
    <div id="notice" role="status" hidden></div>`;
  const get = s => ui.querySelector(s);
  const power = get("#power"), bar = get("#bar"), notice = get("#notice");
  let player, video, film, translator, enabled = false, changedCC, timer, session = 0;
  let lastCue = "", lastChange = 0, lastHint = 0;
  function status(message, ms=4500) {
    clearTimeout(timer);
    notice.textContent = message;
    notice.hidden = !message;
    if (ms) timer = setTimeout(() => notice.hidden = true,ms);
  }
  function draw(text) {
    get("#cue span").textContent = text;
    get("#cue").hidden = !text;
    if (text) status("");
  }
  const queue = createCueQueue(text => translator.translate(text), draw,
    () => { draw(""); status("Translation failed. Switch HI → EN off and on to retry."); });
  function reset() {
    lastCue = "";
    lastHint = lastChange = Date.now();
    queue.reset();
  }
  function enableCC() {
    const cc = player?.querySelector(".ytp-subtitles-button");
    if (cc && !cc.disabled && cc.getAttribute("aria-pressed") === "false") {
      cc.click();
      changedCC = cc;
    }
  }
  function stop() {
    enabled = false;
    session++;
    reset();
    translator?.destroy();
    translator = null;
    if (changedCC?.isConnected && changedCC.getAttribute("aria-pressed")==="true") changedCC.click();
    changedCC = null;
    power.textContent = "HI → EN";
    power.setAttribute("aria-pressed","false");
    status("");
  }
  power.onclick = async event => {
    event.stopPropagation();
    if (enabled) { stop(); return; }
    if (!globalThis.Translator) {
      status("Chrome Translator unavailable. Use current desktop Chrome with on-device translation enabled.",8000);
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
      enableCC();
      status("Choose Hindi under YouTube Settings → Subtitles/CC.",4000);
    } catch {
      if (session !== token) return;
      stop();
      status("Hindi translation unavailable. Check Chrome, internet and language pack support, then retry.",8500);
    }
  };
  get("#hide").onclick = e => { e.stopPropagation(); bar.hidden = true; };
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
      changedCC = null;
      reset();
      if (translator) enableCC();
    }
    if (host.parentNode !== player) player.append(host);
    if (!translator) return;
    if (video.seeking || video.ended || player.classList.contains("ad-showing")) {
      if (lastCue) reset();
      return;
    }
    const cue = Array.from(player.querySelectorAll(".ytp-caption-segment"))
      .map(el => el.textContent.trim()).filter(Boolean).join(" ");
    const now = Date.now();
    if (cue !== lastCue) { lastCue = cue; lastChange = now; }
    if (!cue || !/[\u0900-\u097f]/u.test(cue)) {
      queue.update("");
      if (now-lastHint > 10000) {
        status("Waiting for Hindi CC. Choose Hindi or Hindi (auto-generated) if available.");
        lastHint = now;
      }
      return;
    }
    lastHint = now;
    if (now-lastChange >= 100) queue.update(cue);
  }
  tick();
  setInterval(tick,120);
})();
