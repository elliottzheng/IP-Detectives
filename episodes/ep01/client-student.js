/* ===================== 第 1 话 · 学生端与课前大厅专属插件 ===================== */
(function () {
  const Reg = window.CourtReg;
  if (!Reg) return;
  const W8 = [128, 64, 32, 16, 8, 4, 2, 1];
  const SIM_WHY = [
    ["a", "每一段是 8 位二进制，最大只能写到 255"],
    ["b", "260 这个号已经被别的设备占用了"],
    ["c", "数字太大，电脑反应不过来"],
  ];

  // 快问配图插件（供通用 quiz 任务按 fig 名称加载）
  window.CourtQuizFigs = window.CourtQuizFigs || {};
  window.CourtQuizFigs.paths_a = () => `<div class="card qfigS"><div class="qf-t">${G.ic("search")} 看图推理：刚才的路线图</div>
    <div class="qf-row"><span class="qf-n">${G.ic("laptop")}<small>陈家电脑</small><b class="mono">192.168.1.23</b></span><i>→</i><span class="qf-n rt">${G.ic("router")}<small>家用路由器</small><b class="y">变身公用地址</b></span><i>→</i><span class="qf-n">${G.ic("globe")}<small>互联网</small><b class="mono g">203.0.113.57</b></span><i>→</i><span class="qf-n">${G.ic("tv")}<small>学校服务器</small></span></div>
    <p>在家发弹幕：服务器只能看到公用地址，<b class="r">看不到 192.168.1.23</b></p>
    <div class="qf-row q"><span class="qf-n">${G.ic("laptop")}<small>？？？</small><b class="mono">192.168.1.23</b></span><i class="long">？？？</i><span class="qf-n">${G.ic("tv")}<small>学校服务器</small></span></div>
    <p>可日志里<b class="y">偏偏</b>记下了 192.168.1.23——什么情况下，服务器能<b class="y">直接看到</b>私有地址？</p></div>`;

  function mountBulbs(box, L, o) {
    L.bits = L.bits || 0;
    let fired = L.bits === o.target;
    const draw = () => {
      const v = L.bits, on = W8.filter((w, i) => (v >> (7 - i)) & 1);
      box.innerHTML = `<div class="bits">${W8.map((w, i) => `<div class="bit"><div class="b ${(v >> (7 - i)) & 1 ? "on" : ""} ${o.mark && v === o.target && i < o.mark ? "mk" : ""}" data-w="${w}">${(v >> (7 - i)) & 1}</div><small>${w}</small></div>`).join("")}</div>
        <div class="formula mono">${on.length ? on.join(" + ") : "0"} = <b>${v}</b></div><div class="mono binl">${G.bin8(v)}</div>` +
        (o.count ? `<div class="b8prog ${on.length === 8 ? "full" : ""}">已经是 1 的位：<b>${on.length}</b> / 8　${on.length === 8 ? "全满了，加不上去了！" : on.length ? `还有 <b>${8 - on.length}</b> 位是 0，它们的数还没加上——还能更大！` : "点一下位格，把 0 切成 1"}</div>` : "");
      box.querySelectorAll(".b").forEach((b) => (b.onclick = () => {
        L.bits ^= +b.dataset.w; draw();
        if (L.bits === o.target && !fired) { fired = true; o.onHit && o.onHit(); }
        else if (L.bits !== o.target && fired && o.keep) { fired = false; o.onHit && o.onHit(); }
      }));
    };
    draw();
  }

  /* ---------------- 1. 学生端专属任务插件 ---------------- */
  Reg.studentTasks.register("ipconfig", (st, M, api) => {
    const { S, L, MYIP, head, done, footTip, lockedNow, submit, toast, feedback } = api;
    const mine = S.myAns, fake = "10.129.12.xx", sim = S.settings.ipSim !== false;
    M.innerHTML = head(st, "实操：查出本机 IPv4 地址") + (sim ? `<div class="card steps">
      <div class="stp"><span>1</span>点下面<b class="y">闪烁的大按钮</b>，打开仿真电脑</div>
      <div class="stp"><span>2</span>跟着窗口最上方的提示，一步一步做：Win+R → cmd → ipconfig</div>
      <div class="stp"><span>3</span>找到 <b class="y">IPv4 地址</b>，在窗口最下面的框里提交</div>
      <div id="tkCmd"></div></div>` : `<div class="card steps">
      <div class="stp"><span>1</span>同时按下键盘 ${G.winKey()}（左下角印着窗户标志的键）+ <kbd>R</kbd>，输入 <b class="g mono">cmd</b>，按回车，打开黑色“命令提示符”窗口</div>
      <div class="stp"><span>2</span>在黑窗口里输入英文 <b class="g mono">ipconfig</b>（不要多打空格），按回车</div>
      <div class="stp"><span>3</span>找到“以太网适配器”下面的 <b class="y">IPv4 地址</b>，抄下来</div>
      <div class="cmd mono"><div class="t">C:\\&gt; ipconfig</div><div>以太网适配器 以太网:</div>
        <div class="ln good">　IPv4 地址 . . . . : <b>${G.esc(fake)}</b><em>${G.ic("check")} 填这个</em></div>
        <div class="ln bad">　子网掩码&nbsp; . . . . : 255.255.255.0<em>${G.ic("x")} 不是它</em></div>
        <div class="ln bad">　默认网关&nbsp; . . . . : 10.129.12.254<em>${G.ic("x")} 不是它</em></div></div></div>`) + `
      ${S.me.pre && S.me.pre.ok && !(mine && mine.ok === 1) ? `<div class="msg ok">${G.ic("check")} 课前已核验：<b class="mono y">${G.esc(S.me.pre.ip)}</b><button class="btn green sm" id="preBtn" style="margin-top:8px">一键确认登记</button></div>` : ""}
      ${sim ? "" : `<input class="big mono" id="ipIn" placeholder="例如 10.129.12.18" inputmode="decimal" value="${G.esc(L.ip || (mine && mine.a.ip) || "")}">`}<div id="ipMsg">${L.ipMsg || (mine && mine.ok === 1 ? done(true, G.ic("check") + " 已记录：" + G.esc(mine.a.ip)) : "")}</div>
      ${footTip()}${sim ? "" : `<div class="bar"><button class="btn red" id="subBtn">提交</button></div>`}`;
    const $ = (id) => document.getElementById(id);
    const send = async (rawIp) => {
      const ip = G.cleanIP(rawIp);
      if (lockedNow()) { toast(S.sub.wait ? "先想一想，等老师开放作答" : "作答已锁定"); return { ok: false, html: done(false, "作答已锁定") }; }
      const r = await submit(st, { ip }); if (!r) return { ok: false, html: "" };
      let o;
      if (r.kind === "match" || (r.already && r.kind !== "mask" && r.kind !== "bad")) {
        const gainTxt = r.gain ? "+" + r.gain + " 分" : r.upgraded ? "已更新为本机正确地址！" : "已登记成功";
        o = { ok: true, kind: "match", html: done(true, `${G.ic("check")} 与服务器看到的地址<b class="y">一致</b>！<br>这是一个 <b class="b">私有地址</b>（记住它，后面有用）`) };
        if (!r.already) feedback(true, "记录成功！", gainTxt);
      } else if (r.kind === "diff") {
        o = { ok: true, kind: "diff", html: done(true, `${G.ic("warn")} 记下了。不过老师电脑看到的你是 <b class="y mono">${G.esc(S.me.ip)}</b>${S.me.ip.startsWith("127.") ? "（你和老师在同一台电脑上）" : "——是不是抄成了别的网卡或默认网关？改对后可以重新提交哦"}`) };
      } else if (r.kind === "mask") {
        o = { ok: false, kind: "mask", html: done(false, `${G.ic("warn")} 地址不对！<b>255.255.255.0</b> 是<b class="r">子网掩码</b>，不是你的门牌号——往上看一行，找“IPv4 地址”`) };
      } else {
        o = { ok: false, kind: "bad", html: done(false, `${G.ic("warn")} 格式不对：应该是 4 个 0~255 的数，用“.”隔开`) };
      }
      L.ipMsg = o.html; if ($("ipMsg")) $("ipMsg").innerHTML = o.html;
      return o;
    };
    if (sim && window.SimCmd) {
      if (mine && mine.ok === 1) SimCmd.markDone("task", mine.a.ip);
      SimCmd.launcher($("tkCmd"), { key: "task", ip: S.me.ip || MYIP, onSubmit: send, onChange: () => { if (!SimCmd.isOpen && $("tkCmd")) api.rerenderTask(st); } });
    }
    if ($("ipIn")) $("ipIn").oninput = (e) => { const v = G.cleanIP(e.target.value); if (v !== e.target.value) e.target.value = v; L.ip = v; };
    if ($("preBtn")) $("preBtn").onclick = () => { if ($("ipIn")) { $("ipIn").value = S.me.pre.ip; L.ip = S.me.pre.ip; } send(S.me.pre.ip).then(() => api.rerenderTask(st)); };
    if ($("subBtn")) $("subBtn").onclick = () => { const ip = G.cleanIP($("ipIn").value.trim()); if (!ip) return toast("先填上地址"); send(ip); };
  });

  Reg.studentTasks.register("bits", (st, M, api) => {
    const { S, L, head, done, footTip, finished, lockedNow, submit, feedback } = api;
    const mine = S.myAns;
    const win = () => done(true, `${G.ic("check")} <b>128+64+32+16+8+4+2+1 = <span class="y">255</span></b><br>8 位全是 1，所有的数都加上了，再也大不了 → IP 地址每一段<b class="y">最大是 255</b>；全是 0 就是最小的 0。`);
    M.innerHTML = head(st, G.esc(st.title || "8 位二进制")) + `<div class="card goal8"><div class="g8t">${G.ic("bulb")} 这关要弄明白：<b class="y">8 位二进制，最大能表示多少？</b></div>
      <p>IP 地址每一段就是 8 位二进制，所以这个最大数，就是每一段能写到的<b class="r">上限</b>。</p>
      <p class="g8r">规则：哪一位是 <b class="g">1</b>，就把它下面标的数<b class="y">加上</b>；是 0 就不加。<br>想让结果最大 → 每一位都取 <b class="g">1</b>，一个都不落下！</p></div>
      <div class="card" id="bw"></div><div id="bmsg">${mine && mine.ok === 1 ? win() : ""}</div>` + footTip();
    mountBulbs(document.getElementById("bw"), L, {
      target: +st.target, formula: true, count: true,
      onHit: async () => {
        if (finished() || lockedNow()) return;
        const r = await submit(st, { value: +st.target }); if (!r) return;
        if (r.ok) { const bm = document.getElementById("bmsg"); if (bm) bm.innerHTML = win(); feedback(true, "正确！", "8 位全是 1 = <b class='y'>255</b><br>每一段最大就是 255！<br>+" + r.gain + " 分"); }
      },
    });
  });

  Reg.studentTasks.register("nat", (st, M, api) => {
    const { S, L, head, done, footTip, dictBtn, finished, lockedNow, submit, toast, feedback } = api;
    const T = (L.nat = L.nat || { s1: "", miss: 0, s2: false, s3: 0 });
    const mine = S.myAns, pub = (S.settings && S.settings.publicIp) || "", my = S.me.ip.startsWith("127.") ? "10.129.12.18" : S.me.ip;
    const s1ok = T.s1 === "a";
    M.innerHTML = head(st, "分辨公私 · 亲手送弹幕出门") + dictBtn(st.dict || "E2") + `
      <div class="card"><div class="stpT"><span>1</span>对照咱们机房：哪个是只在机房<b class="b">内部</b>用的<b class="b">私有地址</b>？${s1ok ? "" : `<small class="nextTip">点一下你选的那张卡片</small>`}</div>
        <div class="two"><div class="pick ${T.s1 === "a" ? "ok" : s1ok ? "" : "pulse"}" data-s1="a"><small>机房电脑 ipconfig</small><b class="mono">${G.esc(my)}</b>${T.s1 === "a" ? `<em class="b">私有地址</em>` : ""}</div>
        <div class="pick ${T.s1 === "b" ? "no" : s1ok ? "pub" : "pulse"}" data-s1="b"><small>学校外网 IP（查询网站）</small><b class="mono">${G.esc(pub || "大屏上那个")}</b>${s1ok ? `<em class="g">公用地址</em>` : ""}</div></div>
        ${T.s1 === "b" ? done(false, "再查查证物册里的 E2：<b class='mono'>10.x.x.x</b> 属于哪种号段？") : s1ok ? done(true, G.ic("check") + " 对！<b class='mono'>10</b> 开头是私有号段，只在机房里用") : ""}</div>
      <div class="card ${s1ok ? "" : "dim"}"><div class="stpT"><span>2</span>亲手体验：在家发一条弹幕，会发生什么？</div>
        <div class="natsc" id="natsc"><div class="nh">${G.ic("house")}<small>陈家</small></div><div class="nr">${G.ic("router")}<small>路由器</small></div><div class="ns">${G.ic("globe")}<small>学校服务器</small></div>
          <div class="pk" id="pk"><span class="mono">192.168.1.23</span></div><div class="ding" id="ding">叮！</div></div>
        <button class="btn green sm ${s1ok && !T.s2 ? "pulse" : ""}" id="goBtn" ${s1ok ? "" : "disabled"}>${G.ic("play")} 模拟在家用 192.168.1.23 向外网发一条弹幕</button>
        ${T.s2 ? `<p class="small" style="margin-top:8px">看到了吗？撞上路由器那一刻，私有地址被<b class="y">换成了公用地址 203.0.113.57</b>，才走出家门。</p>` : ""}</div>
      <div class="card ${T.s2 ? "" : "dim"}"><div class="stpT"><span>3</span>如果有人在家发弹幕，外面的服务器能看到 <b class="mono r">192.168.1.23</b> 吗？</div>
        <button class="opt ${T.s3 === 1 ? (mine && mine.ok ? "" : "no") : ""}" data-s3="1" ${T.s2 ? "" : "disabled"}>A. 能</button><button class="opt ${T.s3 === 2 ? "ok" : ""}" data-s3="2" ${T.s2 ? "" : "disabled"}>B. 不能</button></div>
      <div id="natMsg">${finished() ? done(true, G.ic("check") + " 完成！外面只能看到公用地址") : ""}</div>` + footTip();
    M.querySelectorAll("[data-s1]").forEach((d) => (d.onclick = () => { if (s1ok) return; T.s1 = d.dataset.s1; if (T.s1 !== "a") T.miss++; api.rerenderTask(st); }));
    document.getElementById("goBtn").onclick = () => {
      const pk = document.getElementById("pk"); pk.classList.remove("go"); void pk.offsetWidth; pk.classList.add("go");
      setTimeout(() => { pk.querySelector("span").textContent = "203.0.113.57"; pk.classList.add("pub"); const d = document.getElementById("ding"); if (d) d.classList.add("go"); if (navigator.vibrate) navigator.vibrate(50); }, 1300);
      setTimeout(() => { if (!T.s2) { T.s2 = true; api.rerenderTask(st); } }, 3000);
    };
    M.querySelectorAll("[data-s3]").forEach((b) => (b.onclick = async () => {
      if (finished()) return; if (lockedNow()) return toast(S.sub.wait ? "先想一想，等老师开放作答" : "作答已锁定");
      T.s3 = +b.dataset.s3;
      const r = await submit(st, { s1: T.s1, s3: T.s3, miss: T.miss }); if (!r) return api.rerenderTask(st);
      if (r.ok === 1) feedback(true, "完美！", "外面的服务器<b class='y'>只能看到公用地址</b><br>+" + r.gain + " 分");
      else { feedback(false, "再想想", "回看刚才的动画：出门之前，<br>地址被路由器换成了什么？", true); api.rerenderTask(st); }
    }));
  });

  Reg.studentTasks.register("sim", (st, M, api) => {
    const { S, L, head, done, footTip, finished, lockedNow, submit, toast, feedback } = api;
    const START = ["192", "168", "1", "44"];
    const T = (L.sim = L.sim || { ip: START.slice(), teach: "192.168.1.10", phase: 2, msg: "", bad: "", why: "", whyBad: "", rec: "", recBad: "" });
    if (T.phase == null || T.phase < 2) T.phase = 2;
    const nodes = [["网关", "192.168.1.1"], ["虚拟教师机", "192.168.1.10"], ["直播服务器", "192.168.1.20"], ["同学A", "192.168.1.52"], ["同学B", "192.168.1.27"]];
    const ok = finished(), P = ok ? 6 : T.phase;
    const STEPS = ["实验一", "想一想", "实验二", "想一想"];
    const prog = `<div class="simprog">${STEPS.map((t, i) => `<span class="${P > i + 2 ? "done" : P === i + 2 ? "cur" : ""}">${P > i + 2 ? G.ic("check") : i + 1} ${t}</span>`).join("<i></i>")}</div>`;
    const ipBox = (hl) => `<div class="ipin">${T.ip.map((v, i) => `<input class="mono ${hl === i || hl === "all" ? "hl" : ""}" data-i="${i}" value="${G.esc(v)}" maxlength="3" inputmode="numeric">`).join(".")}</div>
      <button class="btn green sm" id="applyBtn" style="margin-top:10px">应用</button>${T.msg}`;
    let body = "";
    if (P === 2) body = `<div class="card"><div class="stpT"><span>1</span><b class="y">实验一</b>：把本机 IP 的<b class="r">最后一段</b>改成 <b class="r">260</b>，再点“应用”，看看会发生什么</div>${ipBox(3)}</div>`;
    else if (P === 3) body = `<div class="card"><div class="simres bad">${G.ic("warn")} 实验一结果：提示<b>“地址不合法”</b></div>
      <div class="stpT"><span>?</span>想一想：为什么改成 <b class="r">260</b> 会提示“地址不合法”？</div>
      ${SIM_WHY.map(([k, t]) => `<button class="opt ${T.whyBad === k ? "no" : ""}" data-w="${k}">${t}</button>`).join("")}
      ${T.whyBad ? `<p class="hintS">${G.ic("bulb")} 再想想刚才的 8 位二进制：每一位都是 1 时，最大是多少？</p>` : ""}</div>`;
    else if (P === 4) body = `<div class="card"><div class="simres ok">${G.ic("check")} 记住了：每一段是 8 位二进制，最大 <b class="y">255</b>，所以 260 不合法</div>
      <div class="stpT"><span>2</span><b class="y">实验二</b>：把本机改成和虚拟教师机<b class="r">一模一样</b>的地址 <b class="y mono">192.168.1.10</b>，再点“应用”</div>${ipBox("all")}</div>`;
    else if (P === 5) body = `<div class="card"><div class="simres bad">${G.ic("warn")} 实验二结果：提示<b>“地址冲突”</b>——网络里已经有虚拟教师机在用这个地址</div>
      <div class="stpT"><span>?</span>想一想：这说明在同一个网络中，IP 地址……</div>
      <button class="opt ${T.recBad === "norepeat" ? "no" : ""}" data-r="norepeat">不可重复（两台设备用同一个地址会冲突）</button><button class="opt ${T.recBad === "repeat" ? "no" : ""}" data-r="repeat">可以重复</button>
      ${T.recBad ? `<p class="hintS">${G.ic("bulb")} 刚才弹出的是“地址冲突”，两台设备能同时用一个地址吗？</p>` : ""}</div>`;
    else body = done(true, `${G.ic("check")} 实验完成！<br>① 每一段是 8 位二进制，最大 255，所以 <b class="r">260 不合法</b><br>② 同一网络中 IP 地址<b class="y">不可重复</b>，否则<b class="r">地址冲突</b>`);
    M.innerHTML = head(st, "仿真实验：乱改 IP 的后果") + prog + `<div class="sim-grid"><div class="card"><p class="small" style="margin:0 0 6px">虚拟演播室用的是 <b class="mono">192.168.1.x</b>，和咱们机房的 <b class="mono">10.129.12.x</b> 互不打扰，随便改！</p>
      <div class="sim">${nodes.map(([n, ip]) => `<div class="node ${T.bad === ip ? "bad" : ""}">${n}<b>${ip}</b></div>`).join("")}<div class="node me ${T.bad === "me" ? "bad" : ""}">${G.ic("star")} 本机<b>${T.ip.join(".")}</b></div></div></div><div class="sim-step">${body}</div></div>` + footTip();
    const go = (n) => { T.phase = n; T.msg = ""; api.rerenderTask(st); M.scrollTop = 0; };
    const tip = M.querySelector(".hintS, .ipin ~ .msg"); if (tip) tip.scrollIntoView({ block: "nearest" });
    M.querySelectorAll(".ipin input").forEach((inp) => { inp.oninput = () => (T.ip[+inp.dataset.i] = inp.value.trim()); inp.onkeydown = (e) => { if (e.key === "Enter") document.getElementById("applyBtn").click(); }; });
    const ab = document.getElementById("applyBtn");
    if (ab) ab.onclick = () => {
      const v = T.ip.map((x) => x.trim()), ip = v.join("."), hit = nodes.find((n) => n[1] === ip);
      const big = v.some((x) => /^\d+$/.test(x) && +x > 255), badFmt = v.some((x) => !/^\d{1,3}$/.test(x));
      if (T.phase === 2) {
        if (big) { T.bad = "me"; T.ip = v; return go(3); }
        if (badFmt) { T.msg = done(false, G.ic("warn") + " 每一段要填数字"); return api.rerenderTask(st); }
        T.bad = hit ? ip : ""; T.msg = done(false, `${G.ic("bulb")} ${hit ? "这是实验二要做的，先别急！" : "这个地址可以正常使用。"}<br>实验一要试的是：把<b class="r">最后一段</b>改成 <b class="r">260</b>`); return api.rerenderTask(st);
      }
      if (T.phase === 4) {
        if (hit && hit[1] === "192.168.1.10") { T.bad = ip; return go(5); }
        T.bad = hit ? ip : big ? "me" : "";
        T.msg = done(false, `${G.ic("bulb")} ${hit ? `和${hit[0]}撞了，也会冲突——不过这一步请改成<b class="y">虚拟教师机</b>的地址` : big ? "这个实验一已经做过了" : badFmt ? "每一段要填数字" : "这个地址没人用，设置成功"}。<br>请把 4 段改成 <b class="y mono">192.168.1.10</b> 再点“应用”`); return api.rerenderTask(st);
      }
    };
    M.querySelectorAll("[data-w]").forEach((b) => (b.onclick = () => {
      if (b.dataset.w !== "a") { T.whyBad = b.dataset.w; return api.rerenderTask(st); }
      T.why = "a"; T.whyBad = ""; T.ip = START.slice(); T.bad = ""; go(4);
    }));
    M.querySelectorAll("[data-r]").forEach((b) => (b.onclick = async () => {
      if (b.dataset.r !== "norepeat") { T.recBad = b.dataset.r; return api.rerenderTask(st); }
      if (lockedNow()) return toast(S.sub.wait ? "先想一想，等老师开放作答" : "作答已锁定");
      T.rec = "norepeat"; T.recBad = "";
      const r = await submit(st, { record: "norepeat", why: T.why || "a", tried260: true, triedDup: true }); if (!r) return;
      if (r.ok) { if (!S.myAns || S.myAns.ok !== 1) S.myAns = { a: { record: "norepeat", why: "a" }, ok: 1, tries: r.tries }; feedback(true, "实验完成！", "260 超过了 8 位二进制的最大值 <b class='y'>255</b><br>同一网络中 IP 地址<b class='y'>不可重复</b><br>+" + r.gain + " 分"); }
      T.phase = 6; api.rerenderTask(st);
    }));
  });

  Reg.studentTasks.register("micro", (st, M, api) => {
    const { S, L, head, done, footTip, dictBtn, finished, lockedNow, submit, toast, feedback } = api;
    const T = (L.mic = L.mic || { cls: "", v: "", seen: false });
    const target = +st.target || 203, rev = S.sub.revealed, mine = S.myAns;
    const pick = (mine && mine.a && mine.a.cls) || T.cls || "";
    if (pick) T.seen = true;
    const hit = T.seen || +T.v === target;
    const judged = S.free && mine && mine.ok !== null && mine.ok !== undefined;
    const opts = [["A", "A 类地址（网络号占第 1 段 · 8 位）"], ["B", "B 类地址（网络号占前 2 段 · 16 位）"], ["C", "C 类地址（网络号占前 3 段 · 24 位）"]];
    const clsOf = (k) => (rev ? (k === "C" ? "ok" : k === pick ? "no" : "") : k === pick ? (judged ? (mine.ok ? "ok" : "no") : "sel") : "");
    const tagOf = (k) => (k !== pick ? "" : rev || judged ? `<span class="opt-tag">${(rev ? k === "C" : mine.ok) ? G.ic("check") + " 正确" : G.ic("x") + " 不对"}</span>` : `<span class="opt-tag sel">${G.ic("pen")} 已选</span>`);
    let msg = "";
    if (rev) msg = done(pick === "C", (pick === "C" ? `${G.ic("check")} 破局成功！${mine && mine.gain ? " +" + mine.gain + " 分" : ""}` : pick ? `${G.ic("x")} 你选了 ${pick} 类，正确答案是 <b class="y">C 类</b>` : `未作答。正确答案是 <b class="y">C 类</b>`) + `<div class="qexpS">${G.rich(st.exp || "203 的二进制是 11001011，前三位 110 → 属于 C 类地址！")}</div>`);
    else if (judged) msg = done(mine.ok === 1, mine.ok === 1 ? `${G.ic("check")} 鉴定成功！203 = 11001011，开头 110 → C 类！` : "不对哦，对照上面算出的二进制开头几位，再看看分类表！");
    else if (hit) msg = `<div class="msg think">${pick ? `已选 <b class="y">${pick} 类</b>。老师公布答案前随时可以改` : "已经算出 203 的二进制了！对照开头几位选出类别（公布前可改）"}</div>`;
    M.innerHTML = head(st, `鉴定 ${G.esc(st.ip || target)} 的类别`) +
      `<div class="trk-goal-s">${G.ic("scale")} <b>任务目标：</b>严检察官说 <b class="mono y">${G.esc(st.ip || target)}</b> 是「A 类地址」。先用转换器算出首段 <b class="y">${target}</b> 的二进制，自己判断它到底属于哪一类！</div>` +
      `<div class="card"><div class="stpT"><span>1</span>在简洁版进制转换器输入 <b class="y">${target}</b>，算出它的 8 位二进制 ${hit ? G.ic("check", "done") : ""}</div><div id="mcv"></div></div>` +
      `<div class="card ${hit ? "" : "dim"}"><div class="stpT"><span>2</span>对照算出的二进制开头几位，自己判断 <b class="y">${target}</b> 属于哪一类？</div>` +
      (!hit ? `<p class="small" style="color:#ffd96a;margin:0 0 6px">${G.ic("bulb")} 请先在上方转换器输入 <b>${target}</b> 算出二进制，再解锁下方选项</p>` : "") +
      `<div class="mic-opts">` + opts.map(([k, txt]) => `<button class="opt ${clsOf(k)}" data-c="${k}" ${hit && !rev ? "" : "disabled"}><b>${k} 类</b><small>${txt.replace(/^[ABC] 类地址/, "")}</small>${tagOf(k)}</button>`).join("") + `</div>` +
      (!rev ? dictBtn(st.dict || "E8") : "") + `</div>` + msg + footTip();
    if (window.Conv) {
      Conv.mount(document.getElementById("mcv"), {
        mode: "simple", value: T.v === "" ? "" : T.v,
        onChange: (v) => { T.v = v; const was = T.seen; if (v === target) T.seen = true; if (T.seen !== was) api.rerenderTask(st); },
      });
    }
    M.querySelectorAll("[data-c]").forEach((b) => (b.onclick = async () => {
      if (rev || !hit) return;
      if (S.free && finished()) return;
      if (lockedNow()) return toast(S.sub.wait ? "先想一想，等老师开放作答" : "作答已锁定");
      const c = b.dataset.c; if (c === pick && !S.free) return;
      T.cls = c;
      const r = await submit(st, { value: target, cls: c, choice: c }); if (!r) return;
      S.myAns = { a: { value: target, cls: c, choice: c }, ok: r.saved ? null : r.ok, tries: r.tries };
      api.rerenderTask(st);
      if (r.saved) toast(`已选 ${c} 类，老师公布前可以改`);
      else r.ok === 1 ? feedback(true, "鉴定成功！", "203 = 11001011，开头 <b class='y mono'>110</b> → <b class='g'>C 类</b><br>+" + r.gain + " 分") : feedback(false, "再核对一下", "看看 203 的二进制前几位是 0、10 还是 110？", true);
    }));
  });

  Reg.studentTasks.register("track", (st, M, api) => {
    const { L, head, footTip, dictBtn, finished, lockedNow, submit, popup, feedback } = api;
    const oct = st.ip.split("."), cut = +st.cut || 24;
    const netTxt = oct.slice(0, cut / 8).join("."), hostTxt = oct.slice(cut / 8).join(".");
    const nets = st.nets.split("|").map((x) => x.split(":")), hosts = st.hosts.split("|").map((x) => x.split(":"));
    const myNet = (nets.find((n) => n[0] === netTxt) || [, "?"])[1], myHost = (hosts.find((h) => h[0] === hostTxt) || [, "?"])[1];
    const T = (L.tk = L.tk || { stage: st.pickcls ? 0 : 1, pos: 8, cls: "", miss: 0, sel: "", msg: "" });
    if (finished() && T.stage < 4) { T.stage = 4; T.cls = "C"; T.netUsed = T.hostUsed = true; }
    const bits = oct.map(G.bin8);
    const goalTxt = st.goal || `把 ${st.ip} 切成「网络号 + 主机号」：先锁定它在哪个网络，再锁定具体是哪台电脑！`;
    const concludeTxt = st.conclude || `两步锁定：${myNet} → ${hostTxt} 号设备（${myHost}）！`;
    const progStep = T.stage === 0 ? 1 : T.stage === 1 ? 2 : T.stage < 4 ? 3 : 4;
    let h = head(st, `追踪台：<span class="mono">${G.esc(st.ip)}</span>`) +
      `<div class="trk-goal-s">${G.ic("search")} <b>破案目标：</b>${G.rich(goalTxt)}</div>` +
      `<div class="simprog">${["判类别定切点", "亲手切开地址", "查台账锁真机"].map((t, i) => `<span class="${progStep > i + 1 ? "done" : progStep === i + 1 ? "cur" : ""}">${progStep > i + 1 ? G.ic("check") : i + 1} ${t}</span>`).join("<i></i>")}</div>` +
      `<div class="cls-strip-s"><b>分类速查</b><div><span>1~126：A 类（前 8 位 · 第 1 段）</span><span>128~191：B 类（前 16 位 · 前 2 段）</span><span>192~223：C 类（前 24 位 · 前 3 段）</span></div></div>`;
    if (T.stage >= 2) {
      h += `<div class="tk-done-bar">${G.ic("check")} <span>已完成：<b>C 类地址</b>（前 24 位网络号）→ 切出蓝色网络号 <b class="mono y">${netTxt}</b> ＋ 橙色主机号 <b class="mono y">${hostTxt}</b></span></div>`;
    } else {
      if (st.pickcls) {
        h += `<div class="card ${T.stage === 0 ? "" : "done"}"><div class="stpT"><span>1</span>快速判断：首段是 <b class="y">${oct[0]}</b>，查上方速查条属于哪一类地址？</div>
          ${T.stage === 0 ? `<div class="tk-cls-row">${["A", "B", "C"].map((c) => `<button class="opt" data-cls="${c}">${c} 类</button>`).join("")}</div>` + dictBtn(st.dict || "E8") : `<b class="g">${G.ic("check")} C 类地址 → 网络号占前 24 位（前 3 段）！下面亲手把它切开。</b>`}</div>`;
      }
      if (!st.pickcls || T.stage >= 1) {
        const no = st.pickcls ? 2 : 1;
        h += `<div class="card ${T.stage === 1 ? "" : "done"}"><div class="stpT"><span>${no}</span>把<b class="r">红色切分线</b>移到 <b>C 类网络号位置（前 24 位）</b>，切开地址${T.stage > 1 ? " " + G.ic("check", "done") : ""}</div>
          <div class="tk-oct mono">${oct.map((o) => `<span>${o}</span>`).join("")}</div>
          <div class="tk-bar" id="tkBar">${bits.map((b, i) => `<div class="g g${i}">${b}</div>`).join("")}<div class="cutline" id="cutL" style="left:${T.pos / 32 * 100}%"></div></div>
          <div class="tk-acc mono">${[8, 16, 24, 32].map((n) => `<span ${n < 32 ? `data-cut="${n}" class="tap ${T.pos === n ? "on" : ""}"` : ""}>${n}位</span>`).join("")}</div>
          <div class="tk-live" id="tkLive">当前切分：网络号占前 <b class="y">${T.pos}</b> 位（前 ${T.pos / 8} 段）</div><p class="small" style="margin:4px 0 0">直接点上面的 <b>“8位 / 16位 / 24位”</b> 或拖动红线，再点下方红色按钮切开</p><button class="btn red sm pulse" id="cutBtn" style="margin-top:10px">切开！（按前 ${T.pos} 位切分）</button></div>`;
      }
    }
    if (T.stage >= 2) {
      const no = st.pickcls ? 3 : 2, wantKey = T.stage === 2 ? "net" : T.stage === 3 ? "host" : "";
      const card = (k) => (T[k + "Used"] ? "" : `<div class="tkcard ${k} ${T.sel === k ? "sel" : ""} ${wantKey === k ? "pulse" : ""}" data-card="${k}"><i class="tk-grip">⋮⋮</i><span>${k === "net" ? "网络号：" + netTxt : "主机号：" + hostTxt}</span><em>${wantKey === k ? "拖进去 / 点我放入" : "待放入"}</em></div>`);
      h += `<div class="card"><div class="stpT"><span>${no}</span>查台账定位：把下方卡片<b class="y">拖进亮框</b>（或<b class="g">直接点一下卡片</b>自动放入）</div>
        ${T.stage < 4 ? `<div class="tray">${card("net")}${card("host")}</div><div class="tk-arrow">▼ ${T.stage === 2 ? "第一步：先用【网络号】查出它在哪个房间（网络）" : "第二步：再用【主机号】查出是里面的哪台电脑"} ▼</div>` : ""}
        <div class="slot s1 ${T.stage > 2 ? "filled" : "open pulse"}" data-slot="1"><small>第 1 槽：查网络归属（锁定哪个网络）</small>${T.stage > 2 ? `<b class="net">${netTxt}</b>` : `<i>把【网络号 ${netTxt}】拖进来，或直接点上方蓝卡</i>`}</div>
        ${T.stage > 2 ? `<div class="map">${nets.map((n) => `<div class="${n[0] === netTxt ? "hit" : ""}"><b class="mono">${n[0]}</b>${G.esc(n[1])}</div>`).join("")}</div><p class="lock1">${G.ic("search")} 锁定网络：<b class="y">${G.esc(myNet)}</b><small>（查 ${st.netsrc}）</small></p>` : ""}
        <div class="slot s2 ${T.stage > 3 ? "filled" : T.stage === 3 ? "open pulse" : "locked"}" data-slot="2"><small>第 2 槽：查设备分配（锁定哪台电脑）</small>${T.stage > 3 ? `<b class="host">${hostTxt}</b>` : T.stage === 3 ? `<i>把【主机号 ${hostTxt}】拖进来，或直接点上方橙卡</i>` : `<i>${G.ic("lock")} 先放入网络号锁定网络</i>`}</div>
        ${T.stage > 3 ? `<div class="map dev">${hosts.map((d) => `<div class="${d[0] === hostTxt ? "hit" : ""}"><b class="mono">.${d[0]}</b>${G.esc(d[1])}</div>`).join("")}</div><p class="lock1">${G.ic("check")} 锁定设备：<b class="y">${hostTxt} 号设备 · ${G.esc(myHost)}</b><small>（查 ${st.hostsrc}）</small></p>` : ""}</div>`;
    }
    if (T.stage >= 4 || finished()) {
      h += `<div class="trk-conclude"><div class="tc-h">${G.ic("check")} 破案结论：两步定位完成！</div>
        <div class="tc-chain"><span class="tc-n mono">网络号 ${netTxt}</span><i>→</i><b>${G.esc(myNet)}</b><i>＋</i><span class="tc-h2 mono">主机号 ${hostTxt}</span><i>→</i><b>${G.esc(myHost)}</b></div>
        <p>${G.rich(concludeTxt)}</p></div>`;
    }
    M.innerHTML = h + footTip();
    M.querySelectorAll("[data-cls]").forEach((b) => (b.onclick = () => {
      if (b.dataset.cls === "C") { T.cls = "C"; T.stage = 1; api.rerenderTask(st); }
      else { T.miss++; popup("再查查速查条", `首段 <b class="y">${oct[0]}</b> 在哪个数字范围？<br>192~223 属于哪一类地址？`); }
    }));
    const bar = document.getElementById("tkBar");
    if (bar && T.stage === 1) {
      const setPos = (x) => {
        const r = bar.getBoundingClientRect();
        const k = Math.min(3, Math.max(1, Math.round(((x - r.left) / r.width) * 4)));
        T.pos = k * 8;
        document.getElementById("cutL").style.left = (T.pos / 32) * 100 + "%";
        document.getElementById("cutBtn").textContent = "切开！（按前 " + T.pos + " 位切分）";
        const lv = document.getElementById("tkLive"); if (lv) lv.innerHTML = `当前切分：网络号占前 <b class="y">${T.pos}</b> 位（前 ${T.pos / 8} 段）`;
        M.querySelectorAll("[data-cut]").forEach((el) => el.classList.toggle("on", +el.dataset.cut === T.pos));
      };
      let drag = false;
      bar.onpointerdown = (e) => { drag = true; bar.setPointerCapture(e.pointerId); setPos(e.clientX); };
      bar.onpointermove = (e) => drag && setPos(e.clientX);
      bar.onpointerup = () => (drag = false);
      M.querySelectorAll("[data-cut]").forEach((x) => (x.onclick = () => { T.pos = +x.dataset.cut; api.rerenderTask(st); }));
      document.getElementById("cutBtn").onclick = () => {
        if (T.pos === cut) { T.stage = 2; if (navigator.vibrate) navigator.vibrate(60); api.rerenderTask(st); }
        else { T.miss++; popup("切错位置了", `现在切的是前 <b class="y">${T.pos}</b> 位。<br>C 类地址的网络号占前几位？看看上面的<b class="y">分类速查条</b>。`); }
      };
    }
    const drop = (k, slot) => {
      if (!k || !slot) return;
      if (slot === "1" && T.stage === 2) {
        if (k === "net") { T.netUsed = true; T.stage = 3; T.sel = ""; return api.rerenderTask(st); }
        T.miss++; return popup("单靠主机号查不到！", `好多网络里都有 <b class="y">${hostTxt}</b> 号设备，<br>必须先用<b class="b">【网络号】</b>锁定它在哪个网络！`);
      }
      if (slot === "2" && T.stage === 3) {
        if (k === "host") { T.hostUsed = true; T.stage = 4; T.sel = ""; api.rerenderTask(st); return finish(); }
        T.miss++; return popup("网络已经锁定了", "第 2 槽要找的是网络里的<b class='y'>哪台设备</b>——用主机号！");
      }
      if (slot === "2" && T.stage === 2) popup("先查网络！", "第 1 槽还空着：先用网络号锁定在哪个网络。");
    };
    M.querySelectorAll("[data-card]").forEach((c) => {
      c.onpointerdown = (e) => {
        const k = c.dataset.card, ghost = c.cloneNode(true); let moved = false;
        ghost.classList.add("ghost"); document.body.appendChild(ghost);
        const mv = (ev) => { if (Math.abs(ev.clientX - e.clientX) + Math.abs(ev.clientY - e.clientY) > 6) moved = true; ghost.style.left = ev.clientX + "px"; ghost.style.top = ev.clientY + "px"; };
        mv(e);
        const up = (ev) => {
          removeEventListener("pointermove", mv); removeEventListener("pointerup", up); ghost.remove();
          if (!moved) { const curSlot = T.stage === 2 ? "1" : T.stage === 3 ? "2" : ""; if (curSlot) drop(k, curSlot); return; }
          const el = document.elementFromPoint(ev.clientX, ev.clientY), s = el && el.closest("[data-slot]");
          if (s) drop(k, s.dataset.slot);
        };
        addEventListener("pointermove", mv); addEventListener("pointerup", up);
      };
    });
    M.querySelectorAll("[data-slot]").forEach((s) => (s.onclick = () => T.sel && drop(T.sel, s.dataset.slot)));
    async function finish() {
      if (finished() || lockedNow()) return;
      const r = await submit(st, { cut, cls: T.cls || "C", miss: T.miss, done: true }); if (!r) return;
      if (r.ok) feedback(true, "锁定真机！", `${G.esc(myNet)}<br>→ <b class="y">${hostTxt} 号设备：${G.esc(myHost)}</b><br>+${r.gain} 分`);
    }
  });

  Reg.studentTasks.register("mask", (st, M, api) => {
    const { S, L, head, done, footTip, lockedNow, submit, toast } = api;
    const T = (L.mk = L.mk || { picked: [], miss: 0, tip: "" });
    const mine = S.myAns;
    if (mine && mine.a && Array.isArray(mine.a.picked) && mine.a.picked.length > T.picked.length) T.picked = mine.a.picked.slice();
    const ITEMS = [
      { k: "nick", label: "群昵称", text: "星光小侦探", priv: false },
      { k: "score", label: "游戏战绩", text: "3 胜 1 负 · 本场 MVP", priv: false },
      { k: "ip", label: "ipconfig 窗口", text: "IPv4 地址: 192.168.1.23", priv: true, mono: true },
      { k: "addr", label: "快递弹窗", text: "收货地址：星河路 88 号 3 栋 502", priv: true },
      { k: "phone", label: "顶部短信通知", text: "手机号 138-6601-5621 验证码 492810", priv: true, mono: true },
    ];
    const wait = !!S.sub.wait;
    const doneAll = ["ip", "addr", "phone"].every((k) => T.picked.includes(k));
    const sec = +st.time || 15;
    const left = wait ? sec : Math.max(0, Math.ceil(((S.sub.startAt || G.now()) + sec * 1000 - G.now()) / 1000));
    M.innerHTML = head(st, "15 秒极速打码挑战") +
      `<div class="trk-goal-s">${G.ic("bolt")} <b>快速挑战：</b>下面这张准备发到游戏群的截图里藏着 <b>3 处隐私</b>，点一下它们立刻贴上马赛克！<span class="mk-cnt" id="mkCnt">${wait ? "准备 · " + sec + "s" : doneAll ? G.ic("check") + " 全部保护" : left + "s"}</span></div>` +
      (wait
        ? `<div class="mk-card-s"><div class="mk-sh"><span>💬 班级游戏求助群（48）</span><small>准备开始</small></div>
            <div class="mk-wait-s">${G.ic("bolt")}<h3>手放在鼠标上，准备开赛！</h3><p>等老师喊开始，截图立刻亮出。<br>在 <b class="y">${sec} 秒</b> 内点出 <b class="y">3 处敏感隐私</b> 打码！</p></div></div>`
        : `<div class="mk-card-s"><div class="mk-sh"><span>💬 班级游戏求助群（48）</span><small>已打码 <b class="y">${T.picked.length}</b> / 3</small></div>
        <div class="mk-list">${ITEMS.map((it) => {
          const on = T.picked.includes(it.k);
          return `<button type="button" class="mk-item ${on ? "censored" : ""} ${T.bad === it.k ? "shake" : ""}" data-mk="${it.k}">
            <span class="mki-l">${it.label}</span>
            <span class="mki-v ${it.mono ? "mono" : ""}">${on ? "■ 已打码保护 ■" : it.text}</span>
            <em class="mki-b">${on ? G.ic("check") + " 已打码" : "点我打码"}</em>
          </button>`;
        }).join("")}</div></div>`) +
      (T.tip && !wait ? `<div class="msg ${doneAll ? "ok" : "think"}">${T.tip}</div>` : "") +
      (doneAll ? done(true, `${G.ic("check")} 隐私守护达成！<br>发截图前一定要给 <b class="y">IP 地址、家庭住址、手机号/验证码</b> 打码！`) : "") + footTip();
    if (wait) return;
    M.querySelectorAll("[data-mk]").forEach((b) => (b.onclick = async () => {
      if (doneAll || lockedNow()) return;
      const k = b.dataset.mk, it = ITEMS.find((x) => x.k === k);
      if (!it || T.picked.includes(k)) return;
      if (!it.priv) {
        T.miss++; T.bad = k; T.tip = `${G.ic("bulb")} 「${it.label}」只是公开昵称或战绩，不算隐私，不用打码～`;
        api.rerenderTask(st); setTimeout(() => { T.bad = ""; }, 400);
        return;
      }
      T.picked.push(k); T.bad = "";
      if (navigator.vibrate) navigator.vibrate(35);
      const allNow = ["ip", "addr", "phone"].every((x) => T.picked.includes(x));
      T.tip = allNow ? `${G.ic("check")} 啪！3 处敏感隐私全部打码完毕！` : `${G.ic("check")} 漂亮！「${it.label}」已打码，还有 ${3 - T.picked.length} 处！`;
      api.rerenderTask(st);
      const r = await submit(st, { picked: T.picked.slice(), miss: T.miss, done: allNow });
      if (r && r.ok === 1) {
        S.myAns = { a: { picked: T.picked.slice() }, ok: 1, gain: r.gain };
        if (r.gain) toast("极速打码完成！+" + r.gain + " 分");
      }
    }));
  });

  Reg.studentTasks.register("ipv6", (st, M, api) => {
    const { S, L, PID, head, done, footTip, finished, lockedNow, submit, toast, feedback } = api;
    const ci = G.culpritInfo(S && S.culprit);
    const rev = S.sub.revealed, mine = S.myAns, opts = st.opts.split("|").map((o) => { const [n, a] = o.split(" "); return { n, a }; });
    const full = ci.full.split(":");
    if (L.v6 && L.v6.culprit !== ci.id) L.v6 = null;
    const T = (L.v6 = L.v6 || { culprit: ci.id, g: full.slice(), merged: false, trap: "", badKey: "" });
    const strip = (x) => x.replace(/^0+(?=.)/, "");
    const left0 = T.g.filter((x) => strip(x) !== x).length;
    const zeroRun = T.g.map((x, i) => i).filter((i) => T.g[i] === "0");
    const stage = left0 ? 1 : !T.merged ? 2 : 3;
    const zFirst = zeroRun[0], zLast = zeroRun[zeroRun.length - 1];
    const now = T.merged ? T.g.slice(0, zFirst).join(":") + "::" + T.g.slice(zLast + 1).join(":") : T.g.join(":");
    const cols = (a) => { const [l, r] = a.split("::"); const L2 = l.split(":"), R = r ? r.split(":") : []; const out = [...L2, "::"]; for (let i = 0; i < 4 - R.length; i++) out.push(""); return out.concat(R); };
    const pick = mine ? +mine.a.choice : 0, ans = ci.ans;
    const judged = S.free && mine && mine.ok !== null && mine.ok !== undefined;
    const trap = ci.traps || [];
    const stepBar = `<div class="simprog">${["去掉开头的 0", "合并成 ::", "和手机对比"].map((t, i) => `<span class="${stage > i + 1 ? "done" : stage === i + 1 ? "cur" : ""}">${stage > i + 1 ? G.ic("check") : i + 1} ${t}</span>`).join("<i></i>")}</div>`;
    const guide = stage === 1 ? `<div class="v6guide"><b>第 1 步：</b>请自己判断——点击每一组里<b class="r">可以省略的 0</b>（每组开头和末尾都有 0，点错了会亮红灯！）<div class="v6ex"><span class="mono">0DB8 → DB8</span><span class="mono">0800 → 800</span><span class="mono">0000 → 0</span></div></div>`
      : stage === 2 ? `<div class="v6guide"><b>第 2 步：</b>请找出可以合并成 <b class="mono y">::</b> 的<b class="y">连续全 0</b> 的组，点一下它们完成简写（一个地址里 :: 只能用一次）</div>`
      : `<div class="v6guide ok"><b>第 3 步：</b>简写完成！把它和下面三部手机的地址<b class="y">一组一组</b>对比，选出完全一样的那一部${S.free ? "" : "（老师公布前可以改）"}</div>`;
    const grp = T.g.map((x, i) => {
      if (T.merged && zeroRun.includes(i)) return i === zFirst ? `<span class="m">::</span>` : null;
      const cut = full[i].length - x.length;
      if (stage === 1) {
        const chars = [...x].map((ch, idx) => `<span class="v6ch ${ch === "0" ? "z0" : ""} ${T.badKey === `${i}-${idx}` ? "trap-bad" : ""}" data-gi="${i}" data-ci="${idx}">${ch}</span>`).join("");
        return `<span class="v6grp">${cut ? `<del>${full[i].slice(0, cut)}</del>` : ""}${chars}</span>`;
      }
      return `<span data-g="${i}" class="${stage === 2 ? "v6grp-s2 can" : ""} ${T.badKey === `g-${i}` ? "trap-bad" : ""}">${cut ? `<del>${full[i].slice(0, cut)}</del>` : ""}${x}</span>`;
    }).filter((x) => x !== null).join(`<b class="sep">:</b>`);
    const optCls = (i) => (rev ? (i === ans ? "ok" : i === pick ? "no" : "") : i === pick ? (judged ? (mine.ok ? "ok" : "no") : "sel") : "");
    let msg = "";
    if (rev) msg = done(pick === ans, (pick ? (pick === ans ? `${G.ic("check")} 锁定真凶！${mine && mine.gain ? " +" + mine.gain + " 分" : ""}` : `${G.ic("x")} 你选了 ${G.esc(opts[pick - 1].n)}，正确答案是 <b class="y">${G.esc(ci.name)}</b>`) : `你没有作答。正确答案是 <b class="y">${G.esc(ci.name)}</b>`) + `<div class="qexpS">注册地址简写后是 <b class="mono y">${ci.short}</b>，和 ${G.esc(ci.name)} 的手机完全一致。<br>${trap.filter(Boolean).join("<br>")}</div>`);
    else if (judged) msg = done(mine.ok === 1, mine.ok === 1 ? G.ic("check") + " 锁定真凶！" : "不对，再一组一组比一比");
    else if (!S.sub.wait && pick) msg = `<div class="msg think">已选 <b class="y">${G.esc(opts[pick - 1].n)}</b>。老师公布答案前，你还可以改</div>`;
    M.innerHTML = head(st, "决定性证据：哪部手机注册了假账号？") + stepBar + `<div class="card"><div class="stpT">注册记录（全写） <span class="v6tm" id="v6t"></span></div>
      <div class="v6g mono">${grp}</div>${T.trap ? `<div class="v6trap">${G.ic("warn")} ${T.trap}</div>` : ""}${guide}
      ${stage === 3 ? `<p class="mono v6now">${G.esc(now)}</p>` : ""}</div>
      <div class="v6opts">${stage === 3 ? `<div class="v6o mine"><span class="nm">你的简写</span><span class="cols mono">${cols(now).map((c) => `<i>${c}</i>`).join("")}</span></div>` : `<p class="small">做完上面两步再对比更容易；也可以直接选</p>`}
        ${G.shuffleOrder(opts.length, (PID || "") + ":" + ScriptParser.stepKey(st)).map((origIdx) => { const o = opts[origIdx]; return `<button class="v6o ${optCls(origIdx + 1)}" data-i="${origIdx + 1}"><span class="nm">${G.esc(o.n)}</span><span class="cols mono">${cols(o.a).map((c) => `<i>${c}</i>`).join("")}</span></button>`; }).join("")}</div>
      ${msg}` + (S.sub.wait ? footTip() : "");
    api.updateTimers(st);
    const badTrap = (key, text) => {
      T.badKey = key; T.trap = text;
      if (navigator.vibrate) navigator.vibrate(40);
      api.rerenderTask(st);
      setTimeout(() => { if (T.badKey === key) T.badKey = ""; }, 450);
    };
    if (stage === 1) {
      M.querySelectorAll("[data-gi]").forEach((el) => (el.onclick = () => {
        const i = +el.dataset.gi, idx = +el.dataset.ci, x = T.g[i], ch = x[idx];
        if (ch !== "0") return badTrap(`${i}-${idx}`, `「<b>${ch}</b>」不是 0，不能省略！`);
        const maxLead = x.length - strip(x).length;
        if (idx < maxLead) { T.g[i] = x.slice(idx + 1); T.trap = ""; T.badKey = ""; return api.rerenderTask(st); }
        if (/^0+$/.test(x)) return badTrap(`${i}-${idx}`, `这一组全是 0，必须至少保留 <b>1 个 0</b>（不能全删空）！`);
        const isTail = /^0+$/.test(x.slice(idx));
        return badTrap(`${i}-${idx}`, isTail ? `<b>末尾的 0 不能去掉！</b>如果删掉它，${x} 的数值就完全变了！` : `<b>中间的 0 不能去掉！</b>只有每组最开头的 0 才能省略！`);
      }));
    } else if (stage === 2) {
      M.querySelectorAll("[data-g]").forEach((g) => (g.onclick = () => {
        const i = +g.dataset.g;
        if (zeroRun.includes(i)) { T.merged = true; T.trap = ""; T.badKey = ""; return api.rerenderTask(st); }
        return badTrap(`g-${i}`, `这一组是 <b>${T.g[i]}</b>（不是 0），只有<b>连续全是 0</b> 的组才能合并成 :: ！`);
      }));
    }
    M.querySelectorAll("button.v6o").forEach((b) => (b.onclick = async () => {
      if (rev) return; if (S.free && finished()) return;
      if (lockedNow()) return toast(S.sub.wait ? "先想一想，等老师开放作答" : "作答已锁定");
      const c = +b.dataset.i; if (c === pick && !S.free) return;
      const r = await submit(st, { choice: c }); if (!r) return;
      S.myAns = { a: { choice: c }, ok: r.saved ? null : r.ok, tries: r.tries };
      if (r.saved) toast(`已选 ${opts[c - 1].n}，公布前可以改`);
      else if (r.ok === 1) feedback(true, "看招！", `+${r.gain} 分`);
      else feedback(false, "不对！", "再一组一组比一比……");
      api.rerenderTask(st);
    }));
  });

  /* ---------------- 2. 第 1 话课前大厅插件（已修复 NUL 字节正则与全局依赖） ---------------- */
  Reg.lobbyPacks.register("ep01", {
    storyHtml: `<div><p class="lb-paper">昨晚「星光直播夜」突然弹出<b class="r">假停课通知</b>，全校炸锅！直播部技术员<b>陈鹿鸣</b>被指控，几分钟后第 3 法庭正式开庭。你们是江明辨律师请来的<b class="y">见习侦探</b>，要用 IP 地址的知识帮他找出真相。</p>
      <h3 style="margin-top:14px">${G.ic("bulb")} 玩法小贴士</h3>
      <p class="lb-tip">开课后大屏和你的电脑会<b>同步播剧</b>，看到“<b class="r">侦探行动</b>”横幅再动手；忘了规则或要查二进制，点右上角<b class="y">证物册</b>和<b class="y">进制转换器</b>，不扣分！</p></div>
      <div><h3>${G.ic("users")} 登场角色</h3>
        <div class="lb-cast">${[["jiang", "normal", "江明辨", "辩护律师"], ["su", "happy", "苏小网", "网络工程师"], ["yan", "smirk", "严定论", "检察官"], ["chen", "normal", "陈鹿鸣", "被告"]].map((c) => `<div><img src="assets/sprites/${c[0]}_${c[1]}.webp" alt=""><b>${c[2]}</b><small>${c[3]}</small></div>`).join("")}
          <div class="lb-mys"><img src="assets/sprites/zheng_normal.webp" alt=""><b>？？？</b><small>神秘专家证人</small></div></div>
        <p class="lb-mt">平时从不露面的顶尖网络专家，关键时刻才会空降法庭，口头禅是“数据不会说谎”。</p></div>`,
    matchPairs: [
      ["门牌号", "找到小区里的哪一户人家"],
      ["学号", "找到年级里的哪一位同学"],
      ["快递单号", "找到仓库里的哪一个包裹"],
      ["车牌号", "找到路上的哪一辆车"],
      ["IP 地址", "找到网络里的哪一台设备"],
    ],
    typeItems: [
      ["cmd", "打开命令提示符的命令"],
      ["ipconfig", "查看本机 IP 的命令（中间没有空格）"],
      ["192.168.1.23", "IP 地址：数字之间是英文的“.”"],
      ["10.129.12.18", "咱们机房的地址长这样"],
      ["255.255.255.0", "这是子网掩码——它不是你的 IP 哦"],
    ],
    convQuestions: [
      { q: "把二进制位格切到 <b class='mono'>00001010</b>，十进制是？", o: ["10", "8", "1010", "2"], a: "10" },
      { q: "在十进制里输入 <b>15</b>，十六进制显示什么？", o: ["15", "E", "F"], a: "F" },
      { q: "输入神秘数字 <b>203</b>，它的 8 位二进制开头是？", o: ["0 开头", "10 开头", "110 开头"], a: "110 开头" },
    ],
    hasTerm: true,
    hasConv: true,
  });
})();
