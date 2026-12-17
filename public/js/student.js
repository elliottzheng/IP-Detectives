/* ===================== 通用学生端核心引擎（侦探手册 · 插件驱动） ===================== */
const $ = (id) => document.getElementById(id);
const SS = localStorage, KEEP = 15 * 60 * 1000;
let SCRIPT = null, S = null, PID = null, NAME = "", SEAT = "", MYIP = "";
let SOLO = false;
let viewKey = "", L = {}, rejoining = false, coolUntil = 0;
const GOT = new Set(), CONV_SEEN = new Set();

const esc = (t) => G.esc(t);
const stepKey = (st) => ScriptParser.stepKey(st);
const touch = () => SS.setItem(G.lsKey("t"), Date.now());

function forget(keepFields) {
  ["pid", "sid", "t"].concat(keepFields ? [] : ["name", "seat", "cls"]).forEach((k) => SS.removeItem(G.lsKey(k)));
  PID = null;
  if (!keepFields) { NAME = SEAT = ""; $("nm").value = $("seat").value = ""; }
}

function applyEpisodeBranding() {
  const m = G.EP.meta || {}, cv = m.cover || {};
  document.title = `${m.seriesTitle || "IP探案社"} · 侦探手册`;
  const sbArt = $("standby") && $("standby").querySelector(".sb-art");
  if (sbArt) {
    sbArt.src = "assets/video_lo/" + (cv.video || "cover_idle.mp4");
    sbArt.poster = "assets/" + (cv.poster || "bg/cover_idle_poster.jpg");
  }
  const sbIp = document.querySelector(".sb-ip"); if (sbIp) sbIp.textContent = m.seriesBadge || "IP";
  const sbMain = document.querySelector(".sb-main"); if (sbMain) sbMain.textContent = m.seriesMain || "探案社";
  const sbEp = document.querySelector(".sb-ep"); if (sbEp) sbEp.innerHTML = `<b>${esc(m.epLabel || "")}</b>${esc(m.title || "")}`;
  const sbTip = document.querySelector(".sb-tip"); if (sbTip) sbTip.textContent = `见习侦探，欢迎来到${m.courtLabel || "法庭"}`;
  const lg = document.querySelector("#login .logo"); if (lg) lg.innerHTML = `${esc(m.seriesBadge || "IP")} ${esc((m.seriesMain || "探案社").slice(0, 2))}<em>${esc((m.seriesMain || "探案社").slice(2))}</em>`;
  $("loginSub").textContent = `${m.epLabel || ""} · ${m.title || ""}`;
  const rvA = $("rvLink") && $("rvLink").querySelector("a");
  if (rvA) rvA.textContent = `${m.agencyName || "事务所"} · ${m.reviewTitle || "侦探训练营"}（不用登录）`;
  const tbIp = document.querySelector(".tb-ip"); if (tbIp) tbIp.textContent = m.seriesBadge || "IP";
  const tbB = document.querySelector(".tb-logo b"); if (tbB) tbB.textContent = m.seriesMain || "探案社";
  // 按 episode.json 的 toolbar 列表按需显示/隐藏顶栏工具（如进制转换器）
  const tbTools = Array.isArray(m.toolbar) ? m.toolbar : [];
  if ($("convBtn")) $("convBtn").classList.toggle("hide", !tbTools.includes("conv"));
}

function unloadStandbyVideo() {
  const v = $("standby") && $("standby").querySelector("video");
  if (v) { v.pause(); v.removeAttribute("src"); v.load(); }
}

function toLogin() {
  $("standby").classList.add("hide"); $("login").classList.remove("hide");
  unloadStandbyVideo();
  setTimeout(() => ($("seat").value ? $("nm") : $("seat")).focus(), 50);
}
$("sbGo").onclick = toLogin;

let SEATS = [];
function seatPick(on) { if (!SEATS.length) return; $("seatPick").classList.toggle("hide", !on); if (on) $("seatPick").querySelectorAll("[data-seat]").forEach((b) => b.classList.toggle("on", b.dataset.seat === $("seat").value)); }
$("seatDd").onclick = (e) => { e.stopPropagation(); seatPick($("seatPick").classList.contains("hide")); };
$("seat").onclick = (e) => { e.stopPropagation(); seatPick(true); };
$("seatPick").onclick = (e) => { e.stopPropagation(); const b = e.target.closest("[data-seat]"); if (!b) return; $("seat").value = b.dataset.seat; seatPick(false); $("loginErr").textContent = ""; $("nm").focus(); };
document.addEventListener("click", () => seatPick(false));
$("joinBtn").onclick = join;
$("nm").onkeydown = (e) => { if (e.key === "Enter") join(); };
$("nm").onfocus = () => seatPick(false);
$("seat").onkeydown = (e) => { if (e.key === "Enter") { seatPick(false); $("nm").focus(); } else if (e.key === "Escape" || e.key === "Tab") seatPick(false); };
$("seat").oninput = (e) => { const v = e.target.value.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/\D/g, ""); if (v !== e.target.value) e.target.value = v; seatPick(false); };

async function join() {
  const seat = $("seat").value.trim(), name = $("nm").value.replace(/\s+/g, "");
  if (!seat) return $("seat").focus(); if (!name) return $("nm").focus();
  const r = await G.post("api/join", { seat, name, pid: PID });
  if (r.err) { $("loginErr").textContent = r.err; return; }
  PID = r.pid; NAME = r.name || name; SEAT = seat; MYIP = r.ip;
  SS.setItem(G.lsKey("pid"), PID); SS.setItem(G.lsKey("name"), NAME); SS.setItem(G.lsKey("seat"), seat);
  SS.setItem(G.lsKey("sid"), r.sid || ""); SS.setItem(G.lsKey("cls"), r.cls || ""); touch();
  start();
}

// 内嵌舞台状态桥接：父页收到 SSE 后转发给 iframe，省去一半服务端 SSE 连接
let stageReady = false;
function forwardStateToStage(st) {
  const fr = $("stageFrame");
  if (!fr || !fr.contentWindow || !st) return;
  try { fr.contentWindow.postMessage({ type: "ipc:state", state: st }, "*"); } catch (e) {}
}
window.addEventListener("message", (e) => {
  if (e.data && e.data.type === "ipc:stage-ready") {
    stageReady = true;
    if (S) forwardStateToStage(S);
  }
});

async function start() {
  unloadStandbyVideo();
  $("standby").classList.add("hide"); $("login").classList.add("hide"); $("game").classList.remove("hide"); $("app").classList.add("wide");
  if (!$("stageFrame").src) $("stageFrame").src = "stage?viewer=1&pid=" + encodeURIComponent(PID);
  SCRIPT = await (await fetch("api/script")).json();
  if (window.Lobby && Lobby.init) {
    Lobby.init({
      getState: () => S,
      getPid: () => PID,
      getMyIp: () => MYIP,
      evOf: (id) => EV(id),
      toast,
      refreshBook: () => { bookSig = ""; },
      openModal: (html) => { $("mbox").innerHTML = html; $("modal").classList.remove("hide"); $("modal").classList.add("center"); },
      closeModal,
    });
  }
  G.sse("events?role=student&pid=" + PID, onState);
  setInterval(touch, 30000);
}

function logout() {
  if (!confirm("确定退出登录吗？\n你的积分会保留，用同样的座号和名字再登录就能接着玩。")) return;
  G.post("api/leave", { pid: PID }).catch(() => {}).then(() => { forget(true); sessionStorage.setItem(G.lsKey("relogin"), "1"); location.reload(); });
}
if ($("tbOut")) $("tbOut").onclick = logout;

