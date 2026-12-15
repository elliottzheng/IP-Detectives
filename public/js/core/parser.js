/* 通用剧本解析器：浏览器与 Node 共用（零剧集硬编码） */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ScriptParser = factory();
})(typeof self !== "undefined" ? self : this, function () {
  // 阻塞步骤唯一真相源（服务端、大屏、PC控制台、手机端共用）
  const BLOCKING_LIST = [
    "say", "caption", "title", "video", "evidence", "slide", "task", "testimony",
    "wall", "verdict", "rank", "bubble", "danmaku", "bigdanmaku", "badge", "offline", "ending", "dmlog",
  ];
  const BLOCKING = new Set(BLOCKING_LIST);

  function parseArgs(s) {
    const out = {};
    const re = /(\w+)=/g;
    const keys = [];
    let m;
    while ((m = re.exec(s))) {
      if (m.index === 0 || s[m.index - 1] === " ") keys.push({ k: m[1], start: m.index, vstart: re.lastIndex });
    }
    keys.forEach((k, i) => {
      const end = i + 1 < keys.length ? keys[i + 1].start : s.length;
      out[k.k] = s.slice(k.vstart, end).trim();
    });
    return out;
  }

  function parseSay(line) {
    const m = line.match(/^([a-z0-9_]+)(?::([a-z0-9_]+))?\s+(.+)$/i);
    if (!m) return null;
    return { t: "say", who: m[1], face: m[2] || "normal", text: m[3] };
  }

  function parse(src) {
    const steps = [];
    const evidence = {};
    let chapter = "";
    let cur = null; // 正在构建的 testimony
    let cond = null; // 当前 @if var=val / @if var!=val 分支条件
    const pushStep = (obj) => {
      if (cond) {
        obj.cond = { key: cond.key, val: cond.val, not: cond.not };
        // 兼容旧属性 when / whenNot
        if (cond.key === "culprit") {
          if (cond.not) obj.whenNot = cond.val;
          else obj.when = cond.val;
        }
      }
      steps.push(obj);
    };
    const lines = String(src || "").replace(/\r/g, "").split("\n");
    for (let raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;

      if (cur) {
        if (line === "@end") { pushStep(cur); cur = null; continue; }
        let m;
        if ((m = line.match(/^(\d+)\s+(.+)$/))) { cur.lines.push({ text: m[2], press: [] }); continue; }
        if (line.startsWith(">")) {
          const body = line.slice(1).trim(), pl = cur.lines[cur.lines.length - 1].press;
          if (body.startsWith("@evidence ")) { pl.push({ t: "evidence", id: body.slice(10).trim() }); continue; }
          const s = parseSay(body); if (s) pl.push(s); continue;
        }
        if (line.startsWith("@hint ")) { cur.hint = parseSay(line.slice(6).trim()); continue; }
        if (line.startsWith("@soft ")) {
          const m2 = line.slice(6).trim().match(/^(\d+)\s+(\S+)\s+(.+)$/);
          if (m2) cur.soft.push(Object.assign({ line: +m2[1], ev: m2[2] }, parseSay(m2[3])));
          continue;
        }
        if (line.startsWith("@reason ")) { cur.reasons = line.slice(8).trim().split("|").map((x) => x.trim()).filter(Boolean); continue; }
        if (line.startsWith("@pretask ")) { cur.pretask = Object.assign({ t: "task" }, parseArgs(line.slice(9))); continue; }
        continue;
      }

      if (line.startsWith("@")) {
        const sp = line.indexOf(" ");
        const cmd = sp < 0 ? line.slice(1) : line.slice(1, sp);
        const rest = sp < 0 ? "" : line.slice(sp + 1).trim();
        if (cmd === "if") {
          const m = rest.match(/^(\w+)(!?=)(\w+)$/);
          if (m) cond = { key: m[1], not: m[2] === "!=", val: m[3] };
          continue;
        }
        if (cmd === "endif") { cond = null; continue; }
        if (cmd === "defev") { const a = parseArgs(rest); evidence[a.id] = a; continue; }
        if (cmd === "chapter") { chapter = rest; pushStep({ t: "chapter", text: rest }); continue; }
        if (cmd === "testimony") {
          const a = parseArgs(rest);
          cur = {
            t: "testimony", id: a.id, who: a.who, face: a.face || "normal", title: a.title,
            answer: +a.answer, ev: a.ev, evs: String(a.ev || "").split(",").filter(Boolean),
            tutorial: a.tutorial === "1", introOnly: a.split === "1", act: a.act || "",
            dict: a.dict || "", needconv: a.needconv || "", gate: a.gate || (a.needconv ? "conv:" + a.needconv : ""),
            reasons: [], soft: [], lines: [], chapter,
          };
          continue;
        }
        if (cmd === "cross") {
          const a = parseArgs(rest), srcStep = steps.find((s) => s.t === "testimony" && s.id === a.id);
          if (srcStep) pushStep(Object.assign({}, srcStep, { introOnly: false, cross: true }));
          continue;
        }
        if (cmd === "note") { pushStep({ t: "note", text: rest }); continue; }
        if (cmd === "caption" || cmd === "bigdanmaku") { pushStep({ t: cmd, text: rest }); continue; }
        if (cmd === "danmaku") { pushStep({ t: "danmaku", items: rest.split("|") }); continue; }
        if (cmd === "fx") { pushStep({ t: "fx", list: rest.split(/\s+/) }); continue; }
        if (cmd === "evidence") { pushStep({ t: "evidence", id: rest }); continue; }
        if (cmd === "sfx") { pushStep({ t: "sfx", name: rest }); continue; }
        const a = parseArgs(rest);
        pushStep(Object.assign({ t: cmd }, a));
        continue;
      }
      const s = parseSay(line);
      if (s) pushStep(s);
    }
    let ch = "";
    steps.forEach((s, i) => { if (s.t === "chapter") ch = s.text; s.chapter = ch; s.i = i; });
    return { steps, evidence };
  }

  // 统一可见性判断：兼容通用 vars 对象与旧 culprit 字段
  function stepVisible(step, varsOrState) {
    if (!step) return false;
    const vars = (varsOrState && varsOrState.vars) ? varsOrState.vars : (varsOrState || {});
    if (step.cond) {
      const cur = vars[step.cond.key] !== undefined ? vars[step.cond.key] : (varsOrState && varsOrState[step.cond.key]);
      if (cur === undefined || cur === null || cur === "") return true;
      return step.cond.not ? String(cur) !== String(step.cond.val) : String(cur) === String(step.cond.val);
    }
    const cul = vars.culprit !== undefined ? vars.culprit : (varsOrState && varsOrState.culprit);
    if (!cul) return true;
    if (step.when && step.when !== cul) return false;
    if (step.whenNot && step.whenNot === cul) return false;
    return true;
  }

  function isBlocking(step, varsOrState) {
    return !!step && BLOCKING.has(step.t) && !step.attach && stepVisible(step, varsOrState);
  }

  function stepKey(step, extra) {
    return step ? (step.id || step.t + "_" + step.i) + (extra || "") : "";
  }

  /* 台词 → 语音文件名（内容哈希，改台词自动失效；与现有语音文件完全一致） */
  function hash(str) {
    let h1 = 0x811c9dc5, h2 = 0x1234567;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
      h2 = Math.imul(h2 ^ c, 2246822519) >>> 0;
    }
    return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
  }
  function plain(text) { return String(text || "").replace(/\{[rgby]:([^}]*)\}/g, "$1"); }
  function voiceId(who, text) { return who + "_" + hash(who + "|" + plain(text)); }

  // 剧集可注入的默认台词/弹幕（不再硬编码特定话数，保持 API 兼容）
  const api = {
    BLOCKING,
    BLOCKING_LIST,
    parse,
    parseArgs,
    stepVisible,
    isBlocking,
    stepKey,
    voiceId,
    plain,
    REACT: {},
    DMS: [],
    setEpisodeData(data) {
      if (!data) return;
      if (data.react) api.REACT = data.react;
      if (Array.isArray(data.dms)) api.DMS = data.dms;
    },
  };
  return api;
});
