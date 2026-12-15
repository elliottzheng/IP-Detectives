/* ===================== 通用老师 PC 控制台脚本（零内联 onclick 拼接，动态读取剧集设置） ===================== */
const $ = (id) => document.getElementById(id);
const KEYQ = new URLSearchParams(location.search).get("key");
const KQ = KEYQ ? "?key=" + encodeURIComponent(KEYQ) : "";
let SCRIPT = null, S = null, REC = null, recTab = "stu", recExpStu = "", lastVarsSig = "", lastPos = -9, timerStart = 0;

const T = (action, extra) => G.post("api/teacher" + KQ, Object.assign({ action }, extra || {}));
const R = (op, extra) => G.post("api/roster" + KQ, Object.assign({ op }, extra || {}));

function openStage() {
  if ($("pvSnd").checked) { localStorage.setItem("ipc_pvsnd", "0"); pvLoad(); }
  window.open("stage" + KQ, "ipcStage", "width=1280,height=720");
}
function pvLoad() {
  const on = localStorage.getItem("ipc_pvsnd") === "1";
  $("pvSnd").checked = on;
  $("pvf").src = "stage?preview=1" + (on ? "&sound=1" : "") + (KEYQ ? "&key=" + encodeURIComponent(KEYQ) : "");
}

/* ---------------- 班级名单弹窗 ---------------- */
function rosterOpen() { $("rosterM").style.display = "flex"; rosterDraw(); }
function rosterDraw() {
  const r = (S && S.roster) || { classes: [] };
  $("rosterList").innerHTML = r.classes.map((c) => `<div class="hint" style="font-size:15px;margin:4px 0">${c.name === r.current ? "<b style='color:#3cf06e'>● 当前</b> " : ""}${G.esc(c.name)}（${c.n} 人）　<button type="button" data-cls-use="${G.esc(c.name)}">设为当前</button> <button type="button" class="danger" data-cls-del="${G.esc(c.name)}">删除</button></div>`).join("") || '<p class="hint">还没有导入名单（不导入时，任何座号+姓名都能登录）</p>';
}
async function rosterImport() {
  const r = await R("import", { text: $("rosterTxt").value });
  $("rosterMsg").textContent = r.err || ("已导入：" + r.classes.join("、") + (r.bad && r.bad.length ? "；第 " + r.bad.join("、") + " 行格式不对，已跳过" : ""));
  if (!r.err) $("rosterTxt").value = "";
}
function clsUse(c) {
  const cur = S && S.roster && S.roster.current;
  if (c === cur) return;
  const reset = S && S.joined > 0 && confirm("切换到「" + (c || "不限班级") + "」。\n要同时清空当前课堂的学生和成绩吗？\n（换一个班上课选“确定”；只是改登录名单选“取消”）");
  R("use", { cls: c, reset });
}

