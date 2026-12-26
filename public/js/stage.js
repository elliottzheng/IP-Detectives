/* ===================== 通用课堂大屏引擎（零剧集硬编码，由 CourtReg 插件驱动） ===================== */
const Q = new URLSearchParams(location.search);
const SOUND_PV = Q.has("sound");
const PREVIEW = Q.has("preview") && !SOUND_PV;
const VIEWER = Q.has("viewer");
let MUTED = VIEWER && sessionStorage.getItem("ipc_snd") !== "1";
/* 网络感知：实测吞吐 + 浏览器连接信息 + 播放卡顿事件，供画质选择与预加载调度共用 */
const Net = (() => {
  let emaBps = 0, lastWaitingAt = 0;
  document.addEventListener("waiting", () => { lastWaitingAt = Date.now(); }, true);
  document.addEventListener("stalled", () => { lastWaitingAt = Date.now(); }, true);
  return {
    note(bytes, ms) {
      if (!bytes || ms < 30) return;
      const bps = bytes / (ms / 1000);
      emaBps = emaBps ? emaBps * 0.6 + bps * 0.4 : bps;
    },
    get bps() { return emaBps; },
    slow() {
      const c = navigator.connection || {};
      if (c.saveData) return true;
      if (/^(slow-2g|2g|3g)$/.test(c.effectiveType || "")) return true;
      return !!(emaBps && emaBps < 180 * 1024); // 实测 < 约 1.4Mbps 视为低带宽
    },
    waitingRecently(ms) { return Date.now() - lastWaitingAt < ms; },
  };
})();
const vdir = () => (VIEWER && ((STATE && STATE.settings && STATE.settings.stuVideo === "lo") || Net.slow()) ? "video_lo/" : "video/");
const loopDir = () => (VIEWER ? "video_lo/" : vdir()); // 待机循环视频学生端永远流畅版，不下高清
const BDIR = VIEWER ? "bgm_lo/" : "bgm/";
const KEY = Q.get("key") ? "&key=" + Q.get("key") : "";
const $ = (id) => document.getElementById(id);
const A = "assets/";
let SCRIPT = null, STATE = null, curPos = -2, curBg = "", curWho = "", lastSub = {}, lastFirst = null, SHOUTS = {};
const vp = $("viewport"), sk = $("shaker");

function fit() { const s = Math.min(innerWidth / 1920, innerHeight / 1080); vp.style.transform = `translate(-50%,-50%) scale(${s})`; }
addEventListener("resize", fit); fit();

const Audio2 = window.createStageAudio({
  assetBase: A, bgmDir: BDIR,
  getSettings: () => STATE && STATE.settings,
  isPreview: () => PREVIEW,
  isMuted: () => MUTED,
  isViewer: () => VIEWER,
  isSoundPv: () => SOUND_PV,
});
const Solo = Audio2.solo;
// Blob URL 预加载缓存：分片 Range 下载（每片之间可让路/限速）、在途去重。
// 避免 fetch 200 缓存无法被 <video> 206 Range 命中导致的双倍带宽浪费。
const VideoCache = (() => {
  const map = new Map(), pending = new Map();
  let bytes = 0;
  const MAX_BYTES = 48 * 1024 * 1024, CHUNK = 384 * 1024;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  return {
    resolve(url) { return map.get(url) || url; },
    has(url) { return map.has(url) || pending.has(url); },
    // gate: 每片下载前调用，返回后才继续（调度器在此等待 idle 窗口）
    // rate: {factor, capBps} 预加载速率预算占实测带宽的比例与上限
    store(url, gate, rate) {
      if (map.has(url)) return Promise.resolve(true);
      if (pending.has(url)) return pending.get(url);
      if (bytes >= MAX_BYTES) return Promise.resolve(false);
      const job = (async () => {
        try {
          const parts = [];
          let off = 0, total = Infinity;
          while (off < total) {
            if (gate) await gate();
            const t0 = performance.now();
            const res = await fetch(url, { headers: { Range: `bytes=${off}-${off + CHUNK - 1}` }, priority: "low" });
            if (!res.ok && res.status !== 206) return false;
            const buf = await res.arrayBuffer();
            const ms = performance.now() - t0;
            Net.note(buf.byteLength, ms);
            if (res.status === 200) { parts.length = 0; parts.push(buf); total = buf.byteLength; off = total; break; }
            const m = /\/(\d+)$/.exec(res.headers.get("Content-Range") || "");
            if (m) total = parseInt(m[1], 10);
            if (!buf.byteLength) break;
            parts.push(buf); off += buf.byteLength;
            if (buf.byteLength < CHUNK) break;
            // 限速：把平均速率压到预算内，给当前播放留带宽
            if (rate && Net.bps) {
              const target = Math.min(rate.capBps, Math.max(50 * 1024, Net.bps * rate.factor));
              const wait = (buf.byteLength / target) * 1000 - ms;
              if (wait > 30) await sleep(Math.min(wait, 8000));
            }
          }
          const blob = new Blob(parts, { type: url.endsWith(".webm") ? "video/webm" : "video/mp4" });
          if (!blob.size || bytes + blob.size > MAX_BYTES) return false;
          bytes += blob.size;
          map.set(url, URL.createObjectURL(blob));
          return true;
        } catch (e) { return false; } finally { pending.delete(url); }
      })();
      pending.set(url, job);
      return job;
    },
    get size() { return map.size; },
  };
})();

/* ---------------- 素材调度器 ----------------
   原则：播放只加载自己的；预加载只在真 idle 时无感进行，绝不跟当前
   视频/配音抢带宽。idle = 页面可见 + 最近无播放卡顿 + 当前步的 P0
   素材已抢先 + 不在台词/全屏视频播放中（远期素材）。
   优先级按剧本距离：下一步要用的先下，远期只下流畅版保底；
   格式感知：能播 VP9 Alpha 就预加载 WebM（与实际播放一致），
   低带宽/流畅档则预加载 video_lo，不再白下高清 MP4。 */
const AssetScheduler = (() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const canAlpha = (() => { try { return !!document.createElement("video").canPlayType('video/webm; codecs="vp9"'); } catch (e) { return false; } })();
  let queue = [], running = false, started = false, lastPos = null, posChangedAt = 0;
  const clipUrl = (name) => (canAlpha && vdir() === "video/" ? A + "video_alpha/" + name + ".webm" : A + vdir() + name + ".mp4");

  function rebuild(pos) {
    const items = new Map();
    const add = (url, prio, kind) => { if (url && !VideoCache.has(url) && (!items.has(url) || items.get(url).prio > prio)) items.set(url, { url, prio, kind }); };
    if (SCRIPT && SCRIPT.steps) {
      let voices = 0;
      for (let i = Math.max(0, pos + 1); i < SCRIPT.steps.length; i++) {
        const s = SCRIPT.steps[i], dist = i - pos;
        if (s.t === "video" && s.src) add(A + vdir() + s.src + ".mp4", dist, "video");
        else if (s.t === "anim" && s.clip) add(clipUrl(s.clip), dist, "video");
        else if (s.t === "say" && voices < 4) { voices++; add(A + "voice/" + ScriptParser.voiceId(s.who, s.text) + ".mp3?v=126", dist, "voice"); }
      }
    }
    // 远期保底：预告顺序 + 全部片段，低优先级（格式与播放一致）
    const order = ((G.EP.cast && G.EP.cast.prefetchOrder) || []).filter((n) => !["cover_idle", "ending_idle", "ep2_idle"].includes(n));
    [...new Set(order.concat(Object.keys(G.CLIPS || {})))].forEach((n, i) => {
      add(G.CLIPS && G.CLIPS[n] ? clipUrl(n) : A + vdir() + n + ".mp4", 1000 + i, "video");
    });
    queue = [...items.values()].sort((a, b) => a.prio - b.prio);
  }

  async function gate(item) {
    for (;;) {
      if (document.hidden) { await sleep(1000); continue; }
      if (Net.waitingRecently(4000)) { await sleep(800); continue; }
      // 当前步的 P0 素材先行：位置刚变化时预加载让路 2 秒
      if (Date.now() - posChangedAt < 2000) { await sleep(500); continue; }
      // 台词/全屏视频播放中，远期素材暂停；近未来（≤10 步）限速继续
      const cur = SCRIPT && STATE && SCRIPT.steps[STATE.pos];
      if (cur && (cur.t === "say" || cur.t === "video") && item.prio > 10) { await sleep(800); continue; }
      return;
    }
  }

  async function run() {
    if (running) return;
    running = true;
    try {
      while (queue.length) {
        const item = queue.shift();
        if (VideoCache.has(item.url)) continue;
        if (item.kind === "voice") {
          await gate(item);
          try { const r = await fetch(item.url, { priority: "low" }); if (r.ok) await r.blob(); } catch (e) {}
        } else {
          const near = item.prio <= 10;
          await VideoCache.store(item.url, () => gate(item), near ? { factor: 0.6, capBps: 1536 * 1024 } : { factor: 0.25, capBps: 512 * 1024 });
        }
      }
    } finally { running = false; }
  }

  return {
    update(state) {
      if (!VIEWER || !state) return;
      if (state.pos !== lastPos) { lastPos = state.pos; posChangedAt = Date.now(); rebuild(state.pos); }
      if (!started) {
        started = true;
        // 课堂全班错峰（单人/自由模式不用等）；大厅等待期就是预加载窗口
        const pid = Q.get("pid") || "";
        let h = 0; for (const ch of pid) h = (h * 31 + ch.charCodeAt(0)) % 12000;
        setTimeout(run, state.free ? 800 : 3000 + h);
      } else run();
    },
  };
})();

const Clip = window.createStageClip({ canvasEl: $("clip"), charEl: $("char"), assetBase: A, getVideoDir: vdir, resolveUrl: (u) => VideoCache.resolve(u), maxSide: VIEWER ? 720 : 960 });
window.Clip = Clip;

// 背景/全屏 <video> 安全守护：高清加载出错或 3.5 秒未出帧时自动降级到流畅版，仍失败则隐藏视频显示静态海报，杜绝白块
let bgForceLo = false;
function guardBgVideo(v, fileName, posterUrl) {
  if (!v) return;
  let triedLo = bgForceLo || (v.getAttribute("src") || "").includes("video_lo/");
  let done = false;
  const hideToPoster = () => {
    if (done) return; done = true;
    try { v.pause(); v.removeAttribute("src"); v.load(); } catch (e) {}
    v.style.display = "none";
    if (posterUrl && v.parentElement) {
      v.parentElement.style.backgroundImage = `url(${posterUrl})`;
      v.parentElement.style.backgroundSize = "cover";
      v.parentElement.style.backgroundPosition = "center";
    }
  };
  const retryLo = () => {
    if (done) return;
    if (!triedLo && fileName) {
      triedLo = true; bgForceLo = true;
      v.src = A + "video_lo/" + fileName;
      v.play().catch(hideToPoster);
      setTimeout(() => { if (!done && v.isConnected && v.readyState < 2) hideToPoster(); }, 3500);
    } else hideToPoster();
  };
  v.addEventListener("playing", () => { done = true; }, { once: true });
  v.addEventListener("error", retryLo);
  setTimeout(() => { if (!done && v.isConnected && v.readyState < 2) retryLo(); }, 3500);
}

