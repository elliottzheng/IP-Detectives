/* ===================== 通用课后侦探训练营引擎（由 CourtReg.reviewPacks 驱动） ===================== */
const $ = (id) => document.getElementById(id);
const esc = (t) => G.esc(t);
const LS = localStorage;
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

let PID = "", NAME = "", SCRIPT = null, PACK = null, tab = "quiz", drawerMode = "";

function closeDrawer() {
  drawerMode = "";
  $("rvDrawer").classList.add("hide");
  document.querySelectorAll(".rv-tools .rt-btn").forEach((b) => b.classList.remove("on"));
}
$("rvDClose").onclick = closeDrawer;

function openDrawer(mode, titleHtml, renderFn) {
  if (drawerMode === mode && !$("rvDrawer").classList.contains("hide")) return closeDrawer();
  drawerMode = mode;
  $("rvDTitle").innerHTML = titleHtml;
  $("rvDBody").innerHTML = "";
  renderFn($("rvDBody"));
  $("rvDrawer").classList.remove("hide");
  document.querySelectorAll(".rv-tools .rt-btn").forEach((b) => b.classList.toggle("on", b.dataset.tool === mode));
}

function openDictCard(id) {
  const ex = PACK && PACK.dictExtra && PACK.dictExtra[id];
  const ev = SCRIPT && SCRIPT.evidence && SCRIPT.evidence[id];
  const name = ex ? ex.name : ev ? `${id} ${ev.name}` : id;
  const icon = ex ? ex.icon : (ev && ev.icon) || "files";
  const bodyHtml = ex ? ex.html : ev ? G.evDescHtml(id, ev) : "暂无说明";
  openDrawer("dict_" + id, `${G.ic(icon)} 知识法宝 · ${esc(name)}`, (B) => {
    B.innerHTML = `<p class="small" style="margin:0 0 8px;color:#7dff9a">${G.ic("check")} 查法宝不扣分，对照规则再思考！</p>${bodyHtml}`;
  });
}

