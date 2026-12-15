// 通用课堂法庭核心引擎（零剧集硬编码，任务与扩展通过插件注册）
const crypto = require("crypto");

const GOAL = 0.6;
const COOL = 5000;
const GUEST_SEAT = 7963;

function fmtTs(t) {
  if (!t) return "";
  const d = new Date(t), pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function csvCell(v) {
  const s = v == null ? "" : String(v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function createEngine({ parser, net, taskRegistry, persistence, episode, script, port, teacherKey, reloadScript }) {
  const P = parser;
  const ROSTER = persistence.roster;
  const plugin = episode.serverPlugin || {};
  let SCRIPT = script;
  let sse = null;

  const baseSettings = Object.assign(
    {
      voice: "all", bgm: true, sfx: true, volVoice: 0.9, volBgm: 0.4, volSfx: 0.8,
      hostIp: "", prog: "none", crossMode: "reveal",
      pvMode: "zh", stuVideo: "hd", free: false,
    },
    (episode.meta && episode.meta.defaultSettings) || {}
  );

  const S = {
    pos: -1,
    sub: {},
    players: {},
    ans: {},
    firsts: {},
    review: {},
    records: [],
    lobby: { log: [], seq: 0, clearId: 0, paused: false },
    settings: Object.assign({}, baseSettings),
    vars: plugin.initVars ? plugin.initVars(baseSettings) : {},
    pvCmd: null,
    tipBanner: null,
    peekCmd: null,
    sid: "",
    startedAt: 0,
    reviewOpen: false,
    seq: 0,
  };

  function bindSSE(s) { sse = s; }
  function bump() { if (sse) sse.bump(() => { S.seq++; }); }
  function students() { return Object.values(S.players).filter((p) => !p.guest); }
  function curStep(R = S) { return SCRIPT.steps[R.pos]; }
  function keyOf(step, extra) { return P.stepKey(step, extra); }
  function getPlugin(st) { return st && st.t === "task" ? taskRegistry.get(st.type) : null; }

  function isChoice(st, R = S) {
    if (!st || st.t !== "task") return false;
    const plg = getPlugin(st);
    return !!(plg && plg.isChoice && plg.isChoice(st, R));
  }
  function isCrossReveal(st, R = S) {
    return !R.solo && st && st.t === "testimony" && !st.tutorial && S.settings.crossMode !== "instant";
  }
  function isFormal(st) {
    if (!st) return false;
    if (st.t === "testimony" && !st.tutorial) return true;
    const plg = getPlugin(st);
    return !!(plg && plg.isFormal && plg.isFormal(st));
  }

  function stepLabel(st) {
    if (!st) return "";
    if (st.t === "testimony") return "质证·" + (st.title || st.id || "");
    if (st.t === "task") {
      const plg = getPlugin(st);
      if (plg && plg.label) return plg.label(st);
      return st.act || st.type;
    }
    if (plugin.stepLabel) {
      const custom = plugin.stepLabel(st);
      if (custom) return custom;
    }
    return st.t;
  }

  function fmtAns(st, a, extraInfo) {
    if (!a || typeof a !== "object") return "";
    if (st && st.t === "testimony") {
      return "证言" + a.line + "+" + a.ev + (a.cls ? "[" + a.cls + "类]" : "") + (a.reason ? "·理由" + a.reason : "");
    }
    const plg = getPlugin(st);
    if (plg && plg.formatAns) return plg.formatAns(st, a, extraInfo);
    try { return JSON.stringify(a); } catch (e) { return ""; }
  }

  function pushRecord(rec) {
    S.records.push(rec);
    if (S.records.length > 5000) S.records.shift();
  }

  function cleanPlayers(map) {
    const out = {};
    for (const [id, p] of Object.entries(map || {})) {
      if (!p) continue;
      const { room, alive, ...rest } = p;
      out[id] = Object.assign({}, rest, { alive: 0 });
    }
    return out;
  }

  function serializeState() {
    return {
      version: 2,
      episodeId: episode.id,
      savedAt: Date.now(),
      cls: ROSTER.current || "",
      sid: S.sid,
      pos: S.pos,
      sub: S.sub,
      vars: S.vars,
      culprit: S.vars.culprit || "",
      startedAt: S.startedAt,
      reviewOpen: !!S.reviewOpen,
      settings: S.settings,
      players: cleanPlayers(S.players),
      rooms: Object.fromEntries(Object.entries(S.players).filter(([, p]) => p && p.room).map(([id, p]) => [id, p.room])),
      ans: S.ans,
      firsts: S.firsts,
      review: S.review,
      records: S.records,
      lobby: S.lobby,
    };
  }

  function saveStateSync() { persistence.saveStateSync(serializeState()); }
  function scheduleSave() { persistence.scheduleSave(serializeState); }

  function loadState() {
    const raw = persistence.loadRawState();
    if (!raw) return false;
    S.sid = raw.sid || crypto.randomBytes(4).toString("hex");
    S.pos = typeof raw.pos === "number" ? Math.max(-1, Math.min(raw.pos, SCRIPT.steps.length - 1)) : -1;
    S.sub = raw.sub && typeof raw.sub === "object" ? raw.sub : {};
    if (raw.settings && typeof raw.settings === "object") {
      const oldVol = typeof raw.settings.volume === "number" ? raw.settings.volume : null;
      Object.assign(S.settings, raw.settings);
      if (oldVol != null) {
        if (raw.settings.volVoice == null) S.settings.volVoice = Math.min(1, +(oldVol * 1.1).toFixed(2));
        if (raw.settings.volBgm == null) S.settings.volBgm = Math.min(1, +(oldVol * 0.5).toFixed(2));
        if (raw.settings.volSfx == null) S.settings.volSfx = Math.min(1, oldVol);
      }
      delete S.settings.volume;
    }
    const restoredVars = Object.assign(
      {},
      plugin.initVars ? plugin.initVars(S.settings) : {},
      raw.vars && typeof raw.vars === "object" ? raw.vars : {}
    );
    if (raw.culprit && !restoredVars.culprit) restoredVars.culprit = raw.culprit;
    S.vars = plugin.validateVars ? plugin.validateVars(restoredVars, S.settings) : restoredVars;
    S.startedAt = +raw.startedAt || 0;
    S.reviewOpen = !!raw.reviewOpen;
    S.players = cleanPlayers(raw.players);
    if (raw.rooms && typeof raw.rooms === "object") {
      Object.entries(raw.rooms).forEach(([id, room]) => { if (S.players[id] && room && typeof room === "object") S.players[id].room = room; });
    }
    S.ans = raw.ans && typeof raw.ans === "object" ? raw.ans : {};
    S.firsts = raw.firsts && typeof raw.firsts === "object" ? raw.firsts : {};
    S.review = raw.review && typeof raw.review === "object" ? raw.review : {};
    S.records = Array.isArray(raw.records) ? raw.records : [];
    if (raw.lobby && typeof raw.lobby === "object") S.lobby = Object.assign({ log: [], seq: 0, clearId: 0, paused: false }, raw.lobby);
    return true;
  }

  function newSid() { S.sid = crypto.randomBytes(4).toString("hex"); }

  function resetClass() {
    persistence.archiveSession(serializeState());
    newSid();
    S.vars = plugin.initVars ? plugin.initVars(S.settings) : {};
    S.lobby = { log: [], seq: 0, clearId: 0, paused: false };
    S.players = {};
    S.ans = {};
    S.firsts = {};
    S.review = {};
    S.records = [];
    S.reviewOpen = false;
    S.startedAt = 0;
    enterStep(-1);
    saveStateSync();
  }

  /* ---------------- 步骤与房间 ---------------- */
  function stepVisible(s) { return P.stepVisible(s, S); }
  function isBlocking(s) { return P.isBlocking(s, S); }
  function nextBlocking(from) {
    let p = from + 1;
    while (p < SCRIPT.steps.length && !isBlocking(SCRIPT.steps[p])) p++;
    return Math.min(p, SCRIPT.steps.length - 1);
  }
  function prevBlocking(from) {
    let p = from - 1;
    while (p > 0 && !isBlocking(SCRIPT.steps[p])) p--;
    return Math.max(p, 0);
  }

  function newRoom(pid) {
    const R = { solo: pid, pos: -1, sub: {}, ans: {}, firsts: {}, score: 0, hp: 5, cool: 0 };
    enterStep(nextBlocking(-1), R);
    return R;
  }
  function roomFor(pid) {
    const pl = pid && S.players[pid];
    if (!S.settings.free || !pl) return S;
    return (pl.room = pl.room || newRoom(pid));
  }

  function enterStep(pos, R = S) {
    R.pos = Math.max(-1, Math.min(pos, SCRIPT.steps.length - 1));
    const st = curStep(R);
    R.sub = {};
    if (!st) return;
    if (R === S && st.t === "ending") S.reviewOpen = true;
    if (st.t === "testimony") {
      R.sub = st.cross
        ? { phase: "cross", line: 0, open: true, openAt: Date.now(), locked: false, revealed: false, press: null, got: [] }
        : { phase: "intro", line: 0, open: false, locked: false, revealed: false, press: null, got: [] };
    }
    if (st.t === "offline") R.sub = { startAt: Date.now() };
    if (st.t === "task") {
      const plg = getPlugin(st);
      const wait = plg && plg.waitStart ? !!plg.waitStart(st, R) : isChoice(st, R);
      R.sub = wait
        ? { open: false, wait: true, locked: false, revealed: false, startAt: Date.now() }
        : { open: true, locked: false, revealed: false, startAt: Date.now() };
    }
    if (R === S && !S.startedAt && pos >= 0) S.startedAt = Date.now();
  }

  function openTask(R = S) {
    R.sub.wait = false; R.sub.open = true; R.sub.locked = false; R.sub.startAt = Date.now();
  }

  function pressGot(st, R = S) {
    const p = R.sub.press && st.lines[R.sub.press.line].press[R.sub.press.idx];
    if (p && p.t === "evidence" && !R.sub.got.includes(p.id)) R.sub.got.push(p.id);
  }

  function progress(st, R = S) {
    if (!st) return 0;
    const book = R.ans[keyOf(st)] || {};
    if (R.solo) return book[R.solo] && book[R.solo].ok === 1 ? 1 : 0;
    const n = students().length; if (!n) return 0;
    if (isCrossReveal(st, R) && !R.sub.revealed) {
      return Object.keys(book).filter((id) => !(S.players[id] && S.players[id].guest)).length / n;
    }
    return Object.entries(book).filter(([id, x]) => x.ok === 1 && !(S.players[id] && S.players[id].guest)).length / n;
  }

  function revealTask(R = S) {
    const st = curStep(R);
    R.sub.locked = true; R.sub.revealed = true; R.sub.revealAt = Date.now();
    if (!st || R.sub.scored) return;
    if (isChoice(st, R)) {
      R.sub.scored = true;
      const key = keyOf(st), book = R.ans[key] || {};
      const plg = getPlugin(st);
      const pts = (plg && plg.revealPoints && plg.revealPoints(st)) || { base: 10, bonus: [5, 3, 1] };
      const f = (R.firsts[key] = []);
      Object.entries(book).filter(([, x]) => x.ok === 1).sort((a, b) => a[1].t - b[1].t).forEach(([id, x]) => {
        const pl = S.players[id]; if (!pl) return;
        let g = pts.base;
        if (!pl.guest) { g += pts.bonus[f.length] || 0; f.push(id); }
        x.gain = g; pl.score += g;
      });
      if (R === S) {
        Object.entries(book).forEach(([id, x]) => {
          const pl = S.players[id]; if (!pl || pl.guest) return;
          pushRecord({ t: Date.now(), kind: "class", pid: id, seat: pl.seat || 0, name: pl.name, ip: pl.ip || "", key, label: stepLabel(st) + "（公布结算）", ansText: fmtAns(st, x.a, x), a: x.a, ok: x.ok, tries: x.tries || 1, gain: x.gain || 0 });
        });
      }
    } else if (isCrossReveal(st, R)) {
      R.sub.scored = true;
      const key = keyOf(st), book = R.ans[key] || {};
      const f = (R.firsts[key] = []);
      Object.entries(book).filter(([, x]) => x.ok === 1).sort((a, b) => a[1].t - b[1].t).forEach(([id, x]) => {
        const pl = S.players[id]; if (!pl) return;
        const g = x.reasonOk ? 25 : 15;
        x.gain = g; x.tier = x.reasonOk ? "perfect" : "partial";
        pl.score += g;
        if (!pl.guest) f.push(id);
      });
      if (R === S) {
        Object.entries(book).forEach(([id, x]) => {
          const pl = S.players[id]; if (!pl || pl.guest) return;
          pushRecord({ t: Date.now(), kind: "class", pid: id, seat: pl.seat || 0, name: pl.name, ip: pl.ip || "", key, label: stepLabel(st) + "（公布结算）", ansText: fmtAns(st, x.a, x), a: x.a, ok: x.ok, reasonOk: x.reasonOk, tier: x.tier || "", tries: x.tries || 1, gain: x.gain || 0 });
        });
      }
    }
  }

  function next(R = S) {
    const st = curStep(R);
    if (st && st.t === "testimony") {
      const sub = R.sub;
      if (sub.press) {
        const pl = st.lines[sub.press.line].press;
        if (sub.press.idx < pl.length - 1) { sub.press.idx++; pressGot(st, R); return; }
        sub.press = null; return;
      }
      if (sub.hint) { sub.hint = false; return; }
      if (sub.phase === "intro") {
        if (sub.line < st.lines.length - 1) { sub.line++; return; }
        if (st.introOnly) return enterStep(nextBlocking(R.pos), R);
        sub.phase = "cross"; sub.line = 0; sub.open = true; sub.openAt = Date.now(); return;
      }
      if (sub.phase === "cross" && !sub.revealed) {
        if (progress(st, R) >= GOAL) { revealTask(R); return; }
        if (R.solo) return;
        sub.line = (sub.line + 1) % st.lines.length; return;
      }
    }
    if (st && st.t === "task" && R.sub.wait) { openTask(R); return; }
    const plg = getPlugin(st);
    if (plg && plg.onNext && plg.onNext(st, R, { revealTask: () => revealTask(R) })) return;
    if (st && st.t === "task" && isChoice(st, R) && !R.sub.revealed) { revealTask(R); return; }
    enterStep(nextBlocking(R.pos), R);
  }

  function prev(R = S) {
    const st = curStep(R);
    if (st && st.t === "testimony" && R.sub.phase === "cross" && !R.sub.revealed && !R.solo) {
      R.sub.line = (R.sub.line - 1 + st.lines.length) % st.lines.length; return;
    }
    if (st && st.t === "testimony" && R.sub.phase === "intro" && R.sub.line > 0) {
      R.sub.line--; return;
    }
    enterStep(prevBlocking(R.pos), R);
  }

  /* ---------------- 判分与答题 ---------------- */
  function bonus(key, pl, R = S) {
    if (R.solo || pl.guest) return 0;
    const f = (R.firsts[key] = R.firsts[key] || []);
    f.push(pl.id);
    return [5, 3, 1][f.length - 1] || 0;
  }

  function judge(step, a, pl) {
    if (step.t === "testimony") {
      const hit = +a.line === step.answer && step.evs.includes(a.ev);
      if (!hit) return 0;
      if (step.needconv && a.cls !== undefined) return String(a.cls).toUpperCase() === "C" ? 1 : 0;
      return 1;
    }
    const plg = getPlugin(step);
    if (plg && plg.judge) return plg.judge(step, a, { player: pl, S, vars: S.vars, net });
    return 0;
  }

  function answer(pid, body) {
    const pl = S.players[pid]; if (!pl) return { err: "请先登录" };
    const R = roomFor(pid), H = R === S ? pl : R;
    const st = curStep(R); if (!st) return { err: "还没开始" };
    const key = keyOf(st);
    if (body.key !== key) return { err: "这道题已经过去了" };
    if (st.t === "testimony" && !(R.sub.phase === "cross" && R.sub.open && !R.sub.locked)) return { err: "现在还不能出示" };
    if (st.t === "task" && !(R.sub.open && !R.sub.locked)) return { err: "作答已锁定" };
    const now = Date.now();
    if (H.cool > now) return { err: "冷静中……先翻翻证物册", coolLeft: H.cool - now };
    const book = (R.ans[key] = R.ans[key] || {});
    const prevA = book[pl.id];
    const elapsedSec = +Math.max(0, (now - (R.sub.openAt || R.sub.startAt || now)) / 1000).toFixed(1);
    const plg = getPlugin(st);

    // 1. 统一公布选择题
    if (isChoice(st, R)) {
      const ok = judge(st, body.a, pl), tries = (prevA ? prevA.tries : 0) + 1;
      book[pl.id] = { a: body.a, ok, t: now, tries };
      if (R === S && !pl.guest) pushRecord({ t: now, kind: "class", pid: pl.id, seat: pl.seat || 0, name: pl.name, ip: pl.ip || "", key, label: stepLabel(st), ansText: fmtAns(st, body.a), a: body.a, ok, tries, gain: 0, elapsedSec });
      bump();
      return { saved: true, choice: body.a.choice || body.a.cls };
    }

    // 2. 任务插件自定义处理（如极速打码逐步上报、ipconfig 改回本机 IP 升级）
    if (plg && plg.handleAnswer) {
      const customRes = plg.handleAnswer({
        st, a: body.a, pl, R, H, S, key, book, prevA, now, elapsedSec,
        judge: () => judge(st, body.a, pl),
        stepLabel: () => stepLabel(st),
        fmtAns: (x, info) => fmtAns(st, x, info),
        pushRecord, bump, net,
      });
      if (customRes !== undefined) return customRes;
    }

    // 3. 质证温和引导（无论统一公布还是即时判定均先温和提示）
    if (st.t === "testimony" && !judge(st, body.a, pl)) {
      const soft0 = (st.soft || []).find((x) => x.line === +body.a.line && x.ev === body.a.ev);
      if (soft0) return { ok: 0, soft: { who: soft0.who, face: soft0.face, text: soft0.text }, hp: H.hp };
    }

    // 4. 正式质证（选定后统一公布模式）
    if (isCrossReveal(st, R)) {
      const ok = judge(st, body.a, pl);
      const hasReasons = st.reasons && st.reasons.length > 0;
      const reasonOk = !hasReasons || +body.a.reason === 1 ? 1 : 0;
      const tries = (prevA ? prevA.tries : 0) + 1;
      book[pl.id] = { a: body.a, ok, reasonOk, t: now, tries };
      if (R === S && !pl.guest) pushRecord({ t: now, kind: "class", pid: pl.id, seat: pl.seat || 0, name: pl.name, ip: pl.ip || "", key, label: stepLabel(st), ansText: fmtAns(st, body.a), a: body.a, ok, reasonOk, tries, gain: 0, elapsedSec });
      bump();
      return { saved: true, mode: "reveal", line: +body.a.line, ev: body.a.ev, reason: +body.a.reason || 0 };
    }

    // 5. 已答对则直接返回
    if (prevA && prevA.ok === 1) {
      return { ok: 1, already: true, kind: prevA.kind };
    }

    // 6. 即时判定
    const ok = judge(st, body.a, pl);
    const tries = (prevA ? prevA.tries : 0) + 1;
    const broke = !!(prevA && prevA.broke);
    const recKind = plg && plg.answerKind ? plg.answerKind(st, body.a, pl, net) : undefined;
    book[pl.id] = { a: body.a, ok, t: now, tries, broke, kind: recKind };
    let gain = 0, rank = 0, revive = false, order = 0;

    if (ok === 1) {
      if (st.t === "testimony" && st.tutorial) {
        gain = 5;
      } else if (isFormal(st)) {
        if (tries === 1) {
          const f = (R.firsts[key] = R.firsts[key] || []);
          if (pl.guest && !R.solo) gain = 20 + ([15, 10, 5][f.length] || 0);
          else { f.push(pl.id); rank = R.solo ? 0 : f.length; gain = 20 + ([15, 10, 5][f.length - 1] || 0); }
        } else {
          gain = tries === 2 && !broke ? 10 : 5;
        }
      } else if (plg && plg.scoreInstant) {
        gain = plg.scoreInstant({ st, a: body.a, tries, key, pl, R, bonus: () => bonus(key, pl, R) });
      } else {
        const base = (plg && plg.baseScore) || 10;
        gain = Math.max(base - (tries - 1) * 3, 2) + (tries === 1 ? bonus(key, pl, R) : 0);
      }
      H.score += gain;
      order = R.solo ? 1 : Object.entries(book).filter(([id, x]) => x.ok === 1 && !(S.players[id] && S.players[id].guest)).length;
      if (R.solo && st.t === "testimony") { R.sub.locked = true; R.sub.revealed = true; R.sub.revealAt = now; }
    } else if (isFormal(st)) {
      H.cool = now + COOL;
      if (st.t === "testimony") {
        H.hp = Math.max(0, H.hp - 1);
        if (H.hp === 0) {
          revive = true; book[pl.id].broke = true;
          setTimeout(() => { if (H.hp === 0) { H.hp = 1; bump(); } }, COOL);
        }
      }
      setTimeout(bump, COOL + 50);
    }

    if (plg && plg.onAnswerExtra) plg.onAnswerExtra(st, body.a, pl, net);
    book[pl.id].gain = gain;
    if (R === S && !pl.guest) pushRecord({ t: now, kind: "class", pid: pl.id, seat: pl.seat || 0, name: pl.name, ip: pl.ip || "", key, label: stepLabel(st), ansText: fmtAns(st, body.a, book[pl.id]), a: body.a, ok, tries, gain, elapsedSec });
    bump();
    return { ok, gain, rank, order, hp: H.hp, tries, coolLeft: H.cool > now ? H.cool - now : 0, revive, kind: book[pl.id].kind, free: !!R.solo };
  }

  /* ---------------- 统计与报表 ---------------- */
  function whoList() {
    const st = curStep(S);
    if (!st || !(st.t === "testimony" || st.t === "task")) return { list: [] };
    const book = S.ans[keyOf(st)] || {};
    const plg = getPlugin(st);
    const list = students().map((p) => {
      const b = book[p.id];
      let k = "";
      if (b) {
        if (st.t === "testimony") k = b.a.line + "|" + b.a.ev;
        else if (plg && plg.whoKey) k = plg.whoKey(st, b);
      }
      const rawSt = !b ? "none" : b.ok === 1 ? "ok" : "no";
      const ansTxt = b ? fmtAns(st, b.a, b) : "";
      return {
        seat: p.seat || 0, name: p.name,
        st: !b ? "none" : (isChoice(st) || isCrossReveal(st)) && !S.sub.revealed ? "ans" : b.ok === 1 ? "ok" : "no",
        rawSt, k, ansTxt, tries: b ? b.tries : 0, alive: p.alive > 0,
      };
    }).sort((a, b) => (a.seat || 999) - (b.seat || 999) || String(a.name).localeCompare(b.name, "zh"));
    return { key: keyOf(st), list };
  }

  function stats(step, R = S) {
    const key = keyOf(step), book = R.ans[key] || {};
    const arr = Object.entries(book).filter(([id]) => R.solo || !(S.players[id] && S.players[id].guest)).map((x) => x[1]);
    const dist = {};
    const plg = getPlugin(step);
    arr.forEach((x) => {
      if (plg && plg.collectStats) { plg.collectStats(step, x, dist); return; }
      let k;
      if (step.t === "testimony") k = x.a.line + "|" + x.a.ev;
      else if (plg && plg.statKey) k = plg.statKey(step, x);
      else k = x.ok ? "ok" : "no";
      dist[k] = (dist[k] || 0) + 1;
    });
    const hid = (isChoice(step, R) || isCrossReveal(step, R)) && !R.sub.revealed;
    if (hid) {
      return { key, answered: arr.length, correct: 0, dist: {}, goal: GOAL * 100, hidden: true, progress: +((arr.length / Math.max(1, students().length)) * 100).toFixed(0), firsts: [] };
    }
    return {
      key, answered: arr.length, correct: arr.filter((x) => x.ok === 1).length, dist, goal: GOAL * 100,
      progress: +(progress(step, R) * 100).toFixed(0),
      firsts: (R.firsts[key] || []).slice(0, 5).map((id) => ({ name: S.players[id]?.name, sec: Math.max(0, (book[id].t - (R.sub.openAt || R.sub.startAt || book[id].t)) / 1000).toFixed(1) })),
    };
  }

  function solversBefore(R) {
    for (let i = R.pos - 1; i >= 0; i--) {
      const s = SCRIPT.steps[i];
      if (!((s.t === "testimony" && !s.introOnly) || s.t === "task")) continue;
      const book = R.ans[keyOf(s)] || {};
      return Object.entries(book)
        .filter(([id, x]) => x.ok === 1 && S.players[id] && (R.solo || !S.players[id].guest))
        .sort((a, b) => a[1].t - b[1].t).slice(0, 80).map(([id]) => S.players[id].name);
    }
    return [];
  }

  function wallActive(pos) {
    for (let i = pos; i >= 0; i--) {
      const s = SCRIPT.steps[i];
      if (s.t === "wall" || (s.t === "offline" && s.wall)) return true;
      if (["say", "note", "fx", "sfx", "anim"].includes(s.t)) continue;
      return false;
    }
    return false;
  }

  function dmlog() {
    const two = (n) => String(n).padStart(2, "0"), tm = (t) => { const d = new Date(t); return two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds()); };
    const src = S.lobby.log;
    if (src.length) {
      const rows = src.map((x) => ({ t: tm(x.t), ip: x.ip, name: x.name, text: x.text }));
      const byS = {}, byT = {};
      src.forEach((x) => {
        const sk = x.name + "|" + (x.ip || "");
        (byS[sk] = byS[sk] || { name: x.name, ip: x.ip || "", n: 0 }).n++;
        byT[x.text] = (byT[x.text] || 0) + 1;
      });
      const byStudent = Object.values(byS).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, "zh"));
      const maxN = byStudent.length ? byStudent[0].n : 0;
      const topSenders = maxN ? byStudent.filter((x) => x.n === maxN).map((x) => ({ name: x.name, n: x.n })) : [];
      const byText = Object.entries(byT).map(([text, n]) => ({ text, n })).sort((a, b) => b.n - a.n);
      return { kind: "dm", rows, stat: { total: src.length, users: byStudent.length, topSenders, count666: byT["666"] || 0, byStudent, byText } };
    }
    const jRows = students().slice().sort((a, b) => (a.joined || 0) - (b.joined || 0)).map((p) => ({ t: tm(p.joined), ip: p.ip, name: p.name, text: "登录侦探手册" }));
    return { kind: "join", rows: jRows, stat: { total: jRows.length, users: jRows.length, topSenders: [], count666: 0, byStudent: [], byText: [] } };
  }

  function classAchieve() {
    const players = students();
    const byId = Object.fromEntries(players.map((p) => [p.id, p]));
    const crossKeys = new Set(SCRIPT.steps.filter((s) => s.t === "testimony" && !s.introOnly).map((s) => keyOf(s)));
    const formalCrossKeys = new Set(SCRIPT.steps.filter((s) => s.t === "testimony" && !s.introOnly && !s.tutorial).map((s) => keyOf(s)));
    let crossWins = 0, totalAns = 0, totalRight = 0;
    const activeCount = {}, firstShotCount = {}, hasRight = new Set();
    for (const [k, book] of Object.entries(S.ans)) {
      for (const [id, x] of Object.entries(book || {})) {
        if (!byId[id]) continue;
        totalAns++;
        activeCount[id] = (activeCount[id] || 0) + 1;
        if (x.ok === 1) {
          totalRight++; hasRight.add(id);
          if (crossKeys.has(k)) crossWins++;
          if (formalCrossKeys.has(k) && x.tries === 1) firstShotCount[id] = (firstShotCount[id] || 0) + 1;
        }
      }
    }
    const topNames = (scoreFn) => {
      const scored = players.map((p) => [p, scoreFn(p)]).filter(([, v]) => v > 0);
      if (!scored.length) return { val: 0, names: [], total: 0 };
      const mx = Math.max(...scored.map(([, v]) => v));
      const list = scored.filter(([, v]) => v === mx).map(([p]) => p.name);
      return { val: mx, names: list.slice(0, 3), total: list.length };
    };
    const awards = [];
    const steady = players.filter((p) => p.hp >= 5 && hasRight.has(p.id)).map((p) => p.name);
    if (steady.length) awards.push({ icon: "heart", title: "稳如泰山奖", desc: "全程红心一颗没丢", names: steady.slice(0, 3), total: steady.length });
    const pressTop = topNames((p) => p.presses || 0);
    if (pressTop.val > 0) awards.push({ icon: "ear", title: "最佳追问奖", desc: `追问了 ${pressTop.val} 句证言`, names: pressTop.names, total: pressTop.total });
    else {
      const actTop = topNames((p) => activeCount[p.id] || 0);
      if (actTop.val > 0) awards.push({ icon: "bulb", title: "勤学侦探奖", desc: `参与了 ${actTop.val} 项推理`, names: actTop.names, total: actTop.total });
    }
    const shotTop = topNames((p) => firstShotCount[p.id] || 0);
    if (shotTop.val > 0) awards.push({ icon: "bolt", title: "火眼金睛奖", desc: `正式质证一次命中 ${shotTop.val} 次`, names: shotTop.names, total: shotTop.total });
    return { joined: players.length, crossWins, totalAns, totalRight, accuracy: totalAns ? Math.round((totalRight / totalAns) * 100) : 0, awards };
  }

  /* ---------------- 广播快照（共享基态只算一次） ---------------- */
  function buildSharedSnapshot() {
    const now = Date.now();
    const players = students();
    const lan = net.lanIPs();
    const lan0 = S.settings.hostIp || (lan[0] || {}).ip || "";
    const sample = (players.find((p) => /^10\./.test(p.ip || "")) || players.find((p) => p.ip && !p.ip.startsWith("127.")) || {}).ip || lan0;
    const stMain = curStep(S);
    const tipBanner = S.tipBanner && S.tipBanner.text && now - S.tipBanner.t < (S.tipBanner.ttl || 10000) ? S.tipBanner : null;
    const rosterInfo = { current: ROSTER.current, classes: Object.entries(ROSTER.classes).map(([name, m]) => ({ name, n: Object.keys(m).length })) };
    const guests = Object.values(S.players).filter((p) => p.guest).length;
    const lobbyDm = S.pos < 0 ? { dm: S.lobby.log.filter((x) => x.id > S.lobby.clearId).slice(-15).map((x) => ({ id: x.id, name: x.name, text: x.text })), paused: S.lobby.paused } : null;
    const lobbyStat = S.pos < 0 ? (plugin.lobbyStats ? plugin.lobbyStats(players, S) : { dmN: S.lobby.log.length, paused: S.lobby.paused, ipOk: 0, baseOk: 0, todo: [] }) : null;
    const mainStats = stMain && (stMain.t === "testimony" || stMain.t === "task") ? stats(stMain, S) : null;
    const mainWall = stMain && wallActive(S.pos) ? players.map((p) => ({ name: p.name, ip: p.ip })) : null;
    const mainDmlog = stMain && stMain.t === "dmlog" ? dmlog() : null;
    const mainSolvers = stMain && stMain.t === "bubble" ? solversBefore(S) : null;
    const mainCredits = stMain && stMain.t === "ending" ? players.slice().sort((a, b) => (a.seat || 99) - (b.seat || 99)).map((p) => p.name) : null;
    const mainRank = stMain && (stMain.t === "rank" || stMain.t === "ending") ? players.slice().sort((a, b) => b.score - a.score).slice(0, 5).map((p) => ({ name: p.name, score: p.score })) : null;
    const mainAchieve = mainRank ? classAchieve() : null;
    const teacherBoard = players.slice().sort((a, b) => b.score - a.score).map((p) => ({ seat: p.seat, name: p.name, ip: p.ip, score: p.score, hp: p.hp, alive: p.alive, reportedIp: p.reportedIp }));
    const teacherWho = stMain && (stMain.t === "testimony" || stMain.t === "task") ? whoList().list : null;
    return {
      now, players, lan, sample, stMain, tipBanner, rosterInfo, guests,
      lobbyDm, lobbyStat, mainStats, mainWall, mainDmlog, mainSolvers, mainCredits, mainRank, mainAchieve,
      teacherBoard, teacherWho,
      online: players.filter((p) => p.alive).length,
      joined: players.length,
    };
  }

  function buildClientState(shared, role, pid) {
    const R = (role === "student" || role === "viewer") ? roomFor(pid) : S;
    const isMain = R === S;
    const st = curStep(R);
    const o = {
      episodeId: episode.id,
      seq: S.seq, pos: R.pos, total: SCRIPT.steps.length, sub: R.sub,
      settings: S.settings, vars: S.vars, culprit: S.vars.culprit || "", free: !!R.solo,
      online: shared.online, joined: shared.joined,
      startedAt: S.startedAt, serverNow: shared.now, sample: shared.sample,
    };
    if (st && (st.t === "testimony" || st.t === "task")) o.stats = isMain ? shared.mainStats : stats(st, R);
    if (st && (isMain ? shared.mainWall : wallActive(R.pos))) o.wall = isMain ? shared.mainWall : shared.players.map((p) => ({ name: p.name, ip: p.ip }));
    if (R.pos < 0 && role !== "teacher") o.lobby = shared.lobbyDm || { dm: S.lobby.log.filter((x) => x.id > S.lobby.clearId).slice(-15).map((x) => ({ id: x.id, name: x.name, text: x.text })), paused: S.lobby.paused };
    if (st && st.t === "dmlog") o.dmlog = isMain ? shared.mainDmlog : dmlog();
    if (st && st.t === "bubble") o.solvers = isMain ? shared.mainSolvers : solversBefore(R);
    if (st && st.t === "ending") o.credits = shared.mainCredits || shared.players.slice().sort((a, b) => (a.seat || 99) - (b.seat || 99)).map((p) => p.name);
    if (st && (st.t === "rank" || st.t === "ending")) {
      o.rank = shared.mainRank || shared.players.slice().sort((a, b) => b.score - a.score).slice(0, 5).map((p) => ({ name: p.name, score: p.score }));
      o.achieve = shared.mainAchieve || classAchieve();
    }
    if (shared.tipBanner) o.tipBanner = shared.tipBanner;

    if (plugin.extendPublicState) {
      plugin.extendPublicState(o, { role, pid, room: R, step: st, players: shared.players, S });
    }

    if (role === "teacher") {
      o.board = shared.teacherBoard;
      if (shared.teacherWho) o.who = shared.teacherWho;
      o.lan = shared.lan; o.port = port;
      o.review = Object.values(S.review);
      if (shared.lobbyStat) o.lobbyStat = shared.lobbyStat;
    }
    if (role === "stage") {
      o.lan = shared.lan; o.port = port; o.teacherKey = teacherKey;
      if (S.pvCmd) o.pvCmd = S.pvCmd;
      if (S.peekCmd) o.peekCmd = S.peekCmd;
      if (S.pos < 0 && shared.lobbyStat) o.lobbyStat = { ipOk: shared.lobbyStat.ipOk || 0, baseOk: shared.lobbyStat.baseOk || 0, paused: S.lobby.paused };
    }
    if (role === "teacher" || role === "stage") {
      o.roster = shared.rosterInfo;
      o.guests = shared.guests;
    }
    if (role === "student" && pid && S.players[pid]) {
      const pl = S.players[pid], H = R === S ? pl : R, pp = pl.pre || {};
      o.me = {
        guest: !!pl.guest,
        pre: { ok: !!pp.ok, ip: pp.ok ? pp.tried : "", base: !!pp.base, kind: pp.kind || "", clues: pp.clues || [] },
        name: pl.name, ip: pl.ip, score: H.score, hp: H.hp,
        rank: shared.players.filter((p) => p.score > pl.score).length + 1,
        classScore: pl.score, coolLeft: Math.max(0, (H.cool || 0) - shared.now),
      };
      if (st) {
        const b = (R.ans[keyOf(st)] || {})[pid];
        const hideOk = (isChoice(st, R) || isCrossReveal(st, R)) && !R.sub.revealed;
        o.myAns = b ? { a: b.a, ok: hideOk ? null : b.ok, reasonOk: hideOk ? null : b.reasonOk, tier: hideOk ? null : b.tier, tries: b.tries, gain: hideOk ? 0 : b.gain } : null;
      }
    }
    return o;
  }

  /* ---------------- 报表与 CSV 导出 ---------------- */
  function loadSessionData(sessionId) {
    if (!sessionId || sessionId === "current") return Object.assign(serializeState(), { id: "current" });
    return persistence.loadHistory(sessionId);
  }

  function buildRecordsReport(sessionId) {
    const data = loadSessionData(sessionId);
    if (!data) return null;
    const tasks = [], seenKey = new Set();
    SCRIPT.steps.forEach((s) => {
      if ((s.t === "testimony" && !s.introOnly) || s.t === "task") {
        const k = keyOf(s);
        if (seenKey.has(k)) return;
        seenKey.add(k);
        tasks.push({ key: k, label: stepLabel(s), t: s.t, type: s.type || "testimony", step: s });
      }
    });
    const players = Object.values(data.players || {}).filter((p) => p && !p.guest)
      .sort((a, b) => (a.seat || 999) - (b.seat || 999) || String(a.name).localeCompare(b.name, "zh"));
    const ansMap = data.ans || {}, revMap = data.review || {};
    const stuRows = players.map((p) => {
      const byTask = {}; let ansCount = 0, okCount = 0;
      tasks.forEach((tk) => {
        const b = (ansMap[tk.key] || {})[p.id]; if (!b) return;
        ansCount++; if (b.ok === 1) okCount++;
        byTask[tk.key] = { ansText: fmtAns(tk.step, b.a, b), ok: b.ok, reasonOk: b.reasonOk, tier: b.tier || "", tries: b.tries || 1, gain: b.gain || 0, t: b.t || 0 };
      });
      const rv = revMap[p.id] || revMap["n:" + p.name] || null;
      return {
        id: p.id, seat: p.seat || 0, name: p.name, ip: p.ip || "", reportedIp: p.reportedIp || "",
        score: p.score || 0, hp: p.hp != null ? p.hp : 5, presses: p.presses || 0,
        preOk: !!(p.pre && p.pre.ok), ansCount, okCount, byTask,
        review: rv ? { best: rv.best || 0, last: rv.last || 0, n: rv.n || 0, total: rv.total || 10, attempts: rv.attempts || [] } : null,
      };
    });
    const knownIds = new Set(players.map((p) => p.id)), knownNames = new Set(players.map((p) => p.name));
    Object.entries(revMap).forEach(([k, rv]) => {
      if (!rv || knownIds.has(k) || knownNames.has(rv.name)) return;
      stuRows.push({
        id: k, seat: 0, name: rv.name, ip: "", reportedIp: "", score: 0, hp: 5, presses: 0, preOk: false, ansCount: 0, okCount: 0, byTask: {},
        review: { best: rv.best || 0, last: rv.last || 0, n: rv.n || 0, total: rv.total || 10, attempts: rv.attempts || [] },
      });
    });
    return {
      session: { id: data.id, cls: data.cls || "未选班级", startedAt: data.startedAt || 0, savedAt: data.savedAt || 0, culprit: (data.vars && data.vars.culprit) || data.culprit || "", playerCount: stuRows.length, recordCount: (data.records || []).length },
      tasks: tasks.map(({ key, label, t, type }) => ({ key, label, t, type })),
      students: stuRows,
      records: (data.records || []).slice(-1000).reverse(),
      history: persistence.listHistory(),
    };
  }

  function exportRecordsCsv(sessionId, type) {
    const rep = buildRecordsReport(sessionId);
    if (!rep) return null;
    const rows = [];
    if (type === "log") {
      rows.push(["时间", "来源", "座号", "姓名", "设备IP", "题号", "题目", "作答内容", "对错", "推理档位", "尝试次数", "得分", "用时(秒)"]);
      (loadSessionData(sessionId).records || []).forEach((r) => {
        rows.push([
          fmtTs(r.t), r.kind === "review" ? "侦探训练营" : "课堂作答", r.seat || "", r.name || "", r.ip || "",
          r.key || "", r.label || "", r.ansText || "",
          r.ok === 1 ? "对" : r.ok === 0 ? "错" : "已提交",
          r.tier === "perfect" ? "完美推理" : r.tier === "partial" ? "找到矛盾" : "",
          r.tries || 1, r.gain != null ? r.gain : "", r.elapsedSec != null ? r.elapsedSec : "",
        ]);
      });
    } else {
      rows.push(["座号", "姓名", "设备IP", "自报IP", "课堂积分", "剩余红心", "追问数", "课上答对/已答", "训练营最好成绩", "训练营次数", ...rep.tasks.map((t) => t.label)]);
      rep.students.forEach((s) => {
        const cells = [
          s.seat || "", s.name, s.ip, s.reportedIp, s.score, s.hp, s.presses, `${s.okCount}/${s.ansCount}`,
          s.review ? `${s.review.best}/${s.review.total}` : "", s.review ? s.review.n : "",
        ];
        rep.tasks.forEach((t) => {
          const b = s.byTask[t.key];
          if (!b) { cells.push(""); return; }
          const stTxt = b.ok === 1 ? (b.tier === "perfect" ? "完美" : b.tier === "partial" ? "矛盾对" : "对") : "错";
          cells.push(`${stTxt}｜${b.ansText}(+${b.gain || 0}分/${b.tries}次)`);
        });
        rows.push(cells);
      });
    }
    return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  }

  /* ---------------- 业务动作 ---------------- */
  function joinPlayer(b, req) {
    let name = String(b.name || "").replace(/\s+/g, "").slice(0, 12);
    const seat = parseInt(b.seat, 10);
    if (!name) return { err: "请输入名字" };
    const guest = seat === GUEST_SEAT;
    if (b.auto && b.sid !== S.sid) return { err: "请重新登录", expired: 1, sameCls: (b.cls || "") === (ROSTER.current || "") };
    const roll = ROSTER.current && ROSTER.classes[ROSTER.current];
    if (!guest && roll && roll[seat] && roll[seat] !== name && roll[seat].length > name.length && roll[seat].endsWith(name)) name = roll[seat];
    let pl = b.pid && S.players[b.pid];
    if (pl && (pl.name !== name || (pl.seat !== seat && b.seat != null))) pl = null;
    if (!pl) {
      if (!guest && !(seat >= 1 && seat <= 60)) return { err: "座号是 1~60 的数字" };
      if (!guest && roll) {
        if (!roll[seat]) return { err: ROSTER.current + " 的名单里没有 " + seat + " 号，请检查座号" };
        if (roll[seat] !== name) return { err: "座号和名字对不上，请检查" };
      }
      const same = Object.values(S.players).find((x) => (guest ? x.guest && x.name === name : !x.guest && x.seat === seat && x.name === name));
      pl = same || { id: crypto.randomBytes(6).toString("hex"), name, seat: guest ? 0 : seat, guest, score: 0, hp: 5, cool: 0, presses: 0, pressSet: {}, joined: Date.now(), alive: 0 };
      S.players[pl.id] = pl;
    }
    pl.name = name; pl.ip = net.clientIP(req);
    bump();
    return { pid: pl.id, ip: pl.ip, name: pl.name, seat: pl.guest ? GUEST_SEAT : pl.seat, server: req.headers.host, sid: S.sid, cls: ROSTER.current || "", episodeId: episode.id };
  }

  function leavePlayer(b) {
    const pl = S.players[b.pid];
    if (pl) {
      const used = pl.score > 0 || (pl.pre && pl.pre.ok) || Object.values(S.ans).some((bk) => bk[pl.id]);
      if (!used) { delete S.players[pl.id]; bump(); }
    }
    return { ok: 1 };
  }

  function submitReview(b, req) {
    const pl = S.players[b.pid];
    if (pl && pl.guest) return { ok: 1 };
    const name = String((pl && pl.name) || b.name || "").trim().slice(0, 12);
    if (!name) return { err: "no name", __code: 400 };
    const k = (pl && pl.id) || "n:" + name, total = Math.max(1, +b.total || 10), score = Math.max(0, Math.min(total, +b.score || 0));
    const r = (S.review[k] = S.review[k] || { name, best: 0, last: 0, n: 0, total, attempts: [] });
    r.attempts = r.attempts || [];
    const att = {
      t: Date.now(), score, total,
      tierScore: Array.isArray(b.tierScore) ? b.tierScore.slice(0, 3) : null,
      tierTotal: Array.isArray(b.tierTotal) ? b.tierTotal.slice(0, 3) : null,
      usedHintN: +b.usedHintN || 0,
      details: Array.isArray(b.details) ? b.details.slice(0, 20) : [],
    };
    r.attempts.push(att); if (r.attempts.length > 20) r.attempts.shift();
    r.n++; r.last = score; r.best = Math.max(r.best, score); r.total = total;
    const tierTxt = att.tierScore && att.tierTotal ? `（①${att.tierScore[0]}/${att.tierTotal[0]} ②${att.tierScore[1]}/${att.tierTotal[1]} ③${att.tierScore[2]}/${att.tierTotal[2]}）` : "";
    pushRecord({ t: att.t, kind: "review", pid: k, seat: (pl && pl.seat) || 0, name, ip: (pl && pl.ip) || net.clientIP(req), key: "review_" + r.n, label: "侦探训练营·第" + r.n + "次", ansText: `${score}/${total}${tierTxt}${att.usedHintN ? "·用提示" + att.usedHintN + "题" : ""}`, a: att, ok: score >= Math.ceil(total * 0.6) ? 1 : 0, tries: r.n, gain: score });
    bump();
    return { ok: 1, best: r.best, n: r.n };
  }

  function handleLobby(b) {
    const pl = S.players[b.pid];
    if (!pl) return { err: "请先登录" };
    const pre = (pl.pre = pl.pre || { ok: false, base: false, clues: [], lastDm: 0 });
    const give = (id) => { if (pre.clues.includes(id)) return ""; pre.clues.push(id); return id; };
    const dms = (episode.cast && episode.cast.dms) || [];
    const requireUnlock = !(episode.meta && episode.meta.lobbyDmUnlocked);

    if (b.act === "dm") {
      const text = dms[+b.i];
      let r = {};
      if (!text) r = { err: "没有这条弹幕" };
      else if (requireUnlock && !pre.ok) r = { err: "先完成「侦探终端调试」才能发弹幕" };
      else if (S.lobby.paused) r = { err: "老师暂停了弹幕，稍等一下" };
      else if (Date.now() - pre.lastDm < 5000) r = { err: "发太快啦，5 秒后再发", left: pre.lastDm + 5000 - Date.now() };
      else if (pl.guest) { pre.lastDm = Date.now(); r = { ok: 1 }; }
      else {
        pre.lastDm = Date.now();
        S.lobby.log.push({ id: ++S.lobby.seq, t: Date.now(), name: pl.name, ip: pl.ip, text });
        if (S.lobby.log.length > 300) S.lobby.log.shift();
        r = { ok: 1 };
      }
      bump();
      return r;
    }

    if (plugin.handleLobby) {
      const r = plugin.handleLobby(pl, b, { pre, give, S, dms, net });
      bump();
      return r || {};
    }
    return {};
  }

  function handleFree(b) {
    const R = roomFor(b.pid);
    if (R === S) return { err: "老师还没有开放自由游玩" };
    switch (b.action) {
      case "next": next(R); break;
      case "prev": prev(R); break;
      case "goto": enterStep(+b.pos, R); break;
      case "reveal": if (curStep(R) && R.sub.open !== undefined) { R.sub.locked = true; R.sub.revealed = true; R.sub.revealAt = Date.now(); } break;
      case "restart": Object.assign(R, { ans: {}, firsts: {}, score: 0, hp: 5, cool: 0 }); enterStep(nextBlocking(-1), R); break;
    }
    bump();
    return { ok: 1, pos: R.pos };
  }

  function handlePress(b) {
    const pl = S.players[b.pid];
    if (pl && !pl.guest && !S.settings.free) {
      const k = String(b.key || "") + ":" + (+b.line || 0);
      pl.pressSet = pl.pressSet || {};
      if (!pl.pressSet[k]) { pl.pressSet[k] = 1; pl.presses = (pl.presses || 0) + 1; scheduleSave(); }
    }
    return { ok: 1 };
  }

  function handleRoster(b) {
    if (b.op === "import") {
      const { out, bad } = persistence.parseRoster(b.text), names = Object.keys(out);
      if (!names.length) return { err: "没有读到名单。每行格式：班级,座号,姓名" };
      names.forEach((c) => (ROSTER.classes[c] = out[c]));
      if (!ROSTER.current || !ROSTER.classes[ROSTER.current]) ROSTER.current = names[0];
      persistence.saveRoster(); bump();
      return { ok: 1, classes: names.map((c) => c + "（" + Object.keys(out[c]).length + " 人）"), bad };
    }
    if (b.op === "use") {
      const c = ROSTER.classes[b.cls] ? b.cls : "";
      if (c !== ROSTER.current) newSid();
      ROSTER.current = c;
      if (b.reset) resetClass();
      persistence.saveRoster(); bump();
      return { ok: 1 };
    }
    if (b.op === "del") {
      delete ROSTER.classes[b.cls];
      if (ROSTER.current === b.cls) ROSTER.current = "";
      persistence.saveRoster(); bump();
      return { ok: 1 };
    }
    return { err: "未知操作" };
  }

  function handleTeacher(b) {
    const st = curStep();
    switch (b.action) {
      case "next": next(); break;
      case "prev": prev(); break;
      case "goto": enterStep(+b.pos); break;
      case "open":
        if (st && st.t === "testimony") { S.sub.phase = "cross"; S.sub.open = true; S.sub.openAt = S.sub.openAt || Date.now(); }
        else if (S.sub.wait) openTask();
        else S.sub.open = true;
        S.sub.locked = false;
        break;
      case "lock": S.sub.locked = true; break;
      case "reveal": revealTask(); break;
      case "press": if (st && st.t === "testimony") { S.sub.press = { line: +b.line, idx: 0 }; S.sub.line = +b.line; pressGot(st); } break;
      case "hint": S.sub.hint = true; break;
      case "line": if (st && st.t === "testimony") S.sub.line = +b.line; break;
      case "settings": {
        const prevSettings = Object.assign({}, S.settings);
        Object.assign(S.settings, b.settings || {});
        if (plugin.onSettingsChange) plugin.onSettingsChange(prevSettings, S.settings, S);
        break;
      }
      case "replay": S.sub.replay = Date.now(); break;
      case "playpv": S.pvCmd = { seq: ((S.pvCmd && S.pvCmd.seq) || 0) + 1, lang: b.lang || "auto", t: Date.now() }; break;
      case "tip": S.tipBanner = b.text ? { seq: ((S.tipBanner && S.tipBanner.seq) || 0) + 1, text: String(b.text).slice(0, 80), t: Date.now(), ttl: +b.ttl || 9000 } : null; break;
      case "peek": S.peekCmd = { seq: ((S.peekCmd && S.peekCmd.seq) || 0) + 1, t: Date.now() }; break;
      case "reload": if (reloadScript) SCRIPT = reloadScript(); break;
      case "lobby":
        if (b.op === "pause") S.lobby.paused = true;
        if (b.op === "resume") S.lobby.paused = false;
        if (b.op === "clear") S.lobby.clearId = S.lobby.seq;
        break;
      case "reset": resetClass(); break;
      case "kick": delete S.players[b.pid]; break;
      default:
        if (plugin.handleTeacherAction) plugin.handleTeacherAction(b.action, b, { S, st, enterStep, revealTask });
        break;
    }
    bump();
    return { ok: 1, pos: S.pos };
  }

  return {
    S,
    getScript: () => SCRIPT,
    bindSSE,
    bump,
    loadState,
    newSid,
    saveStateSync,
    scheduleSave,
    buildSharedSnapshot,
    buildClientState,
    whoList,
    buildRecordsReport,
    exportRecordsCsv,
    joinPlayer,
    leavePlayer,
    submitReview,
    handleLobby,
    handleFree,
    handlePress,
    handleRoster,
    handleTeacher,
    answer,
  };
}

module.exports = { createEngine, GOAL, COOL, GUEST_SEAT };