/* ---------------- 基础演出原语 ---------------- */
function flash() { const f = $("flash"); f.classList.remove("go"); void f.offsetWidth; f.classList.add("go"); }
function shake(big) { sk.classList.remove("shake", "shakeBig"); void sk.offsetWidth; sk.classList.add(big ? "shakeBig" : "shake"); }
function speed(mode) { $("speed").className = "layer" + (mode ? " on" + (mode === "red" ? " red" : "") : ""); }
function setBG(name, dark) {
  const b = $("bg"); curBg = name;
  b.style.backgroundImage = `url(${A}bg/${name === "court_wide" ? "court_wide" : name === "office" || name === "studio" ? name : "court_" + name}.jpg)`;
  b.classList.toggle("dark", !!dark); b.classList.remove("swap"); void b.offsetWidth; b.classList.add("swap");
}
function hideChar() { $("char").classList.add("hide"); Clip.stop(); curWho = ""; }
function setChar(who, face, anim) {
  const c = $("char"); Clip.stop();
  c.src = A + "sprites/" + who + "_" + face + ".webp";
  c.onerror = () => { c.onerror = null; c.src = A + "sprites/" + who + "_normal.webp"; };
  c.classList.remove("hide", "hop", "enterL", "enterR", "idle"); void c.offsetWidth;
  if (anim) c.classList.add(anim);
  setTimeout(() => c.classList.add("idle"), 350);
  curWho = who;
}
function actBanner(txt) {
  if (!txt) return;
  const a = $("act"); $("actIc").innerHTML = G.ic("bolt"); $("actT").textContent = " · " + txt;
  a.classList.remove("go"); void a.offsetWidth; a.classList.add("go");
  Audio2.sfx("popup"); Audio2.tone(880, 0.12, "triangle", 0.06); setTimeout(() => Audio2.tone(1320, 0.18, "triangle", 0.06), 120);
}
function banner(txt, green) { const b = $("banner"); b.querySelector(".t").textContent = txt; b.querySelector(".t").classList.toggle("green", !!green); b.classList.remove("go"); void b.offsetWidth; b.classList.add("go"); Audio2.sfx("whoosh"); }
function chapterCard(txt) { const c = $("chapcard"); c.querySelector("span").textContent = txt; c.classList.remove("go"); void c.offsetWidth; c.classList.add("go"); }
function bubble(kind, who, label) {
  const b = $("bubble"); b.src = A + "ui/" + kind + ".png"; b.classList.remove("go"); void b.offsetWidth; b.classList.add("go");
  Audio2.sfx("impact"); shake(true); flash();
  const text = { objection: "异议！", takethat: "看招！", holdit: "等一下！" }[kind];
  Audio2.speak(SHOUTS[(who || "jiang") + "|" + text], true);
  if (label) { const w = $("who"); w.textContent = label; w.classList.remove("go"); void w.offsetWidth; w.classList.add("go"); }
}
function evpop(id, opts = {}) {
  const e = G.evOf(SCRIPT, id, STATE); if (!e) return;
  $("evIcon").innerHTML = G.ic(e.icon); $("evName").textContent = e.name;
  $("evDesc").innerHTML = G.evDescHtml(id, e);
  const p = $("evpop");
  p.classList.add("big");
  p.classList.toggle("dict", G.isDict(e));
  p.classList.toggle("long", !G.isDict(e) && (G.plain(e.desc).length > 80 || /[0-9A-F]{4}(:[0-9A-F]{1,4}){5,}/i.test(e.desc)));
  $("evtag").textContent = opts.tag || (G.isDict(e) ? "获得知识法宝 · 已存入证物册" : "获得案件线索 · 已存入证物册");
  p.classList.toggle("center", !!opts.center); p.classList.remove("go"); void p.offsetWidth; p.classList.add("go");
  Audio2.sfx(opts.center ? "boom" : "item");
}

let demoTimers = [], demoTok = 0, lastRankSig = "", endTimers = [], offTimer = 0;
function clearDemoTimers() { demoTok++; demoTimers.forEach(clearTimeout); demoTimers = []; }
function killConfetti() {
  endTimers.forEach(clearTimeout); endTimers = [];
  const cf = $("confetti");
  if (cf) { cf.classList.add("hide"); try { cf.getContext("2d").clearRect(0, 0, cf.width, cf.height); } catch (e) {} }
}
function activeTeaser() {
  const act = G.EP && G.EP.meta && G.EP.meta.ending && G.EP.meta.ending.teaserAction;
  return act ? CourtReg.stageTeasers.get(act) : null;
}
function clearOverlays(keepSpeed) {
  clearDemoTimers(); clearInterval(offTimer); lastRankSig = "";
  endTimers.forEach(clearTimeout); endTimers = [];
  ["panel", "wall", "title", "verdict", "caption", "confetti", "testTitle", "live", "cross", "fullvideo", "offline", "ending"].forEach((i) => $(i).classList.add("hide"));
  $("panel").classList.remove("side"); document.body.classList.remove("sideChar"); $("wall").classList.remove("withq", "reveal", "side");
  const ts = activeTeaser(); if (ts && ts.reset) ts.reset();
  $("evpop").classList.remove("go"); $("textbox").classList.add("hide"); $("act").classList.remove("go"); $("banner").classList.remove("go");
  const qr = $("qrPop"); if (qr) qr.classList.add("hide");
  const rd = $("revDist"); if (rd) rd.classList.add("hide");
  const fv = $("fullvideo");
  fv.onerror = null; fv.ontimeupdate = null;
  fv.pause();
  if (fv.getAttribute("src")) { fv.removeAttribute("src"); fv.load(); }
  fv.style.display = "";
  // 离开封面/片尾时同步卸载待机背景视频，释放硬件解码器槽位
  ["title", "ending"].forEach((id) => {
    const v = $(id) && $(id).querySelector("video");
    if (v && v.getAttribute("src")) { v.pause(); v.removeAttribute("src"); v.load(); }
  });
  if (!keepSpeed) speed(null);
  Audio2.stopVoice(); clearInterval(typer);
}

/* ---------------- 对话打字机 ---------------- */
let typer = null, blipOn = true;
function typeText(html, who, onDone) {
  const t = $("text"); t.innerHTML = ""; $("arrow").classList.remove("show"); clearInterval(typer);
  const tmp = document.createElement("div"); tmp.innerHTML = html;
  const nodes = [];
  (function walk(n, parent) { n.childNodes.forEach((ch) => { if (ch.nodeType === 3) [...ch.textContent].forEach((c) => nodes.push([parent, c])); else { const e = ch.cloneNode(false); nodes.push([parent, e, true]); walk(ch, e); } }); })(tmp, t);
  let i = 0;
  typer = setInterval(() => {
    if (i >= nodes.length) { clearInterval(typer); $("arrow").classList.add("show"); onDone && onDone(); return; }
    const [p, c, el] = nodes[i++];
    if (el) p.appendChild(c);
    else { p.appendChild(document.createTextNode(c)); if (blipOn && c.trim() && i % 2 && !PREVIEW) Audio2.blip(who); }
  }, 42);
}
function showLine(who, face, text, opts = {}) {
  const c = G.CHARS[who] || { name: who, plate: "" };
  const box = $("textbox"); box.classList.remove("hide");
  box.classList.toggle("testimony", !!opts.testimony);
  const thought = /^（.*）$/.test(G.plain(text));
  box.classList.toggle("thought", thought && !opts.testimony);
  const len = G.plain(text).length;
  box.classList.toggle("long", len > 64 && len <= 110); box.classList.toggle("xlong", len > 110);
  const np = $("nameplate"); np.textContent = c.name; np.className = c.plate || "";
  const court = G.COURT.includes(curBg);
  const showSprite = !court || c.home === curBg || (!c.home && (!curWho || opts.anim));
  const clip = opts.anim;
  if (showSprite) {
    if (clip && Clip.play(clip, () => {}, () => setChar(who, face))) { curWho = who; }
    else if (who !== curWho || opts.forceFace || !Clip.active()) setChar(who, face, who !== curWho ? (c.home === "defense" ? "enterL" : "enterR") : "hop");
    if (face === "slam") { Audio2.sfx("slam"); shake(); }
    if (face === "shock" || face === "break") { Audio2.sfx("boom"); }
  }
  const spoke = opts.voiceId ? Audio2.speak(opts.voiceId, false) : false;
  blipOn = !spoke;
  typeText(G.rich(text), who);
}
function sayStep(s, anim) { showLine(s.who, s.face, s.text, { anim, voiceId: ScriptParser.voiceId(s.who, s.text) }); }

/* ---------------- 弹幕 ---------------- */
let dmTimer = null;
function danmaku(items) {
  clearInterval(dmTimer); let k = 0;
  const spawn = () => {
    const d = document.createElement("div"); d.className = "dm"; d.textContent = items[k++ % items.length];
    d.style.top = 60 + Math.random() * 560 + "px"; d.style.animationDuration = 5 + Math.random() * 3 + "s";
    d.style.color = ["#fff", "#fff", "#ffe46b", "#7df", "#9f9", "#f9c"][Math.floor(Math.random() * 6)];
    $("danmaku").appendChild(d); setTimeout(() => d.remove(), 9000);
  };
  for (let i = 0; i < 5; i++) setTimeout(spawn, i * 200);
  dmTimer = setInterval(spawn, 320);
}
function stopDanmaku() { clearInterval(dmTimer); $("danmaku").innerHTML = ""; }

/* ---------------- 插件上下文（供剧集 slides / tasks / teasers 调用） ---------------- */
function hostIP() {
  const pref = STATE && STATE.settings && STATE.settings.hostIp;
  if (pref) return pref;
  const l = (STATE && STATE.lan) || [];
  const pick = (l[0] || {}).ip;
  return pick || (location.hostname === "localhost" ? "（见黑色窗口）" : location.hostname);
}
function joinUrl() { const port = (STATE && STATE.port) || location.port || 80; return "http://" + hostIP() + (+port === 80 ? "" : ":" + port); }
function roomIp() { const w = (STATE && STATE.sample) || ""; if (w) return w; const h = hostIP(); return h && !h.includes("黑色窗口") ? h : "10.129.12.18"; }
const W = (f, inner) => (VIEWER ? inner : `<span class="who" data-who="${f}">${inner}</span>`);
const tag = (t) => `<span class="tag">${G.ic("bolt")} ${t}</span>`;

function statsBox(st, extra) {
  const ans = st ? st.answered : 0, ok = st ? st.correct : 0;
  if (st && st.hidden) {
    return `<div class="p-stat"><div class="lbl">已作答</div><div class="big">${W("ans", ans)}<span style="font-size:36px;color:#9fb6ff"> / ${STATE.joined}</span></div>
      <div class="pbar"><i style="width:${Math.min(100, st.progress)}%"></i></div>
      <div class="whoRow">${W("none", `未作答 <b>${Math.max(0, STATE.joined - ans)}</b>`)}</div>${extra || ""}
      <div style="margin-top:14px;font-size:24px;color:var(--gold);font-weight:900">${STATE.sub.wait ? G.ic("bulb") + " 思考时间 · 按“下一步”开放作答" : STATE.sub.locked ? G.ic("lock") + " 已锁定 · 按“下一步”公布答案" : G.ic("pen") + " 作答中（公布前可以改）· 按“下一步”公布答案"}</div></div>`;
  }
  return `<div class="p-stat"><div class="lbl">已完成</div><div class="big">${W("ok", ok)}<span style="font-size:36px;color:#9fb6ff"> / ${STATE.joined}</span></div>
    <div class="pbar"><i style="width:${st ? Math.min(100, st.progress) : 0}%"></i></div>
    <div class="whoRow">${W("no", `没做对 <b>${ans - ok}</b>`)}${W("none", `未作答 <b>${Math.max(0, STATE.joined - ans)}</b>`)}</div>
    ${extra || ""}
    <div style="margin-top:14px;font-size:24px;color:var(--gold);font-weight:900">${STATE.sub.revealed ? G.ic("check") + " 答案揭晓" : STATE.sub.wait ? G.ic("bulb") + " 思考时间 · 按“下一步”开放作答" : STATE.sub.locked ? G.ic("lock") + " 已锁定" : G.ic("pen") + " 侦探们正在操作……"}</div></div>`;
}

function optBars(opts, st, ans, step) {
  const total = Math.max(1, st ? st.answered : 0), rev = STATE.sub.revealed;
  const pid = VIEWER ? Q.get("pid") || "" : "";
  const key = ScriptParser.stepKey(step);
  const order = pid && key && G.shuffleOrder ? G.shuffleOrder(opts.length, pid + ":" + key) : opts.map((_, i) => i);
  return order.map((origIdx, dispIdx) => {
    const o = opts[origIdx], n = (st && st.dist[origIdx + 1]) || 0, ok = rev && origIdx + 1 === +ans;
    return `<div class="opt ${ok ? "ok" : ""}" data-qi="${origIdx + 1}"><div class="k">${"ABCD"[dispIdx]}</div><div class="bar"><i style="width:${rev ? (n / total) * 100 : 0}%"></i><span>${G.rich(o)}</span></div><div class="n">${rev ? W("opt:" + (origIdx + 1), n) : ""}</div></div>`;
  }).join("");
}