/* ---------- 单机沉浸模式：顶栏自动隐藏 + 底部操作提示 ---------- */
let soloBarTimer = 0, soloHintTimer = 0;
function initSoloUI() {
  if (!SOLO) return;
  const top = $("top");
  if (!top) return;
  const show = () => { top.classList.add("show"); clearTimeout(soloBarTimer); };
  const hideSoon = (ms) => {
    clearTimeout(soloBarTimer);
    soloBarTimer = setTimeout(() => {
      if (!top.matches(":hover") && !top.contains(document.activeElement)) top.classList.remove("show");
    }, ms == null ? 2400 : ms);
  };
  document.addEventListener("mousemove", (e) => {
    if (e.clientY <= 88) show();
    else if (top.classList.contains("show") && !top.matches(":hover")) hideSoon(1400);
  });
  document.addEventListener("touchstart", (e) => {
    if (e.touches && e.touches[0] && e.touches[0].clientY <= 90) show();
  }, { passive: true });
  top.addEventListener("mouseenter", show);
  top.addEventListener("mouseleave", () => hideSoon(900));
  top.addEventListener("focusin", show);
  top.addEventListener("focusout", () => hideSoon(1200));
}
function soloHideHint() {
  const el = $("soloHint");
  if (el) el.classList.add("fade");
}
function soloShowHint(text) {
  if (!SOLO) return;
  let el = $("soloHint");
  if (!el) { el = document.createElement("div"); el.id = "soloHint"; document.body.appendChild(el); }
  el.textContent = text;
  el.classList.remove("fade");
  clearTimeout(soloHintTimer);
  soloHintTimer = setTimeout(() => el.classList.add("fade"), 2800);
}
function soloHintForStep(st) {
  if (!SOLO) return;
  if (!st) return soloHideHint();
  if (isWatch(st)) soloShowHint("点击画面 / 空格 继续 · 鼠标移到顶部打开菜单");
  else soloShowHint("右上角可随时打开证物册与进制转换器");
}

/* ---------- 单机游玩：跳过登录，直接进入自由游玩房间 ---------- */
async function soloStart(w) {
  document.body.classList.add("solo");
  $("standby").classList.add("hide");
  $("login").classList.add("hide");
  const r = await G.post("api/solo", {});
  if (!r || r.err) { $("loginErr").textContent = (r && r.err) || "单机模式启动失败"; toLogin(); return; }
  PID = r.pid; NAME = r.name || "侦探"; MYIP = r.ip || (w && w.ip) || "";
  SS.setItem(G.lsKey("pid"), PID); SS.setItem(G.lsKey("name"), NAME);
  SS.setItem(G.lsKey("sid"), r.sid || ""); touch();
  const out = $("tbOut"); if (out) out.classList.add("hide");
  const tag = document.querySelector("#freeCtl .fr-tag"); if (tag) tag.textContent = "单人游玩";
  // 单机模式不提供章节目录跳转；证物册与进制转换器常驻右上角
  const tocBtn = document.querySelector('#freeCtl [data-f="toc"]'); if (tocBtn) tocBtn.remove();
  const dock = document.createElement("div"); dock.id = "soloDock";
  document.body.appendChild(dock);
  ["recBtn", "convBtn"].forEach((id) => { const el = $(id); if (el) dock.appendChild(el); });
  initSoloUI();
  start();
}

/* ---------- 启动引导 ---------- */
(async function initApp() {
  await G.loadEpisode();
  applyEpisodeBranding();
  let who = {};
  try { who = await (await fetch("api/whoami")).json(); } catch (e) {}
  SOLO = !!who.solo;
  if (SOLO) { await soloStart(who); return; }
  PID = SS.getItem(G.lsKey("pid"));
  NAME = SS.getItem(G.lsKey("name")) || "";
  SEAT = SS.getItem(G.lsKey("seat")) || "";
  $("nm").value = NAME; $("seat").value = SEAT;

  const RELOGIN = sessionStorage.getItem(G.lsKey("relogin")); sessionStorage.removeItem(G.lsKey("relogin"));
  const SAVED = !!(PID && NAME && SEAT) && Date.now() - (+SS.getItem(G.lsKey("t")) || 0) < KEEP;
  if (!SAVED && !RELOGIN) forget(false);
  if (RELOGIN) toLogin(); else if (!SAVED) $("standby").classList.remove("hide");

  fetch("api/whoami").then((r) => r.json()).then((w) => {
    MYIP = w.ip;
    if (w.review) $("rvLink").classList.remove("hide");
    if (w.cls) $("loginSub").textContent = w.cls + " · 选座号，填名字";
    $("connInfo").innerHTML = `你已连接到老师电脑：<b class="y mono">${location.hostname}</b><br>你的设备 IP：<b class="y mono">${w.ip}</b>`;
  }).catch(() => {});

  fetch("api/seats").then((r) => r.json()).then((d) => {
    SEATS = d.seats || [];
    if (!SEATS.length) { $("seatDd").classList.add("hide"); return; }
    $("nm").placeholder = "名字（姓可以不写）";
    $("seatPick").innerHTML = `<div class="sp-h">选你的座号</div><div class="sp-g">${SEATS.map((n) => `<button type="button" data-seat="${n}">${n}</button>`).join("")}</div>`;
  }).catch(() => {});

  if (SAVED) {
    G.post("api/join", { seat: SEAT, name: NAME, pid: PID, auto: 1, sid: SS.getItem(G.lsKey("sid")) || "", cls: SS.getItem(G.lsKey("cls")) || "" }).then((r) => {
      if (!r.err) { PID = r.pid; MYIP = r.ip; touch(); start(); return; }
      forget(!!r.sameCls); toLogin();
    }).catch(() => { $("standby").classList.remove("hide"); });
  }
})();

/* ---------- 状态驱动 ---------- */
function renderStuTip(tb) {
  let el = $("stuTipBar");
  if (!tb || !tb.text) { if (el) el.classList.remove("on"); return; }
  if (!el) { el = document.createElement("div"); el.id = "stuTipBar"; $("game").appendChild(el); }
  el.innerHTML = `${G.ic("bulb")}<span><b>老师提示：</b>${esc(tb.text)}</span>`;
  el.classList.add("on");
}

function onState(s) {
  S = s;
  if (stageReady) forwardStateToStage(s);
  if (!s.me) {
    if (rejoining) return; rejoining = true;
    forget(true); sessionStorage.setItem(G.lsKey("relogin"), "1"); location.reload();
    return;
  }
  renderStuTip(s.tipBanner);
  if (s.me.coolLeft > 0) coolUntil = Math.max(coolUntil, Date.now() + s.me.coolLeft);
  $("tName").textContent = s.me.name;
  $("tSc").textContent = s.me.score + " 分";
  $("freeCtl").classList.toggle("hide", !s.free); document.body.classList.toggle("free", !!s.free);
  $("tHp").innerHTML = G.ic("heart").repeat(Math.max(0, s.me.hp)) + G.ic("heartO", "lost").repeat(Math.max(0, 5 - s.me.hp));
  const st = SCRIPT.steps[s.pos];
  $("tCh").textContent = st ? st.chapter : "课前大厅";
  if (s.pos < 0 && !s.free) Lobby.show(); else Lobby.hide();
  const k = [s.pos, st && st.t === "testimony" ? s.sub.phase + (s.sub.revealed ? "R" : "") : "", st && st.t === "task" ? (s.sub.revealed ? "R" : "") + (s.sub.wait ? "W" : "") : ""].join("|");
  if (k !== viewKey) {
    const newStep = !viewKey.startsWith(s.pos + "|");
    if (newStep) { L = {}; const fb = $("fb"); if (fb) { fb.classList.add("hide"); clearTimeout(fb._t); } }
    viewKey = k; render(st, newStep);
    if (SOLO && newStep) soloHintForStep(st);
  } else patch(st);
  bookRefresh(st);
}

const needConvLock = (st) => !!(st && st.needconv && !CONV_SEEN.has(+st.needconv));
const owned = () => {
  const o = G.ownedEvidence(SCRIPT, S.pos, S.sub);
  GOT.forEach((id) => o.includes(id) || o.push(id));
  ((S.me && S.me.pre && S.me.pre.clues) || []).forEach((id) => o.includes(id) || o.push(id));
  return o;
};
const EV = (id) => G.evOf(SCRIPT, id, S);

