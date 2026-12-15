/* ===================== 通用学生端 · 课前待机大厅（插件驱动 · 无隐式全局依赖） ===================== */
window.Lobby = (() => {
  let ctx = null, on = false, sig = "", view = "home", ipVal = "", qa = ["", "", ""], dmWait = 0, cvVal = 0, wasOk = null, pvLang = "zh";
  const mt = { order: [], left: -1, done: [], bad: -1 };
  const ty = { i: 0, t0: 0, ms: 0, msg: "", val: "", best: 0 };
  const $ = (id) => document.getElementById(id);

  function init(c) {
    ctx = c;
    ty.best = +localStorage.getItem(G.lsKey("type_best")) || 0;
  }

  const pack = () => (window.CourtReg && CourtReg.lobbyPacks.get(G.EP.epId)) || { storyHtml: "", hasTerm: false, hasConv: false };
  const state = () => (ctx && ctx.getState()) || {};
  const pid = () => (ctx && ctx.getPid()) || "";
  const pre = () => { const s = state(); return (s.me && s.me.pre) || { ok: false, base: false, clues: [] }; };
  const dms = () => { const s = state(); return (s.lobby && s.lobby.dm) || []; };
  const dmUnlocked = (p) => !!(p.ok || (G.EP.meta && G.EP.meta.lobbyDmUnlocked));
  const chip = (done, todo) => (done ? `<span class="lb-chip ok">${G.ic("check")} 已完成</span>` : `<span class="lb-chip todo">${todo || "待完成"}</span>`);

  const STEPS = [
    ["按住 Win，轻点 R", `<div class="kb"><div class="kr"><i>Q</i><i>W</i><i>E</i><i class="hk r">R</i><i>T</i></div><div class="kr"><i>A</i><i>S</i><i>D</i><i>F</i><i>G</i></div>
      <div class="kr"><i class="w">Ctrl</i><i class="hk win">${G.winKey()}</i><i class="w">Alt</i><i class="sp"></i></div></div>
      <p>左手<b class="y">按住</b>左下角印着窗户标志的 <b>Win 键</b>不松，右手<b class="y">轻点一下</b> <b>R</b>。</p>`],
    ["输入 cmd，回车", `<div class="win7"><div class="wt">运行</div><p>请输入程序名称，Windows 将为你打开它。</p><div class="wi">打开(O)：<span class="mono typing">cmd</span></div><div class="wb"><span class="hk">确定</span><span>取消</span></div></div>
      <p>在“运行”框里输入 <b class="g mono">cmd</b>，按 <kbd>Enter</kbd>（回车键）。</p>`],
    ["输入 ipconfig，回车", `<div class="cmd mono"><div>Microsoft Windows [版本 10.0]</div><div class="t">C:\\Users\\student&gt; <span class="typing2">ipconfig</span></div></div>
      <p>先按一下 <kbd>Shift</kbd> 切到<b class="y">英文</b>，再输入 <b class="g mono">ipconfig</b>（中间<b class="r">没有空格</b>），按 <kbd>Enter</kbd>。</p>`],
    ["找对本机 IP", `<div class="cmd mono"><div>以太网适配器 以太网:</div>
      <div class="ln good">　IPv4 地址 . . . : <b>10.129.12.xx</b><em>${G.ic("check")} 就是它</em></div>
      <div class="ln bad">　子网掩码 &nbsp;. . . : 255.255.255.0<em>${G.ic("x")}</em></div>
      <div class="ln bad">　默认网关 &nbsp;. . . : 10.129.12.254<em>${G.ic("x")}</em></div>
      <div class="ln bad">以太网适配器 VMware Network...<em>${G.ic("x")} 虚拟网卡不看</em></div></div>
      <p>找“以太网适配器”下面的 <b class="y">IPv4 地址</b>，咱们机房是 <b class="mono">10.129.12.xx</b>。</p>`],
  ];

  function home(p) {
    const pk = pack(), pv = G.EP.meta.cover && G.EP.meta.cover.pv;
    const tasksTotal = (pk.hasTerm ? 1 : 0) + (pk.hasConv ? 1 : 0);
    const n = (pk.hasTerm && p.ok ? 1 : 0) + (pk.hasConv && p.base ? 1 : 0);
    const tile = (k, ic, title, desc, st, extra) => `<button class="lb-tile ${k}" data-v="${k}"><span class="lt-ic">${G.ic(ic)}</span><span class="lt-t">${title}</span><span class="lt-d">${desc}</span>${st}${extra || ""}</button>`;
    const tiles = [];
    if (pk.hasTerm) tiles.push(tile("term", "search", "侦探终端调试", "4 步查出你这台电脑的 IP 地址，核验装备", chip(p.ok), `<span class="lt-r">${G.ic("star")} 奖励：隐藏线索 A ＋ 解锁弹幕</span>`));
    if (pk.hasConv) tiles.push(tile("conv", "calc", "进制转换器", "试用开庭要用的新道具，答对 3 道小题", chip(p.base), `<span class="lt-r">${G.ic("star")} 奖励：隐藏线索 B</span>`));
    if (pk.storyHtml) tiles.push(tile("story", "tv", "剧情提要", "本案背景故事与登场角色预览", `<span class="lb-chip free">随便看看</span>`));
    if (pv && (pv.zh || pv.jp)) tiles.push(tile("pv", "play", "观看本案预告片", "中 / 日双语先导预告，默认静音带字幕", `<span class="lb-chip free">中/日双语</span>`));
    if (pk.matchPairs && pk.matchPairs.length) tiles.push(tile("match", "link", "编号连连看", "生活里的各种“编号”，分别是用来找什么的？", mt.done.length === pk.matchPairs.length ? `<span class="lb-chip ok">${G.ic("check")} 已完成</span>` : `<span class="lb-chip free">加练</span>`));
    if (pk.typeItems && pk.typeItems.length) tiles.push(tile("type", "keyboard", "侦探键盘特训", "用英文快速准确地敲出命令和 IP 地址，开庭时不手忙脚乱", ty.i >= pk.typeItems.length ? `<span class="lb-chip ok">${G.ic("check")} ${(ty.ms / 1000).toFixed(1)} 秒</span>` : `<span class="lb-chip free">加练</span>`));
    const unlocked = dmUnlocked(p);
    tiles.push(tile("dm", "signal", "弹幕发射台", unlocked ? "发弹幕，飞上教室的大屏幕！" : "完成「侦探终端调试」后解锁", unlocked ? `<span class="lb-chip ok">${G.ic("unlock")} 已解锁</span>` : `<span class="lb-chip lock">${G.ic("lock")} 未解锁</span>`));

    const goalHtml = tasksTotal ? `<div class="lb-goal ${n === tasksTotal ? "done" : ""}">${G.ic("star")}<span>${n === tasksTotal ? "课前任务都完成了！隐藏线索已存进右上角「证物册」，开庭时用得上。" : `课前任务：完成标着<b class="r">「待完成」</b>的 ${tasksTotal} 个模块，就能<b class="y">提前拿到绝密隐藏线索</b>！`}</span><b class="lg-n">${n} / ${tasksTotal}</b></div>` : "";
    return `${goalHtml}<div class="lb-tiles">${tiles.join("")}</div><p class="lb-foot">点开一个模块开始。开庭后大屏和你的电脑会同步播剧，看到“<b class="r">侦探行动</b>”横幅再动手。</p>`;
  }

  function verBox(p) {
    return p.ok
      ? `<div class="msg ok lb-okbox">${G.ic("check")} 装备就绪！已锁定本机地址 <b class="mono y">${G.esc(p.ip)}</b>　弹幕已解锁，开课后“查出你的数字身份”可以一键登记。<button class="btn sm" data-v="dm">去发弹幕</button></div>`
      : `<div class="lb-verbox"><b>${G.ic("search")} 第 5 步：把查到的 IPv4 地址填进来核验</b><div class="lb-ver"><input class="big mono" id="lbIp" placeholder="例如 10.129.12.18" inputmode="decimal" value="${G.esc(ipVal)}"><button class="btn green sm" id="lbVer">核验装备</button></div><div id="lbMsg"></div></div>`;
  }
  function term(p) {
    if (state().settings && state().settings.ipSim !== false) {
      return `<div class="lb-simone"><p class="lb-tip">机房的命令提示符被禁用了，我们用一台<b class="y">仿真电脑</b>练习查 IP。点下面的大按钮，会弹出一个大窗口，<b class="y">每次只做一步</b>，跟着窗口上方的提示做就行。</p><div id="lbCmd"></div></div>` + (p.ok ? verBox(p) : "");
    }
    return `<div class="lb-4">${STEPS.map((x, i) => `<div class="lb-s"><div class="ls-h"><span>${i + 1}</span>${x[0]}</div><div class="ls-b">${x[1]}</div></div>`).join("")}</div>` + verBox(p);
  }
  function conv(p) {
    const QS = pack().convQuestions || [];
    return `<div class="lb-cvw"><div class="lb-cvl"><p class="lb-tip">点 <b>+1</b> 看看三种进制怎么“逢几进一”；二进制位格可以直接点，十进制框可以直接打数字。开课后右上角随时能打开它。</p><div id="lbConv"></div></div>
      <div class="lb-cvr"><div class="lb-qs">${QS.map((q, i) => `<div class="lb-q ${qa[i] === q.a ? "ok" : ""}"><p>${i + 1}. ${q.q}</p><div>${q.o.map((o) => `<button class="lb-o ${qa[i] === o ? (o === q.a ? "ok" : "no") : ""}" data-q="${i}" data-o="${G.esc(o)}">${G.esc(o)}</button>`).join("")}</div></div>`).join("")}</div>
      ${p.base ? `<div class="msg ok">${G.ic("check")} 全部答对，道具已上手！隐藏线索 B 已存进证物册。</div>` : `<p class="lb-tip" style="margin-top:10px">不会？用左边的转换器查一查，答错不扣分。</p>`}</div></div>`;
  }
  function dm(p) {
    if (!dmUnlocked(p)) return `<div class="lb-dmlock">${G.ic("lock")}<h3>弹幕发射台还没解锁</h3><p>先完成「侦探终端调试」，查出你这台电脑的 IP 地址，就能发弹幕飞上大屏幕！</p><button class="btn" data-v="term">去调试终端</button></div>`;
    const s = state(), paused = s.lobby && s.lobby.paused, recent = dms().slice(-8).reverse();
    return `<div class="lb-dmw"><div><p class="lb-tip">点一条弹幕，它就会从右往左<b class="y">飞过教室大屏幕</b>。每 5 秒可以发一条。</p>
      ${paused ? `<div class="msg bad">${G.ic("lock")} 老师暂停了弹幕，稍等一下</div>` : `<div class="lb-dmbtns">${(ScriptParser.DMS || []).map((t, i) => `<button data-dm="${i}">${G.esc(t)}</button>`).join("")}</div>`}</div>
      <div class="lb-dmlog"><h3>${G.ic("tv")} 大屏上最近的弹幕</h3>${recent.length ? recent.map((x) => `<div><b>${G.esc(x.name)}</b>：${G.esc(x.text)}</div>`).join("") : `<p class="lb-tip">还没有人发弹幕</p>`}</div></div>`;
  }
  function match() {
    const MATCH = pack().matchPairs || [];
    if (!mt.order.length) mt.order = MATCH.map((_, i) => i).sort(() => Math.random() - 0.5);
    const all = mt.done.length === MATCH.length;
    return `<p class="lb-tip">先点左边一个编号，再点右边它<b class="y">用来找什么</b>。全部连对就完成！</p>
      <div class="lb-mt"><div>${MATCH.map((x, i) => `<button class="mt-l ${mt.done.includes(i) ? "ok" : mt.left === i ? "on" : ""} ${!mt.done.includes(i) && mt.left < 0 ? "pulse" : ""}" data-ml="${i}">${x[0]}</button>`).join("")}</div>
        <div>${mt.order.map((i) => `<button class="mt-r ${mt.done.includes(i) ? "ok" : mt.bad === i ? "no" : ""} ${mt.left >= 0 && !mt.done.includes(i) ? "pulse" : ""}" data-mr="${i}">${MATCH[i][1]}</button>`).join("")}</div></div>
      ${all ? `<div class="msg ok">${G.ic("check")} 全部连对！<b class="y">IP 地址</b>就是设备在网络里的“编号”——今天这个案子，就要靠它来破！</div>` : ""}`;
  }
  function typing() {
    const TYPES = pack().typeItems || [];
    if (ty.i >= TYPES.length) return `<div class="msg ok">${G.ic("check")} 特训完成！${TYPES.length} 条全部正确，用时 <b class="y">${(ty.ms / 1000).toFixed(1)}</b> 秒${ty.best ? `（最好成绩 ${(ty.best / 1000).toFixed(1)} 秒）` : ""}</div><button class="btn sm" data-ty="again">再练一次，挑战更快</button>`;
    const [t, d] = TYPES[ty.i];
    return `<p class="lb-tip">照着黄色的字，用<b class="y">英文</b>原样敲进输入框，按 <kbd>Enter</kbd> 提交（第 <b>${ty.i + 1}</b> / ${TYPES.length} 条）。</p>
      <div class="lb-ty"><div class="ty-t mono">${G.esc(t)}</div><div class="ty-d">${G.esc(d)}</div>
      <input class="big mono" id="tyIn" value="${G.esc(ty.val)}" placeholder="按英文输入后按回车" autocomplete="off" spellcheck="false"><div class="ty-m">${ty.msg}</div></div>`;
  }
  function pvView() {
    const pv = (G.EP.meta.cover && G.EP.meta.cover.pv) || {};
    const src = "assets/" + (pvLang === "jp" ? (pv.jp || pv.zh) : (pv.zh || pv.jp));
    return `<div class="lb-pvw">
      <div class="lb-pvbar">
        ${pv.zh ? `<button class="btn sm ${pvLang === "zh" ? "blue" : "ghost"}" data-pvl="zh">中文配音版</button>` : ""}
        ${pv.jp ? `<button class="btn sm ${pvLang === "jp" ? "blue" : "ghost"}" data-pvl="jp">日语配音版</button>` : ""}
        <span class="lb-tip" style="margin:0">默认静音带字幕，点播放器右下角喇叭可开声音</span>
      </div>
      <video id="lbPvVid" class="lb-pvvid" src="${src}" controls muted playsinline autoplay></video>
    </div>`;
  }

  const TITLES = { term: "侦探终端调试", conv: "进制转换器 · 道具试手", story: "本案剧情提要", pv: "本案先导预告片", match: "编号连连看", type: "侦探键盘特训", dm: "弹幕发射台" };

  function show() {
    if (!ctx) return;
    const p = pre(), s = state();
    if (!on) { on = true; sig = ""; $("lobby").classList.remove("hide"); $("arena").classList.add("hide"); }
    if (wasOk === false && p.ok && view === "term") view = "dm";
    wasOk = p.ok;
    const k = [view, p.ok, p.base, s.lobby && s.lobby.paused, s.settings && s.settings.ipSim, view === "dm" ? dms().map((x) => x.id).join(",") : "", view === "pv" ? pvLang : ""].join("|");
    if (k === sig) return;
    sig = k;
    const box = $("lobby"), m = G.EP.meta || {};
    const body = view === "home" ? home(p)
      : `<div class="lb-back"><button class="btn sm ghost" data-v="home">◀ 返回课前大厅</button><h3>${TITLES[view] || ""}</h3></div>` +
        (view === "term" ? term(p) : view === "conv" ? conv(p) : view === "story" ? `<div class="lb-story">${pack().storyHtml || ""}</div>` : view === "pv" ? pvView() : view === "match" ? match() : view === "type" ? typing() : dm(p));
    box.innerHTML = `<div class="lb-h"><h2>${G.ic("search")} 课前侦探大厅 <small>${G.esc(m.epLabel || "")} · ${G.esc(m.title || "")}</small></h2><span class="lb-wait"><span class="dot"></span>等待老师开庭…</span></div>${body}`;

    box.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { view = b.dataset.v; sig = ""; show(); }));
    box.querySelectorAll("[data-pvl]").forEach((b) => (b.onclick = () => { pvLang = b.dataset.pvl; sig = ""; show(); }));

    if ($("lbCmd") && window.SimCmd) {
      if (p.ok) SimCmd.markDone("lobby", p.ip);
      SimCmd.launcher($("lbCmd"), {
        key: "lobby", ip: (s.me && s.me.ip) || ctx.getMyIp(),
        onSubmit: async (ip) => {
          const r = await G.post("api/lobby", { pid: pid(), act: "ip", ip });
          if (r.ok) { if (r.clue) clueCard(r.clue, r.autoDm); return { ok: true, kind: "match", html: `<div class="msg ok">${G.ic("check")} 装备就绪！已解锁弹幕</div>` }; }
          const h = r.kind === "mask" ? `<div class="msg bad">${G.ic("warn")} 这是<b>子网掩码</b>！往上看一行找 IPv4 地址</div>`
            : r.kind === "bad" ? `<div class="msg bad">${G.ic("warn")} 格式不对：4 个 0~255 的数，用“.”隔开</div>`
            : `<div class="msg bad">${G.ic("warn")} 与服务器看到的地址不一致，检查有没有看错行</div>`;
          return { ok: false, kind: r.kind, html: h };
        },
        onChange: () => { if (!SimCmd.isOpen) { sig = ""; show(); } },
      });
    }
    if ($("lbConv") && window.Conv) Conv.mount($("lbConv"), { value: cvVal, controls: true, prefix: true, compact: true, onChange: (v) => (cvVal = v) });
    if ($("lbIp")) {
      $("lbIp").oninput = (e) => { const v = G.cleanIP(e.target.value); if (v !== e.target.value) e.target.value = v; ipVal = v; };
      $("lbVer").onclick = verify;
      $("lbIp").onkeydown = (e) => { if (e.key === "Enter") verify(); };
    }
    const MATCH = pack().matchPairs || [];
    box.querySelectorAll("[data-ml]").forEach((b) => (b.onclick = () => { const i = +b.dataset.ml; if (mt.done.includes(i)) return; mt.left = i; mt.bad = -1; sig = ""; show(); }));
    box.querySelectorAll("[data-mr]").forEach((b) => (b.onclick = () => {
      const i = +b.dataset.mr; if (mt.done.includes(i)) return;
      if (mt.left < 0) return ctx.toast("先点左边的一个编号");
      if (i === mt.left) { mt.done.push(i); mt.left = -1; mt.bad = -1; }
      else { mt.bad = i; ctx.toast("不对哦，" + MATCH[mt.left][0] + "是用来找别的东西的"); }
      sig = ""; show();
    }));
    const TYPES = pack().typeItems || [];
    if ($("tyIn")) {
      const inp = $("tyIn"); setTimeout(() => { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }, 30);
      inp.oninput = () => { if (!ty.t0) ty.t0 = Date.now(); ty.val = inp.value; };
      inp.onkeydown = (e) => {
        if (e.key !== "Enter") return;
        const v = inp.value, t = TYPES[ty.i][0];
        if (v.trim() === t && v === v.trim()) {
          ty.i++; ty.val = ""; ty.msg = "";
          if (ty.i >= TYPES.length) {
            ty.ms = Date.now() - ty.t0;
            if (!ty.best || ty.ms < ty.best) { ty.best = ty.ms; localStorage.setItem(G.lsKey("type_best"), ty.ms); }
          }
          sig = ""; return show();
        }
        // 已修复原 lobby.js 第 156 行 NUL 字节损坏：使用转义正则 /[^\x00-\x7f]/
        ty.msg = /[。．，、]/.test(v) ? `${G.ic("warn")} 打出了<b class="r">中文标点</b>：先按 Shift 切到英文，再输入`
          : /[^\x00-\x7f]/.test(v) ? `${G.ic("warn")} 现在是<b class="r">中文输入法</b>：按一下 Shift 切到英文`
          : /\s/.test(v) ? `${G.ic("warn")} 多打了<b class="r">空格</b>，删掉再试`
          : v.trim().toLowerCase() === t.toLowerCase() ? `${G.ic("warn")} 大小写不一样，再看看`
          : `${G.ic("warn")} 和黄色的字不一样，一个字一个字对一下`;
        sig = ""; show();
      };
    }
    box.querySelectorAll("[data-ty]").forEach((b) => (b.onclick = () => { ty.i = 0; ty.t0 = 0; ty.ms = 0; ty.val = ""; ty.msg = ""; sig = ""; show(); }));
    const QS = pack().convQuestions || [];
    box.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => {
      const i = +b.dataset.q; if (qa[i] === QS[i].a) return;
      qa[i] = b.dataset.o; sig = "";
      if (qa[i] !== QS[i].a) ctx.toast("不对哦，用左边的转换器查一查！");
      if (qa.every((x, k) => x === QS[k].a) && !pre().base) {
        G.post("api/lobby", { pid: pid(), act: "base", ans: ["10", "F", "110"] }).then((r) => r.clue && clueCard(r.clue));
      }
      show();
    }));
    box.querySelectorAll("[data-dm]").forEach((b) => (b.onclick = async () => {
      if (Date.now() < dmWait) return ctx.toast("发太快啦，" + Math.ceil((dmWait - Date.now()) / 1000) + " 秒后再发");
      const r = await G.post("api/lobby", { pid: pid(), act: "dm", i: +b.dataset.dm });
      if (r.err) return ctx.toast(r.err);
      dmWait = Date.now() + 5000; b.classList.add("sent"); setTimeout(() => b.classList.remove("sent"), 600);
      ctx.toast("已发送，抬头看大屏！");
    }));
  }

  async function verify() {
    const ip = G.cleanIP(($("lbIp") || {}).value || "").trim();
    if (!ip) return ctx.toast("先填上你查到的地址");
    ipVal = ip;
    const r = await G.post("api/lobby", { pid: pid(), act: "ip", ip });
    const M = $("lbMsg");
    if (r.ok) { if (r.clue) clueCard(r.clue, r.autoDm); return; }
    if (!M) return;
    M.innerHTML = r.kind === "mask" ? `<div class="msg bad">${G.ic("warn")} 这是<b>子网掩码</b>哦！往上看一行，找 <b class="mono">10.129.12</b> 开头的 IPv4 地址</div>`
      : r.kind === "bad" ? `<div class="msg bad">${G.ic("warn")} 格式不对：应该是 4 个 0~255 的数，用“.”隔开</div>`
      : `<div class="msg bad">${G.ic("warn")} 与服务器看到的地址不一致，请检查有没有看错行或打错数字</div>`;
  }

  function clueCard(id, autoDm) {
    const e = ctx.evOf(id);
    ctx.openModal(`<div class="gold-card"><div class="gc-tag">${G.ic("star")} 获得隐藏线索</div><div class="gc-ic">${G.ic(e.icon)}</div><h2>${G.esc(e.name)}</h2><p>${G.rich(e.desc)}</p>
      <p class="small" style="margin-top:10px">已存进右上角「证物册 · 案件线索」</p>${autoDm ? `<p class="gc-dm">${G.ic("unlock")} 弹幕已解锁！已自动替你发出第一条：<b>“${G.esc(autoDm)}”</b>，抬头看大屏！</p>` : ""}<button class="btn sm" onclick="closeModal()">收下</button></div>`);
    ctx.refreshBook();
    if (navigator.vibrate) navigator.vibrate([40, 40, 80]);
  }

  function hide() { if (!on) return; on = false; if ($("lbPvVid")) $("lbPvVid").pause(); $("lobby").classList.add("hide"); $("lobby").innerHTML = ""; $("arena").classList.remove("hide"); }
  return { init, show, hide, get on() { return on; } };
})();