function stageCtx(extra) {
  return Object.assign({
    A, BDIR, vdir, Audio2, shake, killConfetti, roomIp, W, tag, statsBox, optBars, guardBgVideo,
    state: STATE, script: SCRIPT,
    viewerPid: VIEWER ? Q.get("pid") || "" : "",
    isMuted: () => MUTED,
    isEndingNow: () => !!(STATE && SCRIPT && SCRIPT.steps[STATE.pos] && SCRIPT.steps[STATE.pos].t === "ending"),
    clearDemoTimers, nextDemoTok: () => ++demoTok, getDemoTok: () => demoTok, pushDemoTimer: (id) => demoTimers.push(id),
    rerenderTask: (step) => taskPanel(step),
  }, extra || {});
}

/* ---------------- 讲解页分发（委托给 CourtReg.stageSlides） ---------------- */
function slide(s, quiet) {
  const P = $("panel"); P.className = "go"; P.classList.add("full");
  const fn = CourtReg.stageSlides.get(s.type);
  const ctx = stageCtx({ quiet: !!quiet });
  const res = fn ? fn(s, ctx) : { html: `<h2>${G.esc(s.title || s.type)}</h2>` };
  P.innerHTML = (res.html || "") + `<i class="slideMark" data-si="${s.i}" hidden></i>`;
  P.classList.remove("hide");
  if (quiet) P.classList.remove("go"); else Audio2.sfx("popup");
  if (res.afterMount) res.afterMount(ctx);
}

/* ---------------- 任务面板分发（内置 quiz + 委托给 CourtReg.stageTasks） ---------------- */
function taskPanel(s) {
  const P = $("panel"), st = STATE.stats;
  let h = "";
  if (s.type === "quiz") {
    const figHtml = s.fig === "paths_a" && window.pathsFig ? `<div class="qfig">${window.pathsFig("a")}</div>` : "";
    h = `<h2>${tag("闪电快问")}${G.rich(s.q)}</h2>${figHtml}<div class="p-row"><div class="p-main">${optBars(s.opts.split("|"), st, s.ans, s)}${STATE.sub.revealed && s.exp ? `<div class="qexp">${G.ic("check")} ${G.rich(s.exp)}</div>` : ""}${s.dict && !STATE.sub.revealed ? `<p class="dictTip">${G.ic("files")} 拿不准？直接点右侧按钮查看 <b class="y">${s.dict}</b>，不扣分</p>` : ""}</div>${statsBox(st)}</div>`;
  } else {
    const plg = CourtReg.stageTasks.get(s.type);
    h = plg && plg.render ? plg.render(s, stageCtx()) : `<h2>${tag(s.act || s.type)}</h2><div class="p-row"><div class="p-main"></div>${statsBox(st)}</div>`;
  }
  P.innerHTML = h;
}

/* ---------------- 质证 ---------------- */
function testimonyRender(s, sub, first) {
  const prev = lastSub;
  $("testTitle").textContent = "～ 证言：" + s.title + " ～";
  if (first) {
    clearOverlays(); $("dmNames").innerHTML = "";
    const home = (G.CHARS[s.who] || {}).home || "witness";
    if (curBg !== home) setBG(home);
    setChar(s.who, s.face, "enterR");
    const at = curPos;
    if (s.cross) { banner("～ 询　问 ～"); setTimeout(() => { if (curPos !== at) return; actBanner(s.act); $("testTitle").classList.remove("hide"); if (!Cross.ready(s, sub)) lineShow(s, sub); }, 1900); }
    else { banner("～ 证　言 ～", true); setTimeout(() => { if (curPos !== at) return; $("testTitle").classList.remove("hide"); lineShow(s, sub); }, 1900); }
    return;
  }
  if (sub.press && (!prev.press || prev.press.line !== sub.press.line || prev.press.idx !== sub.press.idx)) {
    const p = s.lines[sub.press.line].press[sub.press.idx];
    if (p.t === "evidence") { $("textbox").classList.add("hide"); evpop(p.id); return; }
    if (!prev.press || prev.press.line !== sub.press.line) {
      $("cross").classList.add("hide"); $("textbox").classList.add("hide");
      setBG("defense"); setChar("jiang", "point"); speed("blue"); bubble("holdit", "jiang");
      setTimeout(() => { speed(null); pressLine(p); }, 1500);
    } else pressLine(p);
    return;
  }
  if (sub.hint && !prev.hint && s.hint) { const h = s.hint; showLine(h.who, h.face, h.text, { voiceId: ScriptParser.voiceId(h.who, h.text) }); return; }
  if (sub.revealed && !prev.revealed) { Cross.stop(); revealTestimony(s); return; }
  if (sub.phase === "cross" && prev.phase !== "cross") {
    const at = curPos; banner("～ 询　问 ～"); setTimeout(() => { if (curPos !== at) return; actBanner(s.act); if (!Cross.ready(s, sub)) lineShow(s, sub); }, 1900); return;
  }
  if ((!sub.press && prev.press) || (!sub.hint && prev.hint) || sub.line !== prev.line) lineShow(s, sub);
}
function pressLine(p) {
  const home = (G.CHARS[p.who] || {}).home;
  if (home && home !== curBg) setBG(home);
  showLine(p.who, p.face, p.text, { voiceId: ScriptParser.voiceId(p.who, p.text) });
}
function lineShow(s, sub) {
  if (sub.revealed) return;
  const home = (G.CHARS[s.who] || {}).home || "witness";
  if (curBg !== home) setBG(home);
  if (curWho !== s.who || Clip.active()) setChar(s.who, s.face);
  const l = s.lines[sub.line];
  showLine(s.who, s.face, l.text, { testimony: true, voiceId: ScriptParser.voiceId(s.who, l.text) });
  const cross = sub.phase === "cross";
  $("cross").classList.toggle("hide", !cross);
  $("crossNav").innerHTML = `<b data-c="prev">◀</b>　证言 ${sub.line + 1} / ${s.lines.length}　<b data-c="next">▶</b>`;
  $("testTitle").classList.remove("hide");
  if (cross && !VIEWER && !PREVIEW) Carousel.kick();
}
function revealTestimony(s) {
  $("cross").classList.add("hide"); $("textbox").classList.add("hide");
  const st = STATE.stats; lastFirst = !s.tutorial && st && st.firsts[0] ? st.firsts[0].name : null;
  evpop(s.evs[0], { center: true, tag: "正确答案：证言 " + s.answer + " ＋ " + s.evs.join(" 或 ") });
  $("lvState").innerHTML = G.ic("check") + " 答案揭晓";
  const dist = (st && st.dist) || {}, byLine = {};
  let total = 0;
  Object.entries(dist).forEach(([k, n]) => { const ln = +String(k).split("|")[0]; if (ln) { byLine[ln] = (byLine[ln] || 0) + n; total += n; } });
  let box = $("revDist");
  if (total > 0) {
    if (!box) { box = document.createElement("div"); box.id = "revDist"; $("shaker").appendChild(box); }
    const rows = s.lines.map((l, i) => {
      const ln = i + 1, n = byLine[ln] || 0, pct = Math.round((n / Math.max(1, total)) * 100);
      if (!n && ln !== s.answer) return "";
      return `<div class="rd-r ${ln === s.answer ? "ok" : ""}"><span class="rd-l">证言 ${ln}${ln === s.answer ? "（矛盾句）" : ""}</span><div class="rd-b"><i style="width:${pct}%"></i></div><b>${n} 人</b></div>`;
    }).filter(Boolean).join("");
    box.innerHTML = `<div class="rd-h">${G.ic("users")} 全班选择分布（共 ${total} 人参与）</div>${rows}`;
    box.classList.remove("hide");
  } else if (box) box.classList.add("hide");
}
function liveRender(st, sub) {
  const L = $("live");
  if (!sub || !(sub.phase === "cross" || sub.open) || sub.revealed) { L.classList.add("hide"); return; }
  L.classList.remove("hide");
  $("lvA").textContent = st ? st.answered : 0; $("lvT").textContent = STATE.joined;
  $("lvBar").style.width = (st ? (st.answered / Math.max(1, STATE.joined)) * 100 : 0) + "%";
  $("lvOk").textContent = st && !st.hidden ? st.correct : "—";
  $("lvNo").textContent = st && !st.hidden ? st.answered - st.correct : "—";
  $("lvNone").textContent = Math.max(0, STATE.joined - (st ? st.answered : 0));
  if (!VIEWER && !$("lvA").dataset.who) { [["lvA", "ans"], ["lvOk", "ok"], ["lvNo", "no"], ["lvNone", "none"]].forEach(([id, f]) => { $(id).dataset.who = f; $(id).classList.add("who"); }); }
  $("lvState").innerHTML = sub.locked ? G.ic("lock") + " 已锁定" : st && st.hidden ? G.ic("pen") + " 选定推理中（公布前可改）" : sub.open ? G.ic("bolt") + " 开放出示中" : "";
  $("lvFirst").textContent = "";
}

/* ---------------- 执行步骤 ---------------- */
let pendingAnim = null, speedThisTurn = false;
function runNonBlocking(s, live) {
  switch (s.t) {
    case "chapter": $("chapter").textContent = s.text; if (live) chapterCard(s.text); break;
    case "scene": stopDanmaku(); setBG(s.bg, s.dark === "1"); hideChar(); if (s.bgm) Audio2.music(s.bgm === "stop" ? null : s.bgm); break;
    case "sfx": if (live) Audio2.sfx(s.name); break;
    case "fx": if (live) s.list.forEach((f) => { if (f === "flash") flash(); if (f === "shake") shake(); if (f === "shakebig") shake(true); if (f === "speed") speed("blue"); if (f === "speedred") speed("red"); }); break;
    case "anim": pendingAnim = { who: s.who, clip: s.clip }; break;
  }
}

function keepCtx(pos) {
  let sayIdx = 0, seenScene = false;
  const hooks = CourtReg.getSideKeepHooks();
  for (let i = pos; i >= 0; i--) {
    const s = SCRIPT.steps[i];
    if (s.t === "say") { sayIdx++; continue; }
    if (s.t === "note" || s.t === "fx" || s.t === "sfx" || s.t === "anim") continue;
    if (s.t === "scene") { seenScene = true; continue; }
    const hk = hooks.find((h) => h.match(s));
    if (hk) return { step: s, sayIdx, hook: hk };
    if (seenScene) return null;
    if (s.t === "slide") return { step: s, sayIdx };
    if (s.t === "wall" && s.attach) return { step: s, sayIdx };
    if (s.t === "offline" && s.wall) return { step: s, sayIdx };
    return null;
  }
  return null;
}
function keepShow(ctx) {
  if (!ctx) return;
  const k = ctx.step, n = ctx.sayIdx || 0;
  if (ctx.hook) {
    ctx.hook.render(k, { script: SCRIPT, state: STATE, panel: $("panel"), sayIdx: n });
    return;
  }
  if (k.t === "slide") {
    const P = $("panel");
    if (!P.querySelector(`.slideMark[data-si="${k.i}"]`)) slide(k, true);
    P.classList.remove("hide"); P.classList.add("side"); document.body.classList.add("sideChar");
    const fn = CourtReg.stageSlides.get(k.type);
    const res = fn && fn(k, stageCtx({ quiet: true }));
    if (res && res.onSideSync) res.onSideSync(P, n);
  } else if (k.t === "wall" && k.attach) {
    const W2 = $("wall"); W2.classList.remove("hide", "withq", "reveal"); W2.classList.add("side"); document.body.classList.add("sideChar"); wallRender();
  } else {
    const W2 = $("wall"); W2.classList.remove("hide", "withq", "side"); W2.classList.add("reveal"); wallRender();
  }
}

