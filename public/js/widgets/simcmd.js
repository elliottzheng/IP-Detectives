/* ===================== 跨话可复用工具组件：仿真电脑命令行（机房禁用 CMD 时用） ===================== */
window.SimCmd = (() => {
  const st = { stage: 0, lines: [], typed: "", run: "", fails: 0, hist: [], hi: -1, ran: false, ip: "", msg: "", okBy: {}, runMsg: "", key: "" };
  const PROMPT = "C:\\Users\\student>";
  let opt = null;
  const okNow = () => !!(opt && st.okBy[opt.key || "x"]);
  const esc = (t) => G.esc(t);
  const hex4 = (n) => (n >>> 0).toString(16).slice(-4).padStart(4, "0");

  function v6(ip) {
    let h = 2166136261;
    for (const c of ip) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    const a = [h, Math.imul(h, 31) ^ 0x5bd1, Math.imul(h, 131) ^ 0x9e37, Math.imul(h, 7) ^ 0x3c6e];
    return "fe80::" + a.map((x) => hex4(x).replace(/^0+(?=.)/, "")).join(":") + "%" + (10 + (h >>> 28));
  }

  function ipconfig(ip) {
    const o = ip.split("."), gw = o.length === 4 ? o.slice(0, 3).join(".") + ".254" : "";
    return [
      "", "Windows IP 配置", "", "",
      "以太网适配器 以太网:", "",
      "   连接特定的 DNS 后缀 . . . . . . . :",
      "   本地链接 IPv6 地址. . . . . . . . : " + v6(ip),
      "   IPv4 地址 . . . . . . . . . . . . : " + ip,
      "   子网掩码  . . . . . . . . . . . . : 255.255.255.0",
      "   默认网关. . . . . . . . . . . . . : " + gw, "",
      "以太网适配器 VMware Network Adapter VMnet8:", "",
      "   连接特定的 DNS 后缀 . . . . . . . :",
      "   IPv4 地址 . . . . . . . . . . . . : 192.168.56.1",
      "   子网掩码  . . . . . . . . . . . . : 255.255.255.0",
      "   默认网关. . . . . . . . . . . . . :", "",
    ];
  }

  function exec(cmd, ip) {
    const c = cmd.trim(), k = c.toLowerCase().replace(/\s+/g, " ");
    st.lines.push(PROMPT + cmd);
    if (!c) return;
    if (k === "ipconfig" || k.startsWith("ipconfig ")) { st.fails = 0; st.lines.push(...ipconfig(ip)); st.ran = true; return; }
    if (k === "cls") { st.lines = []; return; }
    if (k === "cmd") { st.lines.push("（你已经在命令提示符里了，现在输入 ipconfig 再按回车）", ""); return; }
    st.fails++;
    const tip = /^ip ?con/.test(k) && k.includes(" ") ? "提示：ipconfig 中间没有空格。" : /[^\x00-\x7f]/.test(c) ? "提示：先按 Shift 切换到英文，再输入 ipconfig。" : "提示：输入 ipconfig 再按回车。";
    st.lines.push(`'${c.split(" ")[0]}' 不是内部或外部命令，也不是可运行的程序`, "或批处理文件。", tip, "");
  }

  const step = () => (okNow() ? 5 : st.ran ? 4 : st.stage + 1);
  const GUIDE = {
    1: [`点下面闪烁的按钮，模拟按下键盘上的 <b class="y">Win + R</b>`, "真实电脑上：左手按住左下角印着窗户标志的 Win 键，右手点一下 R"],
    2: [`在“运行”框里输入 <b class="g mono">cmd</b>，再按 <b>回车</b>`, "cmd 会打开黑色的“命令提示符”窗口"],
    3: [`在黑色窗口里输入 <b class="g mono">ipconfig</b>，再按 <b>回车</b>`, "先切换到英文；ipconfig 中间没有空格"],
    4: [`在结果里找到“以太网适配器 以太网”下面的 <b class="y">IPv4 地址</b>，抄到最下面的框里`, "子网掩码、默认网关、VMware 虚拟网卡都不是"],
    5: [`完成！你查到了这台电脑的 IP 地址`, ""],
  };

  function screen() {
    if (st.stage === 0) return `<div class="sm-desk"><button class="sm-wr pulse" id="smWR"><span class="sm-k">${G.winKey()}</span><b>+</b><span class="sm-k">R</span></button><p>点我 = 按下 Win + R</p></div>`;
    if (st.stage === 1) return `<div class="sm-desk"><div class="sm-run"><div class="sm-rt">运行<span id="smRunX">×</span></div><div class="sm-rb"><p>Windows 将根据你所输入的名称，为你打开相应的程序、文件夹、文档或 Internet 资源。</p>
      <label>打开(O)：<input class="mono pulse" id="smRun" autocomplete="off" spellcheck="false" value="${esc(st.run)}"></label><div class="sm-rm">${st.runMsg}</div>
      <div class="sm-rbtn"><button id="smOk">确定</button><button id="smNo">取消</button></div></div></div></div>`;
    return `<div class="sm-win"><div class="sm-wt">${G.ic("terminal")} 命令提示符<span class="sm-x" id="smCmdX" title="关闭">×</span></div>
      <div class="sm-body mono" id="smBody"><div>Microsoft Windows [版本 10.0.19045]</div><div>(c) Microsoft Corporation。保留所有权利。</div><div>&nbsp;</div>${st.lines.map((l) => `<div>${esc(l) || "&nbsp;"}</div>`).join("")}<div class="sm-cur">${esc(PROMPT)}<input class="mono ${st.ran ? "" : "pulse-c"}" id="smIn" autocomplete="off" spellcheck="false" value="${esc(st.typed)}"></div></div></div>`;
  }

  function draw(focus) {
    const box = document.getElementById("simModal"); if (!box) return;
    const n = step(), g = GUIDE[n];
    box.innerHTML = `<div class="sm-pan"><div class="sm-h"><b>${G.ic("terminal")} ${esc(opt.title || "仿真电脑 · 查出本机 IP 地址")}</b><span class="sm-note">机房的命令提示符被禁用了，在这台仿真电脑上做一样的操作</span><button class="sm-close" id="smClose">${G.ic("x")} 关闭</button></div>
      <div class="sm-steps">${["按 Win+R", "输入 cmd", "输入 ipconfig", "找到 IPv4 地址"].map((t, i) => `<span class="${n > i + 1 ? "done" : n === i + 1 ? "cur" : ""}">${n > i + 1 ? G.ic("check") : i + 1} ${t}</span>`).join("<i></i>")}</div>
      <div class="sm-guide ${n === 5 ? "ok" : ""}"><span class="sm-n">${n === 5 ? G.ic("check") : "第 " + n + " 步"}</span><div><div class="sm-g1">${g[0]}</div>${g[1] ? `<div class="sm-g2">${g[1]}</div>` : ""}</div></div>
      <div class="sm-screen">${screen()}</div>
      <div class="sm-foot ${n >= 4 ? "" : "dim"}"><label>${G.ic("search")} IPv4 地址：<input class="mono ${n === 4 ? "pulse" : ""}" id="smIp" placeholder="${n >= 4 ? "照着上面的结果抄" : "先完成前 3 步"}" value="${esc(st.ip)}" ${n >= 4 && !okNow() ? "" : "disabled"} inputmode="decimal"></label>
        <button class="btn green sm" id="smSub" ${n >= 4 && !okNow() ? "" : "disabled"}>提交核验</button>${okNow() ? `<button class="btn sm" id="smDone">完成，关闭</button>` : ""}<div class="sm-msg">${st.msg}</div></div></div>`;
    const $ = (id) => document.getElementById(id);
    $("smClose").onclick = close; if ($("smDone")) $("smDone").onclick = close;
    if ($("smWR")) $("smWR").onclick = () => { st.stage = 1; st.runMsg = ""; draw(true); };
    if ($("smRun")) {
      const inp = $("smRun");
      const go = () => {
        const v = inp.value.trim().toLowerCase(); st.run = inp.value;
        if (v === "cmd" || v === "cmd.exe") { st.stage = 2; st.run = ""; st.runMsg = ""; return draw(true); }
        st.runMsg = !v ? "先输入 cmd" : /ipconfig/.test(v) ? "ipconfig 要在下一步的黑色窗口里输入。现在先输入 <b>cmd</b>，打开命令提示符" : "Windows 找不到“" + esc(inp.value.trim()) + "”。请输入 <b>cmd</b>";
        draw(true);
      };
      inp.oninput = () => (st.run = inp.value);
      inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } else if (e.key === "Escape") { st.stage = 0; draw(); } };
      $("smOk").onclick = go; $("smNo").onclick = $("smRunX").onclick = () => { st.stage = 0; draw(); };
      if (focus !== false) setTimeout(() => inp.focus(), 30);
    }
    if ($("smIn")) {
      const body = $("smBody"), inp = $("smIn");
      body.scrollTop = body.scrollHeight;
      body.onclick = () => { if (!window.getSelection().toString()) inp.focus(); };
      $("smCmdX").onclick = () => { st.stage = 0; st.typed = ""; draw(); };
      inp.oninput = () => (st.typed = inp.value);
      inp.onkeydown = (e) => {
        if (e.key === "Enter") { e.preventDefault(); const v = inp.value; if (v.trim()) st.hist.push(v); st.hi = -1; st.typed = ""; exec(v, opt.ip); draw(!st.ran); if (st.ran && $("smIp")) setTimeout(() => $("smIp").focus(), 30); }
        else if (e.key === "ArrowUp" && st.hist.length) { e.preventDefault(); st.hi = st.hi < 0 ? st.hist.length - 1 : Math.max(0, st.hi - 1); inp.value = st.typed = st.hist[st.hi]; }
        else if (e.key === "ArrowDown" && st.hi >= 0) { e.preventDefault(); st.hi = Math.min(st.hist.length, st.hi + 1); inp.value = st.typed = st.hist[st.hi] || ""; }
      };
      if (focus) setTimeout(() => inp.focus(), 30);
    }
    if ($("smIp")) {
      const ipIn = $("smIp");
      ipIn.oninput = () => { const v = G.cleanIP(ipIn.value); if (v !== ipIn.value) ipIn.value = v; st.ip = v; };
      ipIn.onkeydown = (e) => { if (e.key === "Enter") $("smSub").click(); };
      $("smSub").onclick = async () => {
        const cur = G.cleanIP(ipIn.value);
        st.ip = cur; if (ipIn.value !== cur) ipIn.value = cur;
        if (!cur) return ipIn.focus();
        const r = (await opt.onSubmit(cur)) || {};
        st.msg = r.html || "";
        if (r.ok && r.kind !== "diff") st.okBy[opt.key || "x"] = true;
        draw(false);
        if (opt.onChange) opt.onChange();
      };
    }
  }

  function open(o) {
    const k0 = opt && opt.key; opt = Object.assign({}, opt, o || {}); if (opt.key !== k0) st.msg = "";
    let box = document.getElementById("simModal");
    if (!box) { box = document.createElement("div"); box.id = "simModal"; document.body.appendChild(box); }
    box.classList.remove("hide"); document.body.classList.add("smOpen");
    draw(true);
  }
  function close() { const b = document.getElementById("simModal"); if (b) b.classList.add("hide"); document.body.classList.remove("smOpen"); if (opt && opt.onChange) opt.onChange(); }
  function launcher(el, o) {
    const k0 = opt && opt.key; opt = Object.assign({}, opt, o); if (opt.key !== k0) st.msg = "";
    el.innerHTML = `<div class="sm-launch ${okNow() ? "ok" : ""}"><button class="sm-lb ${okNow() ? "" : "pulse"}" type="button">${G.ic("terminal")} ${okNow() ? "已完成，点这里再看一遍" : st.ran || st.stage ? "继续：打开仿真电脑" : "点这里，打开仿真电脑"}</button>
      <p>${okNow() ? `查到的 IP：<b class="mono y">${esc(st.ip)}</b>` : "会弹出一个大窗口，跟着窗口上方的提示一步一步做"}</p></div>`;
    el.querySelector(".sm-lb").onclick = () => open(o);
  }
  function markDone(key, ip) { st.okBy[key || "x"] = true; if (ip) st.ip = ip; }
  return { launcher, open, close, markDone, get isOpen() { const b = document.getElementById("simModal"); return !!b && !b.classList.contains("hide"); }, get done() { return okNow(); } };
})();