/* ---------- 证物册 ---------- */
let bookTab = "dict", bookSig = "";
function bookHtml() {
  const own = owned(), dict = own.filter((id) => G.isDict(EV(id))), clue = own.filter((id) => !G.isDict(EV(id)));
  const list = bookTab === "dict" ? dict : clue;
  return `<div class="bk-head"><b>${G.ic("files")} 证物册</b><span class="bk-x" data-x="1">${G.ic("x")}</span></div>
    <div class="bk-tabs"><span data-tab="dict" class="${bookTab === "dict" ? "on" : ""}">${G.ic("bulb")} 知识法宝（${dict.length}）</span><span data-tab="clue" class="${bookTab === "clue" ? "on" : ""}">${G.ic("clipboard")} 案件线索（${clue.length}）</span></div>
    <p class="bk-tip">随便查！不扣分、不清空你正在做的题。</p>
    ${list.length ? list.map((id) => { const e = EV(id); return `<div class="evd ${id[0] === "X" ? "gold" : ""}"><b>${G.ic(e.icon)} ${id} ${esc(e.name)}</b><br>${G.evDescHtml(id, e)}</div>`; }).join("") : `<p class="small">${bookTab === "dict" ? "还没有知识法宝" : "还没有案件线索"}</p>`}`;
}
function openDictCard(id) {
  const e = EV(id); if (!e) return;
  $("mbox").innerHTML = `<div class="dict-pop"><div class="dp-hd"><b>${G.ic(e.icon)} ${esc(id)} ${esc(e.name)}</b><span class="dp-tag">知识法宝 · 随时查阅不扣分</span></div><div class="dp-bd">${G.evDescHtml(id, e)}</div><button type="button" class="btn sm" onclick="closeModal()">看明白了，回去做题</button></div>`;
  $("modal").classList.remove("hide"); $("modal").classList.add("center");
}
function dictBtn(id) {
  if (!id || !owned().includes(id)) return "";
  const e = EV(id);
  return `<div class="dict-quick"><button type="button" class="btn-dict" data-open-dict="${esc(id)}">${G.ic("files")} 点击查看 ${esc(id)}《${esc(e.name)}》</button><small>拿不准随时点开查，不扣分</small></div>`;
}
function bookOpen(on) { const b = $("book"); b.classList.toggle("open", on); if (on) b.innerHTML = bookHtml(); }
function bookRefresh(st) {
  const own = owned(), sig = own.join(",") + "|" + ((st && st.t === "task" && st.dict) || "");
  $("recBtn").classList.toggle("glow", !!(st && st.t === "task" && st.dict && own.includes(st.dict)));
  if (sig === bookSig) return; bookSig = sig;
  $("recN").textContent = own.length;
  if ($("book").classList.contains("open")) $("book").innerHTML = bookHtml();
}
$("main").addEventListener("click", (e) => { const d = e.target.closest("[data-open-dict]"); if (d) { e.stopPropagation(); openDictCard(d.dataset.openDict); } });
$("recBtn").onclick = () => { bookOpen(!$("book").classList.contains("open")); if ($("convBox").classList.contains("open")) $("convBox").classList.remove("open"); };
$("book").onclick = (e) => { const t = e.target.closest("[data-tab]"); if (t) { bookTab = t.dataset.tab; $("book").innerHTML = bookHtml(); return; } if (e.target.closest("[data-x]")) bookOpen(false); };

/* ---------- 渲染 ---------- */
const ACTIVE = ["testimony", "task", "wall", "rank", "verdict", "badge", "offline", "ending"];
let deskStory = false;
const isWatch = (st) => !st || !ACTIVE.includes(st.t);
const isBigTask = (st) => !!(st && st.t === "task" && ((G.EP.meta && G.EP.meta.bigTasks) || []).includes(st.type));
function updateDesk(st) {
  const want = isBigTask(st);
  $("arena").classList.toggle("bigdesk", want && !deskStory);
  $("arena").classList.toggle("desk-story", want && deskStory);
  const db = $("deskBar");
  if (db) {
    db.classList.toggle("hide", !want);
    const sw = $("deskSwitch");
    if (sw) sw.innerHTML = deskStory ? `${G.ic("pen")} 回到大操作台` : `${G.ic("tv")} 看大屏剧情`;
  }
}
if ($("deskSwitch")) $("deskSwitch").onclick = () => { deskStory = !deskStory; updateDesk(S && SCRIPT && SCRIPT.steps[S.pos]); };
if ($("deskBook")) $("deskBook").onclick = () => bookOpen(!$("book").classList.contains("open"));
$("fsBtn").onclick = () => { const d = document.documentElement; document.fullscreenElement ? document.exitFullscreen() : d.requestFullscreen && d.requestFullscreen().catch(() => {}); };
const actHead = (st) => (st.act ? `<div class="act">${G.ic("bolt")}<span>侦探行动 · ${esc(st.act)}</span></div>` : "");

function render(st, newStep) {
  const M = $("main");
  if (newStep) { deskStory = false; closeEvPresent(); }
  $("arena").classList.toggle("watching", isWatch(st));
  updateDesk(st);
  const action = st && (st.t === "task" || (st.t === "testimony" && S.sub.phase === "cross" && !S.sub.revealed));
  if (newStep || action) { M.classList.remove("slidein"); void M.offsetWidth; if (action || (st && ACTIVE.includes(st.t))) M.classList.add("slidein"); }
  if (action && newStep && navigator.vibrate) navigator.vibrate([40, 60, 40]);
  if (!st) { M.innerHTML = `<div class="watch"><h2 style="margin-top:14px">${G.ic("hourglass")} 等待开庭……</h2><p class="small">老师马上开始</p></div>`; return; }
  if (st.t === "testimony") return renderTestimony(st, M);
  if (st.t === "task") return renderTask(st, M);
  const m = G.EP.meta || {};
  if (st.t === "badge") {
    M.innerHTML = `<div class="badge"><div class="bd-card"><div class="bd-top">${esc(m.agencyName || "江明辨律师事务所")}</div><div class="bd-seal">${G.ic("search")}</div><div class="bd-role">见习侦探</div><div class="bd-name">${esc(S.me.name)}</div><div class="bd-ip mono">${esc(S.me.ip)}</div></div>
      <h2>侦探证已激活！</h2><div class="bd-tips"><p>${G.ic("tv")} 剧情播放时，画面自动同步，<b class="y">看就好</b>；</p><p>${G.ic("bolt")} 看到「<b class="r">侦探行动</b>」横幅时，再动手操作；</p><p>${G.ic("files")} 右上角「<b class="y">证物册</b>」随时可以翻看，不扣分。</p></div></div>`;
    return;
  }
  if (st.t === "offline") {
    const myIp = st.wall && S.me.ip ? (() => { const p = S.me.ip.split("."); return p.length === 4 ? `<p style="margin-top:12px;font-size:18px">你的地址：<b class="mono" style="font-size:30px"><span style="color:#9fb6ff">${p.slice(0, 3).join(".")}.</span><span class="y">${p[3]}</span></b></p>` : ""; })() : "";
    M.innerHTML = `<div class="watch offl"><div class="eye">${G.ic("users")}</div><h2>${S.free ? "想一想" : "抬起头，看老师！"}</h2><div class="card" style="text-align:left;font-size:19px;line-height:1.7"><b class="y">${esc(st.title || "线下互动")}</b><br>${G.rich(st.q || "")}</div>${myIp}${st.tip && !S.free ? `<p class="small">${G.rich(st.tip)}</p>` : ""}${S.free ? `<p class="small">课上这里是和同学一起讨论的环节。想好了，点上方【下一步】继续。</p>` : ""}</div>`;
    return;
  }
  if (st.t === "ending") {
    M.innerHTML = `<div class="ending"><div class="ed-stamp"><span>结</span><span>案</span></div>
      <p class="ed-sc">${S.free ? `本次积分 <b class="y">${S.me.score}</b> 分` : `本案积分 <b class="y">${S.me.score}</b> 分`}</p>
      <div class="card ed-park"><h2>${G.ic("star")} ${esc(m.reviewTitle || "侦探训练营")}已开放</h2><p>下课后也能来：<br>${esc((m.ending && m.ending.reviewDesc) || "晋级考核 · 知识法宝 · 卷宗回放")}</p>
      <a class="btn green" href="review.html">进入${esc(m.reviewTitle || "侦探训练营")}</a></div>${S.free ? `<p class="small">想再玩一遍？点上方的目录按钮，选“从头再玩一遍”</p>` : `<p class="small">想再玩一遍？老师打开“自由游玩”后，就能自己从头再玩</p>`}</div>`;
    return;
  }
  if (st.t === "wall") { M.innerHTML = `<div class="watch"><div class="eye">${G.ic("signal")}</div><p style="margin-top:16px;font-size:20px">你的设备地址是<br><b class="y mono" style="font-size:34px">${esc(S.me.ip)}</b></p><p class="small">它已经出现在法庭的接入墙上了。<br>抬头看看大屏：大家的地址有什么规律？</p></div>`; return; }
  if (st.t === "rank" || st.t === "verdict") { M.innerHTML = `<div class="watch"><div class="eye">${G.ic("trophy")}</div><h2 style="margin-top:14px">${st.t === "verdict" ? "无罪！结案！" : "全班破案成就"}</h2><p style="margin-top:16px;font-size:22px">你的积分：<b class="y" style="font-size:44px">${S.me.score}</b> 分</p><p class="small">抬头看大屏：揭晓全班成就与荣誉榜！</p></div>`; return; }
  let line = "";
  if (st.t === "say") { const c = G.CHARS[st.who] || { name: st.who }; line = `<div class="line"><span class="np">${c.name}</span>${G.rich(st.text)}</div>`; }
  if (st.t === "caption") line = `<div class="line">${esc(st.text)}</div>`;
  if (st.t === "evidence") { const e = EV(st.id); line = `<div class="evd"><b>${G.ic(e.icon)} 获得${G.isDict(e) ? "知识法宝" : "案件线索"}：${esc(e.name)}</b><br>${G.evDescHtml(st.id, e)}</div><p class="small">已存进右上角「证物册」</p>`; }
  M.innerHTML = `<div class="watch">${line}</div>`;
}