function runBlocking(s, live) {
  const keepSpeed = speedThisTurn;
  clearOverlays(keepSpeed);
  if (!["say", "caption", "evidence", "bubble"].includes(s.t)) $("dmNames").innerHTML = "";
  $("chapter").textContent = s.chapter || "";
  const m = G.EP.meta || {};
  switch (s.t) {
    case "say": {
      keepShow(keepCtx(s.i));
      const an = pendingAnim && pendingAnim.who === s.who ? pendingAnim.clip : null; pendingAnim = null;
      sayStep(s, live ? an : null);
      if (an === "v_zheng_enter" && live) { const w = $("who"); w.textContent = "专家证人 · 郑博士"; w.classList.remove("go"); void w.offsetWidth; w.classList.add("go"); Audio2.sfx("sting"); }
      break;
    }
    case "badge": badgeRender(); break;
    case "offline": offlineRender(s); break;
    case "caption": { const c = $("caption"); c.textContent = s.text; c.classList.remove("hide", "go"); void c.offsetWidth; c.classList.add("go"); Audio2.sfx("knock"); break; }
    case "title": {
      const t = $("title"); t.className = "";
      t.innerHTML = `<div class="l1">${G.esc(m.seriesTitle || "IP探案社")}　${G.esc(m.epLabel || "")}</div><div class="l2">${G.esc(m.title || "")}</div><div class="l3">${G.esc(m.subtitle || "")}</div>`;
      t.classList.remove("hide"); Audio2.music((m.cover && m.cover.bgm) || "detective_intro"); break;
    }
    case "video": {
      const v = $("fullvideo"); v.style.display = ""; v.classList.remove("hide");
      const dir = bgForceLo ? "video_lo/" : vdir();
      v.src = VideoCache.resolve(A + dir + s.src + ".mp4");
      v.muted = true; v.currentTime = 0;
      guardBgVideo(v, s.src + ".mp4", "");
      v.play().catch(() => {}); v.ontimeupdate = () => { if (v.currentTime > 2.4) v.pause(); };
      if (s.sfx && live) Audio2.sfx(s.sfx); Audio2.music(null); break;
    }
    case "danmaku": danmaku(s.items); break;
    case "bigdanmaku": {
      danmaku(["？？？", "啊？？", "真的假的", "停课！！！", "好耶！！"]);
      const d = document.createElement("div"); d.className = "bigdm"; d.textContent = s.text; $("danmaku").appendChild(d);
      Audio2.sfx("glitch"); Audio2.sfx("sting"); setTimeout(() => { flash(); shake(true); }, 1400); break;
    }
    case "evidence": evpop(s.id); break;
    case "slide": slide(s); break;
    case "task": { const P = $("panel"); P.className = "go full"; P.classList.remove("hide"); taskPanel(s); if (live) actBanner(s.act); else Audio2.sfx("popup"); break; }
    case "testimony": break;
    case "wall": $("wall").classList.remove("hide"); wallRender(); break;
    case "dmlog": dmlogRender(live); break;
    case "verdict": verdict(); break;
    case "rank": rankRender(); break;
    case "ending": endingRender(live); break;
    case "bubble": {
      hideChar(); setBG("defense"); speed(s.type === "takethat" ? "red" : "blue");
      const sv = STATE.solvers || [];
      bubble(s.type, s.who, sv.length ? `全班 ${sv.length} 名见习侦探${s.type === "takethat" ? "锁定了真凶" : "找到了矛盾"}！` : "全班破案进度达标！");
      if (live) nameRain(sv);
      if (live) setTimeout(() => { if (!Clip.play("v_jiang_objection", () => {}, () => setChar("jiang", "point"))) setChar("jiang", "point"); }, 700);
      else setChar("jiang", "point");
      speedThisTurn = true; break;
    }
  }
}

function nameRain(names) {
  const box = $("dmNames"); box.innerHTML = "";
  const gap = Math.min(0.35, 7 / Math.max(1, names.length));
  names.forEach((n, i) => {
    const d = document.createElement("div"); d.className = "nmdm";
    d.innerHTML = `${G.ic("star")}<span>见习侦探</span><b>${G.esc(n)}</b>`;
    d.style.top = 70 + ((i * 137) % 640) + "px"; d.style.animationDelay = (0.9 + i * gap).toFixed(2) + "s"; d.style.animationDuration = 6 + Math.random() * 2 + "s";
    d.addEventListener("animationend", () => d.remove()); box.appendChild(d);
  });
}

function badgeRender() {
  const P = $("panel"), m = G.EP.meta || {};
  P.className = "go full"; P.classList.remove("hide");
  P.innerHTML = `<div class="badgeS"><div class="bd">${G.ic("search")}<b>见习侦探证</b><small>${G.esc(m.agencyName || "江明辨律师事务所")}</small></div>
    <h2>侦探证已激活 · <b class="y">${STATE ? STATE.joined : 0}</b> 名见习侦探</h2>
    <div class="tips3"><div>${G.ic("tv")} 剧情播放时自动同步，<b class="y">看就好</b></div><div>${G.ic("bolt")} 看到「<b class="r">侦探行动</b>」横幅，再动手操作</div><div>${G.ic("files")} 右上角「<b class="y">证物册</b>」随时翻，不扣分</div></div></div>`;
  Audio2.sfx("item");
}

function offlineRender(s) {
  const O = $("offline"); O.classList.remove("hide");
  O.classList.toggle("onwall", !!s.wall);
  if (s.wall) { const W2 = $("wall"); W2.classList.remove("hide"); W2.classList.add("withq"); W2.classList.remove("reveal"); wallRender(); }
  O.innerHTML = `<div class="box"><div class="hd">${G.ic("users")} 线下互动 · ${G.plain(s.title || "")}</div><div class="q">${G.rich(s.q || "")}</div>${s.tip ? `<div class="tp">${G.rich(s.tip)}</div>` : ""}${s.sec ? `<div class="sec" id="offSec"></div>` : ""}</div>`;
  Audio2.sfx("sting"); hideChar();
  clearInterval(offTimer);
  if (s.sec) {
    const t0 = (STATE.sub && STATE.sub.startAt) || G.now();
    const tick = () => { const el = $("offSec"); if (!el) return clearInterval(offTimer); const l = Math.max(0, Math.ceil((t0 + s.sec * 1000 - G.now()) / 1000)); el.innerHTML = l ? G.ic("timer") + " " + l + " 秒" : "时间到！"; };
    tick(); offTimer = setInterval(tick, 500);
  }
}

function hudRender(s) {
  const st = SCRIPT.steps[s.pos], sub = s.sub || {};
  const on = st && s.stats && !s.free && !sub.revealed && (st.t === "task" || (st.t === "testimony" && sub.phase === "cross"));
  $("hp").classList.toggle("hide", !on); $("hplabel").classList.toggle("hide", !on);
  if (!on) return;
  const p = s.stats.progress, goal = s.stats.goal;
  $("hpfill").style.width = Math.min(100, p) + "%"; $("hpgoal").style.left = goal + "%";
  $("hpnum").textContent = p + "%";
  $("hp").classList.toggle("reach", p >= goal);
  $("hplabel").innerHTML = p >= goal && st.t === "testimony" ? G.ic("bolt") + " 进度达标！" : "全班破案进度";
}

function dmlogRender(live) {
  const P = $("panel"), d = STATE.dmlog || { kind: "join", rows: [], stat: {} };
  const st = d.stat || { total: d.rows.length, users: 0, topSenders: [], count666: 0, byStudent: [], byText: [] };
  P.className = "go full"; P.classList.remove("hide");
  const topHtml = st.topSenders && st.topSenders.length ? st.topSenders.map((x) => `<b>${G.esc(x.name)}</b>（${x.n} 条）`).join("、") : "—";
  const statCol = d.kind === "dm" ? `<div class="dl-stat">
      <div class="dl-kpis"><div><small>弹幕总数</small><b>${st.total}</b></div><div><small>参与人数</small><b>${st.users}</b></div><div><small>「666」条数</small><b class="g">${st.count666}</b></div></div>
      <div class="dl-box"><div class="dl-bh">${G.ic("trophy")} 弹幕王（发送最多）</div><div class="dl-king">${topHtml}</div></div>
      <div class="dl-box"><div class="dl-bh">${G.ic("users")} 每人发了多少条</div><div class="dl-mini">${(st.byStudent || []).map((x) => `<span><b>${G.esc(x.name)}</b><em>${x.n}条</em></span>`).join("") || "<span>暂无</span>"}</div></div>
      <div class="dl-box"><div class="dl-bh">${G.ic("bolt")} 高频弹幕排行</div><div class="dl-texts">${(st.byText || []).slice(0, 5).map((x) => `<div><span>${G.esc(x.text)}</span><b>${x.n} 条</b></div>`).join("")}</div></div>
    </div>` : "";
  P.innerHTML = `<div class="dmlog ${d.kind === "dm" ? "has-stat" : ""}"><h2>${G.ic("tv")} 直播服务器 · 后台日志 <small>${d.kind === "dm" ? `课前弹幕（按时间正序 · 共 ${d.rows.length} 条，可滚动）` : "侦探登录记录"}</small></h2>
    <div class="dl-wrap">${statCol}
      <div class="dl-t mono"><div class="dl-h"><span>时间</span><span>来源 IP 地址</span><span>昵称</span><span>内容</span></div>
        <div class="dl-scroll">${d.rows.map((r, i) => `<div class="dl-r" style="animation-delay:${Math.min(i, 6) * 0.03}s"><span>${r.t}</span><b class="y">${G.esc(r.ip)}</b><span>${G.esc(r.name)}</span><span>${G.esc(r.text)}</span></div>`).join("") || `<div class="dl-r"><span>—</span><b class="y">—</b><span>—</span><span>暂无记录</span></div>`}</div></div>
    </div>
    <p class="dl-tip">大屏上只显示了昵称和内容，可服务器<b class="r">悄悄记下了每一条的来源 IP</b>。</p></div>`;
  if (live) setTimeout(() => Audio2.sfx("item"), 400);
}

const LobbyDm = (() => {
  const seen = new Set(); let first = true, lane = 0, pvLane = 0, recent = [];
  function fly(box, x, pv, delay) {
    const e = document.createElement("div"); e.className = "cdm" + (pv ? " pvd" : "");
    e.innerHTML = `<b>${G.esc(x.name)}</b>：${G.esc(x.text)}`;
    if (pv) e.style.top = 4 + (pvLane++ % 5) * 7.5 + "%"; else e.style.top = 330 + (lane++ % 5) * 64 + "px";
    e.style.animationDuration = 11 + Math.random() * 4 + "s"; if (delay) e.style.animationDelay = delay + "s";
    e.addEventListener("animationend", () => e.remove()); box.appendChild(e);
  }
  const pvBox = () => (window.Attract && window.Attract.playing && $("pvDm")) || null;
  function replay() { const b = pvBox(); if (!b) return; b.innerHTML = ""; recent.slice(-8).forEach((x, i) => fly(b, x, true, 1.5 + i * 2.2)); }
  function feed(l) {
    recent = l.dm.slice(-12);
    const box = $("cvdm"), pb = pvBox();
    if (!l.dm.length) { if (box) box.innerHTML = ""; if (pb) pb.innerHTML = ""; }
    if (!box && !pb) return;
    l.dm.forEach((x, i) => {
      if (seen.has(x.id)) return; seen.add(x.id);
      if (first && i < l.dm.length - 4) return;
      if (box) fly(box, x, false);
      if (pb) fly(pb, x, true);
    });
    first = false;
  }
  return { feed, replay };
})();