/* ---------------- 通用三层晋级考核引擎（①认得出 + ②用得上 + ③推得动短推理质证） ---------------- */
const Quiz = (() => {
  let items = [], i = 0, score = 0, usedHintN = 0, wrong = [], answered = false, hintLvl = 0;
  let tierScore = [0, 0, 0], tierTotal = [0, 0, 0], mc = null, attemptLog = [];

  function prepQ(x) {
    const ord = x.fixed ? x.o.map((_, k) => k) : shuffle(x.o.map((_, k) => k));
    return Object.assign({ kind: "mcq" }, x, { o: ord.map((k) => x.o[k]), a: ord.indexOf(x.a) });
  }

  function start(retry) {
    if (retry && retry.length) {
      items = retry;
    } else {
      const l1 = shuffle((PACK && PACK.genL1) || []).slice(0, 4).map((g) => prepQ(g()));
      const l2 = shuffle((PACK && PACK.genL2) || []).slice(0, 4).map((g) => prepQ(g()));
      const l3 = shuffle((PACK && PACK.miniCases) || []).slice(0, 2).map((c) => Object.assign({ kind: "mini", tier: 3 }, c));
      items = [...l1, ...l2, ...l3];
    }
    if (!items.length) {
      $("pane").innerHTML = `<div class="card" style="text-align:center;padding:30px"><h3>本话暂未配置考核题库</h3><p class="small">请在 episodes/${esc(G.EP.epId)}/client-review.js 中补充题目。</p></div>`;
      return;
    }
    i = 0; score = 0; usedHintN = 0; wrong = []; answered = false; hintLvl = 0; attemptLog = [];
    tierScore = [0, 0, 0]; tierTotal = [0, 0, 0];
    items.forEach((x) => tierTotal[(x.tier || 1) - 1]++);
    mc = null; draw();
  }

  const tierMeta = (t) => (t === 1 ? ["① 认得出", "t1"] : t === 2 ? ["② 用得上", "t2"] : ["③ 推得动 · 短推理质证", "t3"]);
  const stepsHtml = (steps) => `<ol class="qz-steps">${(steps || []).map((s) => `<li>${s}</li>`).join("")}</ol>`;

  function bindAid(x) {
    $("aidDict").onclick = () => openDictCard(x.dict || "E1");
    $("aidHint").onclick = () => { if (hintLvl >= 2) return; if (hintLvl === 0) usedHintN++; hintLvl++; draw(); };
  }

  function draw() {
    const P = $("pane");
    if (i >= items.length) return finish();
    const x = items[i], [tLbl, tCls] = tierMeta(x.tier);
    const topBar = `<div class="qz-top"><span>第 <b>${i + 1}</b> / ${items.length} 关</span><span class="qz-bar"><i style="width:${(i / items.length) * 100}%"></i></span><span>得分 <b class="y">${score}</b></span></div>`;
    const headBar = `<div class="qz-head"><span class="qz-tier ${tCls}">${tLbl}</span><div class="qz-acts">
      <button type="button" class="qz-aid" id="aidDict">${G.ic("files")} 查法宝</button>
      <button type="button" class="qz-aid" id="aidHint">${G.ic("bulb")} ${hintLvl === 0 ? "提示（思路）" : hintLvl === 1 ? "再提示（半步）" : "已给两级提示"}</button>
    </div></div>`;
    const hintBox = hintLvl > 0 ? `<div class="qz-hint"><b>提示 1（思路）：</b>${x.h1}${hintLvl >= 2 ? `<br><b>提示 2（半步）：</b>${x.h2}` : ""}</div>` : "";
    if (x.kind === "mini") return drawMini(P, x, topBar, headBar, hintBox);
    P.innerHTML = topBar + `<div class="card qz">${headBar}<div class="qz-q">${x.q}</div>${hintBox}
      ${x.o.map((o, k) => `<button class="opt ${x.mono ? "mono" : ""}" data-k="${k}">${"ABCD"[k]}. ${esc(o)}</button>`).join("")}<div id="why"></div></div>`;
    bindAid(x);
    P.querySelectorAll(".opt").forEach((b) => (b.onclick = () => pickMcq(+b.dataset.k)));
  }

  function pickMcq(k) {
    if (answered) return; answered = true;
    const x = items[i], ok = k === x.a;
    document.querySelectorAll(".opt").forEach((b, n) => { b.classList.toggle("ok", n === x.a); if (n === k && !ok) b.classList.add("no"); b.disabled = true; });
    if (ok) { score++; tierScore[x.tier - 1]++; } else wrong.push(x);
    attemptLog.push({ tier: x.tier || 1, kind: "mcq", title: String(x.q || "").replace(/<[^>]+>/g, "").slice(0, 32), ok: ok ? 1 : 0, usedHint: hintLvl > 0 ? 1 : 0, pick: x.o[k] || "", t: Date.now() });
    $("why").innerHTML = `<div class="msg ${ok ? "ok" : "bad"}"><b>${ok ? "答对了！" : "答错了，看分步解析："}${hintLvl > 0 ? "（本题用过提示）" : ""}</b>${stepsHtml(x.steps)}</div><button class="btn" id="nx">${i < items.length - 1 ? "下一关" : "查看晋级成绩"}</button>`;
    $("nx").onclick = () => { i++; answered = false; hintLvl = 0; mc = null; draw(); };
  }

  function drawMini(P, x, topBar, headBar, hintBox) {
    if (!mc) mc = { idx: 0, pressed: false, ev: "", solved: false, err: "" };
    const ln = x.lines[mc.idx];
    const evName = (id) => {
      if (PACK && PACK.dictExtra && PACK.dictExtra[id]) return { name: PACK.dictExtra[id].name, icon: PACK.dictExtra[id].icon };
      const e = SCRIPT && SCRIPT.evidence && SCRIPT.evidence[id];
      return { name: e ? e.name : id, icon: (e && e.icon) || "files" };
    };
    P.innerHTML = topBar + `<div class="card qz">${headBar}
      <div class="mc-head"><b style="font-size:20px;color:#ffd96a">${G.ic("scale")} 短案：${esc(x.title)}</b><span class="mc-wit">证人：${esc(x.witness)}</span></div>
      ${hintBox}
      <div class="mc-tes"><span class="no">证言 ${mc.idx + 1} / ${x.lines.length}</span>${esc(ln.text)}</div>
      <div class="mc-dots">${x.lines.map((_, k) => `<button type="button" data-mi="${k}" class="${k === mc.idx ? "on" : ""}">第 ${k + 1} 句</button>`).join("")}</div>
      ${mc.pressed ? `<div class="mc-press"><b>追问结果：</b>${esc(ln.press)}</div>` : ""}
      ${mc.solved ? `<div class="msg ok"><b>异议成功！${hintLvl > 0 ? "（本案用过提示）" : ""}</b>${stepsHtml(x.steps)}</div><button class="btn" id="nx">${i < items.length - 1 ? "下一关" : "查看晋级成绩"}</button>`
        : `<div style="display:flex;gap:8px;margin-bottom:10px"><button type="button" class="btn blue sm" id="mcPress" style="flex:1;margin:0">${G.ic("ear")} 追问这一句</button></div>
          <div style="font-size:14px;color:#9fb6ff;font-weight:800">选一件能反驳第 ${mc.idx + 1} 句的知识法宝，再点出示（不扣红心）：</div>
          <div class="mc-evs">${x.evs.map((id) => { const m = evName(id); return `<button type="button" class="mc-ev ${mc.ev === id ? "sel" : ""}" data-me="${id}">${G.ic(m.icon)}${esc(m.name)}</button>`; }).join("")}</div>
          ${mc.err ? `<div class="msg bad" style="margin:6px 0">${mc.err}</div>` : ""}
          <button type="button" class="btn red" id="mcGo" ${mc.ev ? "" : "disabled"}>对第 ${mc.idx + 1} 句出示！</button>`}
    </div>`;
    bindAid(x);
    P.querySelectorAll("[data-mi]").forEach((b) => (b.onclick = () => { mc.idx = +b.dataset.mi; mc.pressed = false; mc.err = ""; draw(); }));
    if ($("mcPress")) $("mcPress").onclick = () => { mc.pressed = true; draw(); };
    P.querySelectorAll("[data-me]").forEach((b) => (b.onclick = () => { mc.ev = b.dataset.me; mc.err = ""; draw(); }));
    if ($("mcGo")) $("mcGo").onclick = () => {
      if (mc.idx + 1 === x.answerLine && mc.ev === x.answerEv) {
        mc.solved = true; score++; tierScore[2]++;
        attemptLog.push({ tier: 3, kind: "mini", title: "短案：" + x.title, ok: 1, usedHint: hintLvl > 0 ? 1 : 0, pick: `证言${mc.idx + 1}+${mc.ev}`, t: Date.now() });
        draw();
      } else if (mc.idx + 1 !== x.answerLine) {
        mc.err = `第 ${mc.idx + 1} 句本身没有技术漏洞哦～换一句证言翻翻，或者点上方【追问】/【提示】！`; draw();
      } else {
        mc.err = `矛盾句找对了（第 ${mc.idx + 1} 句）！但换一件能直接反驳它的知识法宝再试试。`; draw();
      }
    };
    if ($("nx")) $("nx").onclick = () => { i++; answered = false; hintLvl = 0; mc = null; draw(); };
  }

  function finish() {
    const bestKey = G.lsKey("quiz_best"), badgeKey = G.lsKey("badge");
    const best = Math.max(+LS.getItem(bestKey) || 0, score); LS.setItem(bestKey, best);
    const badge = score === items.length ? "王牌大侦探徽章" : score >= Math.ceil(items.length * 0.8) ? "精英侦探徽章" : score >= Math.ceil(items.length * 0.6) ? "正式侦探徽章" : "见习晋级徽章";
    LS.setItem(badgeKey, badge);
    $("pane").innerHTML = `<div class="card qz-end"><div class="qz-stars">${G.ic("star").repeat(Math.max(1, Math.round(score / items.length * 5)))}</div>
      <h2>${score} / ${items.length}</h2>
      <div class="qz-badge">${G.ic("trophy")} 解锁：${badge}</div>
      <div class="qz-sum"><div><small>① 认得出</small><b>${tierScore[0]} / ${tierTotal[0]}</b></div><div><small>② 用得上</small><b>${tierScore[1]} / ${tierTotal[1]}</b></div><div><small>③ 推得动</small><b>${tierScore[2]} / ${tierTotal[2]}</b></div></div>
      <p class="small">本机最好成绩：${best} / ${items.length}${usedHintN ? `　·　本次有 <b>${usedHintN}</b> 关用过提示` : "　·　全程独立完成，未用提示！"}</p>
      ${wrong.length ? `<button class="btn red" id="rt">只练错的 ${wrong.length} 题</button>` : ""}<button class="btn" id="again">换一套新题再来</button></div>`;
    if ($("rt")) $("rt").onclick = () => start(wrong.map((x) => Object.assign({}, x)));
    $("again").onclick = () => start();
    if (PID || NAME) G.post("api/review", { pid: PID, name: NAME, score, total: items.length, tierScore, tierTotal, usedHintN, details: attemptLog }).catch(() => {});
  }
  return { start: () => start() };
})();