function patch(st) {
  if (st && st.t === "testimony") {
    if (S.sub.phase === "intro") return renderTestimony(st, $("main"));
    const lk = $("lockTip"); if (lk) lk.innerHTML = lockTip(st);
    const pb = $("presentBtn"); if (pb && !(L.cx && L.cx.busy)) pb.dataset.off = canPresent() && L.cx && L.cx.ev ? "0" : "1";
    document.querySelectorAll('[data-k="present"]').forEach((x) => (x.dataset.off = canPresent() ? "0" : "1"));
    coolTick();
  }
  if (st && st.t === "task") {
    const lk = $("lockTip"); if (lk) lk.innerHTML = S.sub.locked ? G.ic("lock") + " 作答已锁定" : "";
    updateTimers(st);
    coolTick();
  }
}

/* ---------- 冷静期倒计时 ---------- */
function coolLeft() { return Math.max(0, Math.ceil((coolUntil - Date.now()) / 1000)); }
function coolTick() {
  const left = coolLeft();
  document.querySelectorAll("[data-cool]").forEach((b) => {
    b.disabled = left > 0 || b.dataset.off === "1";
    if (b.dataset.cool !== "lbl") return;
    if (!b.dataset.label) b.dataset.label = b.innerHTML;
    const html = left > 0 ? `${G.ic("hourglass")} 冷静 ${left} 秒` : b.dataset.label;
    if (b.innerHTML !== html) b.innerHTML = html;
  });
  const ct = $("coolTip"); if (ct) ct.innerHTML = left > 0 ? `${G.ic("hourglass")} 冷静 ${left} 秒……` : "";
}
setInterval(coolTick, 300);

/* ---------- 通用质证核心 ---------- */
const isCrossReveal = (st) => !S.free && st && st.t === "testimony" && !st.tutorial && (!S.settings || S.settings.crossMode !== "instant");
const canPresent = (st) => {
  const cur = st || (S && SCRIPT && SCRIPT.steps[S.pos]);
  if (!(S.sub.phase === "cross" && S.sub.open && !S.sub.locked)) return false;
  if (isCrossReveal(cur)) return true;
  return !(S.myAns && S.myAns.ok === 1) && S.me.hp > 0;
};
const lockTip = (st) => {
  if (isCrossReveal(st)) {
    if (S.sub.locked) return G.ic("lock") + " 已锁定，等待大屏揭晓";
    if (S.myAns && S.myAns.a) return G.ic("check") + ` 已锁定推理：证言 ${S.myAns.a.line} ＋ ${S.myAns.a.ev}（公布前可随时修改）`;
    return "翻证言 → 先追问可疑句 → 点【出示证物】锁定你的推理";
  }
  return S.myAns && S.myAns.ok === 1 ? G.ic("check") + (S.free ? " 找到矛盾了！点【下一步】继续" : " 你已经找到矛盾了！稍后大屏揭晓答案") : S.sub.locked ? G.ic("lock") + " 出示已锁定" : S.sub.phase !== "cross" ? "先听证人作证……"
    : !S.sub.open ? "等老师开放出示" : S.me.hp <= 0 ? G.ic("hourglass") + " 红心扣光了，冷静 5 秒后自动回血 1 颗" : coolLeft() > 0 ? "冷静一下，翻翻右上角的证物册再出手" : st.tutorial ? "" : "翻证言、追问，找到矛盾就出示！";
};
function closeEvPresent() { const ep = $("evPresent"); if (ep) { ep.classList.add("hide"); ep.innerHTML = ""; } }

let cxDemoTimer = 0;
function showCrossDemo() {
  if (sessionStorage.getItem("ipc_cx_demo") || $("cxDemo")) return;
  sessionStorage.setItem("ipc_cx_demo", "1");
  const d = document.createElement("div"); d.id = "cxDemo";
  d.innerHTML = `<div class="cxd-card"><div class="cxd-hd"><b>${G.ic("scale")} 正式质证 · 10 秒操作演示</b><button type="button" id="cxdSkip">跳过演示</button></div>
    <div class="cxd-body" id="cxdBody" data-s="1">
      <div class="cxd-s" data-i="1"><span>①</span><div><b>翻证言 ◀ ▶</b><p>逐句读完证人的每句话，找出感觉不对劲的那一句。</p></div></div>
      <div class="cxd-s" data-i="2"><span>②</span><div><b>先点【追问】</b><p>对可疑的句子先追问，听清证人补充的细节，才能解锁出示！</p></div></div>
      <div class="cxd-s" data-i="3"><span>③</span><div><b>点【出示】选证物＋附理由</b><p>选出能反驳这句的知识法宝，再选一句理由锁定你的推理（公布前随时能改）。</p></div></div>
    </div>
    <div class="cxd-bar"><i id="cxdFill"></i></div><div class="cxd-tm" id="cxdTm">10 秒后自动开始……</div></div>`;
  document.body.appendChild(d);
  let sec = 10;
  const close = () => { clearInterval(cxDemoTimer); d.remove(); };
  $("cxdSkip").onclick = close; d.onclick = (e) => { if (e.target === d) close(); };
  const tick = () => {
    const step = sec > 7 ? 1 : sec > 4 ? 2 : 3;
    const b = $("cxdBody"), f = $("cxdFill"), tm = $("cxdTm");
    if (b) b.dataset.s = String(step);
    if (f) f.style.width = ((10 - sec) / 10) * 100 + "%";
    if (tm) tm.textContent = sec + " 秒后自动开始……";
    if (sec <= 0) return close();
    sec--;
  };
  tick(); cxDemoTimer = setInterval(tick, 1000);
}

