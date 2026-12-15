/* ===================== 第 1 话 · 大屏专属插件（讲解页 / 任务面板 / E14-E15共存 / 第2话彩蛋） ===================== */
(function () {
  const Reg = window.CourtReg;
  if (!Reg) return;

  function pathsFig(only) {
    return `<div class="paths">
      <div class="path a"><div class="pl">路径 A：如果被告<b>在家</b>发弹幕</div><div class="row">
        <div class="nd">${G.ic("laptop")}<small>陈家电脑</small><b class="mono">192.168.1.23</b></div><i class="ar"></i>
        <div class="nd rt">${G.ic("router")}<small>家用路由器</small><b class="y">变身公用地址</b></div><i class="ar"></i>
        <div class="nd">${G.ic("globe")}<small>互联网</small><b class="mono g">203.0.113.57</b></div><i class="ar"></i>
        <div class="nd">${G.ic("tv")}<small>学校演播室服务器</small></div></div>
        <p>服务器只能看到“公用地址”，<b class="r">绝对看不到 192.168.1.23！</b></p></div>
      ${only === "a"
        ? `<div class="path b qm"><div class="pl">可是……日志里<b>偏偏</b>记下了 192.168.1.23</div><div class="row"><div class="nd">${G.ic("laptop")}<small>？？？</small><b class="mono">192.168.1.23</b></div><i class="ar long"><span>？？？</span></i><div class="nd">${G.ic("tv")}<small>学校演播室服务器</small></div></div>
          <p>什么情况下，服务器能<b class="y">直接看到</b>私有地址？</p></div></div>`
        : `<div class="path b"><div class="pl">路径 B：如果发弹幕的设备<b>在学校内部</b></div><div class="row">
          <div class="nd">${G.ic("laptop")}<small>演播室内部电脑</small><b class="mono">192.168.1.23</b></div><i class="ar long"><span>直连内部网 · 不用转换</span></i>
          <div class="nd">${G.ic("tv")}<small>学校演播室服务器</small></div></div>
          <p>同一内部网无需转换，服务器<b class="g">直接记下 192.168.1.23！</b></p></div></div>`}`;
  }
  window.pathsFig = pathsFig;

  const bulbRow = (v, mark) => `<div class="bits">${[128, 64, 32, 16, 8, 4, 2, 1].map((w, i) => `<div class="bit"><div class="bulb ${(v >> (7 - i)) & 1 ? "on" : ""} ${mark && i < mark ? "mk" : ""}">${(v >> (7 - i)) & 1}</div><small>${w}</small></div>`).join("")}</div>`;

  /* ---------------- 1. 讲解页插件 ---------------- */
  Reg.stageSlides.register("binary", (s) => {
    const oc = s.ip.split("."), col = ["#41b6ff", "#3cf06e", "#ff4d4d", "#fff"];
    return {
      html: `<h2>点分十进制 ⇄ 32 位二进制</h2><div style="text-align:center;margin-top:32px">${oc.map((o, i) => `<div class="oct" style="animation:fadeUp .35s ${i * 0.16}s both"><div class="d" style="color:${col[i]}">${o}</div><div class="bin" style="color:${col[i]}">${G.bin8(o)}</div></div>`).join('<span style="font-size:84px;font-weight:900">.</span>')}</div>
        <p style="text-align:center;font-size:34px;margin-top:50px;line-height:1.7">IPv4 地址 = <b class="y">32 位</b>二进制 = 4 段 × 每段 <b class="y">8 位</b><br>为了方便人看，写成 4 个十进制数，用“.”隔开 —— <b class="g">点分十进制</b></p>`,
    };
  });

  Reg.stageSlides.register("compare", (s, ctx) => {
    const STATE = ctx.state;
    const pip = (STATE && STATE.settings.publicIp) || "";
    const real = (STATE && STATE.roomIps) || [];
    const base = ctx.roomIp();
    const pref = base.split(".").length === 4 ? base.split(".").slice(0, 3).join(".") : "10.129.12";
    const list = real.slice();
    if (list.length < 8) {
      for (const h of [11, 12, 15, 18, 21, 24, 29, 33, 38, 42]) {
        const cand = `${pref}.${h}`;
        if (!list.includes(cand)) list.push(cand);
        if (list.length >= 10) break;
      }
      if (base.split(".").length === 4 && !list.includes(base)) list[0] = base;
      list.sort((a, b) => (+a.split(".")[3] || 0) - (+b.split(".")[3] || 0));
    }
    const chips = list.slice(0, 10).map((ip, i) => {
      const p = ip.split(".");
      const txt = p.length === 4 ? `${p.slice(0, 3).join(".")}.<b>${p[3]}</b>` : ip;
      return `<div class="cmp-chip mono" style="animation-delay:${(i * 0.05).toFixed(2)}s">${txt}</div>`;
    }).join("");
    const totalN = STATE && STATE.joined > 1 ? STATE.joined : 0;
    const more = real.length > 10 ? `<div class="cmp-more">… 以及机房其余 ${real.length - 10} 台电脑</div>` : "";
    return {
      html: `<h2>${G.ic("search")} 外面看到的我们，是什么地址？</h2><div class="cmp cmp-many">
        <div class="c in many"><small>机房电脑 · ipconfig（很多个）</small><div class="cmp-ips">${chips}</div>${more}<span>${totalN ? `全班 <b class="y">${totalN}</b> 台电脑 · ` : ""}每台都不一样！</span></div>
        <div class="vs cmp-vs2"><b>➜</b><small>出门上网<br>多 → 1</small></div>
        <div class="c out one"><small>IP 查询网站 · 外面看到的（只有 1 个）</small><div class="cmp-badge">全班唯一 1 个</div><b class="mono">${pip || "（学校公网地址）"}</b><span>全班 <b class="y">${totalN || "几十"}</b> 台电脑，出门全是这 <b>1</b> 个！</span></div></div>
        <p class="cmp-q">机房里这么多不同的地址，出门上网，怎么全变成了<b class="r">同一个地址</b>？</p>`,
    };
  });

  Reg.stageSlides.register("nat", (s, ctx) => {
    const STATE = ctx.state;
    return {
      html: `<h2>教室号 = 私有地址　·　学校大门门牌 = 公用地址</h2><div class="school">
        <div class="campus"><div class="cp-h">${G.ic("house")} 学校内部网</div>
          <div class="rooms">${["机房 10.129.12.18", "机房 10.129.12.25", "办公室 10.129.30.6", "演播室 192.168.1.23"].map((r, i) => `<div class="room" style="animation-delay:${0.3 + i * 0.2}s">${G.ic(i === 3 ? "tv" : "laptop")}<span><small>${r.split(" ")[0]}</small><b class="mono">${r.split(" ")[1]}</b></span></div>`).join("")}</div>
          <div class="gate">${G.ic("router")}<b>大门 · 路由器</b><small>出门要<b class="y">换门牌</b></small></div></div>
        <div class="road"><div class="pk2 mono">10.129.12.18</div><div class="pk3 mono">${(STATE && STATE.settings.publicIp) || "公用地址"}</div></div>
        <div class="net">${G.ic("globe")} 互联网<small>只看得到<br><b class="g">大门门牌</b></small></div></div>
        <div class="rules3"><div><b class="b">教室号 = 私有地址</b>：国际组织划出 3 块<b class="y">免费内部号段</b>（10.x.x.x、172.16~31.x.x、192.168.x.x），学校、家里内部随便用、<b class="y">随便重复</b>。<small>号段不用背，已存进 E2 字典！</small></div>
          <div><b class="g">大门门牌 = 公用地址</b>：在互联网中使用，由专门机构统一分配，<b class="y">全网唯一</b>。</div>
          <div><b class="r">核心规则</b>：内部设备出门上网，必须经过路由器把“教室号”<b class="y">转换成</b>“大门门牌”——外面的网站<b class="r">绝对看不到</b>你的私有地址！</div></div>`,
    };
  });

  Reg.stageSlides.register("paths", (s) => ({
    html: `<h2>服务器能看到 192.168.1.23 吗？</h2>` + pathsFig(s.only),
  }));

  Reg.stageSlides.register("netbar", (s) => {
    const bits = s.ip.split(".").map(G.bin8).join(""), sp = +s.split || 24;
    return {
      html: `<h2>IP 地址 = 网络号 + 主机号</h2><div style="text-align:center;font-size:60px;font-weight:900" class="mono"><span style="color:#7aa6ff">${s.ip.split(".").slice(0, sp / 8).join(".")}</span>.<span style="color:#ff9b3d">${s.ip.split(".").slice(sp / 8).join(".")}</span></div>
        <div class="bar32">${[...bits].map((b, i) => `<i class="${i >= sp ? "h" : ""} ${(i % 8 === 7 && i < 31) ? "gap" : ""}" style="animation:fadeUp .3s ${i * 0.03}s both">${b}</i>`).join("")}</div>
        <div class="lbl32"><span class="n">◀ 网络号：锁定在哪个网络</span><span class="h">主机号：锁定里面的哪台联网设备 ▶</span></div>
        <p style="text-align:center;font-size:28px;color:#9fb6ff;margin-top:24px">电脑、手机、路由器……凡是联网的设备，都统称为<b class="y">主机</b></p>`,
    };
  });

  Reg.stageSlides.register("privates", () => ({
    html: `<h2>${G.ic("house")} 私有地址的三段免费号段</h2>
      <div class="pv-grid" data-hl="0">
        <div class="pv-col" data-c="1"><div class="pv-ic">${G.ic("laptop")}</div><div class="pv-rng mono">10.x.x.x</div><div class="pv-ex">咱们机房 <b>10.129.12.x</b></div><div class="pv-d">大单位、学校常用</div></div>
        <div class="pv-col" data-c="2"><div class="pv-ic">${G.ic("router")}</div><div class="pv-rng mono">172.16~31.x.x</div><div class="pv-ex">公司、单位内网</div><div class="pv-d">注意：第二段只在 <b>16 ~ 31</b> 之间</div></div>
        <div class="pv-col" data-c="3"><div class="pv-ic">${G.ic("house")}</div><div class="pv-rng mono">192.168.x.x</div><div class="pv-ex">家里路由器 <b>192.168.1.x</b></div><div class="pv-d">家庭最常用</div></div>
      </div>
      <div class="pv-foot">${G.ic("bulb")} 看到这三种开头，就是<b class="b">私有地址</b>；其他的大多是<b class="g">公用地址</b>。</div>`,
    onSideSync(panel, n) { const g = panel.querySelector(".pv-grid"); if (g) g.dataset.hl = String(n); },
  }));

  Reg.stageSlides.register("classes", () => {
    const bitsRow = (pre, n) => `<div class="ca-bits">${[...Array(32)].map((_, i) => `<i class="${i < pre.length ? "p" : i < n ? "n" : "h"} ${(i % 8 === 7 && i < 31) ? "gap" : ""}">${i < pre.length ? pre[i] : ""}</i>`).join("")}</div>`;
    const empty32 = `<div class="ca-bits ca-all">${[...Array(32)].map((_, i) => `<i class="${(i % 8 === 7 && i < 31) ? "gap" : ""}">${i + 1}</i>`).join("")}</div>`;
    return {
      html: `<div class="cls-anim" data-beat="1">
        <h2>按网络规模分三类 <small>（网络号位数 · 不用背，E8 随时查）</small></h2>
        <div class="ca-stage">
          <div class="ca-p1">${empty32}<div class="ca-sub">IPv4 一共 <b class="y">32 位</b>（分成 4 段，每段 8 位）= <b class="b">网络号</b> ＋ <b style="color:#ff9b3d">主机号</b></div></div>
          <div class="ca-row ca-a"><div class="ca-nm"><b>A 类</b><small>首位 0</small></div><div class="ca-mid">${bitsRow("0", 8)}<div class="ca-br w8"><span>网络号 <b>8 位</b> = 第 1 段</span></div></div><div class="ca-ex"><b class="mono"><em class="b">10</em>.129.12.18</b><small>咱们机房（超大型网）</small></div></div>
          <div class="ca-row ca-b"><div class="ca-nm"><b>B 类</b><small>前两位 10</small></div><div class="ca-mid">${bitsRow("10", 16)}<div class="ca-br w16"><span>网络号 <b>16 位</b> = 前 2 段</span></div></div><div class="ca-ex"><b class="mono"><em class="b">172.16</em>.5.4</b><small>中型网络</small></div></div>
          <div class="ca-row ca-c"><div class="ca-nm"><b>C 类</b><small>前三位 110</small></div><div class="ca-mid">${bitsRow("110", 24)}<div class="ca-br w24"><span>网络号 <b>24 位</b> = 前 3 段</span></div></div><div class="ca-ex"><b class="mono"><em class="b">192.168.15</em>.10</b><small>小型网络</small></div></div>
        </div>
        <div class="ca-foot"><i class="sw" style="background:#e0b020"></i>类别标志位　<i class="sw" style="background:#2d63d8"></i>网络号　<i class="sw" style="background:#d9781d"></i>主机号　<span class="ca-quick">首段速查：<b>1~126</b> 是 A · <b>128~191</b> 是 B · <b>192~223</b> 是 C</span></div>
      </div>`,
      onSideSync(panel, n) { const c = panel.querySelector(".cls-anim"); if (c) c.dataset.beat = String(Math.max(1, Math.min(4, n))); },
    };
  });

  Reg.stageSlides.register("ipv6", () => ({
    html: `<h2>IPv4 不够用了 → IPv6</h2><div class="v6cmp"><div class="v4"><h3>IPv4 · 32 位</h3><div class="num">2³² ≈ 43 亿</div><p style="font-size:26px">全球 80 多亿人，还有无数设备……早已枯竭</p></div>
      <div class="v6"><h3>IPv6 · 128 位</h3><div class="num">≈ 3.4×10³⁸</div><p style="font-size:26px">足够给地球上每一粒沙子分一个地址</p></div></div>
      <div class="v6addr">冒号十六进制：数字 0~9 + 字母 <b class="y">A~F</b>，共 <b class="y">8 组</b>，用冒号隔开<br>2001:0DB8:0000:0000:0008:0800:200C:417A</div>`,
  }));

  Reg.stageSlides.register("mindmap", () => {
    const L = [
      "<div class='root'>" + G.ic("search") + " IP 地址 —— 网络设备的数字身份</div>",
      "├ <b class='y'>IPv4</b>：32 位，点分十进制，每段 <b class='r'>0~255</b>",
      "├ <b class='g'>公用地址</b>（互联网，全网唯一）／<b class='b'>私有地址</b>（内部网，可重复）",
      "│　└ 内部网上网：私有地址 → 经路由器<b class='y'>转换</b>成公用地址",
      "├ <b class='b'>网络号</b>（锁定哪个网络）＋ <b style='color:#ff9b3d'>主机号</b>（锁定哪台联网设备）",
      "│　└ A：0… 8 位 ｜ B：10… 16 位 ｜ C：110… 24 位（两步追查）",
      "├ 同一网络中 IP <b class='r'>不可重复</b>（否则地址冲突）",
      "└ <b class='g'>IPv6</b>：128 位，冒号十六进制，可简写（去开头 0、::）",
      "　　└ 我国已建成<b class='y'>全球最大规模的 IPv6 网络</b>",
    ];
    return { html: `<h2>${G.ic("clipboard")} 结案报告</h2><div class="mm">${L.map((x, i) => `<div style="animation-delay:${i * 0.35}s">${x}</div>`).join("")}</div>` };
  });

  Reg.stageSlides.register("homework", () => ({
    html: `<h2>${G.ic("mail")} 课后委托</h2><div style="font-size:40px;line-height:2">
      <div>① 选一个领域（<b class="y">物联网 / 云计算 / 5G</b>），查资料说说 IPv6 在那里有什么优势。</div>
      <div>② （选做）用 <b class="g">ipconfig</b> 查看自己电脑的 IPv6 地址，并试着把它<b class="y">简写</b>。</div></div>`,
  }));

  Reg.stageSlides.register("trackdemo", (s, ctx) => {
    const oct = s.ip.split("."), cut = +s.cut || 24, net = oct.slice(0, cut / 8).join("."), host = oct.slice(cut / 8).join(".");
    const nets = (s.nets || "").split("|").map((x) => x.split(":")), hosts = (s.hosts || "").split("|").map((x) => x.split(":"));
    const myNet = (nets.find((n) => n[0] === net) || [, "演播室内部网"])[1], myHost = (hosts.find((x) => x[0] === host) || [, "导播电脑"])[1];
    const bits = oct.map(G.bin8).join("");
    const sayTxt = s.say || `192.168.1.23 按 24 位切开：网络号 ${net} 锁定${myNet}，主机号 ${host} 锁定${myHost}！`;
    const html = `<div class="tdemo" id="tdemo" data-st="${ctx.quiet ? 4 : 0}">
      <h2>${ctx.tag("警用追踪 · 自动演示")}<span class="mono">${s.ip}</span><small>自动演示中 · 抬头看大屏</small></h2>
      <div class="cls-strip"><b>分类速查</b><span>A 类 · 网络号 8 位（第 1 段）</span><span>B 类 · 网络号 16 位（前 2 段）</span><span>C 类 · 网络号 24 位（前 3 段）</span></div>
      <div class="td-oct mono">${oct.map((o, i) => `<span class="o${i < cut / 8 ? "n" : "h"}">${o}</span>`).join("<i>.</i>")}</div>
      <div class="td-barwrap"><div class="bar32 td-bits">${[...bits].map((b, i) => `<i class="${i < cut ? "bn" : "bh"} ${(i % 8 === 7 && i < 31) ? "gap" : ""}">${b}</i>`).join("")}</div><div class="td-cut" style="left:${(cut / 32) * 100}%"><span>${cut} 位切开</span></div></div>
      <div class="td-fly"><span class="td-pill n mono">网络号：${net}</span><span class="td-pill h mono">主机号：${host}</span></div>
      <div class="trk td-trk">
        <div class="slot2 td-s1"><small>第 1 槽 · 网络号 → 锁定网络</small><div class="td-wait"><i>？</i></div><div class="td-res"><b class="n mono">${net}</b><span>${myNet}</span></div></div>
        <i class="ar"></i>
        <div class="slot2 td-s2"><small>第 2 槽 · 主机号 → 锁定设备</small><div class="td-wait"><i>？</i></div><div class="td-res"><b class="h mono">${host}</b><span>${host} 号设备：${myHost}</span></div></div>
      </div>
      <div class="td-steps"><span data-s="1">① 按 ${cut} 位切开</span><span data-s="2">② 网络号入第 1 槽</span><span data-s="3">③ 主机号入第 2 槽</span><span data-s="4">④ 锁定${myHost}</span></div>
      <div class="td-say"><img src="${ctx.A}sprites/${s.who || "su"}_${s.face || "happy"}.webp" alt=""><div><b>${(G.CHARS[s.who || "su"] || {}).name || "苏小网"}</b><p>${G.rich(sayTxt)}</p></div></div>
    </div>`;
    return {
      html,
      afterMount(c) {
        if (c.quiet) return;
        c.clearDemoTimers();
        const who = s.who || "ma";
        const beats = [
          { st: 1, sfx: "click", text: s.say1 || "" },
          { st: 2, sfx: "popup", text: s.say2 || "" },
          { st: 3, sfx: "item", text: s.say3 || "" },
          { st: 4, sfx: null, text: s.say || "" },
        ];
        const myTok = c.nextDemoTok();
        const runBeat = (idx) => {
          if (myTok !== c.getDemoTok()) return;
          const b = beats[idx], box = document.getElementById("tdemo");
          if (!b || !box) return;
          box.dataset.st = String(b.st);
          const p = box.querySelector(".td-say p");
          if (p && b.text) p.innerHTML = G.rich(b.text);
          if (b.sfx) c.Audio2.sfx(b.sfx);
          let advanced = false;
          const next = () => {
            if (advanced || myTok !== c.getDemoTok()) return;
            advanced = true;
            if (idx + 1 < beats.length) c.pushDemoTimer(setTimeout(() => runBeat(idx + 1), 420));
          };
          const spoke = b.text ? c.Audio2.speak(ScriptParser.voiceId(who, b.text), false) : false;
          if (spoke && c.Audio2.voice) {
            const v = c.Audio2.voice, origEnd = v.onended;
            v.onended = () => { origEnd && origEnd(); next(); };
            v.onerror = () => { next(); };
            c.pushDemoTimer(setTimeout(next, Math.max(4800, b.text.length * 220)));
          } else {
            c.pushDemoTimer(setTimeout(next, Math.max(2600, (b.text || "").length * 140)));
          }
        };
        c.pushDemoTimer(setTimeout(() => runBeat(0), 450));
      },
    };
  });

  /* ---------------- 2. E14 / E15 侧边同屏共存钩子 ---------------- */
  Reg.addSideKeepHook({
    match(step) { return step && step.t === "evidence" && (step.id === "E14" || step.id === "E15"); },
    render(step, { script, state, panel }) {
      const e = G.evOf(script, step.id, state);
      if (!e) return;
      const ci = G.culpritInfo(state && state.culprit);
      panel.className = "side";
      panel.classList.remove("hide");
      document.body.classList.add("sideChar");
      const extraHtml = step.id === "E14"
        ? `<div class="ev-side-v6 mono"><small>注册来源 IPv6 地址（128 位 · 8 组十六进制）</small><b>${ci.full}</b></div>`
        : `<div class="ev-side-v6 mono"><small>导播间三部手机的简写 IPv6 地址</small><div class="ev-side-list"><div><b>钱多多</b>：2001:DB8::8:80:200C:417A</div><div><b>金一帆</b>：2001:DB8::8:800:200C:417A</div><div><b>孙小雨</b>：2001:DB8::800:200C:417A</div></div></div>`;
      panel.innerHTML = `<div class="ev-side"><h2><span class="tag">${G.ic(e.icon)} 证物 ${e.id}</span>${e.name}</h2><p class="ev-side-d">${G.rich(e.desc)}</p>${extraHtml}</div>`;
    },
  });

  /* ---------------- 3. 大屏任务面板插件 ---------------- */
  Reg.stageTasks.register("ipconfig", {
    render(s, ctx) {
      const st = ctx.state.stats, d = (st && st.dist) || {};
      return `<h2>${ctx.tag("实操任务")}查出本机 IPv4 地址</h2><div class="p-row"><div class="p-main guide3">
        ${ctx.state.settings.ipSim !== false ? `<div><span>1</span>在自己屏幕的<b class="y">仿真电脑</b>上点 ${G.winKey()} + <kbd>R</kbd>，输入 <b class="g mono">cmd</b>，回车</div>` : `<div><span>1</span>同时按 ${G.winKey()} + <kbd>R</kbd>，输入 <b class="g mono">cmd</b>，回车</div>`}
        <div><span>2</span>在黑窗口输入 <b class="g mono">ipconfig</b>，回车</div>
        <div><span>3</span>找到“以太网适配器”下的 <b class="y">IPv4 地址</b>，应为 <b class="y mono">10.129.12.xx</b></div>
        <div class="warn">${G.ic("warn")} 不要填“子网掩码 255.255.255.0”或“默认网关”</div></div>
        ${ctx.statsBox(st, `<div class="mini">${ctx.W("kind:match", `与服务器一致 <b class="g">${d.match || 0}</b>`)}　${ctx.W("kind:mask", `填成子网掩码 <b class="r">${d.mask || 0}</b>`)}　${ctx.W("kind:diff,bad", `其他 <b>${(d.diff || 0) + (d.bad || 0)}</b>`)}</div>`)}</div>`;
    },
  });

  Reg.stageTasks.register("bits", {
    render(s, ctx) {
      const st = ctx.state.stats, rev = ctx.state.sub.revealed, v = rev ? +s.target : 0;
      return `<h2>${ctx.tag("互动实验")}${G.rich(s.title || "8 位二进制")}</h2>${bulbRow(v)}
        <div class="p-row"><div class="p-main" style="text-align:center;font-size:44px">${rev ? `<span class="mono">128+64+32+16+8+4+2+1</span> = <b class="g">255</b><br>所以每段最大是 <b class="r">255</b>！` : `<div class="b8g"><div><b class="y">目标</b>8 位二进制，最大能表示多少？<small>（它就是 IP 地址每一段的上限）</small></div>
            <div><b class="g">规则</b>哪一位是 1，就加上它下面的数：<span class="mono">00000101 = 4 + 1 = 5</span></div>
            <div><b class="r">诀窍</b>想要最大 → 让<b class="y">每一位都是 1</b>，一个都不落下！</div></div>`}</div>${ctx.statsBox(st)}</div>`;
    },
  });

  Reg.stageTasks.register("nat", {
    render(s, ctx) {
      const st = ctx.state.stats, rev = ctx.state.sub.revealed;
      return `<h2>${ctx.tag("场景体验")}分辨公私 · 亲手送弹幕出门</h2><div class="p-row"><div class="p-main guide3">
        <div><span>1</span>对照机房：<b class="mono b">${ctx.roomIp()}</b> 和 <b class="mono g">${ctx.state.settings.publicIp || "学校外网 IP"}</b>，哪个是私有地址？</div>
        <div><span>2</span>亲手点击：模拟在家用 <b class="mono">192.168.1.23</b> 向外网发一条弹幕</div>
        <div><span>3</span>外面的服务器，能看到 <b class="mono r">192.168.1.23</b> 吗？</div>
        ${rev ? `<div class="ans">${G.ic("check")} 不能！出门时路由器把私有地址<b class="y">换成了公用地址</b>，外面只能看到公用地址</div>` : ""}</div>${ctx.statsBox(st)}</div>`;
    },
  });

  Reg.stageTasks.register("sim", {
    render(s, ctx) {
      const st = ctx.state.stats, rev = ctx.state.sub.revealed;
      return `<h2>${ctx.tag("仿真实验")}虚拟演播室：乱改 IP 的后果</h2><div class="p-row"><div class="p-main guide3">
        <div><span>1</span>实验一：把本机最后一段改成 <b class="r">260</b> → 会发生什么？</div>
        <div><span>2</span>实验二：把本机改成与教师机相同的 <b class="y mono">192.168.1.10</b> → 会发生什么？</div>
        <div><span>3</span>写结论：<b class="y">为什么 260 不行？</b>　同一网络中 IP 地址能不能重复？</div>
        ${rev ? `<div class="ans">260 → <b class="r">地址不合法</b>：每一段是 8 位二进制，最大只能到 <b class="y">255</b><br>改成别人的地址 → <b class="r">地址冲突</b>：同一网络中 IP 地址 <b class="g">不可重复</b></div>` : ""}</div>${ctx.statsBox(st)}</div>`;
    },
  });

  Reg.stageTasks.register("micro", {
    render(s, ctx) {
      const st = ctx.state.stats, rev = ctx.state.sub.revealed, v = rev ? +s.target : 0;
      const total = Math.max(1, st ? st.answered : 0);
      const clsOpts = [
        { k: "A", t: "A 类地址（二进制 0 开头 · 网络号 8 位）" },
        { k: "B", t: "B 类地址（二进制 10 开头 · 网络号 16 位）" },
        { k: "C", t: "C 类地址（二进制 110 开头 · 网络号 24 位）" },
      ];
      const bars = clsOpts.map((o) => {
        const n = (st && st.dist[o.k]) || 0, ok = rev && o.k === "C";
        return `<div class="opt ${ok ? "ok" : ""}"><div class="k">${o.k}</div><div class="bar"><i style="width:${rev ? (n / total) * 100 : 0}%"></i><span>${o.t}</span></div><div class="n">${rev ? n : ""}</div></div>`;
      }).join("");
      return `<h2>${ctx.tag("进制转换器")}鉴定 <span class="mono">${s.ip || s.target}</span> 的类别 <small>严检察官说它是 A 类，对吗？</small></h2>
        ${rev ? bulbRow(v, 3) : `<div class="cls-strip"><b>判断步骤</b><span>① 打开进制转换器算出 <b class="y">${s.target}</b> 的二进制</span><span>② 对照 E8 分类表看开头几位</span><span>③ 选出它的真实类别</span></div>`}
        <div class="p-row"><div class="p-main">${bars}${rev ? `<div class="qexp">${G.ic("check")} ${G.rich(s.exp || "203 的二进制是 11001011，前三位 110 → 属于 C 类地址！再按一步进「异议！」")}</div>` : ""}</div>${ctx.statsBox(st)}</div>`;
    },
  });

  Reg.stageTasks.register("track", {
    render(s, ctx) {
      const st = ctx.state.stats, rev = ctx.state.sub.revealed;
      const oct = s.ip.split("."), cut = +s.cut || 24, net = oct.slice(0, cut / 8).join("."), host = oct.slice(cut / 8).join(".");
      const nets = s.nets.split("|").map((x) => x.split(":")), hosts = s.hosts.split("|").map((x) => x.split(":"));
      const myNet = (nets.find((n) => n[0] === net) || [, "?"])[1], myHost = (hosts.find((x) => x[0] === host) || [, "?"])[1];
      const bits = s.ip.split(".").map(G.bin8).join("");
      return `<h2>${ctx.tag("警用两步追踪台")}<span class="mono">${s.ip}</span></h2>
        ${s.goal ? `<div class="trk-goal">${G.ic("search")} <b>破案目标：</b>${G.rich(s.goal)}</div>` : ""}
        <div class="cls-strip"><b>分类速查</b><span>1~126：A 类（前 8 位）</span><span>128~191：B 类（前 16 位）</span><span>192~223：C 类（前 24 位）</span></div>
        <div class="bar32">${[...bits].map((b, i) => `<i class="${rev ? (i >= cut ? "h" : "") : "u"} ${(i % 8 === 7 && i < 31) ? "gap" : ""}">${b}</i>`).join("")}</div>
        <div class="trk"><div class="slot2 ${rev ? "ok" : ""}"><small>第 1 槽 · 网络号 → 锁定网络</small>${rev ? `<b class="n mono">${net}</b><span>${myNet}</span>` : "<i>？</i>"}</div><i class="ar"></i>
          <div class="slot2 ${rev ? "ok" : ""}"><small>第 2 槽 · 主机号 → 锁定设备</small>${rev ? `<b class="h mono">${host}</b><span>${host} 号设备：${myHost}</span>` : "<i>？</i>"}</div>
          ${ctx.statsBox(st)}</div>`;
    },
  });

  Reg.stageTasks.register("mask", {
    render(s, ctx) {
      const STATE = ctx.state, st = STATE.stats, rev = STATE.sub.revealed;
      const sec = +s.time || 15, wait = !!STATE.sub.wait;
      const left = wait ? sec : Math.max(0, Math.ceil(((STATE.sub.startAt || G.now()) + sec * 1000 - G.now()) / 1000));
      const showAns = !wait && (rev || left === 0);
      const d = (st && st.dist) || {}, joined = Math.max(1, STATE.joined || 0);
      const items = [
        { k: "ip", name: "本机 IP 地址", val: "192.168.1.23", n: d.ip || 0 },
        { k: "addr", name: "家庭住址", val: "星河路 88 号 3 栋 502", n: d.addr || 0 },
        { k: "phone", name: "手机号 / 验证码", val: "138-****-5621", n: d.phone || 0 },
      ];
      const minItem = items.slice().sort((a, b) => a.n - b.n)[0];
      const doneN = st ? st.correct : 0, donePct = Math.round((doneN / joined) * 100);
      return `<h2>${ctx.tag("隐私快闪")}${s.act || "15 秒极速打码挑战"} <small id="maskT" data-showans="${showAns ? 1 : 0}" style="color:${wait ? "#7dff9a" : left <= 5 ? "#ff7070" : "#ffd96a"}">${wait ? G.ic("timer") + " 准备开始（" + sec + " 秒）" : left ? G.ic("timer") + " " + left + " 秒" : "时间到！核对打码结果"}</small></h2>
        <div class="p-row"><div class="p-main">
          <div class="mk-shot">
            <div class="mk-bar"><span>💬 班级游戏求助群（48）</span><small>${wait ? "手放鼠标上 · 等老师宣布开赛" : showAns ? "核对：这 3 处必须打码！" : "找出其中 3 处必须打码的隐私"}</small></div>
            ${wait
              ? `<div class="mk-wait">${G.ic("bolt")}<h3>准备好了吗？</h3><p>截图里共有 5 条信息，其中藏着 <b class="y">3 处敏感隐私</b>。<br>老师按下「<b class="g">下一步</b>」立刻亮图并启动 <b>${sec} 秒</b> 倒计时！</p></div>`
              : `<div class="mk-msg">
              <div class="mk-row"><span class="mk-k">群昵称</span><span class="mk-v ${showAns ? "safe" : "neutral"}">星光小侦探${showAns ? "<em>可公开</em>" : ""}</span></div>
              <div class="mk-row"><span class="mk-k">游戏战绩</span><span class="mk-v ${showAns ? "safe" : "neutral"}">3 胜 1 负 · MVP${showAns ? "<em>可公开</em>" : ""}</span></div>
              <div class="mk-row"><span class="mk-k">ipconfig</span><span class="mk-v ${showAns ? "priv censored" : "neutral"} mono">IPv4: 192.168.1.23</span></div>
              <div class="mk-row"><span class="mk-k">快递弹窗</span><span class="mk-v ${showAns ? "priv censored" : "neutral"}">收货地址：星河路 88 号 3 栋 502</span></div>
              <div class="mk-row"><span class="mk-k">顶部通知</span><span class="mk-v ${showAns ? "priv censored" : "neutral"} mono">手机 138-6601-5621 验证码 492810</span></div>
            </div>`}
          </div>
        </div>
        <div class="p-stat mk-stat">
          <div class="lbl">全班极速打码完成</div>
          <div class="big">${doneN}<span style="font-size:34px;color:#9fb6ff"> / ${STATE.joined}</span></div>
          <div class="pbar"><i style="width:${Math.min(100, donePct)}%"></i></div>
          ${wait
            ? `<div class="mk-blind">${G.ic("bulb")} <b>准备就绪</b><p>全班同学把手放在鼠标上<br>老师按「下一步」立刻开赛！</p></div>`
            : showAns
              ? `<div class="mk-bars">${items.map((it) => { const pc = Math.round((it.n / joined) * 100); return `<div class="mk-b"><span>${it.name}</span><div><i style="width:${pc}%"></i></div><b>${it.n}人</b></div>`; }).join("")}</div>
                 <div class="mk-tip">${st && st.answered ? `${G.ic("warn")} 最容易漏打码：<b class="y">${minItem.name}</b>` : `${G.ic("check")} IP、住址、手机号/验证码都要打码！`}</div>`
              : `<div class="mk-blind">${G.ic("bolt")} <b>倒计时进行中</b><p>大屏暂不剧透答案<br>快在自己电脑上点出 3 处隐私！</p></div>`}
        </div></div>`;
    },
    tickTimer(s, ctx) {
      const el = document.getElementById("maskT");
      if (!el) return;
      const STATE = ctx.state, sec = +s.time || 15, wait = !!STATE.sub.wait;
      if (wait) return;
      const left = Math.max(0, Math.ceil(((STATE.sub.startAt || G.now()) + sec * 1000 - G.now()) / 1000));
      // 只有归零切换揭晓状态时才重绘整块面板，其余每秒只更新数字，消除闪烁
      if (left === 0 && el.dataset.showans !== "1") { ctx.rerenderTask(s); return; }
      el.style.color = left <= 5 ? "#ff7070" : "#ffd96a";
      el.innerHTML = left ? G.ic("timer") + " " + left + " 秒" : "时间到！核对打码结果";
    },
  });

  Reg.stageTasks.register("ipv6", {
    render(s, ctx) {
      const STATE = ctx.state, st = STATE.stats, rev = STATE.sub.revealed;
      const ci = G.culpritInfo(STATE && STATE.culprit);
      const left = STATE.sub.wait ? +s.time || 60 : Math.max(0, Math.ceil(((STATE.sub.startAt || G.now()) + (+s.time || 60) * 1000 - G.now()) / 1000));
      const opts = s.opts.split("|").map((o) => o.split(" "));
      const cols = (a) => { const [l, r] = a.split("::"); const L2 = l.split(":"), R = r ? r.split(":") : []; const out = [...L2, "::"]; for (let i = 0; i < 4 - R.length; i++) out.push(""); return out.concat(R); };
      const trap = ci.traps || [];
      const pid = ctx.viewerPid || "";
      const key = ScriptParser.stepKey(s);
      const order = pid && G.shuffleOrder ? G.shuffleOrder(opts.length, pid + ":" + key) : opts.map((_, i) => i);
      return `<h2>${ctx.tag("终极举证")}哪部手机注册了假账号？ <small id="v6t">${rev ? "" : G.ic("timer") + " " + left + " 秒"}</small></h2>
        <div class="v6addr" style="font-size:36px;margin-bottom:6px">注册来源：<b class="y">${ci.full}</b></div>
        <div class="p-row"><div class="p-main"><div class="v6tbl">${order.map((origIdx, dispIdx) => { const [n, a] = opts[origIdx]; const k = (st && st.dist[origIdx + 1]) || 0; return `<div class="vr ${rev && origIdx + 1 === ci.ans ? "ok" : rev ? "no" : ""}" data-qi="${origIdx + 1}"><span class="nm">${"ABC"[dispIdx]}. ${n}</span>${cols(a).map((c) => `<i class="mono">${c}</i>`).join("")}<span class="n">${rev ? ctx.W("opt:" + (origIdx + 1), k) : ""}</span>${rev && trap[origIdx] ? `<div class="trap">${trap[origIdx]}</div>` : ""}</div>`; }).join("")}</div>
          ${rev ? `<div class="qexp">${G.ic("check")} 注册地址简写：<b class="mono y">${ci.short}</b>，和 <b>${ci.name}</b> 的手机完全一致！</div>` : `<p class="dictTip">规则：① 去掉每组<b class="r">开头</b>的 0（末尾的 0 不能去）　② 连续全 0 的组写成 <b class="y">::</b></p>`}</div>${ctx.statsBox(st)}</div>`;
    },
    tickTimer(s, ctx) {
      const el = document.getElementById("v6t");
      if (!el || ctx.state.sub.revealed) return;
      const left = ctx.state.sub.wait ? +s.time || 60 : Math.max(0, Math.ceil(((ctx.state.sub.startAt || G.now()) + (+s.time || 60) * 1000 - G.now()) / 1000));
      el.innerHTML = G.ic("timer") + " " + left + " 秒";
    },
  });

  /* ---------------- 4. 片尾第 2 话震撼预告彩蛋插件 ---------------- */
  const Ep2Teaser = (() => {
    let on = false, lastAt = 0, timers = [], aud = null;
    const $ = (id) => document.getElementById(id);
    const clr = () => { timers.forEach(clearTimeout); timers = []; };
    const stopAud = () => { if (aud) { try { aud.pause(); aud.src = ""; } catch (e) {} aud = null; } };
    const stopVid = () => { const v = $("ep2Vid"); if (v) { try { v.pause(); v.removeAttribute("src"); v.load(); } catch (e) {} } };
    const playVid = (restart) => { const v = $("ep2Vid"); if (!v) return; try { if (restart) v.currentTime = 0; v.play().catch(() => {}); } catch (e) {} };

    function sync(active, at, instant, ctx) {
      const box = $("ep2Stage"); if (!box) return;
      if (!active) {
        if (!on) return;
        on = false; clr(); stopAud(); stopVid();
        box.classList.remove("on", "p1", "p2", "pcut", "p3", "p4");
        setTimeout(() => { if (!on && box) { box.classList.add("hide"); box.innerHTML = ""; } }, 450);
        if (ctx.isEndingNow()) ctx.Audio2.music((G.EP.meta.ending && G.EP.meta.ending.bgm) || "ending_theme");
        return;
      }
      if (on && at === lastAt) return;
      on = true; lastAt = at; clr(); stopAud(); stopVid(); ctx.killConfetti();
      box.className = "ep2-stage";
      box.innerHTML = `<div class="ep2-scan"></div>
        <div class="ep2-glitch"><i></i><i></i><i></i></div>
        <div class="ep2-crisis">
          <div class="ep2-tag">NEXT CASE · 紧急突发异常</div>
          <div class="ep2-nums mono" id="ep2Nums"><span class="ep2-n">+1</span></div>
          <div class="ep2-bars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
          <div class="ep2-hook">元旦彩排夜 · 为什么按一下，票数却暴涨 <b>70</b>？</div>
        </div>
        <div class="ep2-crack"></div>
        <div class="ep2-speed"></div>
        <div class="ep2-rings"><i></i><i></i><i></i><i></i></div>
        <div class="ep2-flash"></div>
        <div class="ep2-poster"><video id="ep2Vid" src="${ctx.A}${ctx.vdir()}ep2_idle.mp4" poster="${ctx.A}bg/ep2_teaser.jpg" preload="auto" autoplay muted loop playsinline disablepictureinpicture></video><div class="ep2-shine"></div><div class="ep2-next">NEXT CASE · 敬请期待</div></div>`;
      if (ctx.guardBgVideo) ctx.guardBgVideo($("ep2Vid"), "ep2_idle.mp4", ctx.A + "bg/ep2_teaser.jpg");
      void box.offsetWidth;
      box.classList.add("on");
      ctx.Audio2.hush(); ctx.Audio2.stopVoice();
      const st = (ctx.state && ctx.state.settings) || {};
      const teaserVol = Math.min(1, st.volBgm == null ? 0.4 : +st.volBgm);
      const canSound = !ctx.isMuted() && !ctx.Audio2.yielded && st.bgm !== false && teaserVol > 0;
      if (instant) {
        box.classList.add("p4");
        playVid(false);
        if (canSound) {
          aud = new Audio(ctx.A + ctx.BDIR + "ep2_teaser_drop.mp3");
          aud.volume = teaserVol;
          aud.currentTime = 3.75; aud.loop = true;
          aud.play().catch(() => {});
        }
        return;
      }
      const startSeq = () => {
        box.classList.add("p1");
        const beats = [
          [1400, "+1", false], [1850, "+1", false], [2300, "+68", true],
          [2700, "+68　+69", true], [3050, "+68　+69　+70", true],
        ];
        beats.forEach(([ms, txt, hot], idx) => {
          timers.push(setTimeout(() => {
            if (idx === 0) box.classList.add("p2");
            const el = $("ep2Nums"); if (!el) return;
            el.innerHTML = `<span class="ep2-n ${hot ? "hot" : ""}">${txt}</span>`;
            if (hot) ctx.shake(idx === 4);
          }, ms));
        });
        timers.push(setTimeout(() => { box.classList.add("pcut"); }, 3450));
        timers.push(setTimeout(() => {
          box.classList.remove("pcut"); box.classList.add("p3", "p4");
          playVid(true); ctx.shake(true);
        }, 3750));
      };
      if (canSound) {
        aud = new Audio(ctx.A + ctx.BDIR + "ep2_teaser_drop.mp3");
        aud.volume = teaserVol;
        aud.onended = () => { if (on && aud) { aud.currentTime = 3.80; aud.play().catch(() => {}); } };
        let started = false;
        const fire = () => { if (started || !on) return; started = true; startSeq(); };
        aud.addEventListener("playing", fire, { once: true });
        aud.play().then(fire).catch(fire);
        timers.push(setTimeout(fire, 350));
      } else {
        startSeq();
      }
    }

    function reset() {
      on = false; clr(); stopAud(); stopVid();
      const box = $("ep2Stage"); if (box) { box.className = "ep2-stage hide"; box.innerHTML = ""; }
    }

    return { sync, reset, isActive: () => on };
  })();
  Reg.stageTeasers.register("ep2", Ep2Teaser);
  window.Ep2Teaser = Ep2Teaser;
})();