/* ---------------- 侦探工具间（读取 PACK.labs） ---------------- */
const Lab = (() => {
  let sub = "";
  function show() {
    const labs = (PACK && PACK.labs) || {};
    const keys = Object.keys(labs);
    if (!keys.length) {
      $("pane").innerHTML = `<div class="card" style="text-align:center;padding:30px"><h3>本话暂未配置工具间组件</h3></div>`;
      return;
    }
    if (!sub || !labs[sub]) sub = keys[0];
    $("pane").innerHTML = `<div class="lab-tabs">${keys.map((k) => `<span data-l="${k}" class="${k === sub ? "on" : ""}">${G.ic(labs[k].icon)} ${esc(labs[k].name)}</span>`).join("")}</div><div id="lab"></div>`;
    document.querySelectorAll(".lab-tabs span").forEach((t) => (t.onclick = () => { sub = t.dataset.l; show(); }));
    labs[sub].render($("lab"));
  }
  return { show };
})();

/* ---------------- 知识法宝翻面卡 ---------------- */
function cards() {
  const ev = SCRIPT ? Object.values(SCRIPT.evidence) : [];
  const dict = ev.filter((e) => G.isDict(e));
  const extra = (PACK && PACK.extraCards) || [];
  $("pane").innerHTML = `<p class="lab-tip">点卡片可以翻面，先自己回忆，再看答案！</p><div class="kcards">` +
    dict.map((e) => `<div class="kc"><div class="kf">${G.ic(e.icon)}<b>${esc(e.name)}</b><small>点我翻面</small></div><div class="kb">${G.evDescHtml(e.id, e)}</div></div>`).join("") +
    extra.map(([n, d]) => `<div class="kc"><div class="kf">${G.ic("bulb")}<b>${n}</b><small>点我翻面</small></div><div class="kb">${d}</div></div>`).join("") + `</div>`;
  document.querySelectorAll(".kc").forEach((c) => (c.onclick = () => c.classList.toggle("flip")));
}