function wallRender() {
  const W2 = $("wall"), list = STATE.wall || [];
  const have = new Set([...W2.querySelectorAll(".card")].map((c) => c.dataset.k));
  if (!W2.querySelector("h2")) W2.innerHTML = `<h2>${G.ic("search")} 侦探事务所已接入 <b id="wallN">0</b> 名见习侦探</h2><div class="sub">你们是怎么找到老师这台电脑的？—— 输入了它的 IP 地址：<b class="y mono">${hostIP()}</b></div><div class="grid"></div>`;
  const g = W2.querySelector(".grid");
  list.forEach((p) => {
    const k = p.name + p.ip; if (have.has(k)) return;
    const parts = p.ip.split("."), d = document.createElement("div"); d.className = "card"; d.dataset.k = k;
    d.innerHTML = `<div class="n">${G.esc(p.name)}</div><div class="ip">${parts.length === 4 ? parts.slice(0, 3).join(".") + ".<b>" + parts[3] + "</b>" : G.esc(p.ip)}</div>`;
    g.appendChild(d); Audio2.tone(1200 + Math.random() * 400, 0.05, "triangle", 0.04);
  });
  $("wallN").textContent = list.length;
}

function rankRender() {
  const P = $("panel"), r = (STATE.rank || []).slice(0, 5);
  const ac = STATE.achieve || { joined: STATE.joined || 0, crossWins: 0, accuracy: 0, awards: [] };
  const sig = JSON.stringify([r, ac]);
  if (sig === lastRankSig && !P.classList.contains("hide")) return;
  const first = !lastRankSig; lastRankSig = sig;
  P.className = first ? "go full" : "full"; P.classList.remove("hide");
  const fmtNames = (a) => a.names.map(G.esc).join("、") + (a.total > a.names.length ? ` 等 ${a.total} 人` : "");
  P.innerHTML = `<h2>${G.ic("trophy")} 全班破案成就 · 荣誉榜</h2>
    <div class="rank-wrap">
      <div class="rk-left">
        <div class="rk-kpis">
          <div class="rk-kpi"><small>参与见习侦探</small><b>${ac.joined}<em>人</em></b></div>
          <div class="rk-kpi"><small>全班识破伪证</small><b>${ac.crossWins}<em>人次</em></b></div>
          <div class="rk-kpi"><small>全班平均正确率</small><b>${ac.accuracy}<em>%</em></b></div>
        </div>
        <div class="rk-aw-h">${G.ic("star")} 侦探趣味荣誉奖</div>
        <div class="rk-awards">${ac.awards.length ? ac.awards.map((a) => `<div class="rk-aw"><div class="rk-ic">${G.ic(a.icon || "star")}</div><div><div class="rk-at">${G.esc(a.title)} <small>${G.esc(a.desc)}</small></div><div class="rk-an">${fmtNames(a)}</div></div></div>`).join("") : `<div class="rk-aw"><div class="rk-ic">${G.ic("star")}</div><div><div class="rk-at">全班齐心破案</div><div class="rk-an">每一位见习侦探都参与了这场庭审推理！</div></div></div>`}</div>
      </div>
      <div class="rk-right">
        <div class="rk-top-h">${G.ic("trophy")} 本案侦探榜 TOP 5</div>
        <div class="rank rk-top">${r.length ? r.map((p, i) => `<div class="it" style="animation-delay:${first ? (r.length - i) * 0.14 : 0}s"><span class="no">${G.medal(i)}</span><span class="nm">${G.esc(p.name)}</span><span class="sc">${p.score} 分</span></div>`).join("") : `<div class="rk-empty">暂无积分记录</div>`}</div>
      </div>
    </div>`;
  if (first) Audio2.sfx("applause");
}

function endingRender(live) {
  endTimers.forEach(clearTimeout); endTimers = [];
  const m = G.EP.meta || {}, ed = m.ending || {};
  hideChar(); setBG("court_wide", true); Audio2.music(ed.bgm || "ending_theme");
  const E = $("ending"); E.classList.remove("hide"); E.classList.toggle("still", !live);
  const cr = (STATE.credits || []).map(G.esc);
  const roll = cr.map((n) => `<div>${n}</div>`).join("");
  const edVid = ed.video || "ending_idle.mp4", edPoster = A + (ed.poster || "bg/ending_idle_poster.jpg");
  E.innerHTML = `<video class="ed-art" src="${A}${bgForceLo ? "video_lo/" : loopDir()}${edVid}" poster="${edPoster}" autoplay muted loop playsinline disablepictureinpicture></video><div class="ed-shade"></div>
    <div class="ed-stamp"><span>结</span><span>案</span></div>
    ${cr.length ? `<div class="ed-cred"><div class="ec-h">${G.ic("star")} 感谢这些见习侦探</div><div class="ec-win"><div class="ec-roll ${cr.length > 8 ? "go" : ""}" style="animation-duration:${Math.max(12, cr.length * 1.6)}s">${roll}${cr.length > 8 ? roll : ""}</div></div><div class="ec-n">共 <b>${cr.length}</b> 名</div></div>` : ""}
    <div class="ed-bar">
      <div class="ed-logo"><div class="ed-t">${G.esc(m.seriesTitle || "IP探案社")}</div><div class="ed-ep"><b>${G.esc(m.epLabel || "")}</b>${G.esc(m.title || "")}<em>完</em></div></div>
      <div class="ed-park"><div class="ed-p1">${G.ic("star")} ${G.esc(m.reviewTitle || "侦探训练营")}已开放</div>
        <div class="ed-p2">${G.esc(ed.reviewDesc || "晋级考核 · 知识法宝 · 卷宗回放")}</div>
        <div class="ed-p3">学生端点【进入${G.esc(m.reviewTitle || "侦探训练营")}】，下课后也能打开</div><div class="ed-url">${joinUrl()}/review.html</div></div>
    </div>
    <div class="ed-press">— 本案结案 · 感谢各位见习侦探 —</div>
    <div id="ep2Stage" class="ep2-stage hide"></div>`;
  guardBgVideo(E.querySelector(".ed-art"), edVid, edPoster);
  const ts = activeTeaser();
  if (live) {
    endTimers.push(setTimeout(() => Audio2.sfx("evidence_get"), 600));
    endTimers.push(setTimeout(() => Audio2.sfx("evidence_get"), 1300));
    endTimers.push(setTimeout(() => Audio2.sfx("applause"), 1900));
    endTimers.push(setTimeout(() => { if (!(ts && ts.isActive())) confetti(); }, 1900));
  }
  if (ts && ed.teaserAction && STATE && STATE.sub && STATE.sub[ed.teaserAction]) {
    ts.sync(true, STATE.sub[ed.teaserAction + "At"] || 0, true, stageCtx());
  }
}

function verdict() {
  const V = $("verdict"); V.classList.remove("hide"); hideChar(); setBG("judge");
  const sp = [...V.querySelectorAll("span")]; sp.forEach((s) => s.classList.remove("go"));
  sp.forEach((s, i) => setTimeout(() => { s.classList.add("go"); Audio2.sfx("gavel"); shake(true); flash(); }, 500 + i * 800));
  setTimeout(() => { Audio2.sfx("applause"); confetti(); }, 2200);
}
function confetti() {
  const c = $("confetti"), x = c.getContext("2d"); c.classList.remove("hide");
  const P = [...Array(240)].map(() => ({ x: Math.random() * 1920, y: -Math.random() * 1080, v: 2 + Math.random() * 4, r: Math.random() * 6, c: ["#f5c542", "#ff4d4d", "#4b7bff", "#3cf06e", "#fff"][Math.floor(Math.random() * 5)], w: 8 + Math.random() * 10 }));
  let f = 0;
  (function loop() {
    x.clearRect(0, 0, 1920, 1080);
    P.forEach((p) => { p.y += p.v; p.x += Math.sin((p.y + p.r * 50) / 60) * 2; p.r += 0.05; if (p.y > 1100) p.y = -20; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.w / 2, -3, p.w, 6); x.restore(); });
    if (f++ < 1500 && !c.classList.contains("hide")) requestAnimationFrame(loop);
  })();
}

/* ---------------- 状态驱动 ---------------- */
function rebuild(pos) {
  $("chapcard").classList.remove("go");
  const ctx = G.context(SCRIPT, pos);
  stopDanmaku(); $("dmNames").innerHTML = ""; setBG(ctx.bg, ctx.dark); hideChar(); Audio2.music(ctx.bgm); $("chapter").textContent = ctx.chapter;
}

function buildCoverHtml() {
  const m = G.EP.meta || {}, cv = m.cover || {};
  const mainChars = [...(m.seriesMain || "探案社")].map((ch) => `<span>${G.esc(ch)}</span>`).join("");
  const cvVid = cv.video || "cover_idle.mp4", cvPoster = A + (cv.poster || "bg/cover_idle_poster.jpg");
  return `<video class="cv-art" src="${A}${bgForceLo ? "video_lo/" : loopDir()}${cvVid}" poster="${cvPoster}" autoplay muted loop playsinline disablepictureinpicture></video><div class="cv-shade"></div>
    <div class="cv-logo"><div class="cv-ip">${G.esc(m.seriesBadge || "IP")}</div><div class="cv-main">${mainChars}</div>
      <div class="cv-en">${G.esc(m.seriesEn || "").replace(/\s+/g, "&nbsp;")}</div>
      <div class="cv-ep"><b>${G.esc(m.epLabel || "")}</b>${G.esc(m.title || "")}</div></div>
    <div class="cv-spark">${"<i></i>".repeat(14)}</div><div class="cv-dm" id="cvdm"></div>
    <div class="cv-join"><div class="cv-tip">见习侦探们，打开浏览器输入地址加入游戏</div><div class="joinurl">${joinUrl()}</div>
      <div class="l3 alt" id="altUrl"></div><div class="cv-n"><span class="dot"></span><span id="waitN">等待侦探入场…</span></div></div>
    <div class="cv-press">— 等待开庭 —</div>`;
}

function onPos(from, to) {
  speedThisTurn = false;
  if (to < 0) {
    clearOverlays(); hideChar(); setBG("court_wide", true);
    const t = $("title"); t.className = "cover"; t.innerHTML = buildCoverHtml(); t.classList.remove("hide");
    const cv = (G.EP.meta && G.EP.meta.cover) || {};
    guardBgVideo(t.querySelector(".cv-art"), cv.video || "cover_idle.mp4", A + (cv.poster || "bg/cover_idle_poster.jpg"));
    Audio2.music((G.EP.meta.cover && G.EP.meta.cover.bgm) || "detective_intro");
    return;
  }
  const live = to > from && from >= -1 && to - from < 60;
  if (live) {
    let lastB = from;
    for (let i = from + 1; i < to; i++) if (ScriptParser.BLOCKING.has(SCRIPT.steps[i].t) && !SCRIPT.steps[i].attach) lastB = i;
    if (lastB > from) $("chapcard").classList.remove("go");
    for (let i = from + 1; i < to; i++) {
      const s = SCRIPT.steps[i];
      if (i <= lastB) { if (s.t === "scene" || s.t === "chapter") runNonBlocking(s, false); continue; }
      runNonBlocking(s, true); if (s.t === "fx" && s.list.some((f) => f.startsWith("speed"))) speedThisTurn = true;
    }
  } else { rebuild(to); pendingAnim = null; }
  const s = SCRIPT.steps[to];
  if (s.t === "testimony") { lastSub = {}; testimonyRender(s, STATE.sub, true); }
  else runBlocking(s, live);
}

let lastPeekSeq = 0;
function renderTipBanner(tb) {
  let el = $("tipBar");
  if (!tb || !tb.text) { if (el) el.classList.remove("on"); return; }
  if (!el) { el = document.createElement("div"); el.id = "tipBar"; vp.appendChild(el); }
  el.innerHTML = `${G.ic("bulb")}<span><b>老师提示：</b>${G.esc(tb.text)}</span>`;
  el.classList.add("on");
}