function renderTestimony(st, M) {
  const sub = S.sub;
  if (sub.phase === "intro") {
    closeEvPresent();
    M.innerHTML = `<div class="h">▍证言：${esc(st.title)}</div>` + st.lines.slice(0, sub.line + 1).map((l, i) => `<div class="tes"><span class="no">${i + 1}</span><p>${G.rich(l.text)}</p></div>`).join("") + `<p class="small" style="text-align:center">${G.ic("ear")} 证人正在作证，认真听……</p>`;
    return;
  }
  if (sub.revealed) {
    closeEvPresent();
    const fb = $("fb"); if (fb) { fb.classList.add("hide"); clearTimeout(fb._t); }
    const mine = S.myAns;
    let resTxt = "你这次没有锁定推理。";
    if (mine) {
      if (mine.tier === "perfect") resTxt = `<b>完美推理！</b>证言、证物和理由全对！<b class="y">+${mine.gain || 25} 分</b>`;
      else if (mine.tier === "partial") resTxt = `<b>找到矛盾！</b>证言和证物对了（理由可以再核对一下），<b class="y">+${mine.gain || 15} 分</b>`;
      else if (mine.ok === 1) resTxt = `你答对了！${mine.gain ? `<b class="y">+${mine.gain} 分</b>` : ""}`;
      else resTxt = `你选了证言 ${mine.a.line} ＋ ${mine.a.ev}。没关系，听听大家的分析，下一场加油！`;
    }
    const rightReason = st.reasons && st.reasons[0] ? `<div class="qexpS"><b>核心理由：</b>${esc(st.reasons[0])}</div>` : "";
    M.innerHTML = `<div class="h">▍证言：${esc(st.title)}</div>` +
      `<div class="msg ${mine && mine.ok === 1 ? "ok" : "think"}">正确答案：证言 <b>${st.answer}</b> ＋ <b>${st.evs.map((id) => esc(EV(id).name)).join(" 或 ")}</b><br>${resTxt}${rightReason}</div>` +
      (S.free ? `<div class="bar"><button class="btn" onclick="freeAct('next')">下一步 ▶</button></div>` : "") +
      st.lines.map((l, i) => `<div class="tes ${i + 1 === st.answer ? "ok" : ""}"><span class="no">${i + 1}</span><p>${G.rich(l.text)}</p></div>`).join("");
    return;
  }
  renderCross(st, M);
}

const crossStage = () => { try { const c = $("stageFrame").contentWindow.Cross; return c && c.on ? c : null; } catch (e) { return null; } };
const CX = (fn, ...a) => { const c = crossStage(); if (c) c[fn](...a); };
function cxInit() { if (!L.cx) L.cx = { idx: 0, mode: "line", seen: new Set([0]), pressed: new Set(), pq: [], pi: 0, ev: "", busy: false }; }

window.CrossUI = {
  ready() {
    const st = SCRIPT && S && SCRIPT.steps[S.pos]; if (!st || st.t !== "testimony") return;
    cxInit(); L.cx.mode = "line"; L.cx.busy = false; CX("line", L.cx.idx); renderCross(st, $("main"));
    if (S.myAns && S.myAns.ok === 1) CX("win", L.win || { tries: S.myAns.tries, kill: !st.tutorial && S.myAns.tries === 1, tutorial: st.tutorial });
  },
  cmd(k) { const st = SCRIPT.steps[S.pos]; if (!st || st.t !== "testimony" || S.sub.revealed || S.sub.phase !== "cross") return; cxInit(); cxCmd(st, k); },
};