/* ---------------- 做题记录与历史存档弹窗 ---------------- */
function recordsOpen() { $("recordsM").style.display = "flex"; recordsLoad($("recSess").value || "current"); }
async function recordsLoad(sess) {
  const q = "session=" + encodeURIComponent(sess || "current") + (KEYQ ? "&key=" + encodeURIComponent(KEYQ) : "");
  const r = await (await fetch("api/records?" + q)).json();
  if (r.err) { $("recBody").innerHTML = `<p class="hint">${G.esc(r.err)}</p>`; return; }
  REC = r;
  const opts = [`<option value="current">当前课堂（实时 · ${G.esc(r.session.cls || "未选班级")}）</option>`]
    .concat((r.history || []).map((h) => `<option value="${G.esc(h.id)}">历史存档：${G.esc(h.cls)} · ${new Date(h.savedAt || h.startedAt || 0).toLocaleString()}（${h.players}人/${h.records}条）</option>`));
  $("recSess").innerHTML = opts.join("");
  $("recSess").value = r.session.id || "current";
  $("recExpSum").href = "api/records/export?type=summary&" + q;
  $("recExpLog").href = "api/records/export?type=log&" + q;
  recordsRender();
}
function recordsRender() {
  if (!REC) return;
  const kw = ($("recFilter").value || "").trim().toLowerCase();
  $("recTabStu").style.background = recTab === "stu" ? "#1d4fb8" : "#1a2350";
  $("recTabLog").style.background = recTab === "log" ? "#1d4fb8" : "#1a2350";
  $("recMeta").textContent = `班级：${REC.session.cls} · 学生 ${REC.students.length} 人 · 流水 ${REC.session.recordCount} 条` + (REC.session.savedAt ? ` · 最近保存 ${new Date(REC.session.savedAt).toLocaleTimeString()}` : "");
  if (recTab === "stu") {
    const list = REC.students.filter((s) => !kw || s.name.toLowerCase().includes(kw) || String(s.seat).includes(kw));
    if (!list.length) { $("recBody").innerHTML = '<p class="hint">暂无学生做题记录</p>'; return; }
    const tks = REC.tasks || [];
    let h = `<table><tr><th>座号</th><th>姓名</th><th>积分</th><th>答对/已答</th><th>训练营</th>${tks.map((t) => `<th title="${G.esc(t.label)}">${G.esc(t.label.slice(0, 8))}</th>`).join("")}</tr>`;
    list.forEach((s) => {
      const open = recExpStu === s.id;
      h += `<tr style="cursor:pointer;background:${open ? "#17265c" : ""}" data-rec-stu="${G.esc(s.id)}">
        <td>${s.seat || "-"}</td><td><b>${G.esc(s.name)}</b></td><td style="color:#f5c542;font-weight:900">${s.score}</td>
        <td>${s.okCount}/${s.ansCount}</td>
        <td>${s.review ? `<span style="color:#3cf06e">${s.review.best}/${s.review.total}</span>(${s.review.n}次)` : "-"}</td>` +
        tks.map((t) => {
          const b = s.byTask[t.key]; if (!b) return '<td style="color:#556">—</td>';
          const c = b.ok === 1 ? "#3cf06e" : "#ff6b6b";
          const tag = b.ok === 1 ? (b.tier === "perfect" ? "★" : "✓") : "✗";
          return `<td style="color:${c}" title="${G.esc(b.ansText)} (+${b.gain || 0}分 / ${b.tries}次)">${tag} ${G.esc(b.ansText.slice(0, 10))}</td>`;
        }).join("") + "</tr>";
      if (open) {
        const mine = (REC.records || []).filter((r) => r.pid === s.id || r.name === s.name);
        const rvHtml = s.review && s.review.attempts && s.review.attempts.length ? `<div style="margin-top:6px;color:#9fb6ff"><b>侦探训练营明细：</b>` + s.review.attempts.map((a, idx) => `<div style="margin:3px 0 0 10px">第 ${idx + 1} 次（${new Date(a.t).toLocaleTimeString()}）：<b>${a.score}/${a.total}</b>` + (a.details && a.details.length ? ` — ` + a.details.map((d) => `<span style="color:${d.ok ? "#3cf06e" : "#ff6b6b"}">[${d.ok ? "对" : "错"}${d.usedHint ? "·提示" : ""}]${G.esc(d.title.slice(0, 12))}</span>`).join(" ") : "") + "</div>").join("") + "</div>" : "";
        h += `<tr><td colspan="${5 + tks.length}" style="white-space:normal;background:#0d1538;padding:10px 14px">
          <div style="color:#ffd96a;margin-bottom:4px"><b>${G.esc(s.name)} 的完整做题流水（${mine.length} 条）</b>　设备IP：${G.esc(s.ip)}　自报IP：${G.esc(s.reportedIp || "-")}</div>
          ${mine.length ? mine.map((r) => `<div style="font-size:12px;line-height:1.7;border-bottom:1px dashed #263a85">${new Date(r.t).toLocaleTimeString()}　[${r.kind === "review" ? "训练营" : "课堂"}] <b>${G.esc(r.label)}</b> → ${G.esc(r.ansText)}　<b style="color:${r.ok === 1 ? "#3cf06e" : "#ff6b6b"}">${r.ok === 1 ? "对" : "错"}</b>${r.tier === "perfect" ? "（完美推理）" : r.tier === "partial" ? "（找到矛盾）" : ""}${r.gain ? ` +${r.gain}分` : ""}${r.elapsedSec != null ? ` · ${r.elapsedSec}s` : ""}</div>`).join("") : '<span class="hint">暂无流水</span>'}
          ${rvHtml}</td></tr>`;
      }
    });
    $("recBody").innerHTML = h + "</table>";
  } else {
    const list = (REC.records || []).filter((r) => !kw || (r.name || "").toLowerCase().includes(kw) || (r.label || "").toLowerCase().includes(kw) || (r.key || "").toLowerCase().includes(kw));
    if (!list.length) { $("recBody").innerHTML = '<p class="hint">暂无作答流水</p>'; return; }
    $("recBody").innerHTML = `<table><tr><th>时间</th><th>来源</th><th>座号</th><th>姓名</th><th>题目</th><th>作答内容</th><th>结果</th><th>得分</th><th>用时</th></tr>` +
      list.slice(0, 400).map((r) => `<tr><td>${new Date(r.t).toLocaleTimeString()}</td><td>${r.kind === "review" ? "训练营" : "课堂"}</td><td>${r.seat || "-"}</td><td>${G.esc(r.name)}</td><td>${G.esc(r.label)}</td><td>${G.esc(r.ansText)}</td><td style="color:${r.ok === 1 ? "#3cf06e" : "#ff6b6b"}">${r.ok === 1 ? (r.tier === "perfect" ? "完美" : r.tier === "partial" ? "矛盾对" : "对") : "错"}</td><td>${r.gain ? "+" + r.gain : ""}</td><td>${r.elapsedSec != null ? r.elapsedSec + "s" : ""}</td></tr>`).join("") + "</table>";
  }
}

/* ---------------- 动态渲染剧集扩展设置项 ---------------- */
function mountExtraSettings() {
  const box = $("extraSettingsBox"); if (!box) return;
  const extras = (G.EP.meta.extraSettings || []).filter((x) => x.scope === "both" || x.scope === "teacher");
  box.innerHTML = extras.map((x) => {
    if (x.type === "text") return `<label>${G.esc(x.shortLabel || x.label)} <input type="text" data-es="${x.key}" placeholder="${G.esc(x.placeholder || "")}" style="width:130px"></label>`;
    if (x.type === "select") return `<label>${G.esc(x.shortLabel || x.label)} <select data-es="${x.key}">${x.options.map(([v, t]) => `<option value="${G.esc(v)}">${G.esc(t)}</option>`).join("")}</select>${x.key === "culpritMode" ? ' <small id="culNow" style="color:#ffd96a"></small>' : ""}</label>`;
    if (x.type === "boolSelect") return `<label>${G.esc(x.shortLabel || x.label)} <select data-es-bool="${x.key}"><option value="1">${G.esc(x.trueLabel)}</option><option value="0">${G.esc(x.falseLabel)}</option></select></label>`;
    return "";
  }).join("");
  box.querySelectorAll("[data-es]").forEach((el) => (el.onchange = sendSettings));
  box.querySelectorAll("[data-es-bool]").forEach((el) => (el.onchange = sendSettings));
}

function sendSettings() {
  const settings = {
    voice: $("sVoice").value, volVoice: +$("sVolVoice").value, volBgm: +$("sVolBgm").value, volSfx: +$("sVolSfx").value,
    bgm: +$("sVolBgm").value > 0, sfx: +$("sVolSfx").value > 0,
    hostIp: $("sHostIp").value, free: $("sFree").checked, prog: $("sProg").value,
    crossMode: $("sCross").value, pvMode: $("sPv").value, stuVideo: $("sStuVid").value,
  };
  document.querySelectorAll("#extraSettingsBox [data-es]").forEach((el) => { settings[el.dataset.es] = el.tagName === "INPUT" ? el.value.trim() : el.value; });
  document.querySelectorAll("#extraSettingsBox [data-es-bool]").forEach((el) => { settings[el.dataset.esBool] = el.value === "1"; });
  T("settings", { settings });
}

/* ---------------- 剧本树 & 主状态刷新 ---------------- */
function buildTree(appState) {
  let h = "";
  SCRIPT.steps.forEach((s, i) => {
    if (!ScriptParser.stepVisible(s, appState)) return;
    if (s.t === "chapter") { h += `<div class="ch" data-goto="${i + 1}">${G.esc(s.text)}</div>`; return; }
    if (!ScriptParser.BLOCKING.has(s.t) || s.attach) return;
    const key = ["testimony", "task", "bubble", "offline"].includes(s.t);
    h += `<div class="st ${key ? "key" : ""}" id="st${i}" data-goto="${i}">${G.esc(TeacherCore.stepLabel(s, SCRIPT))}</div>`;
  });
  $("tree").innerHTML = h;
  lastVarsSig = JSON.stringify((appState && appState.vars) || {});
  lastPos = -9;
}

function fitPv() { const w = $("pv").clientWidth; $("pvf").style.transform = `scale(${w / 1920})`; }
addEventListener("resize", fitPv);

function onState(s) {
  S = s; const st = SCRIPT.steps[s.pos];
  $("online").textContent = s.online; $("joined").textContent = s.joined;
  if (s.lan) {
    $("urls").innerHTML = "学生访问 " + s.lan.map((x) => `<b>http://${G.esc(x.ip)}${s.port == 80 ? "" : ":" + s.port}</b>`).join(" 或 ");
    const h = '<option value="">自动（优先以太网）</option>' + s.lan.map((x) => `<option value="${G.esc(x.ip)}">${G.esc(x.ip)}（${G.esc(x.name || "")}）</option>`).join("");
    if ($("sHostIp").dataset.h !== h) { $("sHostIp").innerHTML = h; $("sHostIp").dataset.h = h; }
    if (document.activeElement !== $("sHostIp")) $("sHostIp").value = s.settings.hostIp || "";
  }
  timerStart = s.startedAt;
  if (document.activeElement !== $("sVoice")) $("sVoice").value = s.settings.voice;
  if (s.roster) {
    const r = s.roster, h = '<option value="">不限班级</option>' + r.classes.map((c) => `<option value="${G.esc(c.name)}">${G.esc(c.name)}（${c.n}人）</option>`).join("");
    if ($("clsSel").dataset.h !== h) { $("clsSel").innerHTML = h; $("clsSel").dataset.h = h; }
    if (document.activeElement !== $("clsSel")) $("clsSel").value = r.current || "";
    if ($("rosterM").style.display === "flex") rosterDraw();
  }
  $("sFree").checked = !!s.settings.free;
  if (document.activeElement !== $("sVolVoice")) $("sVolVoice").value = s.settings.volVoice == null ? 0.9 : s.settings.volVoice;
  if (document.activeElement !== $("sVolBgm")) $("sVolBgm").value = s.settings.volBgm == null ? 0.4 : s.settings.volBgm;
  if (document.activeElement !== $("sVolSfx")) $("sVolSfx").value = s.settings.volSfx == null ? 0.8 : s.settings.volSfx;
  if (document.activeElement !== $("sProg")) $("sProg").value = s.settings.prog || "none";
  if (document.activeElement !== $("sCross")) $("sCross").value = s.settings.crossMode || "reveal";
  if (document.activeElement !== $("sPv")) $("sPv").value = s.settings.pvMode || "zh";
  if (document.activeElement !== $("sStuVid")) $("sStuVid").value = s.settings.stuVideo || "hd";
  document.querySelectorAll("#extraSettingsBox [data-es]").forEach((el) => { if (document.activeElement !== el) el.value = s.settings[el.dataset.es] ?? ""; });
  document.querySelectorAll("#extraSettingsBox [data-es-bool]").forEach((el) => { if (document.activeElement !== el) el.value = s.settings[el.dataset.esBool] !== false ? "1" : "0"; });
  if ($("culNow")) $("culNow").textContent = s.culprit ? "（本节：" + G.culpritInfo(s.culprit).name + "）" : "";
  const vSig = JSON.stringify(s.vars || {});
  if (vSig !== lastVarsSig) buildTree(s);

  if (s.pos !== lastPos) {
    document.querySelectorAll("#tree .st").forEach((d) => { const i = +d.id.slice(2); d.classList.toggle("done", i < s.pos); d.classList.toggle("cur", i === s.pos); });
    const c = $("st" + s.pos); if (c) c.scrollIntoView({ block: "center", behavior: "smooth" });
    lastPos = s.pos;
  }

  let cur = st ? `<small>${G.esc(st.chapter)} · 第 ${s.pos + 1}/${s.total} 步</small>${G.esc(TeacherCore.stepLabel(st, SCRIPT))}` : "<small>尚未开始</small>按「下一步」开始上课（学生可以先登录）";
  const ed = G.EP.meta.ending || {};
  if (st && st.t === "ending" && ed.teaserAction) {
    const on = !!(s.sub && s.sub[ed.teaserAction]);
    cur += `<div style="margin-top:8px"><button type="button" class="b" style="padding:6px 16px;font-size:15px;background:${on ? "#138a3a" : "#9b1d28"}" data-tact="${G.esc(ed.teaserAction)}">${on ? G.esc(ed.teaserBtnOn || "返回结案画面") : "▶ " + G.esc(ed.teaserBtnOff || "播放下话预告")}</button></div>`;
  }
  const notes = TeacherCore.stepNotes(SCRIPT, s.pos);
  if (notes.length) cur += notes.map((n) => `<div class="note">${G.ic("bulb")} ${G.esc(n)}</div>`).join("");
  const answerable = !!(st && (st.t === "testimony" || st.t === "task"));
  if (st && st.t === "testimony") {
    const sub = s.sub;
    cur += `<br><small>阶段：${sub.phase === "intro" ? "证人作证（按下一步逐句）" : (s.stats && s.stats.progress >= s.stats.goal ? "询问 · 进度达标（下一步=公布答案）" : "询问（下一步=切换证言）")}${sub.open ? " · 开放出示" : ""}${sub.locked ? " · 已锁定" : ""}${sub.revealed ? " · 已公布（按下一步继续剧情）" : ""}${sub.press ? " · 追问中（下一步继续）" : ""}</small>`;
    $("lines").innerHTML = st.lines.map((l, i) => `<div class="ln"><span class="${sub.line === i ? "cur" : ""} ${st.answer === i + 1 ? "ans" : ""}" data-line="${i}">${i + 1}. ${G.esc(G.plain(l.text))}${st.answer === i + 1 ? G.ic("check") + "(" + st.evs.join("/") + ")" : ""}</span><button type="button" data-press="${i}">追问</button></div>`).join("");
  } else $("lines").innerHTML = "";
  $("cur").innerHTML = cur;
  $("ans").querySelectorAll(".b").forEach((b) => b.classList.toggle("dis", !answerable));
  $("hintBtn").classList.toggle("dis", !(st && st.t === "testimony" && st.hint));

  if (s.stats && st) {
    const t = s.stats, ent = Object.entries(t.dist).sort((a, b) => b[1] - a[1]);
    const okKeys = st.t === "testimony" ? st.evs.map((e) => st.answer + "|" + e) : [st.type === "bits" ? st.target : st.type === "ipconfig" ? "match" : st.type === "sim" ? "norepeat" : st.type === "micro" ? "C" : st.type === "mask" ? "_done" : st.ans || "ok"];
    const name = (k) => {
      if (st.t === "testimony") { const [l, e] = k.split("|"); return "证言" + l + " + " + e; }
      if (st.type === "ipconfig") return { match: "与服务器一致", mask: "填成子网掩码", diff: "别的地址", bad: "格式不对" }[k] || k;
      if (st.type === "sim") return { norepeat: "不可重复", repeat: "可重复" }[k] || k;
      if (st.type === "micro") return k + " 类地址";
      if (st.type === "mask") return { ip: "打码：本机IP", addr: "打码：家庭住址", phone: "打码：手机号", _done: "全部打码完成" }[k] || k;
      if (st.opts) return "ABCD"[k - 1] + ". " + (st.opts.split("|")[k - 1] || "");
      return k;
    };
    const mx = Math.max(1, ...ent.map((e) => e[1]));
    const dist = ent.map(([k, n]) => `<div class="r2 ${okKeys.map(String).includes(String(k)) ? "ok" : ""}"><span>${G.esc(name(k))}${okKeys.map(String).includes(String(k)) ? " " + G.ic("check") : ""}</span><i style="width:${n / mx * 200}px"></i>${n}</div>`).join("");
    $("stats").innerHTML = `<div class="stat"><div><b>${t.answered}/${s.joined}</b>已作答</div><div><b>${t.correct}</b>正确</div></div><div class="hint" style="margin-bottom:8px">全班破案进度 <b style="color:#f5c542;font-size:18px">${t.progress}%</b>（达标线 ${t.goal}%）</div><div class="dist">${dist}</div>
      <h3 style="margin-top:10px">▍最快</h3>${t.firsts.map((f, i) => `<div class="hint" style="font-size:15px;color:#ffd96a">${G.medal(i)} ${G.esc(f.name)} · ${f.sec}s</div>`).join("") || '<p class="hint">暂无</p>'}`;
  } else if (s.pos < 0 && s.lobbyStat) {
    const L = s.lobbyStat, n = Math.max(1, s.joined), pv = G.EP.meta.cover && G.EP.meta.cover.pv;
    $("stats").innerHTML = `<h3>▍课前大厅</h3><div class="stat"><div><b>${L.ipOk}/${s.joined}</b>终端就绪</div><div><b>${Math.round(L.baseOk / n * 100)}%</b>道具试手</div></div>
      <div class="hint" style="margin:6px 0"><span style="display:inline-block;width:${Math.round(L.ipOk / n * 200)}px;height:8px;background:#3cf06e;border-radius:4px"></span> 弹幕 ${L.dmN} 条${L.paused ? "（已暂停）" : ""}</div>
      <div style="margin:6px 0"><button type="button" data-lobby="${L.paused ? "resume" : "pause"}">${L.paused ? "恢复弹幕" : "暂停弹幕"}</button> <button type="button" data-lobby="clear">一键清屏</button> ${pv && pv.zh ? '<button type="button" data-playpv="zh">▶ 中文预告</button>' : ""} ${pv && pv.jp ? '<button type="button" data-playpv="jp">▶ 日语预告</button>' : ""}</div>
      <h3 style="margin-top:8px">▍还没就绪</h3>` + (L.todo.map((p) => `<div class="hint" style="font-size:15px"><b style="color:#ff6b6b">●</b> ${p.seat || "?"} 号 · ${G.esc(p.name)}${p.kind === "mask" ? "　<span style='color:#ff9b6b'>填成了子网掩码</span>" : p.kind === "diff" ? "　<span style='color:#ff9b6b'>填了 " + G.esc(p.tried) + "，对不上</span>" : p.kind === "bad" ? "　<span style='color:#ff9b6b'>格式不对</span>" : "　还没开始"}</div>`).join("") || '<p class="hint">全员就绪！</p>');
  } else if (s.review && s.review.length) {
    const rv = s.review.slice().sort((a, b) => b.best - a.best), avg = Math.round(rv.reduce((x, r) => x + r.best / r.total * 100, 0) / rv.length);
    $("stats").innerHTML = `<h3>▍侦探训练营 · 晋级考核</h3><div class="stat"><div><b>${rv.length}</b>人完成</div><div><b>${avg}</b>平均分（百分制）</div></div>` + rv.map((r) => `<div class="hint" style="font-size:15px">${G.esc(r.name)}　最好 <b style="color:#f5c542">${r.best}/${r.total}</b>　做了 ${r.n} 次</div>`).join("");
  } else $("stats").innerHTML = '<p class="hint">当前步骤没有作答</p>';

  if (s.board) {
    $("board").innerHTML = (s.guests ? `<tr><td colspan="7" class="hint">另有 ${s.guests} 位听课老师在体验（不计入统计）</td></tr>` : "") +
      "<tr><th>#</th><th>座号</th><th>名字</th><th>积分</th><th>红心</th><th>设备IP</th><th>自报IP</th></tr>" +
      s.board.map((p, i) => `<tr class="${p.alive ? "" : "off"}"><td>${i + 1}</td><td>${p.seat || ""}</td><td>${G.esc(p.name)}</td><td>${p.score}</td><td>${p.hp}</td><td>${G.esc(p.ip)}</td><td style="color:${p.reportedIp && p.reportedIp !== p.ip ? "#ff9b6b" : "#7dff9a"}">${G.esc(p.reportedIp || "")}</td></tr>`).join("");
  }
}

/* ---------------- 事件委托（彻底消灭内联字符串拼接 onclick） ---------------- */
$("tree").addEventListener("click", (e) => { const t = e.target.closest("[data-goto]"); if (t) T("goto", { pos: +t.dataset.goto }); });
$("cur").addEventListener("click", (e) => { const b = e.target.closest("[data-tact]"); if (b) T(b.dataset.tact); });
$("lines").addEventListener("click", (e) => {
  const pr = e.target.closest("[data-press]"); if (pr) return T("press", { line: +pr.dataset.press });
  const ln = e.target.closest("[data-line]"); if (ln) T("line", { line: +ln.dataset.line });
});
$("stats").addEventListener("click", (e) => {
  const lb = e.target.closest("[data-lobby]"); if (lb) return T("lobby", { op: lb.dataset.lobby });
  const pv = e.target.closest("[data-playpv]"); if (pv) return T("playpv", { lang: pv.dataset.playpv });
});
$("rosterList").addEventListener("click", (e) => {
  const u = e.target.closest("[data-cls-use]"); if (u) return clsUse(u.dataset.clsUse);
  const d = e.target.closest("[data-cls-del]"); if (d && confirm("删除 " + d.dataset.clsDel + " 的名单？")) R("del", { cls: d.dataset.clsDel });
});
$("recBody").addEventListener("click", (e) => {
  const tr = e.target.closest("[data-rec-stu]");
  if (tr) { recExpStu = recExpStu === tr.dataset.recStu ? "" : tr.dataset.recStu; recordsRender(); }
});
$("clsSel").onchange = () => clsUse($("clsSel").value);
$("rosterFile").onchange = (e) => {
  const f = e.target.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    let t = rd.result;
    if (t.includes("\uFFFD")) { const r2 = new FileReader(); r2.onload = () => ($("rosterTxt").value = r2.result); r2.readAsText(f, "gbk"); return; }
    $("rosterTxt").value = t;
  };
  rd.readAsText(f, "utf-8");
};
["sVoice", "sVolVoice", "sVolBgm", "sVolSfx", "sFree", "sProg", "sCross", "sPv", "sStuVid", "sHostIp"].forEach((i) => ($(i).onchange = sendSettings));
$("pvSnd").onchange = () => { localStorage.setItem("ipc_pvsnd", $("pvSnd").checked ? "1" : "0"); pvLoad(); };
$("btnOpenStage").onclick = openStage;
$("btnRoster").onclick = rosterOpen;
$("btnRecords").onclick = recordsOpen;
$("btnMobile").onclick = () => window.open("m" + KQ, "_blank");
$("btnReset").onclick = () => { if (confirm("当前课堂的成绩与做题记录会自动归档到历史记录，并开始新的一堂课，确定吗？")) T("reset"); };
$("btnReload").onclick = () => { T("reload"); setTimeout(() => location.reload(), 300); };
$("btnRosterImport").onclick = rosterImport;
$("btnRosterClose").onclick = () => ($("rosterM").style.display = "none");
$("btnRecClose").onclick = () => ($("recordsM").style.display = "none");
$("btnRecRefresh").onclick = () => recordsLoad($("recSess").value);
$("recSess").onchange = () => recordsLoad($("recSess").value);
$("recTabStu").onclick = () => { recTab = "stu"; recordsRender(); };
$("recTabLog").onclick = () => { recTab = "log"; recordsRender(); };
$("recFilter").oninput = recordsRender;
document.querySelectorAll("[data-ctrl]").forEach((b) => (b.onclick = () => T(b.dataset.ctrl)));

setInterval(() => {
  if (!timerStart) { $("timer").textContent = "00:00"; return; }
  const d = Math.floor((Date.now() - timerStart) / 1000);
  $("timer").textContent = String(Math.floor(d / 60)).padStart(2, "0") + ":" + String(d % 60).padStart(2, "0");
}, 1000);

addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA") return;
  const m = { " ": "next", ArrowRight: "next", PageDown: "next", ArrowLeft: "prev", PageUp: "prev", o: "open", l: "lock", r: "reveal", h: "hint" };
  const k = m[e.key] || m[e.key.toLowerCase()];
  if (k) { e.preventDefault(); T(k); return; }
  if (/^[1-5]$/.test(e.key)) { const st = S && SCRIPT.steps[S.pos]; if (st && st.t === "testimony" && st.lines[+e.key - 1]) T("press", { line: +e.key - 1 }); }
});
["pointerdown", "keydown"].forEach((t) => addEventListener(t, () => { try { $("pvf").contentWindow.kick && $("pvf").contentWindow.kick(); } catch (e) {} }, true));

(async () => {
  await G.loadEpisode();
  const m = G.EP.meta || {};
  document.title = `${m.seriesTitle || "IP探案社"} · 控制台`;
  $("headerTitle").innerHTML = `${G.esc(m.seriesBadge || "IP")} ${G.esc((m.seriesMain || "探案社").slice(0, 2))}<em>${G.esc((m.seriesMain || "探案社").slice(2))}</em> · 控制台 <small style="font-size:13px;color:#9fb6ff;letter-spacing:0">(${G.esc(m.epLabel || G.EP.epId)})</small>`;
  mountExtraSettings();
  SCRIPT = await (await fetch("api/script")).json();
  buildTree();
  pvLoad();
  fitPv();
  G.sse("events?role=teacher" + (KEYQ ? "&key=" + encodeURIComponent(KEYQ) : ""), onState);
})();
