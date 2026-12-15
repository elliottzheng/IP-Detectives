/* ===================== 通用手机巡堂控制台脚本（复用 TeacherCore） ===================== */
const $ = (id) => document.getElementById(id);
const KEYQ = new URLSearchParams(location.search).get("key");
const KQ = KEYQ ? "?key=" + encodeURIComponent(KEYQ) : "";
$("pcLink").href = "teacher" + KQ;

let SCRIPT = null, S = null, toastT = 0;
const seatTag = (s) => (s ? String(s).padStart(2, "0") + "号" : "无座");

function toast(msg) {
  const el = $("mToast"); el.textContent = msg; el.classList.add("on");
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("on"), 1800);
}
async function T(action, extra) {
  try {
    const r = await G.post("api/teacher" + KQ, Object.assign({ action }, extra || {}));
    if (r && r.err) toast(r.err);
    return r;
  } catch (e) { toast("网络波动，请重试"); }
}
function closeModals() { $("tipModal").classList.remove("on"); $("tocModal").classList.remove("on"); }

function renderDashboard(st) {
  const main = $("mMain"), isAns = st && (st.t === "task" || st.t === "testimony");
  if (S.pos < 0 && S.lobbyStat) {
    const L = S.lobbyStat, joined = S.joined || 0, todo = L.todo || [];
    const whyMap = { mask: "填成子网掩码", bad: "格式不对", none: "还没开始" };
    const pv = G.EP.meta.cover && G.EP.meta.cover.pv;
    main.innerHTML = `<div class="kpis">
        <div class="kpi k-done"><small>已入场</small><b>${joined}</b></div>
        <div class="kpi k-ok"><small>终端就绪</small><b>${L.ipOk}</b></div>
        <div class="kpi k-no"><small>未就绪</small><b>${todo.length}</b></div>
        <div class="kpi k-wait"><small>弹幕条数</small><b>${L.dmN}</b></div>
      </div>
      <div class="sec err">
        <div class="sec-h"><span>🔴 还没完成课前准备（${todo.length} 人）</span><small>巡堂重点关注</small></div>
        <div class="sec-b">${todo.length ? `<div class="err-list">${todo.map((p) => {
          const w = p.kind === "diff" ? `填了 ${p.tried}（对不上）` : (whyMap[p.kind] || "还没开始");
          return `<div class="err-row"><span class="seat">${seatTag(p.seat)}</span><span class="nm">${G.esc(p.name)}</span><span class="why">${G.esc(w)}</span></div>`;
        }).join("")}</div>` : `<div class="empty">🎉 全班已就绪，可以开庭！</div>`}</div>
      </div>
      <div class="story-card">
        <h3>课前大厅快捷控场</h3>
        <div class="mini-acts">
          <button type="button" data-lobby="${L.paused ? "resume" : "pause"}">${L.paused ? "▶ 恢复弹幕" : "⏸ 暂停弹幕"}</button>
          <button type="button" data-lobby="clear">🧹 一键清屏</button>
          ${pv && pv.zh ? '<button type="button" data-playpv="zh">🎬 中文预告</button>' : ""}
          ${pv && pv.jp ? '<button type="button" data-playpv="jp">🎬 日语预告</button>' : ""}
        </div>
      </div>`;
    return;
  }

  if (isAns && S.stats) {
    const t = S.stats, who = S.who || [];
    const wrong = who.filter((p) => p.rawSt === "no"), none = who.filter((p) => p.rawSt === "none"), ok = who.filter((p) => p.rawSt === "ok");
    const total = S.joined || who.length, hideJudge = t.hidden && !S.sub.revealed;
    let linesHtml = "";
    if (st.t === "testimony") {
      linesHtml = `<div class="sec"><div class="sec-h"><span>⚖️ 证言与答案（点右侧追问）</span><small>答案：第 ${st.answer} 句 + ${st.evs.join("/")}</small></div>
        <div class="sec-b"><div class="ln-list">${st.lines.map((l, i) => `
          <div class="ln-item ${S.sub.line === i ? "cur" : ""} ${st.answer === i + 1 ? "ans" : ""}">
            <div class="ln-tx" data-line="${i}">${i + 1}. ${G.esc(G.plain(l.text))}${st.answer === i + 1 ? `<b>★ ${st.evs.join("/")}</b>` : ""}</div>
            <button type="button" class="ln-btn" data-press="${i}">追问</button>
          </div>`).join("")}</div></div></div>`;
    }
    main.innerHTML = `<div class="kpis">
        <div class="kpi k-done"><small>已做</small><b>${t.answered}/${total}</b></div>
        <div class="kpi k-ok"><small>做对</small><b>${ok.length}</b></div>
        <div class="kpi k-no"><small>做错</small><b>${wrong.length}</b></div>
        <div class="kpi k-wait"><small>未做</small><b>${none.length}</b></div>
      </div>
      <div class="pbar-wrap"><div class="pbar-h"><span>全班破案进度${hideJudge ? "（学生端暂不揭晓对错）" : ""}</span><b>${t.progress}%（达标 ${t.goal}%）</b></div><div class="pbar"><i style="width:${Math.min(100, t.progress)}%"></i><em style="left:${t.goal}%"></em></div></div>
      <div class="sec err"><div class="sec-h"><span>🔴 做错了（${wrong.length} 人）</span><small>优先辅导</small></div>
        <div class="sec-b">${wrong.length ? `<div class="err-list">${wrong.map((p) => `<div class="err-row"><span class="seat">${seatTag(p.seat)}</span><span class="nm">${G.esc(p.name)}</span><span class="why">${G.esc(p.ansTxt || "答错")}</span></div>`).join("")}</div>` : `<div class="empty">目前无人做错</div>`}</div></div>
      <div class="sec todo"><div class="sec-h"><span>⚪ 还没做（${none.length} 人）</span><small>座号 · 姓名</small></div>
        <div class="sec-b">${none.length ? `<div class="chips">${none.map((p) => `<span class="chip ${p.alive ? "" : "off"}"><span class="sn">${seatTag(p.seat)}</span>${G.esc(p.name)}${p.alive ? "" : "<em>离线</em>"}</span>`).join("")}</div>` : `<div class="empty">🎉 全员已完成提交！</div>`}</div></div>
      <details class="sec ok"><summary class="sec-h"><span>🟢 已做对（${ok.length} 人）</span></summary>
        <div class="sec-b">${ok.length ? `<div class="chips">${ok.map((p) => `<span class="chip okc"><span class="sn">${seatTag(p.seat)}</span>${G.esc(p.name)}</span>`).join("")}</div>` : `<div class="empty">暂无</div>`}</div></details>
      ${linesHtml}`;
    return;
  }

  const board = S.board || [], offCnt = board.filter((p) => !p.alive).length;
  main.innerHTML = `<div class="story-card"><h3>当前画面</h3><p>${G.esc(TeacherCore.stepLabel(st, SCRIPT))}</p><div class="story-next">下一步预告：${G.esc(TeacherCore.nextBlockingLabel(SCRIPT, S.pos, S))}</div></div>
    <div class="kpis"><div class="kpi k-done"><small>已入场</small><b>${S.joined}</b></div><div class="kpi k-ok"><small>在线</small><b>${S.online}</b></div><div class="kpi k-wait"><small>离线</small><b>${offCnt}</b></div><div class="kpi k-done"><small>步骤</small><b>${S.pos + 1}</b></div></div>
    <details class="sec"><summary class="sec-h"><span>👥 班级侦探名单（${board.length} 人）</span></summary>
      <div class="sec-b">${board.length ? `<div class="chips">${board.map((p) => `<span class="chip ${p.alive ? "" : "off"}"><span class="sn">${seatTag(p.seat)}</span>${G.esc(p.name)}<em>${p.score}分</em></span>`).join("")}</div>` : `<div class="empty">等待学生加入…</div>`}</div></details>`;
}