function onState(s) {
  const firstState = !STATE; STATE = s;
  AssetScheduler.update(s);
  if (!SCRIPT) return;
  renderTipBanner(s.tipBanner);
  if (firstState) lastPeekSeq = (s.peekCmd && s.peekCmd.seq) || 0;
  else if (s.peekCmd && s.peekCmd.seq > lastPeekSeq) { lastPeekSeq = s.peekCmd.seq; if (Bar && Bar.peekProg) Bar.peekProg(); }
  if (window.WhoPop) window.WhoPop.refresh();
  { const m = (s.settings && s.settings.prog) || "none"; document.body.classList.toggle("noprog", VIEWER ? m !== "all" : m === "none"); }
  if (window.Attract) window.Attract.check(s, firstState);
  hudRender(s);
  $("online").innerHTML = G.ic("users") + " " + s.online + " 人在线";
  if ($("waitN")) { $("waitN").textContent = s.joined ? "已入场 " + s.joined + " 名侦探" : "等待侦探入场…"; const j = document.querySelector(".joinurl"); if (j) j.textContent = joinUrl(); const a = $("altUrl"); if (a) a.textContent = ""; }
  if (Bar) Bar.update();
  if (Cross.on) Cross.winTick();
  if (s.pos < 0 && s.lobby) LobbyDm.feed(s.lobby);
  const ts = activeTeaser();
  if (!(ts && ts.isActive())) Audio2.refreshBgm();
  if (s.pos !== curPos) {
    Cross.stop(); const from = curPos; curPos = s.pos; onPos(from, s.pos);
    lastSub = JSON.parse(JSON.stringify(s.sub || {}));
  } else {
    const st = SCRIPT.steps[s.pos];
    if (st && st.t === "testimony" && !(Cross.on && !s.sub.revealed)) testimonyRender(st, s.sub, false);
    if (st && st.t === "task") { taskPanel(st); if (s.sub.revealed && !lastSub.revealed) { Audio2.sfx("item"); lastFirst = s.stats && s.stats.firsts[0] ? s.stats.firsts[0].name : null; } }
    if (st && STATE.wall && !$("wall").classList.contains("hide")) wallRender();
    if (st && st.t === "rank") rankRender();
    if (st && st.t === "ending" && ts) {
      const act = G.EP.meta.ending && G.EP.meta.ending.teaserAction;
      if (act) ts.sync(!!s.sub[act], s.sub[act + "At"] || 0, false, stageCtx());
    }
    if (s.sub.replay && s.sub.replay !== lastSub.replay) onPos(prevBlockingIdx(curPos), curPos);
    lastSub = JSON.parse(JSON.stringify(s.sub || {}));
  }
  const st = SCRIPT.steps[s.pos];
  if (st && st.t === "testimony" && !Cross.on) liveRender(s.stats, s.sub); else $("live").classList.add("hide");
}

function prevBlockingIdx(p) {
  let i = p - 1;
  while (i > 0 && !ScriptParser.isBlocking(SCRIPT.steps[i], STATE)) i--;
  return i;
}

// 轻量 1 秒计时器：委托给任务插件的 tickTimer，仅局部刷新倒计时数字，不再每秒重建整个面板 DOM
setInterval(() => {
  const st = SCRIPT && STATE && SCRIPT.steps[STATE.pos];
  if (!st || st.t !== "task" || STATE.sub.revealed) return;
  const plg = CourtReg.stageTasks.get(st.type);
  if (plg && plg.tickTimer) plg.tickTimer(st, stageCtx());
}, 1000);

/* ---------------- 启动（支持内嵌 iframe 由父页 postMessage 转发状态，免开重复 SSE） ---------------- */
async function boot() {
  await G.loadEpisode();
  const m = G.EP.meta || {};
  document.title = `${m.seriesTitle || "IP探案社"} · 大屏`;
  SCRIPT = await (await fetch("api/script")).json();
  try { SHOUTS = await (await fetch(A + "voice/shouts.json")).json(); } catch (e) {}
  if (VIEWER && window.parent !== window) {
    window.addEventListener("message", (e) => {
      if (e.data && e.data.type === "ipc:state" && e.data.state) {
        G.syncNow(e.data.state.serverNow);
        onState(e.data.state);
      }
    });
    window.parent.postMessage({ type: "ipc:stage-ready" }, "*");
  } else {
    G.sse("events?role=" + (VIEWER ? "viewer" + (Q.get("pid") ? "&pid=" + encodeURIComponent(Q.get("pid")) : "") : "stage") + KEY, onState);
  }
}
if (PREVIEW || VIEWER || SOUND_PV) { $("start").remove(); boot(); if (VIEWER) soundBtn(); }
else $("start").onclick = () => { $("start").remove(); Audio2.ac().resume(); Solo.claim(); boot(); if (document.documentElement.requestFullscreen && !Q.has("nofs")) document.documentElement.requestFullscreen().catch(() => {}); };

/* ---------------- 学生端内嵌模式 ---------------- */
function soundBtn() {
  document.body.classList.add("viewer");
  const b = document.createElement("div"); b.id = "snd";
  const draw = () => (b.innerHTML = MUTED ? G.ic("mute") + " 点我开声音" : G.ic("volume") + " 声音开");
  b.onclick = () => {
    MUTED = !MUTED; sessionStorage.setItem("ipc_snd", MUTED ? "0" : "1"); draw();
    if (!MUTED) window.kick(); else Audio2.stopVoice();
    Audio2.refreshBgm();
  };
  draw(); document.body.appendChild(b);
}
window.kick = () => { try { Audio2.ac().resume(); } catch (e) {} if (!MUTED) { Solo.claim(); Audio2.restart(); } };
if (!PREVIEW && !VIEWER && !SOUND_PV) ["pointerdown", "keydown"].forEach((t) => addEventListener(t, () => { if (Audio2.yielded && !$("start")) { Solo.claim(); Audio2.ac().resume(); } }, true));