function cxGo(st, i) { const c = L.cx; c.idx = (i + st.lines.length) % st.lines.length; c.seen.add(c.idx); c.mode = "line"; CX("line", c.idx); renderCross(st, $("main")); }
function cxCmd(st, k) {
  const c = L.cx; if (c.busy) return;
  if (k === "prev" && c.mode === "line") return cxGo(st, c.idx - 1);
  if (k === "next" && c.mode === "line") return cxGo(st, c.idx + 1);
  if (k === "press" && c.mode === "line") {
    const l = st.lines[c.idx]; c.pq = l.press.length ? l.press : [{ t: "say", who: st.who, face: st.face, text: "……我说的就是这样。" }];
    c.pi = 0; c.mode = "press"; c.pressed.add(c.idx); c.busy = true; renderCross(st, $("main"));
    G.post("api/press", { pid: PID, key: stepKey(st), line: c.idx + 1 }).catch(() => {});
    const go = () => { c.busy = false; cxShowPress(st); };
    crossStage() ? CX("holdit", go) : go();
    return;
  }
  if (k === "adv" && c.mode === "press") { c.pi++; if (c.pi >= c.pq.length) return cxGo(st, c.idx); return cxShowPress(st); }
  if (k === "topresent" && c.mode === "press") { c.mode = "line"; return cxCmd(st, "present"); }
  if (k === "adv" && c.mode === "hint") return cxGo(st, c.idx);
  if (k === "present" && c.mode === "line") {
    if (!canPresent(st)) return toast(G.plain(lockTip(st).replace(/<[^>]+>/g, "")) || "现在不能出示");
    if (!st.tutorial && !c.pressed.has(c.idx)) return feedback(false, "先追问这一句！", `还没听证人怎么解释第 <b class="y">${c.idx + 1}</b> 句呢。<br>先点蓝色的<b class="b">【追问】</b>，听听证人怎么说！`, true);
    if (needConvLock(st)) { $("convBtn").classList.add("glow"); return feedback(false, "先查一查 " + st.needconv + "！", `请先点右上角<b class="y">【进制转换器】</b>输入 <b class="mono y">${st.needconv}</b>，<br>对照分类表判断类别，再回来出示！`, true); }
    c.mode = "present"; c.ev = ""; c.cls = ""; c.reason = 0; renderCross(st, $("main")); return;
  }
  if (k === "back") { closeEvPresent(); return cxGo(st, c.idx); }
  if (k === "giveup" && S.free) return freeAct("reveal");
  if (k === "hint" && st.hint && c.mode === "line") { const h = st.hint; c.mode = "hint"; CX("react", { kind: "hint", who: h.who, face: h.face, text: h.text }); renderCross(st, $("main")); }
}
function cxShowPress(st) {
  const c = L.cx, p = c.pq[c.pi];
  if (p.t === "evidence" && !owned().includes(p.id)) { GOT.add(p.id); bookSig = ""; bookRefresh(st); }
  CX("say", p); renderCross(st, $("main"));
}
function renderEvPresentOverlay(st, c, l) {
  const ep = $("evPresent"); if (!ep) return;
  const own = owned(), rawDict = own.filter((id) => G.isDict(EV(id))), rawClue = own.filter((id) => !G.isDict(EV(id)));
  const dict = G.shuffleOrder(rawDict.length, (PID || "") + ":" + stepKey(st) + ":dict").map((i) => rawDict[i]);
  const clue = G.shuffleOrder(rawClue.length, (PID || "") + ":" + stepKey(st) + ":clue").map((i) => rawClue[i]);
  const revMode = isCrossReveal(st);
  const card = (id) => {
    const e = EV(id);
    return `<button type="button" class="ep-card ${c.ev === id ? "sel" : ""}" data-e="${id}"><div class="ep-ic">${G.ic(e.icon)}</div><div class="ep-tx"><b>${id} ${esc(e.name)}</b><small>${esc(G.plain(e.desc).slice(0, 42))}${G.plain(e.desc).length > 42 ? "…" : ""}</small></div></button>`;
  };
  let confirmBar = `<div class="ep-wait">第 1 步：点选一件能反驳「证言 ${c.idx + 1}」的证物</div>`;
  if (c.ev) {
    const e = EV(c.ev);
    const clsHtml = st.needconv ? `<div class="ep-sub"><div class="ep-st">根据进制转换结果，${st.needconv} 属于哪类地址？</div><div class="ep-cls">${["A", "B", "C"].map((x) => `<button type="button" class="opt sm ${c.cls === x ? "sel" : ""}" data-cxcls="${x}">${x} 类</button>`).join("")}</div></div>` : "";
    const hasReasons = revMode && st.reasons && st.reasons.length > 0;
    const rOrder = hasReasons ? G.shuffleOrder(st.reasons.length, (PID || "") + ":" + stepKey(st) + ":rsn") : [];
    const rsnHtml = hasReasons ? `<div class="ep-sub"><div class="ep-st">附一句理由（选对才算「完美推理」）：</div><div class="ep-rsns">${rOrder.map((oi) => `<button type="button" class="opt sm ${c.reason === oi + 1 ? "sel" : ""}" data-rsn="${oi + 1}">${esc(st.reasons[oi])}</button>`).join("")}</div></div>` : "";
    const ready = canPresent(st) && c.ev && (!st.needconv || c.cls) && (!hasReasons || c.reason > 0);
    confirmBar = `<div class="ep-confirm"><div class="ep-ct">${G.ic(e.icon)} 对第 <b>${c.idx + 1}</b> 句出示 <b>${c.ev} ${esc(e.name)}</b>？</div><div class="ep-cd">${G.evDescHtml(c.ev, e)}</div>${clsHtml}${rsnHtml}
      <div class="ep-acts"><button type="button" class="btn ghost sm" data-ep="back">返回证言</button><button type="button" class="btn red sm" id="presentBtn" data-cool="lbl" data-off="${ready ? 0 : 1}">${revMode ? "确认锁定推理" : "确认出示！"}</button></div></div>`;
  }
  ep.innerHTML = `<div class="ep-head"><div><b>${G.ic("files")} 铺开证物册 · 两步出示</b><span>针对证言 ${c.idx + 1}：${esc(G.plain(l.text).slice(0, 38))}${G.plain(l.text).length > 38 ? "…" : ""}</span></div><button type="button" class="ep-x" data-ep="back">${G.ic("x")} 返回</button></div>
    <div class="ep-scroll"><div class="ep-sec">${G.ic("bulb")} 知识法宝</div><div class="ep-grid">${dict.map(card).join("")}</div>${clue.length ? `<div class="ep-sec">${G.ic("clipboard")} 案件线索</div><div class="ep-grid">${clue.map(card).join("")}</div>` : ""}</div>${confirmBar}`;
  ep.classList.remove("hide");
  ep.querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => { c.ev = b.dataset.e; renderCross(st, $("main")); }));
  ep.querySelectorAll("[data-cxcls]").forEach((b) => (b.onclick = () => { c.cls = b.dataset.cxcls; renderCross(st, $("main")); }));
  ep.querySelectorAll("[data-rsn]").forEach((b) => (b.onclick = () => { c.reason = +b.dataset.rsn; renderCross(st, $("main")); }));
  ep.querySelectorAll('[data-ep="back"]').forEach((b) => (b.onclick = () => cxCmd(st, "back")));
  const pb = $("presentBtn"); if (pb) pb.onclick = () => cxPresent(st);
}
function renderCross(st, M) {
  cxInit();
  if (!st.tutorial && !S.sub.revealed) showCrossDemo();
  const c = L.cx, n = st.lines.length, l = st.lines[c.idx], revMode = isCrossReveal(st);
  const won = !revMode && S.myAns && S.myAns.ok === 1;
  const lockedAns = revMode && S.myAns && S.myAns.a ? S.myAns.a : null;
  const pressedThis = c.pressed.has(c.idx);
  const gstep = c.mode === "present" ? 3 : pressedThis ? 3 : (c.seen.size >= n || c.pressed.size > 0) ? 2 : 1;
  const guide = `<div class="guide3"><span class="${gstep === 1 ? "on" : "ok"}">① 翻证言 ◀ ▶</span><i>→</i><span class="${gstep === 2 ? "on" : gstep > 2 ? "ok" : ""}">② 可疑就【追问】</span><i>→</i><span class="${gstep === 3 ? "on" : ""}">③ 找到矛盾就【出示】</span></div>` +
    (gstep === 3 && c.mode === "line" && pressedThis && !won ? `<p class="gtip3">${G.ic("bulb")} 觉得这句和你的知识法宝对不上？点【出示证物】，选一件能反驳它的证物。</p>`
      : gstep === 2 && c.mode === "line" && !pressedThis ? `<p class="gtip3">${G.ic("ear")} 先点【追问】听听证人怎么解释这句，再决定要不要出示。</p>` : "");
  let body = "";
  if (c.mode === "present") {
    renderEvPresentOverlay(st, c, l);
    body = `<div class="cx-tes sm"><span class="no">针对 · 证言 ${c.idx + 1}</span><p>${G.rich(l.text)}</p></div><div class="msg think">${G.ic("files")} 请在左侧铺开的<b>大证物册</b>里：① 选证物 → ② ${revMode ? "选理由并锁定推理" : "点确认出示"}</div><div class="bar"><button class="btn ghost" data-k="back">返回证言</button></div>`;
  } else {
    closeEvPresent();
    if (c.mode === "press") {
      const p = c.pq[c.pi];
      body = `<div class="cx-press">${G.ic("ear")} 追问 · 证言 ${c.idx + 1}</div>` + (c.busy ? `<div class="cx-say"><span class="np">江明辨</span>等一下！</div>` : p.t === "evidence"
        ? `<div class="evd"><b>${G.ic(EV(p.id).icon)} 获得案件线索：${esc(EV(p.id).name)}</b><br>${G.rich(EV(p.id).desc)}<br><span class="small">已存进证物册</span></div>`
        : `<div class="cx-say"><span class="np">${(G.CHARS[p.who] || {}).name || p.who}</span>${G.rich(p.text)}</div>`) +
        `<div class="bar press-bar">${c.pi < c.pq.length - 1 ? `<button class="btn" data-k="adv" ${c.busy ? "disabled" : ""}>继续 ▶</button>` : `<button class="btn red" data-k="topresent" ${c.busy ? "disabled" : ""}>去出示证物</button><button class="btn ghost sm" data-k="adv" ${c.busy ? "disabled" : ""}>回到证言</button>`}</div>`;
    } else if (c.mode === "hint") {
      const h = st.hint;
      body = `<div class="cx-say"><span class="np">${(G.CHARS[h.who] || {}).name || h.who}</span>${G.rich(h.text)}</div><div class="bar"><button class="btn" data-k="adv">回到证言</button></div>`;
    } else {
      const convGate = st.needconv && !won ? (needConvLock(st) ? `<div class="cx-conv-tip"><span>${G.ic("calc")} 先用<b>进制转换器</b>输入 <b class="mono y">${st.needconv}</b>，对照分类表判断类别</span><button type="button" class="btn sm blue" id="openConvBtn">打开进制转换器</button></div>` : `<div class="cx-conv-tip ok">${G.ic("check")} 已用转换器查出 <b class="mono">${st.needconv} = ${G.bin8(+st.needconv)}</b>！可以去出示反驳了</div>`) : "";
      const lockedCard = lockedAns ? `<div class="cx-locked">${G.ic("check")} 已锁定：<b>证言 ${lockedAns.line} ＋ ${lockedAns.ev}</b><small>老师公布答案前，随时可以重新出示修改</small></div>` : "";
      const stLabel = (i) => (lockedAns && lockedAns.line === i + 1 ? `<em class="st-l">已选</em>` : c.pressed.has(i) ? `<em class="st-p">已追问</em>` : c.seen.has(i) ? `<em class="st-s">已读</em>` : `<em class="st-u">未读</em>`);
      const needPress = !st.tutorial && !pressedThis;
      body = convGate + lockedCard + `<div class="cx-tes"><span class="no">证言 ${c.idx + 1} / ${n}</span><p>${G.rich(l.text)}</p></div>
        <div class="cx-list">${st.lines.map((_, i) => `<button type="button" data-i="${i}" class="cx-li ${i === c.idx ? "on" : ""} ${c.seen.has(i) ? "seen" : ""}"><b>${i + 1}</b>${stLabel(i)}</button>`).join("")}</div>
        <div class="cx-row"><button class="btn ghost" data-k="prev">◀</button><button class="btn blue ${gstep === 2 && !pressedThis ? "pulse" : ""}" data-k="press">追问</button><button class="btn ghost" data-k="next">▶</button></div>
        <div class="bar"><button class="btn red ${gstep === 3 && pressedThis && !lockedAns ? "pulse" : ""}" data-k="present" data-cool="1" data-off="${canPresent(st) ? 0 : 1}">${needPress ? "出示证物（先追问这句）" : lockedAns ? "修改锁定推理" : "出示证物"}</button></div>
        <p class="cx-help">${st.hint ? `<span data-k="hint">${G.ic("bulb")} 没头绪？听听提示</span>` : ""}${S.free ? `<span data-k="giveup">${G.ic("unlock")} 想不出来，看答案</span>` : ""}</p>`;
    }
  }
  M.innerHTML = actHead(st) + guide + `<div class="h">▍证言：${esc(st.title)}</div>` + body + `<p class="small" id="lockTip" style="text-align:center">${lockTip(st)}</p>`;
  M.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => cxCmd(st, b.dataset.k)));
  M.querySelectorAll(".cx-li").forEach((d) => (d.onclick = () => { if (L.cx.mode === "line") cxGo(st, +d.dataset.i); }));
  if ($("openConvBtn")) $("openConvBtn").onclick = () => convOpen(true);
  coolTick();
}
async function cxPresent(st) {
  const c = L.cx; if (!c.ev) return toast("先选一件证物！");
  const revMode = isCrossReveal(st), hasReasons = revMode && st.reasons && st.reasons.length > 0;
  if (st.needconv && !c.cls) return toast("先选出 " + st.needconv + " 属于哪类地址！");
  if (hasReasons && !c.reason) return toast("先选一句推理理由！");
  if (c.busy) return;
  c.busy = true; const b = $("presentBtn"); if (b) { b.dataset.off = "1"; coolTick(); }
  const line = c.idx + 1, ev = c.ev, payload = { line, ev };
  if (st.needconv) payload.cls = c.cls;
  if (hasReasons) payload.reason = c.reason;
  closeEvPresent();
  if (revMode) {
    const r = await G.post("api/answer", { pid: PID, key: stepKey(st), a: payload });
    c.busy = false; c.mode = "line";
    if (r.err) { renderCross(st, $("main")); return toast(r.err); }
    S.myAns = { a: payload, ok: null, reasonOk: null, tries: 1 };
    renderCross(st, $("main"));
    return feedback(true, "推理已锁定！", `已锁定：证言 <b class="y">${line}</b> ＋ <b class="y">${ev}</b><br><span style="font-size:16px">老师公布答案前，随时可以重新修改</span>`, true);
  }
  const shown = new Promise((res) => (crossStage() ? CX("objection", res) : res()));
  const r = await G.post("api/answer", { pid: PID, key: stepKey(st), a: payload });
  await shown; c.busy = false;
  if (r.coolLeft) coolUntil = Date.now() + r.coolLeft;
  const R = ScriptParser.REACT;
  c.mode = "line"; renderCross(st, $("main"));
  if (r.err) { CX("line", c.idx); return toast(r.err); }
  if (r.soft) { CX("react", Object.assign({ kind: "soft" }, r.soft)); return feedback(false, "嗯……", `<b>${(G.CHARS[r.soft.who] || {}).name || ""}</b>：“${G.rich(r.soft.text)}”<br><span class="small" style="color:#9fd">不扣心、不冷静，换一句再试试！</span>`, true); }
  if (r.ok === 1) {
    if (R.ok) CX("react", Object.assign({ kind: "ok" }, R.ok));
    L.win = { order: r.order, tries: r.tries, gain: r.gain, kill: !st.tutorial && r.tries === 1, tutorial: st.tutorial };
    setTimeout(() => { if (S.pos === st.i && !S.sub.revealed) CX("win", L.win); }, 2600);
    if (st.tutorial) return feedback(true, "异议成功！", `热身通过！+${r.gain} 分<br><span style="font-size:16px">正式庭审里，仔细推理得分最高哦</span>`);
    return feedback(true, r.tries === 1 ? "一击必杀！" : "命中！", `${r.tries === 1 ? G.ic("bolt") + " 一次就命中关键矛盾！<br>" : r.tries === 2 ? "第二次命中，得分减半<br>" : r.tries > 2 ? "多次才命中，得基础分<br>" : ""}+${r.gain} 侦探积分<br><span style="font-size:16px">稍后大屏将揭晓答案！</span>`);
  }
  if (st.tutorial) { if (R.badTut) CX("react", Object.assign({ kind: "bad" }, R.badTut)); return feedback(false, "不对哦～", "热身关不扣心，再想想：<br>哪一句和<b class='y'>知识法宝</b>对不上？", true); }
  if (r.revive) { if (R.revive) CX("react", Object.assign({ kind: "bad" }, R.revive)); return feedback(false, "红心扣光了！", `<span class="y">冷静 5 秒后自动回血 1 颗</span>，继续作答（本轮只得基础分）`); }
  if (R.bad) CX("react", Object.assign({ kind: "bad" }, R.bad));
  feedback(false, "……", `这个证物和这句证言对不上。<b class='y'>先冷静 5 秒，再追问看看！</b><br><span class="r">红心 -1</span>　剩余 ${G.ic("heart").repeat(Math.max(0, r.hp))}`);
}

