window.__errs = [];
addEventListener("error", (e) => window.__errs.push(String(e.message) + " @" + (e.filename || "").split("/").pop() + ":" + e.lineno));
addEventListener("unhandledrejection", (e) => window.__errs.push("promise: " + ((e.reason && e.reason.message) || e.reason)));

/* ===================== 多端共用核心工具（零剧集硬编码） ===================== */
window.G = (function () {
  const COURT = ["defense", "prosecution", "witness", "judge"];
  const state = {
    epId: "ep01",
    meta: {},
    cast: {},
    availableEpisodes: [],
    chars: {},
    clips: {},
    culprits: {},
    evLines: {},
    loaded: false,
    loadingPromise: null,
  };

  function applyEpisode(data) {
    if (!data) return state;
    state.epId = data.id || "ep01";
    state.meta = data.meta || {};
    state.cast = data.cast || {};
    state.availableEpisodes = data.availableEpisodes || [];
    state.chars = state.cast.chars || {};
    state.clips = state.cast.clips || {};
    state.culprits = state.meta.culprits || {};
    state.evLines = state.cast.evLines || {};
    state.loaded = true;
    if (window.ScriptParser && window.ScriptParser.setEpisodeData) {
      window.ScriptParser.setEpisodeData({ react: state.cast.react || {}, dms: state.cast.dms || [] });
    }
    return state;
  }

  async function loadEpisode() {
    if (state.loaded) return state;
    if (!state.loadingPromise) {
      state.loadingPromise = fetch("api/episode")
        .then((r) => r.json())
        .then((d) => applyEpisode(d))
        .catch(() => state);
    }
    return state.loadingPromise;
  }

  function lsKey(k) { return `ipc_${state.epId}_${k}`; }

  function culpritInfo(who) {
    const map = state.culprits || {};
    if (who && map[who]) return map[who];
    const vals = Object.values(map);
    return map.jin || vals[0] || { id: who || "", name: who || "", ans: 1, full: "", short: "", traps: [] };
  }

  function esc(t) {
    return String(t == null ? "" : t)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function bin8(n) { return (+n).toString(2).padStart(8, "0"); }

  function cleanIP(s) {
    return String(s || "")
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g, "")
      .replace(/^[^0-9０-９]+/, "")
      .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248))
      .replace(/[。．，,、·•｡]/g, ".")
      .replace(/\s+/g, "");
  }

  function isPrivate(ip) {
    const m = String(ip || "").match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (!m) return false;
    const a = +m[1], b = +m[2];
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }

  function rich(text) {
    return String(text == null ? "" : text)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/\{([rgby]):([^}]*)\}/g, '<span class="$1">$2</span>');
  }
  function plain(text) { return String(text == null ? "" : text).replace(/\{[rgby]:([^}]*)\}/g, "$1"); }

  // 轻量模板替换：如 {{culprit.full}} / {{vars.xxx}}
  function tpl(str, appState) {
    return String(str || "").replace(/\{\{([\w.]+)\}\}/g, (_, expr) => {
      const parts = expr.split(".");
      if (parts[0] === "culprit") {
        const ci = culpritInfo((appState && (appState.culprit || (appState.vars && appState.vars.culprit))) || "");
        return ci[parts[1]] != null ? String(ci[parts[1]]) : "";
      }
      let cur = appState || {};
      for (const k of parts) {
        if (cur == null) return "";
        cur = cur[k];
      }
      return cur != null ? String(cur) : "";
    });
  }

  // 读取证物并自动套用 episode.json 的动态证物模板（消除各端对 E14 的硬编码特判）
  function evOf(script, id, appState) {
    const base = (script && script.evidence && script.evidence[id]) || { id, name: id, desc: "", icon: "" };
    const dyn = state.meta.dynamicEvidence && state.meta.dynamicEvidence[id];
    if (dyn && dyn.descTemplate) {
      return Object.assign({}, base, { desc: tpl(dyn.descTemplate, appState) });
    }
    return base;
  }

  function ownedEvidence(script, pos, sub) {
    const own = [];
    const add = (id) => { if (id && !own.includes(id)) own.push(id); };
    for (let i = 0; i <= pos && i < script.steps.length; i++) {
      const s = script.steps[i];
      if (s.t === "evidence") add(s.id);
      if (s.t === "testimony" && s.cross && i < pos) s.lines.forEach((l) => l.press.forEach((p) => p.t === "evidence" && add(p.id)));
    }
    ((sub && sub.got) || []).forEach(add);
    return own;
  }
  const isDict = (e) => !!e && e.kind === "dict";

  function context(script, pos) {
    const c = { bg: "office", dark: false, bgm: null, chapter: "" };
    for (let i = 0; i < pos && i < script.steps.length; i++) {
      const s = script.steps[i];
      if (s.t === "scene") { c.bg = s.bg; c.dark = !!s.dark; if (s.bgm) c.bgm = s.bgm === "stop" ? null : s.bgm; }
      if (s.t === "chapter") c.chapter = s.text;
    }
    return c;
  }

  async function post(url, body) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
    return r.json();
  }

  let clockOffset = 0;
  function syncNow(serverNow) { if (typeof serverNow === "number" && Number.isFinite(serverNow)) clockOffset = serverNow - Date.now(); }
  function now() { return Date.now() + clockOffset; }

  function shuffleOrder(n, seed) {
    const arr = Array.from({ length: n }, (_, i) => i);
    if (n <= 1) return arr;
    let h = 2166136261 >>> 0;
    const str = String(seed || "");
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    if (!h) h = 0x9e3779b9;
    for (let i = n - 1; i > 0; i--) {
      h ^= h << 13; h >>>= 0; h ^= h >>> 17; h >>>= 0; h ^= h << 5; h >>>= 0;
      const j = h % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function evDescHtml(id, ev) {
    const rows = state.evLines[id];
    if (!rows) return rich((ev && ev.desc) || "");
    return `<div class="ev-lines">${rows.map(([k, v]) => `<div class="ev-ln"><b>${k}</b><span>${v}</span></div>`).join("")}</div>`;
  }

  function sse(url, onState) {
    let es, closed = false;
    const open = () => {
      if (closed) return;
      es = new EventSource(url);
      es.onmessage = (e) => { const d = JSON.parse(e.data); syncNow(d.serverNow); onState(d); };
      es.onerror = () => { es.close(); if (!closed) setTimeout(open, 1500); };
    };
    open();
    return () => { closed = true; if (es) es.close(); };
  }

  // 线性图标（统一 24×24 线稿，替代 emoji）
  const ICONS = {
    keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
    terminal: '<rect x="2.5" y="4" width="19" height="16" rx="2"/><path d="M6.5 9l3 3-3 3M12 15h5"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/><path d="M8 7h8M8 11h6"/>',
    flask: '<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7 15h10"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12z"/>',
    thought: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12z"/><path d="M8.5 12h.01M12.5 12h.01M16.5 12h.01"/>',
    server: '<rect x="3" y="3" width="18" height="7" rx="1.5"/><rect x="3" y="14" width="18" height="7" rx="1.5"/><path d="M7 6.5h.01M7 17.5h.01M11 6.5h6M11 17.5h6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>',
    monitor: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
    tv: '<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M8 2l4 4 4-4"/>',
    chart: '<path d="M3 3v18h18"/><path d="M8 17v-6M13 17V7M18 17v-4"/>',
    map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    signal: '<path d="M12 21v-9"/><circle cx="12" cy="10" r="2"/><path d="M7.8 5.8a6 6 0 0 0 0 8.4M16.2 5.8a6 6 0 0 1 0 8.4M4.9 2.9a10 10 0 0 0 0 14.2M19.1 2.9a10 10 0 0 1 0 14.2"/>',
    folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    files: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 11h18"/>',
    clipboard: '<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 2h6v4H9z"/><path d="M9 11h6M9 15h6"/>',
    film: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4M3 12h18"/>',
    idcard: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="11" r="2.2"/><path d="M4.8 16.5a3.4 3.4 0 0 1 6.4 0M14 10h5M14 14h4"/>',
    phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
    laptop: '<rect x="4" y="4" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>',
    printer: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="1.5"/><path d="M7 14h10v7H7z"/>',
    router: '<rect x="2" y="13" width="20" height="7" rx="1.5"/><path d="M6 16.5h.01M10 16.5h.01M17 13V9M13.5 6.5a5 5 0 0 1 7 0M11 4a8.5 8.5 0 0 1 12 0"/>',
    house: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    bolt: '<path class="f" d="M13.5 2L4 14h7l-1.5 8L19 10h-7z"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/>',
    check: '<path d="M4 12.5l5 5L20 6.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    heart: '<path class="f" d="M12 21s-8.5-5.3-8.5-11.3A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 3.1C20.5 15.7 12 21 12 21z"/>',
    heartO: '<path d="M12 21s-8.5-5.3-8.5-11.3A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 3.1C20.5 15.7 12 21 12 21z"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2h5"/>',
    hourglass: '<path d="M6 2h12M6 22h12M7 2v3.5l5 6.5-5 6.5V22M17 2v3.5L12 12l5 6.5V22"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6 6 0 0 1 3.5 6"/>',
    volume: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    expand: '<path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6"/>',
    bulb: '<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2z"/>',
    scale: '<path d="M12 3v18M6 21h12M4 7h16"/><path d="M7 7l-3 7a3 3 0 0 0 6 0zM17 7l-3 7a3 3 0 0 0 6 0z"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trophy: '<path d="M8 21h8M12 16v5"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    warn: '<path d="M12 3L2 21h20z"/><path d="M12 10v5M12 18h.01"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    ear: '<path d="M6 9a6 6 0 1 1 12 0c0 4-3 4.5-3 8a3 3 0 0 1-6 0"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0"/>',
    star: '<path class="f" d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.2 1.3-6.6-4.9-4.6 6.6-.8z"/>',
    calc: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M8 6h8v4H8zM8.5 14h.01M12 14h.01M15.5 14h.01M8.5 18h.01M12 18h.01M15.5 18h.01"/>',
    gavel: '<path d="M14.5 3.5l6 6M9.5 8.5l6 6M12 6l-6.5 6.5M18 12l-6.5 6.5M8.8 15.2L3 21M14 21h7"/>',
    burst: '<path d="M12 2l2 6 6-3-3 6 6 2-6 2 3 6-6-3-2 6-2-6-6 3 3-6-6-2 6-2-3-6 6 3z"/>',
    skip: '<path d="M5 4v16"/><path class="f" d="M19 4L8 12l11 8z"/>',
    play: '<path class="f" d="M7 4l13 8-13 8z"/>',
    tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-2.4z"/>',
    down: '<path d="M12 4v16M5 13l7 7 7-7"/>',
    right: '<path d="M4 12h16M13 5l7 7-7 7"/>',
  };
  const ART = new Set([
    "house", "laptop", "phone", "tv", "printer", "router", "globe", "heart", "heartO", "trophy", "search", "lock",
    "unlock", "bolt", "check", "x", "warn", "hourglass", "timer", "ear", "star", "calc", "mail", "signal",
    "users", "clipboard", "files", "scale", "pen", "volume", "mute", "bulb", "gavel",
  ]);
  function ic(n, cls) {
    const c = cls ? " " + cls : "";
    if (ART.has(n) || /^ev_[A-Za-z0-9_]+$/.test(n)) return `<img class="gi${c}" src="assets/icons/${n}.png" alt="" draggable="false">`;
    const p = ICONS[n];
    return p ? `<svg class="ic${c}" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>` : "";
  }
  const medal = (i) => `<span class="medal${i < 3 ? " m" + (i + 1) : ""}">${i + 1}</span>`;
  const fillIcons = (root) => (root || document).querySelectorAll("i[data-ic]").forEach((e) => { e.outerHTML = ic(e.dataset.ic, e.className); });
  if (typeof document !== "undefined") document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", () => fillIcons()) : fillIcons();
  const winKey = () => `<kbd class="winkey" title="Windows 键：键盘左下角，印着窗户标志"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M1 3.4 8.3 2.4v7.1H1zM9.3 2.2 19 .9v8.6H9.3zM1 10.5h7.3v7.1L1 16.6zM9.3 10.5H19v8.6l-9.7-1.4z"/></svg></kbd>`;

  return {
    COURT,
    loadEpisode,
    applyEpisode,
    lsKey,
    culpritInfo,
    esc,
    bin8,
    cleanIP,
    isPrivate,
    rich,
    plain,
    tpl,
    evOf,
    ownedEvidence,
    isDict,
    context,
    post,
    sse,
    syncNow,
    now,
    shuffleOrder,
    evDescHtml,
    ic,
    medal,
    fillIcons,
    winKey,
    get EP() { return state; },
    get CHARS() { return state.chars; },
    get CLIPS() { return state.clips; },
    get CULPRITS() { return state.culprits; },
  };
})();