/* ---------------- 大屏单屏控制条 ---------------- */
const teach = (action, extra) => G.post("api/teacher" + (KEY ? "?" + KEY.slice(1) : ""), Object.assign({ action }, extra || {}));
let Bar = null;
if (!PREVIEW && !VIEWER && !SOUND_PV) Bar = (() => {
  const el = document.createElement("div"); el.id = "tbar"; el.className = "off";
  el.innerHTML = `<div class="grp"><button data-a="prev" title="上一步（←）">${G.ic("skip")}</button><button data-a="replay" title="重播当前（P）"><svg class="ic" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button><button data-a="next" class="big" title="下一步（空格 / → / 翻页笔）">下一步 ${G.ic("play")}</button></div>
    <div class="grp" id="tbCtx"></div><div class="sp"></div>
    <div class="grp"><span id="tbInfo"></span><button id="tbFree" data-free="1" title="开放后，每个学生自己按“下一步”重玩，不影响课堂积分"></button><button data-m="toc" title="跳转章节">${G.ic("list")} 目录</button><button data-m="set" title="声音设置">${G.ic("volume")}</button><button data-a="fs" title="全屏（F）">${G.ic("expand")}</button></div>
    <div id="tbMenu" class="hide"></div>`;
  document.body.appendChild(el);
  let hideT = 0, over = false, menu = "";
  const show = () => { el.classList.remove("off"); document.body.classList.remove("nocur"); clearTimeout(hideT); hideT = setTimeout(() => { if (!over && !menu) { el.classList.add("off"); document.body.classList.add("nocur"); } }, 2500); };
  addEventListener("mousemove", show);
  el.onmouseenter = () => (over = true);
  el.onmouseleave = () => { over = false; show(); };
  const fs = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}));
  el.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.a === "fs") return fs();
    if (b.dataset.lobby) return teach("lobby", { op: b.dataset.lobby });
    if (b.dataset.playpv) { if (window.Attract) window.Attract.play(b.dataset.playpv); return; }
    if (b.dataset.free) { const on = !(STATE && STATE.settings.free); if (on && !confirm("开放自由游玩？\n每个学生会离开全班同步，自己按“下一步”从头重玩（不影响课堂积分）。\n一般在下课前或课后再开。")) return; return teach("settings", { settings: { free: on } }); }
    if (b.dataset.a) { teach(b.dataset.a, b.dataset.line != null ? { line: +b.dataset.line } : null); if (b.dataset.a === "next" || b.dataset.a === "prev") closeMenu(); return; }
    if (b.dataset.m) { menu = menu === b.dataset.m ? "" : b.dataset.m; drawMenu(); return; }
    if (b.dataset.goto) { teach("goto", { pos: +b.dataset.goto }); closeMenu(); }
  };
  function closeMenu() { menu = ""; drawMenu(); }
  function drawMenu() {
    const M = $("tbMenu"); M.classList.toggle("hide", !menu); if (!menu) return;
    if (menu === "toc") {
      const items = TeacherCore.tocItems(SCRIPT, STATE);
      M.innerHTML = `<h4>跳转（点一下直接跳过去）</h4><div class="toc"><button data-goto="-1">${G.ic("skip")} 开场等待画面</button>` +
        items.map(([s, i]) => s.t === "chapter"
          ? `<button data-goto="${i}" class="ch">${G.esc(G.plain(s.text))}</button>`
          : `<button data-goto="${i}" class="sub">${G.esc(TeacherCore.stepLabel(s, SCRIPT))}</button>`).join("") + `</div>`;
      return;
    }
    const st = STATE.settings, extras = (G.EP.meta.extraSettings || []).filter((x) => x.scope === "both" || x.scope === "stage");
    const extraHtml = extras.map((x) => {
      if (x.type === "select") {
        return `<h4 style="margin-top:12px">${G.esc(x.label)}</h4><label>${G.esc(x.shortLabel || x.label)} <select data-es="${x.key}">${x.options.map(([v, t]) => `<option value="${G.esc(v)}">${G.esc(t)}</option>`).join("")}</select></label>`;
      }
      if (x.type === "boolSelect") {
        return `<h4 style="margin-top:12px">${G.esc(x.label)}</h4><label>${G.esc(x.shortLabel || x.label)} <select data-es-bool="${x.key}"><option value="1">${G.esc(x.trueLabel)}</option><option value="0">${G.esc(x.falseLabel)}</option></select></label>`;
      }
      return "";
    }).join("");
    const ed = G.EP.meta.ending || {};
    const teaserBtn = ed.teaserAction && SCRIPT && STATE && SCRIPT.steps[STATE.pos] && SCRIPT.steps[STATE.pos].t === "ending"
      ? `<h4 style="margin-top:12px">片尾彩蛋</h4><p style="margin:6px 0"><button type="button" id="tsTeaserBtn" class="qr-btn" style="border-color:${STATE.sub && STATE.sub[ed.teaserAction] ? "#3cf06e" : "#ff6a4d"}">${G.ic("play")} ${STATE.sub && STATE.sub[ed.teaserAction] ? G.esc(ed.teaserBtnOn || "返回结案画面") : G.esc(ed.teaserBtnOff || "播放下话预告")}</button></p>` : "";
    M.innerHTML = `<h4>声音</h4><label>配音模式 <select id="tsV"><option value="all">全部台词</option><option value="shout">仅关键喊声</option><option value="off">关闭</option></select></label>
      <label>配音音量 <input type="range" id="tsVV" min="0" max="1" step="0.05"></label>
      <label>音乐音量 <input type="range" id="tsVB" min="0" max="1" step="0.05"></label>
      <label>音效音量 <input type="range" id="tsVS" min="0" max="1" step="0.05"></label>
      <h4 style="margin-top:12px">班级</h4><label>当前班级 <select id="tsC"><option value="">不限班级</option>${((STATE.roster || {}).classes || []).map((c) => `<option>${G.esc(c.name)}</option>`).join("")}</select></label><p class="tip">导入名单请打开控制台。</p>
      ${extraHtml}
      <h4 style="margin-top:12px">作答进度</h4><label>显示在 <select id="tsP"><option value="none">都不显示（默认 · 按 P 键可临时看 5 秒）</option><option value="stage">只在大屏（学生自己的屏幕不显示）</option><option value="all">大屏和学生屏幕都显示</option></select></label>
      <h4 style="margin-top:12px">正式质证模式</h4><label>正式关卡 <select id="tsCm"><option value="reveal">选定后统一公布（默认 · 附理由不扣心）</option><option value="instant">即时判定（答错扣红心 + 冷静 5 秒）</option></select></label>
      <h4 style="margin-top:12px">封面待机地址</h4><label>显示网卡 <select id="tsHost"><option value="">自动（优先以太网）</option>${((STATE.lan || [])).map((x) => `<option value="${G.esc(x.ip)}">${G.esc(x.ip)}（${G.esc(x.name || "")}）</option>`).join("")}</select></label>
      <h4 style="margin-top:12px">封面待机预告片</h4><label>播放版本 <select id="tsPv"><option value="zh">中文配音版（默认）</option><option value="jp">日语配音版</option><option value="both">中日双语轮流播放</option><option value="off">关闭待机自动播放</option></select></label>
      <h4 style="margin-top:12px">学生端视频画质</h4><label>动画画质 <select id="tsStuVid"><option value="hd">高清（默认 · 课前错峰预加载）</option><option value="lo">流畅（低码率省带宽）</option></select></label>
      ${teaserBtn}
      <h4 style="margin-top:12px">手机控制台</h4><p style="margin:6px 0"><button type="button" id="tsQrBtn" class="qr-btn">${G.ic("phone")} 显示手机控制台二维码</button></p>
      <h4 style="margin-top:12px">下课后</h4><label><input type="checkbox" id="tsF"> 开放自由游玩（每个学生自己按“下一步”重玩，不影响课堂积分）</label>
      <p class="tip">学生端默认静音，学生可以自己打开。<br>积分榜、学生 IP 等：<a href="teacher${KEY ? "?" + KEY.slice(1) : ""}" target="_blank">打开控制台</a>（不要投影控制台，里面标着答案）</p>`;
    $("tsV").value = st.voice; $("tsC").value = (STATE.roster || {}).current || ""; $("tsF").checked = !!st.free;
    $("tsVV").value = st.volVoice == null ? 0.9 : st.volVoice; $("tsVB").value = st.volBgm == null ? 0.4 : st.volBgm; $("tsVS").value = st.volSfx == null ? 0.8 : st.volSfx;
    const save = () => teach("settings", { settings: { voice: $("tsV").value, volVoice: +$("tsVV").value, volBgm: +$("tsVB").value, volSfx: +$("tsVS").value, bgm: +$("tsVB").value > 0, sfx: +$("tsVS").value > 0 } });
    ["tsV", "tsVV", "tsVB", "tsVS"].forEach((k) => ($(k).onchange = save));
    $("tsC").onchange = () => { const c = $("tsC").value, reset = STATE.joined > 0 && confirm("切换到「" + (c || "不限班级") + "」。要同时清空当前课堂的学生和成绩吗？（换一个班上课选“确定”）"); G.post("api/roster" + (KEY ? "?" + KEY.slice(1) : ""), { op: "use", cls: c, reset }); };
    $("tsF").onchange = () => teach("settings", { settings: { free: $("tsF").checked } });
    $("tsP").value = st.prog || "none"; $("tsP").onchange = () => teach("settings", { settings: { prog: $("tsP").value } });
    $("tsCm").value = st.crossMode || "reveal"; $("tsCm").onchange = () => teach("settings", { settings: { crossMode: $("tsCm").value } });
    $("tsHost").value = st.hostIp || ""; $("tsHost").onchange = () => teach("settings", { settings: { hostIp: $("tsHost").value } });
    $("tsPv").value = st.pvMode || "zh"; $("tsPv").onchange = () => teach("settings", { settings: { pvMode: $("tsPv").value } });
    $("tsStuVid").value = st.stuVideo || "hd"; $("tsStuVid").onchange = () => teach("settings", { settings: { stuVideo: $("tsStuVid").value } });
    M.querySelectorAll("[data-es]").forEach((sel) => { sel.value = st[sel.dataset.es] ?? ""; sel.onchange = () => teach("settings", { settings: { [sel.dataset.es]: sel.value } }); });
    M.querySelectorAll("[data-es-bool]").forEach((sel) => { sel.value = st[sel.dataset.esBool] !== false ? "1" : "0"; sel.onchange = () => teach("settings", { settings: { [sel.dataset.esBool]: sel.value === "1" } }); });
    if ($("tsTeaserBtn")) $("tsTeaserBtn").onclick = (ev) => { ev.stopPropagation(); closeMenu(); teach(ed.teaserAction); };
    $("tsQrBtn").onclick = (ev) => { ev.stopPropagation(); showTeacherQR(); };
  }
  function showTeacherQR() {
    closeMenu();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    let pop = $("qrPop");
    if (!pop) { pop = document.createElement("div"); pop.id = "qrPop"; pop.className = "hide"; pop.onclick = (e) => { if (e.target === pop || e.target.closest(".qr-close")) pop.classList.add("hide"); }; document.body.appendChild(pop); }
    const tk = (STATE && STATE.teacherKey) || Q.get("key") || "";
    const url = joinUrl() + "/m" + (tk ? "?key=" + tk : "");
    const svg = window.QR ? window.QR.svg(url, 260) : "";
    pop.innerHTML = `<div class="qr-card"><h3>${G.ic("phone")} 手机巡堂控制台</h3><p class="qr-warn">${G.ic("warn")} 手机连上同一 Wi-Fi 扫码：一眼看谁没做 / 谁做错 + 翻页 + 推提示<br>学生看不到数据，请勿长时间投影</p><div class="qr-img">${svg || "二维码生成失败"}</div><div class="qr-url mono">${url}</div><button type="button" class="qr-close">关闭（Esc）</button></div>`;
    pop.classList.remove("hide");
  }
  let peekTimer = 0;
  function peekProg() {
    clearTimeout(peekTimer);
    document.body.classList.add("peekprog");
    let tip = $("peekTip");
    if (!tip) { tip = document.createElement("div"); tip.id = "peekTip"; document.body.appendChild(tip); }
    tip.textContent = "已临时显示作答进度（5 秒后自动隐藏）";
    tip.classList.add("on");
    peekTimer = setTimeout(() => { document.body.classList.remove("peekprog"); tip.classList.remove("on"); }, 5000);
  }
  function update() {
    if (!SCRIPT || !STATE) return;
    const st = SCRIPT.steps[STATE.pos], sub = STATE.sub || {};
    let h = "";
    if (st && st.t === "testimony" && !sub.revealed) {
      if (sub.phase === "cross") {
        h = st.lines.map((l, i) => `<button data-a="press" data-line="${i}" title="追问第 ${i + 1} 句（数字键 ${i + 1}）">追问${i + 1}</button>`).join("") + `<button data-a="hint" title="提示（H）">${G.ic("bulb")}</button>`;
        h += sub.locked ? `<button data-a="open" title="重新开放（O）">${G.ic("unlock")} 开放</button>` : `<button data-a="lock" title="锁定作答（L）">${G.ic("lock")} 锁定</button>`;
        const reach = STATE.stats && STATE.stats.progress >= STATE.stats.goal;
        h += `<button data-a="reveal" class="hot ${reach ? "glow" : ""}" title="公布答案（R）">${G.ic("check")} ${reach ? "进度达标 · 公布" : "公布答案"}</button>`;
      } else h = `<span class="tip">证人作证中，按“下一步”逐句播放，说完自动开放出示</span>`;
    } else if (st && st.t === "task" && !sub.revealed && sub.wait) {
      h = `<span class="tip">思考时间：学生还不能作答</span><button data-a="open" class="hot" title="也可以直接按“下一步”">${G.ic("unlock")} 开放作答</button>`;
    } else if (st && st.t === "task" && !sub.revealed) {
      h = (sub.locked ? `<button data-a="open" title="O">${G.ic("unlock")} 开放</button>` : `<button data-a="lock" title="L">${G.ic("lock")} 锁定</button>`) + `<button data-a="reveal" class="hot" title="R">${G.ic("check")} 公布答案</button>`;
    }
    if (STATE.pos < 0 && STATE.lobbyStat) {
      const L = STATE.lobbyStat, pv = G.EP.meta.cover && G.EP.meta.cover.pv;
      h = `<span class="tip">课前：就绪 <b>${L.ipOk}</b>/${STATE.joined} · 试手 <b>${L.baseOk}</b></span><button data-lobby="${L.paused ? "resume" : "pause"}">${G.ic(L.paused ? "play" : "lock")} ${L.paused ? "恢复弹幕" : "暂停弹幕"}</button><button data-lobby="clear">${G.ic("x")} 清屏</button>` +
        (pv && pv.zh ? `<button data-playpv="zh">${G.ic("play")} 中文预告</button>` : "") +
        (pv && pv.jp ? `<button data-playpv="jp">${G.ic("play")} 日语预告</button>` : "");
    }
    if ($("tbCtx").innerHTML !== h) $("tbCtx").innerHTML = h;
    $("tbInfo").innerHTML = G.ic("users") + " " + STATE.joined + " 人 · " + (STATE.pos + 1) + "/" + STATE.total;
    const fr = !!STATE.settings.free, fh = `${G.ic(fr ? "unlock" : "lock")} 自由游玩：${fr ? "开" : "关"}`;
    if ($("tbFree").innerHTML !== fh) { $("tbFree").innerHTML = fh; $("tbFree").classList.toggle("on", fr); }
    if (menu === "set" && !el.contains(document.activeElement)) drawMenu();
  }
  addEventListener("keydown", (e) => {
    const k = e.key;
    if (k === "Escape") { const q = $("qrPop"); if (q && !q.classList.contains("hide")) { q.classList.add("hide"); return; } return closeMenu(); }
    if (e.target.closest && e.target.closest("#tbMenu")) return;
    const map = { " ": "next", ArrowRight: "next", PageDown: "next", Enter: "next", ArrowDown: "next", ArrowLeft: "prev", PageUp: "prev", ArrowUp: "prev", o: "open", O: "open", l: "lock", L: "lock", r: "reveal", R: "reveal", h: "hint", H: "hint" };
    if (k === "f" || k === "F") return fs();
    if (k === "p" || k === "P") {
      e.preventDefault();
      const st = SCRIPT && STATE && SCRIPT.steps[STATE.pos];
      if (document.body.classList.contains("noprog") && st && (st.t === "task" || st.t === "testimony")) return peekProg();
      return teach("replay");
    }
    if (/^[1-9]$/.test(k)) {
      const st = SCRIPT && STATE && SCRIPT.steps[STATE.pos];
      if (st && st.t === "testimony" && st.lines[+k - 1] && STATE.sub.phase === "cross") teach("press", { line: +k - 1 });
      return;
    }
    if (map[k]) { e.preventDefault(); teach(map[k]); }
  });
  show();
  return { update, peekProg };
})();