addEventListener("keydown", (e) => {
  if (/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName)) return;
  const st = S && SCRIPT && SCRIPT.steps[S.pos], inCross = st && st.t === "testimony" && S.sub.phase === "cross" && !S.sub.revealed;
  if (S && S.free && !inCross) { const f = { ArrowRight: "next", ArrowDown: "next", " ": "next", PageDown: "next", Enter: "next", ArrowLeft: "prev", ArrowUp: "prev", PageUp: "prev" }[e.key]; if (f) { e.preventDefault(); freeAct(f); } return; }
  if (!L.cx) return;
  const k = { ArrowLeft: "prev", ArrowRight: "next", Enter: "adv", " ": "adv" }[e.key]; if (k) { e.preventDefault(); window.CrossUI.cmd(k); }
});
function closeModal() { $("modal").classList.add("hide"); $("modal").classList.remove("center"); }
$("modal").onclick = (e) => e.target.id === "modal" && closeModal();

/* ---------- 通用任务分发（内置 quiz + 委托 CourtReg.studentTasks） ---------- */
async function submit(st, a) {
  const r = await G.post("api/answer", { pid: PID, key: stepKey(st), a });
  if (r.coolLeft) coolUntil = Date.now() + r.coolLeft;
  if (r.err) { toast(r.err); return null; }
  return r;
}
const head = (st, t) => actHead(st) + `<div class="h">▍${t}</div>`;
const done = (ok, html) => `<div class="msg ${ok ? "ok" : "bad"}">${html}</div>`;
const lockedNow = () => !S.sub.open || S.sub.locked;
const footTip = () => (S.sub.wait ? `<div class="msg think" id="lockTip">${G.ic("bulb")} 先读题、想一想，<b class="y">等老师开放作答</b>再选</div>` : `<p class="small" id="lockTip" style="text-align:center">${S.sub.locked ? G.ic("lock") + " 作答已锁定" : ""}</p>`);
const finished = () => !!(S.myAns && S.myAns.ok === 1);