/* ---------------- 卷宗回放 ---------------- */
function caseReview() {
  const ts = SCRIPT ? SCRIPT.steps.filter((s) => s.t === "testimony" && !s.cross) : [];
  const C = G.CHARS || {}, WHY = (PACK && PACK.caseWhy) || {};
  $("pane").innerHTML = `<p class="lab-tip">先自己想：每段证言哪一句有矛盾、用什么知识法宝？再点“揭晓”。</p>` + ts.map((t, n) => `<div class="card cr">
    <div class="cr-h"><span class="cr-no">回放 ${n + 1}</span><b>${esc(t.title)}</b><small>证人：${(C[t.who] || {}).name || t.who}</small></div>
    ${t.lines.map((l, idx) => `<div class="tes" data-ok="${idx + 1 === t.answer ? 1 : 0}"><span class="no">${idx + 1}</span><p>${G.rich(l.text)}</p></div>`).join("")}
    <button class="btn sm cr-btn">揭晓</button>
    <div class="cr-ans hide"><div class="msg ok">矛盾：证言 <b>${t.answer}</b> ＋ <b>${t.evs.map((id) => esc((SCRIPT.evidence[id] || {}).name || id)).join(" 或 ")}</b><br>${WHY[t.id] || ""}</div></div></div>`).join("") +
    ((PACK && PACK.finaleHtml) || "");
  document.querySelectorAll(".cr-btn").forEach((b) => (b.onclick = () => { const c = b.closest(".cr"); c.querySelector(".cr-ans").classList.remove("hide"); c.querySelectorAll(".tes[data-ok='1']").forEach((x) => x.classList.add("ok")); b.remove(); }));
}