function renderFooter(st) {
  const ctx = $("mCtx"), nxt = $("mNext"), sub = S.sub || {}, btns = [];
  let nextTxt = "下一步 ▶", nextHot = false;
  const ed = G.EP.meta.ending || {};

  if (st && st.t === "testimony" && !sub.revealed) {
    if (sub.phase === "cross") {
      btns.push(sub.locked ? `<button class="cbtn open" data-act="open">开放</button>` : `<button class="cbtn lock" data-act="lock">锁定</button>`);
      btns.push(`<button class="cbtn rev" data-act="reveal">公布答案</button>`);
      if (st.hint) btns.push(`<button class="cbtn" data-act="hint">质证提示</button>`);
      if (S.stats && S.stats.progress >= S.stats.goal) { nextTxt = "下一步 · 公布 ▶"; nextHot = true; }
    } else nextTxt = "下一句证言 ▶";
    btns.push(`<button class="cbtn peek" data-act="peek">亮进度5秒</button>`);
  } else if (st && st.t === "task" && !sub.revealed) {
    if (sub.wait) {
      btns.push(`<button class="cbtn open" data-act="open">${st.type === "mask" ? "立刻开赛" : "开放作答"}</button>`);
      nextTxt = st.type === "mask" ? "下一步 · 立刻开赛 ▶" : "下一步 · 开放作答 ▶"; nextHot = true;
    } else {
      btns.push(sub.locked ? `<button class="cbtn open" data-act="open">开放</button>` : `<button class="cbtn lock" data-act="lock">锁定</button>`);
      btns.push(`<button class="cbtn rev" data-act="reveal">公布答案</button>`);
      nextTxt = "下一步 · 公布答案 ▶"; nextHot = true;
    }
    btns.push(`<button class="cbtn peek" data-act="peek">亮进度5秒</button>`);
  } else {
    if (st && st.t === "ending" && ed.teaserAction) {
      const on = !!sub[ed.teaserAction];
      btns.push(`<button class="cbtn ep2" data-act="${G.esc(ed.teaserAction)}">${on ? G.esc(ed.teaserBtnOn || "返回结案画面") : "🎬 " + G.esc(ed.teaserBtnOff || "播下话预告")}</button>`);
    }
    btns.push(`<button class="cbtn" data-act="replay">↻ 重播</button>`);
  }
  btns.push(`<button class="cbtn tip" data-ui="tip">💡 发提示</button>`);
  btns.push(`<button class="cbtn" data-ui="toc">📑 目录</button>`);
  ctx.innerHTML = btns.join("");
  nxt.textContent = nextTxt;
  nxt.classList.toggle("hot", nextHot);
}