/* ---------------- 学生端个人质证演出桥接 ---------------- */
const Cross = (() => {
  let on = false, st = null, winInfo = null;
  const UI = () => { try { return VIEWER && parent !== window && parent.CrossUI; } catch (e) { return null; } };
  function ready(s, sub) { const ui = UI(); if (!ui || sub.revealed) return false; on = true; st = s; document.body.classList.add("solo"); $("live").classList.add("hide"); ui.ready(); return true; }
  function stop() { winOff(); if (!on) return; on = false; document.body.classList.remove("solo"); $("cross").classList.add("hide"); }
  function win(o) {
    if (!on) return; winInfo = o || {};
    const W2 = $("crossWin"); W2.classList.remove("hide");
    W2.innerHTML = `<div class="cw-card"><img class="cw-obj" src="${A}ui/objection.png" alt=""><div class="cw-t">异议成功！</div>
      <div class="cw-rank">你找到了关键矛盾！</div>
      <div class="cw-tag ${o.kill ? "kill" : ""}">${o.tutorial ? "热身关通过" : o.kill ? G.ic("bolt") + " 一击必杀！一次就命中" : o.tries === 2 ? "第二次命中" : "命中！多试了几次"}${o.gain ? `<span>+${o.gain} 分</span>` : ""}</div>
      <div class="cw-wait"><div class="cw-wt"><span class="dot"></span>等其他侦探……稍后大屏揭晓答案</div><div class="cw-bar"><i id="cwFill"></i><em id="cwGoal"></em></div><div class="cw-n" id="cwN"></div></div></div>`;
    winTick();
  }
  function winTick() {
    if (!winInfo || !STATE || !$("cwN")) return;
    const st2 = STATE.stats || {}, p = Math.min(100, st2.progress || 0);
    $("cwFill").style.width = p + "%"; $("cwGoal").style.left = (st2.goal || 60) + "%";
    $("cwN").innerHTML = `已有 <b>${st2.correct || 0}</b> / ${STATE.joined} 名侦探找到矛盾`;
  }
  function winOff() { winInfo = null; $("crossWin").classList.add("hide"); $("crossWin").innerHTML = ""; }
  function nav(i) { $("crossNav").innerHTML = `<b data-c="prev">◀</b>　证言 ${i + 1} / ${st.lines.length}　<b data-c="next">▶</b>`; }
  function line(i) { if (!on) return; speed(null); lineShow(st, { line: i, phase: "cross" }); nav(i); }
  function holdit(cb) { if (!on) return; $("cross").classList.add("hide"); $("textbox").classList.add("hide"); $("evpop").classList.remove("go"); setBG("defense"); setChar("jiang", "point"); speed("blue"); bubble("holdit", "jiang"); setTimeout(() => { speed(null); cb && cb(); }, 1400); }
  function say(p) { if (!on) return; $("cross").classList.add("hide"); $("evpop").classList.remove("go"); if (p.t === "evidence") { $("textbox").classList.add("hide"); evpop(p.id); return; } pressLine(p); }
  function objection(cb) { if (!on) return; $("cross").classList.add("hide"); $("textbox").classList.add("hide"); $("evpop").classList.remove("go"); setBG("defense"); setChar("jiang", "point"); speed("red"); bubble("objection", "jiang"); setTimeout(() => { speed(null); cb && cb(); }, 1300); }
  function react(r) {
    if (!on) return;
    const home = (G.CHARS[r.who] || {}).home; if (home && home !== curBg) setBG(home);
    if (r.kind === "bad") { Audio2.sfx("wrong"); shake(); }
    if (r.kind === "ok") { flash(); Audio2.sfx("boom"); }
    showLine(r.who, r.face, r.text, { forceFace: true, voiceId: ScriptParser.voiceId(r.who, r.text) });
  }
  $("cross").addEventListener("click", (e) => {
    const ui = UI(); if (!on || !ui) return;
    const c = e.target.closest("[data-c]"); if (c) return ui.cmd(c.dataset.c);
    if (e.target.closest(".press")) ui.cmd("press");
    if (e.target.closest(".present")) ui.cmd("present");
  });
  $("textbox").addEventListener("click", () => { const ui = UI(); if (on && ui) ui.cmd("adv"); });
  return { ready, stop, line, holdit, say, objection, react, win, winTick, get on() { return on; } };
})();
window.Cross = Cross;

const Carousel = (() => {
  let t = 0;
  const cur = () => { const st = SCRIPT && STATE && SCRIPT.steps[STATE.pos]; return st && st.t === "testimony" && STATE.sub.phase === "cross" && !STATE.sub.revealed && !STATE.sub.press && !STATE.sub.hint ? st : null; };
  const go = (d) => { const st = cur(); if (st) teach("line", { line: (STATE.sub.line + d + st.lines.length) % st.lines.length }); };
  function kick() { clearTimeout(t); t = setTimeout(() => { if (!Audio2.voice || Audio2.voice.paused || Audio2.voice.ended) go(1); else kick(); }, 8000); }
  if (!VIEWER && !PREVIEW) $("cross").addEventListener("click", (e) => {
    const c = e.target.closest("[data-c]"); if (c) return go(c.dataset.c === "prev" ? -1 : 1);
    if (e.target.closest(".press") && cur()) teach("press", { line: STATE.sub.line });
  });
  return { kick };
})();

if (VIEWER) document.addEventListener("click", (e) => {
  if (Cross.on || e.target.closest("#snd,#cross,button,a,input")) return;
  const q = e.target.closest("[data-qi]");
  try { if (q) return parent.TaskUI && parent.TaskUI.choose(+q.dataset.qi); parent.FreeUI && parent.FreeUI.stageClick(); } catch (err) {}
});

/* ---------------- 点数字看名单（老师大屏） ---------------- */
window.WhoPop = (() => {
  let filt = "", key = "", t = 0, busy = false;
  const el = () => $("whoPop") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "whoPop", className: "hide" }));
  const step = () => STATE && SCRIPT && SCRIPT.steps[STATE.pos];
  const title = (f, st) => {
    if (f === "ok") return "做对了";
    if (f === "no") return st && st.t === "testimony" ? "出示错了（还没找到矛盾）" : "没做对";
    if (f === "none") return st && st.t === "testimony" ? "还没出示" : "还没作答";
    if (f === "ans") return "已作答";
    if (f.startsWith("opt:")) { const i = +f.slice(4), o = (st.opts || "").split("|")[i - 1] || ""; return "选了 " + "ABCD"[i - 1] + "：" + G.plain(o).split(" ")[0]; }
    if (f.startsWith("kind:")) return { match: "与服务器一致", mask: "填成了子网掩码", "diff,bad": "其他（地址不一致或格式不对）" }[f.slice(5)] || "名单";
    return "名单";
  };
  const pick = (f, x) => f === "ok" ? x.st === "ok" : f === "no" ? x.st === "no" : f === "none" ? x.st === "none" : f === "ans" ? x.st !== "none"
    : f.startsWith("opt:") ? x.k === f.slice(4) : f.startsWith("kind:") ? f.slice(5).split(",").includes(x.k) : false;
  const draw = (r) => {
    const st = step(), E = el();
    if (!filt || !st || r.key !== key) return close();
    const L = (r.list || []).filter((x) => pick(filt, x));
    const note = (x) => [st.t === "testimony" && x.k ? "证言" + x.k.replace("|", "+") : "", (st.type === "quiz" || st.type === "ipv6") && x.k && STATE.sub.revealed ? "选" + "ABCD"[+x.k - 1] : "", x.tries > 1 ? "第" + x.tries + "次" : "", x.st === "none" && !x.alive ? "离线" : ""].filter(Boolean).join(" ");
    E.innerHTML = `<div class="wp-h"><b>${G.esc(title(filt, st))}</b><span>${L.length} 人</span><i>点任意处收起</i></div>
      <div class="wp-l">${L.length ? L.map((x) => `<div class="wp-c ${x.st}"><b>${x.seat || "-"}</b>${G.esc(x.name || "")}${note(x) ? `<small>${note(x)}</small>` : ""}</div>`).join("") : `<p class="wp-e">没有人</p>`}</div>
      <div class="wp-k">${L.some((x) => x.st === "ans") ? `<span class="ans">已作答（公布前不显示对错）</span>` : `<span class="ok">做对</span><span class="no">做错</span>`}<span class="none">未作答</span></div>`;
    E.classList.remove("hide");
  };
  const load = async () => { if (busy) return; busy = true; try { const r = await (await fetch("api/who" + (KEY ? "?" + KEY.slice(1) : ""))).json(); draw(r); } catch (e) {} finally { busy = false; } };
  function close() { filt = ""; const E = $("whoPop"); if (E) E.classList.add("hide"); }
  function open(f) { const st = step(); if (!st) return; if (filt === f) return close(); filt = f; key = ScriptParser.stepKey(st); load(); }
  if (!VIEWER) {
    document.addEventListener("click", (e) => {
      const w = e.target.closest("[data-who]");
      if (w) { e.stopPropagation(); e.preventDefault(); return open(w.dataset.who); }
      if (filt) close();
    }, true);
    addEventListener("keydown", (e) => { if (e.key === "Escape" && filt) close(); });
  }
  return { refresh() { if (!filt) return; const st = step(); if (!st || ScriptParser.stepKey(st) !== key) return close(); clearTimeout(t); t = setTimeout(load, 300); } };
})();

/* ---------------- 课前待机预告片轮播（由 episode.json 的 cover.pv 驱动） ---------------- */
window.Attract = (() => {
  const IDLE = +Q.get("pvidle") || 30000;
  let t = 0, playing = false, swallowClick = false, alt = 0, lastPvSeq = 0;
  const onCover = () => STATE && STATE.pos < 0 && !$("start") && !$("title").classList.contains("hide") && $("title").classList.contains("cover");
  const pvCfg = () => (G.EP && G.EP.meta && G.EP.meta.cover && G.EP.meta.cover.pv) || null;
  function pickLang(req) {
    if (req === "zh" || req === "jp") return req;
    const mode = (STATE && STATE.settings && STATE.settings.pvMode) || "zh";
    if (mode === "jp") return "jp";
    if (mode === "both") { const l = alt % 2 === 0 ? "zh" : "jp"; alt++; return l; }
    return "zh";
  }
  function arm() {
    clearTimeout(t);
    if (playing) return;
    t = setTimeout(() => {
      const mode = (STATE && STATE.settings && STATE.settings.pvMode) || "zh";
      if (onCover() && mode !== "off" && pvCfg()) play("auto"); else arm();
    }, IDLE);
  }
  function play(reqLang) {
    const pv = pvCfg(); if (!STATE || !pv) return;
    const lang = pickLang(reqLang), src = pv[lang] || pv.zh || pv.jp; if (!src) return;
    let box = $("pvBox");
    if (!box) { box = document.createElement("div"); box.id = "pvBox"; box.innerHTML = `<video playsinline disablepictureinpicture preload="auto"></video><div class="pv-dm" id="pvDm"></div><div class="pv-tip" id="pvTip">点击画面或按任意键返回</div>`; document.body.appendChild(box); }
    const v = box.querySelector("video");
    v.src = A + src; v.currentTime = 0;
    const tip = $("pvTip"); if (tip) tip.textContent = (lang === "jp" ? "日语配音版" : "中文配音版") + " · 点击画面或按任意键返回";
    const st = STATE.settings || {}; v.muted = MUTED || Audio2.yielded; v.volume = Math.min(1, st.volBgm == null ? 0.4 : +st.volBgm);
    playing = true; Audio2.hush(); Audio2.stopVoice();
    const cv = document.querySelector("#title .cv-art"); if (cv) cv.pause();
    box.classList.add("on"); LobbyDm.replay();
    v.onended = () => stop();
    v.play().catch(() => { v.muted = true; v.play().catch(() => stop()); });
  }
  function stop() {
    if (!playing) return arm();
    playing = false;
    const box = $("pvBox"); if (box) { box.classList.remove("on"); setTimeout(() => { if (!playing && $("pvDm")) $("pvDm").innerHTML = ""; }, 600); const v = box.querySelector("video"); v.pause(); setTimeout(() => { if (!playing) { v.removeAttribute("src"); v.load(); } }, 600); }
    const cv = document.querySelector("#title .cv-art"); if (cv) cv.play().catch(() => {});
    if (STATE && STATE.pos < 0) Audio2.music((G.EP.meta.cover && G.EP.meta.cover.bgm) || "detective_intro");
    arm();
  }
  if (!VIEWER && !PREVIEW && !SOUND_PV) {
    const poke = (e) => {
      if (playing) {
        e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault();
        if (e.type === "pointerdown") { swallowClick = true; setTimeout(() => (swallowClick = false), 300); }
        stop(); return;
      }
      if (e.type === "click" && swallowClick) { swallowClick = false; e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); return; }
      arm();
    };
    ["keydown", "pointerdown", "click"].forEach((k) => addEventListener(k, poke, true));
    arm();
  }
  function check(s, first) {
    if (playing && !(s && s.pos < 0)) stop();
    if (!VIEWER && !PREVIEW && !SOUND_PV && s && s.pvCmd) {
      if (first) { lastPvSeq = s.pvCmd.seq; return; }
      if (s.pvCmd.seq !== lastPvSeq) { lastPvSeq = s.pvCmd.seq; if (s.pos < 0) play(s.pvCmd.lang); }
    }
  }
  return { check, play, stop, get playing() { return playing; } };
})();