function locked() {
  $("tabs").classList.add("hide");
  $("pane").innerHTML = `<div class="card" style="text-align:center;padding:40px 20px"><h2>${G.ic("lock")} 训练营还没开放</h2><p style="font-size:18px;line-height:1.8">案子还没破呢！<br>等法庭宣判结案后，这里会自动开放。</p></div>`;
}
function show() { ({ quiz: Quiz.start, lab: Lab.show, cards, case: caseReview })[tab](); scrollTo(0, 0); }

document.querySelectorAll("#tabs span").forEach((t) => (t.onclick = () => {
  tab = t.dataset.t;
  document.querySelectorAll("#tabs span").forEach((x) => x.classList.toggle("on", x === t));
  closeDrawer(); show();
}));

(async function bootReview() {
  await G.loadEpisode();
  const m = G.EP.meta || {};
  document.title = `${m.agencyName || "事务所"} · ${m.reviewTitle || "侦探训练营"}`;
  PID = LS.getItem(G.lsKey("pid")) || "";
  NAME = LS.getItem(G.lsKey("name")) || "";
  PACK = CourtReg.reviewPacks.get(G.EP.epId) || {};
  const logoEl = document.querySelector(".rv-brand .logo");
  if (logoEl) logoEl.innerHTML = `${esc(m.agencyName || "江明辨事务所")} · <em>${esc(m.reviewTitle || "侦探训练营")}</em>`;
  $("who").textContent = NAME ? `见习侦探 ${NAME} · ${m.reviewTitle || "侦探训练营"}` : `${m.seriesTitle || "IP探案社"} · ${m.epLabel || ""}`;

  // 动态渲染本话工具抽屉按钮
  const toolsBox = document.querySelector(".rv-tools");
  const dTools = PACK.drawerTools || [];
  if (toolsBox) {
    toolsBox.innerHTML = dTools.map((t) => `<button type="button" class="rt-btn" data-tool="${esc(t.id)}">${G.ic(t.icon)} ${esc(t.label)}</button>`).join("");
    toolsBox.querySelectorAll("[data-tool]").forEach((btn) => {
      const def = dTools.find((x) => x.id === btn.dataset.tool);
      if (def) btn.onclick = () => openDrawer(def.id, def.title, def.mount);
    });
  }
  // 如果本话没有工具间组件，自动隐藏“侦探工具间”Tab
  const labTab = document.querySelector('#tabs span[data-t="lab"]');
  if (labTab && (!PACK.labs || !Object.keys(PACK.labs).length)) labTab.classList.add("hide");

  try {
    const w = await (await fetch("api/whoami")).json();
    if (!w.review && !w.local) return locked();
    SCRIPT = await (await fetch("api/script")).json();
    show();
  } catch (e) { show(); }
})();