function sendTip(text) {
  const t = String(text || "").trim(); if (!t) return;
  T("tip", { text: t, ttl: 25000 }).then(() => { closeModals(); toast("提示已推送到大屏与学生端"); });
}
function openTipModal() {
  const st = SCRIPT && S && SCRIPT.steps[S.pos];
  const list = TeacherCore.mobileTipPresets(st);
  $("tipPresets").innerHTML = list.map((txt) => `<button type="button" class="pre" data-tip="${G.esc(txt)}">${G.esc(txt)}</button>`).join("");
  $("tipModal").classList.add("on");
}
function openTocModal() {
  if (!SCRIPT) return;
  const rows = [`<button type="button" class="toc-ch" data-goto="-1">🏠 开场等待画面</button>`];
  TeacherCore.tocItems(SCRIPT, S).forEach(([s, i]) => {
    if (s.t === "chapter") rows.push(`<button type="button" class="toc-ch" data-goto="${i + 1}">${G.esc(G.plain(s.text))}</button>`);
    else rows.push(`<button type="button" class="toc-st ${S && S.pos === i ? "cur" : ""}" data-goto="${i}">${G.esc(TeacherCore.stepLabel(s, SCRIPT))}</button>`);
  });
  $("tocList").innerHTML = rows.join("");
  $("tocModal").classList.add("on");
}

function onState(s) {
  S = s;
  const st = SCRIPT ? SCRIPT.steps[s.pos] : null;
  $("mCh").textContent = (st && st.chapter) || "课前大厅";
  $("mStep").textContent = `${s.pos + 1}/${s.total}`;
  $("mCnt").textContent = `${s.online}/${s.joined}人`;
  $("mCur").textContent = TeacherCore.stepLabel(st, SCRIPT);
  const notes = TeacherCore.stepNotes(SCRIPT, s.pos), nb = $("mNote");
  if (notes.length) { nb.style.display = "block"; nb.textContent = "💡 " + notes.join(" ｜ "); } else nb.style.display = "none";
  const tl = $("mTipLive");
  if (s.tipBanner && s.tipBanner.text) { tl.style.display = "flex"; $("mTipTxt").textContent = "大屏提示中：" + s.tipBanner.text; } else tl.style.display = "none";
  renderDashboard(st);
  renderFooter(st);
}

/* ---------------- 事件委托 ---------------- */
$("mMain").addEventListener("click", (e) => {
  const lb = e.target.closest("[data-lobby]"); if (lb) return T("lobby", { op: lb.dataset.lobby });
  const pv = e.target.closest("[data-playpv]"); if (pv) return T("playpv", { lang: pv.dataset.playpv });
  const pr = e.target.closest("[data-press]"); if (pr) return T("press", { line: +pr.dataset.press });
  const ln = e.target.closest("[data-line]"); if (ln) return T("line", { line: +ln.dataset.line });
});
$("mCtx").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.ui === "tip") return openTipModal();
  if (b.dataset.ui === "toc") return openTocModal();
  if (b.dataset.act === "peek") return T("peek").then(() => toast("已在大屏临时亮出进度 5 秒"));
  if (b.dataset.act) T(b.dataset.act);
});
$("mPrev").onclick = () => T("prev");
$("mNext").onclick = () => T("next");
$("mClearTip").onclick = () => T("tip", { text: "" }).then(() => toast("已撤回提示"));
$("btnSendTip").onclick = () => { const inp = $("tipInput"); if (!inp.value.trim()) return toast("请输入提示内容"); sendTip(inp.value); inp.value = ""; };
$("tipPresets").addEventListener("click", (e) => { const b = e.target.closest("[data-tip]"); if (b) sendTip(b.dataset.tip); });
$("tocList").addEventListener("click", (e) => { const b = e.target.closest("[data-goto]"); if (b) { T("goto", { pos: +b.dataset.goto }); closeModals(); } });
[$("tipModal"), $("tocModal")].forEach((m) => m.addEventListener("click", (e) => { if (e.target === m || e.target.closest(".sh-x")) closeModals(); }));

(async () => {
  await G.loadEpisode();
  document.title = `手机巡堂控制台 · ${G.EP.meta.seriesTitle || "IP探案社"}`;
  SCRIPT = await (await fetch("api/script")).json();
  G.sse("events?role=teacher" + (KEYQ ? "&key=" + encodeURIComponent(KEYQ) : ""), onState);
})();