function renderQuizTask(st, M) {
  const rev = S.sub.revealed, mine = S.myAns, opts = st.opts.split("|"), L5 = "ABCD";
  const order = G.shuffleOrder(opts.length, (PID || "") + ":" + stepKey(st));
  const dispOf = (orig1) => { const idx = order.indexOf(orig1 - 1); return idx >= 0 ? L5[idx] : L5[orig1 - 1]; };
  const pick = mine ? +mine.a.choice : 0;
  const judged = S.free && mine && mine.ok !== null && mine.ok !== undefined;
  const cls = (orig1) => (rev ? (orig1 === +st.ans ? "ok" : orig1 === pick ? "no" : "") : orig1 === pick ? (judged ? (mine.ok ? "ok" : "no") : "sel") : "");
  const tag = (orig1) => (orig1 !== pick ? "" : rev || judged ? `<span class="opt-tag">${(rev ? orig1 === +st.ans : mine.ok) ? G.ic("check") + " 正确" : G.ic("x") + " 不对"}</span>` : `<span class="opt-tag sel">${G.ic("pen")} 已选</span>`);
  let msg = "";
  if (rev) msg = done(pick === +st.ans, (pick ? (pick === +st.ans ? `${G.ic("check")} 答对了！${mine && mine.gain ? " +" + mine.gain + " 分" : ""}` : `${G.ic("x")} 你选了 ${dispOf(pick)}，正确答案是 <b class="y">${dispOf(+st.ans)}（${esc(opts[+st.ans - 1])}）</b>`) : `你没有作答。正确答案是 <b class="y">${dispOf(+st.ans)}（${esc(opts[+st.ans - 1])}）</b>`) + (st.exp ? `<div class="qexpS">${G.rich(st.exp)}</div>` : ""));
  else if (judged) msg = done(mine.ok === 1, mine.ok === 1 ? G.ic("check") + " 答对了！" + (st.exp ? `<div class="qexpS">${G.rich(st.exp)}</div>` : "") : "这个不对，再想想，可以重新选");
  else if (!S.sub.wait) msg = `<div class="msg think">${pick ? `已选 <b class="y">${dispOf(pick)}</b>。老师公布答案前，你还可以改` : "选一个你认为对的答案。老师公布答案前可以改"}</div>`;
  const figFn = st.fig && window.CourtQuizFigs && window.CourtQuizFigs[st.fig];
  M.innerHTML = head(st, "快问快答") + (figFn ? `<div class="card qcard">${G.rich(st.q)}</div>` + figFn() : `<div class="card" style="font-size:24px;font-weight:900">${G.rich(st.q)}</div>`) +
    order.map((origIdx, dispIdx) => `<button class="opt ${cls(origIdx + 1)}" data-i="${origIdx + 1}">${L5[dispIdx]}. ${esc(opts[origIdx])}${tag(origIdx + 1)}</button>`).join("") +
    (st.dict && !rev ? dictBtn(st.dict) : "") + msg + (S.sub.wait ? footTip() : "");
  M.querySelectorAll(".opt").forEach((b) => (b.onclick = async () => {
    if (rev) return; if (S.free && finished()) return;
    if (lockedNow()) return toast(S.sub.wait ? "先想一想，等老师开放作答" : "作答已锁定");
    const c = +b.dataset.i; if (c === pick && !S.free) return;
    const r = await submit(st, { choice: c }); if (!r) return;
    S.myAns = { a: { choice: c }, ok: r.saved ? null : r.ok, tries: r.tries };
    renderQuizTask(st, M);
    if (r.saved) toast(`已选 ${dispOf(c)}，公布前可以改`);
    else r.ok === 1 ? feedback(true, "正确！", "+" + r.gain + " 分") : feedback(false, "不对哦", "查查证物册再选！", true);
  }));
}

function renderTask(st, M) {
  if (st.type === "quiz") return renderQuizTask(st, M);
  const fn = CourtReg.studentTasks.get(st.type);
  if (fn) {
    fn(st, M, {
      S, L, PID, MYIP, head, done, footTip, dictBtn, finished, lockedNow, submit, toast, popup, feedback, updateTimers,
      rerenderTask: (step) => renderTask(step, M),
    });
  }
}

function updateTimers(st) {
  if (!st) return;
  if (st.type === "ipv6") {
    const el = $("v6t"); if (!el) return;
    const left = S.sub.wait ? +st.time || 60 : Math.max(0, Math.ceil(((S.sub.startAt || G.now()) + (+st.time || 60) * 1000 - G.now()) / 1000));
    el.innerHTML = S.sub.revealed ? "" : G.ic("timer") + " " + left;
  }
  if (st.type === "mask") {
    const el = document.querySelector(".mk-cnt");
    if (!el || el.textContent.includes("全部保护")) return;
    const sec = +st.time || 15;
    if (S.sub.wait) { el.textContent = "准备 · " + sec + "s"; return; }
    const left = Math.max(0, Math.ceil(((S.sub.startAt || G.now()) + sec * 1000 - G.now()) / 1000));
    el.textContent = left ? left + "s" : "时间到";
  }
}
setInterval(() => { if (!S || !SCRIPT) return; const st = SCRIPT.steps[S.pos]; if (st && st.t === "task") updateTimers(st); }, 1000);

/* ---------- 反馈 ---------- */
function feedback(win, title, html, soft) {
  const f = $("fb"); f.className = win ? "win" : "lose";
  f.innerHTML = `<div class="t">${title}</div><div class="d">${html}</div><span class="x">${G.ic("x")}</span>`;
  f.onclick = () => f.classList.add("hide");
  if (navigator.vibrate) navigator.vibrate(win ? [60, 40, 120] : soft ? 60 : [200]);
  clearTimeout(f._t); f._t = setTimeout(() => f.classList.add("hide"), win ? 3500 : 3200);
}
function popup(title, html) { feedback(false, title, html, true); }
function toast(t) { const f = $("fb"); f.className = "lose"; f.innerHTML = `<div class="d" style="font-size:22px">${t}</div>`; f.onclick = () => f.classList.add("hide"); clearTimeout(f._t); f._t = setTimeout(() => f.classList.add("hide"), 1600); }

/* ---------- 自由游玩 ---------- */
async function freeAct(action, pos) {
  if (!S || !S.free) return;
  const st = SCRIPT.steps[S.pos];
  if (action === "next" && st && st.t === "testimony" && S.sub.phase === "cross" && !S.sub.revealed) return toast("先找出证言里的矛盾，或者点“想不出来，看答案”");
  const r = await G.post("api/free", { pid: PID, action, pos });
  if (r && r.err) toast(r.err);
  try { $("stageFrame").contentWindow.kick(); } catch (e) {}
}
window.freeAct = freeAct;
function freeToc() {
  const items = SCRIPT.steps.map((s, i) => [s, i]).filter(([s]) => s.t === "chapter");
  $("mbox").innerHTML = `<h2 style="margin-bottom:10px">${G.ic("list")} 自由游玩 · 选章节</h2>` + items.map(([s, i]) => `<button class="opt" data-goto="${i}">${esc(G.plain(s.text))}</button>`).join("") +
    `<button class="btn red sm" id="frRestart" style="margin-top:14px">从头再玩一遍（本次积分清零）</button><button class="btn sm" style="margin-top:10px" onclick="closeModal()">关闭</button>`;
  $("modal").classList.remove("hide");
  $("mbox").querySelectorAll("[data-goto]").forEach((b) => (b.onclick = () => { freeAct("goto", +b.dataset.goto); closeModal(); }));
  $("frRestart").onclick = () => { freeAct("restart"); closeModal(); };
}
$("freeCtl").onclick = (e) => { const b = e.target.closest("[data-f]"); if (!b) return; b.dataset.f === "toc" ? freeToc() : freeAct(b.dataset.f); };
window.FreeUI = {
  stageClick() {
    if (!S) return;
    const st = SCRIPT.steps[S.pos];
    if (S.free && !(st && st.t === "task" && !S.sub.revealed && !finished())) return freeAct("next");
    if (st && ACTIVE.includes(st.t)) { const M = $("main"); M.classList.remove("nudge"); void M.offsetWidth; M.classList.add("nudge"); }
  },
};
window.TaskUI = { choose(i) { const b = document.querySelector(`#main .opt[data-i="${i}"], #main .v6o[data-i="${i}"]`); if (b) b.click(); } };

/* ---------- 可挂载顶栏道具：进制转换器 ---------- */
let convMounted = false, convApi = null;
function onConvChange(v, typed) {
  if (!typed) return;
  const firstHit = !CONV_SEEN.has(v);
  CONV_SEEN.add(v);
  const st = S && SCRIPT && SCRIPT.steps[S.pos];
  if (firstHit && st && st.t === "testimony" && st.needconv && +st.needconv === v) {
    $("convBtn").classList.remove("glow");
    toast(`已查出 ${v} = ${G.bin8(v)}！对照分类表判断类别，回去出示吧`);
    if (S.sub.phase === "cross" && !S.sub.revealed) renderCross(st, $("main"));
  }
}
function convOpen(on) {
  $("convBox").classList.toggle("open", on);
  if (on && !convMounted) {
    convMounted = true;
    const w = CourtReg.widgets.get("conv");
    if (w) convApi = w.mount($("convIn"), { onValue: onConvChange });
  }
  if (on) { bookOpen(false); $("convBtn").classList.remove("glow"); setTimeout(() => convApi && convApi.focus && convApi.focus(), 60); }
}
$("convBtn").onclick = () => convOpen(!$("convBox").classList.contains("open"));
$("convX").onclick = () => convOpen(false);
